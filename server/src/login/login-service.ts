import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { AdminServer, PanelMemory } from '../admin/admin-server.ts';
import { AuditLog } from '../admin/history.ts';
import { ApiAccess } from '../api/access.ts';
import { buildAccessApi } from '../api/access-api.ts';
import { ApiServer } from '../api/api-server.ts';
import { WebhookSender } from '../api/webhooks.ts';
import { createLogger, type Logger } from '../log.ts';
import { reportStorageError, scheduleMaintenance } from '../storage/maintenance.ts';
import { DiskWatch, isDiskFull } from '../storage/disk-space.ts';
import { LOCK_FILE, WorldInUseError, lockWorld } from '../storage/world-lock.ts';
import { validateLoginConfig, type LoginConfig } from './config.ts';
import { LoginDirectory } from './directory.ts';
import { LoginDatabase } from './login-db.ts';
import { LoginListener } from './login-listener.ts';
import { ServicePanel, shardCountsDown } from './panel-side.ts';
import { ServiceHttp } from './service-http.ts';
import type { ShardManager } from './shard-manager.ts';
import type { PanelRequest } from '../admin/panel-requests.ts';
import { SitePackages, packageSite } from '../scripting/site-packages.ts';
import { updatesFor, type UpdateChecker, type Updates } from '../updates.ts';
import { ReachChecker } from '../reach.ts';
import {
  SelfUpdate,
  UPDATE_REASON,
  listWords,
  updateRefusal,
  type UpdateHost,
  type UpdateRun,
  type UpdateView,
} from '../self-update.ts';
import { ROOT, RUNNING } from '../version.ts';
import { timeInWords } from '../admin/restarts.ts';
import { UPDATE_KEPT_COUNT, UPDATE_KEPT_REASON, backupWorldFile } from '../storage/backups.ts';

/** How long Update now waits for a shard that is starting, or briefly away, to join and be backed up. */
const UPDATE_JOIN_WAIT_MS = 2 * 60_000;

/** The package actions a host may ask of one of its shards, and the shard's own action for each. */
const HOST_PACKAGE_ACTIONS: Readonly<Record<string, string>> = {
  connect: '/api/scripts/packages/adopt',
  add: '/api/scripts/packages/add',
  remove: '/api/scripts/packages/remove',
  update: '/api/scripts/packages/update',
  sync: '/api/scripts/packages/sync',
};
import { checkHostedClient } from './client-check.ts';
import { Forwarder } from './forwarding.ts';
import type { Hosted, HostedStatus } from './hosted.ts';
import { LoginServiceError } from './protocol.ts';

/** The newest backup of the accounts' size in bytes, or null where there is none. */
function newestAccountsBackup(directory: string): number | null {
  if (!existsSync(directory)) return null;
  const newest = readdirSync(directory)
    .filter((name) => /^accounts-.*\.db$/.test(name))
    .sort()
    .pop();
  return newest ? statSync(join(directory, newest)).size : null;
}

/** A second login service on a data folder one is using: it would write its accounts over the other's. */
export class LoginDataInUseError extends Error {}

/**
 * Takes the service's data folder for this process, as a shard takes its world's
 * (storage/world-lock.ts): two services on one accounts.db would each write the accounts they
 * read as they started over the other's changes. The same lock file as a shard's, so a shard
 * given the same folder is refused too (they would share its api.json and logs). This process
 * taking it again, as login/main.ts restarts the service in place, is allowed.
 */
export function lockLoginData(dataDir: string): () => void {
  try {
    return lockWorld(dataDir);
  } catch (error) {
    if (!(error instanceof WorldInUseError)) throw error;
    const file = join(dataDir, LOCK_FILE);
    let held: { pid?: number; host?: string; since?: string } = {};
    try {
      held = JSON.parse(readFileSync(file, 'utf8')) as typeof held;
    } catch {
      // Said without who has it.
    }
    const who =
      held.pid !== undefined
        ? ` (process ${held.pid}${held.host ? ` on ${held.host}` : ''}, since ${held.since ?? 'some time'})`
        : '';
    throw new LoginDataInUseError(
      `The data folder ${dataDir} is in use by another login service or shard${who}. Two on one folder would write their accounts over each other's. Stop the other first, or give this one its own dataDir in login.config.json. If nothing is using the folder, delete ${file}.`,
    );
  }
}

/**
 * The login service: players log in to it and pick a shard from those
 * running; the shards share its accounts and firewall; and its admin panel
 * and API cover every shard. See https://uojs.dev/docs/running/login-service.
 */
