/** Draws the panel's pictures, on its own thread (pictures-thread.ts). */

import { parentPort } from 'node:worker_threads';
import type { MapSources } from '../world/tile-matrix.ts';
import { makePicture } from './pictures.ts';
import type { ToThread } from './pictures-thread.ts';

/** What each map sent so far is read from, by its number. */
const maps = new Map<number, MapSources>();

parentPort?.on('message', (told: ToThread & { id: number }) => {
  const { id } = told;
  try {
    if (!('map' in told)) {
      parentPort?.postMessage({ id, answer: makePicture(told.ask) });
      return;
    }
    if (told.tiles) maps.set(told.map, told.tiles);
    const tiles = maps.get(told.map);
    if (!tiles) throw new Error('a map it was never sent');
    parentPort?.postMessage({ id, answer: makePicture({ ...told.ask, tiles }) });
  } catch (error) {
    parentPort?.postMessage({
      id,
      failed: error instanceof Error ? (error.stack ?? error.message) : String(error),
    });
  }
});
