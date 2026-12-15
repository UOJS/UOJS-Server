import { execFile } from 'node:child_process';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { readDisk as readDiskNow, type ReadDisk } from './storage/disk-space.ts';
import { RUNNING, type VersionSource } from './version.ts';
import { shortOf } from './updates.ts';

/**
 * Update now: a copy of UOJS cloned with Git updates itself from the admin panel, as its owner
 * asks. In order, each step shown as it goes:
 *
 * 1. **Check**: Git is there, the folder is a clone on a branch that follows UOJS-Server on
 *    GitHub, none of its files were changed by hand (never thrown away: they are listed and it
 *    stops), the drive has room, and what is new is fetched (which changes no file) and can be
 *    taken by a fast-forward.
 * 2. **Back up**: every shard's world (or this shard's), as the Backups page does.
 * 3. **Update the files**: `git merge --ff-only` to the commit fetched. Never a reset, never forced.
 * 4. **Install packages**: `npm ci`, where `package-lock.json` changed.
 * 5. **Restart**: the countdown players are warned by, then UOJS starts again as a new process on
 *    the new files (login/main.ts, main.ts, launch.mjs).
 *
 * One at a time; it may be cancelled until the files are changed. Each run is written to a log
 * file in the data folder (logs/update-<time>.log), and how the last went to update.json beside
 * it, so a page opened again, or the process started again, still shows where it got to.
 */

/** The room an update needs on the drive: the new files, the packages, a backup. */
export const NEEDED_MB = 500;
/** How long a git command may take: a fetch over a slow line included. */
const GIT_MS = 5 * 60_000;
/** How long `npm ci` may take. */
const INSTALL_MS = 20 * 60_000;
/** The lines of a failing command told on the card. */
const TAIL_LINES = 12;
/** The reason the countdown gives the players. */
export const UPDATE_REASON = 'Updating UOJS';
/** The longest countdown an update may be given: half an hour. */
export const MOST_UPDATE_SECONDS = 1800;

/** A lock older than this was left by a process that died without taking it away. */
const LOCK_STALE_MS = 2 * 3600_000;
/** A claim on taking a stale lock away lasts moments; one this old was left by a process gone. */
const LOCK_CLAIM_STALE_MS = 60_000;

/**
 * An address with its user name and password taken out ("https://name:token@host/..." gives
 * "https://host/..."), and any such address in a line of what a command said: never written to
 * the card, the log or an event.
 */
export const withoutCredentials = (text: string): string =>
  text.replace(/\b([a-z][a-z0-9+.-]*:\/\/)[^/\s@]+@/gi, '$1');

/** UOJS-Server on GitHub, as a remote's address names it (https or ssh). */
const OUR_REMOTE =
  /^(?:https:\/\/|ssh:\/\/git@|git@)github\.com[/:]UOJS\/UOJS-Server(?:\.git)?\/?$/i;

export type UpdateStepKey = 'check' | 'backup' | 'files' | 'install' | 'restart';
export type UpdateStepState = 'waiting' | 'running' | 'done' | 'failed' | 'skipped';

export interface UpdateStep {
  key: UpdateStepKey;
  label: string;
  state: UpdateStepState;
  /** What it found or did, in words; null before it has. */
  detail: string | null;
}

/**
 * How a run stands:
 * - `running`: a step is under way;
 * - `restarting`: the files are updated, and the countdown to the restart is under way;
 * - `done`: it is over, and UOJS runs the new version, or was the newest already;
 * - `failed`: it stopped (`problem` says why);
 * - `cancelled`: it was called off before any file changed.
 */
export type UpdateRunState = 'running' | 'restarting' | 'done' | 'failed' | 'cancelled';

export interface UpdateRun {
  state: UpdateRunState;
  /** Who asked for it: an account, or a key. */
  by: string;
  startedAt: string;
  finishedAt: string | null;
  /** The commit it began at, and the one it updates to (null until it is known). */
  from: string | null;
  to: string | null;
  /** How many versions newer `to` is. */
  newer: number | null;
  steps: UpdateStep[];
  /** Why it stopped, where it did. */
  problem: string | null;
  /** The files changed by hand that kept it from updating. */
  changedFiles: string[];
  /** The countdown asked for, in seconds. */
  inSeconds: number;
  /** When the countdown to the restart ends, while it is under way. */
  restartAt: string | null;
  /** The log file in the data folder's logs. */
  logFile: string;
  /** The shards the login service ran as it went down, to be started again (folders). */
  shards: string[];
}

/** What the panel and the API are told of updating from the panel, where it is. */
export interface UpdateView {
  /** Whether Update now is offered here. */
  offered: boolean;
  /** Why it is not, in words; null where it is. */
  why: string | null;
  /** Whether the one asking may start it (the Owner, a login service's admin, a key). */
  mayStart: boolean;
  /** Whether UOJS starts again by itself after the update's restart, or stops and has to be started. */
  comesBack: boolean;
  /** Players in the game now, who the countdown warns. */
  players: number;
  /** The run under way, or the last one; null where there has been none. */
  run: UpdateRun | null;
  /** Whether the run under way may still be cancelled: before any file is changed. */
  cancellable: boolean;
}

