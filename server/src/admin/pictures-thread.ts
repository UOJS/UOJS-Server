import { Worker } from 'node:worker_threads';
import type { MapSources } from '../world/tile-matrix.ts';
import { HttpError } from './admin-api.ts';
import type { PictureAnswer, PictureAsk } from './pictures.ts';

/**
 * The thread the panel's pictures are drawn on: one for the process, begun
 * when a picture is first asked for and ended when none has been for a while,
 * and with it all it had read of the client's files. What is asked is drawn
 * in the order it is asked, and what a map is read from (which may be the
 * whole of it, held in memory) is sent with the first picture of it alone. Should the thread end of itself, what it had
 * still to draw fails, and the next picture begins another.
 */

/** How long the thread is kept with nothing to draw. */
const IDLE_MS = 60_000;
/** The most that may wait to be drawn: a browser asks for a few at a time, so this many is more than the staff of a shard look at. */
const MOST_WAITING = 100;

/** A map's picture without what the map is read from, which goes beside it. */
type Untold = { [K in 'map' | 'square']: Omit<Extract<PictureAsk, { kind: K }>, 'tiles'> };
export type ToThread =
  | { ask: Exclude<PictureAsk, { kind: 'map' | 'square' }> }
  | { ask: Untold['map'] | Untold['square']; map: number; tiles?: MapSources };

interface Waiting {
  resolve(answer: PictureAnswer): void;
  reject(error: Error): void;
}

interface Thread {
  worker: Worker;
  waiting: Map<number, Waiting>;
  /** The maps it has been sent, by what they are read from, each with its number there. */
  maps: Map<MapSources, number>;
  idle?: NodeJS.Timeout;
}

let thread: Thread | undefined;
let lastId = 0;

function begin(): Thread {
  const worker = new Worker(new URL('./pictures-worker.ts', import.meta.url));
  const mine: Thread = { worker, waiting: new Map(), maps: new Map() };
  const ended = (error: Error): void => {
    if (thread === mine) thread = undefined;
    clearTimeout(mine.idle);
    for (const one of mine.waiting.values()) one.reject(error);
    mine.waiting.clear();
  };
  worker.on('message', (said: { id: number; answer?: PictureAnswer; failed?: string }) => {
    const one = mine.waiting.get(said.id);
    mine.waiting.delete(said.id);
    if (mine.waiting.size === 0) {
      // Nothing to draw: it does not keep the process from ending, and goes after a while.
      worker.unref();
      mine.idle = setTimeout(() => {
        if (thread === mine) thread = undefined;
        void worker.terminate();
      }, IDLE_MS);
      mine.idle.unref();
    }
    if (said.answer) one?.resolve(said.answer);
    else one?.reject(new Error(`a picture could not be drawn: ${said.failed ?? 'nothing said'}`));
  });
  worker.on('error', (error) =>
    ended(error instanceof Error ? error : new Error(`the panel's pictures: ${String(error)}`)),
  );
  worker.on('exit', () => ended(new Error("the thread that draws the panel's pictures ended")));
  return mine;
}

/** What the thread is told of an ask: a map by its number, with what it is read from the first time. */
function told(mine: Thread, ask: PictureAsk): ToThread {
  if (ask.kind !== 'map' && ask.kind !== 'square') return { ask };
  const { tiles, ...rest } = ask;
  const known = mine.maps.get(tiles);
  if (known !== undefined) return { ask: rest, map: known };
  const map = mine.maps.size;
  mine.maps.set(tiles, map);
  return { ask: rest, map, tiles };
}

/** A picture, drawn on the thread. */
export function pictureOf(ask: PictureAsk): Promise<PictureAnswer> {
  return new Promise((resolve, reject) => {
    if (thread && thread.waiting.size >= MOST_WAITING)
      throw new HttpError(503, 'Too many pictures are being drawn. Try again in a moment.');
    const mine = (thread ??= begin());
    const id = ++lastId;
    mine.waiting.set(id, { resolve, reject });
    try {
      mine.worker.postMessage({ id, ...told(mine, ask) });
      // Only once it has something to draw: one that could not be sent leaves it to its rest.
      clearTimeout(mine.idle);
      mine.worker.ref();
    } catch (error) {
      mine.waiting.delete(id);
      reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
}
