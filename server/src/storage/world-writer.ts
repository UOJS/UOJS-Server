import { performance } from 'node:perf_hooks';
import type { DatabaseSync, StatementSync } from 'node:sqlite';
import { TABLE_KEYS, type Journal, type JournalRow } from './journal.ts';

/**
 * Writing to the world database: the rows a save has gathered, in one transaction, and the change
 * journal's batches read back from it. It knows nothing of the world, only of rows, so that it runs
 * as well on the store's own thread (store-worker.ts) as on the game's.
 */

export type SqlValue = string | number | bigint | null;

/** What each table's rows hold, its key first. */
const COLUMNS = {
  items: [
    'serial',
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
  ],
  characters: ['serial', 'name', 'map', 'x', 'y', 'z', 'direction', 'data'],
  accounts: [
    'key',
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
  ],
  spawners: ['id', 'kind', 'count', 'map', 'x', 'y', 'z', 'range', 'respawn_seconds', 'spec'],
  houses: ['serial', 'multi_id', 'owner', 'name', 'map', 'x', 'y', 'z', 'fittings'],
  creatures: ['serial', 'data'],
  corpses: ['serial', 'data'],
  meta: ['key', 'value'],
  script_data: ['system', 'key', 'value'],
} as const;

export type Table = keyof typeof COLUMNS;

/** One row to write (all its columns, in order) or, with `drop`, to delete (its key alone). */
export interface RowWrite {
  table: Table;
  drop: boolean;
  values: SqlValue[];
}

/** A row the database would not take for what it is: which of the writes given, and why. */
export interface RowRefused {
  at: number;
  message: string;
}

export interface Written {
  refused: RowRefused[];
  /** Milliseconds in writing the rows, and in the commit. */
  writeMs: number;
  commitMs: number;
}

export const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * Whether an error is about the row being written, and not the database: one of SQLite's constraint
 * errors (19, and its extended kinds), or an error with no SQLite code, which is JavaScript's own.
 */
export function isOfTheRow(error: unknown): boolean {
  const code = (error as { errcode?: unknown } | null | undefined)?.errcode;
  return typeof code !== 'number' || (code & 0xff) === 19;
}

export class WorldWriter {
  private readonly db: DatabaseSync;
  private readonly puts = new Map<Table, StatementSync>();
  private readonly drops = new Map<Table, StatementSync>();
  private readonly notePending: StatementSync;
  /** Whether each row written is noted for the change journal's next batch. */
  journalled = false;

  constructor(db: DatabaseSync) {
    this.db = db;
    for (const [table, columns] of Object.entries(COLUMNS) as [Table, readonly string[]][]) {
      const keys = TABLE_KEYS[table]!;
      const rest = columns.slice(keys.length);
      this.puts.set(
        table,
        db.prepare(
          `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})
         ON CONFLICT(${keys.join(', ')}) DO UPDATE SET ${rest.map((c) => `${c} = excluded.${c}`).join(', ')}`,
        ),
      );
      this.drops.set(
        table,
        db.prepare(`DELETE FROM ${table} WHERE ${keys.map((key) => `${key} = ?`).join(' AND ')}`),
      );
    }
    this.notePending = db.prepare('INSERT OR IGNORE INTO journal_pending (tbl, key) VALUES (?, ?)');
  }

  /** Deletes one row, by itself. */
  drop(table: Table, ...key: SqlValue[]): void {
    this.drops.get(table)!.run(...key);
  }

  /** Writes one of the world's numbers, by itself. */
  putMeta(key: string, value: number): void {
    this.puts.get('meta')!.run(key, value);
  }

  metaValue(key: string): number | undefined {
    const row = this.db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as
      { value: number } | undefined;
    return row?.value;
  }

  /** Runs `body` in a transaction: all of what it writes is kept, or none. */
  private whole<T>(body: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const made = body();
      this.db.exec('COMMIT');
      return made;
    } catch (error) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // The database has rolled back by itself, as it does when the disk is full: the first error is the one to tell.
      }
      throw error;
    }
  }

  /**
   * Writes rows in one transaction, in order. A row the database will not take for what it is is
   * passed over and told in the answer, so that it does not hold back all the rest. Trouble that is
   * not a row's (a full disk, a locked file) is thrown, with nothing written.
   */
  write(
    writes: readonly RowWrite[],
    around: { before?: () => void; after?: (refused: RowRefused[]) => void } = {},
  ): Written {
    const began = performance.now();
    let wroteAt = began;
    const refused: RowRefused[] = [];
    this.whole(() => {
      around.before?.();
      for (let at = 0; at < writes.length; at++) {
        const { table, drop, values } = writes[at]!;
        try {
          if (this.journalled)
            this.notePending.run(table, JSON.stringify(values.slice(0, TABLE_KEYS[table]!.length)));
          (drop ? this.drops : this.puts).get(table)!.run(...values);
        } catch (error) {
          if (!isOfTheRow(error)) throw error;
          refused.push({ at, message: messageOf(error) });
        }
      }
      around.after?.(refused);
      wroteAt = performance.now();
    });
    return { refused, writeMs: wroteAt - began, commitMs: performance.now() - wroteAt };
  }

  /**
   * Closes the journal's open batch: every row written since the last, read back as it now is (or
   * as deleted), goes to the journal as one batch, and the next is opened. Nothing written, nothing
   * is done. Says how many rows the batch kept.
   */
  closeBatch(journal: Journal, at: number, schema: number): number {
    const pending = this.db.prepare('SELECT tbl, key FROM journal_pending').all() as {
      tbl: string;
      key: string;
    }[];
    if (pending.length === 0) return 0;
    const open = this.metaValue('journal_seq') ?? journal.highest() + 1;
    const rows: JournalRow[] = [];
    // One question to a table, asked of each of its rows.
    const reads = new Map<string, StatementSync>();
    for (const { tbl, key } of pending) {
      const keys = TABLE_KEYS[tbl];
      if (!keys) continue;
      const k = JSON.parse(key) as (string | number)[];
      let read = reads.get(tbl);
      if (!read)
        reads.set(
          tbl,
          (read = this.db.prepare(
            `SELECT * FROM ${tbl} WHERE ${keys.map((one) => `${one} = ?`).join(' AND ')}`,
          )),
        );
      const row = read.get(...k) as Record<string, string | number | null> | undefined;
      rows.push({ t: tbl, k, r: row ?? null });
    }
    journal.write(open, at, schema, rows);
    // Should this fail, the batch is written again, whole, next time: the journal keeps the newer.
    this.whole(() => {
      this.db.exec('DELETE FROM journal_pending');
      this.putMeta('journal_seq', Math.max(open, journal.highest()) + 1);
    });
    return rows.length;
  }
}