export class LoginService {
  readonly config: LoginConfig;
  readonly log: Logger;
  readonly directory: LoginDirectory;
  private readonly db: LoginDatabase;
  /** Gives back the data folder, taken as the service was made. */
  private readonly unlock: () => void;
  private stopped = false;
  private readonly http: ServiceHttp;
  private readonly listener: LoginListener;
  private readonly audit: AuditLog;
  private readonly access: ApiAccess;
  private readonly webhooks: WebhookSender;
  private readonly panel: ServicePanel;
  /** The admin panel for every shard, when one is configured. */
  admin: AdminServer | undefined;
  /** The API for every shard, when one is configured. */
  api: ApiServer | undefined;
  private timers: (() => void)[] = [];
  /** The ports bound: the players', the shards', and the panel's and API's if they are on. */
  ports = { login: 0, service: 0, panel: 0, api: 0 };

  /** The shards the service makes and runs, where it was started with them (login/main.ts). */
  readonly shards: ShardManager | undefined;
  /** Game logins passed to their shard: kept across a restart of the service, where login/main.ts keeps it. */
  readonly forwarder: Forwarder;
  private readonly ownForwarder: boolean;
  /** The panel's sessions: its own, or kept across a restart where login/main.ts keeps them. */
  private readonly panelMemory: PanelMemory;
  /** What a host allows the service, or null for one that is its owner's. */
  readonly hosted: Hosted | null;
  private readonly updates: UpdateChecker | undefined;
  /** Updates UOJS from the panel (Update now): the whole folder, for the service and every shard. */
  private readonly selfUpdate: SelfUpdate;
  private readonly exitForUpdate: (() => void) | undefined;
  /** How long Update now waits for a shard to join before its backup (shortened in tests). */
  private updateJoinWaitMs = UPDATE_JOIN_WAIT_MS;
  private readonly comesBack: boolean;
  /** The room left on the drive its data folder is on. */
  readonly disk: DiskWatch;

