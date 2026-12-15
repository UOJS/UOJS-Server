/**
 * How much room is left on the drive a data folder is on, and what in that folder takes it.
 *
 * A full disk makes saves and backups fail. The free space is read now and then (every few
 * minutes, and when the panel asks, at most once a minute) with `statfs`, which costs next to
 * nothing; it is warned of once as it falls below the limit, and said again once it is back above.
 * What the folder holds (backups, logs, the world database and its write-ahead log) is read only
 * when the panel asks for it, never in the game loop, and is kept a minute too.
 *
 * A save that fails is said once, in words, with whether the disk is full; while it goes on failing
 * it is said again at most once a minute, and once more when saving works again. How saves are
 * made is not changed: what was not written is kept and written at the next save.
 */

import { lstat, readdir, stat, statfs } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import type { Logger } from '../log.ts';
import { reportStorageError } from './maintenance.ts';

const MB = 1024 * 1024;
/** How long a reading of the disk, or of what the folder holds, is used before it is read again. */
const KEPT_MS = 60_000;
/** How often the disk is looked at by itself. */
export const DISK_CHECK_MS = 5 * 60_000;
/** The free space is warned of below this many times the size of the newest backup, too. */
const BACKUPS_OF_ROOM = 3;
/** A save failing again and again is said at most this often. */
const SAVE_FAILED_SAID_MS = 60_000;

/** The free and whole space of the drive a path is on, in megabytes. */
export interface DiskReading {
  freeMb: number;
  totalMb: number;
}

export type ReadDisk = (path: string) => Promise<DiskReading>;

/** Reads the drive a path is on. */
export const readDisk: ReadDisk = async (path) => {
  const found = await statfs(path);
  return {
    freeMb: Math.floor((found.bavail * found.bsize) / MB),
    totalMb: Math.floor((found.blocks * found.bsize) / MB),
  };
};

/** How the drive stands, as last read. */
export interface DiskState extends DiskReading {
  /** The data folder, whose drive this is. */
  path: string;
  /** Under the limit (`why` says which). Never with the warning off. */
  low: boolean;
  /** `limit`: under the setting's megabytes; `backups`: under three times the newest backup. */
  why: 'limit' | 'backups' | null;
  /** The setting: warned below this many megabytes; 0 for off. */
  limitMb: number;
  /** The newest backup's size in megabytes, where there is one. */
  backupMb: number | null;
  checkedAt: string;
}

/** One thing in the data folder, with what it takes on disk. */
export interface DiskPart {
  name: string;
  mb: number;
}

/** Whether an error is a disk with no room left: the file system's, or SQLite's. */
export function isDiskFull(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === 'ENOSPC' || code === 'SQLITE_FULL') return true;
  const message = error instanceof Error ? error.message : String(error);
  return /ENOSPC|no space left on device|database or disk is full|SQLITE_FULL|not enough space on the disk/i.test(
    message,
  );
}

/** Megabytes to one decimal place. */
const mbOf = (bytes: number): number => Math.round((bytes / MB) * 10) / 10;

/** How deep, and how many things in all, the sizes are read: a folder past that is not walked further. */
const WALK_DEPTH = 16;
const WALK_MOST = 100_000;

/**
 * What a file or a folder takes, in bytes: a folder all it holds. A link (a junction too) counts as
 * nothing and is not followed: what it points to may be elsewhere, or counted already. One that goes
 * as it is read counts as nothing.
 */
async function sizeOf(path: string, left = { things: WALK_MOST }, depth = 0): Promise<number> {
  if (left.things <= 0) return 0;
  left.things--;
  try {
    const found = await lstat(path);
    if (found.isSymbolicLink()) return 0;
    if (!found.isDirectory()) return found.size;
    if (depth >= WALK_DEPTH) return 0;
    let total = 0;
    for (const entry of await readdir(path))
      total += await sizeOf(join(path, entry), left, depth + 1);
    return total;
  } catch {
    return 0;
  }
}

