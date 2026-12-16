import { randomBytes, randomUUID } from 'node:crypto';
import {
  AccountStore,
  LoginRejectReason,
  bannedNow,
  sharedOf,
  type AccountChanges,
  type AccountComment,
  type AccountRecord,
  type AuthResult,
  type SharedAccount,
} from '../accounts/account-store.ts';
import { AccountSecurity, type FirewallEntry } from '../accounts/security.ts';
import { StaffRoles } from '../accounts/staff-roles.ts';
import type { PanelAnswer, PanelRequest } from '../admin/panel-requests.ts';
import { EventBus } from '../events.ts';
import type { Logger } from '../log.ts';
import type { ClientVersion } from '@uojs/protocol';
import type { LoginConfig } from './config.ts';
import { REVISIONS_BEGIN, type LoginDatabase } from './login-db.ts';
import {
  KEEP_SERVICE,
  CHECK_PLAYER_ROLE,
  LoginServiceError,
  type JoinRequest,
  type JoinResponse,
  type KeyResponse,
  type RedeemResponse,
  type ServiceEvent,
  type ShardAddress,
  type ShardListing,
  type CallAnswer,
  type Endpoints,
  type ShardEvents,
  type ShardRole,
} from './protocol.ts';

/** How long a key for a shard is good for: the client goes to the shard straight after it is given. */
const KEY_LIFETIME_MS = 30_000;
const MAX_PENDING_KEYS = 10_000;
const KEY_CLEANUP_LIMIT = 64;
/** How long a shard has to answer a panel or API request passed to it. */
const CALL_MS = 30_000;
/** Reloading all of a shard's scripts can outlast the normal request deadline. */
const SCRIPT_RELOAD_MS = 5 * 60_000;
/** What reads the scripts again, or fetches from uojs.dev first and then may: given as long as a reload. */
const LONG_ACTIONS = new Set([
  '/api/scripts/reload',
  '/api/scripts/packages/connect',
  '/api/scripts/packages/disconnect',
  '/api/scripts/packages/add',
  '/api/scripts/packages/remove',
  '/api/scripts/packages/sync',
  '/api/scripts/packages/update',
  '/api/scripts/packages/adopt',
  // Another shard's settings, which may switch scripts and so read them all again.
  '/api/settings/import',
]);

/** Reads that ask uojs.dev, which may be slow to answer. */
const SITE_READS = new Set([
  '/api/scripts/packages/resource',
  '/api/scripts/packages/browse',
  '/api/scripts/packages/updates',
]);

/** What staff are told when the service could not write a change: it was not made. */
export const NOT_SAVED =
  'The login service could not save the change, so nothing was changed. Try again; if it keeps failing, look at the service log (is its disk full?).';

/** A shard connected to the service: listed while it is, and told of every change. */
interface ConnectedShard {
  listing: ShardListing;
  send(event: ServiceEvent): void;
}

/**
 * What the login service knows and does, whoever asks: players' clients
 * logging in to it, and the shards. It keeps the accounts every shard shares
 * and the firewall, tells every connected shard of each change to them as it
 * is made, and knows which shards are running.
 */
export class LoginDirectory {
  readonly accounts: AccountStore;
  revokeSessions: (username: string) => void = () => undefined;
  readonly security: AccountSecurity;
  private readonly db: LoginDatabase;
  private readonly config: LoginConfig;
  private readonly log: Logger;
  private readonly shards = new Map<string, ConnectedShard>();
  private readonly pending = new Map<
    number,
    {
      username: string;
      shard: string;
      expires: number;
      version: ClientVersion | null;
      /** Whether a game login with it has been passed on to its shard already: once only. */
      forwarded?: boolean;
    }
  >();
  private firewallKept: readonly FirewallEntry[];
  /** The service's own admins: they manage what every shard shares, and are admins on every shard. */
  readonly admins: StaffRoles;
  /** What happens on every shard, each event with the shard it happened on: for the service's API and webhooks. */
  readonly events = new EventBus();
  /** Each shard's staff roles and what its panel can do, as it last said. */
  private readonly shardRoles = new Map<string, ShardRole[]>();
  private readonly shardEndpoints = new Map<string, Endpoints>();
  /** Panel and API requests passed to shards, waiting for their answers. */
  private readonly calls = new Map<
    number,
    { shard: string; resolve: (answer: PanelAnswer) => void; timer: NodeJS.Timeout }
  >();
  private nextCall = 1;
  private revision = 0;
  // Legacy databases have no complete list of previously participating shards.
  private readonly knownShards: Set<string> | undefined;

