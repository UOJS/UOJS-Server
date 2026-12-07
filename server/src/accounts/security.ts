import { isIPv4 } from 'node:net';
import type { World } from '../world/world.ts';
import type { AccountRecord } from './account-store.ts';

/**
 * Who may reach the shard, and how often they may get a password wrong.
 *
 * Ported from ServUO's Accounting: Firewall.cs (addresses turned away the
 * moment they connect, by an exact address, a CIDR block such as
 * 10.0.0.0/8, or ServUO's patterns: "192.168.*", "10.0.1-5.*", "1.2.3.?"),
 * IPLimiter.cs (at most so many connections from one address at once,
 * checked as they connect, as ServUO's SocketBlock), AccountAttackLimiter.cs
 * (each failed login from an address makes the next wait: 2 seconds after
 * one, 10 after three, 20 after five, a minute after ten, five minutes after
 * fifteen, forgotten after an hour without one), and AccountHandler.cs's
 * accounts per address (a new account is made only for an address that has
 * made fewer than so many; an account counts for the address it first
 * logged in from). This machine's own address (loopback), and any listed as
 * exempt, are under no limit on accounts or connections, as ServUO's
 * IPLimiter.Exemptions. An account may also be kept to the addresses its
 * restrictions match (Account.IPRestrictions), and keeps the addresses it has
 * logged in from (Account.LoginIPs).
 *
 * The firewall is kept with the world, so it is saved and backed up with it;
 * ServUO keeps it in firewall.cfg. A shard with a login service shares the
 * service's firewall, and keeps a copy of it with its world. Everything else
 * here is the server's, and not a script's: it is about connections, before
 * anyone is in the game.
 */

/** Where the firewall is kept, among what the world keeps. */
const STORE = '~security';

/** Where the firewall is kept: with the world on a shard, in the login service's database there. */
export interface FirewallKeeper {
  entries(): readonly FirewallEntry[];
  set(entries: readonly FirewallEntry[]): void;
}

/** The firewall kept with a world. */
export function worldFirewall(world: World): FirewallKeeper {
  return {
    entries: () => {
      const kept = world.scriptData.get(STORE)?.get('firewall');
      return Array.isArray(kept) ? (kept as FirewallEntry[]) : [];
    },
    set: (entries) =>
      world.setScriptData(STORE, 'firewall', entries.length > 0 ? [...entries] : undefined),
  };
}

/** A change to the firewall: a line put in, or one taken out and by whom. */
export type FirewallChange = { added: FirewallEntry } | { removed: string; by: string };

/** Where a shard with a login service sends a change to the firewall, which is the service's. */
export interface FirewallUpstream {
  /** Puts a line in. What is wrong, or undefined when it is in; throws if the service cannot be reached. */
  block(line: FirewallEntry): Promise<string | undefined>;
  /** Takes a line out. False if it was not there; throws if the service cannot be reached. */
  unblock(entry: string, by: string): Promise<boolean>;
  /** The addresses the service is slowing down for failed logins at its own port. */
  throttled(): Promise<SlowedAddress[]>;
  /** Forgets an address's failed logins at the service. False if it had none. */
  forgive(address: string): Promise<boolean>;
}

/** An address whose failed logins are remembered: how many, the last, and how long its next login waits. */
export interface SlowedAddress {
  address: string;
  failures: number;
  last: string;
  waitMs: number;
}

/** A line of the firewall. */
export interface FirewallEntry {
  /** An address, a CIDR block, or one of ServUO's patterns. */
  entry: string;
  /** Who put it there, and when. */
  by: string;
  added: string;
  note?: string;
}

/** An IPv4 address as the four numbers it is, from what a socket says (which may be "::ffff:1.2.3.4"). Undefined for anything else. */
export function ipv4(address: string): [number, number, number, number] | undefined {
  const plain = address.startsWith('::ffff:') ? address.slice(7) : address;
  if (!isIPv4(plain)) return undefined;
  return plain.split('.').map(Number) as [number, number, number, number];
}

/** The address a connection is from, as it is written down: plain IPv4 where it is one. */
export function plainAddress(address: string): string {
  const four = ipv4(address);
  return four ? four.join('.') : address;
}

