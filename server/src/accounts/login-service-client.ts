import {
  AccountStore,
  bannedNow,
  sharedOf,
  type AccountChanges,
  type AccountUpstream,
  type SharedAccount,
} from './account-store.ts';
import type {
  AccountSecurity,
  FirewallEntry,
  FirewallUpstream,
  SlowedAddress,
} from './security.ts';
import type { Logger } from '../log.ts';
import type { Updates } from '../updates.ts';
import type { ClientVersion } from '@uojs/protocol';
import {
  LoginServiceError,
  KEEP_SERVICE,
  CHECK_PLAYER_ROLE,
  UNREACHABLE,
  type JoinResponse,
  type KeyResponse,
  type LoginResponse,
  type RedeemResponse,
  type ServiceEvent,
  type ShardAddress,
  type ShardCall,
  type ShardEvents,
  type ShardListing,
  type ShardRole,
  type Endpoints,
} from '../login/protocol.ts';
import type { PanelAnswer, PanelRequest } from '../admin/panel-requests.ts';
import type { EventBus } from '../events.ts';

/** How long a request to the service may take before it counts as not answered. */
const REQUEST_MS = 10_000;
/**
 * Failures that mean the request never reached the service: nothing was done there. Any other
 * (no answer in time, the connection lost after it was sent) leaves it unknown whether it was.
 */
const NOT_SENT = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ECONNABORTED',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_SOCKET_CLOSED_BEFORE_SEND',
]);

/**
 * A service that answers 404 to a request newer shards make runs older code than the shard: it
 * was started before that request was added. Said so, rather than as a missing page.
 */
export const OLDER_SERVICE =
  'The login service runs older code than this shard and cannot be asked this: restart it from the login panel.';

function olderService(error: unknown): never {
  if (error instanceof LoginServiceError && error.status === 404)
    throw new LoginServiceError(503, OLDER_SERVICE);
  throw error;
}

/** Whether a failed fetch can have reached the service. */
function maybeSent(error: unknown): boolean {
  const cause = (error as { cause?: { code?: unknown } } | undefined)?.cause;
  const code = typeof cause?.code === 'string' ? cause.code : undefined;
  return code === undefined || !NOT_SENT.has(code);
}

/**
 * What staff are told when a change was asked of the service and no answer came: it may have been
 * made. If it was, the service tells every shard, and this one's copy shows it in a few seconds.
 */
export function outcomeUnknown(what: string): string {
  return `The login service did not answer in time, so it is not known yet whether ${what}. It may have been done: if it was, every shard is told, and this shard's Accounts page shows it within a few seconds (so does the login service's own panel). Look there before asking again.`;
}
/** How long after losing the service a shard tries again. */
const RETRY_MS = 5000;
/** How often a shard tells the service how many players it has. */
const STATUS_MS = 10_000;
/** How often a shard passes on the events that have happened since it last did. */
const EVENTS_MS = 250;
/** Events kept for the service while it cannot be reached: past this, the oldest go. */
const EVENTS_KEPT = 1000;
/**
 * How long is waited before each further try at giving the service an answer it did not get. A
 * try that is not answered takes its own ten seconds, so the tries are also ended by the clock.
 */
const ANSWER_AGAIN_MS: readonly number[] = [0, 500, 2000, 5000];
/**
 * How long the service waits for an answer (login/directory.ts), counted here from when the work
 * was done: later than the service counts it, so a try may be made that it no longer waits for,
 * which does no harm; none is begun after this.
 */
const ANSWER_WANTED_MS = 30_000;

/** What the client needs of the shard it belongs to. */
export interface ShardSide {
  log: Logger;
  accounts: AccountStore;
  security: AccountSecurity;
  /** Where players reach the shard, and what it is called. */
  address(): ShardAddress;
  players(): number;
  /** The service this shard last joined, kept with its world. */
  serviceId(): string | null;
  setServiceId(id: string): void;
  /** An account deleted on the service: the shard deletes it here, with its characters. */
  deleted(username: string): void;
  banned?(username: string): void;
  /** The service connected, or lost. */
  connection(connected: boolean): void;
  /** The shard's staff roles, which the service's panel goes by. */
  roles(): ShardRole[];
  /** What the shard's panel and API can read and do. */
  endpoints(): Endpoints;
  /** Runs a panel or API request the service passed on, as the shard's own panel would. */
  call(request: PanelRequest): Promise<PanelAnswer>;
  /** The shard's events, which it passes to the service for its API and webhooks. */
  events: EventBus;
}