  constructor(db: LoginDatabase, config: LoginConfig, log: Logger) {
    this.db = db;
    this.config = config;
    this.log = log;
    const roster = db.kept<string[]>('knownShards');
    this.knownShards = roster && new Set(roster);
    const records = db.accounts();
    for (const account of records) {
      if (account.accountId) continue;
      account.accountId = randomUUID();
      db.saveAccount(sharedOf(account));
    }
    // Each change is written before it is told to anyone: one that cannot be written throws, and
    // the store puts the account back as it was (accounts/account-store.ts). The shards hear only
    // of what was written.
    this.accounts = new AccountStore(
      records,
      (account) => {
        account.accountId ??= randomUUID();
        account.accountRevision = db.nextRevision();
        db.saveAccount(sharedOf(account));
        this.afterWrite(() => {
          if (bannedNow(account)) this.revokeSessions(account.username);
          this.broadcast({ type: 'account', account: sharedOf(account) });
        });
      },
      (account) => {
        const revision = db.nextRevision();
        db.deleteAccount(account.username, account.accountId, revision);
        this.afterWrite(() => {
          this.revokeSessions(account.username);
          this.broadcast({
            type: 'account-deleted',
            username: account.username,
            accountId: account.accountId,
            accountRevision: revision,
          });
        });
      },
    );
    this.accounts.announce = (type, account) =>
      log.info(`account ${account.username} ${type === 'account.created' ? 'created' : 'deleted'}`);
    this.firewallKept = db.firewall();
    this.security = new AccountSecurity(
      {
        entries: () => this.firewallKept,
        set: (entries) => {
          this.firewallKept = [...entries];
          db.saveFirewall(entries);
        },
      },
      () => ({
        accountsPerAddress: config.accountsPerAddress,
        connectionsPerAddress: config.connectionsPerAddress,
        throttleFailedLogins: config.throttleFailedLogins,
        addressLimitExempt: config.addressLimitExempt
          .split(',')
          .map((one) => one.trim())
          .filter((one) => one !== ''),
      }),
    );
    this.admins = new StaffRoles({
      load: () =>
        db
          .admins()
          ?.filter(
            (grant) =>
              !!grant.accountId && this.accounts.get(grant.account)?.accountId === grant.accountId,
          ),
      save: (roles) =>
        db.saveAdmins(
          roles.map((grant) => ({
            ...grant,
            accountId: this.named(grant.account).accountId,
          })),
        ),
    });
    this.security.changed = (change) => {
      log.info(
        'added' in change
          ? `firewall: ${change.added.by} added ${change.added.entry}`
          : `firewall: ${change.by} removed ${change.removed}`,
      );
      this.broadcast({ type: 'firewall', entries: [...this.security.firewall], change });
    };
  }

  get id(): string {
    return this.db.id;
  }

  /** What follows a change once it is written: a fault in it is logged, and does not undo the change. */
  private afterWrite(then: () => void): void {
    try {
      then();
    } catch (error) {
      this.log.error(
        `an account change was saved, but telling of it failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`,
      );
    }
  }