/** Whether an address is this machine's own: loopback. */
export function isLoopback(address: string): boolean {
  const four = ipv4(address);
  return four ? four[0] === 127 : address === '::1';
}

/**
 * ServUO's Utility.IPMatch: each of the four parts a number, "*" for any, a
 * range "1-5", "?" for any digit, or hex after an "x"; parts not given match
 * anything. Undefined if the pattern is not one.
 */
function patternMatch(pattern: string, four: readonly number[]): boolean | undefined {
  const split = pattern.split('.');
  if (split.length > 4) return undefined;
  for (let i = 0; i < 4; i++) {
    let low = 0;
    let high = 255;
    const part = split[i];
    if (part !== undefined && part !== '*') {
      low = 0;
      high = 0;
      let highOnly = false;
      let lowBase = 10;
      let highBase = 10;
      for (const c of part) {
        if (c === '?') {
          if (!highOnly) low *= lowBase;
          high = high * highBase + highBase - 1;
        } else if (c === '-') {
          highOnly = true;
          high = 0;
        } else if (c === 'x' || c === 'X') {
          lowBase = 16;
          highBase = 16;
        } else if (/[0-9a-fA-F]/.test(c)) {
          const digit = parseInt(c, 16);
          if (digit >= 10 && lowBase === 10) return undefined;
          if (!highOnly) low = low * lowBase + digit;
          high = high * highBase + digit;
        } else return undefined;
      }
    }
    const b = four[i]!;
    if (b < low || b > high) return false;
  }
  return true;
}

/** Whether something written for the firewall or an account's restrictions is one that can match: an address, a CIDR block or a pattern. */
export function validPattern(pattern: string): boolean {
  const text = pattern.trim();
  if (text === '' || text.length > 64) return false;
  if (text.includes('/')) {
    const [prefix, bits] = text.split('/');
    return (
      prefix !== undefined &&
      ipv4(prefix) !== undefined &&
      /^\d+$/.test(bits ?? '') &&
      Number(bits) <= 32
    );
  }
  return ipv4(text) !== undefined || patternMatch(text, [0, 0, 0, 0]) !== undefined;
}

/** Whether an address is matched by a firewall line or an account's restriction: an address, a CIDR block (Firewall's CIDRFirewallEntry), or a pattern. */
export function addressMatches(pattern: string, address: string): boolean {
  const four = ipv4(address);
  const text = pattern.trim();
  if (!four) return text === address;
  if (text.includes('/')) {
    const [prefix, bitsText] = text.split('/');
    const base = prefix === undefined ? undefined : ipv4(prefix);
    const bits = Number(bitsText);
    if (!base || !Number.isInteger(bits) || bits < 0 || bits > 32) return false;
    const value = (parts: readonly number[]): number =>
      ((parts[0]! << 24) | (parts[1]! << 16) | (parts[2]! << 8) | parts[3]!) >>> 0;
    const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
    return (value(base) & mask) === (value(four) & mask);
  }
  const exact = ipv4(text);
  if (exact) return exact.every((part, i) => part === four[i]);
  return patternMatch(text, four) === true;
}

/** ServUO's AccountAttackLimiter.ComputeThrottle: how long the next try waits, after so many that failed. */
export function throttleMs(failures: number): number {
  if (failures >= 15) return 5 * 60_000;
  if (failures >= 10) return 60_000;
  if (failures >= 5) return 20_000;
  if (failures >= 3) return 10_000;
  if (failures >= 1) return 2000;
  return 0;
}

/** How long an address's failures are remembered after its last: ServUO's InvalidAccountAccessLog.HasExpired. */
const FAILURES_KEPT_MS = 60 * 60_000;
/** Past so many addresses with failures remembered, those whose time has run out are forgotten as another is added. */
const FAILURES_SWEPT_AT = 1000;
/** The most addresses an account keeps of those it has logged in from: the first, and the latest. */
const MOST_LOGIN_ADDRESSES = 50;
/** Logins one address may try in a minute, right or wrong, before the next waits: each costs a password hash. */
const LOGINS_PER_MINUTE = 20;
const LOGIN_WINDOW_MS = 60_000;

