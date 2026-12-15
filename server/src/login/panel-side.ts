import { existsSync, readFileSync } from 'node:fs';
import { addressList } from '../admin/client-address.ts';
import { writeSettingsFile } from '../settings-file.ts';
import type { IncomingMessage } from 'node:http';
import { validPattern } from '../accounts/security.ts';
import {
  HttpError,
  type Action,
  type ActionResult,
  type Body,
  type Read,
} from '../admin/admin-api.ts';
import type { PanelSide } from '../admin/admin-server.ts';
import { withoutSecrets, type AuditLog } from '../admin/history.ts';
import type { PanelAnswer, PanelRequest } from '../admin/panel-requests.ts';
import type { ApiSide } from '../api/api-server.ts';
import type { Logger } from '../log.ts';
import { EVENT_TYPES, matchesType } from '../events.ts';
import { LOGIN_SETTINGS, USUAL_API_PORT, USUAL_PANEL_PORT, type LoginConfig } from './config.ts';
import type { Hosted } from './hosted.ts';
import type { LoginDatabase } from './login-db.ts';
import { portFree, type ShardManager } from './shard-manager.ts';
import { createServer, isIPv4 } from 'node:net';
import { networkInterfaces } from 'node:os';
import type { LoginDirectory } from './directory.ts';
import type { UpdatesFor } from './service-http.ts';
import { updateWords, versionView } from '../updates.ts';
import { RUNNING } from '../version.ts';

export const SERVICE_SETUP_STEPS = ['connect', 'shards', 'admins'] as const;
type ServiceSetupStep = (typeof SERVICE_SETUP_STEPS)[number];

/** How far the login service's first setup has come. */
export interface ServiceSetup {
  done: boolean;
  steps: Partial<Record<ServiceSetupStep, string>>;
}

/** How long a click in the game may be waited for, passed on to a shard: the tool gives up after five minutes. */
const CLICK_MS = 6 * 60_000;

/**
 * The login service's panel and API, which cover every shard. What is the
 * service's (its shards, its admins and settings, its log, the API's keys
 * and webhooks) it answers itself; the rest is a shard's, chosen in the panel
 * (the X-Shard header) or named to the API (?shard=), and passed to that
 * shard to run as its own panel would. An admin of the service is an admin on
 * every shard; anyone else has their role on each shard.
 */
export class ServicePanel {
  private readonly directory: LoginDirectory;
  private readonly config: LoginConfig;
  private readonly configPath: string | undefined;
  private readonly log: Logger;
  private readonly audit: AuditLog;
  private readonly keys: { reads: Record<string, Read>; actions: Record<string, Action> };
  private readonly db: LoginDatabase;
  private readonly restart: (() => void) | undefined;
  /** Settings saved that wait for the service to be restarted. */
  private readonly waiting = new Set<keyof LoginConfig>();
  /** What was saved for those, by key: the running config keeps its own until the restart. */
  private readonly savedForRestart = new Map<keyof LoginConfig, unknown>();

  constructor(deps: {
    directory: LoginDirectory;
    config: LoginConfig;
    configPath: string | undefined;
    log: Logger;
    audit: AuditLog;
    keys: { reads: Record<string, Read>; actions: Record<string, Action> };
    db: LoginDatabase;
    restart?: () => void;
    shards?: ShardManager;
    serviceUrl: () => string;
    /** The ports the service has bound, by listener: those its config gives as 0 are picked when it starts. */
    boundPorts: () => BoundPorts;
    updates: UpdatesFor;
  }) {
    this.directory = deps.directory;
    this.config = deps.config;
    this.configPath = deps.configPath;
    this.log = deps.log;
    this.audit = deps.audit;
    this.keys = deps.keys;
    this.db = deps.db;
    this.restart = deps.restart;
    this.shards = deps.shards;
    this.serviceUrl = deps.serviceUrl;
    this.bound = deps.boundPorts;
    this.updates = deps.updates;
  }

  private readonly bound: () => BoundPorts;
  private readonly updates: UpdatesFor;

  /** The ports the service has bound. */
  private boundPorts(): number[] {
    return Object.values(this.bound());
  }

  private readonly shards: ShardManager | undefined;
  private readonly serviceUrl: () => string;