export class UpdateError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** What a command answered. */
export interface CommandResult {
  ok: boolean;
  /** Its exit code, or null where it was ended or never started. */
  code: number | null;
  out: string;
  err: string;
  /** The program is not there (not installed, not on the PATH). */
  missing?: boolean;
  /** It ran out of time. */
  timedOut?: boolean;
}

/** Runs git in the UOJS folder. */
export type RunGit = (args: string[], timeoutMs?: number) => Promise<CommandResult>;
/** Installs the packages UOJS needs (`npm ci`) in a folder. */
export type Install = (root: string) => Promise<CommandResult>;

/** Runs a program without a shell, in a folder, within a time. */
function run(
  file: string,
  args: string[],
  cwd: string,
  timeoutMs: number,
  env: NodeJS.ProcessEnv = process.env,
): Promise<CommandResult> {
  return new Promise((done) => {
    execFile(
      file,
      args,
      { cwd, timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024, windowsHide: true, env },
      (error, stdout, stderr) => {
        const out = String(stdout);
        const err = String(stderr);
        if (!error) return done({ ok: true, code: 0, out, err });
        const failed = error as NodeJS.ErrnoException & { killed?: boolean; code?: unknown };
        done({
          ok: false,
          code: typeof failed.code === 'number' ? failed.code : null,
          out,
          err: err || failed.message,
          ...(failed.code === 'ENOENT' ? { missing: true } : {}),
          ...(failed.killed ? { timedOut: true } : {}),
        });
      },
    );
  });
}

/** Git, run in a folder: it never asks for a password on a terminal nobody watches. */
export function gitIn(root: string): RunGit {
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_ASK_YESNO: 'false' };
  return (args, timeoutMs = GIT_MS) => run('git', args, root, timeoutMs, env);
}

