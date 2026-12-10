import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import { Worker } from 'node:worker_threads';
import type { CheckpointAsk, CheckpointDone } from './checkpoint-worker.ts';
import { copyBackup, keptName, pendingRestore } from './backups.ts';
import { TABLE_KEYS, type Journal, type JournalRow } from './journal.ts';
import { securityOf, type AccountRecord } from '../accounts/account-store.ts';
import type { CorpseRecord } from '../../scripts/game/engines/corpses.ts';
import type { HouseRecord } from '../world/houses.ts';
import { heldReturnPlace } from '../world/inventory.ts';
import {
  Layer,
  TRANSIENT_MOBILE_BASE,
  type ItemData,
  type ItemPlace,
  type ItemRecord,
} from '../world/item.ts';
import type { CharacterRecord } from '../world/mobile.ts';
import type { SavedCreature } from '../world/creature-save.ts';
import type { SpawnerRecord } from '../../scripts/game/engines/npcs.ts';
import type { SpawnerSpec } from '../world/spawner-spec.ts';
import type { World } from '../world/world.ts';

/**
 * The world on disk: accounts, characters and items in one SQLite file.
 *
 * Nothing is read from it while the game runs; it is loaded whole at start-up
 * and from then on only written to. Each flush writes the records that changed
 * since the last one in a single transaction, so accounts, characters and
 * items can never disagree on disk, and a crash loses at most what changed
 * since the last flush.
 *
 * The database runs in write-ahead-log mode with normal sync. A crash of the
 * server or the machine cannot corrupt it; a power cut can lose the last few
 * flushes, which is the same order of loss the flush interval already allows.
 *
 * Measured with 1,000 active players and 500,000 items: a flush every second
 * wrote about 900 rows and typically took 2 ms, 26 ms at worst.
 */

/**
 * The schema as a list of steps. A database at version N has had the first N
 * applied; opening it applies the rest, so an older world is brought up to
 * date and a new one is built the same way. Never edit a step once released:
 * add another. `about` says in a line what the step adds, for the log.
 */
interface Migration {
  about: string;
  sql: string;
}

const MIGRATIONS: readonly Migration[] = [
  {
    about: 'accounts, characters and items',
    sql: `
  CREATE TABLE meta (key TEXT PRIMARY KEY, value INTEGER NOT NULL) STRICT;
  CREATE TABLE accounts (
    key TEXT PRIMARY KEY, username TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL,
    banned INTEGER NOT NULL, created TEXT NOT NULL,
    characters TEXT NOT NULL            -- JSON array: character serial or null per slot
  ) STRICT;
  CREATE TABLE characters (
    serial INTEGER PRIMARY KEY, name TEXT NOT NULL,
    map INTEGER NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL, z INTEGER NOT NULL, direction INTEGER NOT NULL,
    data TEXT NOT NULL                  -- JSON: the fields that are not position
  ) STRICT;
  CREATE TABLE items (
    serial INTEGER PRIMARY KEY, item_id INTEGER NOT NULL, hue INTEGER NOT NULL, amount INTEGER NOT NULL,
    kind INTEGER NOT NULL,              -- 0 on the ground, 1 in a container, 2 worn
    parent INTEGER,                     -- container or wearer; null on the ground
    x INTEGER NOT NULL, y INTEGER NOT NULL, z INTEGER NOT NULL,
    extra INTEGER NOT NULL              -- map when on the ground, layer when worn
  ) STRICT;
  CREATE INDEX items_parent ON items(parent) WHERE parent IS NOT NULL;
`,
  },
  {
    about: 'spawners',
    sql: `
  CREATE TABLE spawners (
    id INTEGER PRIMARY KEY, kind TEXT NOT NULL, count INTEGER NOT NULL,
    map INTEGER NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL, z INTEGER NOT NULL,
    range INTEGER NOT NULL, respawn_seconds INTEGER NOT NULL
  ) STRICT;
`,
  },
  {
    about: 'houses',
    sql: `
  CREATE TABLE houses (
    serial INTEGER PRIMARY KEY, multi_id INTEGER NOT NULL, owner INTEGER NOT NULL, name TEXT NOT NULL,
    map INTEGER NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL, z INTEGER NOT NULL,
    fittings TEXT NOT NULL              -- JSON array: serials of its door and sign items
  ) STRICT;
`,
  },
  {
    about: 'items that are part of the scenery',
    sql: `
  ALTER TABLE items ADD COLUMN flags INTEGER NOT NULL DEFAULT 0;   -- 1: part of the scenery
`,
  },
  {
    about: 'corpses',
    sql: `
  CREATE TABLE corpses (
    serial INTEGER PRIMARY KEY,         -- the corpse item
    data TEXT NOT NULL                  -- JSON: whose it was, when they died, what it wore
  ) STRICT;
`,
  },
  {
    about: 'what items know',
    sql: `
  ALTER TABLE items ADD COLUMN data TEXT;   -- JSON: what this item knows (a spellbook's spells, a rune's mark); null for most
`,
  },
  {
    about: "scripted systems' own data",
    sql: `
  CREATE TABLE script_data (
    system TEXT NOT NULL,               -- the scripted system it belongs to
    key TEXT NOT NULL,
    value TEXT NOT NULL,                -- JSON
    PRIMARY KEY (system, key)
  ) STRICT;
`,
  },
  {
    about: "staff's notes and address rules on accounts",
    sql: `
  ALTER TABLE accounts ADD COLUMN security TEXT;   -- JSON: staff's comments and tags, the addresses it logged in from and is kept to; null for none
`,
  },
  {
    about: "accounts' gold on this shard",
    sql: `
  ALTER TABLE accounts ADD COLUMN gold INTEGER NOT NULL DEFAULT 0;   -- Time of Legends' currency account, in whole gold
`,
  },
  {
    about: "accounts' kind on this shard, and when each was last in the game",
    sql: `
  ALTER TABLE accounts ADD COLUMN kind TEXT;            -- null for a full account; 'endless' for Endless Journey's free one
  ALTER TABLE accounts ADD COLUMN last_seen INTEGER;    -- milliseconds since 1970: when a character of it was last in the game here
  UPDATE accounts SET last_seen = CAST(strftime('%s', 'now') AS INTEGER) * 1000;   -- what came before is counted from now
`,
  },
  {
    about: "spawners' own specs",
    sql: `
  ALTER TABLE spawners ADD COLUMN spec TEXT;   -- JSON: what a spawner is told beyond its one kind (src/world/spawner-spec.ts); null for a plain one
`,
  },
  {
    about: 'creatures',
    sql: `
  CREATE TABLE creatures (
    serial INTEGER PRIMARY KEY,
    data TEXT NOT NULL                  -- JSON: the creature as src/world/creature-save.ts has it; its items are in items, on its serial
  ) STRICT;
`,
  },
  {
    about: 'how long things have lain on the ground',
    sql: `
  ALTER TABLE items ADD COLUMN ground_since INTEGER;   -- on the game's clock, in milliseconds: when it was put where it lies; null off the ground
`,
  },
  {
    about: 'the change journal',
    sql: `
  CREATE TABLE journal_pending (
    tbl TEXT NOT NULL, key TEXT NOT NULL,   -- a row written since the journal's last batch: its table, and its key as JSON
    PRIMARY KEY (tbl, key)
  ) STRICT, WITHOUT ROWID;
`,
  },
];