  /** The ports taken: the service's own (as it runs and as saved for a restart), its shards' (running or not), and those of shards started by hand. */
  private takenPorts(): number[] {
    const { config } = this;
    const saved = this.savedConfig();
    return [
      config.port,
      config.servicePort,
      config.panelPort,
      config.apiPort,
      saved.port,
      saved.panelPort,
      saved.apiPort,
      ...this.boundPorts(),
      ...this.directory.shardList().map((shard) => shard.port),
      ...(this.shards?.list().map((shard) => shard.port) ?? []),
    ].filter((port): port is number => port !== null && port !== 0);
  }

  /**
   * The first port after the players' that nothing has, nor the panel's and API's usual ones,
   * and that nothing else on this machine listens on.
   */
  private async freePort(): Promise<number> {
    // A hosted service's shards take the ports its host lets players reach: 0 when it has none left.
    if (this.shards?.limits) {
      const free = this.shards.freeHostedPorts();
      for (const port of free) if (await portFree(port)) return port;
      return free[0] ?? 0;
    }
    const taken = this.takenPorts();
    for (let tries = 0; tries < 100; tries++) {
      const port = firstShardPort(this.config, taken);
      if (port === 0) return 0;
      if (await portFree(port)) return port;
      taken.push(port);
    }
    return firstShardPort(this.config, taken);
  }

  /** What a host allows the service, where one runs it for a customer; null for a service that is its owner's. */
  private get hosted(): Hosted | null {
    return this.shards?.limits ?? null;
  }

  /** The port players log in on: the one its config says, or the one picked when it started where that is 0. */
  private loginPort(): number {
    return this.config.port !== 0 ? this.config.port : this.bound().login;
  }

  /** The settings its admins may change: without where it listens and players are sent, where its host decides that. */
  private settings() {
    return this.hosted
      ? LOGIN_SETTINGS.filter((spec) => !HOST_DECIDES.has(spec.key)).map(
          ({ hostedHelp, ...spec }) => (hostedHelp ? { ...spec, help: hostedHelp } : spec),
        )
      : LOGIN_SETTINGS.map(({ hostedHelp: _, ...spec }) => spec);
  }

  /** The shards the service runs, with whether each is connected, and what a new one would be given. */
  private async managed() {
    const connected = new Set(this.directory.shardList().map((shard) => shard.name.toLowerCase()));
    return {
      available: this.shards !== undefined,
      // Where the shards' folders are, for whoever runs the machine: a hosted service's are its host's to know.
      folder: this.hosted ? null : (this.shards?.root ?? null),
      shards: (this.shards?.list() ?? []).map((shard) => ({
        ...shard,
        connected: connected.has(shard.name.toLowerCase()),
      })),
      port: await this.freePort(),
      // What a host allows, where one runs the service for a customer; null for a service that is its owner's.
      hosted: this.shards?.limits
        ? {
            maxShards: this.shards.limits.maxShards,
            ports: this.shards.limits.shardPorts,
            freePorts: this.shards.freeHostedPorts(),
            publicAddress: this.shards.limits.publicAddress,
          }
        : null,
    };
  }

