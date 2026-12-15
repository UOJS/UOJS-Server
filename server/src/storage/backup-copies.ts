/**
 * A copy of each backup in a second folder (`backupCopyDir`), ideally on another drive or a folder
 * that is synced elsewhere: a backup kept on the same disk as the world is lost with it.
 *
 * Each copy goes in a folder of the shard's own there, named for the shard and its id, under the
 * backup's own name, so restoring from one is copying it back into the backups folder. A backup
 * waiting for its copy is kept in the backups folder till the copy is done. It is made after the
 * backup, with the file system's own copy, off the game's thread: the game never waits for it. The
 * newest few scheduled backups are kept there as in the backups folder (`backupsToKeep`); a backup
 * kept for a reason (before a move to another era) is kept there for good too. Nothing is deleted
 * there but scheduled backups' copies in the shard's own folder. A copy that fails leaves the backup
 * as it was: it is said, shown on the Backups page, and told on the events, and the backup waits,
 * held in the backups folder and written down in the data folder, to be tried again at the next
 * backup and when the server starts (the newest MOST_WAITING scheduled ones at most).
 */

import { mkdir, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { basename, dirname, join, relative, resolve, isAbsolute, sep } from 'node:path';
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { randomBytes, randomUUID } from 'node:crypto';
import type { Logger } from '../log.ts';
import { isDiskFull } from './disk-space.ts';

/** A scheduled backup's name: the copies the folder keeps in turns. */
const SCHEDULED = /^world-[A-Za-z0-9-]+\.db$/;
/** A backup kept from before an update of UOJS (UPDATE_KEPT_REASON in backups.ts). */
const BEFORE_UPDATE = /^kept-before-update-[A-Za-z0-9-]+\.db$/;

/** How one copy went: made, failed for this backup, the folder itself takes nothing, or stopped. */
type CopyResult = 'copied' | 'failed' | 'folder' | 'stopped';

/** Copies a file as a stream, so a stopping server can end it part way. */
async function copyStream(from: string, to: string, signal: AbortSignal): Promise<void> {
  await pipeline(createReadStream(from), createWriteStream(to), { signal });
}

/** Whether a folder takes a small file now. */
async function writable(folder: string): Promise<boolean> {
  const probe = join(folder, `.uojs-probe-${randomUUID()}`);
  try {
    await writeFile(probe, '');
    await rm(probe, { force: true });
    return true;
  } catch {
    return false;
  }
}
/** Any backup's name: a scheduled one, or one kept for a reason. */
const ANY_BACKUP = /^(world|kept)-[A-Za-z0-9-]+\.db$/;

/** The last copy made, or tried. */
export interface CopyOutcome {
  file: string;
  at: string;
  ok: boolean;
  /** Why it failed, in words. */
  problem?: string;
  /** Where it was put. */
  to?: string;
}

/**
 * The folder of a shard's own in the copies' folder: its name in letters, digits and hyphens, for
 * people to read, then its id, so two shards of the same name never share one.
 */
export function shardFolderName(name: string, id: string): string {
  const readable =
    name
      .trim()
      .replace(/[^A-Za-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'shard';
  return `${readable}-${id}`;
}

/** The file in the data folder that holds the shard's id for its copies. */
const ID_FILE = 'backup-copy-id';

/**
 * The shard's own id for its copies' folder: made once and kept in its data folder, so it stays
 * through restarts and renames, and goes with the data folder if that is moved.
 */
export function backupCopyId(dataDir: string): string {
  const file = join(dataDir, ID_FILE);
  try {
    const kept = readFileSync(file, 'utf8').trim();
    if (/^[a-f0-9]{8}$/.test(kept)) return kept;
  } catch {
    // Not made yet.
  }
  const id = randomBytes(4).toString('hex');
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(file, `${id}\n`);
  return id;
}

/**
 * The path with every link in it followed, as far as it exists: the part not made yet is added
 * back on, so a folder still to be made is judged by where it will be.
 */
function realPathOf(path: string): string {
  const rest: string[] = [];
  let at = path;
  for (;;) {
    try {
      return join(realpathSync.native(at), ...rest.reverse());
    } catch {
      const up = dirname(at);
      if (up === at) return path;
      rest.push(basename(at));
      at = up;
    }
  }
}

/** What is wrong with a folder given for the copies, or nothing: it may not be in the data folder. */
export function backupCopyDirProblem(dir: string | null, dataDir: string): string | undefined {
  if (dir === null || dir === '') return undefined;
  if (typeof dir !== 'string') return 'backupCopyDir must be a folder, or empty for none';
  // Links followed both ways: a link outside that leads back into the data folder is inside it.
  const to = realPathOf(resolve(dir));
  const data = realPathOf(resolve(dataDir));
  const inside = relative(data, to);
  const outside = inside === '..' || inside.startsWith(`..${sep}`) || isAbsolute(inside);
  if (!outside)
    return 'backupCopyDir cannot be in the data folder: a copy is to be kept apart from the world, ideally on another drive';
  return undefined;
}

export interface BackupCopiesOptions {
  /** The folder for copies, from the settings: empty or null for none. */
  dir: () => string | null;
  /** The shard's name, which its folder there is named for. */
  name: () => string;
  /** The shard's id, which its folder there carries too (backupCopyId). */
  id: () => string;
  /** How many scheduled backups' copies to keep. */
  keep: () => number;
  log: Logger;
  /** Told when a copy fails. */
  failed: (outcome: CopyOutcome) => void;
  /**
   * Where the backups still to be copied are listed, in the data folder: a copy that failed, or
   * that a stop cut short, is tried again at the next backup and when the server starts.
   */
  pendingFile?: string;
  /** The backups folder, held whole when that list cannot be read: beside it by default. */
  backupsDir?: string;
  copy?: (from: string, to: string, signal: AbortSignal) => Promise<void>;
}

/**
 * How many scheduled backups wait for their copy at most, held in the backups folder beyond the
 * number kept. While the copies' folder keeps failing, older ones are let go: a dead drive does
 * not fill this one with held backups.
 */
export const MOST_WAITING = 3;

/** Copies each backup to the second folder, one at a time, in the order they were made. */
export class BackupCopies {
  last: CopyOutcome | null = null;
  /** Scheduled backups let go uncopied since the last copy that worked, as too many waited. */
  letGo = 0;
  private readonly options: BackupCopiesOptions;
  private turn: Promise<void> = Promise.resolve();
  /** The backups still to be copied, oldest first: each is held in the backups folder till then. */
  private pending: string[] = [];

  constructor(options: BackupCopiesOptions) {
    this.options = options;
    const file = options.pendingFile;
    if (!file || !existsSync(file)) return;
    try {
      const listed: unknown = JSON.parse(readFileSync(file, 'utf8'));
      if (!Array.isArray(listed)) throw new Error('it is not a list');
      this.pending = listed.filter(
        (one): one is string => typeof one === 'string' && ANY_BACKUP.test(basename(one)),
      );
    } catch (error) {
      // Not to be taken as none waiting: every backup in the backups folder waits, to be safe,
      // and the newest few are copied again.
      const backups = options.backupsDir ?? join(dirname(file), 'backups');
      try {
        this.pending = readdirSync(backups)
          .filter((name) => ANY_BACKUP.test(name))
          .map((name) => join(backups, name))
          .sort((a, b) => statSync(a).mtimeMs - statSync(b).mtimeMs);
      } catch {
        this.pending = [];
      }
      options.log.warn(
        `the list of backups still to be copied (${file}) could not be read (${error instanceof Error ? error.message : String(error)}): every backup here is held and copied again, to be safe`,
      );
    }
  }

  /** The backups still to be copied, oldest first. */
  waiting(): string[] {
    return this.pending.map((file) => basename(file));
  }

  /** Writes down what still waits, so a restart carries on with it. */
  private remember(): void {
    const file = this.options.pendingFile;
    if (!file) return;
    // Written beside it and put in its place, so a full disk or a stop never leaves it half written.
    const next = `${file}.next`;
    try {
      writeFileSync(next, `${JSON.stringify(this.pending, null, 2)}\n`);
      renameSync(next, file);
    } catch (error) {
      try {
        rmSync(next, { force: true });
      } catch {
        // Written over next time.
      }
      this.options.log.warn(
        `the list of backups still to be copied could not be written: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /** The folder copies go in now: the shard's own in the one set; null where none is set. */
  folder(): string | null {
    const dir = this.options.dir();
    if (!dir) return null;
    return join(resolve(dir), shardFolderName(this.options.name(), this.options.id()));
  }

  /** Whether a backup is still to be copied, so not to be removed from the backups folder yet. */
  holds(file: string): boolean {
    if (!this.folder()) return false;
    const key = resolve(file);
    return this.pending.some((one) => resolve(one) === key);
  }

  /**
   * Copies a backup that was just made, and any that still wait. Never throws: a failure is said,
   * kept and told, and the backup waits for the next try.
   */
  copy(file: string): Promise<void> {
    if (this.stopped) return Promise.resolve();
    if (!this.folder()) return this.resume();
    const key = resolve(file);
    if (!this.pending.some((one) => resolve(one) === key)) this.pending.push(key);
    // Too many scheduled backups waiting: the oldest are let go, to be pruned as usual. The one
    // being copied now is not among them: its copy is under way.
    // So are those from before updates, made again at each try of an update, past the number of
    // those kept: other kept backups (before an era) are made seldom and are each held.
    const overOf = (test: RegExp): string[] => {
      const some = this.pending.filter((one) => one !== this.active && test.test(basename(one)));
      return some.slice(0, Math.max(0, some.length - MOST_WAITING));
    };
    const over = [...overOf(SCHEDULED), ...overOf(BEFORE_UPDATE)];
    if (over.length > 0) {
      this.pending = this.pending.filter((one) => !over.includes(one));
      this.letGo += over.length;
      this.options.log.warn(
        `${over.length === 1 ? 'a backup' : `${over.length} backups`} could not be copied and ${over.length === 1 ? 'is' : 'are'} no longer held for it (${over.map((one) => basename(one)).join(', ')}): only the newest ${MOST_WAITING} wait while the copies' folder fails`,
      );
    }
    this.remember();
    return this.resume();
  }

  /** Tries again the copies that still wait, as the server starts. */
  resume(): Promise<void> {
    const next = this.turn.then(() => this.drain());
    this.turn = next;
    return next;
  }

  /**
   * Copies what waits, oldest first, each tried once: one that fails waits for the next try, and
   * the rest are tried still, unless the folder itself cannot be written to.
   */
  private async drain(): Promise<void> {
    if (this.stopped) return;
    if (!this.folder()) {
      // Copies turned off: nothing waits, and nothing is held.
      if (this.pending.length > 0) {
        this.pending = [];
        this.remember();
      }
      return;
    }
    const tried = new Set<string>();
    for (;;) {
      // The oldest not tried in this pass: others may have been added, or let go, meanwhile.
      const file = this.pending.find((one) => !tried.has(one));
      if (file === undefined || this.stopped) return;
      tried.add(file);
      let done: CopyResult = 'copied';
      if (existsSync(file)) {
        this.active = file;
        try {
          done = await this.copyNow(file);
        } finally {
          this.active = null;
        }
      }
      if (done === 'stopped') return;
      if (done === 'copied') {
        // Taken off by name.
        this.pending = this.pending.filter((one) => one !== file);
        this.remember();
      }
      // No point trying the rest where the folder itself takes nothing.
      if (done === 'folder') return;
    }
  }

  /** The backup being copied now, kept out of the letting go. */
  private active: string | null = null;
  /** Stops the copy under way, as the server stops. */
  private abort: AbortController | null = null;
  private stopped = false;

  /**
   * Ends the copy under way, leaving no partial file, and makes no more: for a server that stops
   * and did not wait for it. The backup stays waiting, for the server that starts next.
   */
  async stop(): Promise<void> {
    this.stopped = true;
    this.abort?.abort();
    await this.turn;
  }

  /** Copies one backup: whether it was copied, failed, or the folder itself takes nothing. */
  private async copyNow(file: string): Promise<CopyResult> {
    const folder = this.folder();
    if (!folder) return 'folder';
    const name = basename(file);
    const at = new Date().toISOString();
    const target = join(folder, name);
    const partial = `${target}.${randomUUID()}.partial`;
    const abort = new AbortController();
    this.abort = abort;
    let made = false;
    try {
      await mkdir(folder, { recursive: true });
      made = true;
      await (this.options.copy ?? copyStream)(file, partial, abort.signal);
      await rename(partial, target);
    } catch (error) {
      // A stream just ended may hold the file a moment longer on Windows.
      await rm(partial, { force: true, maxRetries: 5, retryDelay: 50 }).catch(() => undefined);
      if (abort.signal.aborted) return 'stopped';
      // Whether it is the folder, or this one backup: a folder that takes no small file is the folder.
      const folderAtFault = !made || isDiskFull(error) || !(await writable(folder));
      const problem = isDiskFull(error)
        ? `the drive of ${folder} is full`
        : error instanceof Error
          ? error.message
          : String(error);
      this.last = { file: name, at, ok: false, problem, to: folder };
      this.options.log.error(
        `the backup ${name} could not be copied to ${folder}: ${problem}. The backup itself is kept, and its copy is tried again at the next backup`,
      );
      try {
        this.options.failed(this.last);
      } catch {
        // A listener's trouble is not the copy's.
      }
      return folderAtFault ? 'folder' : 'failed';
    } finally {
      if (this.abort === abort) this.abort = null;
    }
    this.last = { file: name, at, ok: true, to: folder };
    this.letGo = 0;
    await this.prune(folder);
    return 'copied';
  }

  /** Keeps the newest scheduled backups' copies, as many as the backups folder keeps. */
  private async prune(folder: string): Promise<void> {
    try {
      const keep = Math.max(1, Math.floor(this.options.keep()) || 1);
      const names = await readdir(folder);
      // Partial copies a stopped server left behind.
      for (const name of names)
        if (name.endsWith('.partial') && ANY_BACKUP.test(name.replace(/\.[^.]+\.partial$/, '')))
          await rm(join(folder, name), { force: true });
      const old = names
        .filter((name) => SCHEDULED.test(name))
        .sort()
        .reverse()
        .slice(keep);
      for (const name of old) await rm(join(folder, name), { force: true });
    } catch (error) {
      this.options.log.warn(
        `the old backup copies in ${folder} could not be cleared: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /** The backups' copies there now, newest first. */
  async list(): Promise<string[]> {
    const folder = this.folder();
    if (!folder) return [];
    try {
      return (await readdir(folder))
        .filter((name) => ANY_BACKUP.test(name))
        .sort()
        .reverse();
    } catch {
      return [];
    }
  }

  /**
   * Waits for the copies under way, at most `withinMs`: true when they are done. One left unfinished
   * leaves a partial file in the folder, cleared after the next copy.
   */
  async settled(withinMs = Infinity): Promise<boolean> {
    if (!Number.isFinite(withinMs)) {
      await this.turn;
      return true;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<false>((done) => {
      timer = setTimeout(() => done(false), withinMs);
      timer.unref?.();
    });
    try {
      return await Promise.race([this.turn.then(() => true as const), late]);
    } finally {
      clearTimeout(timer);
    }
  }
}
