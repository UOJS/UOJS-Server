/**
 * The world database's own thread (SqliteStore.writeApart): everything that waits on the disk or
 * takes long in the database is done here, on the one connection that writes to it while the game
 * runs, and the game's thread never waits for it.
 *
 * - `save`: the rows a save gathered, in one transaction (world-writer.ts).
 * - `batch`: the change journal's minute closed, and batches past its time let go.
 * - `copy`: a backup, made a few pages at a time between saves.
 * - `checkpoint`: what the -wal file holds copied into the database. Left to SQLite, that is done
 *   inside whichever commit finds the file grown past its limit, and holds that save up.
 *
 * Each is asked by a number and answered by it, in the order asked but for copies, which go on
 * while others are done. `close` ends the thread once what came before it is done.
 */
import { dirname } from 'node:path';
import { performance } from 'node:perf_hooks';
import { DatabaseSync } from 'node:sqlite';
import { parentPort, workerData } from 'node:worker_threads';
import { copyBackup } from './backups.ts';
import { Journal } from './journal.ts';
import { WorldWriter, messageOf, type RowWrite, type Written } from './world-writer.ts';

/** What the thread is told to do, and what it answers each with. */
export interface StoreWork {
  save: { ask: { writes: RowWrite[] }; answer: Written };
  batch: { ask: { at: number; keepFrom?: number }; answer: number };
  copy: { ask: { target: string }; answer: undefined };
  checkpoint: { ask: object; answer: Checkpointed };
}

/** How a checkpoint went: SQLite's figures, in pages of the -wal file, and its time. */
export interface Checkpointed {
  /** Pages in the -wal file. */
  log: number;
  /** Of those, how many are now in the database. */
  checkpointed: number;
  ms: number;
}

export type StoreAsk =
  | { [W in keyof StoreWork]: { id: number; work: W } & StoreWork[W]['ask'] }[keyof StoreWork]
  | { work: 'close' };

export type StoreAnswer = { id: number; made: unknown } | { id: number; error: string };

const { path, schema, journalled } = workerData as {
  path: string;
  schema: number;
  journalled: boolean;
};
const port = parentPort!;
const db = new DatabaseSync(path);
// Another program looking into the database may hold it briefly: wait for it rather than give up at once.
db.exec('PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL; PRAGMA wal_autocheckpoint = 0;');
const writer = new WorldWriter(db);
writer.journalled = journalled;
const journal = journalled ? Journal.open(dirname(path)) : undefined;
const checkpoint = db.prepare('PRAGMA wal_checkpoint(PASSIVE)');
/** Copies being made: the database is not closed under them. */
const copying = new Set<Promise<void>>();

function run(ask: Exclude<StoreAsk, { work: 'close' }>): unknown {
  switch (ask.work) {
    case 'save':
      return writer.write(ask.writes);
    case 'batch': {
      if (!journal) return 0;
      const rows = writer.closeBatch(journal, ask.at, schema);
      if (ask.keepFrom !== undefined) journal.prune(ask.keepFrom);
      return rows;
    }
    case 'copy':
      return copyBackup(db, ask.target);
    case 'checkpoint': {
      const began = performance.now();
      const row = checkpoint.get() as { log: number; checkpointed: number };
      return {
        log: row.log,
        checkpointed: row.checkpointed,
        ms: performance.now() - began,
      } satisfies Checkpointed;
    }
  }
}

port.on('message', (ask: StoreAsk) => {
  if (ask.work === 'close') {
    void Promise.allSettled([...copying]).then(() => {
      journal?.close();
      db.close();
      port.close();
    });
    return;
  }
  const { id } = ask;
  const failed = (error: unknown): void =>
    port.postMessage({ id, error: messageOf(error) } satisfies StoreAnswer);
  try {
    const made = run(ask);
    if (!(made instanceof Promise)) {
      port.postMessage({ id, made } satisfies StoreAnswer);
      return;
    }
    const copy = made.then(
      () => port.postMessage({ id, made: undefined } satisfies StoreAnswer),
      failed,
    );
    copying.add(copy);
    void copy.finally(() => copying.delete(copy));
  } catch (error) {
    failed(error);
  }
});
