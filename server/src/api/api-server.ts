import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { HttpError, type Body } from '../admin/admin-api.ts';
import type { PanelAnswer, PanelRequest } from '../admin/panel-requests.ts';
import { EVENT_TYPES, matchesType, type EventBus, type GameEvent } from '../events.ts';
import { clientAddress } from '../admin/client-address.ts';
import type { Logger } from '../log.ts';
import {
  AREAS,
  PROTECTED,
  UPDATE_SCOPE,
  scopeAllows,
  type ApiAccess,
  type ApiKey,
} from './access.ts';
import { CATALOG } from './catalog.ts';
import { SETTINGS } from '../admin/settings.ts';

/**
 * The API for applications outside the server: a web site showing who is
 * online, a Discord bot, a launcher, a tool that manages spawners.
 *
 * It offers what the admin panel offers, by running the same functions, plus
 * a live stream of events. What differs is who is asking: a request carries
 * an API key (Authorization: Bearer ...) made in the admin panel, and the key
 * carries scopes that say which areas it may read and write. What the panel
 * would ask a password for needs the "protected" scope instead.
 *
 * - Off unless a port is configured, and bound to this machine by default.
 * - Everything a key does is recorded in the same activity log as the panel.
 * - Each key is limited to a number of requests a minute, and each address to
 *   a number of wrong keys, so a leaked address cannot be used to guess keys.
 * - Any web page may call it (CORS is open): a request is authorised by the
 *   key it carries, never by a cookie, so there is nothing for another site
 *   to ride on.
 * It speaks plain HTTP; put it behind something that adds TLS before exposing
 * it, or keys cross the network in the clear.
 */

const MAX_BODY_BYTES = 64 * 1024;
/** What may be sent at once where more is wanted: another shard's settings file. */
const LARGER_BODIES: Readonly<Record<string, number>> = { '/api/settings/import': 1024 * 1024 };
const REQUESTS_PER_MINUTE = 600;
const WRONG_KEYS_PER_MINUTE = 20;
const STREAMS_PER_KEY = 10;
const HEARTBEAT_MS = 20_000;
/** How much may wait to be read on one event stream before it is closed. */
const MAX_STREAM_BACKLOG_BYTES = 4 * 1024 * 1024;

const HEADERS: Readonly<Record<string, string>> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, Last-Event-ID',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Max-Age': '600',
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'no-store',
};

interface Window {
  count: number;
  resetAt: number;
}

/**
 * What an API is in front of: a shard, or the login service and its shards.
 * The side runs what a key asks (panel-requests.ts on a shard, which records
 * it); the API checks the key, its scopes and its limits first.
 */
export interface ApiSide {
  log: Logger;
  /** What it calls itself, in the answer to GET /v1. */
  name(): string;
  /** The events it streams: a shard's own, or every shard's on the login service. */
  events: EventBus;
  /** What there is to read and do, and what of it asks for the protected scope. */
  endpoints(): { reads: string[]; actions: Record<string, boolean | 'sometimes'> };
  /** Runs what a key asks. `url` is there for what the side reads of it, such as the shard named. */
  run(request: PanelRequest, url: URL): Promise<PanelAnswer>;
  /** What else GET /v1 says, such as the shards there are. */
  describe?(): Record<string, unknown>;
  /** Events of the scripts' own, beside the server's, by type (a system's `api`). */
  eventTypes?(): Record<string, string>;
  /** The proxies trusted to say whose a request is (the web proxy setting), read at each request. */
  webProxies?(): readonly string[];
}

export class ApiServer {
  private readonly server: Server;
  private readonly used = new Map<string, Window>();
  private readonly wrong = new Map<string, Window>();
  private readonly streams = new Map<string, Set<ServerResponse>>();
  port = 0;

  private readonly side: ApiSide;
  private readonly access: ApiAccess;

  constructor(side: ApiSide, access: ApiAccess) {
    this.side = side;
    this.access = access;
    this.server = createServer((req, res) => {
      this.handle(req, res).catch((error: unknown) => {
        const status = error instanceof HttpError ? error.status : 500;
        if (status === 500)
          side.log.error(
            `api: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`,
          );
        this.json(res, status, {
          error: error instanceof HttpError ? error.message : 'Something went wrong on the server.',
        });
      });
    });
  }

  listen(host: string, port: number): Promise<number> {
    return new Promise((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(port, host, () => {
        this.server.off('error', reject);
        // From now on an error (out of file handles, say, as a connection is taken) is said and lived with:
        // with nothing listening for it, it would end the whole process, and every player with it.
        this.server.on('error', (error) => this.side.log.warn(`api: ${error.message}`));
        this.port = (this.server.address() as AddressInfo).port;
        this.side.log.info(`api on http://${host}:${this.port}/v1`);
        if (host !== '127.0.0.1' && host !== 'localhost' && host !== '::1') {
          this.side.log.warn(
            'the api is reachable from other machines over plain HTTP; put it behind TLS',
          );
        }
        resolve(this.port);
      });
    });
  }

