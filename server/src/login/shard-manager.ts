import { fork, type ChildProcess } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Logger } from '../log.ts';
import { suggestedContentDir } from '../world/content.ts';
import { shardClientDir } from './client-check.ts';
import type { Hosted } from './hosted.ts';
import { writeSettingsFile } from '../settings-file.ts';
import { reportStorageError } from '../storage/maintenance.ts';
import { RESTART_EXIT_CODE } from '../admin/restarts.ts';

/**
 * The shards a login service made, and runs: each in a folder of its own
 * under `shardsDir` (server/shards/<folder>/), its config.json beside its
 * data folder. The service starts them as it starts, starts again one that
 * stops without being asked to, and its panel starts, stops and restarts
 * each. A shard is stopped by asking it, over the channel the service keeps
 * to it, so that it saves first, on every system.
 *
 * The manager outlives the service restarting in its process: its shards run
 * on meanwhile, and the players on them play on.
 */

/** The server folder: where a shard is started from, so its scripts and content are where its config says. */
const SERVER_DIR = fileURLToPath(new URL('../../', import.meta.url));
const MAIN = join(SERVER_DIR, 'src', 'main.ts');
/** Lines of a shard's output kept for the panel, the newest last. */
const LINES_KEPT = 200;
/**
 * An exit code as the process gave it: Windows reports a negative one, such as -1 for a process
 * ended from outside, as a large positive number (4294967295).
 */
export function signedExitCode(code: number | null): number | null {
  return code !== null && code > 0x7fffffff && code <= 0xffffffff ? code - 0x1_0000_0000 : code;
}

/** Stops in a row without being asked within this long: past them, it is left stopped as crashed. */
const CRASH_WINDOW_MS = 5 * 60_000;
const CRASHES_KEPT = 5;
/** How long a shard is given to save and stop before it is ended. */
const STOP_MS = 30_000;
/**
 * How long a shard whose last save fails is waited for in all, while it says it is trying again,
 * before it is ended.
 */
const SAVE_WAIT_MS = 15 * 60_000;
const KILL_WAIT_MS = 5_000;

/** A shard's word that its last save failed and it tries again (main.ts), or null. */
function savingSaid(message: unknown): { reason: string; retryMs: number } | null {
  if (typeof message !== 'object' || message === null) return null;
  const { type, reason, retryMs } = message as Record<string, unknown>;
  if (type !== 'saving') return null;
  return {
    reason: typeof reason === 'string' ? reason : 'its save failed.',
    retryMs: typeof retryMs === 'number' && retryMs > 0 ? retryMs : 60_000,
  };
}
const ARCHIVE_FOLDER = 'deleted';
/** How long a stop unasked is warned of on the panel. */
const CRASH_SHOWN_MS = 60 * 60_000;
/** Lines of what a shard printed last, sent with the event of its stopping unasked. */
const CRASH_LINES = 20;
/** How long the rest of what a shard printed is waited for, after it stopped, before its stop is told. */
const LAST_LINES_WAIT_MS = 1000;

/** Where the service's own shards are reached: where they listen, and the address players are sent to. */
export interface ServiceReach {
  host: string;
  publicAddress: string;
}

export type ShardState = 'running' | 'starting' | 'stopping' | 'stopped' | 'crashed';

export interface ManagedShard {
  /** Its folder's name under shardsDir. */
  folder: string;
  name: string;
  port: number;
  state: ShardState;
  /** Started with the service, and started again when it stops unasked. */
  enabled: boolean;
  pid: number | null;
  /** When it last started, and how many times it stopped unasked lately. */
  startedAt: string | null;
  crashes: number;
  /** The last of what it printed. */
  output: string[];
  /** Its last stop unasked, within the last hour and not dismissed on the panel; null for none. */
  crash: CrashNote | null;
  /** While it stops: why its last save failed, as it tries again; null otherwise. */
  saving: string | null;
}

