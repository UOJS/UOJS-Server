import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { writeSettingsFile } from '../settings-file.ts';
import { isIPv4, isIPv6 } from 'node:net';
import { dirname } from 'node:path';

/**
 * Who may use the API, and where events are sent: API keys and webhooks,
 * kept in one small JSON file beside the world database.
 *
 * A key is a long random string shown once, when it is made. Only its SHA-256
 * is stored, which is enough for a secret with this much randomness in it (a
 * slow password hash protects short human passwords; it would only slow every
 * API call here). Each key carries scopes, so an application gets what it
 * needs and nothing more.
 */

/** The parts of the server a scope can name. */
export const AREAS = [
  'server',
  'players',
  'accounts',
  'characters',
  'world',
  'items',
  'content',
  'settings',
  'logs',
  'backups',
  'events',
] as const;
export type Area = (typeof AREAS)[number];

/**
 * A scope is "<area>:read" or "<area>:write", where either half may be "*",
 * or the one word "protected", which lets a key do what the admin panel asks
 * for a password to do (roles, deleting accounts, network settings, shutting
 * down). Writing does not imply reading; "*" on its own means every area,
 * read and write, but never "protected".
 */
export const PROTECTED = 'protected';
/**
 * The one word "update": lets a key update UOJS itself (Update now, /update/start), besides
 * server:write and protected. Only the shard's Owner gives it; "*" never includes it, so no key
 * made before it can.
 */
export const UPDATE_SCOPE = 'update';

export function validScope(scope: string): boolean {
  if (scope === PROTECTED || scope === UPDATE_SCOPE || scope === '*') return true;
  const [area, kind, extra] = scope.split(':');
  return (
    extra === undefined &&
    (area === '*' || (AREAS as readonly string[]).includes(area ?? '')) &&
    ['read', 'write', '*'].includes(kind ?? '')
  );
}

export function scopeAllows(held: readonly string[], area: Area, kind: 'read' | 'write'): boolean {
  return held.some((scope) => {
    if (scope === '*') return true;
    const [a, k] = scope.split(':');
    return (a === '*' || a === area) && (k === '*' || k === kind);
  });
}

export interface ApiKey {
  id: string;
  name: string;
  /** SHA-256 of the key, in hex. */
  hash: string;
  /** The first characters of the key, so its owner can tell which one this is. */
  prefix: string;
  scopes: string[];
  created: string;
  createdBy: string;
  lastUsed: string | null;
}

export interface Webhook {
  id: string;
  url: string;
  /** Event types to send: exact, "player.*", or "*". */
  types: string[];
  /** Signs every delivery, so the receiver can tell it came from this server. */
  secret: string;
  created: string;
  createdBy: string;
  enabled: boolean;
  /** Deliveries that have failed in a row. */
  failures: number;
  lastDelivery: string | null;
  lastResult: string | null;
}

export class AccessError extends Error {}

/**
 * Whether an address is one of this machine's or of a network it is on rather than out on the
 * internet: loopback, link-local (where a host's own services answer), the private ranges, the
 * carrier's shared range, and the unspecified and broadcast addresses; in IPv6 the same, and an
 * IPv4 address written as one.
 */
export function privateAddress(address: string): boolean {
  const text = address
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/%.*$/, '');
  const mapped = /^(?:::ffff:|64:ff9b::)(\d+\.\d+\.\d+\.\d+)$/.exec(text);
  const v4 = mapped ? mapped[1]! : text;
  if (isIPv4(v4)) {
    const [a = 0, b = 0] = v4.split('.').map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  if (!isIPv6(text)) return false;
  // An IPv4 address inside an IPv6 one written in hex ("::ffff:7f00:1") is that address.
  const hex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(text);
  if (hex) {
    const [high, low] = [parseInt(hex[1]!, 16), parseInt(hex[2]!, 16)];
    return privateAddress(`${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`);
  }
  return (
    text === '::' ||
    text === '::1' ||
    /^f[cd]/.test(text) || // unique local
    /^fe[89ab]/.test(text) || // link-local
    /^ff/.test(text) // multicast
  );
}

/** Whether a webhook's host, as written, is plainly this machine or its network: an address of those kinds, or "localhost". */
export function privateHost(host: string): boolean {
  const name = host.toLowerCase().replace(/\.$/, '');
  return name === 'localhost' || name.endsWith('.localhost') || privateAddress(name);
}

/**
 * A webhook's address and event types checked, as making one checks them: what is wrong, in a
 * sentence, or the address read and the types each once. `privateAddresses` as for createWebhook.
 */
export function checkWebhook(
  url: string,
  types: readonly string[],
  privateAddresses = true,
): string | { parsed: URL; wanted: string[] } {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return 'That is not a web address.';
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
    return 'A webhook address starts with http:// or https://.';
  if (parsed.username || parsed.password)
    return 'Do not put a user name or password in the address; deliveries are signed instead.';
  if (!privateAddresses && privateHost(parsed.hostname))
    return "A webhook cannot be sent to the server's own machine or its private network.";
  const wanted = [...new Set(types.map((t) => t.trim()).filter(Boolean))];
  if (wanted.length === 0) return 'Say which events to send, or "*" for all of them.';
  if (wanted.some((t) => !/^(\*|[a-z]+(?:-[a-z]+)*(?:\.[a-z]+(?:-[a-z]+)*)*(?:\.\*)?)$/.test(t)))
    return 'Event types look like "player.enter", "player.*" or "*".';
  return { parsed, wanted };
}

