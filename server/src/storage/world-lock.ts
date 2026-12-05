import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { join } from 'node:path';

/**
 * One server to a world. Two that opened the same world.db would each save their own world over
 * the other's, a few rows at a time, and leave a mix of both. So a server takes the world's folder
 * as it starts, with a file saying who it is, and gives it back as it stops; a second one is
 * refused, saying why. A lock whose server is gone (it was ended, or the computer stopped) is
 * taken over.
 */

export const LOCK_FILE = 'world.lock';

export class WorldInUseError extends Error {}

interface Holder {
  pid: number;
  host: string;
  since: string;
}

/** Whether a process of this number is running on this computer. */
const running = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // Running, but another user's: it may not be signalled, and it is there.
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
};

const read = (file: string): Holder | undefined => {
  try {
    const held = JSON.parse(readFileSync(file, 'utf8')) as Partial<Holder>;
    return typeof held.pid === 'number' ? (held as Holder) : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Takes the world in `dataDir` for this process, and returns how to give it back. Throws
 * WorldInUseError when another server, running now, has it. This process taking it again (a
 * restart in place) is allowed.
 */
export function lockWorld(dataDir: string): () => void {
  mkdirSync(dataDir, { recursive: true });
  const file = join(dataDir, LOCK_FILE);
  const me: Holder = { pid: process.pid, host: hostname(), since: new Date().toISOString() };
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      writeFileSync(file, `${JSON.stringify(me)}\n`, { flag: 'wx' });
      let released = false;
      return () => {
        if (released) return;
        released = true;
        // Only our own: one taken over meanwhile is not ours to remove.
        if (read(file)?.pid === me.pid) rmSync(file, { force: true });
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    }
    const held = read(file);
    const ours = held?.pid === process.pid && held.host === me.host;
    const gone = held !== undefined && held.host === me.host && !running(held.pid);
    // Unreadable (it was being written as the computer stopped), ours, or its server gone: taken over.
    if (held === undefined || ours || gone) {
      rmSync(file, { force: true });
      continue;
    }
    throw new WorldInUseError(
      held.host === me.host
        ? `The world in ${dataDir} is in use by another server (process ${held.pid}, since ${held.since}). Stop that server first. If no server is using it, delete ${file}.`
        : `The world in ${dataDir} is in use by a server on ${held.host} (process ${held.pid}, since ${held.since}). Stop that server first. If no server is using it, delete ${file}.`,
    );
  }
  throw new WorldInUseError(`Could not take the world in ${dataDir}: ${file} keeps coming back.`);
}