/** Local accounts whose identities the service could not reconcile automatically. */
export class AccountClashError extends Error {
  readonly clashes: string[];
  constructor(clashes: string[]) {
    super(
      `The login service could not verify the shared identity of these accounts: ${clashes.join(', ')}. ` +
        'Separately created accounts can have different stored credentials even with the same password. ' +
        'With the shard stopped, run "npm run accounts -- --config <shard-config> rename <old> <new>" or, after verifying ownership, "npm run accounts -- --config <shard-config> keep-service <name>", then restart the shard.',
    );
    this.clashes = clashes;
  }
}

/**
 * A shard's link to its login service. The shard keeps a copy of the
 * service's accounts and firewall, with its own characters, in its world: it
 * joins the service as it starts, keeps a stream of the service's changes
 * open while it runs (which is how the service lists it), and asks the
 * service whenever an account or the firewall is to change. When the service
 * cannot be reached, it tries again every few seconds.
 */
export class LoginServiceClient implements AccountUpstream, FirewallUpstream {
  /** Whether the stream of changes is open: the shard is in the service's list. */
  connected = false;
  /** The shards on the service, as it last said. */
  shards: ShardListing[] = [];
  /** Why the service was last not reached, if it was not. */
  problem: string | undefined;

  readonly url: string;
  private readonly secret: string;
  private readonly side: ShardSide;
  private stopped = false;
  private stream: AbortController | undefined;
  private status: NodeJS.Timeout | undefined;
  private eventTimer: NodeJS.Timeout | undefined;
  private unsubscribe: (() => void) | undefined;
  /** Events not yet passed to the service. */
  private outbox: ShardEvents['events'] = [];
  /**
   * The latest account revision the service has told this shard of, deletions too, while it runs:
   * sent as it joins again, so a service whose database went back knows what it lost.
   */
  private seen = 0;
  private running: Promise<void> | undefined;
  private wake: (() => void) | undefined;

  /** How long a request may take before it counts as not answered. */
  private readonly requestMs: number;

  constructor(url: string, secret: string, side: ShardSide, options: { requestMs?: number } = {}) {
    this.url = url.replace(/\/+$/, '');
    this.secret = secret;
    this.side = side;
    this.requestMs = options.requestMs ?? REQUEST_MS;
  }

  // ---- asking the service ---------------------------------------------------------

  /**
   * Asks the service. `change` says, for a change to an account, what was asked ("the account bob
   * was deleted"): where no answer comes once it may have reached the service, staff are told it
   * is not known yet whether it was done, rather than that it was not (a 504).
   */
  private async request<T>(path: string, body: unknown, change?: string): Promise<T> {
    let response: Response;
    let read: unknown;
    try {
      response = await fetch(`${this.url}${path}`, {
        method: 'POST',
        headers: { authorization: `Bearer ${this.secret}`, 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.requestMs),
      });
      // What is not JSON is no answer: a refusal still says its status, but a "yes" that cannot be read is the service (or what stands before it) at fault.
      read = (await response.json().catch((error: unknown) => {
        // The answer was on its way: the service had its say, and the time ran out in it.
        if (change && (error as Error | undefined)?.name === 'TimeoutError') throw error;
        return undefined;
      })) as unknown;
    } catch (error) {
      this.problem =
        error instanceof Error
          ? ((error.cause as Error | undefined)?.message ?? error.message)
          : String(error);
      if (change && maybeSent(error)) throw new LoginServiceError(504, outcomeUnknown(change));
      throw new LoginServiceError(503, UNREACHABLE);
    }
    const answer = (read !== null && typeof read === 'object' ? read : {}) as T & {
      error?: string;
    };
    if (response.ok && (read === null || typeof read !== 'object')) {
      this.problem = 'the login service gave an answer that could not be read';
      throw new LoginServiceError(503, UNREACHABLE);
    }
    if (!response.ok)
      throw new LoginServiceError(
        response.status === 401 ? 503 : response.status,
        response.status === 401
          ? "The login service does not take this shard's secret (loginServiceSecret)."
          : (answer.error ?? 'The login service refused.'),
      );
    return answer;
  }