/** A shard's stop unasked, as the service's panel warns of it. */
export interface CrashNote {
  /** When, as an ISO time. */
  at: string;
  exitCode: number | null;
  signal: string | null;
  /** How many times it has stopped unasked in five minutes. */
  crashes: number;
  /** Being started again, rather than left stopped. */
  restarting: boolean;
  /** The last of what it printed before it stopped. */
  lines: string[];
}

interface Running {
  child: ChildProcess;
  asked: boolean;
}

/** A shard's folder name from its name: lowercase letters, digits and dashes. */
export function folderOf(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Whether nothing listens on a port of this machine. */
export function portFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.once('error', () => resolve(false));
    probe.listen(port, '0.0.0.0', () => probe.close(() => resolve(true)));
  });
}

export class ShardManager {
  readonly root: string;
  private log: Logger;
  private readonly running = new Map<string, Running>();
  private readonly shards = new Map<string, ManagedShard>();
  private readonly crashTimes = new Map<string, number[]>();
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private stopping = false;
  /**
   * While UOJS is being updated (self-update.ts): a shard that restarts itself is not started again,
   * on the files half-way between versions, but waits for the login service to start again on them.
   */
  private holdingRestarts = false;
  /**
   * While an update changes the UOJS folder and installs its packages: no shard starts on files
   * half-way between versions. Each start asked for meanwhile (by staff, a crash's retry, a shard
   * restarting itself) waits here, by folder, and is made once the update lets go.
   */
  private holdingStarts = false;
  private readonly waitingToStart = new Set<string>();
  /** What a host allows the service, where one runs it for a customer (hosted.ts). */
  private hosted: Hosted | null;
  /** Where the service's own shards are reached, from its "who logs in": null until it says. */
  private reach: ServiceReach | null = null;
  /** Shards started again after stopping unasked, by folder, with how many times they had: told when they are up. */
  private readonly recovering = new Map<string, number>();
  /** Announces what befalls the shards (shard.crashed, shard.recovered) on the service's events. */
  private emit: (type: string, data: Record<string, unknown>) => void = () => undefined;

  constructor(root: string, log: Logger, hosted: Hosted | null = null) {
    this.root = resolve(SERVER_DIR, root);
    this.log = log;
    this.hosted = hosted;
    this.scan();
  }

  /** The host's limits read again, as the service restarts in its process. Shards running run on. */
  setHosted(hosted: Hosted | null): void {
    this.hosted = hosted;
  }

  /**
   * Where the shards it makes are reached, read again as the service restarts
   * in its process. Says which running shards are reached elsewhere now, for
   * the service to restart: they take the new address as they start.
   */
  setReach(reach: ServiceReach): string[] {
    const before = this.reach;
    this.reach = reach;
    if (this.hosted || !before) return [];
    if (before.host === reach.host && before.publicAddress === reach.publicAddress) return [];
    return [...this.running.keys()].filter((folder) => {
      try {
        const config = JSON.parse(readFileSync(this.configPath(folder), 'utf8')) as Record<
          string,
          unknown
        >;
        return (
          config['reachFromService'] === true &&
          (config['host'] !== reach.host || config['publicAddress'] !== reach.publicAddress)
        );
      } catch {
        return false;
      }
    });
  }

  /** The host's limits, or null for a service that is its owner's. */
  get limits(): Hosted | null {
    return this.hosted;
  }

  /** The host's ports no shard of the service has, lowest first: what a new shard may be given. */
  freeHostedPorts(): number[] {
    if (!this.hosted) return [];
    const taken = new Set(this.list().map((shard) => shard.port));
    return this.hosted.shardPorts.filter((port) => !taken.has(port));
  }

  /** From the server folder, where a shard is started. */
  private fromServer(path: string): string {
    return relative(SERVER_DIR, path).replaceAll('\\', '/');
  }