  /** What the panel asks of the shards the service runs. */
  private async shardAction(path: string, body: Body): Promise<ActionResult> {
    const shards = this.shards;
    if (!shards)
      throw new HttpError(
        501,
        'The login service was not started so it can run shards: start it with npm run login.',
      );
    const folder = typeof body['folder'] === 'string' ? body['folder'] : '';
    const named = (): string => {
      const shard = shards.get(folder);
      if (!shard) throw new HttpError(404, 'There is no such shard.');
      return shard.name;
    };
    const failing = <T>(run: () => T): T => {
      try {
        return run();
      } catch (error) {
        throw new HttpError(400, error instanceof Error ? error.message : String(error));
      }
    };
    switch (path) {
      case '/api/service/shards/create': {
        const name = typeof body['name'] === 'string' ? body['name'].trim() : '';
        const port = typeof body['port'] === 'number' ? body['port'] : Number(body['port']);
        if (!Number.isInteger(port) || port < 1 || port > 65535)
          throw new HttpError(400, 'The port must be 1-65535.');
        if (this.takenPorts().includes(port) || !(await portFree(port)))
          throw new HttpError(400, `Port ${port} is taken: choose another.`);
        const taken = [
          ...this.directory.shardList().map((one) => one.name.toLowerCase()),
          ...shards.list().map((one) => one.name.toLowerCase()),
        ];
        if (taken.includes(name.toLowerCase()))
          throw new HttpError(400, `There is a shard named ${name} already.`);
        const made = failing(() =>
          shards.create({
            name,
            port,
            loginService: this.serviceUrl(),
            secret: this.config.secret,
          }),
        );
        if (body['start'] !== false) shards.start(made.folder);
        return {
          // A hosted service's folders are its host's: its owner is told only of the shard.
          message: `${made.name} is made${this.hosted ? '' : ` in ${made.folder}`}${body['start'] !== false ? ', and starting: it joins in a moment, and its own first setup opens when it is chosen in the switcher' : ''}.`,
          data: { folder: made.folder },
        };
      }
      case '/api/service/shards/start':
        failing(() => shards.start(folder));
        return `${named()} is starting.`;
      case '/api/service/shards/stop':
        await shards.stop(folder).catch((error: unknown) => {
          throw new HttpError(404, error instanceof Error ? error.message : String(error));
        });
        return `${named()} is stopped. Its players were saved and put out of the game.`;
      case '/api/service/shards/restart':
        await shards.restart(folder).catch((error: unknown) => {
          throw new HttpError(404, error instanceof Error ? error.message : String(error));
        });
        return `${named()} is restarting.`;
      case '/api/service/shards/enabled': {
        const enabled = body['enabled'] === true;
        failing(() => shards.setEnabled(folder, enabled));
        return enabled
          ? `${named()} starts with the login service, and is started again if it stops unasked.`
          : `${named()} no longer starts with the login service.`;
      }
      case '/api/service/shards/delete': {
        const name = named();
        const kept = await shards.remove(folder);
        return this.hosted
          ? `${name} is stopped and taken away. Its world is kept: ask your host to have it again.`
          : `${name} is stopped and taken away. Its folder, with its world, is kept as ${kept}: move it back into the shards folder to have it again.`;
      }
    }
    throw new HttpError(404, 'There is nothing here.');
  }

  /** How far the service's first setup has come. */
  private setupState(): ServiceSetup {
    return this.db.kept<ServiceSetup>('onboarding') ?? { done: false, steps: {} };
  }

  private isAdmin(account: string): boolean {
    return this.directory.admins.roleOf(account) !== '';
  }

  /** The panel's side: sign-in with the shared accounts, the service's admins, and every shard. */
  panelSide(): PanelSide {
    return {
      log: this.log,
      accounts: this.directory.accounts,
      roles: this.directory.admins,
      sharesAccounts: true,
      kind: 'service',
      hosted: this.hosted !== null,
      mayUse: (account) => this.directory.mayUsePanel(account),
      webProxies: () => addressList(this.config.webProxy),
      run: (request, req) => this.run(request, req),
    };
  }

  /** The API's side: every shard's events, and what a key asks passed to the shard it names. */
  apiSide(): ApiSide {
    return {
      log: this.log,
      name: () => 'UOJS login service',
      webProxies: () => addressList(this.config.webProxy),
      events: this.directory.events,
      endpoints: () => this.directory.endpoints(),
      run: (request, url) => {
        const shards = this.directory.shardList();
        const named = url.searchParams.get('shard') ?? (shards.length === 1 ? shards[0]!.name : '');
        if (!named)
          return Promise.resolve({
            status: 400,
            json: {
              error: `Say which shard with ?shard=: ${shards.map((one) => one.name).join(', ') || 'none is running'}.`,
            },
          });
        return this.directory.call(named, request);
      },
      describe: () => ({
        shards: this.directory.shardList().map((shard) => ({
          name: shard.name,
          era: shard.era,
          players: shard.players,
        })),
      }),
    };
  }

  /** The shards someone may work on, with their role on each. */
  private shardsFor(account: string) {
    return this.directory
      .shardList()
      .map((shard) => ({
        name: shard.name,
        eraName: shard.eraName,
        players: shard.players,
        role: this.directory.roleOn(shard.name, account),
        levelName: this.directory.levelNameOn(shard.name, account),
      }))
      .filter((shard) => shard.role !== '');
  }

  private async run(request: PanelRequest, req: IncomingMessage): Promise<PanelAnswer> {
    try {
      return await this.answer(request, req);
    } catch (error) {
      if (error instanceof HttpError)
        return { status: error.status, json: { error: error.message } };
      this.log.error(
        `panel: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`,
      );
      return { status: 500, json: { error: 'Something went wrong on the login service.' } };
    }
  }

