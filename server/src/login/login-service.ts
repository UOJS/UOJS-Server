import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AdminServer, PanelMemory } from '../admin/admin-server.ts';
import { AuditLog } from '../admin/history.ts';
import { ApiAccess } from '../api/access.ts';
import { buildAccessApi } from '../api/access-api.ts';
import { ApiServer } from '../api/api-server.ts';
import { WebhookSender } from '../api/webhooks.ts';
import { createLogger, type Logger } from '../log.ts';
import { reportStorageError, scheduleMaintenance } from '../storage/maintenance.ts';
import { LOCK_FILE, WorldInUseError, lockWorld } from '../storage/world-lock.ts';
import { validateLoginConfig, type LoginConfig } from './config.ts';
import { LoginDirectory } from './directory.ts';
import { LoginDatabase } from './login-db.ts';
import { LoginListener } from './login-listener.ts';
import { ServicePanel } from './panel-side.ts';
import { ServiceHttp } from './service-http.ts';
import type { ShardManager } from './shard-manager.ts';
import type { PanelRequest } from '../admin/panel-requests.ts';
import { SitePackages, packageSite } from '../scripting/site-packages.ts';
import { updatesFor, type UpdateChecker, type Updates } from '../updates.ts';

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
    this.directory.revokeSessions = (name) => this.admin?.endSessionsOf(name);
    const hosted = options.hosted ?? null;
    this.hosted = hosted;
    this.updates = options.updates;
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
    // The shards it runs start once it can take them; those running already (a restart of the service) run on.
    this.shards?.startAll();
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
        () => this.db.backup(join(config.dataDir, 'backups'), config.backupsToKeep),
        'backup',
      );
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