/** Each thing at the top of a folder, with what it takes, the largest first. */
export async function dataParts(dir: string): Promise<DiskPart[]> {
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  const parts: DiskPart[] = [];
  const left = { things: WALK_MOST };
  for (const name of names) {
    const bytes = await sizeOf(join(dir, name), left);
    if (bytes > 0) parts.push({ name, mb: mbOf(bytes) });
  }
  return parts.sort((a, b) => b.mb - a.mb || a.name.localeCompare(b.name));
}

/** The nearest folder of a path that is there: statfs needs one. */
async function nearestThere(path: string): Promise<string> {
  let at = resolve(path);
  for (;;) {
    try {
      await stat(at);
      return at;
    } catch {
      const up = dirname(at);
      if (up === at) return at;
      at = up;
    }
  }
}

export interface DiskWatchOptions {
  /** The data folder. */
  dir: string;
  /** Warn below this many megabytes free; 0 turns the warning off. */
  limitMb: () => number;
  /** The newest backup's size in bytes, where there is one. */
  newestBackupBytes?: () => number | null;
  /** Told once as the free space falls below the limit, until it is back above. */
  low: (state: DiskState) => void;
  log: Logger;
  read?: ReadDisk;
  now?: () => number;
}

/** Watches the free space of the drive a data folder is on. */
export class DiskWatch {
  private readonly options: DiskWatchOptions;
  private readonly read: ReadDisk;
  private readonly now: () => number;
  private state: DiskState | null = null;
  private checking: Promise<DiskState | null> | null = null;
  private partsKept: { at: number; parts: DiskPart[] } | null = null;
  private partsReading: Promise<DiskPart[]> | null = null;
  /** Whether it was last seen low: the warning is said once, until it is back above. */
  private wasLow = false;
  private failedSaid = false;
  private timer: NodeJS.Timeout | undefined;

  constructor(options: DiskWatchOptions) {
    this.options = options;
    this.read = options.read ?? readDisk;
    this.now = options.now ?? Date.now;
  }

  /** The drive as last read, without waiting: read again in the background where that was over a minute ago. */
  get last(): DiskState | null {
    if (!this.fresh()) void this.check();
    return this.state;
  }

  private fresh(): boolean {
    return this.state !== null && this.now() - Date.parse(this.state.checkedAt) < KEPT_MS;
  }

  /** Reads the drive, unless it was read within the minute (`force` reads it anyway). Null where it cannot be read. */
  check(force = false): Promise<DiskState | null> {
    // A reading under way (one forced as a setting changed, say) is waited for.
    if (!force && this.fresh() && !this.checking) return Promise.resolve(this.state);
    this.checking ??= this.readNow().finally(() => (this.checking = null));
    return this.checking;
  }

  private async readNow(): Promise<DiskState | null> {
    const { dir, log } = this.options;
    let reading: DiskReading;
    try {
      reading = await this.read(await nearestThere(dir));
    } catch (error) {
      // A system that cannot say: nothing is warned of, and the panel shows nothing.
      if (!this.failedSaid) {
        this.failedSaid = true;
        log.debug(`the free space of ${dir}'s drive cannot be read: ${String(error)}`);
      }
      return this.state;
    }
    const limitMb = Math.max(0, this.options.limitMb());
    let backupBytes: number | null = null;
    try {
      backupBytes = this.options.newestBackupBytes?.() ?? null;
    } catch {
      backupBytes = null;
    }
    const backupMb = backupBytes === null ? null : mbOf(backupBytes);
    const why =
      limitMb <= 0
        ? null
        : reading.freeMb < limitMb
          ? 'limit'
          : backupMb !== null && reading.freeMb < backupMb * BACKUPS_OF_ROOM
            ? 'backups'
            : null;
    const state: DiskState = {
      ...reading,
      path: resolve(dir),
      low: why !== null,
      why,
      limitMb,
      backupMb,
      checkedAt: new Date(this.now()).toISOString(),
    };
    this.state = state;
    if (state.low && !this.wasLow) {
      this.wasLow = true;
      log.warn(lowWords(state));
      try {
        this.options.low(state);
      } catch {
        // A listener's trouble is not the disk's.
      }
    } else if (!state.low && this.wasLow) {
      this.wasLow = false;
      log.info(`the drive of ${state.path} has room again: ${state.freeMb} MB free`);
    }
    return state;
  }