  private async answer(request: PanelRequest, req: IncomingMessage): Promise<PanelAnswer> {
    const { actor, path } = request;
    const admin = this.isAdmin(actor);
    const shardHeader = req.headers['x-shard'];
    const chosen = typeof shardHeader === 'string' ? decodeURIComponent(shardHeader) : '';
    const service = {
      admin,
      shards: this.shardsFor(actor),
      // Admins on every shard: each shard's staff are shown with them.
      admins: this.directory.admins.all().map((one) => one.account),
      // A host runs the service for a customer: the panel leaves out what only a machine's owner can do.
      hosted: this.hosted !== null,
    };

    // Who is signed in: as the chosen shard says, with the shards there are; or the service's alone.
    if (path === '/api/session' && request.method === 'GET') {
      const role = chosen ? this.directory.roleOn(chosen, actor) : '';
      if (role) {
        const answer = await this.directory.call(chosen, { ...request, serviceAdmin: admin });
        if ('json' in answer && answer.status === 200)
          return { status: 200, json: { ...(answer.json as object), service } };
      }
      return {
        status: 200,
        json: {
          account: actor,
          serverName: 'Login service',
          role: admin ? 'admin' : 'gm',
          areas: [],
          shard: null,
          service,
        },
      };
    }

    // The service's own: its admins only.
    if (path.startsWith('/api/service') || path in this.keys.reads || path in this.keys.actions) {
      if (!admin) throw new HttpError(404, 'There is nothing here.');
      return this.serviceRequest(request);
    }

    // The rest is a shard's: the one chosen, if they are staff on it.
    if (!chosen) throw new HttpError(409, 'Choose a shard first.');
    if (!this.directory.roleOn(chosen, actor))
      throw new HttpError(403, `You are not staff on ${chosen}.`);
    return this.directory.call(
      chosen,
      { ...request, serviceAdmin: admin },
      path === '/api/staff/target' ? CLICK_MS : undefined,
    );
  }