/** npm's own script beside this Node, as server/launch.mjs finds it; null where there is none. */
export function npmScript(execPath = process.execPath): string | null {
  const bin = dirname(execPath);
  const candidates = [
    join(bin, 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    join(bin, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  ];
  return candidates.find((path) => existsSync(path)) ?? null;
}

/** `npm ci`, run with this Node: no shell. */
export const npmInstall: Install = async (root) => {
  const npm = npmScript();
  if (!npm)
    return {
      ok: false,
      code: null,
      out: '',
      err: `npm was not found beside this Node.js (${process.execPath}).`,
      missing: true,
    };
  return run(process.execPath, [npm, 'ci', '--no-audit', '--no-fund'], root, INSTALL_MS);
};

/** Whether a process is still running. */
function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // Not ours to signal (EPERM) is still running.
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/** The last lines of what a command said, for the card and the log. */
export function tailOf(result: CommandResult, lines = TAIL_LINES): string[] {
  return withoutCredentials(`${result.out}\n${result.err}`)
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.trim() !== '')
    .slice(-lines);
}

/** What the place an update runs in gives it: set by the login service or the shard (attach). */
export interface UpdateHost {
  /**
   * Whether the restart asked for can be made, checked before anything changes: throws, in words,
   * where it cannot (a shard of an older UOJS that would restart at once instead of counting down).
   */
  ready?: (options: { inSeconds: number }) => Promise<void>;
  /** Backs up every shard's world (or this shard's): what was done, in words. Throws where it could not. */
  backup: () => Promise<string>;
  /**
   * Starts the countdown to the restart, which ends with UOJS going down to start again as a new
   * process: when it ends, and what it does, in words. Null where it was not started in a way that
   * allows that: the files are updated, and it is left to be started again by hand.
   */
  restart: (options: {
    inSeconds: number;
    by: string;
    /** Says what the restart waits for, as it goes. */
    say: (detail: string) => void;
  }) => Promise<{ at: string; detail: string; shards?: string[] } | null>;
  /** The restart was called off, with the process still up: the update is over, the old version runs on. */
  restartCalledOff?: () => boolean;
  /**
   * The files are about to change: nothing is to start on them (a shard staff start, a crash's
   * retry) until releaseStarts, once the new version's packages are in, or the update stopped.
   */
  holdStarts?: () => void;
  releaseStarts?: () => void;
  /** Players in the game now. */
  players: () => number;
  emit: (type: string, data: Record<string, unknown>) => void;
  log?: { info: (text: string) => void; warn: (text: string) => void };
}

/** Why Update now is not offered, in words, or null where it is. */
export function updateRefusal(where: {
  hosted: boolean;
  /** A shard on a login service: the service updates the folder, and starts it again. */
  onService: boolean;
  allowed: boolean;
  source: VersionSource | null;
}): string | null {
  if (where.hosted) return 'Your host updates UOJS here.';
  if (where.onService)
    return 'This shard is run by a login service: update UOJS from the Login service page, which updates the whole UOJS folder and starts every shard again.';
  if (where.source === 'image')
    return 'This copy of UOJS runs in Docker, which is updated by pulling the new image and starting it again: see How to update.';
  if (where.source === 'archive')
    return 'This copy of UOJS was downloaded as a zip, without Git, so the panel cannot update it: see How to update.';
  if (where.source !== 'git')
    return 'Which version this is cannot be told, so the panel cannot update it: see How to update.';
  if (!where.allowed)
    return 'Updating from the panel is turned off here: turn on Allow updates from the panel in the settings.';
  return null;
}

const STEP_LABELS: Readonly<Record<UpdateStepKey, string>> = {
  check: 'Check',
  backup: 'Back up',
  files: 'Update the files',
  install: 'Install packages',
  restart: 'Restart',
};

/** Words for a list: "A", "A and B", "A, B and C". */
export const listWords = (names: readonly string[]): string =>
  names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/** A step stopped the run: said so, with why. */
class Stop extends Error {
  readonly files: string[];
  constructor(message: string, files: string[] = []) {
    super(message);
    this.files = files;
  }
}

export class SelfUpdate {
  private readonly root: string;
  private readonly dataDir: string;
  private readonly git: RunGit;
  private readonly install: Install;
  private readonly readDisk: ReadDisk;
  private readonly ourRemote: (url: string) => boolean;
  private readonly running: () => string | null;
  private readonly now: () => number;
  private host: UpdateHost | undefined;
  /** The run under way, or the last. */
  private current: UpdateRun | null;
  /** Whether the run under way is to stop at the next step. */
  private cancelAsked = false;
  /** Whether the run under way has gone past the point a cancel can take back. */
  private committed = false;
  /** Events waiting for someone to tell: the end of an update, found as the process started again. */
  private pending: { type: string; data: Record<string, unknown> }[] = [];
  /** Whether events are told as they come (publish). */
  private published = false;
  /** The shards the login service ran before its update's restart, to be started again. */
  private toStart: string[] = [];
  /** Whether the host was told to hold starts while the files change (holdStarts). */
  private holdingStarts = false;
  /**
   * The files moved on, and the packages they need are not in yet (the install failed): starts stay
   * held until an install works (Update now again), or the process is started again (the launcher
   * installs them as it starts).
   */
  private packagesPending = false;
  /** The restart was called off while it was still being begun: settled once it has been. */
  private callOffAsked = false;
  /** The lock this process holds on the UOJS folder while it changes it, and what is in it. */
  private lock: { path: string; token: string } | null = null;

  constructor(options: {
    /** The UOJS folder: the one that holds `server`. */
    root: string;
    /** Where the log and the last run are kept. */
    dataDir: string;
    git?: RunGit;
    install?: Install;
    readDisk?: ReadDisk;
    /** Whether a remote's address is UOJS-Server's: for tests, which update from a folder. */
    ourRemote?: (url: string) => boolean;
    /** The commit this process runs, as it started. */
    running?: () => string | null;
    now?: () => number;
  }) {
    this.root = resolve(options.root);
    this.dataDir = options.dataDir;
    this.git = options.git ?? gitIn(this.root);
    this.install = options.install ?? npmInstall;
    this.readDisk = options.readDisk ?? readDiskNow;
    this.ourRemote = options.ourRemote ?? ((url) => OUR_REMOTE.test(url.trim()));
    this.running = options.running ?? (() => RUNNING.commit);
    this.now = options.now ?? Date.now;
    this.current = this.readLast();
    this.resume();
  }

  /** Where the update is carried out: called by the login service or the shard as it is made. */
  attach(host: UpdateHost): void {
    this.host = host;
  }

  /**
   * Tells the events kept until now (the end of an update, found as the process started again):
   * called once the API's webhooks are listening, so that they hear it. Later ones are told at once.
   */
  publish(): void {
    this.published = true;
    const host = this.host;
    if (host) for (const event of this.pending.splice(0)) host.emit(event.type, event.data);
  }

  /** The shards to start again after the login service's update: given once. */
  shardsToStart(): string[] {
    return this.toStart.splice(0);
  }

  /** Whether an update is under way. */
  get busy(): boolean {
    return this.current?.state === 'running' || this.current?.state === 'restarting';
  }

  /** The run under way or the last, as it stands now. */
  get last(): UpdateRun | null {
    this.noticeCalledOff();
    return this.current && structuredClone(this.current);
  }

  /** How it stands, for the panel and the API. */
  view(where: { why: string | null; mayStart: boolean; comesBack: boolean }): UpdateView {
    const run = this.last;
    return {
      offered: where.why === null,
      why: where.why,
      mayStart: where.mayStart,
      comesBack: where.comesBack,
      players: this.host?.players() ?? 0,
      run,
      cancellable: run?.state === 'running' && !this.committed,
    };
  }

  /**
   * Begins an update: checked, backed up, the files updated, packages installed, the restart
   * counted down. Gives back the run as it began; it goes on in the background, each step shown.
   */
  start(options: { by: string; inSeconds: number }): UpdateRun {
    if (this.busy) throw new UpdateError(409, 'UOJS is being updated already.');
    if (!this.host) throw new UpdateError(501, 'This server cannot be updated from the panel.');
    const { inSeconds } = options;
    if (!Number.isInteger(inSeconds) || inSeconds < 0 || inSeconds > MOST_UPDATE_SECONDS)
      throw new UpdateError(
        400,
        `"inSeconds" must be a whole number of seconds from 0 (now) to ${MOST_UPDATE_SECONDS}.`,
      );
    const startedAt = new Date(this.now()).toISOString();
    this.current = {
      state: 'running',
      by: options.by,
      startedAt,
      finishedAt: null,
      from: this.running(),
      to: null,
      newer: null,
      steps: (Object.keys(STEP_LABELS) as UpdateStepKey[]).map((key) => ({
        key,
        label: STEP_LABELS[key],
        state: 'waiting',
        detail: null,
      })),
      problem: null,
      changedFiles: [],
      inSeconds,
      restartAt: null,
      logFile: `update-${startedAt.replace(/[:.]/g, '-')}.log`,
      shards: [],
    };
    this.cancelAsked = false;
    this.committed = false;
    this.write(`${options.by} asked for an update, with the restart in ${inSeconds} seconds`);
    this.keep();
    this.tell('server.update-started', { from: this.current.from, by: options.by, inSeconds });
    void this.go(this.current);
    return structuredClone(this.current);
  }

  /** Calls the update under way off, where no file has been changed yet. */
  cancel(by: string): UpdateRun {
    const run = this.current;
    if (!run || run.state !== 'running') throw new UpdateError(409, 'No update is under way.');
    if (this.committed)
      throw new UpdateError(
        409,
        'The files are being updated already, so it cannot be cancelled: it goes on to the restart.',
      );
    this.cancelAsked = true;
    this.write(`${by} cancelled the update`);
    return structuredClone(run);
  }

  // ---- the steps ------------------------------------------------------------------------

  private async go(run: UpdateRun): Promise<void> {
    try {
      const plan = await this.step(run, 'check', () => this.check(run));
      if (plan === 'newest') return this.finish(run, 'done', null);
      this.stopIfCancelled(run);
      // Held from before the countdown check and the backups: a shard started meanwhile would be
      // neither asked nor backed up, yet restarted onto the new version. Let go if this stops.
      this.holdingStarts = true;
      this.host?.holdStarts?.();
      await this.step(run, 'backup', async () => {
        const host = this.host;
        if (!host) throw new Stop('This server cannot be backed up from here.');
        try {
          await host.ready?.({ inSeconds: run.inSeconds });
        } catch (error) {
          throw new Stop(
            `${error instanceof Error ? error.message : String(error)} Nothing was changed.`,
          );
        }
        try {
          return await host.backup();
        } catch (error) {
          throw new Stop(
            `No backup could be made, so nothing was changed: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      });
      this.stopIfCancelled(run);
      this.committed = true;
      await this.step(run, 'files', () => this.updateFiles(run));
      this.packagesPending = true;
      await this.step(run, 'install', () => this.installPackages(run));
      this.packagesPending = false;
      this.releaseLock();
      this.letStartsGo();
      await this.restart(run);
    } catch (error) {
      if (error instanceof Cancelled) return this.finish(run, 'cancelled', null);
      const problem =
        error instanceof Stop
          ? error.message
          : `Something went wrong: ${error instanceof Error ? error.message : String(error)}`;
      if (error instanceof Stop) run.changedFiles = error.files;
      if (!(error instanceof Stop))
        this.write(String(error instanceof Error ? error.stack : error));
      this.finish(run, 'failed', problem);
    }
  }

  /** Runs one step, showing it as under way, then done (its words) or failed. */
  private async step<T>(run: UpdateRun, key: UpdateStepKey, work: () => Promise<T>): Promise<T> {
    const step = run.steps.find((one) => one.key === key)!;
    step.state = 'running';
    this.write(`${step.label}...`);
    this.keep();
    try {
      const result = await work();
      if (step.state === 'running') {
        step.state = 'done';
        if (typeof result === 'string') step.detail = result;
      }
      if (step.detail) this.write(step.detail);
      this.keep();
      return result;
    } catch (error) {
      step.state = error instanceof Cancelled ? 'skipped' : 'failed';
      if (error instanceof Stop) step.detail = error.message;
      throw error;
    }
  }

  private stopIfCancelled(run: UpdateRun): void {
    if (!this.cancelAsked) return;
    for (const step of run.steps) if (step.state === 'waiting') step.state = 'skipped';
    throw new Cancelled();
  }

  /** A git command that must work: what it printed, or the run stopped with what it said. */
  private async mustGit(args: string[], what: string, raw = false): Promise<string> {
    const done = await this.git(args);
    this.write(`git ${args.join(' ')} -> ${done.ok ? 'ok' : `failed (${done.code ?? 'ended'})`}`);
    if (!done.ok) {
      for (const line of tailOf(done)) this.write(`  ${line}`);
      throw new Stop(
        done.timedOut
          ? `${what}: git took too long, and was stopped.`
          : `${what}: ${tailOf(done, 3).join(' ') || 'git failed'}`,
      );
    }
    return raw ? done.out : done.out.trim();
  }

  /** Step 1: whether it can update, and to what. "newest" where there is nothing to do. */
  private async check(run: UpdateRun): Promise<string | 'newest'> {
    const version = await this.git(['--version'], 30_000);
    if (!version.ok)
      throw new Stop(
        version.missing
          ? 'Git is not installed, or is not on the PATH, so UOJS cannot update itself. Install it from https://git-scm.com and start UOJS again, or update by hand.'
          : `Git could not be run: ${tailOf(version, 3).join(' ')}`,
      );
    const top = await this.git(['rev-parse', '--show-toplevel'], 30_000);
    if (!top.ok || !sameFolder(top.out.trim(), this.root))
      throw new Stop(
        'The UOJS folder is not a Git clone of its own, so it cannot be updated from here: see How to update.',
      );
    // Shards of their own sharing this folder update it one at a time.
    this.takeLock(await this.mustGit(['rev-parse', '--absolute-git-dir'], 'Git could not be read'));
    const branch = (
      await this.git(['symbolic-ref', '--quiet', '--short', 'HEAD'], 30_000)
    ).out.trim();
    if (!branch)
      throw new Stop(
        'The UOJS folder is not on a branch (Git says "detached HEAD"): run git checkout main in it, then try again.',
      );
    const remote = (
      await this.git(['config', '--get', `branch.${branch}.remote`], 30_000)
    ).out.trim();
    const merge = (
      await this.git(['config', '--get', `branch.${branch}.merge`], 30_000)
    ).out.trim();
    const remoteBranch = merge.startsWith('refs/heads/') ? merge.slice('refs/heads/'.length) : '';
    if (!remote || remote === '.' || !remoteBranch)
      throw new Stop(
        `The branch ${branch} does not follow a branch on GitHub, so there is nothing to update it from: run git branch --set-upstream-to=origin/main in the UOJS folder, then try again.`,
      );
    const url = (await this.git(['remote', 'get-url', remote], 30_000)).out.trim();
    if (!this.ourRemote(url))
      throw new Stop(
        `The branch ${branch} follows ${withoutCredentials(url) || remote}, not UOJS-Server on GitHub (https://github.com/UOJS/UOJS-Server), so the panel does not update it. Update it by hand.`,
      );
    // Never thrown away: someone's changes are theirs to keep, commit or undo.
    const status = await this.mustGit(
      ['status', '--porcelain', '--untracked-files=no'],
      'The files could not be checked',
      true,
    );
    const changed = status
      .split(/\r?\n/)
      .map((line) => line.slice(3).trim())
      .filter(Boolean);
    if (changed.length > 0)
      throw new Stop(
        `${changed.length === 1 ? 'A file of UOJS was' : `${changed.length} files of UOJS were`} changed on this machine, and an update would clash with ${changed.length === 1 ? 'it' : 'them'}: nothing was changed. Keep your own changes in your shard's scripts folder instead, then put UOJS's files back as they were (git checkout -- followed by the file, in the UOJS folder), or update by hand.`,
        changed.slice(0, 50),
      );
    let free: number | null = null;
    try {
      free = (await this.readDisk(this.root)).freeMb;
    } catch {
      // Not told on this system: gone on with, and git says so if it runs out.
    }
    if (free !== null && free < NEEDED_MB)
      throw new Stop(
        `The drive UOJS is on has ${free} MB free, and an update needs about ${NEEDED_MB} MB: free some space (old backups and logs in the data folders), then try again.`,
      );
    const head = await this.mustGit(['rev-parse', 'HEAD'], 'The version could not be read');
    // The folder may be ahead of what runs: an update whose install failed, or a git pull by hand.
    // It goes on from what runs, so that what the new version needs is installed, and it restarts.
    const running = this.running();
    const before =
      running && running !== head
        ? (await this.git(['merge-base', '--is-ancestor', running, head], 30_000)).ok
        : false;
    const from = before && running ? running : head;
    run.from = from;
    // A fetch changes no file: it only learns what is new.
    await this.mustGit(
      ['fetch', '--quiet', '--no-tags', remote, remoteBranch],
      `What is new could not be fetched from ${remote}`,
    );
    const to = await this.mustGit(
      ['rev-parse', 'FETCH_HEAD'],
      'What was fetched could not be read',
    );
    run.to = to;
    this.keep();
    if (to === from) {
      this.newest(run, 'This is the newest UOJS already: there is nothing to update.');
      return 'newest';
    }
    const ahead =
      to === head
        ? { ok: true }
        : await this.git(['merge-base', '--is-ancestor', head, to], 30_000);
    if (!ahead.ok) {
      const behind = await this.git(['merge-base', '--is-ancestor', to, head], 30_000);
      if (behind.ok) {
        this.newest(
          run,
          `This copy has every version on GitHub, and commits of its own besides: there is nothing to update.`,
        );
        return 'newest';
      }
      throw new Stop(
        `This copy has commits of its own that are not on GitHub, so it cannot simply be moved on to ${shortOf(to)}: nothing was changed. Update it by hand (git pull).`,
      );
    }
    const count = Number(
      (await this.git(['rev-list', '--count', `${from}..${to}`], 30_000)).out.trim(),
    );
    run.newer = Number.isInteger(count) ? count : null;
    if (head !== from)
      return `The folder is at ${shortOf(head)} already, but UOJS runs ${shortOf(from)}: it goes on to ${shortOf(to)}, installs what that needs, and restarts. ${free === null ? '' : `${free.toLocaleString('en')} MB free on the drive.`}`.trim();
    return `${branch} can move from ${shortOf(from)} to ${shortOf(to)}${run.newer ? `, ${run.newer === 1 ? 'one version' : `${run.newer} versions`} on` : ''}. ${free === null ? '' : `${free.toLocaleString('en')} MB free on the drive.`}`.trim();
  }

  /** Nothing to update: said, and over. */
  private newest(run: UpdateRun, words: string): void {
    const check = run.steps.find((one) => one.key === 'check')!;
    check.state = 'done';
    check.detail = words;
    for (const step of run.steps) if (step.state === 'waiting') step.state = 'skipped';
  }

  /** Step 3: the files moved on to the new version, by a fast-forward only. */
  private async updateFiles(run: UpdateRun): Promise<string> {
    const to = run.to!;
    const head = await this.mustGit(['rev-parse', 'HEAD'], 'The version could not be read');
    if (head === to) return `The files are at ${shortOf(to)} already.`;
    await this.mustGit(
      // An ignored file of someone's where the new version now tracks one is kept: git refuses instead.
      ['merge', '--ff-only', '--no-overwrite-ignore', '--quiet', to],
      `The files could not be moved on to ${shortOf(to)} (nothing was changed)`,
    );
    const now = await this.mustGit(['rev-parse', 'HEAD'], 'The version could not be read');
    if (now !== to)
      throw new Stop(
        `The files are at ${shortOf(now)}, not ${shortOf(to)} as fetched: update by hand.`,
      );
    return `The files are at ${shortOf(to)}.`;
  }

  /** Step 4: the packages, where the new version needs others. */
  private async installPackages(run: UpdateRun): Promise<string> {
    const changed = await this.mustGit(
      ['diff', '--name-only', run.from!, run.to!, '--', 'package-lock.json'],
      'What changed could not be read',
    );
    const step = run.steps.find((one) => one.key === 'install')!;
    if (!changed) {
      step.state = 'skipped';
      step.detail = 'The new version uses the same packages: nothing to install.';
      return step.detail;
    }
    this.write('package-lock.json changed: npm ci');
    const done = await this.install(this.root);
    for (const line of tailOf(done, 40)) this.write(`  ${line}`);
    if (!done.ok) {
      const tail = tailOf(done, 6);
      throw new Stop(
        `The files are at ${shortOf(run.to!)}, but installing the packages it needs (npm ci) ${done.timedOut ? 'took too long, and was stopped' : 'failed'}${tail.length ? `: ${tail.join(' ')}` : '.'} UOJS goes on running the old version. Check the internet connection, then press Update now again, which installs them and restarts; or stop UOJS and start it with its launcher (Start UOJS), which installs them too.${this.host?.holdStarts ? ' Until then the shards the login service runs wait to start: one started, or one starting again after it stopped unasked, starts once the packages are in.' : ''}`,
      );
    }
    return 'The packages the new version needs are installed.';
  }

  /** Step 5: the countdown, then UOJS goes down to start again on the new files. */
  private async restart(run: UpdateRun): Promise<void> {
    const step = run.steps.find((one) => one.key === 'restart')!;
    step.state = 'running';
    this.keep();
    const host = this.host;
    const say = (detail: string): void => {
      if (step.detail === detail) return;
      step.detail = detail;
      this.write(detail);
      this.keep();
    };
    let begun: Awaited<ReturnType<UpdateHost['restart']>> = null;
    this.callOffAsked = false;
    try {
      begun = host ? await host.restart({ inSeconds: run.inSeconds, by: run.by, say }) : null;
    } catch (error) {
      step.state = 'failed';
      throw new Stop(
        `The files are at ${shortOf(run.to!)}, but the restart could not begin: ${error instanceof Error ? error.message : String(error)} The old version runs until UOJS is started again.`,
      );
    }
    if (!begun) {
      step.state = 'skipped';
      step.detail =
        'This server was not started in a way that lets the panel restart it: stop UOJS and start it again to run the new version.';
      this.write(step.detail);
      return this.finish(run, 'done', null, { restarted: false });
    }
    run.state = 'restarting';
    run.restartAt = begun.at;
    run.shards = begun.shards ?? [];
    say(begun.detail);
    this.host?.log?.info(`UOJS is updated to ${shortOf(run.to!)}: ${begun.detail}`);
    // Called off while it was being begun: settled now, once.
    if (this.callOffAsked) this.calledOff();
  }

  /** A run is over: kept, logged and told. */
  private finish(
    run: UpdateRun,
    state: 'done' | 'failed' | 'cancelled',
    problem: string | null,
    extra: Record<string, unknown> = {},
  ): void {
    this.releaseLock();
    if (!this.packagesPending) this.letStartsGo();
    run.state = state;
    run.problem = problem;
    run.finishedAt = new Date(this.now()).toISOString();
    run.restartAt = null;
    this.write(
      state === 'failed'
        ? `The update failed: ${problem}`
        : state === 'cancelled'
          ? 'The update was cancelled: nothing was changed.'
          : 'The update is done.',
    );
    this.keep();
    if (state === 'failed') this.host?.log?.warn(`the update of UOJS failed: ${problem}`);
    this.tell('server.update-finished', {
      ok: state === 'done',
      cancelled: state === 'cancelled',
      from: run.from,
      to: run.to,
      by: run.by,
      problem,
      // Whether the UOJS folder moved on, whatever came after (a failed install included).
      changed: run.steps.some((step) => step.key === 'files' && step.state === 'done'),
      ...extra,
    });
  }

  /**
   * Takes the lock on the UOJS folder, in its git folder: another process updating it (a shard
   * of its own beside this one) stops this run. A lock left by a process that is gone, or older
   * than two hours, is taken over.
   */
  private takeLock(gitDir: string): void {
    const path = join(gitDir, 'uojs-update.lock');
    const token = JSON.stringify({
      pid: process.pid,
      at: new Date(this.now()).toISOString(),
      dataDir: this.dataDir,
    });
    // Three goes: one may clear a claim left behind, one take the stale lock away, one take it.
    for (let tries = 0; tries < 3; tries++) {
      try {
        writeFileSync(path, token, { flag: 'wx' });
        this.lock = { path, token };
        return;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      }
      let raw = '';
      let held: { pid?: unknown; at?: unknown } = {};
      try {
        raw = readFileSync(path, 'utf8');
        held = JSON.parse(raw) as typeof held;
      } catch {
        // Unreadable: half written, or not ours. Its age decides.
      }
      const since = typeof held.at === 'string' ? Date.parse(held.at) : Number.NaN;
      const stale =
        !Number.isFinite(since) ||
        this.now() - since > LOCK_STALE_MS ||
        (typeof held.pid === 'number' && !alive(held.pid));
      if (!stale)
        throw new Stop(
          `Another UOJS process${typeof held.pid === 'number' ? ` (process ${held.pid})` : ''} is updating this UOJS folder, since ${new Date(since).toLocaleString('en-GB')}: nothing was changed. Wait for it to finish, then try again if it is still needed.`,
        );
      this.takeAwayStale(path, raw);
    }
    throw new Stop('The UOJS folder could not be locked for the update: try again.');
  }

  /**
   * Takes a stale lock away, one process at a time: two finding it stale together could otherwise
   * both take it away, the second removing the lock the first had just made. The one that holds
   * the claim file looks again and removes the lock only if it is still the stale one it read.
   */
  private takeAwayStale(path: string, raw: string): void {
    const claim = `${path}.claim`;
    try {
      writeFileSync(claim, String(process.pid), { flag: 'wx' });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      // Left by a process that stopped part-way: a claim lives only moments.
      try {
        if (this.now() - statSync(claim).mtimeMs > LOCK_CLAIM_STALE_MS) unlinkSync(claim);
      } catch {
        // Gone already.
      }
      return;
    }
    try {
      let now = '';
      try {
        now = readFileSync(path, 'utf8');
      } catch {
        return; // Taken away already: the next try takes the folder.
      }
      if (now !== raw) return; // Another took it over meanwhile: the next try says who.
      unlinkSync(path);
      this.write(`a lock left by a process that is gone was taken away: ${path}`);
    } finally {
      try {
        unlinkSync(claim);
      } catch {
        // Gone already.
      }
    }
  }

  /** Starts held while the files changed are let go. */
  private letStartsGo(): void {
    if (!this.holdingStarts) return;
    this.holdingStarts = false;
    this.host?.releaseStarts?.();
  }

  /** The lock let go: only this process's own. */
  private releaseLock(): void {
    const lock = this.lock;
    if (!lock) return;
    this.lock = null;
    try {
      if (readFileSync(lock.path, 'utf8') === lock.token) unlinkSync(lock.path);
    } catch {
      // Gone already.
    }
  }

  /** An event, now or once there is someone to tell. */
  private tell(type: string, data: Record<string, unknown>): void {
    if (this.host && this.published) this.host.emit(type, data);
    else this.pending.push({ type, data });
  }

  /** The countdown to the update's restart was called off: the update is over, on the old version. */
  private noticeCalledOff(): void {
    if (this.current?.state === 'restarting' && this.host?.restartCalledOff?.()) this.calledOff();
  }

  /**
   * The countdown to the update's restart was called off (by staff, on a shard or the service):
   * the update is over, with the files updated and the old version running until UOJS is started again.
   */
  calledOff(): void {
    const run = this.current;
    // Still being begun: settled as soon as it has been (restart).
    if (run?.state === 'running' && run.steps.at(-1)?.state === 'running') {
      this.callOffAsked = true;
      return;
    }
    if (run?.state !== 'restarting') return;
    this.callOffAsked = false;
    const step = run.steps.find((one) => one.key === 'restart')!;
    step.state = 'skipped';
    step.detail = `The restart was cancelled. The files are at ${shortOf(run.to!)}, but the old version runs until UOJS is started again.`;
    this.write(step.detail);
    this.finish(run, 'done', null, { restarted: false });
  }

  /**
   * As the process starts: an update that was restarting is over (done where this runs the version
   * it updated to); one that was under way when the process stopped failed where it was.
   */
  private resume(): void {
    const run = this.current;
    if (!run) return;
    if (run.state === 'restarting') {
      const step = run.steps.find((one) => one.key === 'restart')!;
      this.toStart = run.shards;
      if (run.to !== null && this.running() === run.to) {
        step.state = 'done';
        step.detail = `UOJS started again on ${shortOf(run.to)}.`;
        this.write(step.detail);
        this.finish(run, 'done', null, { restarted: true });
      } else {
        step.state = 'failed';
        this.finish(
          run,
          'failed',
          `UOJS started again on ${this.running() ? shortOf(this.running()!) : 'a version that cannot be told'}, not ${run.to ? shortOf(run.to) : 'the new version'}.`,
        );
      }
    } else if (run.state === 'running') {
      const at = run.steps.find((one) => one.state === 'running');
      if (at) at.state = 'failed';
      this.finish(
        run,
        'failed',
        `UOJS stopped while it was updating${at ? `, at ${at.label}` : ''}. ${run.steps.some((one) => one.key === 'files' && one.state === 'done') ? 'The files were updated: start UOJS with its launcher, which installs what the new version needs.' : 'No file was changed.'}`,
      );
    }
  }

  // ---- kept on disk ---------------------------------------------------------------------

  private get statusFile(): string {
    return join(this.dataDir, 'update.json');
  }

  private readLast(): UpdateRun | null {
    try {
      const kept = JSON.parse(readFileSync(this.statusFile, 'utf8')) as UpdateRun;
      return kept && typeof kept === 'object' && Array.isArray(kept.steps) ? kept : null;
    } catch {
      return null;
    }
  }

  /** The run as it stands, written so that a reload, or the process started again, finds it. */
  private keep(): void {
    if (!this.current) return;
    try {
      mkdirSync(this.dataDir, { recursive: true });
      const temporary = `${this.statusFile}.tmp`;
      writeFileSync(temporary, `${JSON.stringify(this.current, null, 2)}\n`);
      renameSync(temporary, this.statusFile);
    } catch (error) {
      this.host?.log?.warn(`the update's progress could not be written: ${String(error)}`);
    }
  }

  /** A line in the run's log file. */
  private write(line: string): void {
    const run = this.current;
    if (!run) return;
    try {
      const dir = join(this.dataDir, 'logs');
      mkdirSync(dir, { recursive: true });
      appendFileSync(join(dir, run.logFile), `${new Date(this.now()).toISOString()} ${line}\n`);
    } catch {
      // A log that cannot be written does not stop the update: the card still shows each step.
    }
  }
}

/** The run was cancelled between steps. */
class Cancelled extends Error {}

/** Whether two paths are the same folder, as the system resolves them. */
function sameFolder(a: string, b: string): boolean {
  const real = (path: string): string => {
    try {
      return realpathSync.native(path);
    } catch {
      return resolve(path);
    }
  };
  const one = real(a);
  const two = real(b);
  return process.platform === 'win32' ? one.toLowerCase() === two.toLowerCase() : one === two;
}