  async create(username: string, password: string): Promise<{ problem: string } | SharedAccount> {
    try {
      return await this.request(
        '/accounts/create',
        { username, password },
        `the account ${username} was made`,
      );
    } catch (error) {
      // Said as the problem, so the panel shows it in the service's words.
      if (error instanceof LoginServiceError) return { problem: error.message };
      throw error;
    }
  }

  async setPassword(
    username: string,
    password: string,
    accountId?: string,
  ): Promise<{ problem: string } | SharedAccount> {
    try {
      return await this.request(
        '/accounts/password',
        { username, password, accountId },
        `the password of ${username} was changed`,
      );
    } catch (error) {
      // Said as the problem, so the panel shows it in the service's words (unreachable, not saved, not known yet).
      if (error instanceof LoginServiceError) return { problem: error.message };
      throw error;
    }
  }

  update(username: string, changes: AccountChanges, accountId?: string): Promise<SharedAccount> {
    return this.request(
      '/accounts/update',
      { username, changes, accountId },
      `the change to ${username} was made`,
    );
  }

  async remove(username: string, accountId?: string): Promise<void> {
    await this.request(
      '/accounts/delete',
      { username, accountId },
      `the account ${username} was deleted`,
    );
  }

  async block(line: FirewallEntry): Promise<string | undefined> {
    const answer = await this.request<{ problem?: string }>('/firewall/add', { line });
    return answer.problem;
  }

  async unblock(entry: string, by: string): Promise<boolean> {
    const answer = await this.request<{ removed: boolean }>('/firewall/remove', { entry, by });
    return answer.removed;
  }

  /** The addresses the service is slowing down for failed logins. */
  throttled(): Promise<SlowedAddress[]> {
    return this.request<SlowedAddress[]>('/security/throttled', {}).catch(olderService);
  }

  async forgive(address: string): Promise<boolean> {
    const answer = await this.request<{ forgiven: boolean }>('/security/forgive', {
      address,
    }).catch(olderService);
    return answer.forgiven;
  }

  /** How this shard's version stands among the newest, which the service looks up for every shard. */
  updates(commit: string | null, check: boolean): Promise<Updates> {
    return this.request<Updates>('/updates', { commit, check });
  }

  /** A player's account login, at this shard's port: checked by the service, which says which shards there are. */
  login(username: string, password: string, address: string): Promise<LoginResponse> {
    return this.request('/login', { username, password, address });
  }

  /** The key for the shard a player picked, carrying the client's version to it. */
  key(username: string, shard: string, version: ClientVersion | undefined): Promise<KeyResponse> {
    return this.request('/key', { username, shard, version: version ?? null });
  }

  /** A player come to this shard with a key from the service. */
  redeem(
    key: number,
    username: string,
    password: string,
    address: string,
  ): Promise<RedeemResponse> {
    return this.request('/redeem', {
      key,
      username,
      password,
      address,
      shard: this.side.address().name,
    });
  }

  // ---- keeping the copy -----------------------------------------------------------