  private async serviceRequest(request: PanelRequest): Promise<PanelAnswer> {
    const { path, actor } = request;
    if (request.method === 'GET') {
      const read = this.keys.reads[path];
      if (read) return { status: 200, json: await read(actor, request.query) };
      if (path === '/api/service') return { status: 200, json: this.overview() };
      // The version the service runs: a shard's own is at /api/version, as it may have been started on another.
      if (path === '/api/service/version')
        return { status: 200, json: versionView(await this.updates(RUNNING.commit, false)) };
      if (path === '/api/service/onboarding') return { status: 200, json: await this.setup() };
      if (path === '/api/service/shards') return { status: 200, json: await this.managed() };
      // Every shard's events, as the service's API streams them and its webhooks carry them.
      if (path === '/api/service/events') {
        const types = (request.query.get('types') ?? '*')
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);
        const after = Number(request.query.get('after') ?? 0) || 0;
        const { events } = this.directory;
        return {
          status: 200,
          json: {
            lastId: events.lastId,
            types: EVENT_TYPES,
            events: events.since(after).filter((e) => matchesType(e.type, types)),
          },
        };
      }
      if (path === '/api/service/log') {
        const entries = this.log.recent();
        return {
          status: 200,
          json: {
            folder: `${this.config.dataDir}/logs`,
            entries,
            audit: [...this.audit.entries].reverse(),
          },
        };
      }
      throw new HttpError(404, 'There is nothing here.');
    }
    const body = request.body ?? {};
    const name = path.slice('/api/'.length);
    const record = (outcome: string, ok: boolean): void => {
      this.audit.record({
        admin: actor,
        address: request.address,
        action: name,
        detail: withoutSecrets(body),
        outcome,
        ok,
      });
      this.log[ok ? 'info' : 'warn'](
        `admin panel: ${actor} ${name} ${JSON.stringify(withoutSecrets(body))} -> ${outcome}`,
      );
    };
    const keyAction = this.keys.actions[path];
    const sensitive =
      path === '/api/service/admins' ||
      path === '/api/service/settings' ||
      path === '/api/service/secret' ||
      path === '/api/service/restart' ||
      path === '/api/service/shards/create' ||
      path === '/api/service/shards/delete' ||
      (keyAction !== undefined &&
        (typeof keyAction.sensitive === 'function'
          ? keyAction.sensitive(body)
          : keyAction.sensitive === true));
    if (sensitive && !request.confirmed) {
      const password = typeof body['confirmPassword'] === 'string' ? body['confirmPassword'] : '';
      const check = password
        ? await this.directory.accounts.authenticate(actor, password, false)
        : undefined;
      if (!check?.ok) {
        if (password) record('wrong password when asked to confirm', false);
        return {
          status: 403,
          json: {
            error: password ? 'That is not your password.' : 'Enter your password to confirm.',
            needsPassword: true,
          },
        };
      }
    }
    try {
      const result = keyAction
        ? await keyAction.run(body, actor)
        : path.startsWith('/api/service/shards/')
          ? await this.shardAction(path, body)
          : path === '/api/service/admins'
            ? this.setAdmin(body, actor)
            : path === '/api/service/settings'
              ? await this.changeSettings(body)
              : path === '/api/service/onboarding/step'
                ? this.setupStep(body)
                : path === '/api/service/secret'
                  ? this.showSecret()
                  : path === '/api/service/restart'
                    ? this.restartNow()
                    : path === '/api/service/version/check'
                      ? updateWords(await this.updates(RUNNING.commit, true))
                      : undefined;
      if (result === undefined) throw new HttpError(404, 'There is nothing here.');
      const message = typeof result === 'string' ? result : result.message;
      record(message, true);
      return {
        status: 200,
        json: { ...(typeof result === 'string' ? {} : result.data), ok: true, message },
      };
    } catch (error) {
      if (error instanceof HttpError) record(error.message, false);
      throw error;
    }
  }

  /** The shards' secret, for a shard run by hand: a hosted service's shards are all made on its panel. */
  private showSecret(): ActionResult {
    if (this.hosted)
      throw new HttpError(
        400,
        "This service's shards are made here, on its panel, which gives each the secret itself: there is none to show.",
      );
    return {
      message: "The shards' secret is shown: give it to each shard, and to nobody else.",
      data: { secret: this.config.secret },
    };
  }

  /** What the service's first setup chooses from, and how far it has come. */
  private async setup() {
    const { config, hosted } = this;
    return {
      state: this.setupState(),
      steps: SERVICE_SETUP_STEPS,
      hosted: hosted !== null,
      // Where players log in is its host's to say for a hosted service: the address and port to give them.
      connect: hosted
        ? {
            publicAddress: hosted.publicAddress,
            port: this.loginPort(),
            autoCreateAccounts: config.autoCreateAccounts,
            accountsPerAddress: config.accountsPerAddress,
          }
        : {
            host: config.host,
            port: config.port,
            publicAddress: config.publicAddress,
            addresses: Object.values(networkInterfaces())
              .flat()
              .filter((one) => one !== undefined && one.family === 'IPv4' && !one.internal)
              .map((one) => one!.address),
            autoCreateAccounts: config.autoCreateAccounts,
            accountsPerAddress: config.accountsPerAddress,
          },
      shards: this.directory.shardList(),
      // What a shard run by hand is pointed at: a hosted service has none.
      service: hosted ? null : { host: config.serviceHost, port: config.servicePort },
      // The ports already taken, and the panel's and API's usual ones, so the one suggested for a new shard is free.
      taken: avoidedPorts(this.config, this.takenPorts()),
      managed: await this.managed(),
      admins: this.directory.admins.all().map((one) => one.account),
      // How many accounts there are: an admin is made of one, and at first there is only the first admin's.
      accounts: this.directory.accounts.size,
      pendingRestart: [...this.waiting],
      canRestart: this.restart !== undefined,
    };
  }

  private setupStep(body: Body): string {
    const now = this.setupState();
    const step = body['step'];
    if (typeof step === 'string') {
      if (!SERVICE_SETUP_STEPS.includes(step as ServiceSetupStep))
        throw new HttpError(400, `"step" must be one of: ${SERVICE_SETUP_STEPS.join(', ')}.`);
      now.steps[step as ServiceSetupStep] = new Date().toISOString();
    }
    if (typeof body['done'] === 'boolean') now.done = body['done'];
    this.db.keep('onboarding', now);
    return now.done
      ? "The login service's setup is done. It can be opened again from its page."
      : 'Saved how far the setup has come.';
  }

  private restartNow(): string {
    if (!this.restart)
      throw new HttpError(
        501,
        'The service was not started in a way that lets the panel restart it.',
      );
    // After the reply has gone out.
    setTimeout(this.restart, 300);
    return 'The login service is restarting. The panel comes back in a moment.';
  }

  /** The service at a glance: its shards, admins and settings. */
  private overview() {
    const { config } = this;
    const saved = this.savedConfig();
    return {
      shards: this.directory.shardList(),
      admins: this.directory.admins.all().map((one) => one.account),
      accounts: this.directory.accounts.size,
      firewall: this.directory.security.firewall.length,
      ports: {
        login: config.port,
        service: config.servicePort,
        panel: config.panelPort,
        api: config.apiPort,
      },
      // Where players log in, where a host runs the service for a customer; null for a service that is its owner's.
      hosted: this.hosted
        ? { publicAddress: this.hosted.publicAddress, port: this.loginPort() }
        : null,
      settings: this.settings(),
      // A setting waiting for a restart shows what was saved for it, not what still runs.
      values: Object.fromEntries(this.settings().map((spec) => [spec.key, saved[spec.key]])),
      configFile: this.hosted ? null : (this.configPath ?? null),
      pendingRestart: [...this.waiting],
      canRestart: this.restart !== undefined,
      setupDone: this.setupState().done,
    };
  }

  /** Makes an account an admin of the service, or not. */
  private setAdmin(body: Body, actor: string): string {
    const name = typeof body['account'] === 'string' ? body['account'].trim() : '';
    const account = this.directory.accounts.get(name);
    if (!account) throw new HttpError(404, 'There is no such account.');
    const make = body['admin'] === true;
    if (!make && account.username.toLowerCase() === actor.toLowerCase())
      throw new HttpError(
        400,
        'You cannot stop being an admin yourself. Ask another admin, so nobody locks themselves out.',
      );
    this.directory.admins.set(account.username, make ? 'admin' : '');
    return make
      ? `${account.username} is an admin of the login service, and so of every shard.`
      : `${account.username} is no longer an admin of the login service.`;
  }

  /**
   * Turns away where the service could not listen once it is restarted, as a
   * restart that cannot open them stops the service: two of its ports the
   * same, a port a shard it runs has (running or not), one something else on
   * this machine listens on, or an address this machine does not have. Those
   * saved for the restart count, so a second change is checked against the first.
   */
  private async checkListeners(parsed: Partial<Record<keyof LoginConfig, unknown>>): Promise<void> {
    const saved = this.savedConfig();
    const label = (key: keyof LoginConfig) =>
      LOGIN_SETTINGS.find((one) => one.key === key)?.label ?? key;
    for (const key of LISTEN_ADDRESSES) {
      const address = parsed[key];
      if (typeof address !== 'string' || address === this.config[key]) continue;
      if (!localAddresses().has(address))
        throw new HttpError(
          400,
          `${label(key)} cannot be ${address}: this machine has no such address. Use 127.0.0.1, 0.0.0.0, or one of its own.`,
        );
    }
    const own = (['port', 'servicePort', 'panelPort', 'apiPort'] as const).map((key) => ({
      key,
      port: (key in parsed ? parsed[key] : saved[key]) as number | null,
    }));
    const ownShards = new Map<number, string>(
      this.shards?.list().map((shard): [number, string] => [shard.port, shard.name]) ?? [],
    );
    // Where the service listens now: free to it once it restarts.
    // The address each of its ports runs on now, by the port it has bound (picked where its config says 0).
    const bound = this.bound();
    const runningOn = new Map<number, string>(
      (Object.keys(LISTENS_ON) as (keyof typeof LISTENS_ON)[]).map((key) => [
        bound[BOUND_AS[key]] || (this.config[key] ?? 0),
        this.config[LISTENS_ON[key]],
      ]),
    );
    const ours = new Set([
      ...this.boundPorts(),
      this.config.port,
      this.config.panelPort,
      this.config.apiPort,
    ]);
    for (const [index, one] of own.entries()) {
      const hostKey = LISTENS_ON[one.key];
      // Checked where its port or its address changes.
      if (!(one.key in parsed) && !(hostKey in parsed)) continue;
      if (one.port === null || one.port === 0) continue;
      const host = (parsed[hostKey] as string | undefined) ?? saved[hostKey];
      const same = own.find((other, at) => at !== index && other.port === one.port);
      if (same)
        throw new HttpError(
          400,
          same.key === 'servicePort'
            ? `${label(one.key)} cannot be ${one.port}: the shards reach the service on that port.`
            : `${label(one.key)} cannot be ${one.port}: ${label(same.key)} is on that port.`,
        );
      const shard = ownShards.get(one.port);
      if (shard)
        throw new HttpError(
          400,
          `${label(one.key)} cannot be ${one.port}: the shard ${shard} is on that port.`,
        );
      // A port the service holds now is free to it after the restart, on every address but where
      // the service itself has it; on one address of its own it can be tried beside it.
      const free = !ours.has(one.port)
        ? await canListen(host, one.port)
        : host === '0.0.0.0' ||
          // Narrowed from every network, it is on an address the listener that holds it already has.
          runningOn.get(one.port) === '0.0.0.0' ||
          host === runningOn.get(one.port) ||
          (await freeOn(host, one.port));
      if (!free)
        throw new HttpError(
          400,
          `${label(one.key)} cannot be ${one.port}: something else on this machine listens on it.`,
        );
    }
  }

  /** The config as it will be after a restart: the running one, with what waits for the restart. */
  private savedConfig(): LoginConfig {
    const saved = { ...this.config };
    for (const key of this.waiting) Object.assign(saved, { [key]: this.savedForRestart.get(key) });
    return saved;
  }

  /** One save at a time: each is checked against what the one before saved. */
  private saving: Promise<unknown> = Promise.resolve();

  private changeSettings(body: Body): Promise<string> {
    const next = this.saving.then(() => this.saveSettings(body));
    this.saving = next.catch(() => undefined);
    return next;
  }

  /** Changes the service's settings: each at once or for the restart, and written to its config file. */
  private async saveSettings(body: Body): Promise<string> {
    const changes = body['changes'];
    if (typeof changes !== 'object' || changes === null || Array.isArray(changes))
      throw new HttpError(400, 'Say what to change.');
    const parsed: Partial<Record<keyof LoginConfig, unknown>> = {};
    for (const [key, value] of Object.entries(changes as Record<string, unknown>)) {
      const spec = LOGIN_SETTINGS.find((one) => one.key === key);
      if (!spec) throw new HttpError(400, `"${key}" is not a setting the panel changes.`);
      if (HOST_DECIDES.has(spec.key) && this.hosted)
        throw new HttpError(400, `${spec.label} is not changed here: your host decides it.`);
      if (spec.optional && (value === null || value === '')) {
        parsed[spec.key] = null;
        continue;
      }
      if (spec.type === 'boolean') {
        if (typeof value !== 'boolean')
          throw new HttpError(400, `${spec.label} must be on or off.`);
        parsed[spec.key] = value;
      } else if (spec.type === 'number') {
        // Nothing given (null, an empty field) is not 0: that would take a limit away unasked.
        const number =
          typeof value === 'number'
            ? value
            : typeof value === 'string' && value.trim() !== ''
              ? Number(value)
              : NaN;
        const [least, most] = [spec.min ?? 0, spec.max ?? 1_000_000];
        if (!Number.isInteger(number) || number < least || number > most)
          throw new HttpError(
            400,
            spec.max !== undefined
              ? `${spec.label} must be a whole number from ${least} to ${most}.`
              : `${spec.label} must be a whole number, ${least} or more.`,
          );
        if (spec.key === 'backupsToKeep' && number < 1)
          throw new HttpError(
            400,
            this.hosted
              ? `${spec.label} must be 1 or more.`
              : `${spec.label} must be 1 or more. To make no backups, set backupIntervalMinutes to 0 in the config file.`,
          );
        parsed[spec.key] = number;
      } else if (LISTEN_ADDRESSES.has(spec.key) || spec.key === 'publicAddress') {
        const text = typeof value === 'string' ? value.trim() : '';
        if (!isIPv4(text))
          throw new HttpError(
            400,
            LISTEN_ADDRESSES.has(spec.key)
              ? `${spec.label} must be an address such as 127.0.0.1 or 0.0.0.0.`
              : `${spec.label} must be an address such as 127.0.0.1 or 192.168.1.20.`,
          );
        parsed[spec.key] = text;
      } else {
        const text = typeof value === 'string' ? value.trim() : '';
        const bad = text
          .split(',')
          .map((one) => one.trim())
          .find((one) => one !== '' && !validPattern(one));
        if (bad)
          throw new HttpError(
            400,
            `"${bad}" is not an address, a block such as 10.0.0.0/8, or a pattern such as 192.168.*.`,
          );
        parsed[spec.key] = text;
      }
    }
    const keys = Object.keys(parsed) as (keyof LoginConfig)[];
    if (keys.length === 0) throw new HttpError(400, 'Nothing was changed.');
    await this.checkListeners(parsed);
    if (this.configPath) {
      const saved = existsSync(this.configPath)
        ? (JSON.parse(readFileSync(this.configPath, 'utf8')) as Record<string, unknown>)
        : this.config;
      writeSettingsFile(this.configPath, { ...saved, ...parsed });
    }
    // Publish the change only once it has been saved.
    for (const key of keys) {
      const spec = LOGIN_SETTINGS.find((one) => one.key === key)!;
      if (!spec.restart) Object.assign(this.config, { [key]: parsed[key] });
      else if (parsed[key] === this.config[key]) this.waiting.delete(key);
      else {
        this.waiting.add(key);
        this.savedForRestart.set(key, parsed[key]);
      }
    }
    const labels = keys.map((key) => LOGIN_SETTINGS.find((one) => one.key === key)!.label);
    return `Changed: ${labels.join(', ')}.`;
  }
}

