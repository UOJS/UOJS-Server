/**
 * The world's change journal: what changed, a minute at a time, kept for so many hours, so that the
 * world can be started from any minute in that time and staff can look back at what a character had.
 *
 * It sits beside the world, in `journal.db`, apart from `world.db` so that backups stay the size of
 * the world. Each flush notes in the world itself which rows it wrote (`journal_pending`, in the same
 * transaction, so a crash loses nothing of it), and every minute those rows are read back as they
 * then are and written here as one batch, compressed. A batch is the state of every row that changed
 * in its minute, as at its end.
 *
 * Going back to a moment takes a backup made before it and lays over it, in order, every batch from
 * the one that was open when the backup was made (the world's `journal_seq`) to the moment's own.
 * Rows are whole and the newest wins, so laying a batch over a state that already has some of its
 * changes is harmless.
 *
 * Going back abandons what came after: those batches are deleted, the range is noted so that a
 * backup made in it (the world it left) is never taken as a starting point, and numbering carries on
 * past it, so a batch number is never used twice.
 */

import { existsSync, readdirSync, statSync } from 'node:fs';
import { deflateSync, inflateSync } from 'node:zlib';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const JOURNAL_FILE = 'journal.db';
/** How long a batch is kept open: the finest step the world can be taken back by. */
export const BATCH_MS = 60_000;

/** Each table's primary key, as the world database has it. */
export const TABLE_KEYS: Readonly<Record<string, readonly string[]>> = {
  meta: ['key'],
  accounts: ['key'],
  characters: ['serial'],
  items: ['serial'],
  spawners: ['id'],
  houses: ['serial'],
  corpses: ['serial'],
  script_data: ['system', 'key'],
  creatures: ['serial'],
};

/** A row as a batch keeps it: its table, its key, and the whole row, or null where it was deleted. */
export interface JournalRow {
  t: string;
  k: (string | number)[];
  r: Record<string, string | number | null> | null;
}

export interface Batch {
  seq: number;
  /** When it was closed, in milliseconds since 1970. */
  at: number;
  /** The world database's version its rows are in. */
  schema: number;
  count: number;
}

/** A backup the world can be started from, with the batch that was open as it was made. */
export interface Base {
  file: string;
  name: string;
  open: number;
}

export class Journal {
  private readonly db: DatabaseSync;
  readonly path: string;

  private constructor(db: DatabaseSync, path: string) {
    this.db = db;
    this.path = path;
  }

  static open(dataDir: string): Journal {
    const path = join(dataDir, JOURNAL_FILE);
    const db = new DatabaseSync(path);
    db.exec(`
      PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;
      CREATE TABLE IF NOT EXISTS batches (
        seq INTEGER PRIMARY KEY, at INTEGER NOT NULL, schema INTEGER NOT NULL,
        count INTEGER NOT NULL, rows BLOB NOT NULL   -- deflated JSON: JournalRow[]
      ) STRICT;
      CREATE INDEX IF NOT EXISTS batches_at ON batches(at);
      CREATE TABLE IF NOT EXISTS abandoned (
        from_seq INTEGER NOT NULL, to_seq INTEGER NOT NULL, at INTEGER NOT NULL, why TEXT NOT NULL
      ) STRICT;
    `);
    return new Journal(db, path);
  }

  /** Whether a data folder has a journal, without making one. */
  static exists(dataDir: string): boolean {
    return existsSync(join(dataDir, JOURNAL_FILE));
  }

  write(seq: number, at: number, schema: number, rows: readonly JournalRow[]): void {
    this.db
      .prepare(
        'INSERT OR REPLACE INTO batches (seq, at, schema, count, rows) VALUES (?, ?, ?, ?, ?)',
      )
      .run(seq, at, schema, rows.length, deflateSync(JSON.stringify(rows)));
  }

  /** The highest batch number ever given, kept or abandoned: the next is above it. */
  highest(): number {
    const kept = this.db.prepare('SELECT MAX(seq) AS n FROM batches').get() as { n: number | null };
    const gone = this.db.prepare('SELECT MAX(to_seq) AS n FROM abandoned').get() as {
      n: number | null;
    };
    return Math.max(kept.n ?? 0, gone.n ?? 0);
  }