/** The version a world database is brought to when opened. */
export const SCHEMA_VERSION = MIGRATIONS.length;
/** The version from which creatures are saved. */
const CREATURES_STEP = MIGRATIONS.findIndex((step) => step.about === 'creatures') + 1;
const FLAG_FIXED = 1;
/** Within the journal's reach, older backups are thinned to one in each so long. */
const THINNED_MS = 6 * 60 * 60_000;
/** How long the game's clock may run before it is written by itself, with nothing else to save. */
const CLOCK_WRITE_MS = 10_000;

const KIND_WORLD = 0;
const KIND_CONTAINER = 1;
const KIND_EQUIPPED = 2;

interface ItemRow {
  serial: number;
  item_id: number;
  hue: number;
  amount: number;
  kind: number;
  parent: number | null;
  x: number;
  y: number;
  z: number;
  extra: number;
  flags: number;
  data: string | null;
  ground_since: number | null;
}

/** When a thing on the ground was put there, in whole milliseconds of the game's clock (the column holds whole numbers only). */
function groundSinceOf(world: World, serial: number): number | null {
  const since = world.items.groundSince.get(serial);
  return since === undefined ? null : Math.floor(since);
}

/** What opening a database changed in its structure, for the log. */
export interface StoreUpgrade {
  from: number;
  to: number;
  /** One line per step applied, oldest first. */
  steps: string[];
  /** The copy kept of the world as it was, or undefined if one was already there. */
  copy: string | undefined;
}

export interface FlushStats {
  flushes: number;
  rows: number;
  lastMs: number;
  maxMs: number;
  /**
   * Where the last flush's time went, in milliseconds, and how many of each it wrote: `check`
   * (finding changed creatures and held items), then each kind of row, then `commit`.
   */
  lastParts?: Record<string, number>;
  lastCounts?: Record<string, number>;
  /** What could not be saved and is tried again at every save (SqliteStore.unsaved). */
  unsaved?: ReadonlyMap<string, { message: string; since: string }>;
  /** How the database's checkpoints on their own thread are going (SqliteStore.checkpoints). */
  checkpoints?: CheckpointStats;
}

/** How often the world database is checkpointed on its own thread (`checkpointApart`). */
export const CHECKPOINT_EVERY_MS = 10_000;
/** SQLite's own limit, in pages of the -wal file, for checkpointing inside a commit: put back if the thread fails. */
const SQLITE_AUTOCHECKPOINT_PAGES = 1000;

/**
 * Whether this SQLite may checkpoint from another connection while this one commits. Those
 * without the fix for SQLite's WAL-reset bug could reset the -wal file under a commit and damage
 * the database: it came in 3.51.3, and was put back into 3.50.7 and 3.44.6.
 */
export const walResetFixed = (version: string): boolean => {
  const [major = 0, minor = 0, patch = 0] = version.split('.').map(Number);
  if (major !== 3) return major > 3;
  if (minor > 51 || (minor === 51 && patch >= 3)) return true;
  return (minor === 50 && patch >= 7) || (minor === 44 && patch >= 6);
};
/** How the checkpoints on their own thread have gone. */
export interface CheckpointStats {
  /** True while they are done on their own thread; false if SQLite does them inside saves. */
  running: boolean;
  /** How often they are done, in milliseconds, while running. */
  everyMs: number;
  runs: number;
  lastMs: number;
  maxMs: number;
  /** Pages in the -wal file at the last checkpoint, and how many of them it copied. */
  walPages: number;
  copiedPages: number;
  /** Why they are no longer done on their own thread, if they are not. */
  stopped: string | undefined;
}

export class SqliteStore {
  /**
   * What could not be written, by what it is, with why and since when. Each is kept marked as
   * changed, so every flush tries it again, and leaves this list once it is written (or is gone).
   */
  readonly unsaved = new Map<string, { message: string; since: string }>();
  readonly stats: FlushStats = { flushes: 0, rows: 0, lastMs: 0, maxMs: 0, unsaved: this.unsaved };
  /** What the last flush could not write that the one before it could, or could for another reason: to say once. */
  newlyUnsaved: { what: string; message: string }[] = [];
  /** The same, a line for each. */
  get problems(): string[] {
    return this.newlyUnsaved.map(({ what, message }) => `${what} could not be saved: ${message}`);
  }
  /**
   * What could not be read when the world was loaded (a row damaged outside the server): left out of
   * the world, its row kept as it was, and listed with what is unsaved until it is written anew.
   */
  private readonly unreadable = new Map<string, { message: string; since: string }>();
  /** Of the flush under way: what failed, and how to mark each as changed again once the rest is cleared. */
  private failed = new Map<string, { message: string; again: () => void }>();
  /**
   * What the last `load` found with nothing to belong to and cleared away: things in a container
   * that is not there (with all inside them), and corpses' records whose corpse is gone.
   */
  swept = { items: 0, corpses: 0 };
  /** The game's clock as last written, in milliseconds: written again once it has run on a while. */
  private clockWritten = -Infinity;
  private readonly putItem: StatementSync;
  private readonly dropItem: StatementSync;
  private readonly putCharacter: StatementSync;
  private readonly dropCharacter: StatementSync;
  private readonly putAccount: StatementSync;
  private readonly dropAccount: StatementSync;
  private readonly putSpawner: StatementSync;
  private readonly dropSpawner: StatementSync;
  private readonly putCreature: StatementSync;
  private readonly dropCreature: StatementSync;
  private readonly putCorpse: StatementSync;
  private readonly dropCorpse: StatementSync;
  private readonly putHouse: StatementSync;
  private readonly dropHouse: StatementSync;
  private readonly putMeta: StatementSync;
  private readonly putScriptData: StatementSync;
  private readonly dropScriptData: StatementSync;
  private readonly notePending: StatementSync;
  /** The change journal, once the server has started it: each flush notes what it wrote for it. */
  private journal: Journal | undefined;