/** The ports the service has bound, by listener; 0 for one that is off. */
export interface BoundPorts {
  login: number;
  service: number;
  panel: number;
  api: number;
}

/** Each port setting's listener. */
const BOUND_AS = {
  port: 'login',
  servicePort: 'service',
  panelPort: 'panel',
  apiPort: 'api',
} as const;

/** The address each of the service's ports listens on. */
const LISTENS_ON = {
  port: 'host',
  servicePort: 'serviceHost',
  panelPort: 'panelHost',
  apiPort: 'apiHost',
} as const;

/**
 * Whether a port can be listened on at an address, and at 0.0.0.0 too: one
 * held on a single address can still be taken on every network on some
 * systems, so each is tried.
 */
async function canListen(address: string, port: number): Promise<boolean> {
  return (await freeOn(address, port)) && (address === '0.0.0.0' || (await portFree(port)));
}

/** Whether a port can be listened on at one address. */
function freeOn(host: string, port: number): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const probe = createServer();
    probe.once('error', () => resolve(false));
    probe.listen(port, host, () => probe.close(() => resolve(true)));
  });
}

/** The addresses this machine may listen on: every network (0.0.0.0) and its own IPv4 ones. */
function localAddresses(): Set<string> {
  const addresses = new Set(['0.0.0.0', '127.0.0.1']);
  for (const one of Object.values(networkInterfaces()).flat())
    if (one && one.family === 'IPv4') addresses.add(one.address);
  return addresses;
}