  /**
   * The client files a hosted shard reads, as its config is to say: its own
   * folder where it has one that is whole, else the host's. One that is not
   * whole is passed over, and said in its log, so that a half-done upload never
   * stops it.
   */
  private clientFor(folder: string): { uoDataDir?: string } {
    const hosted = this.hosted;
    if (!hosted) return {};
    const reads = shardClientDir(hosted.clientDir, hosted.shardClientsDir, folder);
    if (reads.fellBack)
      this.log.warn(
        `shard ${folder}: its own client files will not do (${reads.fellBack.join(' ')}): it reads the service's`,
      );
    return reads.dir ? { uoDataDir: reads.dir } : {};
  }

  /**
   * A hosted shard's config is brought back to what the host allows before it
   * starts: the address players are sent to, the interface it listens on and
   * the client files the host provides are the host's to say, whatever its
   * config was changed to; and it is told it is hosted, so that its panel
   * neither offers nor takes what is the host's.
   */
  private holdToHost(folder: string, shard: ManagedShard): void {
    const hosted = this.hosted;
    if (!hosted) return this.holdToService(folder);
    if (!this.running.has(folder) && this.running.size >= hosted.maxShards)
      throw new Error(
        hosted.maxShards === 0
          ? 'This service may run no shards.'
          : `This service runs ${hosted.maxShards === 1 ? 'one shard' : `${hosted.maxShards} shards`} at once, and ${hosted.maxShards === 1 ? 'it is' : 'they are'} running: stop one first.`,
      );
    if (!hosted.shardPorts.includes(shard.port))
      throw new Error(
        `${shard.name} is on port ${shard.port}, which players cannot reach: this service's shards take ${hosted.shardPorts.join(', ')}. Ask your host to move it to one of them.`,
      );
    const config = JSON.parse(readFileSync(this.configPath(folder), 'utf8')) as Record<
      string,
      unknown
    >;
    const held: Record<string, unknown> = {
      hosted: true,
      publicAddress: hosted.publicAddress,
      host: '0.0.0.0',
      ...this.clientFor(folder),
    };
    if (Object.entries(held).every(([key, value]) => config[key] === value)) return;
    Object.assign(config, held);
    writeSettingsFile(this.configPath(folder), config);
  }

  /**
   * A shard of its owner's service that is reached from the service's choice
   * (`reachFromService`) is given, before it starts, where the service says:
   * where it listens and the address players are sent to. A shard made before
   * that, or set by hand, keeps its own.
   */
  private holdToService(folder: string): void {
    const reach = this.reach;
    if (!reach) return;
    const config = JSON.parse(readFileSync(this.configPath(folder), 'utf8')) as Record<
      string,
      unknown
    >;
    if (config['reachFromService'] !== true) return;
    if (config['host'] === reach.host && config['publicAddress'] === reach.publicAddress) return;
    config['host'] = reach.host;
    config['publicAddress'] = reach.publicAddress;
    writeSettingsFile(this.configPath(folder), config);
  }

  /** The service restarted in its process has a log of its own. */
  useLog(log: Logger): void {
    this.log = log;
  }

  /** And its own events, which its API and webhooks carry. */
  useEvents(emit: (type: string, data: Record<string, unknown>) => void): void {
    this.emit = emit;
  }

  /** Takes a shard's warning of its stop unasked off the panel. */
  dismissCrash(folder: string): ManagedShard {
    const shard = this.shards.get(folder);
    if (!shard) throw new Error('There is no such shard.');
    shard.crash = null;
    return shard;
  }

  /** A shard's data and scripts folders, as its config names them; null where it cannot be read. */
  folders(
    folder: string,
  ): { dataDir: string; scriptsDir: string | null; backupCopyDir: string | null } | null {
    try {
      const config = JSON.parse(readFileSync(this.configPath(folder), 'utf8')) as Record<
        string,
        unknown
      >;
      // Left out, it is the default the shard starts with (config.ts), from where it is started.
      const dataDir = config['dataDir'] ?? 'data';
      if (typeof dataDir !== 'string' || dataDir === '') return null;
      const scripts = config['scriptsDir'];
      const copies = config['backupCopyDir'];
      return {
        dataDir: resolve(SERVER_DIR, dataDir),
        scriptsDir:
          typeof scripts === 'string' && scripts !== '' ? resolve(SERVER_DIR, scripts) : null,
        backupCopyDir:
          typeof copies === 'string' && copies !== '' ? resolve(SERVER_DIR, copies) : null,
      };
    } catch {
      return null;
    }
  }

