/**
 * The world database's checkpoints, on a thread of their own (SqliteStore.checkpointApart).
 *
 * The store writes in WAL mode: each save appends to the database's -wal file, and a checkpoint
 * copies what is there into the database itself and waits for the disk. Left to SQLite, that is
 * done inside whichever save's commit finds the -wal file grown past its limit, on the game's own
 * thread: a save of a few milliseconds becomes one of fifty or more. Here it is done on this
 * thread's own connection instead, so the game never waits on it.
 *
 * Each message asks for one passive checkpoint (one that never holds up the writer) and is
 * answered with how it went; a closing message closes the connection.
 */
import { parentPort, workerData } from 'node:worker_threads';
import { performance } from 'node:perf_hooks';
import { DatabaseSync } from 'node:sqlite';

/** What the thread is told to do. */
export type CheckpointAsk = 'checkpoint' | 'close';

/** How a checkpoint went: SQLite's figures, in pages of the -wal file, and its time. */
export interface CheckpointDone {
  /** True if another connection held what it needed, so it did not all get copied. */
  busy: boolean;
  /** Pages in the -wal file. */
  log: number;
  /** Of those, how many are now in the database. */
  checkpointed: number;
  ms: number;
  error?: string;
}

const { path } = workerData as { path: string };
const db = new DatabaseSync(path);
// A save in progress holds the database only briefly: wait for it rather than give up at once.
db.exec('PRAGMA busy_timeout = 5000;');
const checkpoint = db.prepare('PRAGMA wal_checkpoint(PASSIVE)');

parentPort?.on('message', (ask: CheckpointAsk) => {
  if (ask === 'close') {
    db.close();
    parentPort?.close();
    return;
  }
  const began = performance.now();
  try {
    const row = checkpoint.get() as { busy: number; log: number; checkpointed: number };
    parentPort?.postMessage({
      busy: row.busy !== 0,
      log: row.log,
      checkpointed: row.checkpointed,
      ms: performance.now() - began,
    } satisfies CheckpointDone);
  } catch (error) {
    parentPort?.postMessage({
      busy: false,
      log: -1,
      checkpointed: -1,
      ms: performance.now() - began,
      error: error instanceof Error ? error.message : String(error),
    } satisfies CheckpointDone);
  }
});
