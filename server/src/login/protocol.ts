import type { AccountChanges, SharedAccount } from '../accounts/account-store.ts';
import type { FirewallChange, FirewallEntry } from '../accounts/security.ts';
import type { ClientVersion } from '@uojs/protocol';

/**
 * What a shard and its login service say to each other, over HTTP on the
 * service's port: JSON both ways, each request carrying the service's secret
 * as `Authorization: Bearer <secret>`. See https://uojs.dev/docs/running/login-service.
 */

/** A shard as it tells the login service where players reach it. */
export interface ShardAddress {
  name: string;
  /** The IPv4 address players' clients are sent to. */
  address: string;
  port: number;
  /** The era its world is in, by key, and by name. */
  era: string;
  eraName: string;
}

/** A shard in the list, as the login service shows it. */
export interface ShardListing extends ShardAddress {
  players: number;
}

/**
 * A shard's accounts and firewall, sent as it connects. `serviceId` is the
 * service it last joined, or null the first time.
 */
export interface JoinRequest {
  shard: string;
  serviceId: string | null;
  accountIdentities?: boolean;
  /**
   * The latest account revision the shard has been told of, deletions too: with its accounts', how
   * the service knows its database is behind the shard's copy (directory.ts catchUp).
   */
  seen?: number;
  accounts: SharedAccount[];
  firewall: FirewallEntry[];
  /** Its staff roles, which the service's panel shows each account only the shards of. */
  roles: ShardRole[];
  /** What its panel and API can read and do, for the service's API to say. */
  endpoints: Endpoints;
}

/** A staff role on a shard: the key of the access level held ("gm", "admin", "owner", or one the shard made). */
export interface ShardRole {
  accountId?: string;
  account: string;
  role: string;
  /** The level's name, for the service's panel to show; a shard from before access levels sends none. */
  levelName?: string;
}

/** What a shard's panel and API can read and do, and which actions want the protected scope. */
export interface Endpoints {
  reads: string[];
  actions: Record<string, boolean | 'sometimes'>;
}

/**
 * A panel or API request the service passes to a shard: who asks, and what.
 * The shard runs it as its own panel would (admin/panel-requests.ts).
 */
export const CHECK_PLAYER_ROLE = '@service/check-player-role';

export interface ShardCall {
  id: number;
  actor: string;
  /** An API key's: whether it has the protected scope, and its scopes, which the shard checks too where an action reaches past its own area. */
  key?: { protected: boolean; scopes?: string[] };
  serviceAdmin?: boolean;
  /** Asked by the service's host (login-service.ts): only the login service sets it. */
  byHost?: boolean;
  /** The admin gave their password lately on the service's panel: the shard does not ask for it again. */
  confirmed?: boolean;
  sensitiveAccount?: boolean;
  targetAccountId?: string;
  address: string;
  method: string;
  path: string;
  /** The query string, without its "?". */
  query: string;
  body?: Record<string, unknown>;
}

/** A shard's answer to a call: JSON, or bytes (the map) in base64. */
export interface CallAnswer {
  shard: string;
  id: number;
  status: number;
  json?: unknown;
  binary?: string;
  headers?: Record<string, string>;
}

/** Events that happened on a shard, passed to the service for its API and webhooks. */
export interface ShardEvents {
  shard: string;
  events: { type: string; time: string; data: Record<string, unknown> }[];
}

export type JoinResponse =
  | {
      ok: true;
      serviceId: string;
      revision?: number;
      accounts: SharedAccount[];
      /** Accounts of the shard's that were deleted while it was away: it deletes them, and their characters. */
      deleted: string[];
      firewall: FirewallEntry[];
    }
  | {
      ok: false;
      /** Names the service has with another password. */
      clashes: string[];
    };

/** What the service tells every shard as it happens, on the stream of events. */
export type ServiceEvent =
  | { type: 'account'; account: SharedAccount; revision?: number }
  | {
      type: 'account-deleted';
      username: string;
      accountId?: string;
      revision?: number;
      /** The deletion's revision, in the numbering of the accounts' (login-db.ts). */
      accountRevision?: number;
    }
  | { type: 'firewall'; entries: FirewallEntry[]; change: FirewallChange }
  | { type: 'shards'; shards: ShardListing[] }
  | { type: 'call'; call: ShardCall };

/** A login checked by the service: the account, and the shards to choose from. */
export type LoginResponse =
  { ok: true; account: SharedAccount; shards: ShardListing[] } | { ok: false; reason: number };

/** A key redeemed: the account, and the client's version as it said at the login (the shard needs it to talk to it). */
export type RedeemResponse =
  | { ok: true; account: SharedAccount; version: ClientVersion | null }
  | { ok: false; reason: number };

export interface KeyResponse {
  key: number;
  address: string;
  port: number;
}

export interface UpdateRequest {
  username: string;
  changes: AccountChanges;
}

/**
 * A local account marked to take the login service's password when its shard
 * joins: see the `keep-service` command (accounts/cli.ts).
 */
export const KEEP_SERVICE = 'keep-service';

/** Something the login service refused, or could not be asked: its HTTP status and why. */
export class LoginServiceError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** What a shard says when its login service does not answer. */
export const UNREACHABLE =
  'The login service cannot be reached, so accounts cannot be changed now.';