  private readonly db: DatabaseSync;
  readonly path: string;
  /** True if the file had no world in it when opened. */
  readonly isNew: boolean;
  /** Set if opening it brought an older world up to date; undefined for a new world or one already current. */
  readonly upgrade: StoreUpgrade | undefined;

  private constructor(
    db: DatabaseSync,
    path: string,
    isNew: boolean,
    upgrade: StoreUpgrade | undefined,
  ) {
    this.db = db;
    this.path = path;
    this.isNew = isNew;
    this.upgrade = upgrade;
    this.stats.checkpoints = this.checkpoints;
    const upsert = (table: string, key: string, columns: readonly string[]): StatementSync =>
      db.prepare(
        `INSERT INTO ${table} (${[key, ...columns].join(', ')}) VALUES (${[key, ...columns].map(() => '?').join(', ')})
         ON CONFLICT(${key}) DO UPDATE SET ${columns.map((c) => `${c} = excluded.${c}`).join(', ')}`,
      );
    this.putItem = upsert('items', 'serial', [
      'item_id',
      'hue',
      'amount',
      'kind',
      'parent',
      'x',
      'y',
      'z',
      'extra',
      'flags',
      'data',
      'ground_since',
    ]);
    this.dropItem = db.prepare('DELETE FROM items WHERE serial = ?');
    this.putCharacter = upsert('characters', 'serial', [
      'name',
      'map',
      'x',
      'y',
      'z',
      'direction',
      'data',
    ]);
    this.dropCharacter = db.prepare('DELETE FROM characters WHERE serial = ?');
    this.putAccount = upsert('accounts', 'key', [
      'username',
      'salt',
      'hash',
      'banned',
      'created',
      'characters',
      'security',
      'gold',
      'kind',
      'last_seen',
    ]);
    this.dropAccount = db.prepare('DELETE FROM accounts WHERE key = ?');
    this.putSpawner = upsert('spawners', 'id', [
      'kind',
      'count',
      'map',
      'x',
      'y',
      'z',
      'range',
      'respawn_seconds',
      'spec',
    ]);
    this.dropSpawner = db.prepare('DELETE FROM spawners WHERE id = ?');
    this.putHouse = upsert('houses', 'serial', [
      'multi_id',
      'owner',
      'name',
      'map',
      'x',
      'y',
      'z',
      'fittings',
    ]);
    this.dropHouse = db.prepare('DELETE FROM houses WHERE serial = ?');
    this.putCreature = upsert('creatures', 'serial', ['data']);
    this.dropCreature = db.prepare('DELETE FROM creatures WHERE serial = ?');
    this.putCorpse = upsert('corpses', 'serial', ['data']);
    this.dropCorpse = db.prepare('DELETE FROM corpses WHERE serial = ?');
    this.putMeta = upsert('meta', 'key', ['value']);
    this.putScriptData = db.prepare(
      'INSERT INTO script_data (system, key, value) VALUES (?, ?, ?) ON CONFLICT(system, key) DO UPDATE SET value = excluded.value',
    );
    this.dropScriptData = db.prepare('DELETE FROM script_data WHERE system = ? AND key = ?');
    this.notePending = db.prepare('INSERT OR IGNORE INTO journal_pending (tbl, key) VALUES (?, ?)');
  }

  /** Notes a row written, for the journal's next batch (in the flush's own transaction). */
  private noted(table: string, ...key: (string | number)[]): void {
    if (this.journal) this.notePending.run(table, JSON.stringify(key));
  }

  static open(path: string): SqliteStore {
    mkdirSync(dirname(path), { recursive: true });
    const db = new DatabaseSync(path);
    db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');
    const version = (db.prepare('PRAGMA user_version').get() as { user_version: number })
      .user_version;
    if (version > SCHEMA_VERSION) {
      db.close();
      throw new Error(
        `${path} is world database version ${version}; this server reads up to version ${SCHEMA_VERSION}`,
      );
    }
    let upgrade: StoreUpgrade | undefined;
    if (version > 0 && version < SCHEMA_VERSION) {
      // Keep a copy of the world as it was before changing its structure.
      const copy = `${path}.before-v${SCHEMA_VERSION}`;
      const kept = !existsSync(copy);
      if (kept) db.exec(`VACUUM INTO '${copy.replaceAll("'", "''")}'`);
      upgrade = {
        from: version,
        to: SCHEMA_VERSION,
        steps: MIGRATIONS.slice(version).map((step, at) => `${version + at + 1}: ${step.about}`),
        copy: kept ? copy : undefined,
      };
    }
    for (let step = version; step < SCHEMA_VERSION; step++) {
      db.exec(`BEGIN; ${MIGRATIONS[step]?.sql ?? ''} PRAGMA user_version = ${step + 1}; COMMIT;`);
    }
    return new SqliteStore(db, path, version === 0, upgrade);
  }

