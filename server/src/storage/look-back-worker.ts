/** Looking back at a character, on its own thread (look-back.ts). */

import { parentPort, workerData } from 'node:worker_threads';
import { readAt } from './look-back.ts';

const { dataDir, backupsDir, serial, seq, schema } = workerData as {
  dataDir: string;
  backupsDir: string;
  serial: number;
  seq: number;
  schema: number;
};
parentPort?.postMessage(readAt(dataDir, backupsDir, serial, seq, schema));
