import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bannedNow, type AccountStore } from '../accounts/account-store.ts';
import { addressMatches } from '../accounts/security.ts';
import { clientAddress } from './client-address.ts';
import type { StaffRoles } from '../accounts/staff-roles.ts';
import type { Logger } from '../log.ts';
import { LoginServiceError } from '../login/protocol.ts';
import { HttpError, type Body } from './admin-api.ts';
import type { AuditLog } from './history.ts';
import type { PanelAnswer, PanelRequest } from './panel-requests.ts';

/**
 * The web admin panel's HTTP server: on a shard of its own, in the same
 * process as the game, so everything it shows is live and everything it does
 * goes through the same code as a staff command; or on the login service,
 * where one panel covers every shard. What the panel can show and do is the
 * side's (panel-requests.ts on a shard, login/panel-side.ts on the service);
 * this file is the gate in front of it.
 *
 * It is a way in to full control, so it is built to be hard to misuse:
 * - Off unless a port is configured, and bound to this machine by default.
 * - Sign-in is a game account that is staff here, checked against the same
 *   password hash as the game login. There is no separate admin password to
 *   leak or forget. With no admin yet, it offers to make the first, given a
 *   code that only the server's log shows.
 * - What a session may do follows its account's role, read on every request.
 *   An admin has everything. A game master has the same areas as in the game
 *   (players, characters, the world, items, content) and none of what asks
 *   for a password again; everything else answers as if it were not there.
 * - A session is a random token in a cookie scripts cannot read and other
 *   sites cannot send. It lasts while it is used (eight hours since the last
 *   request, a week at most since signing in), and is kept on disk as a hash
 *   of the token only, so a restart does not sign staff out. Every request that changes anything must also come
 *   from the panel's own origin and carry JSON, which a form on another site
 *   cannot produce.
 * - The actions that decide who controls the server (staff roles, deleting
 *   accounts, network settings, shutting down) ask for the admin's password
 *   again, so a session left open on a screen is not enough for them. Once
 *   given (signing in gives it too), it is good for that session for a
 *   quarter of an hour, so a setup of several such pages does not ask. A handful of wrong passwords there ends
 *   the account's sessions.
 * - A game master may not act on an admin's character or what is theirs.
 * - Sign-in attempts are limited per address.
 * - Everything done is recorded with who did it and from where, with
 *   passwords removed, in memory and in a file.
 * - Pages may only load the panel's own scripts and styles, and cannot be
 *   framed.
 * It speaks plain HTTP. To reach it from another machine, put it behind
 * something that adds TLS; do not expose it directly.
 */

/** A session ends this long after its last use... */
const SESSION_IDLE_HOURS = 8;
/** ...and this long after signing in, however much it is used. */
const SESSION_MOST_DAYS = 7;
/** How often a session in use is extended (and so written to disk): not on every request. */
const EXTEND_EVERY_MS = 60_000;
/** How long a password given again is good for, in that session, before the next such action asks once more. */
const CONFIRMED_MINUTES = 15;
/** Wrong passwords given again that end a session, past the account's own limit where an action counts them: signing in again is limited per address. */
const WRONG_CONFIRMATIONS = 10;
const SESSION_COOKIE = 'uojs_admin';
const MAX_BODY_BYTES = 16 * 1024;
/** What may be sent at once where more is wanted: another shard's settings file. */
const LARGER_BODIES: Readonly<Record<string, number>> = { '/api/settings/import': 1024 * 1024 };
const LOGIN_ATTEMPTS_PER_MINUTE = 5;

const WEB_DIR = fileURLToPath(new URL('../../web/', import.meta.url));
const STATIC_FILES: Readonly<Record<string, { file: string; type: string }>> = {
  '/': { file: WEB_DIR + 'index.html', type: 'text/html; charset=utf-8' },
  '/app.js': { file: WEB_DIR + 'app.js', type: 'text/javascript; charset=utf-8' },
  '/app.css': { file: WEB_DIR + 'app.css', type: 'text/css; charset=utf-8' },
  '/windows-data.js': { file: WEB_DIR + 'windows-data.js', type: 'text/javascript; charset=utf-8' },
  // The window renderer the server's own tests draw with, shared as it is (a module the panel imports).
  '/gump-render.js': {
    file: fileURLToPath(import.meta.resolve('@uojs/protocol/gump-render')),
    type: 'text/javascript; charset=utf-8',
  },
};

/** The address of one of the panel's pages: words and numbers between slashes, nothing else. */
const PAGE_ADDRESS = /^(?:\/[A-Za-z0-9_~%-]+)+\/?$/;