/** The time over which new connections from one address are counted, besides those open at once. */
const CONNECTING_WINDOW_MS = 10_000;
/** New connections one address may open in that time, for each it may have open at once: a client makes two a login. */
const CONNECTS_PER_OPEN = 3;

/** How long an account being made is counted against its address before its address is written down. */
const MAKING_HELD_MS = 10_000;

export interface SecuritySettings {
  /** New accounts one address may make; 0 for no limit. */
  accountsPerAddress: number;
  /**
   * Connections one address may have open at once; 0 for no limit. It bounds too how many it may
   * open in ten seconds (three times as many), so that one address cannot connect without end.
   */
  connectionsPerAddress: number;
  /** Whether failed logins make the next try from that address wait. */
  throttleFailedLogins: boolean;
  /** Addresses under no limit on accounts or connections, besides this machine's own. */
  addressLimitExempt: readonly string[];
}

export class AccountSecurity {
  /** Failed logins by address: how many, and when the last was. In memory, as ServUO's. */
  private readonly failures = new Map<string, { count: number; last: number }>();
  /** The accounts being made from each address, each by when it stops being counted. */
  private readonly making = new Map<string, number[]>();
  /** When each of the latest logins from an address was (or will be, once it has waited) looked at. */
  private readonly logins = new Map<string, number[]>();
  /** New connections by address in the present ten seconds: when those began, and how many. */
  private readonly connecting = new Map<string, { since: number; count: number }>();

  private readonly keeper: FirewallKeeper;
  private readonly settings: () => SecuritySettings;
  private readonly now: () => number;
  /** Told of each change to the firewall: put in an event on a shard, in the log on the login service. */
  changed: (change: FirewallChange) => void = () => undefined;
  /** The login service, on a shard that has one: the firewall is changed there. */
  upstream: FirewallUpstream | undefined;

  constructor(
    keeper: FirewallKeeper,
    settings: () => SecuritySettings,
    now: () => number = Date.now,
  ) {
    this.keeper = keeper;
    this.settings = settings;
    this.now = now;
  }

  // ---- the firewall ---------------------------------------------------------------

  get firewall(): readonly FirewallEntry[] {
    return this.keeper.entries();
  }

  /**
   * Takes the firewall as the login service has it, saying what changed if
   * anything did. A change already taken (one this shard made, heard of again)
   * is not told twice.
   */
  applyFirewall(entries: readonly FirewallEntry[], change?: FirewallChange): void {
    const same =
      entries.length === this.firewall.length &&
      entries.every((line, i) => JSON.stringify(line) === JSON.stringify(this.firewall[i]));
    if (same) return;
    this.keeper.set(entries);
    if (change) this.changed(change);
  }

  /** The firewall line an address is turned away by, if any. */
  blockedBy(address: string): FirewallEntry | undefined {
    return this.firewall.find((line) => addressMatches(line.entry, address));
  }

  /**
   * Adds a line to the firewall. What is wrong, or undefined when it was added.
   * On a shard with a login service it is added there, for every shard; that
   * throws if the service cannot be reached.
   */
  async block(entry: string, by: string, note?: string): Promise<string | undefined> {
    const text = entry.trim();
    if (!validPattern(text))
      return 'That is not an address, a block such as 10.0.0.0/8, or a pattern such as 192.168.*.';
    if (this.firewall.some((line) => line.entry === text))
      return 'That is in the firewall already.';
    const line: FirewallEntry = {
      entry: text,
      by,
      added: new Date(this.now()).toISOString(),
      ...(note ? { note: note.slice(0, 200) } : {}),
    };
    if (this.upstream) return this.upstream.block(line);
    this.keeper.set([...this.firewall, line]);
    this.changed({ added: line });
    return undefined;
  }

  /** Takes a line out of the firewall. False if it was not there. On a shard with a login service, as `block`. */
  async unblock(entry: string, by: string): Promise<boolean> {
    const text = entry.trim();
    if (this.upstream) return this.upstream.unblock(text, by);
    const rest = this.firewall.filter((line) => line.entry !== text);
    if (rest.length === this.firewall.length) return false;
    this.keeper.set(rest);
    this.changed({ removed: text, by });
    return true;
  }

