import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { basename, dirname, join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { DatabaseSync } from 'node:sqlite';
import { Worker } from 'node:worker_threads';
import { ChangeLog } from './change-log.ts';
import type { StoreAnswer, StoreAsk, StoreWork } from './store-worker.ts';
import { copyBackup, keptName, pendingRestore } from './backups.ts';
import type { Journal } from './journal.ts';
import {
  WorldWriter,
  messageOf,
  type RowRefused,
  type RowWrite,
  type SqlValue,
  type Table,
} from './world-writer.ts';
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
 * since the last flush. While the server runs, the game's thread only gathers what changed; a
 * thread of the store's own writes it (`saveApart`, store-worker.ts), one save at a time and in
 * order, so what is on disk is always the whole world as it stood at one save.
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

/** What a column can be given, besides nothing. */
const STORABLE: ReadonlySet<string> = new Set(['string', 'number', 'bigint']);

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
  /** How long the game was held by the last flush, and by the longest. */
  lastMs: number;
  maxMs: number;
  /**
   * Where the last flush's time went, in milliseconds, and how many of each it wrote: `check`
   * (finding changed creatures and held items), then gathering each kind of row, then `handOver`
   * to the store's own thread, or `write` and `commit` where the game's thread wrote them.
   */
  lastParts?: Record<string, number>;
  lastCounts?: Record<string, number>;
  /** What could not be saved and is tried again at every save (SqliteStore.unsaved). */
  unsaved?: ReadonlyMap<string, { message: string; since: string }>;
  /** How the database's checkpoints on their own thread are going (SqliteStore.checkpoints). */
  checkpoints?: CheckpointStats;
  /** How the writing on the store's own thread is going (SqliteStore.writing). */
  writing?: WritingStats;
}

/** How saves have gone on the store's own thread. */
export interface WritingStats {
  /** True while saves are written there; false if on the game's thread. */
  running: boolean;
  runs: number;
  /** From a save handed over to its being on disk, the last and the longest. */
  lastMs: number;
  maxMs: number;
  /** Why they are no longer written there, if they are not. */
  stopped: string | undefined;
}

/** How often the world database is checkpointed on its own thread (`writeApart`). */
export const CHECKPOINT_EVERY_MS = 10_000;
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

/** A record that could not be written: why, and how to mark it as changed again. */
interface Failed {
  message: string;
  again: (changes: ChangeLog) => void;
}

/** What a flush gathered to write. */
interface Gathered {
  writes: RowWrite[];
  /** By a write's place, what it is of, in words, and how to mark that changed; undefined for a deletion and the world's own numbers. */
  of: (readonly [what: string, again: Failed['again']] | undefined)[];
  /** What no row could even be made of. */
  failed: Map<string, Failed>;
  clock: number | undefined;
  rows: number;
  counts: Record<string, number>;
  parts: Record<string, number>;
  began: number;
}

/** A save done: how many changes it had, how long it held the game, where that went and how many of each kind it had. */
export interface Saved {
  rows: number;
  heldMs: number;
  parts: Record<string, number>;
  counts: Record<string, number>;
}

/** The store's own thread went before it answered: what it was asked may or may not be done. */
class ThreadGone extends Error {}

/** The store's own thread, and what it has been asked and not yet answered. */
interface StoreThread {
  worker: Worker;
  timer: NodeJS.Timeout;
  waiting: Map<number, { done: (made: never) => void; failed: (error: Error) => void }>;
  /** Gives it up, saying why: all it did is done on the game's thread again. */
  quit: (why: string) => void;
}