  private configPath(folder: string): string {
    return join(this.root, folder, 'config.json');
  }

  private managerPath(folder: string): string {
    return join(this.root, folder, 'manager.json');
  }

  /**
   * Reads the shards' folders: each with a config.json is a shard of the
   * service's. Read again as the shards are listed, so a folder put back (from
   * shards/deleted, say) is found without restarting the service; `quiet` says
   * nothing of the archive folder, said once as the service started.
   */
  private scan(quiet = false): void {
    if (!existsSync(this.root)) return;
    for (const entry of readdirSync(this.root, { withFileTypes: true })) {
      if (!entry.isDirectory() || !existsSync(this.configPath(entry.name))) continue;
      if (entry.name.toLowerCase() === ARCHIVE_FOLDER) {
        if (!quiet)
          this.log.warn(
            `shard folder ${entry.name} is reserved for archives; move this shard and update its configured paths before starting it`,
          );
        continue;
      }
      if (!quiet) this.load(entry.name);
      else if (!this.shards.has(entry.name))
        try {
          this.load(entry.name);
        } catch (error) {
          // A config being written as the folder is read, or one broken by hand: tried again next time.
          this.log.debug(`shard folder ${entry.name} could not be read: ${String(error)}`);
        }
    }
  }

  private load(folder: string): ManagedShard {
    const config = JSON.parse(readFileSync(this.configPath(folder), 'utf8')) as {
      serverName?: string;
      port?: number;
    };
    const kept = existsSync(this.managerPath(folder))
      ? (JSON.parse(readFileSync(this.managerPath(folder), 'utf8')) as { enabled?: boolean })
      : {};
    // A shard known already is changed in place: its process, running, keeps telling the same record how it stands.
    const known = this.shards.get(folder);
    if (known) {
      known.name = config.serverName ?? folder;
      known.port = config.port ?? 0;
      known.enabled = kept.enabled !== false;
      return known;
    }
    const shard: ManagedShard = {
      folder,
      name: config.serverName ?? folder,
      port: config.port ?? 0,
      state: 'stopped',
      enabled: kept.enabled !== false,
      pid: null,
      startedAt: null,
      crashes: 0,
      output: [],
      crash: null,
      saving: null,
    };
    this.shards.set(folder, shard);
    return shard;
  }