  // ---- limits by address -------------------------------------------------------------

  /** ServUO's IPLimiter.IsExempt: this machine, and the addresses listed. */
  exempt(address: string): boolean {
    return (
      isLoopback(address) ||
      this.settings().addressLimitExempt.some((one) => addressMatches(one, address))
    );
  }

  /** Why a new connection is turned away, if it is: the firewall, or too many already from its address. */
  refuseConnection(address: string, openFromThere: number): 'firewall' | 'limit' | undefined {
    if (this.blockedBy(address)) return 'firewall';
    const most = this.settings().connectionsPerAddress;
    if (most <= 0 || this.exempt(address)) return undefined;
    if (openFromThere >= most) return 'limit';
    // Connecting over and over, each closed before the next: each costs the server work before any
    // login (its encryption is found out), so they are counted too.
    const now = this.now();
    const plain = plainAddress(address);
    let seen = this.connecting.get(plain);
    if (!seen || now - seen.since >= CONNECTING_WINDOW_MS) seen = { since: now, count: 0 };
    if (seen.count >= most * CONNECTS_PER_OPEN) return 'limit';
    seen.count++;
    this.connecting.set(plain, seen);
    if (this.connecting.size >= FAILURES_SWEPT_AT)
      for (const [one, counted] of this.connecting)
        if (now - counted.since >= CONNECTING_WINDOW_MS) this.connecting.delete(one);
    return undefined;
  }

  /**
   * ServUO's AccountHandler.CanCreate: fewer accounts first logged in from there than the limit.
   * An account being made is counted from the moment it is allowed: its address is written down
   * only once its password is hashed, and several first logins at once from one address would
   * otherwise each be counted before any of them. One allowed is held so for a few seconds, or
   * until its address is written (`logAccess`).
   */
  mayCreateAccount(address: string, accounts: Iterable<AccountRecord>): boolean {
    const most = this.settings().accountsPerAddress;
    if (most <= 0 || this.exempt(address)) return true;
    const plain = plainAddress(address);
    const now = this.now();
    const held = (this.making.get(plain) ?? []).filter((until) => until > now);
    let made = held.length;
    for (const account of accounts) if (account.loginAddresses?.[0] === plain) made++;
    if (made < most) held.push(now + MAKING_HELD_MS);
    if (held.length > 0) this.making.set(plain, held);
    else this.making.delete(plain);
    return made < most;
  }

  /** ServUO's Account.HasAccess, as far as addresses go: an account with restrictions only from an address one matches. */
  allowedFrom(account: AccountRecord, address: string): boolean {
    const only = account.addressRestrictions ?? [];
    return (
      only.length === 0 ||
      this.exempt(address) ||
      only.some((pattern) => addressMatches(pattern, address))
    );
  }

  /** ServUO's Account.LogAccess: the address is added to those the account has logged in from. Not this machine's, nor an exempt one. */
  logAccess(account: AccountRecord, address: string): boolean {
    if (this.exempt(address)) return false;
    const plain = plainAddress(address);
    const known = account.loginAddresses ?? [];
    if (known.includes(plain)) return false;
    // The first address of an account is the one it is counted by from now on: it is no longer one being made.
    if (known.length === 0) {
      const held = this.making.get(plain);
      held?.shift();
      if (held?.length === 0) this.making.delete(plain);
    }
    // The first is the one it was made from, which the limit of accounts to an address counts by: it is always kept.
    account.loginAddresses =
      known.length < MOST_LOGIN_ADDRESSES
        ? [...known, plain]
        : [known[0]!, ...known.slice(2 - MOST_LOGIN_ADDRESSES), plain];
    return true;
  }

  // ---- failed logins ---------------------------------------------------------------