const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'Content-Security-Policy':
    "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
};

interface Session {
  account: string;
  address: string;
  /** When it signed in: it lasts a week from then at most. */
  signedIn: number;
  /** When it ends unless used before then. */
  expires: number;
  /** Until when the password given again lately holds: an action that asks for it does not, till then. */
  confirmedUntil?: number;
  /** Wrong passwords given again in this session: a handful ends it. */
  wrongConfirmations?: number;
}

/** What a panel is in front of: a shard, or the login service and its shards. */
export interface PanelSide {
  log: Logger;
  /** The accounts staff sign in with. */
  accounts: AccountStore;
  /** Its admins (and on a shard, its game masters), and the making of the first admin. */
  roles: StaffRoles;
  /** Whether the accounts are shared by several shards: said on the first admin's page. */
  sharesAccounts: boolean;
  /** Whose panel it is: a shard's, or the login service's for every shard. */
  kind: 'shard' | 'service';
  /** A host runs it for a customer, who is given the first admin's code by the host and reads no log of the server's. */
  hosted?: boolean;
  /** Whether an account may use the panel: staff here (on the service, its admin, or staff on a shard). */
  mayUse(account: string): boolean;
  /** Runs a request past sign-in. `req` is there for what the side reads of it, such as the shard chosen. */
  run(request: PanelRequest, req: IncomingMessage): Promise<PanelAnswer>;
  /** The proxies trusted to say whose a request is (the web proxy setting), read at each request. */
  webProxies?(): readonly string[];
}

/** The key a session is kept under: a hash of its token, so the file of sessions gives no way in. */
export const sessionKeyOf = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

/** When a session signed in at `signedIn` ends if it is used `now`. */
const endOf = (signedIn: number, now: number): number =>
  Math.min(now + SESSION_IDLE_HOURS * 3_600_000, signedIn + SESSION_MOST_DAYS * 86_400_000);

/**
 * The panel's sessions and its count of wrong sign-ins. Where a login service
 * restarts in its own process (login/main.ts), it hands them to the new panel:
 * staff stay signed in, and a restart does not wipe the count. Given a file,
 * the sessions are kept there too (a hash of each token, never the token), so
 * a restart of the process does not sign staff out either.
 */
export class PanelMemory {
  /** Sessions by the hash of their token. */
  readonly sessions = new Map<string, Session>();
  readonly loginAttempts = new Map<string, { count: number; resetAt: number }>();
  private readonly file: string | undefined;
  private saving: NodeJS.Timeout | undefined;

  constructor(file?: string) {
    this.file = file;
    if (!file) return;
    let kept: unknown;
    try {
      kept = JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      // No file yet, or one that cannot be read: no sessions kept, staff sign in again.
      return;
    }
    const list = (kept as { sessions?: unknown } | null)?.sessions;
    const now = Date.now();
    for (const entry of Array.isArray(list) ? (list as unknown[]) : []) {
      const { key, account, address, signedIn, expires } = (entry ?? {}) as Record<string, unknown>;
      if (
        typeof key === 'string' &&
        /^[0-9a-f]{64}$/.test(key) &&
        typeof account === 'string' &&
        typeof address === 'string' &&
        typeof signedIn === 'number' &&
        typeof expires === 'number' &&
        expires > now
      )
        this.sessions.set(key, {
          account,
          address,
          signedIn,
          expires: Math.min(expires, endOf(signedIn, now)),
        });
    }
  }

  /** Something about the sessions changed: written to the file shortly, once for a burst of changes. */
  changed(): void {
    if (!this.file || this.saving) return;
    this.saving = setTimeout(() => this.save(), 1_000);
    this.saving.unref();
  }

  /** Writes the sessions to the file now (when the panel stops, so nothing waiting is lost). */
  save(): void {
    if (this.saving) clearTimeout(this.saving);
    this.saving = undefined;
    if (!this.file) return;
    const now = Date.now();
    const sessions = [...this.sessions]
      .filter(([, session]) => session.expires > now)
      .map(([key, { account, address, signedIn, expires }]) => ({
        key,
        account,
        address,
        signedIn,
        expires,
      }));
    try {
      mkdirSync(dirname(this.file), { recursive: true });
      const temporary = `${this.file}.tmp`;
      writeFileSync(temporary, JSON.stringify({ sessions }), { mode: 0o600 });
      renameSync(temporary, this.file);
    } catch {
      // Not written (a full disk, a folder taken away): the sessions hold in memory till the next change.
    }
  }
}