  stop(): Promise<void> {
    return new Promise((resolve) => {
      this.server.close(() => resolve());
      this.server.closeAllConnections();
    });
  }

  private json(
    res: ServerResponse,
    status: number,
    body: unknown,
    extra: Record<string, string> = {},
  ): void {
    if (res.headersSent) return;
    res.writeHead(status, {
      ...HEADERS,
      ...extra,
      'Content-Type': 'application/json; charset=utf-8',
    });
    res.end(JSON.stringify(body));
  }

  /** Counts one more in a per-minute window and says whether that is still within the limit. */
  private within(
    windows: Map<string, Window>,
    key: string,
    limit: number,
  ): { ok: boolean; retryAfter: number } {
    const now = Date.now();
    let window = windows.get(key);
    if (!window || window.resetAt < now)
      windows.set(key, (window = { count: 0, resetAt: now + 60_000 }));
    // Kept from growing without bound by a client that changes address or key name on every request.
    if (windows.size > 10_000)
      for (const [name, w] of windows) if (w.resetAt < now) windows.delete(name);
    return { ok: ++window.count <= limit, retryAfter: Math.ceil((window.resetAt - now) / 1000) };
  }

  private authenticate(req: IncomingMessage): ApiKey {
    const header = req.headers.authorization ?? '';
    const key = header.startsWith('Bearer ')
      ? this.access.authenticate(header.slice('Bearer '.length).trim())
      : undefined;
    // A good key is always let in: the limit is on wrong ones, from an address. Behind a proxy every
    // request comes from the proxy's address, and others' wrong keys would otherwise shut out the good.
    if (key) return key;
    const address = clientAddress(req, this.side.webProxies?.() ?? []);
    const tried = this.wrong.get(address);
    if (tried && tried.resetAt >= Date.now() && tried.count >= WRONG_KEYS_PER_MINUTE)
      throw new HttpError(429, 'Too many requests with a wrong key. Wait a minute.');
    this.within(this.wrong, address, WRONG_KEYS_PER_MINUTE);
    throw new HttpError(
      401,
      'Send an API key as "Authorization: Bearer <key>". Keys are made in the admin panel.',
    );
  }