  constructor(
    config: LoginConfig,
    options: {
      configPath?: string;
      onRestart?: () => void;
      shards?: ShardManager;
      forwarder?: Forwarder;
      /** The panel's sessions, kept across a restart of the service in its own process (login/main.ts). */
      panelMemory?: PanelMemory;
      /** What a host allows the service, where one runs it for a customer. */
      hosted?: Hosted | null;
      /** Looks for newer versions of UOJS, for the service and its shards. Without one, none are looked for. */
      updates?: UpdateChecker;
      /** Asks uojs.dev whether players can reach the login port and the shards' ports. Made here where none is given. */
      reach?: ReachChecker;
      /** Updates UOJS from the panel, kept across a restart of the service in its process. Made here where none is given. */
      selfUpdate?: SelfUpdate;
      /**
       * Saves and stops every shard and the service, and ends the process to be started again as a
       * new one on the files an update left (login/main.ts). Without it, an update from the panel is
       * left for a start by hand.
       */
      exitForUpdate?: () => void;
      /** Whether the process is started again by itself after `exitForUpdate`: started by the launcher. */
      comesBack?: boolean;
      /**
       * A backup in the data folder's backups to start from (login-db.ts LoginDatabase.restore):
       * the database as it is is kept first, and what it has that is newer stays.
       */
      restore?: string;
      /** The clock account revisions are counted by: for tests. */
      now?: () => number;
    } = {},
  ) {
    this.config = validateLoginConfig({ ...config });
    // Before anything in the folder is opened: a second service is refused here, having touched nothing.
    this.unlock = lockLoginData(config.dataDir);
    try {
      this.log = createLogger(config.logLevel, { dir: join(config.dataDir, 'logs') });
      if (options.restore)
        LoginDatabase.restore(config.dataDir, options.restore, this.log, options.now);
      this.db = LoginDatabase.open(join(config.dataDir, 'accounts.db'), options.now);
    } catch (error) {
      this.unlock();
      throw error;
    }
    this.shards = options.shards;
    this.ownForwarder = options.forwarder === undefined;
    this.shards?.useLog(this.log);
    this.directory = new LoginDirectory(this.db, this.config, this.log);
    // A shard that stops unasked, and is up again, is told on the service's API and webhooks.
    this.shards?.useEvents((type, data) => this.directory.events.emit(type, data));
    this.directory.revokeSessions = (name) => this.admin?.endSessionsOf(name);
    const hosted = options.hosted ?? null;
    this.hosted = hosted;
    this.updates = options.updates;
    this.selfUpdate = options.selfUpdate ?? new SelfUpdate({ root: ROOT, dataDir: config.dataDir });
    this.exitForUpdate = options.exitForUpdate;
    this.comesBack = options.comesBack === true;
    this.selfUpdate.attach(this.updateHost());
    this.http = new ServiceHttp(
      this.directory,
      config.secret,
      this.log,
      (commit, check) => this.updatesFor(commit, check),
      hosted
        ? {
            key: hosted.hostKey,
            status: () => this.hostedStatus(hosted),
            shard: (does, folder) => this.hostedShard(does, folder),
            client: () => {
              const folders = new Map(
                (this.shards?.list() ?? []).map((shard) => [
                  shard.name.toLowerCase(),
                  shard.folder,
                ]),
              );
              return checkHostedClient(
                hosted.clientDir,
                this.directory.shardList().map(({ name, era, eraName }) => ({
                  name,
                  folder: folders.get(name.toLowerCase()) ?? name,
                  era,
                  eraName,
                })),
                hosted.shardClientsDir,
              );
            },
            announce: (text) => this.hostedAnnounce(text),
            packages: () => this.hostedPackages(),
            shardPackages: (folder, action, body) => this.hostedShardPackages(folder, action, body),
            restart: () => {
              const restart = options.onRestart;
              if (!restart)
                throw new LoginServiceError(409, 'The service was not started so it can restart.');
              // After the answer is sent: the restart closes the connection it was asked on.
              setTimeout(restart, 300);
            },
          }
        : undefined,
    );
    this.forwarder = options.forwarder ?? new Forwarder(this.log);
    this.panelMemory =
      options.panelMemory ?? new PanelMemory(join(config.dataDir, 'panel-sessions.json'));
    this.forwarder.useLog(this.log);
    this.listener = new LoginListener(this.directory, this.log, this.forwarder);
    this.audit = new AuditLog(join(config.dataDir, 'logs', 'admin-activity.log'), this.log);
    this.access = new ApiAccess(join(config.dataDir, 'api.json'));
    // A host's customer reaches no address of the host's own network through its webhooks, as on a hosted shard.
    this.webhooks = new WebhookSender(
      this.access,
      this.directory.events,
      this.log,
      () => this.hosted === null,
    );
    // The room left on the drive its accounts are on, warned of on its page, its API and webhooks.
    this.disk = new DiskWatch({
      dir: config.dataDir,
      limitMb: () => this.config.diskSpaceWarnMb,
      newestBackupBytes: () => newestAccountsBackup(join(config.dataDir, 'backups')),
      low: (state) =>
        this.directory.events.emit('server.disk-low', {
          service: true,
          freeMb: state.freeMb,
          totalMb: state.totalMb,
          limitMb: state.limitMb,
          why: state.why,
          backupMb: state.backupMb,
          // A hosted service's drive is its host's: where it is, is not said.
          ...(hosted ? {} : { path: state.path }),
        }),
      log: this.log,
    });
    // A new service has its setup to do, kept from the start; one that had admins before the setup was there has done it.
    if (this.db.kept('onboarding') === undefined)
      this.db.keep('onboarding', { done: this.directory.admins.all().length > 0, steps: {} });
    this.panel = new ServicePanel({
      directory: this.directory,
      config: this.config,
      configPath: options.configPath,
      log: this.log,
      audit: this.audit,
      db: this.db,
      ...(options.onRestart ? { restart: options.onRestart } : {}),
      ...(options.shards ? { shards: options.shards } : {}),
      // Where a shard it makes is to reach it: this machine, when the service listens on every interface.
      boundPorts: () => this.ports,
      updates: (commit, check) => this.updatesFor(commit, check),
      update: {
        view: () => this.updateView(),
        start: (by, inSeconds) => this.startUpdate(by, inSeconds),
        cancel: (by) => this.cancelUpdate(by),
      },
      disk: this.disk,
      reach: options.reach ?? new ReachChecker(),
      serviceUrl: () =>
        `http://${this.config.serviceHost === '0.0.0.0' ? '127.0.0.1' : this.config.serviceHost}:${this.ports.service}`,
      keys: buildAccessApi({
        access: this.access,
        webhooks: this.webhooks,
        privateAddresses: () => this.hosted === null,
        api: () => ({
          enabled: this.config.apiPort !== null,
          host: this.config.apiHost,
          port: this.config.apiPort,
        }),
        // Every admin of the service is at the top of every shard.
        mayGiveUpdate: () => true,
      }),
    });
  }

  /** How a copy of UOJS at a commit stands among the newest: the service's own, or a shard's. */
  private updatesFor(commit: string | null, check: boolean): Promise<Updates> {
    return updatesFor(this.updates, commit, {
      on: this.config.lookForUpdates,
      hosted: this.hosted !== null,
      check,
    });
  }

  // ---- Update now -------------------------------------------------------------------------

  /** How updating from the panel stands, for the Login service page: its admins' alone. */
  updateView(): UpdateView {
    return this.selfUpdate.view({
      why: updateRefusal({
        hosted: this.hosted !== null,
        onService: false,
        allowed: this.config.allowPanelUpdate,
        source: RUNNING.source,
      }),
      mayStart: true,
      comesBack: this.comesBack && this.exitForUpdate !== undefined,
    });
  }

  /** Begins an update of the whole UOJS folder, as an admin asks (self-update.ts); throws UpdateError. */
  startUpdate(by: string, inSeconds: number): UpdateRun {
    return this.selfUpdate.start({ by, inSeconds });
  }