export class AdminServer {
  private readonly server: Server;
  private readonly sessions: Map<string, Session>;
  private readonly memory: PanelMemory;
  private readonly loginAttempts: Map<string, { count: number; resetAt: number }>;
  private readonly side: PanelSide;
  private readonly audit: AuditLog;
  private readonly secureCookies: boolean;
  port = 0;

  constructor(side: PanelSide, audit: AuditLog, secureCookies = false, memory = new PanelMemory()) {
    this.memory = memory;
    this.sessions = memory.sessions;
    this.loginAttempts = memory.loginAttempts;
    this.secureCookies = secureCookies;
    this.side = side;
    this.audit = audit;
    this.server = createServer((req, res) => {
      this.handle(req, res).catch((error: unknown) => {
        const status = error instanceof HttpError ? error.status : 500;
        if (status === 500)
          side.log.error(
            `admin panel: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`,
          );
        this.json(res, status, {
          error: error instanceof HttpError ? error.message : 'Something went wrong on the server.',
        });
      });
    });
  }

  /** Ends every panel session of an account, as after its password or role changes; but for one (`except`), where the one asking keeps theirs. */
  endSessionsOf(account: string, except?: string): void {
    for (const [key, session] of this.sessions) {
      if (key !== except && session.account.toLowerCase() === account.toLowerCase())
        this.sessions.delete(key);
    }
    this.memory.changed();
  }

  listen(host: string, port: number): Promise<number> {
    return new Promise((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(port, host, () => {
        this.server.off('error', reject);
        // From now on an error (out of file handles, say, as a connection is taken) is said and lived with:
        // with nothing listening for it, it would end the whole process, and every player with it.
        this.server.on('error', (error) => this.side.log.warn(`admin panel: ${error.message}`));
        this.port = (this.server.address() as AddressInfo).port;
        this.side.log.info(`admin panel on http://${host}:${this.port}`);
        if (host !== '127.0.0.1' && host !== 'localhost' && host !== '::1') {
          this.side.log.warn(
            'the admin panel is reachable from other machines over plain HTTP; put it behind TLS',
          );
        }
        resolve(this.port);
      });
    });
  }

  stop(): Promise<void> {
    this.memory.save();
    return new Promise((resolve) => {
      this.server.close(() => resolve());
      this.server.closeAllConnections();
    });
  }

  private json(res: ServerResponse, status: number, body: unknown): void {
    if (res.headersSent) return;
    res.writeHead(status, {
      ...SECURITY_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
    });
    res.end(JSON.stringify(body));
  }

  /** The session a request carries, extended by its use; `token` is the key it is kept under (a hash of the cookie's). */
  private sessionOf(req: IncomingMessage): { token: string; session: Session } | undefined {
    const cookie = (req.headers.cookie ?? '').split(';').map((part) => part.trim().split('='));
    const raw = cookie.find(([name]) => name === SESSION_COOKIE)?.[1];
    const token = raw ? sessionKeyOf(raw) : undefined;
    const session = token ? this.sessions.get(token) : undefined;
    if (!token || !session) return undefined;
    const now = Date.now();
    if (session.expires < now) {
      this.sessions.delete(token);
      this.memory.changed();
      return undefined;
    }
    // Staff rights are read each time, so taking someone's role away locks them out at once.
    if (
      !this.allowedAddress(session.account, this.addressOf(req)) ||
      !this.side.mayUse(session.account)
    ) {
      this.sessions.delete(token);
      this.memory.changed();
      return undefined;
    }
    // In use: it lasts another eight hours from now (up to its week), noted once a minute at most.
    const extended = endOf(session.signedIn, now);
    if (extended - session.expires >= EXTEND_EVERY_MS) {
      session.expires = extended;
      this.memory.changed();
    }
    return { token, session };
  }

  /** A request that changes something must come from the panel itself: same origin, and JSON. */
  private async readBody(req: IncomingMessage, most = MAX_BODY_BYTES): Promise<Body> {
    const origin = req.headers.origin;
    // An origin that is no address at all ("null", from a sandboxed page or a file) is not the panel's either.
    const from = origin && URL.canParse(origin) ? new URL(origin) : undefined;
    const protocol = this.secureCookies ? 'https:' : 'http:';
    if (
      !from ||
      from.origin !== origin ||
      from.protocol !== protocol ||
      from.host !== req.headers.host
    )
      throw new HttpError(403, 'This request did not come from the admin panel.');
    if (!(req.headers['content-type'] ?? '').startsWith('application/json'))
      throw new HttpError(415, 'Send JSON.');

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
      throw new HttpError(400, 'That was not valid JSON.');
    }
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://admin');
    const path = url.pathname;