  /** Every batch kept, oldest first, without their rows. */
  batches(): Batch[] {
    return this.db
      .prepare('SELECT seq, at, schema, count FROM batches ORDER BY seq')
      .all() as unknown as Batch[];
  }

  has(seq: number): boolean {
    return this.db.prepare('SELECT 1 AS one FROM batches WHERE seq = ?').get(seq) !== undefined;
  }

  /** The newest batch closed at or before a time. */
  momentAt(at: number): Batch | undefined {
    return this.db
      .prepare('SELECT seq, at, schema, count FROM batches WHERE at <= ? ORDER BY seq DESC LIMIT 1')
      .get(at) as Batch | undefined;
  }

  /** A batch's rows. */
  rows(seq: number): JournalRow[] {
    const found = this.db.prepare('SELECT rows FROM batches WHERE seq = ?').get(seq) as
      { rows: Uint8Array } | undefined;
    return found ? (JSON.parse(inflateSync(found.rows).toString('utf8')) as JournalRow[]) : [];
  }

  /** Lets go of batches closed before a time. Says how many went. */
  prune(before: number): number {
    return Number(this.db.prepare('DELETE FROM batches WHERE at < ?').run(before).changes);
  }

  /** The world went back: batches from `from` on are of a world left behind, and go. */
  abandon(from: number, why: string, upTo?: number): void {
    const to = Math.max(this.highest(), upTo ?? 0);
    if (to < from) return;
    this.db.prepare('DELETE FROM batches WHERE seq >= ?').run(from);
    this.db
      .prepare('INSERT INTO abandoned (from_seq, to_seq, at, why) VALUES (?, ?, ?, ?)')
      .run(from, to, Date.now(), why);
  }

  /** Every batch goes: a world whose history the journal cannot follow (started from a backup made without it). */
  clear(why: string, upTo?: number): void {
    const to = Math.max(this.highest(), upTo ?? 0);
    this.db.prepare('DELETE FROM batches').run();
    if (to > 0)
      this.db
        .prepare('INSERT INTO abandoned (from_seq, to_seq, at, why) VALUES (?, ?, ?, ?)')
        .run(1, to, Date.now(), why);
  }

  /** How big the journal is on disk, in bytes. */
  bytes(): number {
    const pages = this.db.prepare('PRAGMA page_count').get() as { page_count: number };
    const size = this.db.prepare('PRAGMA page_size').get() as { page_size: number };
    return pages.page_count * size.page_size;
  }

  close(): void {
    this.db.close();
  }
}

/** The batch a world database (or a backup of one) had open, and its version; undefined for one made without the journal. */
export function openBatchOf(
  file: string,
): { open: number; schema: number; quiet: boolean } | undefined {
  let db: DatabaseSync | undefined;
  try {
    db = new DatabaseSync(file, { readOnly: true });
    const schema = (db.prepare('PRAGMA user_version').get() as { user_version: number })
      .user_version;
    const row = db.prepare("SELECT value FROM meta WHERE key = 'journal_seq'").get() as
      { value: number } | undefined;
    if (!row) return undefined;
    let quiet = false;
    try {
      quiet = db.prepare('SELECT 1 FROM journal_pending LIMIT 1').get() === undefined;
    } catch {
      // Made before the journal: never quiet.
    }
    return { open: row.value, schema, quiet };
  } catch {
    return undefined;
  } finally {
    db?.close();
  }
}

/** What each backup file had open, by its path, kept while the file is unchanged (its size and time). */
const backupBatches = new Map<string, { stamp: string; of: ReturnType<typeof openBatchOf> }>();

/**
 * The batch a backup had open, as `openBatchOf` reads it, but opened only once while the file stays
 * as it is: the Backups page asks every few seconds, and a backup is never changed once made.
 */