  /** Staff's change, which says plainly that nothing changed when it could not be written. */
  private async saving<T>(change: () => Promise<T>): Promise<T> {
    try {
      return await change();
    } catch (error) {
      if (error instanceof LoginServiceError) throw error;
      this.log.error(
        `an account change could not be saved, and was not made: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new LoginServiceError(503, NOT_SAVED);
    }
  }

  private broadcast(event: ServiceEvent): void {
    if (event.type === 'account' || event.type === 'account-deleted')
      event.revision = ++this.revision;
    for (const shard of this.shards.values()) shard.send(event);
  }

  // ---- shards ---------------------------------------------------------------------

  /** The shards running, by name. */
  shardList(): ShardListing[] {
    return [...this.shards.values()]
      .map((shard) => ({ ...shard.listing }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Whether clients without encryption are turned away at the login. */
  requiresEncryption(): boolean {
    return this.config.requireClientEncryption;
  }

  /** Whether a shard of this name is connected. */
  isConnected(name: string): boolean {
    return this.shards.has(name.toLowerCase());
  }

  /**
   * The connection a shard of this name has now, or undefined: another each time it connects, so
   * what was learnt over one can be told from what is to be asked again.
   */
  connectionOf(name: string): object | undefined {
    return this.shards.get(name.toLowerCase());
  }

  /**
   * A shard's stream of events opened: it is listed until `leave` is called.
   * Refused while another of the same name is connected.
   */
  arrive(address: ShardAddress, send: (event: ServiceEvent) => void): () => void {
    const key = address.name.toLowerCase();
    if (this.shards.has(key))
      throw new LoginServiceError(409, `A shard named ${address.name} is connected already.`);
    const shard: ConnectedShard = { listing: { ...address, players: 0 }, send };
    this.shardRoles.delete(key);
    this.shards.set(key, shard);
    this.log.info(`shard ${address.name} connected, at ${address.address}:${address.port}`);
    this.broadcast({ type: 'shards', shards: this.shardList() });
    return () => {
      if (this.shards.get(key) !== shard) return;
      this.shards.delete(key);
      this.log.info(`shard ${address.name} disconnected`);
      // What was asked of it will not be answered.
      for (const [id, call] of this.calls)
        if (call.shard === key) {
          clearTimeout(call.timer);
          this.calls.delete(id);
          call.resolve({
            status: 503,
            json: { error: `${address.name} stopped before it answered.` },
          });
        }
      this.broadcast({ type: 'shards', shards: this.shardList() });
    };
  }

  /** How many players a shard has now, and its era, which its staff may have changed. */
  status(name: string, players: number, era?: { era: string; eraName: string }): void {
    const shard = this.shards.get(name.toLowerCase());
    if (!shard) return;
    shard.listing.players = players;
    if (!era || (shard.listing.era === era.era && shard.listing.eraName === era.eraName)) return;
    shard.listing.era = era.era;
    shard.listing.eraName = era.eraName;
    this.log.info(`shard ${shard.listing.name} is now in ${era.eraName}`);
    this.broadcast({ type: 'shards', shards: this.shardList() });
  }

  /**
   * A shard joining with its accounts and firewall. The first time it joins
   * this service, its accounts are brought in: a name the service has not got
   * is added, one with identical stored credentials is one account, its notes
   * and addresses put together; an unverified duplicate name clashes, and
   * the join is refused, naming them all. On joining again, what the service
   * has is the account, and an account the shard has that was deleted while it
   * was away is for it to delete.
   */
  join(request: JoinRequest): JoinResponse {
    const again = request.serviceId === this.db.id;
    if (request.endpoints) this.shardEndpoints.set(request.shard.toLowerCase(), request.endpoints);
    if (again && request.accountIdentities) this.catchUp(request);
    const deleted = this.db.deleted();
    const clashes = request.accounts
      .filter((theirs) => {
        const ours = this.accounts.get(theirs.username);
        const wasDeleted = deleted.has(theirs.username.toLowerCase());
        if (!ours) {
          // A new shard's local account is not proven to be the one named by a tombstone.
          if (wasDeleted) return !again;
          return theirs.salt === KEEP_SERVICE || (again && !!theirs.accountId);
        }
        if (theirs.salt === KEEP_SERVICE) return false; // Explicit operator reconciliation.
        if (again && theirs.accountId) return false;
        if (again && wasDeleted && !request.accountIdentities) return true;
        return (
          ours.hash !== theirs.hash ||
          ours.salt !== theirs.salt ||
          (again && ours.created !== theirs.created)
        );
      })
      .map((account) => account.username);
    if (clashes.length) {
      this.log.warn(
        `shard ${request.shard} was refused: account names clash (${clashes.join(', ')})`,
      );
      return { ok: false, clashes };
    }
    const gone: string[] = [];
    let brought = 0;
    for (const theirs of request.accounts) {
      const ours = this.accounts.get(theirs.username);
      const reused = deleted.has(theirs.username.toLowerCase());
      if (
        (!ours && reused) ||
        (theirs.salt !== KEEP_SERVICE &&
          ours &&
          theirs.accountId &&
          again &&
          ours.accountId !== theirs.accountId)
      ) {
        gone.push(theirs.username);
        continue;
      }
      if (ours) {
        if (!again && theirs.salt !== KEEP_SERVICE) this.merge(ours, theirs);
        continue;
      }
      // One kept to the service's password that the service has not got: it is left out, and the shard says so.
      if (theirs.salt === KEEP_SERVICE) continue;
      this.accounts.share({ ...theirs, accountId: randomUUID(), accountRevision: 0 });
      brought++;
    }
    const removed = new Set(gone.map((name) => name.toLowerCase()));
    const shardKey = request.shard.toLowerCase();
    if (this.knownShards && !this.knownShards.has(shardKey)) {
      this.knownShards.add(shardKey);
      this.db.keep('knownShards', [...this.knownShards]);
    }
    const submitted = new Set(request.accounts.map((record) => record.username.toLowerCase()));
    this.setRoles(
      request.shard,
      (request.roles ?? []).flatMap((grant) => {
        const name = grant.account.toLowerCase();
        const source = submitted.has(name);
        const account = this.accounts.get(name);
        if (!source || !account || removed.has(name)) return [];
        return [{ ...grant, accountId: account.accountId }];
      }),
    );
    let entries = [...this.security.firewall];
    for (const line of request.firewall) {
      if (entries.some((one) => one.entry === line.entry)) continue;
      entries = [...entries, line];
      this.security.applyFirewall(entries, { added: line });
    }
    // A shard joins as it starts and again as it listens for changes: a join again that changed nothing is not news.
    this.log[again && brought === 0 && gone.length === 0 ? 'debug' : 'info'](
      `shard ${request.shard} joined${again ? ' again' : ' for the first time'}: ${brought} accounts brought in${gone.length > 0 ? `, ${gone.length} deleted while it was away` : ''}`,
    );
    return {
      ok: true,
      serviceId: this.db.id,
      revision: this.revision,
      accounts: [...this.accounts.all()].map(sharedOf),
      deleted: gone,
      firewall: [...this.security.firewall],
    };
  }

  /**
   * A shard that joined before, joining again with changes newer than the service has: the
   * service's database was put back from a backup (by hand, or restored), or lost what it wrote.
   * Every change has a revision later than all before it (login-db.ts), and a shard holds the
   * newest it was told, so the service takes what the shard has that is newer instead of telling
   * the shard to go back:
   *
   * - an account the shard has at a later revision (a ban, a password, a note made since) is taken;
   * - an account the shard has that the service has not, and has no later deletion of, was made
   *   since, and is taken;
   * - an account the service has, and the shard has not, though the shard has been told of a
   *   later change than the account's own, was deleted since, and is deleted again.
   *
   * The last is judged only from a copy the shard has kept as the service gave it: one with an
   * account renamed or kept to the service's password by the accounts tool is not a record of what
   * was deleted. Each is told to every shard as any change is.
   */
  private catchUp(request: JoinRequest): void {
    const stones = this.db.tombstones();
    const seenIds = new Set<string>();
    let seen = typeof request.seen === 'number' ? request.seen : 0;
    let pristine = true;
    const taken: string[] = [];
    for (const theirs of request.accounts) {
      if (!theirs.accountId || theirs.salt === KEEP_SERVICE) {
        pristine = false;
        continue;
      }
      seenIds.add(theirs.accountId);
      const revision = theirs.accountRevision;
      if (typeof revision !== 'number' || !Number.isSafeInteger(revision)) continue;
      seen = Math.max(seen, revision);
      // Counted one account at a time, before: not comparable, and the service's is kept.
      if (revision < REVISIONS_BEGIN) continue;
      const ours = this.accounts.get(theirs.username);
      if (ours) {
        if (revision <= (ours.accountRevision ?? 0)) continue;
        // The service's was deleted and the name made again, in what it lost.
        if (ours.accountId !== theirs.accountId) this.accounts.forget(ours.username);
      } else {
        const stone = stones.get(theirs.username.toLowerCase());
        if (stone && (stone.revision === undefined || stone.revision >= revision)) continue;
      }
      this.db.noteRevision(revision);
      this.accounts.share({ ...sharedOf(theirs as AccountRecord), accountRevision: revision });
      taken.push(theirs.username);
    }
    const gone: string[] = [];
    if (pristine && seen >= REVISIONS_BEGIN) {
      const has = new Set(request.accounts.map((one) => one.username.toLowerCase()));
      for (const ours of [...this.accounts.all()]) {
        const revision = ours.accountRevision ?? 0;
        if (!ours.accountId || has.has(ours.username.toLowerCase()) || seenIds.has(ours.accountId))
          continue;
        if (revision < REVISIONS_BEGIN || revision >= seen) continue;
        this.accounts.forget(ours.username);
        gone.push(ours.username);
      }
    }
    if (taken.length + gone.length > 0)
      this.log.warn(
        `shard ${request.shard} had account changes newer than the service's database (was it put back from a backup?):${taken.length > 0 ? ` taken from it: ${taken.join(', ')};` : ''}${gone.length > 0 ? ` deleted again, as it was told: ${gone.join(', ')};` : ''} every shard is told`,
      );
  }

  /** One account brought by two shards: its notes, tags and addresses together, banned if either was. */
  private merge(ours: AccountRecord, theirs: SharedAccount): void {
    const sameComment = (a: AccountComment, b: AccountComment) =>
      a.by === b.by && a.text === b.text && a.time === b.time;
    const comments = [...(ours.comments ?? [])];
    for (const one of theirs.comments ?? [])
      if (!comments.some((kept) => sameComment(kept, one))) comments.push(one);
    const tags = [...(ours.tags ?? [])];
    for (const one of theirs.tags ?? [])
      if (!tags.some((kept) => kept.name.toLowerCase() === one.name.toLowerCase())) tags.push(one);
    const addresses = [...(ours.loginAddresses ?? [])];
    for (const one of theirs.loginAddresses ?? [])
      if (!addresses.includes(one)) addresses.push(one);
    this.accounts.change(ours, (account) => {
      if (!account.banned && theirs.banned) {
        account.banned = true;
        if (theirs.ban) account.ban = theirs.ban;
      }
      account.comments = comments.length > 0 ? comments : undefined;
      account.tags = tags.length > 0 ? tags : undefined;
      account.loginAddresses = addresses.length > 0 ? addresses.slice(-50) : undefined;
      account.addressRestrictions ??= theirs.addressRestrictions;
      account.created = account.created < theirs.created ? account.created : theirs.created;
    });
  }

  // ---- the panel and API, for every shard ------------------------------------------

  /** A shard's staff roles changed. */
  setRoles(shard: string, roles: ShardRole[]): void {
    const deleted = this.db.deleted();
    this.shardRoles.set(
      shard.toLowerCase(),
      roles
        .filter((grant) => {
          const account = this.accounts.get(grant.account);
          return (
            account &&
            (grant.accountId
              ? grant.accountId === account.accountId
              : !deleted.has(grant.account.toLowerCase()))
          );
        })
        .map((grant) => ({ ...grant, accountId: this.accounts.get(grant.account)!.accountId })),
    );
  }

  /** An account's role on a shard: an admin of the service is an admin on every shard. */
  roleOn(shard: string, account: string): string {
    if (this.admins.roleOf(account) !== '') return 'admin';
    const wanted = account.toLowerCase();
    return (
      this.shardRoles
        .get(shard.toLowerCase())
        ?.find(
          (one) =>
            one.account.toLowerCase() === wanted &&
            one.accountId === this.accounts.get(wanted)?.accountId,
        )?.role ?? ''
    );
  }

  /** The name of the level an account holds on a shard, as the shard said; Admin for the service's admins. */
  levelNameOn(shard: string, account: string): string {
    if (this.admins.roleOf(account) !== '') return 'Admin';
    const wanted = account.toLowerCase();
    const grant = this.shardRoles
      .get(shard.toLowerCase())
      ?.find(
        (one) =>
          one.account.toLowerCase() === wanted &&
          one.accountId === this.accounts.get(wanted)?.accountId,
      );
    if (!grant) return '';
    return (
      grant.levelName ||
      (grant.role === 'gm' ? 'Game master' : grant.role === 'admin' ? 'Admin' : grant.role)
    );
  }

  /** Whether an account may use the service's panel: one of its admins, or staff on a shard running. */
  mayUsePanel(account: string): boolean {
    return (
      this.admins.roleOf(account) !== '' ||
      [...this.shards.values()].some((shard) => this.roleOn(shard.listing.name, account) !== '')
    );
  }

  /** Shared access changes need elevated authority when any shard's current role is unknown. */
  protectedAccount(username: string): boolean {
    if (this.admins.levelOf(username) > 0 || !this.knownShards) return true;
    for (const shard of this.knownShards)
      if (!this.isConnected(shard) || !this.shardRoles.has(shard) || this.roleOn(shard, username))
        return true;
    return [...this.shards.keys()].some((name) => !this.shardRoles.has(name));
  }

  /** What the shards' panels and APIs can read and do, all together. */
  endpoints(): Endpoints {
    const reads = new Set<string>();
    const actions: Endpoints['actions'] = {};
    for (const [name, endpoints] of this.shardEndpoints) {
      if (!this.shards.has(name)) continue;
      for (const read of endpoints.reads) reads.add(read);
      Object.assign(actions, endpoints.actions);
    }
    return { reads: [...reads], actions };
  }

  /**
   * Passes a panel or API request to a shard, which runs it as its own panel
   * would, and waits for its answer. A shard that is not running, or does not
   * answer in time, is said to be so.
   */
  async call(
    shard: string,
    request: PanelRequest,
    waitMs = request.method === 'POST' && LONG_ACTIONS.has(request.path)
      ? SCRIPT_RELOAD_MS
      : SITE_READS.has(request.path)
        ? 2 * CALL_MS
        : CALL_MS,
  ): Promise<PanelAnswer> {
    const changesAccess = [
      '/api/accounts/password',
      '/api/accounts/ban',
      '/api/accounts/restrict',
    ].includes(request.path);
    const account = request.body?.['account'];
    const name = typeof account === 'string' ? account.trim() : '';
    const targetAccountId = changesAccess ? this.accounts.get(name)?.accountId : undefined;
    let sensitiveAccount = changesAccess && (!targetAccountId || this.protectedAccount(name));
    if (changesAccess && !sensitiveAccount && !request.key?.protected) {
      // Role announcements are asynchronous. Confirm every live shard before using player authority.
      const query: PanelRequest = {
        actor: request.actor,
        address: request.address,
        method: 'GET',
        path: CHECK_PLAYER_ROLE,
        query: new URLSearchParams({ name, id: targetAccountId! }),
      };
      const confirmations = await Promise.all(
        [...this.shards.keys()].map((one) => this.forward(one, query, waitMs)),
      );
      sensitiveAccount =
        !confirmations.every(
          (answer) => answer.status === 200 && 'json' in answer && answer.json === true,
        ) ||
        this.accounts.get(name)?.accountId !== targetAccountId ||
        this.protectedAccount(name);
    }
    if (sensitiveAccount && request.key && !request.key.protected)
      return Promise.resolve({
        status: 403,
        json: { error: 'Changing protected account access needs the "protected" scope.' },
      });
    return this.forward(shard, { ...request, sensitiveAccount }, waitMs, targetAccountId);
  }

  private forward(
    shard: string,
    request: PanelRequest,
    waitMs: number,
    targetAccountId?: string,
  ): Promise<PanelAnswer> {
    const key = shard.toLowerCase();
    const target = this.shards.get(key);
    if (!target)
      return Promise.resolve({
        status: 503,
        json: { error: `No shard named ${shard} is running.` },
      });
    const id = this.nextCall++;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.calls.delete(id);
        resolve({ status: 504, json: { error: `${target.listing.name} did not answer in time.` } });
      }, waitMs);
      timer.unref();
      this.calls.set(id, { shard: key, resolve, timer });
      target.send({
        type: 'call',
        call: {
          id,
          actor: request.actor,
          ...(request.key ? { key: request.key } : {}),
          ...(targetAccountId ? { targetAccountId } : {}),
          ...(request.sensitiveAccount ? { sensitiveAccount: true } : {}),
          ...(request.serviceAdmin ? { serviceAdmin: true } : {}),
          ...(request.byHost ? { byHost: true } : {}),
          ...(request.confirmed ? { confirmed: true } : {}),
          address: request.address,
          method: request.method,
          path: request.path,
          query: request.query.toString(),
          ...(request.body ? { body: request.body } : {}),
        },
      });
    });
  }

  /** A shard's answer to a call. */
  answer(answer: CallAnswer): void {
    const call = this.calls.get(answer.id);
    if (!call || call.shard !== answer.shard.toLowerCase()) return;
    clearTimeout(call.timer);
    this.calls.delete(answer.id);
    call.resolve(
      answer.binary !== undefined
        ? {
            status: answer.status,
            binary: Buffer.from(answer.binary, 'base64'),
            headers: answer.headers ?? {},
          }
        : { status: answer.status, json: answer.json },
    );
  }

  /** Events from a shard, each told with the shard it happened on. */
  shardEvents(batch: ShardEvents): void {
    const shard = this.shards.get(batch.shard.toLowerCase())?.listing.name ?? batch.shard;
    for (const event of batch.events)
      this.events.emit(event.type, { ...event.data, shard }, event.time);
  }

  // ---- logins ---------------------------------------------------------------------

  /**
   * Checks a login as a shard of its own does: the password, the account's
   * own restrictions on where it may log in from (refused as a wrong
   * password), and for a new account the limit of accounts to an address.
   * Whatever fails counts against the address; whatever passes is noted as an
   * address the account has logged in from.
   */
  async login(
    username: string,
    password: string,
    address: string,
    autoCreate = this.config.autoCreateAccounts,
  ): Promise<AuthResult> {
    let result = await this.accounts.authenticate(username, password, autoCreate, () =>
      this.security.mayCreateAccount(address, this.accounts.all()),
    );
    if (result.ok && !this.security.allowedFrom(result.account, address))
      result = { ok: false, reason: LoginRejectReason.badPassword };
    if (!result.ok) {
      this.security.failed(address);
      return result;
    }
    try {
      this.accounts.change(result.account, (account) => this.security.logAccess(account, address));
    } catch (error) {
      // The login is good; the address is not noted, as it could not be written, and is at the next.
      this.log.error(
        `the address ${result.account.username} logged in from could not be saved: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    return result;
  }

  /** The secret the shards share with the service: what a forwarded login's header is signed with. */
  get secret(): string {
    return this.config.secret;
  }

  /**
   * The shard a key was given for, where it is still good and the shard is
   * running: for a game login come back to the login port, to be passed on.
   * The key is not used up, as the shard redeems it as for any game login;
   * but it is passed on once only, as a client makes one game connection with
   * it, so that one key is not a way to open connections without end.
   */
  shardForKey(key: number): ShardListing | undefined {
    const pending = this.pending.get(key >>> 0);
    if (!pending || pending.expires <= performance.now() || pending.forwarded) return undefined;
    const listing = this.shards.get(pending.shard)?.listing;
    if (listing) pending.forwarded = true;
    return listing;
  }

  /** The key a player's client takes to the shard they picked. Undefined if that shard is not running. */
  issueKey(
    username: string,
    shard: string,
    version: ClientVersion | null = null,
  ): KeyResponse | undefined {
    const chosen = this.shards.get(shard.toLowerCase());
    if (!chosen) return undefined;
    const now = performance.now();
    // Tickets expire in insertion order. Keep both storage and the work per request bounded.
    let removed = 0;
    for (const [key, login] of this.pending) {
      if (login.expires > now || removed === KEY_CLEANUP_LIMIT) break;
      this.pending.delete(key);
      removed++;
    }
    if (this.pending.size >= MAX_PENDING_KEYS) return undefined;
    let key = 0;
    // The client sends the key back as a bare seed, so it must not look like packet 0xEF.
    while (key === 0 || key >>> 24 === 0xef || this.pending.has(key))
      key = randomBytes(4).readUInt32BE(0);
    this.pending.set(key, {
      username: username.toLowerCase(),
      shard: shard.toLowerCase(),
      expires: now + KEY_LIFETIME_MS,
      version,
    });
    return { key, address: chosen.listing.address, port: chosen.listing.port };
  }

  /**
   * A player's client come to a shard with its key: good once, for that
   * account and that shard, for a little while. The password is checked
   * again, as a shard of its own checks it.
   */
  async redeem(
    key: number,
    username: string,
    password: string,
    address: string,
    shard: string,
  ): Promise<RedeemResponse> {
    const pending = this.pending.get(key);
    this.pending.delete(key);
    if (
      !pending ||
      pending.expires <= performance.now() ||
      pending.username !== username.toLowerCase() ||
      pending.shard !== shard.toLowerCase()
    ) {
      this.security.failed(address);
      return { ok: false, reason: LoginRejectReason.invalid };
    }
    const result = await this.login(username, password, address, false);
    return result.ok
      ? { ok: true, account: sharedOf(result.account), version: pending.version }
      : { ok: false, reason: result.reason };
  }

  // ---- staff's changes, from any shard ----------------------------------------------

  private named(username: string): AccountRecord {
    const account = this.accounts.get(username);
    if (!account) throw new LoginServiceError(404, 'There is no such account.');
    return account;
  }

  checkMutationIdentity(username: string, accountId: unknown): void {
    const account = this.named(username);
    // Older shards send only the name. After any deletion that is ambiguous.
    if (
      accountId === undefined
        ? this.db.deleted().has(username.toLowerCase())
        : accountId !== account.accountId
    )
      throw new LoginServiceError(
        409,
        'The shared account identity has changed. Rejoin the service.',
      );
  }

  async create(username: string, password: string): Promise<{ problem: string } | SharedAccount> {
    const problem = await this.saving(() => this.accounts.createAccount(username, password));
    return problem ? { problem } : sharedOf(this.named(username));
  }

  async setPassword(
    username: string,
    password: string,
  ): Promise<{ problem: string } | SharedAccount> {
    const account = this.named(username);
    const problem = await this.saving(() => this.accounts.setPassword(account, password));
    if (!problem) this.revokeSessions(username);
    return problem ? { problem } : sharedOf(account);
  }

  async update(username: string, changes: AccountChanges): Promise<SharedAccount> {
    const account = this.named(username);
    await this.saving(() => this.accounts.update(account, changes));
    return sharedOf(account);
  }

  async remove(username: string): Promise<void> {
    const account = this.named(username);
    await this.saving(() => this.accounts.remove(account));
  }

  block(line: FirewallEntry): Promise<string | undefined> {
    return this.security.block(line.entry, line.by, line.note);
  }

  unblock(entry: string, by: string): Promise<boolean> {
    return this.security.unblock(entry, by);
  }
}