    if (!path.startsWith('/api/')) {
      // A page's own address (/world, /character/1234, /aos/world) is the panel, which shows that page.
      // Only words and numbers: anything with a dot in it is a file, and there are no others here.
      const entry = STATIC_FILES[path] ?? (PAGE_ADDRESS.test(path) ? STATIC_FILES['/'] : undefined);
      if (!entry || req.method !== 'GET') throw new HttpError(404, 'There is nothing here.');
      res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': entry.type });
      res.end(await readFile(entry.file));
      return;
    }

    if (path === '/api/login' && req.method === 'POST') return this.login(req, res);
    // Before anyone is signed in: whether there is an admin yet, and making the first.
    if (path === '/api/setup' && req.method === 'GET')
      return this.json(res, 200, {
        needed: this.side.roles.waitingForAdmin,
        sharesAccounts: this.side.sharesAccounts,
        kind: this.side.kind,
        ...(this.side.hosted ? { hosted: true } : {}),
      });
    if (path === '/api/setup' && req.method === 'POST') return this.setup(req, res);

    const current = this.sessionOf(req);
    if (!current) throw new HttpError(401, 'Sign in first.');

    if (path === '/api/logout' && req.method === 'POST') {
      await this.readBody(req);
      this.sessions.delete(current.token);
      this.memory.changed();
      this.setSessionCookie(res, '', 0);
      return this.json(res, 200, { ok: true });
    }