  /** What the data folder holds, the largest first: read when asked, kept a minute. */
  parts(): Promise<DiskPart[]> {
    if (this.partsKept && this.now() - this.partsKept.at < KEPT_MS)
      return Promise.resolve(this.partsKept.parts);
    this.partsReading ??= dataParts(this.options.dir)
      .then((parts) => {
        this.partsKept = { at: this.now(), parts };
        return parts;
      })
      .finally(() => (this.partsReading = null));
    return this.partsReading;
  }

  /** Reads the drive now, then every few minutes, until stopped. */
  start(everyMs = DISK_CHECK_MS): () => void {
    this.stop();
    void this.check(true);
    this.timer = setInterval(() => void this.check(true), everyMs);
    this.timer.unref();
    return () => this.stop();
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }
}

/** The warning, in words. */
export function lowWords(state: DiskState): string {
  return state.why === 'backups'
    ? `the drive of ${state.path} has ${state.freeMb} MB free, less than three backups' room (the newest is ${state.backupMb} MB): free some space, or keep fewer backups, before saves and backups fail`
    : `the drive of ${state.path} has ${state.freeMb} MB free, under the ${state.limitMb} MB warned of: free some space, or keep fewer backups, before saves and backups fail`;
}

/** What the panel and the API say of the drive: `parts` where they were read. */
export function diskView(
  state: DiskState | null,
  parts: DiskPart[] | null,
  options: { path?: boolean } = {},
): Record<string, unknown> | null {
  if (!state) return null;
  return {
    freeMb: state.freeMb,
    totalMb: state.totalMb,
    path: options.path === false ? null : state.path,
    low: state.low,
    why: state.why,
    limitMb: state.limitMb,
    backupMb: state.backupMb,
    checkedAt: state.checkedAt,
    parts,
  };
}

/** A save that failed, as it stands. */
export interface SaveFailing {
  message: string;
  diskFull: boolean;
  since: string;
  times: number;
}

/**
 * Says when saves fail, and when they work again: the first failure at once, in words; while they
 * go on failing, at most once a minute.
 */
export class SaveTrouble {
  failing: SaveFailing | null = null;
  private saidAt = 0;
  private readonly log: Logger;
  private readonly emit: (data: Record<string, unknown>) => void;
  private readonly now: () => number;

  constructor(log: Logger, emit: (data: Record<string, unknown>) => void, now = Date.now) {
    this.log = log;
    this.emit = emit;
    this.now = now;
  }

  /** A save failed: said, and told on the events the first time. */
  failed(error: unknown, what = 'the world'): void {
    const diskFull = isDiskFull(error);
    const message = diskFull
      ? `The disk is full: ${what} was not saved. What changed is kept and saved as soon as there is room: free some space on the drive (old backups and logs in the data folder).`
      : `Saving ${what} failed: ${error instanceof Error ? error.message : String(error)}. What changed is kept and tried again at the next save.`;
    const now = this.now();
    if (!this.failing) {
      this.failing = { message, diskFull, since: new Date(now).toISOString(), times: 1 };
      this.saidAt = now;
      reportStorageError(this.log, message);
      try {
        this.emit({ message, diskFull });
      } catch {
        // A listener's trouble is not the save's.
      }
      return;
    }
    this.failing = { ...this.failing, message, diskFull, times: this.failing.times + 1 };
    if (now - this.saidAt < SAVE_FAILED_SAID_MS) return;
    this.saidAt = now;
    reportStorageError(
      this.log,
      `${message} Saving has failed ${this.failing.times} times since ${this.failing.since}.`,
    );
  }

  /** A save worked: said, where saves had been failing. */
  saved(): void {
    if (!this.failing) return;
    this.log.info(
      `saving works again, after failing ${this.failing.times} ${this.failing.times === 1 ? 'time' : 'times'} since ${this.failing.since}`,
    );
    this.failing = null;
  }
}