  /**
   * Reads the whole world into memory and returns the accounts. Leaves nothing marked as changed,
   * but for what it cleared away (`swept`), which the next flush takes out of the database.
   */
  load(world: World): AccountRecord[] {
    const meta = new Map(
      (
        this.db.prepare('SELECT key, value FROM meta').all() as {
          key: string;
          value: number;
        }[]
      ).map((r) => [r.key, r.value]),
    );

    const since = new Date().toISOString();
    const unreadable = (what: string, error: unknown): void => {
      this.unreadable.set(what, {
        message: `could not be read when the shard started, so it is left out of the world and its row kept as it was: ${error instanceof Error ? error.message : String(error)}`,
        since,
      });
    };
    // Whose belongings, and which containers' contents, are set aside with them rather than swept.
    const keepFor = new Set<number>();
    for (const row of this.db.prepare('SELECT * FROM characters').all() as Record<
      string,
      unknown
    >[]) {
      const { serial, name, map, x, y, z, direction, data } = row as {
        serial: number;
        name: string;
        map: number;
        x: number;
        y: number;
        z: number;
        direction: number;
        data: string;
      };
      let read: object;
      try {
        read = JSON.parse(data) as object;
      } catch (error) {
        unreadable(`character ${serial} (${name})`, error);
        keepFor.add(serial);
        world.charactersLeftOut.add(serial);
        continue;
      }
      world.addCharacter({
        ...read,
        serial,
        name,
        map,
        x,
        y,
        z,
        direction,
      } as CharacterRecord);
    }

    // What items know repeats from one to the next (a book's title and pages in every copy of it, a decoration's
    // name on thousands of pieces), and each row read makes its strings afresh: every string is exchanged for the
    // first copy read of it, so the world holds each once. The table of them is only for the reading.
    const first = new Map<string, string>();
    const once = (_key: string, value: unknown): unknown => {
      // The shortest are shared by the reading itself.
      if (typeof value !== 'string' || value.length < 10) return value;
      const known = first.get(value);
      if (known !== undefined) return known;
      first.set(value, value);
      return value;
    };
    for (const row of this.db.prepare('SELECT * FROM items').iterate() as Iterable<ItemRow>) {
      let place: ItemPlace;
      if (row.kind === KIND_WORLD)
        place = { kind: 'world', map: row.extra, x: row.x, y: row.y, z: row.z };
      else if (row.kind === KIND_CONTAINER)
        place = {
          kind: 'container',
          parent: row.parent ?? 0,
          x: row.x,
          y: row.y,
        };
      else place = { kind: 'equipped', parent: row.parent ?? 0, layer: row.extra };
      let data: ItemData | undefined;
      try {
        data = row.data ? (JSON.parse(row.data, once) as ItemData) : undefined;
      } catch (error) {
        unreadable(`item ${row.serial}`, error);
        keepFor.add(row.serial);
        continue;
      }
      world.items.add({
        serial: row.serial,
        itemId: row.item_id,
        hue: row.hue,
        amount: row.amount,
        place,
        ...(row.flags & FLAG_FIXED ? { fixed: true } : {}),
        ...(data ? { data } : {}),
      });
      // When it was put where it lies, by the game's clock: decay counts on from it (world/decay.ts).
      if (row.kind === KIND_WORLD && row.ground_since !== null)
        world.savedGroundSince.set(row.serial, row.ground_since);
    }

    for (const row of this.db.prepare('SELECT * FROM spawners').all() as Record<
      string,
      number | string
    >[]) {
      let spec: SpawnerSpec | undefined;
      try {
        spec =
          typeof row['spec'] === 'string' ? (JSON.parse(row['spec']) as SpawnerSpec) : undefined;
      } catch (error) {
        unreadable(`spawner ${Number(row['id'])}`, error);
        // Its number is not given to another, as one kept by a system may name it.
        world.nextSpawnerId = Math.max(world.nextSpawnerId, Number(row['id']) + 1);
        continue;
      }
      world.restoreSpawner({
        id: Number(row['id']),
        kind: String(row['kind']),
        count: Number(row['count']),
        map: Number(row['map']),
        x: Number(row['x']),
        y: Number(row['y']),
        z: Number(row['z']),
        range: Number(row['range']),
        respawnSeconds: Number(row['respawn_seconds']),
        ...(spec ? { spec } : {}),
      } satisfies SpawnerRecord);
    }

    for (const row of this.db.prepare('SELECT * FROM houses').all() as Record<
      string,
      number | string
    >[]) {
      let fittings: number[];
      try {
        fittings = JSON.parse(String(row['fittings'])) as number[];
      } catch (error) {
        unreadable(`house ${Number(row['serial'])}`, error);
        continue;
      }
      world.restoreHouse({
        serial: Number(row['serial']),
        multiId: Number(row['multi_id']),
        owner: Number(row['owner']),
        name: String(row['name']),
        map: Number(row['map']),
        x: Number(row['x']),
        y: Number(row['y']),
        z: Number(row['z']),
        fittings,
      } satisfies HouseRecord);
    }

    const lostCorpses: number[] = [];
    for (const row of this.db.prepare('SELECT data FROM corpses').all() as {
      data: string;
    }[]) {
      let corpse: CorpseRecord;
      try {
        corpse = JSON.parse(row.data) as CorpseRecord;
      } catch (error) {
        unreadable(`a corpse's record (${row.data.slice(0, 40)})`, error);
        continue;
      }
      // A corpse whose item is gone (a save cut short between the two) is not brought back, and its record is dropped.
      if (world.items.get(corpse.serial)) world.restoreCorpse(corpse);
      else lostCorpses.push(corpse.serial);
    }

    for (const row of this.db.prepare('SELECT system, key, value FROM script_data').all() as {
      system: string;
      key: string;
      value: string;
    }[]) {
      let value: unknown;
      try {
        value = JSON.parse(row.value);
      } catch (error) {
        unreadable(`what the ${row.system} system keeps as ${row.key}`, error);
        continue;
      }
      let kept = world.scriptData.get(row.system);
      if (!kept) world.scriptData.set(row.system, (kept = new Map()));
      kept.set(row.key, value);
    }

    // Creatures wait for their kinds, which the scripts give: they are put back in the world as those load.
    world.savedCreatures = [];
    for (const row of this.db.prepare('SELECT serial, data FROM creatures').all() as {
      serial: number;
      data: string;
    }[]) {
      try {
        world.savedCreatures.push(JSON.parse(row.data) as SavedCreature);
      } catch (error) {
        unreadable(`creature ${row.serial}`, error);
        keepFor.add(row.serial);
      }
    }
    world.savedClockMs = meta.get('game_clock_ms') ?? 0;
    world.savedNextCreatureSerial = meta.get('next_creature_serial') ?? 0;
    // A world that kept no creatures until now: serials kept from before now were handed out again at every start.
    world.creaturesSavedSince =
      meta.get('creatures_saved_since') ??
      (this.upgrade && this.upgrade.from < CREATURES_STEP ? Date.now() : 0);
    this.clockWritten = world.savedClockMs;

    world.nextMobileSerial = Math.max(world.nextMobileSerial, meta.get('next_mobile_serial') ?? 1);
    world.items.nextSerial = Math.max(world.items.nextSerial, meta.get('next_item_serial') ?? 0);
    world.nextSpawnerId = Math.max(world.nextSpawnerId, meta.get('next_spawner_id') ?? 1);
    world.changes.clear();

    // What an unreadable character or creature wore, and what was in an unreadable container, is set
    // aside with it: out of the world, its rows as they were.
    for (const serial of keepFor)
      for (const item of world.items.childrenOf(serial)) world.items.setAside(item);
    // A thing in a container that is not in the world lies nowhere: nobody can reach it, and it would be read
    // again at every start. It goes, with what is inside it. So does what is worn by a character that is
    // no longer there (a creature's gear is the scripts' to sort, as its kind loads).
    const lost = [...world.items.all()].filter(
      (item) =>
        (item.place.kind === 'container' && world.items.get(item.place.parent) === undefined) ||
        (item.place.kind === 'equipped' &&
          item.place.parent < TRANSIENT_MOBILE_BASE &&
          !world.characters.has(item.place.parent)),
    );
    this.swept = { items: 0, corpses: lostCorpses.length };
    for (const item of lost) {
      if (world.items.get(item.serial) !== item) continue;
      const before = world.items.size;
      world.items.delete(item);
      this.swept.items += before - world.items.size;
    }
    for (const [what, entry] of this.unreadable) this.unsaved.set(what, entry);
    for (const serial of lostCorpses) this.dropCorpse.run(serial);

    // An account is not left out as other rows are: one made again in its place would lose its characters.
    const parsed = <T>(row: Record<string, string | number>, column: string): T => {
      try {
        return JSON.parse(String(row[column])) as T;
      } catch (error) {
        throw new Error(
          `the account ${String(row['username'])} in the world database could not be read (its ${column}: ${error instanceof Error ? error.message : String(error)}). The shard does not start without it: restore a backup, or put the row right.`,
        );
      }
    };
    return (
      this.db.prepare('SELECT * FROM accounts').all() as Record<string, string | number>[]
    ).map((row) => ({
      username: String(row['username']),
      salt: String(row['salt']),
      hash: String(row['hash']),
      banned: row['banned'] === 1,
      created: String(row['created']),
      characters: parsed<(number | null)[]>(row, 'characters'),
      ...(typeof row['security'] === 'string'
        ? parsed<
            Pick<
              AccountRecord,
              'comments' | 'tags' | 'loginAddresses' | 'addressRestrictions' | 'ban' | 'history'
            >
          >(row, 'security')
        : {}),
      ...(Number(row['gold'] ?? 0) > 0 ? { gold: Number(row['gold']) } : {}),
      ...(row['kind'] === 'endless' ? { kind: 'endless' as const } : {}),
      ...(typeof row['last_seen'] === 'number' ? { lastSeen: row['last_seen'] } : {}),
    }));
  }

