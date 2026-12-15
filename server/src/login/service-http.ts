import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { timingSafeEqual } from 'node:crypto';
import { isIPv4 } from 'node:net';
import { sharedOf, type AccountChanges } from '../accounts/account-store.ts';
import type { ClientVersion } from '@uojs/protocol';
import type { FirewallEntry } from '../accounts/security.ts';
import type { Logger } from '../log.ts';
import type { LoginDirectory } from './directory.ts';
import type { HostedClientCheck } from './client-check.ts';
import type { HostedStatus } from './hosted.ts';
import type { Updates } from '../updates.ts';
import {
  LoginServiceError,
  type CallAnswer,
  type JoinRequest,
  type ServiceEvent,
  type ShardEvents,
  type ShardRole,
} from './protocol.ts';

/** The most a shard sends at once: its accounts as it joins. */
const MOST_BODY_BYTES = 64 * 1024 * 1024;
/** A comment on the stream of events this often keeps it open through anything that closes quiet connections. */
const PING_MS = 15_000;

type Body = Record<string, unknown>;

function text(body: Body, key: string): string {
  const value = body[key];
  if (typeof value !== 'string') throw new LoginServiceError(400, `${key} is missing.`);
  return value;
}

/** What the service does for a host that runs it for a customer (hosted.ts). */
export interface HostSide {
  key: string;
  status(): HostedStatus;
  /** Starts, stops or restarts one of its shards: a LoginServiceError says why not. */
  shard(does: 'start' | 'stop' | 'restart', folder: string): Promise<void>;
  /** Restarts the service in its process, reading the host's file again; its shards run on. */
  restart(): void;
  /** Looks at the service's folder of UO client files, and says whether they will do. */
  client(): HostedClientCheck;
  /** Says something to every player on its shards, as the host's word: an update coming, say. How many shards heard it. */
  announce(text: string): Promise<{ shards: number }>;
  /** Each shard's script packages from the site: its list, what is in place, and whether it is connected. */
  packages(): Promise<{ shards: unknown[] }>;
  /** Asks one shard to change its packages: connect (with the key the site made), add, remove, update or sync. */
  shardPackages(
    folder: string,
    action: string,
    body: Body,
  ): Promise<{ status: number; json: unknown }>;
}

/** How a shard's version of UOJS stands among the newest; with `check`, after asking for them anew. */
export type UpdatesFor = (commit: string | null, check: boolean) => Promise<Updates>;

const HOST_SHARD_ACTIONS: Readonly<Record<string, 'start' | 'stop' | 'restart'>> = {
  '/host/shards/start': 'start',
  '/host/shards/stop': 'stop',
  '/host/shards/restart': 'restart',
};

/**
 * The login service as the shards reach it: HTTP with JSON, each request
 * carrying the service's secret. See protocol.ts for what is said.
 */
export class ServiceHttp {
  private readonly server: Server;
  private readonly directory: LoginDirectory;
  private readonly secret: Buffer;
  private readonly log: Logger;
  private readonly streams = new Set<ServerResponse>();
  private readonly host: HostSide | undefined;
  private readonly updates: UpdatesFor;
  private readonly hostKey: Buffer | undefined;

  constructor(
    directory: LoginDirectory,
    secret: string,
    log: Logger,
    updates: UpdatesFor,
    host?: HostSide,
  ) {
    this.directory = directory;
    this.updates = updates;
    this.secret = Buffer.from(`Bearer ${secret}`);
    this.log = log;
    this.host = host;
    this.hostKey = host ? Buffer.from(`Bearer ${host.key}`) : undefined;
    this.server = createServer((req, res) => {
      this.handle(req, res).catch((error: unknown) => this.fail(res, error));
    });
  }

  listen(host: string, port: number): Promise<number> {
    return new Promise((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(port, host, () => {
        this.server.off('error', reject);
        // An error from now on is said and lived with, rather than ending the whole service.
        this.server.on('error', (error) => this.log.warn(`service port: ${error.message}`));
        resolve((this.server.address() as AddressInfo).port);
      });
    });
  }

  async stop(): Promise<void> {
    for (const stream of this.streams) stream.end();
    this.server.closeAllConnections();
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
  }