const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex');
const MAX_KEYS = 100;
/** How many webhooks a server keeps at most. */
export const MAX_WEBHOOKS = 50;

export class ApiAccess {
  private keyList: ApiKey[] = [];
  private hookList: Webhook[] = [];
  private byHash = new Map<string, ApiKey>();
  private dirty = false;

  private readonly path: string | undefined;

  constructor(path: string | undefined) {
    this.path = path;
    if (path && existsSync(path)) {
      const saved = JSON.parse(readFileSync(path, 'utf8')) as {
        keys?: ApiKey[];
        webhooks?: Webhook[];
      };
      this.keyList = saved.keys ?? [];
      this.hookList = saved.webhooks ?? [];
      for (const key of this.keyList) this.byHash.set(key.hash, key);
    }
  }

  get keys(): readonly ApiKey[] {
    return this.keyList;
  }

  get webhooks(): readonly Webhook[] {
    return this.hookList;
  }

  /** Makes a key. The returned `secret` is the only time the key itself exists outside its owner's hands. */
  createKey(
    name: string,
    scopes: readonly string[],
    createdBy: string,
  ): { key: ApiKey; secret: string } {
    const label = name.trim();
    if (label.length < 1 || label.length > 60 || /[\u0000-\u001f]/.test(label))
      throw new AccessError(
        'Give the key a name of 1 to 60 characters, so it can be told apart later.',
      );
    if (this.keyList.some((k) => k.name.toLowerCase() === label.toLowerCase()))
      throw new AccessError('There is already a key with that name.');
    const wanted = [...new Set(scopes.map((s) => s.trim()).filter(Boolean))];
    if (wanted.length === 0) throw new AccessError('A key needs at least one scope.');
    const bad = wanted.find((scope) => !validScope(scope));
    if (bad !== undefined) throw new AccessError(`"${bad}" is not a scope.`);
    if (this.keyList.length >= MAX_KEYS)
      throw new AccessError(
        `There are already ${MAX_KEYS} keys. Revoke one that is no longer used.`,
      );

    const secret = `uojs_${randomBytes(24).toString('hex')}`;
    const key: ApiKey = {
      id: randomBytes(6).toString('hex'),
      name: label,
      hash: sha256(secret),
      prefix: secret.slice(0, 10),
      scopes: wanted,
      created: new Date().toISOString(),
      createdBy,
      lastUsed: null,
    };
    this.keyList.push(key);
    this.byHash.set(key.hash, key);
    this.save();
    return { key, secret };
  }

  revokeKey(id: string): ApiKey | undefined {
    const key = this.keyList.find((k) => k.id === id);
    if (!key) return undefined;
    this.keyList = this.keyList.filter((k) => k !== key);
    this.byHash.delete(key.hash);
    this.save();
    return key;
  }

  /** The key a request presented, if it is one of ours. */
  authenticate(secret: string): ApiKey | undefined {
    const key = this.byHash.get(sha256(secret));
    if (key) {
      key.lastUsed = new Date().toISOString();
      // Written with the next real change or by `flush`, not on every request.
      this.dirty = true;
    }
    return key;
  }

  /**
   * Registers an address for events. Where the shard's machine and network are not its admin's
   * own (`privateAddresses` false), an address on them is refused: this machine, the link-local
   * range and the private ranges. A name is looked up when a delivery is made, and refused then.
   */
  createWebhook(
    url: string,
    types: readonly string[],
    createdBy: string,
    privateAddresses = true,
  ): Webhook {
    const checked = checkWebhook(url, types, privateAddresses);
    if (typeof checked === 'string') throw new AccessError(checked);
    const { parsed, wanted } = checked;
    if (this.hookList.length >= MAX_WEBHOOKS)
      throw new AccessError(`There are already ${MAX_WEBHOOKS} webhooks.`);

    const hook: Webhook = {
      id: randomBytes(6).toString('hex'),
      url: parsed.toString(),
      types: wanted,
      secret: randomBytes(24).toString('hex'),
      created: new Date().toISOString(),
      createdBy,
      enabled: true,
      failures: 0,
      lastDelivery: null,
      lastResult: null,
    };
    this.hookList.push(hook);
    this.save();
    return hook;
  }

  deleteWebhook(id: string): Webhook | undefined {
    const hook = this.hookList.find((h) => h.id === id);
    if (!hook) return undefined;
    const previous = this.hookList;
    this.hookList = previous.filter((h) => h !== hook);
    try {
      this.save();
    } catch (error) {
      this.hookList = previous;
      throw error;
    }
    hook.enabled = false;
    return hook;
  }

  /** Call after changing a webhook's fields (its delivery record, or turning it back on). */
  touch(): void {
    this.dirty = true;
  }

  /** Writes anything not yet on disk. Called now and then, and when the server stops. */
  flush(): void {
    if (this.dirty) this.save();
  }

  private save(): void {
    if (this.path) {
      mkdirSync(dirname(this.path), { recursive: true });
      writeSettingsFile(this.path, { keys: this.keyList, webhooks: this.hookList });
    }
    this.dirty = false;
  }
}