  jsonArchiveMask(): number | undefined {
    return this.db.prepare("SELECT value FROM meta WHERE key = 'legacy_json_archive'").get()
      ?.value as number | undefined;
  }

  finishJsonArchive(): void {
    this.putMeta.run('legacy_json_archive', 0);
  }

  emptyForJsonImport(): boolean {
    const tables = [
      'meta',
      'accounts',
      'characters',
      'items',
      'creatures',
      'spawners',
      'houses',
      'corpses',
      'script_data',
    ];
    return tables.every((table) => !this.db.prepare(`SELECT 1 FROM ${table} LIMIT 1`).get());
  }

  /**
   * Writes everything that has changed, in one transaction. This runs on the
   * game thread, so its duration is a pause in the game; it is kept short by
   * only ever writing changes.
   */
  flush(world: World, jsonArchiveMask?: number): number {
    const changes = world.changes;
    const began = performance.now();
    const parts: Record<string, number> = {};
    let lapAt = began;
    /** The time since the last lap, counted to one part of the flush. */
    const lap = (part: string): void => {
      const now = performance.now();
      parts[part] = (parts[part] ?? 0) + (now - lapAt);
      lapAt = now;
    };
    // Creatures that changed since they were last written are found a few at a time.
    world.creatureKeeper?.check(false);
    // A cursor's saved destination can change when its origin is deleted or filled between saves.
    if (changes.size > 0)
      for (const item of world.items.held()) if (!item.transient) changes.item(item);
    const rows = changes.size;
    this.newlyUnsaved = [];
    this.failed = new Map();
    // The game's clock is written with what changed, and at least every little while by itself.
    const clock = world.gameClockMs?.();
    const clockDue = clock !== undefined && clock - this.clockWritten >= CLOCK_WRITE_MS;
    if (rows === 0 && !clockDue && jsonArchiveMask === undefined) return 0;
    lap('check');
    const counts = {
      items: changes.items.size + changes.deletedItems.size,
      characters: changes.characters.size + changes.deletedCharacters.size,
      creatures: changes.creatures.size + changes.deletedCreatures.size,
      scriptData: changes.scriptData.size,
    };

    if (jsonArchiveMask !== undefined) this.db.exec('PRAGMA synchronous = FULL');
    this.db.exec('BEGIN IMMEDIATE');
    try {
      if (jsonArchiveMask !== undefined && !this.emptyForJsonImport())
        throw new Error('Database changed during legacy import. Restart to load the saved world.');
      for (const item of changes.items) {
        // Only an item still in the world is written: one changed and then deleted is not put back.
        if (world.items.get(item.serial) !== item) continue;
        try {
          this.noted('items', item.serial);
          this.writeItem(world, item);
        } catch (error) {
          this.passedOver(`item ${item.serial}`, error, () => changes.item(item));
        }
      }
      lap('items');
      for (const serial of changes.deletedItems) {
        // One that is in the world and saved (it left a place that is not saved, or was made again) keeps its row.
        const live = world.items.get(serial);
        if (!live || live.transient) {
          this.noted('items', serial);
          this.dropItem.run(serial);
        }
      }
      lap('items');
      for (const serial of changes.characters) {
        // A player who is online has their live position on the mobile, not yet on the record.
        world.mobiles.get(serial)?.writeBack();
        const character = world.characters.get(serial);
        if (!character) continue;
        try {
          this.noted('characters', serial);
          this.writeCharacter(character);
        } catch (error) {
          this.passedOver(`character ${serial}`, error, () => changes.character(serial));
        }
      }
      for (const serial of changes.deletedCharacters) {
        this.noted('characters', serial);
        this.dropCharacter.run(serial);
      }
      lap('characters');
      for (const serial of changes.creatures) {
        let text: string | undefined;
        try {
          const creature = world.creatureKeeper?.record(serial);
          if (creature) text = JSON.stringify(creature);
        } catch (error) {
          this.passedOver(`creature ${serial}`, error, () => changes.creature(serial));
          continue;
        }
        this.noted('creatures', serial);
        // One no longer in the world, or no longer one to keep, goes from the save.
        if (text === undefined) {
          this.dropCreature.run(serial);
          continue;
        }
        try {
          this.putCreature.run(serial, text);
          world.creatureKeeper?.written(serial, text);
        } catch (error) {
          this.passedOver(`creature ${serial}`, error, () => changes.creature(serial));
        }
      }
      for (const serial of changes.deletedCreatures) {
        this.noted('creatures', serial);
        this.dropCreature.run(serial);
      }
      lap('creatures');
      for (const account of changes.accounts) {
        try {
          this.noted('accounts', account.username.toLowerCase());
          this.putAccount.run(
            account.username.toLowerCase(),
            account.username,
            account.salt,
            account.hash,
            account.banned ? 1 : 0,
            account.created,
            JSON.stringify(account.characters),
            securityOf(account),
            account.gold ?? 0,
            account.kind ?? null,
            account.lastSeen ?? null,
          );
        } catch (error) {
          this.passedOver(`account ${account.username}`, error, () => changes.account(account));
        }
      }
      for (const key of changes.deletedAccounts) {
        this.noted('accounts', key);
        this.dropAccount.run(key);
      }
      for (const s of changes.spawners) {
        try {
          this.noted('spawners', s.id);
          this.putSpawner.run(
            s.id,
            s.kind,
            s.count,
            s.map,
            s.x,
            s.y,
            s.z,
            s.range,
            s.respawnSeconds,
            s.spec && Object.keys(s.spec).length > 0 ? JSON.stringify(s.spec) : null,
          );
        } catch (error) {
          this.passedOver(`spawner ${s.id}`, error, () => changes.spawner(s));
        }
      }
      for (const id of changes.deletedSpawners) {
        this.noted('spawners', id);
        this.dropSpawner.run(id);
      }
      for (const h of changes.houses) {
        try {
          this.noted('houses', h.serial);
          this.putHouse.run(
            h.serial,
            h.multiId,
            h.owner,
            h.name,
            h.map,
            h.x,
            h.y,
            h.z,
            JSON.stringify(h.fittings),
          );
        } catch (error) {
          this.passedOver(`house ${h.serial}`, error, () => changes.house(h));
        }
      }
      for (const serial of changes.deletedHouses) {
        this.noted('houses', serial);
        this.dropHouse.run(serial);
      }
      for (const corpse of changes.corpses) {
        try {
          this.noted('corpses', corpse.serial);
          this.putCorpse.run(corpse.serial, JSON.stringify(corpse));
        } catch (error) {
          this.passedOver(`corpse ${corpse.serial}`, error, () => changes.corpse(corpse));
        }
      }
      for (const serial of changes.deletedCorpses) {
        this.noted('corpses', serial);
        this.dropCorpse.run(serial);
      }
      lap('other');
      for (const { system, key } of changes.scriptData.values()) {
        const value = world.scriptData.get(system)?.get(key);
        this.noted('script_data', system, key);
        // Written anew, what could not be read is no longer kept as it was.
        this.unreadable.delete(`what the ${system} system keeps as ${key}`);
        if (value === undefined) {
          this.dropScriptData.run(system, key);
          continue;
        }
        try {
          this.putScriptData.run(system, key, JSON.stringify(value));
        } catch (error) {
          this.passedOver(`what the ${system} system keeps as ${key}`, error, () =>
            changes.script(system, key),
          );
        }
      }
      for (const key of [
        'next_mobile_serial',
        'next_item_serial',
        'next_spawner_id',
        'game_clock_ms',
        'creatures_saved_since',
        'next_creature_serial',
      ])
        this.noted('meta', key);
      this.putMeta.run('next_mobile_serial', world.nextMobileSerial);
      this.putMeta.run('next_item_serial', world.items.nextSerial);
      // Spawner numbers are never given out twice: systems keep the numbers of spawners they placed.
      this.putMeta.run('next_spawner_id', world.nextSpawnerId);
      if (clock !== undefined) this.putMeta.run('game_clock_ms', Math.round(clock));
      this.putMeta.run('creatures_saved_since', world.creaturesSavedSince);
      const nextCreature = world.creatureKeeper?.nextSerial();
      if (nextCreature !== undefined) this.putMeta.run('next_creature_serial', nextCreature);
      if (jsonArchiveMask !== undefined) {
        if (this.failed.size)
          throw new Error(
            [...this.failed]
              .map(([what, f]) => `${what} could not be saved: ${f.message}`)
              .join('\n'),
          );
        this.putMeta.run('legacy_json_archive', jsonArchiveMask);
      }
      lap('scriptData');
      this.db.exec('COMMIT');
      lap('commit');
      if (clock !== undefined) this.clockWritten = clock;
    } catch (error) {
      // Nothing is cleared, so the same changes are tried again on the next flush.
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // The database has rolled back by itself, as it does when the disk is full: the first error is the one to tell.
      }
      throw error;
    } finally {
      if (jsonArchiveMask !== undefined) this.db.exec('PRAGMA synchronous = NORMAL');
    }
    changes.clear();
    // What failed is tried again at the next flush; what was written, or is gone, is no longer unsaved.
    const before = new Map(this.unsaved);
    this.unsaved.clear();
    const now = new Date().toISOString();
    for (const [what, { message, again }] of this.failed) {
      again();
      const known = before.get(what);
      this.unsaved.set(what, { message, since: known?.since ?? now });
      if (known?.message !== message) this.newlyUnsaved.push({ what, message });
    }
    for (const [what, entry] of this.unreadable) this.unsaved.set(what, entry);