  cancelUpdate(by: string): UpdateRun {
    return this.selfUpdate.cancel(by);
  }

  /** What an update needs of the service: its backups, its shards' countdowns, and its own restart. */
  private updateHost(): UpdateHost {
    return {
      ready: (options) => this.readyForUpdate(options),
      backup: () => this.backupForUpdate(),
      // No shard starts on files half-way between versions: each waits for the new packages.
      holdStarts: () => this.shards?.holdStarts(),
      releaseStarts: () => this.shards?.releaseStarts(),
      restart: (options) => this.restartForUpdate(options),
      players: () => this.directory.shardList().reduce((sum, shard) => sum + shard.players, 0),
      // The service's own, told on its API and webhooks as its other events are.
      emit: (type, data) => this.directory.events.emit(type, { ...data, service: true }),
      log: this.log,
    };
  }

  /**
   * Before anything changes: a restart later than now needs every shard the service runs to count
   * down. One of an older UOJS (started before the folder last changed) would restart at once,
   * so the update stops, naming it.
   */
  private async readyForUpdate({ inSeconds }: { inSeconds: number }): Promise<void> {
    if (inSeconds === 0) return;
    const older: string[] = [];
    for (const shard of this.shards?.list() ?? []) {
      if (shard.state !== 'running' && shard.state !== 'starting') continue;
      // Only one known to count down: one that cannot be asked is not taken on trust.
      if ((await shardCountsDown(this.directory, shard.name)) !== true) older.push(shard.name);
    }
    if (older.length === 0) return;
    const one = older.length === 1;
    throw new Error(
      `${listWords(older)} ${one ? 'runs' : 'run'} an older UOJS that would restart at once instead of counting down, or could not be asked, so the players might have no warning. Choose Now as the time to restart, or first restart ${one ? 'it' : 'them'} on the Login service page, which starts ${one ? 'it' : 'them'} on the version that counts down.`,
    );
  }