/** Where the service listens: what a host decides for a service it runs, with the address players are sent to. */
const LISTEN_ADDRESSES: ReadonlySet<keyof LoginConfig> = new Set<keyof LoginConfig>([
  'host',
  'panelHost',
  'apiHost',
]);
const HOST_DECIDES: ReadonlySet<keyof LoginConfig> = new Set<keyof LoginConfig>([
  ...LISTEN_ADDRESSES,
  'publicAddress',
  'port',
  'panelPort',
  'apiPort',
  // A host chooses the version its services run, and shows it on its own site.
  'lookForUpdates',
]);

/**
 * The ports a new shard is not offered: those taken, and the panel's and the
 * API's usual ports while they are off, so turning either on later finds its
 * port free.
 */
export function avoidedPorts(
  config: Pick<LoginConfig, 'panelPort' | 'apiPort'>,
  taken: readonly number[],
): number[] {
  return [
    ...taken,
    ...(config.panelPort === null ? [USUAL_PANEL_PORT] : []),
    ...(config.apiPort === null ? [USUAL_API_PORT] : []),
  ];
}

/**
 * The port offered to a new shard: the first after the players' that is not
 * avoided, or from 1024 where none is left above it; 0 where none is left at all.
 */
export function firstShardPort(
  config: Pick<LoginConfig, 'port' | 'panelPort' | 'apiPort'>,
  taken: readonly number[],
): number {
  const avoided = new Set(avoidedPorts(config, taken));
  for (let port = config.port + 1; port <= 65535; port++) if (!avoided.has(port)) return port;
  for (let port = 1024; port <= config.port; port++)
    if (port !== config.port && !avoided.has(port)) return port;
  return 0;
}