    const body = req.method === 'POST' ? await this.readBody(req, LARGER_BODIES[path]) : undefined;
    if (body && !(await this.noteConfirmation(current, body)))
      throw new HttpError(401, 'Too many wrong passwords: sign in again.');
    const answer = await this.side.run(
      {
        actor: current.session.account,
        address: current.session.address,
        session: current.token,
        ...((current.session.confirmedUntil ?? 0) > Date.now() ? { confirmed: true } : {}),
        method: req.method ?? 'GET',
        path,
        query: url.searchParams,
        ...(body ? { body } : {}),
      },
      req,
    );
    if ('binary' in answer) {
      res.writeHead(answer.status, { ...SECURITY_HEADERS, ...answer.headers });
      res.end(answer.binary);
      return;
    }
    this.json(res, answer.status, answer.json);
  }

  /**
   * A password given again with an action: the right one holds for the session
   * a while. A wrong one is left to the side the action is for, which says so
   * and counts it against the account; it is counted here too, against the
   * session, whatever the action, so the session is no way to try passwords
   * without end. False when that ends the session.
   */
  private async noteConfirmation(
    current: { token: string; session: Session },
    body: Body,
  ): Promise<boolean> {
    const { session } = current;
    const password = body['confirmPassword'];
    if (typeof password !== 'string' || password === '') return true;
    const check = await this.side.accounts.authenticate(session.account, password, false);
    if (check.ok) {
      session.confirmedUntil = Date.now() + CONFIRMED_MINUTES * 60_000;
      session.wrongConfirmations = 0;
      return true;
    }
    session.confirmedUntil = undefined;
    if ((session.wrongConfirmations = (session.wrongConfirmations ?? 0) + 1) < WRONG_CONFIRMATIONS)
      return true;
    this.sessions.delete(current.token);
    this.memory.changed();
    this.side.log.warn(`admin panel: ${session.account} signed out after too many wrong passwords`);
    return false;
  }

  /** Whose a request is: the connection's address, or behind a trusted proxy the one it names. */
  private addressOf(req: IncomingMessage): string {
    return clientAddress(req, this.side.webProxies?.() ?? []);
  }

  /** Counts a sign-in (or a first admin's) attempt from an address, refusing past the limit. */
  private attempt(address: string): void {
    const now = Date.now();
    // Kept from growing without bound by attempts from ever new addresses.
    if (this.loginAttempts.size > 10_000)
      for (const [from, kept] of this.loginAttempts)
        if (kept.resetAt < now) this.loginAttempts.delete(from);
    let attempts = this.loginAttempts.get(address);
    if (!attempts || attempts.resetAt < now)
      this.loginAttempts.set(address, (attempts = { count: 0, resetAt: now + 60_000 }));
    if (++attempts.count > LOGIN_ATTEMPTS_PER_MINUTE)
      throw new HttpError(429, 'Too many sign-in attempts. Wait a minute and try again.');
  }

  /** Signs an account in: a session, its cookie, and the record of it. */
  private signIn(res: ServerResponse, account: string, address: string): void {
    const token = randomBytes(32).toString('hex');
    const now = Date.now();
    // Sessions that ran out without being used again are forgotten here.
    for (const [old, session] of this.sessions)
      if (session.expires < now) this.sessions.delete(old);
    // Kept by a hash of the token: the token itself is only in the cookie.
    this.sessions.set(sessionKeyOf(token), {
      account,
      address,
      signedIn: now,
      expires: endOf(now, now),
      // The password was given just now: an action that asks for it again does not, for a while.
      confirmedUntil: Date.now() + CONFIRMED_MINUTES * 60_000,
    });
    this.loginAttempts.delete(address);
    this.side.log.info(`admin panel: ${account} signed in from ${address}`);
    this.audit.record({
      admin: account,
      address,
      action: 'sign-in',
      detail: {},
      outcome: 'signed in',
      ok: true,
    });
    this.memory.changed();
    // The cookie lasts the week at most; the server ends the session sooner when it is not used.
    this.setSessionCookie(res, token, SESSION_MOST_DAYS * 86_400);
    this.json(res, 200, { ok: true, account });
  }

  private setSessionCookie(res: ServerResponse, token: string, seconds: number): void {
    const secure = this.secureCookies ? '; Secure' : '';
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${seconds}${secure}`,
    );
  }

  /**
   * Makes the first admin when there is none, given the code the server wrote
   * in its log. An account that exists is made admin if its password is
   * given; a new one is made (on the login service, where accounts are
   * shared). Then it is signed in.
   */
  private async setup(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const address = this.addressOf(req);
    this.attempt(address);
    const body = await this.readBody(req);
    const { roles, accounts, log } = this.side;
    if (!roles.waitingForAdmin) throw new HttpError(409, 'There is an admin already: sign in.');
    const code = typeof body['code'] === 'string' ? body['code'] : '';
    const account = typeof body['account'] === 'string' ? body['account'].trim() : '';
    const password = typeof body['password'] === 'string' ? body['password'] : '';
    const checked = roles.checkCode(code);
    if (!checked.ok) {
      log.warn(`admin panel: a wrong code for the first admin from ${address}`);
      if (checked.exhausted)
        log.warn(
          `too many wrong codes for the first admin: the code is now ${roles.newCode() ?? ''}`,
        );
      throw new HttpError(
        403,
        checked.exhausted
          ? 'Too many wrong codes: the server has written a new one in its log.'
          : "That is not the code. It is in the server's log, from when it started.",
      );
    }
    let made = false;
    if (!accounts.get(account)) {
      let problem: string | undefined;
      try {
        problem = await accounts.createAccount(account, password);
      } catch (error) {
        if (error instanceof LoginServiceError) throw new HttpError(error.status, error.message);
        throw error;
      }
      if (problem) throw new HttpError(400, problem);
      made = true;
    } else {
      const result = await accounts.authenticate(account, password, false);
      if (!result.ok || !this.allowedAddress(account, address))
        throw new HttpError(
          401,
          'There is an account of that name: give its password, or choose another name.',
        );
    }
    const username = accounts.get(account)!.username;
    // The first admin is the shard's Owner, the level nobody can take from them.
    roles.set(username, 'owner');
    log.info(
      `admin panel: ${username} is the first admin, the Owner${made ? ', a new account' : ''}, made from ${address}`,
    );
    this.audit.record({
      admin: username,
      address,
      action: 'first-admin',
      detail: {},
      outcome: made ? 'made a new account the first admin' : 'made the first admin',
      ok: true,
    });
    this.signIn(res, username, address);
  }

  private allowedAddress(username: string, address: string): boolean {
    const account = this.side.accounts.get(username);
    if (!account || bannedNow(account)) return false;
    const restrictions = account.addressRestrictions ?? [];
    return (
      restrictions.length === 0 || restrictions.some((pattern) => addressMatches(pattern, address))
    );
  }

  private async login(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const address = this.addressOf(req);
    this.attempt(address);

    const body = await this.readBody(req);
    const account = typeof body['account'] === 'string' ? body['account'] : '';
    const password = typeof body['password'] === 'string' ? body['password'] : '';
    const result = await this.side.accounts.authenticate(account, password, false);
    // One message for every failure, so the panel cannot be used to find out which accounts exist or are staff.
    if (
      !result.ok ||
      !this.allowedAddress(account, address) ||
      !this.side.mayUse(result.account.username)
    ) {
      this.side.log.warn(
        `admin panel: refused sign-in as "${account.slice(0, 30)}" from ${address}`,
      );
      this.audit.record({
        admin: account.slice(0, 30),
        address,
        action: 'sign-in',
        detail: {},
        outcome: 'refused',
        ok: false,
      });
      throw new HttpError(401, 'That account and password do not give access to the admin panel.');
    }
    this.signIn(res, result.account.username, address);
  }
}