  /**
   * A login from an address, about to be looked at: how long it must wait first, in milliseconds.
   * As long as `waitMs` says for the passwords it has got wrong; and, right or wrong, no more than
   * twenty a minute from one address (this machine's and the exempt aside), as each costs a password
   * hash that the whole server waits on when there are many.
   */
  loginWaitMs(address: string): number {
    const failing = this.waitMs(address);
    if (this.exempt(address)) return failing;
    const key = plainAddress(address);
    const now = this.now();
    const recent = (this.logins.get(key) ?? []).filter((at) => at > now - LOGIN_WINDOW_MS);
    // Past the limit, it waits until the oldest of the minute's is a minute old.
    const rated =
      recent.length >= LOGINS_PER_MINUTE
        ? recent[recent.length - LOGINS_PER_MINUTE]! + LOGIN_WINDOW_MS - now
        : 0;
    const wait = Math.max(failing, rated);
    recent.push(now + wait);
    this.logins.set(key, recent.slice(-LOGINS_PER_MINUTE));
    if (this.logins.size >= FAILURES_SWEPT_AT)
      for (const [one, times] of this.logins)
        if ((times[times.length - 1] ?? 0) <= now - LOGIN_WINDOW_MS) this.logins.delete(one);
    return wait;
  }

  /** How long a login from an address must wait for the passwords it has got wrong, in milliseconds. */
  waitMs(address: string): number {
    if (!this.settings().throttleFailedLogins) return 0;
    const key = plainAddress(address);
    const log = this.failures.get(key);
    if (!log) return 0;
    const now = this.now();
    if (now - log.last >= FAILURES_KEPT_MS) {
      this.failures.delete(key);
      return 0;
    }
    return Math.max(0, log.last + throttleMs(log.count) - now);
  }

  /** ServUO's RegisterInvalidAccess: one more failed login from an address. */
  failed(address: string): number {
    if (!this.settings().throttleFailedLogins) return 0;
    const key = plainAddress(address);
    const now = this.now();
    const log = this.failures.get(key);
    const count = log && now - log.last < FAILURES_KEPT_MS ? log.count + 1 : 1;
    // An address that never comes back is not asked after again, so its failures are forgotten here.
    if (!log && this.failures.size >= FAILURES_SWEPT_AT)
      for (const [address, old] of this.failures)
        if (now - old.last >= FAILURES_KEPT_MS) this.failures.delete(address);
    this.failures.set(key, { count, last: now });
    return count;
  }

  /** The addresses whose failed logins are remembered, with how many and how long the next must wait. */
  throttled(): SlowedAddress[] {
    const now = this.now();
    return [...this.failures.entries()]
      .filter(([, log]) => now - log.last < FAILURES_KEPT_MS)
      .map(([address, log]) => ({
        address,
        failures: log.count,
        last: new Date(log.last).toISOString(),
        waitMs: Math.max(0, log.last + throttleMs(log.count) - now),
      }));
  }

  /** Forgets an address's failed logins, as staff may. */
  forgive(address: string): boolean {
    return this.failures.delete(plainAddress(address));
  }

  /**
   * The addresses slowed down wherever this shard's players log in: at its own port, and on a shard
   * with a login service at the service's too, where most logins are. An address slowed at both is
   * one line, with both counts and the longer wait. A service that cannot be asked is left out, and
   * `missing` says why, so an empty list is never taken for "no one is slowed down".
   */
  async throttledEverywhere(): Promise<{ throttled: SlowedAddress[]; missing: string | null }> {
    const here = this.throttled();
    if (!this.upstream) return { throttled: here, missing: null };
    let missing: string | null = null;
    const there = await this.upstream.throttled().catch((error: unknown) => {
      missing = error instanceof Error ? error.message : String(error);
      return [] as SlowedAddress[];
    });
    const byAddress = new Map(here.map((line) => [line.address, line]));
    for (const line of there) {
      const also = byAddress.get(line.address);
      byAddress.set(
        line.address,
        also
          ? {
              address: line.address,
              failures: also.failures + line.failures,
              last: also.last > line.last ? also.last : line.last,
              waitMs: Math.max(also.waitMs, line.waitMs),
            }
          : line,
      );
    }
    return { throttled: [...byAddress.values()], missing };
  }

  /** Forgets an address's failed logins here and, on a shard with a login service, there. False if neither had any. */
  async forgiveEverywhere(address: string): Promise<boolean> {
    const here = this.forgive(address);
    const there = this.upstream ? await this.upstream.forgive(address) : false;
    return here || there;
  }
}