function characterRow(character: CharacterRecord): SqlValue[] {
  const { serial, name, map, x, y, z, direction, ...rest } = character;
  return [serial, name, map, x, y, z, direction, JSON.stringify(rest)];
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
  /**
   * What the last `load` found with nothing to belong to and cleared away: things in a container
   * that is not there (with all inside them), and corpses' records whose corpse is gone.
   */
  swept = { items: 0, corpses: 0 };
  /** The game's clock as last written, in milliseconds: written again once it has run on a while. */
  private clockWritten = -Infinity;
  private readonly writer: WorldWriter;
  /** Set by the server: measures what of a save holds the game (profiler.ts). */
  measure: <T>(run: () => T) => T = (run) => run();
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
    this.stats.writing = this.writing;
    this.writer = new WorldWriter(db);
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
    for (const serial of lostCorpses) this.writer.drop('corpses', serial);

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
    this.writer.putMeta('legacy_json_archive', 0);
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
   * Gathers the rows of everything that has changed. This runs on the game's thread, so its
   * duration is a pause in the game; it is kept short by only ever gathering changes. It marks
   * nothing as saved. Undefined with nothing to write.
   */
  private gather(world: World, always: boolean): Gathered | undefined {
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
    // The game's clock is written with what changed, and at least every little while by itself.
    const clock = world.gameClockMs?.();
    const clockDue = clock !== undefined && clock - this.clockWritten >= CLOCK_WRITE_MS;
    if (rows === 0 && !clockDue && !always) return undefined;
    lap('check');
    const counts = {
      items: changes.items.size + changes.deletedItems.size,
      characters: changes.characters.size + changes.deletedCharacters.size,
      creatures: changes.creatures.size + changes.deletedCreatures.size,
      scriptData: changes.scriptData.size,
    };

    const writes: RowWrite[] = [];
    const of: Gathered['of'] = [];
    const failed: Gathered['failed'] = new Map();
    const drop = (table: Table, ...key: SqlValue[]): void => {
      writes.push({ table, drop: true, values: key });
      of.push(undefined);
    };
    /** Adds a record's row. One no row can be made of is passed over: it stays on disk as it last was. */
    const put = (
      table: Table,
      what: string,
      again: Failed['again'],
      row: () => SqlValue[] | undefined,
    ): void => {
      try {
        const values = row();
        if (!values) return;
        for (const value of values)
          if (value !== null && !STORABLE.has(typeof value))
            throw new TypeError(
              `it has ${value === undefined ? 'nothing' : `a value of type ${typeof value}`} where the database wants a number or words`,
            );
        writes.push({ table, drop: false, values });
        of.push([what, again]);
      } catch (error) {
        failed.set(what, { message: messageOf(error), again });
      }
    };

    for (const item of changes.items) {
      // Only an item still in the world is written: one changed and then deleted is not put back.
      if (world.items.get(item.serial) !== item) continue;
      put(
        'items',
        `item ${item.serial}`,
        (into) => into.item(item),
        () => this.itemRow(world, item),
      );
    }
    for (const serial of changes.deletedItems) {
      // One that is in the world and saved (it left a place that is not saved, or was made again) keeps its row.
      const live = world.items.get(serial);
      if (!live || live.transient) drop('items', serial);
    }
    lap('items');
    for (const serial of changes.characters) {
      // A player who is online has their live position on the mobile, not yet on the record.
      world.mobiles.get(serial)?.writeBack();
      const character = world.characters.get(serial);
      if (!character) continue;
      put(
        'characters',
        `character ${serial}`,
        (into) => into.character(serial),
        () => characterRow(character),
      );
    }
    for (const serial of changes.deletedCharacters) drop('characters', serial);
    lap('characters');
    for (const serial of changes.creatures)
      put(
        'creatures',
        `creature ${serial}`,
        (into) => into.creature(serial),
        () => {
          const creature = world.creatureKeeper?.record(serial);
          // One no longer in the world, or no longer one to keep, goes from the save.
          if (!creature) {
            drop('creatures', serial);
            return undefined;
          }
          const text = JSON.stringify(creature);
          // Should it not be written after all, it is marked as changed again, whatever its keeper holds.
          world.creatureKeeper?.written(serial, text);
          return [serial, text];
        },
      );
    for (const serial of changes.deletedCreatures) drop('creatures', serial);
    lap('creatures');
    for (const account of changes.accounts)
      put(
        'accounts',
        `account ${account.username}`,
        (into) => into.account(account),
        () => [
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
        ],
      );
    for (const key of changes.deletedAccounts) drop('accounts', key);
    for (const s of changes.spawners)
      put(
        'spawners',
        `spawner ${s.id}`,
        (into) => into.spawner(s),
        () => [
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
        ],
      );
    for (const id of changes.deletedSpawners) drop('spawners', id);
    for (const h of changes.houses)
      put(
        'houses',
        `house ${h.serial}`,
        (into) => into.house(h),
        () => [
          h.serial,
          h.multiId,
          h.owner,
          h.name,
          h.map,
          h.x,
          h.y,
          h.z,
          JSON.stringify(h.fittings),
        ],
      );
    for (const serial of changes.deletedHouses) drop('houses', serial);
    for (const corpse of changes.corpses)
      put(
        'corpses',
        `corpse ${corpse.serial}`,
        (into) => into.corpse(corpse),
        () => [corpse.serial, JSON.stringify(corpse)],
      );
    for (const serial of changes.deletedCorpses) drop('corpses', serial);
    lap('other');
    for (const { system, key } of changes.scriptData.values()) {
      const what = `what the ${system} system keeps as ${key}`;
      const value = world.scriptData.get(system)?.get(key);
      // Written anew, what could not be read is no longer kept as it was.
      this.unreadable.delete(what);
      if (value === undefined) drop('script_data', system, key);
      else
        put(
          'script_data',
          what,
          (into) => into.script(system, key),
          () => [system, key, JSON.stringify(value)],
        );
    }
    const meta = (key: string, value: number): void => {
      writes.push({ table: 'meta', drop: false, values: [key, value] });
      of.push(undefined);
    };
    meta('next_mobile_serial', world.nextMobileSerial);
    meta('next_item_serial', world.items.nextSerial);
    // Spawner numbers are never given out twice: systems keep the numbers of spawners they placed.
    meta('next_spawner_id', world.nextSpawnerId);
    if (clock !== undefined) meta('game_clock_ms', Math.round(clock));
    meta('creatures_saved_since', world.creaturesSavedSince);
    const nextCreature = world.creatureKeeper?.nextSerial();
    if (nextCreature !== undefined) meta('next_creature_serial', nextCreature);
    lap('scriptData');
    return { writes, of, failed, clock, rows, counts, parts, began };
  }

  /**
   * A flush's rows are on disk. Records that could not be written for what they are (a number that
   * is not whole where the table wants one, something that cannot be put as JSON) were passed over,
   * so that they do not hold back the saving of everything else: each stays on disk as it last was,
   * is kept in `unsaved`, and is marked as changed, so that every flush tries it anew.
   */
  private saved(world: World, gathered: Gathered, refused: readonly RowRefused[]): void {
    const { of, failed, clock, writes } = gathered;
    for (const { at, message } of refused) {
      const one = of[at];
      if (one) failed.set(one[0], { message, again: one[1] });
      // A deletion, or one of the world's own numbers: told, though there is no record to try anew.
      else this.newlyUnsaved.push({ what: `a row of ${writes[at]!.table}`, message });
    }
    if (clock !== undefined) this.clockWritten = clock;
    const before = new Map(this.unsaved);
    this.unsaved.clear();
    const now = new Date().toISOString();
    const again = new ChangeLog();
    for (const [what, entry] of failed) {
      entry.again(again);
      const known = before.get(what);
      this.unsaved.set(what, { message: entry.message, since: known?.since ?? now });
      if (known?.message !== entry.message)
        this.newlyUnsaved.push({ what, message: entry.message });
    }
    if (again.size > 0) world.changes.putBack(again);
    for (const [what, entry] of this.unreadable) this.unsaved.set(what, entry);
    this.stats.flushes++;
    this.stats.rows += gathered.rows;
  }

  /** A flush held the game from when it began gathering until now. */
  private held({ began, parts, counts }: Gathered): void {
    const elapsed = performance.now() - began;
    this.stats.lastParts = parts;
    this.stats.lastCounts = counts;
    this.stats.lastMs = elapsed;
    this.stats.maxMs = Math.max(this.stats.maxMs, elapsed);
  }

  /**
   * Writes everything that has changed, in one transaction, on the thread it is called on: as the
   * server starts and stops. While it runs, saves are `saveApart`'s.
   */
  flush(world: World, jsonArchiveMask?: number): number {
    this.here();
    this.newlyUnsaved = [];
    const gathered = this.gather(world, jsonArchiveMask !== undefined);
    if (!gathered) return 0;
    const importing = jsonArchiveMask !== undefined && {
      before: (): void => {
        if (!this.emptyForJsonImport())
          throw new Error(
            'Database changed during legacy import. Restart to load the saved world.',
          );
      },
      after: (refused: readonly RowRefused[]): void => {
        const all = [
          ...[...gathered.failed].map(([what, { message }]) => ({ what, message })),
          ...refused.map(({ at, message }) => ({ what: gathered.of[at]?.[0] ?? 'a row', message })),
        ];
        if (all.length > 0)
          throw new Error(
            all.map(({ what, message }) => `${what} could not be saved: ${message}`).join('\n'),
          );
        this.writer.putMeta('legacy_json_archive', jsonArchiveMask);
      },
    };
    if (importing) this.db.exec('PRAGMA synchronous = FULL');
    try {
      // Should this fail, nothing is cleared, so the same changes are tried again on the next flush.
      const { refused, writeMs, commitMs } = this.writer.write(
        gathered.writes,
        importing || undefined,
      );
      gathered.parts['write'] = writeMs;
      gathered.parts['commit'] = commitMs;
      world.changes.clear();
      this.saved(world, gathered, refused);
    } finally {
      if (importing) this.db.exec('PRAGMA synchronous = NORMAL');
    }
    this.held(gathered);
    return gathered.rows;
  }

  /** Saves and the journal's batches, each begun once the one asked for before it is done; undefined with none under way. */
  private turns: Promise<void> | undefined;

  /** Does something in its turn: at once if nothing is under way. */
  private inTurn<T>(job: () => Promise<T>): Promise<T> {
    const made = this.turns ? this.turns.then(job) : job();
    const over = (): void => {
      if (this.turns === turn) this.turns = undefined;
    };
    const turn: Promise<void> = made.then(over, over);
    this.turns = turn;
    return made;
  }

  /**
   * Saves everything that has changed: gathered now, written on the store's own thread where it has
   * one (`writeApart`), and done once it is on disk. One save is written at a time, so a later one
   * never lands before it, and each has in it all that changed up to when it was gathered. Should
   * it fail, all of it is marked as changed again and the next save has it.
   */
  saveApart(world: World): Promise<Saved> {
    return this.inTurn(() => this.saveNow(world));
  }

  private async saveNow(world: World): Promise<Saved> {
    if (this.leaving) await this.leaving;
    if (!this.thread)
      return this.measure(() => {
        const rows = this.flush(world);
        return this.savedNow(rows);
      });
    const handed = this.measure(() => {
      const gathered = this.gather(world, false);
      if (!gathered) return undefined;
      const handing = performance.now();
      const taken = world.changes.take();
      const writing = this.ask('save', { writes: gathered.writes });
      gathered.parts['handOver'] = performance.now() - handing;
      this.held(gathered);
      return { gathered, taken, writing, handing, held: this.savedNow(gathered.rows) };
    });
    if (!handed) return this.savedNow(0);
    const { gathered, taken, writing, handing, held } = handed;
    try {
      const { refused } = await writing;
      this.saved(world, gathered, refused);
    } catch (error) {
      world.changes.putBack(taken);
      // The thread went, and whether it had written them is not known: they are written again, over whatever it did.
      if (error instanceof ThreadGone) return this.saveNow(world);
      throw error;
    }
    const took = performance.now() - handing;
    this.writing.runs++;
    this.writing.lastMs = took;
    this.writing.maxMs = Math.max(this.writing.maxMs, took);
    return held;
  }

  private savedNow(rows: number): Saved {
    const { lastMs, lastParts = {}, lastCounts = {} } = this.stats;
    return { rows, heldMs: rows > 0 ? lastMs : 0, parts: lastParts, counts: lastCounts };
  }

  /** A thing's row as it is saved, or nothing for one that has none now. */
  private itemRow(world: World, item: ItemRecord): SqlValue[] | undefined {
    if (item.transient) return undefined;
    let place = item.place;
    if (place.kind === 'held') {
      // Save the same return location putBack would use, substituting for containers that have no saved row.
      const mobile = world.mobiles.get(place.by);
      const holding = mobile?.holding;
      if (!mobile || holding?.item !== item) return undefined;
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
      if (trade && !pack) return undefined;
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
      return [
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
      ];
    if (place.kind === 'container')
      return [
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
      ];
    if (place.kind === 'equipped')
      return [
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
      ];
    return undefined;
  }

  /**
   * Starts noting what each flush writes for the change journal. A world that has never had one
   * opens its first batch above any number the journal has given.
   */
  startJournal(journal: Journal): void {
    this.journal = journal;
    this.writer.journalled = true;
    const open = this.writer.metaValue('journal_seq');
    if (open === undefined || open <= journal.highest()) {
      // A world the journal has gone past (one started from a backup) carries on above it.
      if (open !== undefined && journal.has(open)) return;
      this.writer.putMeta('journal_seq', journal.highest() + 1);
    }
  }

  /** The batch the world has open: the journal's next. */
  get openBatch(): number | undefined {
    return this.writer.metaValue('journal_seq');
  }

  /**
   * Closes the journal's open batch (WorldWriter.closeBatch) on the thread it is called on: where
   * the store does not write on its own (`writeApart`), and once it has stopped. Says how many rows
   * the batch kept.
   */
  closeBatch(at = Date.now()): number {
    this.here();
    return this.journal ? this.writer.closeBatch(this.journal, at, SCHEMA_VERSION) : 0;
  }

  /**
   * Closes the journal's open batch on the store's own thread, where it has one, and lets go of
   * batches closed before `keepFrom`. The batch has every save asked for before it.
   */
  closeBatchApart(keepFrom?: number): Promise<number> {
    return this.inTurn(() => {
      // Its time is taken once the saves before it are done: nothing in it is from later than it says.
      const at = Date.now();
      return this.apart('batch', { at, ...(keepFrom === undefined ? {} : { keepFrom }) }, () => {
        const rows = this.closeBatch(at);
        if (keepFrom !== undefined) this.journal?.prune(keepFrom);
        return rows;
      });
    });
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
    await this.copy(target);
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
      // A backup still waiting for its copy in the second folder goes at a later backup.
      if (name === pinned || this.holds?.(join(directory, name))) continue;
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
    this.afterBackup?.(target);
    return target;
  }

  /** Told of each backup once it is made, scheduled or kept: the server copies it to a second folder. */
  afterBackup: ((file: string) => void) | undefined;
  /** Whether a backup is still wanted, its copy not made yet: pruning leaves it till then. */
  holds: ((file: string) => boolean) | undefined;

  /**
   * A backup kept for a reason, which pruning never removes: the world as it
   * was before something that cannot be undone any other way.
   */
  async keep(directory: string, reason: string): Promise<string> {
    mkdirSync(directory, { recursive: true });
    const target = join(directory, keptName(reason));
    await this.copy(target);
    this.afterBackup?.(target);
    return target;
  }

  /** Copies the database, on the connection that writes to it: another's writing would start the copy over each time. */
  private copy(target: string): Promise<undefined> {
    const copying = this.apart('copy', { target }, async () => {
      // A thread ended in the middle of the copy leaves what it had made of it.
      for (const name of readdirSync(dirname(target)))
        if (name.startsWith(`${basename(target)}.`) && name.endsWith('.partial'))
          rmSync(join(dirname(target), name), { force: true });
      if (this.stopping) throw new Error('the server is stopping');
      await copyBackup(this.db, target);
      return undefined;
    });
    this.copies.add(copying);
    const over = (): void => void this.copies.delete(copying);
    copying.then(over, over);
    return copying;
  }

  /** The store's own thread, once asked for. */
  private thread: StoreThread | undefined;
  /** A thread that is going, until it has let go of the database. */
  private leaving: Promise<void> | undefined;
  /** How many things the thread has been asked: each is answered by its number. */
  private asked = 0;
  private checkpointing = false;
  /** Set once the store is asked to stop: no backup is begun from then on. */
  private stopping = false;
  private readonly copies = new Set<Promise<undefined>>();
  readonly writing: WritingStats = {
    running: false,
    runs: 0,
    lastMs: 0,
    maxMs: 0,
    stopped: undefined,
  };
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
   * From here on the database is written to on a thread of the store's own (store-worker.ts):
   * saves, the journal's batches, backups and, every so often, checkpoints. Nothing is written on
   * the game's connection meanwhile. Should the thread fail, all of it is done on the game's thread
   * again, and `trouble` is told why.
   */
  writeApart(
    checkpointMs = CHECKPOINT_EVERY_MS,
    trouble: (message: string) => void = () => undefined,
  ): void {
    // Not again while a failed thread is still being ended: stopping waits only for the one running.
    if (this.thread || this.leaving) return;
    const stopped = (why: string): void => {
      this.writing.stopped = this.checkpoints.stopped = why;
      trouble(why);
    };
    let worker: Worker;
    try {
      worker = new Worker(new URL('./store-worker.ts', import.meta.url), {
        workerData: {
          path: this.path,
          schema: SCHEMA_VERSION,
          journalled: this.journal !== undefined,
        },
      });
    } catch (error) {
      return stopped(`the thread that saves the world could not be started: ${messageOf(error)}`);
    }
    const timer = setInterval(() => this.checkpointNow(), checkpointMs);
    timer.unref();
    const thread: StoreThread = {
      worker,
      timer,
      waiting: new Map(),
      quit: (why) => {
        if (this.thread !== thread) return;
        // Waited for before anything is written here, so that the two never write at once.
        this.leaving = worker.terminate().then(
          () => void (this.leaving = undefined),
          () => void (this.leaving = undefined),
        );
        this.letGo(thread);
        stopped(why);
      },
    };
    this.thread = thread;
    this.writing.stopped = this.checkpoints.stopped = undefined;
    this.writing.running = this.checkpoints.running = true;
    this.checkpoints.everyMs = checkpointMs;
    worker.on('message', (answer: StoreAnswer) => {
      const asked = thread.waiting.get(answer.id);
      if (!asked) return;
      thread.waiting.delete(answer.id);
      if (thread.waiting.size === 0 && this.thread === thread) worker.unref();
      if ('error' in answer) asked.failed(new Error(answer.error));
      else asked.done(answer.made as never);
    });
    worker.on('error', (error) =>
      thread.quit(`the thread that saves the world failed: ${messageOf(error)}`),
    );
    worker.on('exit', (code) =>
      thread.quit(`the thread that saves the world stopped (exit code ${code})`),
    );
    // After the listeners, which would hold the process open again: it is held only while the thread is asked for something.
    worker.unref();
  }

  /** Forgets the thread: whoever waits for an answer it never gave is told so. */
  private letGo(thread: StoreThread): void {
    clearInterval(thread.timer);
    if (this.thread === thread) this.thread = undefined;
    this.writing.running = this.checkpoints.running = false;
    this.checkpointing = false;
    const waiting = [...thread.waiting.values()];
    thread.waiting.clear();
    for (const { failed } of waiting)
      failed(new ThreadGone('the thread that saves the world has stopped'));
  }

  /** Asks the store's thread for something. */
  private ask<W extends keyof StoreWork>(
    work: W,
    what: StoreWork[W]['ask'],
  ): Promise<StoreWork[W]['answer']> {
    return new Promise((resolve, reject) => {
      const thread = this.thread;
      if (!thread) return reject(new ThreadGone('the store has no thread of its own'));
      const id = ++this.asked;
      thread.worker.postMessage({ id, work, ...what } as unknown as StoreAsk);
      thread.waiting.set(id, { done: resolve, failed: reject });
      thread.worker.ref();
    });
  }

  /** Does something on the store's thread; `here`, where there is none or it goes before it answers. */
  private async apart<W extends keyof StoreWork>(
    work: W,
    what: StoreWork[W]['ask'],
    here: () => StoreWork[W]['answer'] | Promise<StoreWork[W]['answer']>,
  ): Promise<StoreWork[W]['answer']> {
    if (this.thread)
      try {
        return await this.ask(work, what);
      } catch (error) {
        if (!(error instanceof ThreadGone)) throw error;
      }
    if (this.leaving) await this.leaving;
    return here();
  }

  /** Refuses to write on the game's connection while the store's thread may be writing on its own. */
  private here(): void {
    if (this.thread || this.leaving)
      throw new Error('the world is saved on a thread of its own while the server runs');
  }

  /** Asks the store's thread for a checkpoint now, unless one is under way; false if there is no thread. */
  checkpointNow(): boolean {
    const thread = this.thread;
    if (!thread) return false;
    // One at a time: a slow disk does not pile them up.
    if (this.checkpointing) return true;
    this.checkpointing = true;
    const stats = this.checkpoints;
    this.ask('checkpoint', {}).then(
      (done) => {
        this.checkpointing = false;
        stats.runs++;
        stats.lastMs = done.ms;
        stats.maxMs = Math.max(stats.maxMs, done.ms);
        stats.walPages = done.log;
        stats.copiedPages = done.checkpointed;
      },
      (error: unknown) => {
        // Gone already: that has been told.
        if (!(error instanceof ThreadGone))
          thread.quit(`copying the world database failed: ${messageOf(error)}`);
      },
    );
    return true;
  }

  /**
   * Has the store's thread finish what it was asked and let go of the database, then copies what is
   * left in the -wal file into it. Saving is the game's thread's again: for a server stopping.
   */
  async stopWriting(waitMs = 30_000): Promise<void> {
    this.stopping = true;
    while (this.turns) await this.turns;
    const thread = this.thread;
    if (!thread) {
      if (this.leaving) await this.leaving;
      return void (await Promise.allSettled([...this.copies]));
    }
    const { worker } = thread;
    // Expected to go now, so that is no trouble; until it has, nothing is written here.
    this.thread = undefined;
    worker.ref();
    const late = setTimeout(() => void worker.terminate(), waitMs);
    this.leaving = new Promise<void>((resolve) => worker.once('exit', () => resolve())).then(() => {
      clearTimeout(late);
      this.leaving = undefined;
      this.letGo(thread);
    });
    worker.postMessage({ work: 'close' } satisfies StoreAsk);
    await this.leaving;
    // One cut short by that is told it was.
    await Promise.allSettled([...this.copies]);
    try {
      this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    } catch {
      // Left in the -wal file, it is read from there when the database is next opened.
    }
  }

  close(): void {
    const thread = this.thread;
    if (thread) {
      // Closed without stopWriting (a server that failed to start): the thread is ended at once.
      this.letGo(thread);
      void thread.worker.terminate();
    }
    this.db.close();
  }
}