  private async readBody(req: IncomingMessage, most = MAX_BODY_BYTES): Promise<Body> {
    if (!(req.headers['content-type'] ?? '').startsWith('application/json'))
      throw new HttpError(415, 'Send JSON, with Content-Type: application/json.');
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req as AsyncIterable<Buffer>) {
      size += chunk.length;
      if (size > most) throw new HttpError(413, 'That request is too large.');
      chunks.push(chunk);
    }
    try {
      const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed))
        throw new Error('not an object');
      return parsed as Body;
    } catch {
      throw new HttpError(400, 'That was not a JSON object.');
    }
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, HEADERS);
      res.end();
      return;
    }
    const url = new URL(req.url ?? '/', 'http://api');
    if (url.pathname !== '/v1' && !url.pathname.startsWith('/v1/'))
      throw new HttpError(404, 'The API lives under /v1.');
    const path = url.pathname.replace(/\/$/, '');

    const key = this.authenticate(req);
    const limit = this.within(this.used, key.id, REQUESTS_PER_MINUTE);
    if (!limit.ok)
      return this.json(
        res,
        429,
        { error: `This key is limited to ${REQUESTS_PER_MINUTE} requests a minute.` },
        { 'Retry-After': String(limit.retryAfter) },
      );
    const needs = (area: (typeof AREAS)[number], kind: 'read' | 'write'): void => {
      if (!scopeAllows(key.scopes, area, kind))
        throw new HttpError(403, `This key lacks the scope "${area}:${kind}".`);
    };

    // The panel's "/api/..." names, under "/v1/...".
    const name = `/api${path.slice('/v1'.length)}`;
    const entry = CATALOG[name];

    if (req.method === 'GET') {
      if (path === '/v1') return this.json(res, 200, this.describe(key));
      if (path === '/v1/events') {
        needs('events', 'read');
        return this.stream(req, res, key, url.searchParams);
      }
    } else if (req.method !== 'POST') throw new HttpError(405, 'Use GET to read and POST to act.');
    const kind = req.method === 'GET' ? 'read' : 'write';
    if (!entry || entry.panelOnly)
      throw new HttpError(404, 'There is nothing at that address. GET /v1 lists what there is.');
    needs(entry.area, kind);
    const body = kind === 'write' ? await this.readBody(req, LARGER_BODIES[name]) : undefined;
    // A setting that is as good as an action (sending every backup elsewhere, say) needs that
    // action's scope too.
    const changes = name === '/api/settings/update' ? body?.['changes'] : undefined;
    if (typeof changes === 'object' && changes !== null && !Array.isArray(changes))
      for (const key of Object.keys(changes)) {
        const action = SETTINGS.find((spec) => spec.key === key)?.asAction;
        const area = action ? CATALOG[action]?.area : undefined;
        if (area) needs(area, 'write');
      }
    // Who asks, and with what: the side runs it, says whether it is there, and records it.
    const answer = await this.side.run(
      {
        actor: `key:${key.name}`,
        key: { protected: key.scopes.includes(PROTECTED), scopes: [...key.scopes] },
        address: clientAddress(req, this.side.webProxies?.() ?? []),
        method: req.method,
        path: name,
        query: url.searchParams,
        ...(body ? { body } : {}),
      },
      url,
    );
    if ('binary' in answer) throw new HttpError(404, 'There is nothing at that address.');
    this.json(res, answer.status, answer.json);
  }

  /** What this key can reach: the answer to GET /v1, so the API explains itself. */
  private describe(key: ApiKey): unknown {
    const { reads, actions } = this.side.endpoints();
    const endpoints = Object.entries(CATALOG)
      .filter(([name, entry]) => !entry.panelOnly && (reads.includes(name) || name in actions))
      .map(([name, entry]) => {
        const kind = reads.includes(name) ? ('read' as const) : ('write' as const);
        return {
          method: kind === 'read' ? 'GET' : 'POST',
          path: `/v1${name.slice('/api'.length)}`,
          scope: `${entry.area}:${kind}`,
          // "sometimes" when it depends on what is sent, as with network settings.
          protected: kind === 'read' ? false : (actions[name] ?? false),
          summary: entry.summary,
          params: entry.params ?? {},
          // Scopes given by name besides its area's, such as "update": the key needs each of them.
          needs: [...(entry.needs ?? [])],
          allowed:
            scopeAllows(key.scopes, entry.area, kind) &&
            (entry.needs ?? []).every((scope) => key.scopes.includes(scope)),
        };
      });
    endpoints.push({
      method: 'GET',
      path: '/v1/events',
      scope: 'events:read',
      protected: false,
      summary:
        'A live stream of events (text/event-stream). Send Last-Event-ID, or ?after=, to pick up where a dropped connection left off.',
      params: {
        types: 'optional: comma-separated types, such as player.*,mobile.death',
        after: 'optional: replay kept events after this id first',
      },
      needs: [],
      allowed: scopeAllows(key.scopes, 'events', 'read'),
    });
    return {
      server: this.side.name(),
      ...this.side.describe?.(),
      version: 1,
      key: { name: key.name, scopes: key.scopes },
      limits: { requestsPerMinute: REQUESTS_PER_MINUTE, eventStreamsPerKey: STREAMS_PER_KEY },
      scopes: {
        areas: AREAS,
        kinds: ['read', 'write'],
        protected: PROTECTED,
        update: UPDATE_SCOPE,
      },
      endpoints,
      events: { ...EVENT_TYPES, ...this.side.eventTypes?.() },
    };
  }

  /** Server-sent events: what the server has kept since the caller last listened, then everything as it happens. */
  private stream(
    req: IncomingMessage,
    res: ServerResponse,
    key: ApiKey,
    query: URLSearchParams,
  ): void {
    let open = this.streams.get(key.id);
    if (!open) this.streams.set(key.id, (open = new Set()));
    if (open.size >= STREAMS_PER_KEY)
      throw new HttpError(429, `This key already has ${STREAMS_PER_KEY} event streams open.`);

    const types = (query.get('types') ?? '*')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const events = this.side.events;
    const asked = req.headers['last-event-id'] ?? query.get('after');
    const after = asked === null || asked === undefined ? events.lastId : Number(asked) || 0;

    res.writeHead(200, {
      ...HEADERS,
      'Content-Type': 'text/event-stream; charset=utf-8',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    const send = (event: GameEvent): void => {
      if (res.destroyed || !matchesType(event.type, types)) return;
      // A listener that has stopped reading is let go, not the server its memory: it can ask again from the last id it had.
      if (res.writableLength > MAX_STREAM_BACKLOG_BYTES) return void res.destroy();
      res.write(`id: ${event.id}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
    };
    res.write(': connected\n\n');
    for (const event of events.since(after)) send(event);
    const unsubscribe = events.subscribe((event) => {
      // A key revoked while a stream is open stops receiving at the next event.
      if (!this.access.keys.includes(key)) return res.end();
      send(event);
    });
    const heartbeat = setInterval(() => res.write(': still here\n\n'), HEARTBEAT_MS);
    heartbeat.unref();
    open.add(res);
    res.on('close', () => {
      unsubscribe();
      clearInterval(heartbeat);
      open.delete(res);
      if (open.size === 0 && this.streams.get(key.id) === open) this.streams.delete(key.id);
    });
  }
}