function backupBatchOf(file: string): ReturnType<typeof openBatchOf> {
  let stamp: string;
  try {
    const stat = statSync(file);
    stamp = `${stat.size}:${stat.mtimeMs}`;
  } catch {
    backupBatches.delete(file);
    return undefined;
  }
  const known = backupBatches.get(file);
  if (known?.stamp === stamp) return known.of;
  const of = openBatchOf(file);
  backupBatches.set(file, { stamp, of });
  // Files deleted by the schedule are forgotten as the cache grows past what a backups folder holds.
  if (backupBatches.size > 500) backupBatches.delete(backupBatches.keys().next().value!);
  return of;
}

/**
 * The first moment a backup can be carried forward to: the batch it had open, if the journal still
 * has it (a backup of a world left behind does not). Made with nothing changed since the last batch
 * closed, it is the world as that batch left it, so it serves that moment too.
 */
function firstMoment(
  has: (seq: number) => boolean,
  of: { open: number; quiet: boolean },
): number | undefined {
  if (of.quiet && has(of.open - 1)) return of.open - 1;
  return has(of.open) ? of.open : undefined;
}

/**
 * The backup to start a moment from: the one made latest before the moment's batch closed whose
 * first moment the journal still has (kept, not abandoned), in the world's current version; or why
 * there is none.
 */
export function baseFor(
  journal: Journal,
  backupsDir: string,
  seq: number,
  schema: number,
): Base | string {
  const batches = new Map(journal.batches().map((one) => [one.seq, one]));
  if (!batches.has(seq)) return 'the journal does not have that moment';
  let best: Base | undefined;
  if (existsSync(backupsDir))
    for (const name of readdirSync(backupsDir)) {
      if (!/^(world|kept)-[A-Za-z0-9-]+\.db$/.test(name)) continue;
      const file = join(backupsDir, name);
      const of = openBatchOf(file);
      if (!of || of.schema !== schema) continue;
      const first = firstMoment((at) => batches.has(at), of);
      if (first === undefined || first > seq) continue;
      if (!best || of.open > best.open) best = { file, name, open: of.open };
    }
  if (!best) return 'no backup made before that moment can be carried forward to it';
  for (let at = best.open; at <= seq; at++) {
    const batch = batches.get(at);
    if (batch && batch.schema !== schema)
      return 'the world was updated after that moment, and the journal cannot carry it across';
  }
  return best;
}

/** How far back the world can be taken: the first and last moments with a backup to start from. */
export function reach(
  journal: Journal,
  backupsDir: string,
  schema: number,
): { from: number; to: number; moments: number } | undefined {
  const batches = journal.batches().filter((one) => one.schema === schema);
  if (batches.length === 0) return undefined;
  const opens: number[] = [];
  if (existsSync(backupsDir))
    for (const name of readdirSync(backupsDir)) {
      if (!/^(world|kept)-[A-Za-z0-9-]+\.db$/.test(name)) continue;
      const of = backupBatchOf(join(backupsDir, name));
      const first =
        of && of.schema === schema ? firstMoment((at) => journal.has(at), of) : undefined;
      if (first !== undefined) opens.push(first);
    }
  if (opens.length === 0) return undefined;
  const earliest = Math.min(...opens);
  const reachable = batches.filter((one) => one.seq >= earliest);
  if (reachable.length === 0) return undefined;
  return {
    from: reachable[0]!.at,
    to: reachable[reachable.length - 1]!.at,
    moments: reachable.length,
  };
}

/** Lays rows over a world database, newest winning: as a batch's rows are, in order. */
export function layOver(db: DatabaseSync, rows: readonly JournalRow[]): void {
  for (const { t, k, r } of rows) {
    const keys = TABLE_KEYS[t];
    if (!keys) continue;
    if (r === null) {
      db.prepare(`DELETE FROM ${t} WHERE ${keys.map((key) => `${key} = ?`).join(' AND ')}`).run(
        ...k,
      );
      continue;
    }
    const columns = Object.keys(r);
    db.prepare(
      `INSERT OR REPLACE INTO ${t} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
    ).run(...columns.map((column) => r[column] ?? null));
  }
}