  /** Joins: sends this shard's accounts and firewall, and takes the service's. Throws an AccountClashError if names clash. */
  async join(): Promise<number> {
    const { accounts, security } = this.side;
    const answer = await this.request<JoinResponse>('/join', {
      shard: this.side.address().name,
      serviceId: this.side.serviceId(),
      accountIdentities: true,
      ...(this.seen > 0 ? { seen: this.seen } : {}),
      accounts: [...accounts.all()].map(sharedOf),
      firewall: [...security.firewall],
      roles: this.roles(),
      endpoints: this.side.endpoints(),
    });
    if (!answer.ok) throw new AccountClashError(answer.clashes);
    // Another service's revisions say nothing of this one's.
    if (answer.serviceId !== this.side.serviceId()) this.seen = 0;
    for (const name of answer.deleted) this.side.deleted(name);
    const theirs = new Set(answer.accounts.map((account) => AccountStore.key(account.username)));
    for (const grant of this.side.roles())
      if (!accounts.get(grant.account)) this.side.deleted(grant.account);
    for (const account of answer.accounts) {
      this.saw(account.accountRevision);
      const existing = accounts.get(account.username);
      // A successful first join to a different service validated the local credential.
      if (
        existing &&
        (answer.serviceId !== this.side.serviceId() || existing.salt === KEEP_SERVICE)
      )
        delete existing.accountId;
      if (existing) delete existing.accountRevision;
      accounts.share(account);
      if (bannedNow(account)) this.side.banned?.(account.username);
    }
    const leftOut = [...accounts.all()].filter(
      (account) => !theirs.has(AccountStore.key(account.username)),
    );
    if (leftOut.length > 0)
      this.side.log.error(
        `${leftOut.length} accounts here are not on the login service, so cannot log in: ${leftOut.map((account) => account.username).join(', ')}`,
      );
    security.applyFirewall(answer.firewall);
    this.side.setServiceId(answer.serviceId);
    return answer.revision ?? -1;
  }

  /**
   * Joins as the shard starts. A shard that has joined before starts from its
   * own copy if the service is not up, and joins when it is; one joining for
   * the first time waits for it. Names that clash stop the shard starting.
   */
  async firstJoin(): Promise<void> {
    const { log } = this.side;
    const before = this.side.serviceId() !== null;
    for (let tries = 0; ; tries++) {
      try {
        await this.join();
        log.info(`joined the login service at ${this.url}`);
        return;
      } catch (error) {
        if (!(error instanceof LoginServiceError) || error.status !== 503) throw error;
        if (before) {
          log.warn(
            `the login service at ${this.url} cannot be reached (${this.problem ?? error.message}): starting from this shard's copy of the accounts, and joining when it is up`,
          );
          return;
        }
        if (tries % 12 === 0)
          log.warn(
            `waiting for the login service at ${this.url} (${this.problem ?? error.message}): a shard joining it for the first time starts once it has`,
          );
        await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
      }
    }
  }

  /** Keeps the stream of changes open while the shard runs, joining again each time it opens. */
  start(): void {
    this.stopped = false;
    this.running ??= this.run();
    this.status = setInterval(() => this.sendStatus(), STATUS_MS);
    this.status.unref();
    // What happens on the shard goes to the service too, for its API's stream and its webhooks.
    this.unsubscribe = this.side.events.subscribe((event) => {
      // A new era is in the service's list of shards at once, not when the shard next connects.
      if (event.type === 'era.changed') this.sendStatus();
      this.outbox.push({ type: event.type, time: event.time, data: event.data });
      if (this.outbox.length > EVENTS_KEPT) this.outbox.shift();
    });
    this.eventTimer = setInterval(() => this.passEvents(), EVENTS_MS);
    this.eventTimer.unref();
  }

  /** How many players the shard has, and its era, which staff may change while it runs. */
  private sendStatus(): void {
    if (!this.connected) return;
    const { name, era, eraName } = this.side.address();
    this.request('/status', { shard: name, players: this.side.players(), era, eraName }).catch(
      () => undefined,
    );
  }

  private passEvents(): void {
    if (!this.connected || this.outbox.length === 0) return;
    const events = this.outbox;
    this.outbox = [];
    this.request('/events', { shard: this.side.address().name, events }).catch(() => {
      // Kept for the next try, the newest last.
      this.outbox = [...events, ...this.outbox].slice(-EVENTS_KEPT);
    });
  }