    const elapsed = performance.now() - began;
    this.stats.lastParts = parts;
    this.stats.lastCounts = counts;
    this.stats.flushes++;
    this.stats.rows += rows;
    this.stats.lastMs = elapsed;
    this.stats.maxMs = Math.max(this.stats.maxMs, elapsed);
    return rows;
  }

  /**
   * A record that could not be written. One that cannot be for what it is (a
   * number that is not whole where the table wants one, something that cannot
   * be put as JSON) is passed over, so that it does not hold back the saving of
   * everything else; it stays on disk as it last was, is kept in `unsaved`, and
   * `again` marks it changed so that every flush tries it anew. Trouble that is
   * not the record's (a full disk, a locked file) is thrown, and the whole flush
   * is tried again.
   */
  private passedOver(what: string, error: unknown, again: () => void): void {
    const code = (error as { errcode?: unknown } | null | undefined)?.errcode;
    // SQLite's constraint errors (19, and its extended kinds) are about the row; an error with no code is JavaScript's own.
    if (typeof code === 'number' && (code & 0xff) !== 19) throw error;
    this.failed.set(what, {
      message: error instanceof Error ? error.message : String(error),
      again,
    });
  }

  private writeItem(world: World, item: ItemRecord): void {
    if (item.transient) return;
    let place = item.place;
    if (place.kind === 'held') {
      // Save the same return location putBack would use, substituting for containers that have no saved row.
      const mobile = world.mobiles.get(place.by);
      const holding = mobile?.holding;
      if (!mobile || holding?.item !== item) return;
      place = heldReturnPlace(world, mobile, holding, (parent) => {
        if (!parent.transient) return true;
        const tradePack =
          parent.trade && world.items.equippedOn(parent.trade.owner, Layer.backpack);
        return tradePack !== undefined && !tradePack.transient;
      });
    }
    if (place.kind === 'container') {
      // In a secure trade's box, which is not saved: saved as in its owner's pack, so that a crash gives it back.
      const trade = world.items.get(place.parent)?.trade;
      const pack = trade && world.items.equippedOn(trade.owner, Layer.backpack);
      if (trade && !pack) return;
      if (pack)
        place = {
          kind: 'container',
          parent: pack.serial,
          x: place.x,
          y: place.y,
        };
    }
    const { serial, itemId, hue, amount } = item;
    const flags = item.fixed ? FLAG_FIXED : 0;
    const data = item.data ? JSON.stringify(item.data) : null;
    if (place.kind === 'world')
      this.putItem.run(
        serial,
        itemId,
        hue,
        amount,
        KIND_WORLD,
        null,
        place.x,
        place.y,
        place.z,
        place.map,
        flags,
        data,
        groundSinceOf(world, serial),
      );
    else if (place.kind === 'container')
      this.putItem.run(
        serial,
        itemId,
        hue,
        amount,
        KIND_CONTAINER,
        place.parent,
        place.x,
        place.y,
        0,
        0,
        flags,
        data,
        null,
      );
    else if (place.kind === 'equipped')
      this.putItem.run(
        serial,
        itemId,
        hue,
        amount,
        KIND_EQUIPPED,
        place.parent,
        0,
        0,
        0,
        place.layer,
        flags,
        data,
        null,
      );
  }

  private writeCharacter(character: CharacterRecord): void {
    const { serial, name, map, x, y, z, direction, ...rest } = character;
    this.putCharacter.run(serial, name, map, x, y, z, direction, JSON.stringify(rest));
  }

  /**
   * Starts noting what each flush writes for the change journal. A world that has never had one
   * opens its first batch above any number the journal has given.
   */
  startJournal(journal: Journal): void {
    this.journal = journal;
    const open = this.metaValue('journal_seq');
    if (open === undefined || open <= journal.highest()) {
      // A world the journal has gone past (one started from a backup) carries on above it.
      if (open !== undefined && journal.has(open)) return;
      this.putMeta.run('journal_seq', journal.highest() + 1);
    }
  }

  /** The batch the world has open: the journal's next. */
  get openBatch(): number | undefined {
    return this.metaValue('journal_seq');
  }

  private metaValue(key: string): number | undefined {
    const row = this.db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as
      { value: number } | undefined;
    return row?.value;
  }

  /**
   * Closes the open batch: every row written since the last, read back as it now is (or as deleted),
   * goes to the journal as one batch, and the next is opened. Nothing written, nothing is done.
   * Says how many rows the batch kept.
   */
  closeBatch(at = Date.now()): number {
    const journal = this.journal;
    if (!journal) return 0;
    const pending = this.db.prepare('SELECT tbl, key FROM journal_pending').all() as {
      tbl: string;
      key: string;
    }[];
    if (pending.length === 0) return 0;
    const open = this.metaValue('journal_seq') ?? journal.highest() + 1;
    const rows: JournalRow[] = [];
    for (const { tbl, key } of pending) {
      const keys = TABLE_KEYS[tbl];
      if (!keys) continue;
      const k = JSON.parse(key) as (string | number)[];
      const row = this.db
        .prepare(`SELECT * FROM ${tbl} WHERE ${keys.map((one) => `${one} = ?`).join(' AND ')}`)
        .get(...k) as Record<string, string | number | null> | undefined;
      rows.push({ t: tbl, k, r: row ?? null });
    }
    journal.write(open, at, SCHEMA_VERSION, rows);
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.exec('DELETE FROM journal_pending');
      this.putMeta.run('journal_seq', Math.max(open, journal.highest()) + 1);
      this.db.exec('COMMIT');
    } catch (error) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // Rolled back by itself.
      }
      // The batch is written again, whole, next time: the journal keeps the newer.
      throw error;
    }
    return rows.length;
  }

  /**
   * Copies the database to a dated file in `directory` while the server keeps
   * running, then removes all but the newest `keep` copies. The copy is made a
   * few pages at a time between other work, so it does not pause the game.
   *
   * With the journal reaching back `reachMs`, older copies within that time are
   * thinned rather than removed: the newest of each six hours is kept, so that
   * any moment the journal has can be carried forward from one.
   */
  async backup(directory: string, keep: number, reachMs = 0): Promise<string> {
    mkdirSync(directory, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const made = `world-${stamp}-${randomUUID()}.db`;
    const target = join(directory, made);
    await copyBackup(this.db, target);
    // Read the marker after the asynchronous copy. A restore may have been requested meanwhile.
    const pinned = pendingRestore(dirname(this.path))?.backup;
    const old = readdirSync(directory)
      .filter((name) => /^world-.*\.db$/.test(name) && name !== made)
      .sort()
      .reverse()
      .slice(Math.max(0, (Math.floor(keep) || 1) - 1));
    const buckets = new Set<number>();
    const now = Date.now();
    for (const name of old) {
      if (name === pinned) continue;
      const age = now - statSync(join(directory, name)).mtimeMs;
      // Newest first, so the first of each six hours seen is the one kept.
      if (age < reachMs) {
        const bucket = Math.floor(age / THINNED_MS);
        if (!buckets.has(bucket)) {
          buckets.add(bucket);
          continue;
        }
      }
      rmSync(join(directory, name), { force: true });
    }
    return target;
  }

  /**
   * A backup kept for a reason, which pruning never removes: the world as it
   * was before something that cannot be undone any other way.
   */
  async keep(directory: string, reason: string): Promise<string> {
    mkdirSync(directory, { recursive: true });
    const target = join(directory, keptName(reason));
    await copyBackup(this.db, target);
    return target;
  }

  /** A failed checkpoint thread being ended, until it has let go of the database. */
  private leaving: Promise<void> | undefined;
  /** The thread checkpointing the database, once asked for. */
  private checkpointer: { worker: Worker; timer: NodeJS.Timeout; asked: boolean } | undefined;
  readonly checkpoints: CheckpointStats = {
    runs: 0,
    lastMs: 0,
    maxMs: 0,
    walPages: 0,
    copiedPages: 0,
    stopped: undefined,
    running: false,
    everyMs: 0,
  };

  /**
   * Checkpoints the database on a thread of its own every so often, rather than inside a save's
   * commit on the game's thread (see checkpoint-worker.ts). Should the thread fail, or SQLite be
   * too old to checkpoint safely from another connection while this one commits, SQLite is left
   * to checkpoint as it does by itself, and `trouble` is told why.
   */
  checkpointApart(
    everyMs = CHECKPOINT_EVERY_MS,
    trouble: (message: string) => void = () => undefined,
  ): void {
    // Not again while a failed thread is still being ended: stopping waits only for the one running.
    if (this.checkpointer || this.leaving) return;
    const version = (this.db.prepare('SELECT sqlite_version() AS v').get() as { v: string }).v;
    if (!walResetFixed(version)) {
      this.checkpoints.stopped = `SQLite ${version} could damage the database checkpointing from another thread while saving (fixed in 3.51.3, 3.50.7 and 3.44.6)`;
      return trouble(this.checkpoints.stopped);
    }
    let worker: Worker;
    try {
      worker = new Worker(new URL('./checkpoint-worker.ts', import.meta.url), {
        workerData: { path: this.path },
      });
    } catch (error) {
      this.checkpoints.stopped = `the checkpoint thread could not be started: ${error instanceof Error ? error.message : String(error)}`;
      return trouble(this.checkpoints.stopped);
    }
    this.db.exec('PRAGMA wal_autocheckpoint = 0');
    this.checkpoints.stopped = undefined;
    this.checkpoints.running = true;
    this.checkpoints.everyMs = everyMs;
    const timer = setInterval(() => this.checkpointNow(), everyMs);
    timer.unref();
    const quit = (why: string): void => {
      if (this.checkpointer?.worker !== worker) return;
      clearInterval(timer);
      this.checkpointer = undefined;
      this.checkpoints.stopped = why;
      this.checkpoints.running = false;
      try {
        this.db.exec(`PRAGMA wal_autocheckpoint = ${SQLITE_AUTOCHECKPOINT_PAGES}`);
      } catch {
        // The database is closed: there is nothing left to checkpoint.
      }
      // Awaited by stopCheckpointing, so the world is not unlocked while the thread still holds the database.
      this.leaving = worker.terminate().then(
        () => {
          this.leaving = undefined;
        },
        () => {
          this.leaving = undefined;
        },
      );
      trouble(why);
    };
    worker.on('message', (done: CheckpointDone) => {
      if (this.checkpointer?.worker !== worker) return;
      this.checkpointer.asked = false;
      if (done.error) return quit(`checkpointing the world database failed: ${done.error}`);
      const stats = this.checkpoints;
      stats.runs++;
      stats.lastMs = done.ms;
      stats.maxMs = Math.max(stats.maxMs, done.ms);
      stats.walPages = done.log;
      stats.copiedPages = done.checkpointed;
    });
    worker.on('error', (error) =>
      quit(
        `the checkpoint thread failed: ${error instanceof Error ? error.message : String(error)}`,
      ),
    );
    worker.on('exit', (code) => quit(`the checkpoint thread stopped (exit code ${code})`));
    // After the listeners, which would hold the process open again: the thread never keeps it running.
    worker.unref();
    this.checkpointer = { worker, timer, asked: false };
  }

  /** Asks the checkpoint thread for a checkpoint now, unless one is under way; false if there is no thread. */
  checkpointNow(): boolean {
    const checkpointer = this.checkpointer;
    if (!checkpointer) return false;
    // One at a time: a slow disk does not pile them up.
    if (checkpointer.asked) return true;
    checkpointer.asked = true;
    checkpointer.worker.postMessage('checkpoint' satisfies CheckpointAsk);
    return true;
  }

  /**
   * Has the checkpoint thread finish what it is doing and let go of the database, then copies
   * what it had not yet into the database: for a server stopping, before it unlocks the world.
   */
  async stopCheckpointing(waitMs = 5_000): Promise<void> {
    const checkpointer = this.checkpointer;
    if (!checkpointer) return void (await this.leaving);
    clearInterval(checkpointer.timer);
    this.checkpointer = undefined;
    this.checkpoints.running = false;
    const { worker } = checkpointer;
    const exited = new Promise<void>((resolve) => worker.once('exit', () => resolve()));
    worker.postMessage('close' satisfies CheckpointAsk);
    const late = setTimeout(() => void worker.terminate(), waitMs);
    await exited;
    clearTimeout(late);
    this.db.exec(`PRAGMA wal_autocheckpoint = ${SQLITE_AUTOCHECKPOINT_PAGES}`);
    try {
      this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    } catch {
      // Left in the -wal file, it is read from there when the database is next opened.
    }
  }

  close(): void {
    const checkpointer = this.checkpointer;
    if (checkpointer) {
      // Closed without stopCheckpointing (a server that failed to start): the thread is ended at once.
      clearInterval(checkpointer.timer);
      this.checkpointer = undefined;
      this.checkpoints.running = false;
      void checkpointer.worker.terminate();
    }
    this.db.close();
  }
}