  list(): ManagedShard[] {
    // A shard's name and port may have been changed on its own panel, and a folder put back or
    // taken away by hand: read again each time. A shard still running is kept until it stops.
    this.scan(true);
    for (const folder of [...this.shards.keys()])
      if (existsSync(this.configPath(folder))) this.load(folder);
      else if (!this.running.has(folder)) this.shards.delete(folder);
    // A stop unasked is warned of for an hour.
    const now = Date.now();
    for (const shard of this.shards.values())
      if (shard.crash && now - Date.parse(shard.crash.at) > CRASH_SHOWN_MS) shard.crash = null;
    return [...this.shards.values()]
      .map((shard) => ({
        ...shard,
        output: [...shard.output],
        crash: shard.crash && { ...shard.crash, lines: [...shard.crash.lines] },
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  get(folder: string): ManagedShard | undefined {
    return this.shards.get(folder);
  }

  /**
   * Makes a shard: its folder, and its config naming the login service, with
   * its world to be made when it first starts. Where it is reached follows the
   * service's "who logs in"; what else it is (its era, client folder, world)
   * is its own first setup's, on the panel.
   */
  create(options: {
    name: string;
    port: number;
    loginService: string;
    secret: string;
  }): ManagedShard {
    const name = options.name.trim();
    const folder = folderOf(name);
    if (!folder || name.length > 31)
      throw new Error('A shard is named in 1 to 31 letters, digits and spaces.');
    if (folder === ARCHIVE_FOLDER) throw new Error('Deleted is reserved for archived shards.');
    if (existsSync(join(this.root, folder)))
      throw new Error(`There is a shard in shards/${folder} already.`);
    const hosted = this.hosted;
    if (hosted) {
      if (this.shards.size >= hosted.maxShards)
        throw new Error(
          `This service may have ${hosted.maxShards === 1 ? 'one shard' : `${hosted.maxShards} shards`}: take one away first, or ask your host for more.`,
        );
      if (!hosted.shardPorts.includes(options.port))
        throw new Error(
          `Port ${options.port} is not one players can reach: this service's shards take ${hosted.shardPorts.join(', ')}.`,
        );
    }
    mkdirSync(join(this.root, folder, 'data'), { recursive: true });
    // A hosted shard's own scripts: in the host's folder of scripts where it has one, else beside its data.
    const scripts = hosted
      ? hosted.scriptsDir
        ? resolve(SERVER_DIR, hosted.scriptsDir, folder)
        : join(this.root, folder, 'scripts')
      : null;
    if (scripts) mkdirSync(scripts, { recursive: true });
    const contentDir = suggestedContentDir(SERVER_DIR);
    const config = {
      serverName: name,
      port: options.port,
      dataDir: this.fromServer(join(this.root, folder, 'data')),
      loginService: options.loginService,
      loginServiceSecret: options.secret,
      // A hosted shard is told so, listens where its host lets players in, sends them to the host's address, and has its own scripts in its own folder.
      ...(hosted
        ? {
            hosted: true,
            host: '0.0.0.0',
            publicAddress: hosted.publicAddress,
            scriptsDir: this.fromServer(scripts ?? ''),
            ...this.clientFor(folder),
          }
        : // The owner's own: reached where the service says, as long as it is run by it.
          {
            reachFromService: true,
            host: this.reach?.host ?? '127.0.0.1',
            publicAddress: this.reach?.publicAddress ?? '127.0.0.1',
          }),
      // The content extracted into the server folder, where there is some: without it a world has nothing to place.
      ...(contentDir === null ? {} : { contentDir }),
    };
    writeSettingsFile(this.configPath(folder), config);
    writeFileSync(this.managerPath(folder), `${JSON.stringify({ enabled: true }, null, 2)}\n`);
    this.log.info(`shard ${name} made in shards/${folder}, on port ${options.port}`);
    return this.load(folder);
  }

  /** Starts every shard that starts with the service. */
  startAll(): void {
    for (const shard of this.shards.values()) {
      if (!shard.enabled) continue;
      try {
        this.start(shard.folder);
      } catch (error) {
        // A hosted service with more shards than its host now allows: the rest are left stopped.
        this.log.warn(
          `shard ${shard.name} was not started: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }

  /** Starts a shard, as its own process. */
  start(folder: string): ManagedShard {
    const shard = this.shards.get(folder);
    if (!shard) throw new Error('There is no such shard.');
    if (this.running.has(folder)) return shard;
    if (this.holdingStarts) {
      if (!this.waitingToStart.has(folder))
        this.log.info(`shard ${shard.name} starts once the update of UOJS has changed its files`);
      this.waitingToStart.add(folder);
      if (shard.state !== 'crashed') shard.state = 'stopped';
      return shard;
    }
    this.holdToHost(folder, this.load(folder));
    clearTimeout(this.timers.get(folder));
    const child = fork(MAIN, ['--config', this.configPath(folder)], {
      cwd: SERVER_DIR,
      silent: true,
      execArgv: [],
      // Says this service starts a shard again that exits to restart (RESTART_EXIT_CODE): an
      // older one took that for a crash, so a shard it runs restarts in its own process instead.
      env: { ...process.env, UOJS_RESTART_EXIT: '1' },
    });
    const entry: Running = { child, asked: false };
    this.running.set(folder, entry);
    shard.state = 'starting';
    shard.pid = child.pid ?? null;
    shard.startedAt = new Date().toISOString();
    // Up and accepting players: said over the channel to it, whatever its log shows; the line it
    // logs is heeded too, for a shard of an older UOJS that does not say so.
    const ready = (): void => {
      if (this.running.get(folder) !== entry || shard.state === 'running') return;
      shard.state = 'running';
      this.recovered(shard);
    };
    child.on('message', (message: { type?: unknown } | null) => {
      if (message?.type === 'ready') ready();
      // Stopping of itself (a restart it was asked for), its last save failing: shown and logged.
      // One the service stops is heard by stop(), which waits for it too.
      const said = entry.asked ? null : savingSaid(message);
      if (said) this.savingHeard(shard, said.reason);
    });
    const keep = (chunk: Buffer): void => {
      for (const line of chunk.toString('utf8').split(/\r?\n/)) {
        if (!line.trim()) continue;
        shard.output.push(line);
        if (line.includes('listening on')) ready();
      }
      if (shard.output.length > LINES_KEPT)
        shard.output.splice(0, shard.output.length - LINES_KEPT);
    };
    child.stdout?.on('data', keep);
    child.stderr?.on('data', keep);
    child.on('exit', (code, signal) => this.exited(folder, entry, signedExitCode(code), signal));
    this.log.info(`shard ${shard.name} started (process ${child.pid ?? '?'})`);
    return shard;
  }

  /**
   * A shard stopped unasked: kept for the panel's warning, and announced with
   * the last of what it printed, once that is all in (its output may come in
   * after it has ended) or a moment has passed.
   */
  private crashed(entry: Running, shard: ManagedShard, note: CrashNote, wait: number): void {
    shard.crash = note;
    const { child } = entry;
    let told = false;
    const tell = (): void => {
      if (told) return;
      told = true;
      clearTimeout(timer);
      note.lines = shard.output.slice(-CRASH_LINES);
      this.emit('shard.crashed', {
        shard: shard.name,
        folder: shard.folder,
        exitCode: note.exitCode,
        signal: note.signal,
        crashes: note.crashes,
        restarting: note.restarting,
        inSeconds: note.restarting ? Math.round(wait / 1000) : null,
        lines: note.lines,
      });
    };
    const timer = setTimeout(tell, LAST_LINES_WAIT_MS);
    timer.unref();
    const streams = [child.stdout, child.stderr].filter((one) => one != null);
    if (streams.every((one) => one.destroyed || one.readableEnded)) tell();
    else child.once('close', tell);
  }

  /** A shard started again after stopping unasked is up: said, and announced. */
  private recovered(shard: ManagedShard): void {
    const crashes = this.recovering.get(shard.folder);
    if (crashes === undefined) return;
    this.recovering.delete(shard.folder);
    this.log.info(`shard ${shard.name} is up again after stopping unasked`);
    this.emit('shard.recovered', { shard: shard.name, folder: shard.folder, crashes });
  }

  private exited(
    folder: string,
    entry: Running,
    code: number | null,
    signal: NodeJS.Signals | null = null,
  ): void {
    if (this.running.get(folder) !== entry) return;
    this.running.delete(folder);
    const gone = this.shards.get(folder);
    if (gone) gone.saving = null;
    const shard = this.shards.get(folder);
    if (!shard) return;
    shard.pid = null;
    // Restarted by an update's countdown: it waits, stopped, for the service to start again on the new files.
    if (code === RESTART_EXIT_CODE && !entry.asked && this.holdingRestarts) {
      shard.state = 'stopped';
      this.log.info(`shard ${shard.name} stopped for the update of UOJS`);
      return;
    }
    // Restarted from its own panel, or by its countdown: started again at once, on the files as they are now.
    if (code === RESTART_EXIT_CODE && !entry.asked && !this.stopping) {
      this.recovering.delete(folder);
      this.log.info(`shard ${shard.name} restarted itself, as its staff asked: starting it again`);
      try {
        this.start(folder);
      } catch (error) {
        shard.state = 'stopped';
        this.log.warn(
          `shard ${shard.name} was not started again: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      return;
    }
    // Stopped as asked, or shut down from its own panel: it stays stopped.
    if (entry.asked || code === 0 || this.stopping) {
      shard.state = 'stopped';
      this.log.info(`shard ${shard.name} stopped`);
      return;
    }
    const now = Date.now();
    const times = (this.crashTimes.get(folder) ?? []).filter((t) => now - t < CRASH_WINDOW_MS);
    times.push(now);
    this.crashTimes.set(folder, times);
    shard.crashes = times.length;
    const how = code !== null ? `exit ${code}` : `ended by ${signal ?? 'a signal'}`;
    const leftStopped = !shard.enabled || times.length >= CRASHES_KEPT;
    // Started again, after a wait that grows with each stop.
    const wait = leftStopped ? 0 : Math.min(60_000, 2000 * 2 ** (times.length - 1));
    this.crashed(
      entry,
      shard,
      {
        at: new Date(now).toISOString(),
        exitCode: code,
        signal: code === null ? (signal ?? null) : null,
        crashes: times.length,
        restarting: !leftStopped,
        lines: [],
      },
      wait,
    );
    // Up again is said whenever it next comes up, by this or by staff starting it: until then,
    // or until it is taken away, its stops are remembered for it.
    this.recovering.set(folder, times.length);
    if (leftStopped) {
      shard.state = 'crashed';
      this.log.error(
        `shard ${shard.name} stopped unasked (${how})${shard.enabled ? `, ${times.length} times in five minutes: it is left stopped` : ''}`,
      );
      return;
    }
    shard.state = 'starting';
    this.log.warn(
      `shard ${shard.name} stopped unasked (${how}): starting it again in ${Math.round(wait / 1000)} seconds`,
    );
    const timer = setTimeout(() => {
      this.timers.delete(folder);
      if (this.stopping) return;
      try {
        this.start(folder);
      } catch (error) {
        shard.state = 'stopped';
        this.log.warn(
          `shard ${shard.name} was not started again: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }, wait);
    timer.unref();
    this.timers.set(folder, timer);
  }

  /** Asks a shard to save and stop, and waits for it. Ended if it does not in time. */
  async stop(folder: string): Promise<ManagedShard> {
    const shard = this.shards.get(folder);
    if (!shard) throw new Error('There is no such shard.');
    clearTimeout(this.timers.get(folder));
    // Stopped by staff while it waited for an update's files: it no longer starts after it.
    this.waitingToStart.delete(folder);
    const entry = this.running.get(folder);
    if (!entry) {
      if (shard.state === 'starting' || shard.state === 'crashed') shard.state = 'stopped';
      return shard;
    }
    entry.asked = true;
    shard.state = 'stopping';
    const { child } = entry;
    const onError = (error: Error): void =>
      reportStorageError(this.log, `could not stop ${shard.name}: ${error.message}`);
    child.on('error', onError);
    let timer: NodeJS.Timeout | undefined;
    let onExit: () => void = () => undefined;
    let onMessage: (message: unknown) => void = () => undefined;
    const askedAt = Date.now();
    try {
      await new Promise<void>((resolve, reject) => {
        onExit = resolve;
        child.once('exit', onExit);
        const kill = (): void => {
          timer = setTimeout(
            () => reject(new Error(`${shard.name} did not exit after SIGKILL.`)),
            KILL_WAIT_MS,
          );
          reportStorageError(
            this.log,
            shard.saving
              ? `${shard.name} could not save in ${Math.round(SAVE_WAIT_MS / 60_000)} minutes (${shard.saving}); sending SIGKILL: what changed since its last good save is lost`
              : `${shard.name} did not stop in time; sending SIGKILL`,
          );
          child.kill('SIGKILL');
        };
        const wait = (ms: number): void => {
          clearTimeout(timer);
          timer = setTimeout(kill, ms);
        };
        wait(STOP_MS);
        // A shard whose last save fails stays up to try it again, rather than lose what changed,
        // and says so each time: waited for while it does, up to SAVE_WAIT_MS in all.
        onMessage = (message) => {
          const said = savingSaid(message);
          if (!said) return;
          this.savingHeard(shard, said.reason);
          const left = askedAt + SAVE_WAIT_MS - Date.now();
          if (left > 0) wait(Math.min(left, said.retryMs + STOP_MS));
        };
        child.on('message', onMessage);
        if (child.connected)
          child.send({ type: 'stop' }, (error) => {
            if (error) onError(error);
          });
        else child.kill('SIGTERM');
      });
    } finally {
      clearTimeout(timer);
      child.off('exit', onExit);
      child.off('error', onError);
      child.off('message', onMessage);
      shard.saving = null;
    }
    return shard;
  }

  /** A shard said its last save failed and it is trying again: shown on its row, and logged. */
  private savingHeard(shard: ManagedShard, reason: string): void {
    shard.saving = reason;
    this.log.warn(
      `waiting for ${shard.name} to save: ${reason} It stays up and tries again, rather than lose what changed.`,
    );
  }

  async restart(folder: string): Promise<ManagedShard> {
    await this.stop(folder);
    this.crashTimes.delete(folder);
    return this.start(folder);
  }

  /** Whether a shard starts with the service, and is started again when it stops unasked. */
  setEnabled(folder: string, enabled: boolean): ManagedShard {
    const shard = this.shards.get(folder);
    if (!shard) throw new Error('There is no such shard.');
    shard.enabled = enabled;
    writeFileSync(this.managerPath(folder), `${JSON.stringify({ enabled }, null, 2)}\n`);
    return shard;
  }

  /**
   * Takes a shard away: stopped, and its folder moved to shards/deleted/, from
   * where it can be put back. Nothing is erased.
   */
  async remove(folder: string): Promise<string> {
    const shard = this.shards.get(folder);
    if (!shard) throw new Error('There is no such shard.');
    await this.stop(folder);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const to = join(this.root, ARCHIVE_FOLDER, `${folder}-${stamp}`);
    mkdirSync(join(this.root, ARCHIVE_FOLDER), { recursive: true });
    renameSync(join(this.root, folder), to);
    this.shards.delete(folder);
    this.recovering.delete(folder);
    this.log.info(`shard ${shard.name} taken away; its folder is kept as ${to}`);
    return to;
  }

  /** While UOJS is being updated: a shard that restarts itself is left stopped, for the service to start again. */
  holdRestarts(): void {
    this.holdingRestarts = true;
  }

  /** While an update changes the files: shards are started only once it lets go (releaseStarts). */
  holdStarts(): void {
    this.holdingStarts = true;
  }

  /** Whether starting a shard waits for an update to change the files. */
  get startsHeld(): boolean {
    return this.holdingStarts;
  }

  /** The update's files and packages are in place, or it stopped: the shards waiting start now. */
  releaseStarts(): void {
    this.holdingStarts = false;
    const waiting = [...this.waitingToStart];
    this.waitingToStart.clear();
    for (const folder of waiting) {
      if (this.stopping || !this.shards.has(folder)) continue;
      try {
        this.start(folder);
      } catch (error) {
        this.log.warn(
          `shard ${this.shards.get(folder)?.name ?? folder} was not started after the update: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }

  /** The update's restart called off: a shard that restarts itself is started again at once, as before. */
  releaseRestarts(): void {
    this.holdingRestarts = false;
  }

  /** Stops every shard, as the service stops for good. */
  async stopAll(): Promise<void> {
    this.stopping = true;
    await Promise.all([...this.running.keys()].map((folder) => this.stop(folder)));
  }
}