  /** The shard's staff roles changed: the service's panel goes by them. */
  private roles(): ShardRole[] {
    return this.side.roles().flatMap((grant) => {
      const account = this.side.accounts.get(grant.account);
      return account ? [{ ...grant, accountId: account.accountId }] : [];
    });
  }

  rolesChanged(): void {
    if (!this.connected) return;
    this.request('/roles', { shard: this.side.address().name, roles: this.roles() }).catch(
      () => undefined,
    );
  }

  /** Runs a call the service passed on, and sends the answer back. */
  private runCall(call: ShardCall): Promise<PanelAnswer> {
    if (call.path === CHECK_PLAYER_ROLE) {
      const query = new URLSearchParams(call.query);
      const name = (query.get('name') ?? '').toLowerCase();
      const id = this.side.accounts.get(name)?.accountId;
      const player =
        !!id &&
        id === query.get('id') &&
        !this.side.roles().some((grant) => grant.account.toLowerCase() === name);
      return Promise.resolve({ status: 200, json: player });
    }
    if (call.targetAccountId) {
      const name = call.body?.['account'];
      if (
        typeof name !== 'string' ||
        this.side.accounts.get(name.trim())?.accountId !== call.targetAccountId
      )
        return Promise.resolve({ status: 409, json: { error: 'The shared account has changed.' } });
    }
    return this.side.call({
      actor: call.actor,
      ...(call.key ? { key: call.key } : {}),
      ...(call.sensitiveAccount ? { sensitiveAccount: true } : {}),
      ...(call.serviceAdmin ? { serviceAdmin: true } : {}),
      ...(call.byHost ? { byHost: true } : {}),
      ...(call.confirmed ? { confirmed: true } : {}),
      address: call.address,
      method: call.method,
      path: call.path,
      query: new URLSearchParams(call.query),
      ...(call.body ? { body: call.body } : {}),
    });
  }