  private allowed(req: IncomingMessage): boolean {
    const given = Buffer.from(req.headers.authorization ?? '');
    return given.length === this.secret.length && timingSafeEqual(given, this.secret);
  }

  private fail(res: ServerResponse, error: unknown): void {
    const status = error instanceof LoginServiceError ? error.status : 500;
    if (status === 500)
      this.log.error(
        `service: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`,
      );
    if (res.headersSent) {
      res.end();
      return;
    }
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(
      JSON.stringify({
        error: status === 500 ? 'The login service failed.' : (error as Error).message,
      }),
    );
  }

  private async body(req: IncomingMessage): Promise<Body> {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) {
      size += (chunk as Buffer).length;
      if (size > MOST_BODY_BYTES) throw new LoginServiceError(413, 'That is too much at once.');
      chunks.push(chunk as Buffer);
    }
    try {
      const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error();
      return parsed as Body;
    } catch {
      throw new LoginServiceError(400, 'That is not JSON.');
    }
  }

  /**
   * What a host asks of a service it runs for a customer: how it stands, and
   * its shards started and stopped. Under the host's own key, which opens
   * nothing else here, as the shards' secret opens none of this.
   */
  private async hosted(req: IncomingMessage, res: ServerResponse, path: string): Promise<void> {
    const { host, hostKey } = this;
    const given = Buffer.from(req.headers.authorization ?? '');
    if (!host || !hostKey) throw new LoginServiceError(404, 'There is nothing there.');
    if (given.length !== hostKey.length || !timingSafeEqual(given, hostKey))
      throw new LoginServiceError(401, 'That is not the host key.');
    if (req.method === 'GET' && path === '/host/status') return this.reply(res, host.status());
    if (req.method === 'GET' && path === '/host/packages')
      return this.reply(res, await host.packages());
    if (req.method !== 'POST') throw new LoginServiceError(404, 'There is nothing there.');
    const body = await this.body(req);
    if (path === '/host/restart') {
      host.restart();
      return this.reply(res, {});
    }
    if (path === '/host/client/check') return this.reply(res, host.client());
    if (path === '/host/announce') return this.reply(res, await host.announce(text(body, 'text')));
    if (path === '/host/shards/packages') {
      const answer = await host.shardPackages(text(body, 'folder'), text(body, 'action'), body);
      if (answer.status !== 200) {
        const said = answer.json as { error?: unknown } | null;
        throw new LoginServiceError(
          answer.status,
          typeof said?.error === 'string' ? said.error : 'The shard refused.',
        );
      }
      return this.reply(res, answer.json);
    }
    const does = HOST_SHARD_ACTIONS[path];
    if (!does) throw new LoginServiceError(404, 'There is nothing there.');
    await host.shard(does, text(body, 'folder'));
    return this.reply(res, host.status());
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://service');
    if (url.pathname.startsWith('/host/')) return this.hosted(req, res, url.pathname);
    if (!this.allowed(req)) throw new LoginServiceError(401, 'That is not the secret.');
    if (req.method === 'GET' && url.pathname === '/events') return this.stream(url, req, res);
    if (req.method === 'GET' && url.pathname === '/shards')
      return this.reply(res, this.directory.shardList());
    if (req.method !== 'POST') throw new LoginServiceError(404, 'There is nothing there.');
    const body = await this.body(req);
    const d = this.directory;
    if (['/accounts/password', '/accounts/update', '/accounts/delete'].includes(url.pathname))
      d.checkMutationIdentity(text(body, 'username'), body['accountId']);
    switch (url.pathname) {
      case '/join':
        return this.reply(res, d.join(body as unknown as JoinRequest));
      case '/answer':
        d.answer(body as unknown as CallAnswer);
        return this.reply(res, {});
      case '/events':
        d.shardEvents(body as unknown as ShardEvents);
        return this.reply(res, {});
      case '/roles':
        d.setRoles(text(body, 'shard'), (body['roles'] ?? []) as ShardRole[]);
        return this.reply(res, {});
      case '/status':
        d.status(
          text(body, 'shard'),
          typeof body['players'] === 'number' ? body['players'] : 0,
          typeof body['era'] === 'string' && typeof body['eraName'] === 'string'
            ? { era: body['era'], eraName: body['eraName'] }
            : undefined,
        );
        return this.reply(res, {});
      case '/login': {
        const result = await d.login(
          text(body, 'username'),
          text(body, 'password'),
          text(body, 'address'),
        );
        return this.reply(
          res,
          result.ok
            ? { ok: true, account: sharedOf(result.account), shards: d.shardList() }
            : result,
        );
      }
      case '/key': {
        const key = d.issueKey(
          text(body, 'username'),
          text(body, 'shard'),
          (body['version'] ?? null) as ClientVersion | null,
        );
        if (!key) throw new LoginServiceError(404, 'That shard is not running.');
        return this.reply(res, key);
      }
      case '/redeem':
        return this.reply(
          res,
          await d.redeem(
            typeof body['key'] === 'number' ? body['key'] : 0,
            text(body, 'username'),
            text(body, 'password'),
            text(body, 'address'),
            text(body, 'shard'),
          ),
        );
      case '/accounts/create':
        return this.reply(res, await d.create(text(body, 'username'), text(body, 'password')));
      case '/accounts/password':
        return this.reply(res, await d.setPassword(text(body, 'username'), text(body, 'password')));
      case '/accounts/update':
        return this.reply(
          res,
          await d.update(text(body, 'username'), (body['changes'] ?? {}) as AccountChanges),
        );
      case '/accounts/delete':
        await d.remove(text(body, 'username'));
        return this.reply(res, {});
      case '/firewall/add': {
        const problem = await d.block(body['line'] as FirewallEntry);
        return this.reply(res, problem ? { problem } : {});
      }
      case '/firewall/remove':
        return this.reply(res, { removed: await d.unblock(text(body, 'entry'), text(body, 'by')) });
      // A shard's panel shows the addresses slowed down for failed logins here, and forgives them.
      case '/security/throttled':
        return this.reply(res, d.security.throttled());
      case '/security/forgive':
        return this.reply(res, { forgiven: d.security.forgive(text(body, 'address')) });
      case '/updates':
        return this.reply(
          res,
          await this.updates(
            typeof body['commit'] === 'string' ? body['commit'] : null,
            body['check'] === true,
          ),
        );
      default:
        throw new LoginServiceError(404, 'There is nothing there.');
    }
  }

  private reply(res: ServerResponse, value: unknown): void {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(value));
  }

  /** A shard's stream of events: it is in the shard list while this is open. */
  private stream(url: URL, req: IncomingMessage, res: ServerResponse): void {
    const name = url.searchParams.get('name') ?? '';
    const address = url.searchParams.get('address') ?? '';
    const port = Number(url.searchParams.get('port'));
    const era = url.searchParams.get('era') ?? '';
    const eraName = url.searchParams.get('eraName') ?? era;
    if (name.length === 0 || name.length > 31) throw new LoginServiceError(400, 'Name the shard.');
    if (!isIPv4(address)) throw new LoginServiceError(400, 'The address must be an IPv4 address.');
    if (!Number.isInteger(port) || port < 1 || port > 65535)
      throw new LoginServiceError(400, 'The port must be 1-65535.');
    // A stream already ended (the shard gone, or the service stopping) is written to no more.
    const open = (): boolean => !res.writableEnded && !res.destroyed;
    const send = (event: ServiceEvent): void => {
      if (open()) res.write(`data: ${JSON.stringify(event)}\n\n`);
    };
    if (this.directory.isConnected(name))
      throw new LoginServiceError(409, `A shard named ${name} is connected already.`);
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
    res.flushHeaders();
    this.streams.add(res);
    // Arriving tells every shard the list, this one among them.
    const leave = this.directory.arrive({ name, address, port, era, eraName }, send);
    const ping = setInterval(() => open() && res.write(': ping\n\n'), PING_MS);
    ping.unref();
    req.socket.setTimeout(0);
    const closed = (): void => {
      clearInterval(ping);
      this.streams.delete(res);
      leave();
    };
    res.on('close', closed);
  }
}