  /** The accounts, and each shard running, backed up before the files change. */
  private async backupForUpdate(): Promise<string> {
    const { config } = this;
    // Kept apart from the rotating backups, which may keep none: the way back from this update.
    const accounts = await this.db.backupKept(
      join(config.dataDir, 'backups'),
      UPDATE_KEPT_REASON,
      UPDATE_KEPT_COUNT,
    );
    // Every shard the service runs is backed up, or nothing changes: one starting, or briefly
    // away from the service, is waited for, up to two minutes.
    // One stopping is waited for too: it leaves the service before its last save, which its
    // backup from its world file must have.
    const away = (): string[] =>
      (this.shards?.list() ?? [])
        .filter(
          (shard) =>
            shard.state === 'stopping' ||
            ((shard.state === 'running' || shard.state === 'starting') &&
              !this.directory.isConnected(shard.name)),
        )
        .map((shard) => shard.name);
    for (let waited = 0; away().length > 0 && waited < this.updateJoinWaitMs; waited += 250)
      await new Promise((done) => setTimeout(done, 250));
    const missing = away();
    if (missing.length > 0)
      throw new Error(
        `${listWords(missing)} ${missing.length === 1 ? 'is' : 'are'} stopping, or running but not joined to the login service, so ${missing.length === 1 ? 'its world' : 'their worlds'} could not be backed up. Try again once ${missing.length === 1 ? 'it is' : 'they are'} up on the Login service page.`,
      );
    const joined = this.directory.shardList();
    const done: string[] = [];
    const failed: string[] = [];
    for (const shard of joined) {
      const answer = await this.directory.call(
        shard.name,
        {
          actor: 'the update',
          address: '127.0.0.1',
          serviceAdmin: true,
          confirmed: true,
          method: 'POST',
          path: '/api/backup',
          query: new URLSearchParams(),
          // Kept from before the update, which the shard's own pruning never takes.
          body: { forUpdate: true },
        },
        // A large world takes a while.
        10 * 60_000,
      );
      if (answer.status === 200) done.push(shard.name);
      else {
        const json = 'json' in answer ? (answer.json as { error?: unknown } | null) : null;
        failed.push(
          `${shard.name}: ${typeof json?.error === 'string' ? json.error : `it answered ${answer.status}`}`,
        );
      }
    }
    if (failed.length > 0) throw new Error(failed.join(' '));
    // A shard not running is backed up from its world file: it may start on the new version later,
    // which may change its world as it opens it, so it needs its way back as much as one running.
    const names = new Set(joined.map((shard) => shard.name.toLowerCase()));
    for (const shard of this.shards?.list() ?? []) {
      if (names.has(shard.name.toLowerCase())) continue;
      const folders = this.shards?.folders(shard.folder);
      const dataDir = folders?.dataDir;
      const world = dataDir && join(dataDir, 'world.db');
      if (!world || !existsSync(world)) continue; // Never started: no world to lose.
      try {
        await backupWorldFile(dataDir, { copies: Boolean(folders?.backupCopyDir) });
        done.push(shard.name);
      } catch (error) {
        failed.push(`${shard.name}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    if (failed.length > 0) throw new Error(failed.join(' '));
    return `Backed up the accounts (${basename(accounts)})${done.length ? ` and ${listWords(done)}` : ''}, kept from before the update: rotation never removes them.`;
  }

  /**
   * The update's restart: each shard the service runs counts down, warning its players, and saves
   * and stops at the end, left stopped; once they all have, the service stops them all and itself,
   * to be started again as a new process on the new files (login/main.ts, launch.mjs).
   */
  private async restartForUpdate({
    inSeconds,
    by,
    say,
  }: Parameters<UpdateHost['restart']>[0]): ReturnType<UpdateHost['restart']> {
    const exit = this.exitForUpdate;
    if (!exit) return null;
    const manager = this.shards;
    const up = (manager?.list() ?? []).filter(
      (shard) => shard.state === 'running' || shard.state === 'starting',
    );
    // From now on a shard that restarts waits, stopped, for the service to start again.
    manager?.holdRestarts();
    const ask = (name: string, path: string, body: Record<string, unknown>) =>
      this.directory.call(name, {
        actor: by,
        address: '127.0.0.1',
        serviceAdmin: true,
        confirmed: true,
        method: 'POST',
        path,
        query: new URLSearchParams(),
        body,
      });
    const countdown = { inSeconds, reason: UPDATE_REASON };
    // When the last countdown ends: unknown until every shard has said its countdown began, each
    // from then, so that slow answers never have a shard stopped before its players' warning ends.
    const deadline = { at: Number.POSITIVE_INFINITY };
    // Calling it off waits for every countdown to have been asked for, so that it reaches them all.
    let setUp: () => void = () => undefined;
    const allAsked = new Promise<void>((done) => (setUp = done));
    // Watched from before the first countdown begins, so that calling one off is never missed.
    const waited = this.waitForShards(
      up.map((shard) => shard.folder),
      deadline,
      say,
      allAsked,
    );
    try {
      const lastBegun = await this.askCountdowns(up, countdown, ask);
      deadline.at = Math.max(lastBegun, Date.now()) + inSeconds * 1000;
    } finally {
      // Should asking have failed part-way, the countdowns asked for are still waited for in full.
      if (!Number.isFinite(deadline.at)) deadline.at = Date.now() + inSeconds * 1000;
      setUp();
    }
    const ours = new Set((manager?.list() ?? []).map((shard) => shard.name.toLowerCase()));
    const byHand = this.directory
      .shardList()
      .filter((shard) => !ours.has(shard.name.toLowerCase()))
      .map((shard) => shard.name);
    void waited.then(
      (how) => {
        if (how === 'stopped') exit();
      },
      (error: unknown) => {
        this.log.error(`the update's restart: ${String(error)}`);
        exit();
      },
    );
    const players = this.directory.shardList().reduce((sum, shard) => sum + shard.players, 0);
    const when =
      up.length === 0
        ? 'No shard is running'
        : `${up.length === 1 ? 'The shard restarts' : 'Every shard restarts'} ${inSeconds > 0 ? `in ${timeInWords(inSeconds)}` : 'now'}${players === 0 ? ', with no one in the game' : players === 1 ? ', after warning the player in the game' : `, after warning the ${players} players in the game`}`;
    const then = this.comesBack
      ? 'then the login service starts again on the new version, and starts the shards again.'
      : 'then the login service stops: start UOJS again (Start UOJS, or npm run login) to run the new version.';
    return {
      at: new Date(deadline.at).toISOString(),
      detail: `${when}; ${then}${byHand.length ? ` ${listWords(byHand)} ${byHand.length === 1 ? 'was' : 'were'} started by hand, and ${byHand.length === 1 ? 'is' : 'are'} not restarted: stop ${byHand.length === 1 ? 'it' : 'them'} and start ${byHand.length === 1 ? 'it' : 'them'} again.` : ''}`,
      shards: up.map((shard) => shard.folder),
    };
  }

  /**
   * Asks each shard the service runs to count down to the update's restart: when the last of them
   * said its countdown began (each counts from then).
   */
  private async askCountdowns(
    up: readonly { name: string; folder: string }[],
    countdown: { inSeconds: number; reason: string },
    ask: (
      name: string,
      path: string,
      body: Record<string, unknown>,
    ) => ReturnType<LoginDirectory['call']>,
  ): Promise<number> {
    let last = Date.now();
    for (const shard of up) {
      if (!this.directory.isConnected(shard.name)) continue;
      // One of an older UOJS restarts in its own process, which would read the new scripts with
      // its old server, then be stopped again: it is saved and stopped instead, and started once,
      // on the new version, with the service. So is one that cannot be told apart.
      // With a countdown, every shard was found to count down before the backups, and none has
      // started since (starts are held): asked again only for Now, so that a slow answer never
      // stops one its staff gave its players time.
      if (
        countdown.inSeconds === 0 &&
        (await shardCountsDown(this.directory, shard.name)) !== true
      ) {
        this.log.warn(
          `${shard.name} runs an older UOJS that cannot count down, or did not answer: it is saved and stopped now for the update`,
        );
        void this.shards?.stop(shard.folder).catch((error: unknown) => {
          this.log.warn(`${shard.name} could not be stopped for the update: ${String(error)}`);
        });
        continue;
      }
      const body = countdown.inSeconds > 0 ? countdown : { reason: countdown.reason };
      let answer = await ask(shard.name, '/api/server/restart', body);
      // One under way already (its daily restart) gives way to the update's.
      if (answer.status === 409) {
        await ask(shard.name, '/api/server/restart/cancel', {});
        answer = await ask(shard.name, '/api/server/restart', body);
      }
      if (answer.status === 200) last = Date.now();
      if (answer.status !== 200)
        this.log.warn(
          `${shard.name} did not begin the update's countdown (${answer.status}): it is saved and stopped as the service goes down`,
        );
    }
    return last;
  }

  /**
   * Waits for the shards counting down to the update to save and stop: "stopped" once they have,
   * for the service to go down too. One whose world cannot be saved is waited for (it tries again
   * each minute); one that has not stopped a minute after the end is saved and stopped with the
   * rest. Staff calling the update's countdown off on any shard call it off on all of them:
   * "called-off", with the files updated and every shard on the old version until UOJS is started
   * again.
   */
  private async waitForShards(
    folders: string[],
    deadline: { at: number },
    say: (detail: string) => void,
    allAsked: Promise<void>,
  ): Promise<'stopped' | 'called-off'> {
    const manager = this.shards;
    if (!manager) return 'stopped';
    const ours = new Set(
      folders.map((folder) => manager.get(folder)?.name.toLowerCase() ?? '').filter(Boolean),
    );
    const postponed = new Map<string, string>();
    let calledOff: { shard: string; by: string } | null = null;
    const stop = this.directory.events.subscribe(
      (event) => {
        const name =
          typeof event.data['shard'] === 'string' ? event.data['shard'].toLowerCase() : '';
        if (!name) return;
        if (event.type === 'server.restart-postponed')
          postponed.set(
            name,
            typeof event.data['problem'] === 'string' ? event.data['problem'] : '',
          );
        else postponed.delete(name);
        if (
          event.type === 'server.restart-cancelled' &&
          event.data['reason'] === UPDATE_REASON &&
          ours.has(name) &&
          !calledOff
        )
          calledOff = {
            shard: String(event.data['shard']),
            by: typeof event.data['by'] === 'string' ? event.data['by'] : 'staff',
          };
      },
      ['server.restart-postponed', 'server.stopping', 'server.restart-cancelled'],
    );
    try {
      for (;;) {
        await new Promise((done) => setTimeout(done, 1000));
        if (calledOff) {
          await allAsked;
          await this.callOffUpdateRestart(folders, calledOff);
          return 'called-off';
        }
        const still = folders
          .map((folder) => manager.get(folder))
          .filter(
            (shard) =>
              shard !== undefined && shard.state !== 'stopped' && shard.state !== 'crashed',
          );
        if (still.length === 0) return 'stopped';
        const now = Date.now();
        const endsAt = deadline.at;
        if (now < endsAt) continue;
        const held = still.filter((shard) => postponed.has(shard!.name.toLowerCase()));
        if (held.length > 0) {
          const problem = postponed.get(held[0]!.name.toLowerCase());
          say(
            `Waiting for ${listWords(held.map((shard) => shard!.name))}: ${held.length === 1 ? 'its world' : 'their worlds'} cannot be saved just now${problem ? ` (${problem})` : ''}, and ${held.length === 1 ? 'it tries' : 'they try'} again each minute. The update goes on once ${held.length === 1 ? 'it has' : 'they have'} saved.`,
          );
          continue;
        }
        if (now >= endsAt + 60_000) return 'stopped';
        say(`Waiting for ${listWords(still.map((shard) => shard!.name))} to save and stop.`);
      }
    } finally {
      stop();
    }
  }

  /**
   * The update's restart called off on one shard: the others' countdowns are called off too, a
   * shard that had stopped for it is started again, restarts are no longer held, and the update
   * is over with the files updated (self-update.ts calledOff).
   */
  private async callOffUpdateRestart(
    folders: string[],
    calledOff: { shard: string; by: string },
  ): Promise<void> {
    const manager = this.shards;
    manager?.releaseRestarts();
    for (const folder of folders) {
      const shard = manager?.get(folder);
      if (!shard || shard.name.toLowerCase() === calledOff.shard.toLowerCase()) continue;
      if (shard.state === 'stopped') {
        manager?.start(folder);
        continue;
      }
      if (!this.directory.isConnected(shard.name)) continue;
      await this.directory.call(shard.name, {
        actor: calledOff.by,
        address: '127.0.0.1',
        serviceAdmin: true,
        confirmed: true,
        method: 'POST',
        path: '/api/server/restart/cancel',
        query: new URLSearchParams(),
        body: {},
      });
    }
    this.log.info(
      `the update's restart was called off on ${calledOff.shard} by ${calledOff.by}: every shard runs on, on the version it started with`,
    );
    this.selfUpdate.calledOff();
  }
  /** How a hosted service stands, for its host. */
  private hostedStatus(hosted: Hosted): HostedStatus {
    const joined = new Map(
      this.directory.shardList().map((shard) => [shard.name.toLowerCase(), shard]),
    );
    return {
      players: [...joined.values()].reduce((sum, shard) => sum + shard.players, 0),
      needsAdmin: this.directory.admins.waitingForAdmin,
      adminCode: this.directory.admins.currentCode ?? null,
      publicAddress: hosted.publicAddress,
      maxShards: hosted.maxShards,
      shardPorts: hosted.shardPorts,
      shards: (this.shards?.list() ?? []).map((shard) => {
        const listed = joined.get(shard.name.toLowerCase());
        return {
          folder: shard.folder,
          name: shard.name,
          era: listed?.eraName ?? null,
          port: shard.port,
          state: shard.state,
          enabled: shard.enabled,
          connected: listed !== undefined,
          players: listed?.players ?? 0,
          startedAt: shard.startedAt,
          crashes: shard.crashes,
        };
      }),
    };
  }

  /** A request of the host's own, passed to a shard as from its panel's top admin. */
  private hostRequest(method: string, path: string, body?: Record<string, unknown>): PanelRequest {
    return {
      actor: 'host',
      serviceAdmin: true,
      byHost: true,
      address: '127.0.0.1',
      method,
      path,
      query: new URLSearchParams(),
      ...(body ? { body } : {}),
    };
  }

  /**
   * Each shard's script packages, for the host's site to show: asked of a shard that is running,
   * read from its folders where it is not.
   */
  private async hostedPackages(): Promise<{ shards: unknown[] }> {
    const manager = this.shards;
    if (!manager) return { shards: [] };
    const joined = new Set(this.directory.shardList().map((shard) => shard.name.toLowerCase()));
    const shards = await Promise.all(
      manager.list().map(async (shard) => {
        if (joined.has(shard.name.toLowerCase())) {
          const answer = await this.directory.call(
            shard.name,
            this.hostRequest('GET', '/api/scripts/packages'),
          );
          if (answer.status === 200 && 'json' in answer)
            return {
              folder: shard.folder,
              name: shard.name,
              running: true,
              ...(answer.json as Record<string, unknown>),
            };
        }
        const folders = manager.folders(shard.folder);
        const status = folders
          ? new SitePackages({
              dataDir: folders.dataDir,
              scriptsDir: () => folders.scriptsDir,
              era: () => '',
              site: packageSite(),
              reload: async () => undefined,
              emit: () => undefined,
              warn: () => undefined,
            }).status()
          : { available: false, packages: [], old: [] };
        return { folder: shard.folder, name: shard.name, running: false, ...status };
      }),
    );
    return { shards };
  }

  /** Asks one running shard to change its packages, as its own panel's top admin would. */
  private async hostedShardPackages(
    folder: string,
    action: string,
    body: Record<string, unknown>,
  ): Promise<{ status: number; json: unknown }> {
    const shard = this.shards?.get(folder);
    if (!shard) throw new LoginServiceError(404, 'There is no such shard.');
    const path = HOST_PACKAGE_ACTIONS[action];
    if (!path) throw new LoginServiceError(404, 'There is nothing there.');
    const joined = this.directory
      .shardList()
      .some((one) => one.name.toLowerCase() === shard.name.toLowerCase());
    if (!joined)
      throw new LoginServiceError(
        409,
        'Start the shard first: it fetches its packages from the site itself.',
      );
    const passed: Record<string, unknown> = {};
    for (const key of ['key', 'resource', 'version', 'acceptFlags', 'digest'])
      if (body[key] !== undefined) passed[key] = body[key];
    const answer = await this.directory.call(shard.name, this.hostRequest('POST', path, passed));
    this.log.info(`the host asked shard ${folder} to ${action} its packages: ${answer.status}`);
    return { status: answer.status, json: 'json' in answer ? answer.json : null };
  }

  /** Says the host's words to the players of every shard running, as each shard's panel would. */
  private async hostedAnnounce(text: string): Promise<{ shards: number }> {
    if (!text.trim()) throw new LoginServiceError(400, 'text is empty.');
    const answers = await Promise.all(
      this.directory.shardList().map((shard) =>
        this.directory.call(shard.name, {
          actor: 'host',
          serviceAdmin: true,
          address: '127.0.0.1',
          method: 'POST',
          path: '/api/broadcast',
          query: new URLSearchParams(),
          body: { text },
        }),
      ),
    );
    const heard = answers.filter((answer) => answer.status === 200).length;
    this.log.info(`the host's announcement reached ${heard} of ${answers.length} shards`);
    return { shards: heard };
  }

  private async hostedShard(does: 'start' | 'stop' | 'restart', folder: string): Promise<void> {
    const shards = this.shards;
    if (!shards?.get(folder)) throw new LoginServiceError(404, 'There is no such shard.');
    try {
      if (does === 'start') shards.start(folder);
      else if (does === 'stop') await shards.stop(folder);
      else await shards.restart(folder);
    } catch (error) {
      throw new LoginServiceError(409, error instanceof Error ? error.message : String(error));
    }
    this.log.info(`the host asked to ${does} shard ${folder}`);
  }

  async listen(): Promise<{ login: number; service: number; panel: number; api: number }> {
    const { config, log } = this;
    this.ports.service = await this.http.listen(config.serviceHost, config.servicePort);
    this.ports.login = await this.listener.listen(config.host, config.port);
    if (config.panelPort !== null) {
      this.admin = new AdminServer(
        this.panel.panelSide(),
        this.audit,
        config.panelSecureCookies || this.hosted !== null,
        this.panelMemory,
      );
      this.ports.panel = await this.admin.listen(config.panelHost, config.panelPort);
    }
    if (config.apiPort !== null) {
      this.api = new ApiServer(this.panel.apiSide(), this.access);
      this.ports.api = await this.api.listen(config.apiHost, config.apiPort);
    }
    this.webhooks.start();
    // The end of an update, found as the service started again, told now that webhooks hear it.
    this.selfUpdate.publish();
    // The shards it runs start once it can take them; those running already (a restart of the service) run on.
    this.shards?.startAll();
    // After an update's restart: those that ran before it, but do not start with the service, too.
    for (const folder of this.selfUpdate.shardsToStart()) {
      const shard = this.shards?.get(folder);
      if (!shard || shard.state !== 'stopped') continue;
      try {
        this.shards?.start(folder);
      } catch (error) {
        log.warn(
          `${shard.name} was not started again after the update: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
    log.info(
      `login service: players log in on ${config.host}:${this.ports.login}, shards connect on ${config.serviceHost}:${this.ports.service}; ${this.directory.accounts.size} ${this.directory.accounts.size === 1 ? 'account' : 'accounts'}`,
    );
    // With no admin yet, the panel offers to make the first, with a code only this log shows.
    const code = this.directory.admins.newCode();
    if (code)
      log.warn(
        config.panelPort === null
          ? 'the login service has no admin yet: set panelPort in login.config.json and restart, then create the first admin on its panel'
          : `the login service has no admin yet: open its admin panel on port ${this.ports.panel} and create the first admin with the code ${code}`,
      );
    const every = (ms: number, task: () => unknown, what: string): void => {
      this.timers.push(scheduleMaintenance(ms, task, what, log));
    };
    every(60_000, () => this.access.flush(), 'saving api keys');
    if (config.backupIntervalMinutes > 0)
      every(
        config.backupIntervalMinutes * 60_000,
        () =>
          this.db.backup(join(config.dataDir, 'backups'), config.backupsToKeep).then(
            () => void this.disk.check(true),
            (error: unknown) => {
              if (!isDiskFull(error)) throw error;
              reportStorageError(
                log,
                'The disk is full: no backup of the accounts was made. The backups there are kept as they were: free some space on the drive (old backups and logs in the data folder).',
              );
              void this.disk.check(true);
            },
          ),
        'backup',
      );
    this.timers.push(this.disk.start());
    return this.ports;
  }

  async stop(): Promise<void> {
    if (this.stopped) return;
    this.stopped = true;
    try {
      await this.close();
    } finally {
      this.unlock();
    }
  }

  private async close(): Promise<void> {
    for (const cancel of this.timers) cancel();
    this.timers = [];
    this.webhooks.stop();
    await this.admin?.stop();
    await this.api?.stop();
    try {
      this.access.flush();
    } catch (error) {
      reportStorageError(this.log, `saving api keys failed: ${String(error)}`);
    }
    await this.listener.stop();
    // A forwarder of its own goes with it; one kept across restarts (login/main.ts) is closed when the service stops for good.
    if (this.ownForwarder) this.forwarder.closeAll();
    await this.http.stop();
    this.db.close();
  }
}