  private async answerCall(call: ShardCall): Promise<void> {
    const answer = await this.runCall(call);
    const body = {
      shard: this.side.address().name,
      id: call.id,
      status: answer.status,
      ...('binary' in answer
        ? { binary: answer.binary.toString('base64'), headers: answer.headers }
        : { json: answer.json }),
    };
    // The thing was done, so the answer must get there, or whoever asked is told the shard never
    // answered. It is most likely to miss just when it matters: after a long piece of work (raising
    // a world's spawns) the shard has been silent for seconds, the connection it had to the service
    // may be gone, and more work waiting its turn can use up a try's time before it is read. An
    // answer is known by its call's number, so giving it twice does no harm.
    const until = Date.now() + ANSWER_WANTED_MS;
    for (let tried = 0; ; tried++) {
      try {
        await this.request('/answer', body);
        return;
      } catch (error) {
        const wait = ANSWER_AGAIN_MS[tried];
        // Refused is refused; unreachable is tried again, while the service still waits for it.
        const lost = !(error instanceof LoginServiceError) || error.status !== 503;
        if (lost || wait === undefined || this.stopped || Date.now() + wait >= until) {
          this.side.log.warn(
            `the answer to ${call.method} ${call.path} did not reach the login service: ${error instanceof Error ? error.message : String(error)}`,
          );
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
    }
  }

  async stop(): Promise<void> {
    this.stopped = true;
    clearInterval(this.status);
    clearInterval(this.eventTimer);
    this.unsubscribe?.();
    this.passEvents();
    this.stream?.abort();
    this.wake?.();
    await this.running;
    this.running = undefined;
  }

  private async run(): Promise<void> {
    const { log } = this.side;
    let told = false;
    while (!this.stopped) {
      try {
        await this.listen();
        if (!this.stopped) log.warn(`the login service at ${this.url} closed the connection`);
        told = false;
      } catch (error) {
        if (this.stopped) break;
        const why =
          error instanceof AccountClashError
            ? error.message
            : error instanceof LoginServiceError
              ? error.status === 503
                ? `${error.message} (${this.problem ?? 'no answer'})`
                : error.message
              : error instanceof Error
                ? error.message
                : String(error);
        if (!told) log.warn(`the login service at ${this.url}: ${why}; trying again`);
        told = true;
        this.problem = why;
      }
      if (this.connected) {
        this.connected = false;
        this.shards = [];
        this.side.connection(false);
      }
      if (this.stopped) break;
      await new Promise<void>((resolve) => {
        this.wake = resolve;
        setTimeout(resolve, RETRY_MS).unref();
      });
    }
  }

  /** Opens the stream, joins, and takes what the service says until the stream ends. */
  private async listen(): Promise<void> {
    const where = this.side.address();
    const query = new URLSearchParams({
      name: where.name,
      address: where.address,
      port: String(where.port),
      era: where.era,
      eraName: where.eraName,
    });
    this.stream = new AbortController();
    let response: Response;
    try {
      response = await fetch(`${this.url}/events?${query.toString()}`, {
        headers: { authorization: `Bearer ${this.secret}` },
        signal: this.stream.signal,
      });
    } catch (error) {
      this.problem =
        error instanceof Error
          ? ((error.cause as Error | undefined)?.message ?? error.message)
          : String(error);
      throw new LoginServiceError(503, UNREACHABLE);
    }
    if (!response.ok || !response.body) {
      const answer = (await response.json().catch(() => ({}))) as { error?: string };
      throw new LoginServiceError(response.status, answer.error ?? 'The login service refused.');
    }
    // What comes while joining waits: taken after what the join brought, it is the newer.
    const waiting: ServiceEvent[] = [];
    let joined = false;
    let snapshotRevision = -1;
    const take = (event: ServiceEvent): void => {
      // A call is answered at once: it is not a change to wait behind the join.
      if (
        (event.type === 'account' || event.type === 'account-deleted') &&
        event.revision !== undefined &&
        event.revision <= snapshotRevision
      )
        return;
      if (joined || event.type === 'call') this.apply(event);
      else waiting.push(event);
    };
    const reading = this.read(response.body, take);
    // The stream may end while the join is still being answered (the shard stopping): that is looked at
    // below, but is handled from now, so it is never an error nobody was listening for.
    reading.catch(() => undefined);
    try {
      snapshotRevision = await this.join();
    } catch (error) {
      this.stream.abort();
      await reading.catch(() => undefined);
      throw error;
    }
    joined = true;
    for (const event of waiting) take(event);
    this.problem = undefined;
    this.connected = true;
    this.side.log.info(`connected to the login service at ${this.url}`);
    this.side.connection(true);
    await reading.catch((error: unknown) => {
      if (!this.stopped) throw error;
    });
  }

  private async read(
    body: ReadableStream<Uint8Array>,
    take: (event: ServiceEvent) => void,
  ): Promise<void> {
    const decoder = new TextDecoder();
    let buffered = '';
    for await (const chunk of body) {
      buffered += decoder.decode(chunk, { stream: true });
      let end: number;
      while ((end = buffered.indexOf('\n\n')) >= 0) {
        const message = buffered.slice(0, end);
        buffered = buffered.slice(end + 2);
        for (const line of message.split('\n'))
          if (line.startsWith('data: ')) take(JSON.parse(line.slice(6)) as ServiceEvent);
      }
    }
  }

  private saw(revision: number | undefined): void {
    if (typeof revision === 'number' && Number.isSafeInteger(revision))
      this.seen = Math.max(this.seen, revision);
  }

  private apply(event: ServiceEvent): void {
    const { accounts, security } = this.side;
    switch (event.type) {
      case 'account':
        accounts.share(event.account);
        this.saw(event.account.accountRevision);
        if (bannedNow(event.account)) this.side.banned?.(event.account.username);
        break;
      case 'account-deleted':
        if (
          !event.accountId ||
          !accounts.get(event.username)?.accountId ||
          accounts.get(event.username)?.accountId === event.accountId
        )
          this.side.deleted(event.username);
        this.saw(event.accountRevision);
        break;
      case 'firewall':
        security.applyFirewall(event.entries, event.change);
        break;
      case 'shards':
        this.shards = event.shards;
        break;
      case 'call':
        void this.answerCall(event.call);
        break;
    }
  }
}
