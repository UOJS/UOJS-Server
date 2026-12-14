import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { atLeast, type EraKey } from '../world/eras.ts';

export interface AccountRecord {
  username: string;
  /** Immutable login-service identity, absent in standalone and legacy records. */
  accountId?: string;
  /** Durable order of shared updates within this account identity. */
  accountRevision?: number;
  salt: string;
  hash: string;
  /** Whether it is banned: see `ban` for by whom, why and until when, and `bannedNow` for whether a timed ban has run out. */
  banned: boolean;
  /** Who banned it, when, why and until when (no `until` is for good). Absent on a ban from before these were kept. */
  ban?: AccountBan;
  created: string;
  /** Serial of the character in each slot; null is an empty slot. The characters live in the world. */
  characters: (number | null)[];
  /** Notes staff have written on the account, oldest first, as ServUO's AccountComment: who wrote it and when. */
  comments?: AccountComment[];
  /** Named values staff have set on the account, as ServUO's AccountTag. */
  tags?: AccountTag[];
  /** The addresses it has logged in from, first the one it was made from (ServUO's LoginIPs). This machine's own is not written down. */
  loginAddresses?: string[];
  /** If any: the only addresses it may log in from, as addresses, blocks or patterns (ServUO's IPRestrictions). */
  addressRestrictions?: string[];
  /**
   * The gold in its currency account on this shard, in whole gold (a
   * platinum is a billion of them): Time of Legends' account gold, which all
   * its characters here share. It is this shard's own, as its characters
   * are; a shard that has none keeps none. What it is for is the scripts' to say.
   */
  gold?: number;
  /**
   * What kind of account it is on this shard: absent is a full account, and
   * "endless" is Endless Journey's free account (Publish 99), whose limits the
   * scripts apply from Endless Journey on. It is this shard's own, as the
   * shard's owner chooses whether to have a free tier at all.
   */
  kind?: AccountKind;
  /** When a character of it was last in the game on this shard, in milliseconds since 1970: in it, or leaving it. */
  lastSeen?: number;
  /**
   * What staff have done to it and its characters on this shard, oldest first: jailings, squelches,
   * warnings, bans, notes and the rest (accounts/moderation.ts). Changed only through
   * `AccountStore.addHistory`. It is this shard's own, as its characters are.
   */
  history?: ModerationEntry[];
}

/** A ban: who made it, when, why, and until when (an ISO time; none is for good). */
export interface AccountBan {
  by: string;
  at: string;
  reason?: string;
  until?: string;
}

/** What a step of moderation was. */
export const MODERATION_STEPS = [
  'jail',
  'release',
  'squelch',
  'unsquelch',
  'freeze',
  'unfreeze',
  'kick',
  'ban',
  'unban',
  'warn',
  'paging-off',
  'paging-on',
  'firewall',
  'note',
] as const;
export type ModerationStep = (typeof MODERATION_STEPS)[number];

/** One step of moderation on an account: what, by whom, when, why, and to which of its characters. */
export interface ModerationEntry {
  what: ModerationStep;
  by: string;
  /** When, as an ISO time. */
  at: string;
  reason?: string;
  /** The character it was done to, where it was done to one. */
  character?: { serial: number; name: string };
  /** For a ban: until when (an ISO time); none is for good. */
  until?: string;
  /** For a firewall entry: the address, block or pattern. */
  entry?: string;
}

/** The most steps of moderation kept on an account: the oldest go first. */
export const MOST_HISTORY = 500;

/**
 * Whether an account is banned now: banned, and not by a timed ban whose time has run out. A ban
 * from before bans were timed (no `ban` record) is for good.
 */
export function bannedNow(
  account: Pick<AccountRecord, 'banned' | 'ban'>,
  now = Date.now(),
): boolean {
  if (!account.banned) return false;
  const until = account.ban?.until;
  return until === undefined || !(Date.parse(until) <= now);
}

/** The kinds of account: a full one, or Endless Journey's free one. */
export const ACCOUNT_KINDS = ['full', 'endless'] as const;
export type AccountKind = (typeof ACCOUNT_KINDS)[number];

/** Fields of an account that are each shard's own, never sent to or taken from a login service. */
type ShardOwn = 'characters' | 'gold' | 'kind' | 'lastSeen' | 'history';

/**
 * An account as a login service keeps it for every shard: all of it but the
 * characters, the account gold, the kind and when it was last seen, which
 * are each shard's own.
 */
export type SharedAccount = Omit<AccountRecord, ShardOwn>;

/** The most gold an account can hold: as much as is counted exactly (about nine million platinum). */
export const MOST_ACCOUNT_GOLD = Number.MAX_SAFE_INTEGER;

/** What staff may change on an account, besides its password: null takes a list away. */
export interface AccountChanges {
  banned?: boolean;
  /** With `banned: true`, who banned it, why and until when. Lifting the ban takes it away. */
  ban?: AccountBan;
  comments?: AccountComment[] | null;
  tags?: AccountTag[] | null;
  addressRestrictions?: string[] | null;
}

/**
 * The login service, as a shard that shares its accounts asks it to change
 * them. Each answers with the account as the service now has it, or throws
 * if the service cannot be reached.
 */
export interface AccountUpstream {
  create(username: string, password: string): Promise<{ problem: string } | SharedAccount>;
  setPassword(
    username: string,
    password: string,
    accountId?: string,
  ): Promise<{ problem: string } | SharedAccount>;
  update(username: string, changes: AccountChanges, accountId?: string): Promise<SharedAccount>;
  remove(username: string, accountId?: string): Promise<void>;
}

/** The shared part of an account. */
export function sharedOf(account: AccountRecord): SharedAccount {
  const {
    characters: _characters,
    gold: _gold,
    kind: _kind,
    lastSeen: _lastSeen,
    history: _history,
    ...shared
  } = account;
  return shared;
}

export interface AccountComment {
  by: string;
  text: string;
  /** When it was written or last changed. */
  time: string;
}

export interface AccountTag {
  name: string;
  value: string;
}

/** What of an account is kept beside its name and password: its comments, tags and addresses, as written to the database. */
export function securityOf(account: AccountRecord): string | null {
  const { comments, tags, loginAddresses, addressRestrictions, ban, history } = account;
  const kept = {
    ...(account.accountId
      ? { accountId: account.accountId, accountRevision: account.accountRevision }
      : {}),
    ...(comments?.length ? { comments } : {}),
    ...(tags?.length ? { tags } : {}),
    ...(loginAddresses?.length ? { loginAddresses } : {}),
    ...(addressRestrictions?.length ? { addressRestrictions } : {}),
    ...(ban && account.banned ? { ban } : {}),
    ...(history?.length ? { history } : {}),
  };
  return Object.keys(kept).length > 0 ? JSON.stringify(kept) : null;
}

/** Values of the login rejection packet (0x82). */
export const LoginRejectReason = {
  invalid: 0,
  inUse: 1,
  blocked: 2,
  badPassword: 3,
  /** "Communication problem": what ServUO answers when an account could not be made (too many from one address). */
  badComm: 4,
} as const;

export type AuthResult = { ok: true; account: AccountRecord } | { ok: false; reason: number };

/** The character slots every account has, whatever the era: what an account is made with. */
export const CHARACTER_SLOTS = 5;

/**
 * How many characters an account may have on a shard, by the world's era: five, a sixth from Age
 * of Shadows and a seventh from Stygian Abyss.
 */
export function characterSlots(era: EraKey): number {
  return atLeast(era, 'sa') ? 7 : atLeast(era, 'aos') ? 6 : CHARACTER_SLOTS;
}

export const USERNAME_PATTERN = /^[A-Za-z0-9_.-]{1,30}$/;

/** How hard scrypt works on a password: its cost (N), block size (r) and parallelism (p). */
export interface PasswordCost {
  N: number;
  r: number;
  p: number;
}

/**
 * What a password is hashed with now: one of OWASP's recommended settings
 * for scrypt (N=2^15, r=8, p=3), about 32 MiB and a fifth of a second a
 * hash. Memory is kept moderate rather than taking the 128 MiB setting of
 * the same strength, as many players may log in at once.
 */
export const PASSWORD_COST: PasswordCost = { N: 2 ** 15, r: 8, p: 3 };

/** What a hash with no cost written in it was made with: scrypt's own defaults, as the first passwords were. */
const FIRST_COST: PasswordCost = { N: 2 ** 14, r: 8, p: 1 };

/**
 * A hash as it is stored: "scrypt$N$r$p$key" with the key in hex, so that
 * the cost can be raised later and old hashes still checked. A hash of the
 * key alone is one of the first, made with scrypt's own defaults.
 */
function readHash(stored: string): { cost: PasswordCost; key: Buffer } {
  const parts = stored.split('$');
  if (parts.length === 5 && parts[0] === 'scrypt') {
    const [N, r, p] = parts.slice(1, 4).map(Number) as [number, number, number];
    return { cost: { N, r, p }, key: Buffer.from(parts[4]!, 'hex') };
  }
  return { cost: FIRST_COST, key: Buffer.from(stored, 'hex') };
}

function writeHash(cost: PasswordCost, key: Buffer): string {
  return `scrypt$${cost.N}$${cost.r}$${cost.p}$${key.toString('hex')}`;
}

/** Password hashes worked out at once; the rest wait their turn. Node has four threads for this and for files. */
const HASHES_AT_ONCE = 2;
let hashing = 0;
const hashQueue: (() => void)[] = [];

/**
 * A password's hash. Few at once, whoever asks: each takes a thread and 32 MiB
 * for a fifth of a second, and logins without end would otherwise hold every
 * thread the server reads and writes its files with.
 */
async function hashPassword(password: string, salt: Buffer, cost = PASSWORD_COST): Promise<Buffer> {
  // A place is taken, or waited for: one that finishes hands its place to the next waiting.
  if (hashing < HASHES_AT_ONCE) hashing++;
  else await new Promise<void>((resolve) => hashQueue.push(resolve));
  try {
    return await hashNow(password, salt, cost);
  } finally {
    const next = hashQueue.shift();
    if (next) next();
    else hashing--;
  }
}

function hashNow(password: string, salt: Buffer, cost: typeof PASSWORD_COST): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    // Room for the memory it takes (128 x N x r bytes), and a little more.
    const maxmem = 128 * cost.N * cost.r * 2;
    scrypt(password, salt, 32, { ...cost, maxmem }, (err, key) =>
      err ? reject(err) : resolve(key),
    );
  });
}

/** A new salt and the hash of a password with it, at today's cost, as stored. */
async function newHash(password: string): Promise<{ salt: string; hash: string }> {
  const salt = randomBytes(16);
  return {
    salt: salt.toString('hex'),
    hash: writeHash(PASSWORD_COST, await hashPassword(password, salt)),
  };
}

/** Whether a stored hash was made at less than today's cost, and wants making again. */
export function weakerHash(stored: string): boolean {
  const { cost } = readHash(stored);
  return cost.N !== PASSWORD_COST.N || cost.r !== PASSWORD_COST.r || cost.p !== PASSWORD_COST.p;
}

/** Makes the changes staff asked for on an account. */
export function applyChanges(
  account: AccountRecord | SharedAccount,
  changes: AccountChanges,
): void {
  if (changes.banned !== undefined) {
    account.banned = changes.banned;
    const ban = changes.banned ? cleanBan(changes.ban) : undefined;
    if (ban) account.ban = ban;
    else delete account.ban;
  }
  const list = <T>(value: T[] | null | undefined, set: (kept: T[] | undefined) => void): void => {
    if (value !== undefined) set(value && value.length > 0 ? value : undefined);
  };
  list(changes.comments, (kept) => (account.comments = kept));
  list(changes.tags, (kept) => (account.tags = kept));
  list(changes.addressRestrictions, (kept) => (account.addressRestrictions = kept));
}

/** A ban as it is kept: its own fields only, each of its kind, or nothing if it is no ban record. */
function cleanBan(ban: AccountBan | undefined): AccountBan | undefined {
  if (!ban || typeof ban !== 'object') return undefined;
  const text = (value: unknown, most: number): string | undefined =>
    typeof value === 'string' && value.trim() !== '' ? value.trim().slice(0, most) : undefined;
  const time = (value: unknown): string | undefined =>
    typeof value === 'string' && !Number.isNaN(Date.parse(value))
      ? new Date(value).toISOString()
      : undefined;
  const by = text(ban.by, 60);
  const at = time(ban.at);
  if (!by || !at) return undefined;
  const reason = text(ban.reason, 300);
  const until = time(ban.until);
  return { by, at, ...(reason ? { reason } : {}), ...(until ? { until } : {}) };
}

/** The game client sends at most 30 characters of password, so a longer one could never be typed in. */
function passwordProblem(password: string): string | undefined {
  if (password.length < 1 || password.length > 30) return 'A password is 1 to 30 characters.';
  return undefined;
}

/** An account's own fields, as they were: to put back what a change that could not be saved changed. */
function snapshot(account: AccountRecord): AccountRecord {
  return structuredClone(account);
}

function putBack(account: AccountRecord, was: AccountRecord): void {
  for (const key of Object.keys(account))
    delete (account as unknown as Record<string, unknown>)[key];
  Object.assign(account, was);
}

/**
 * Accounts, held in memory. Saving is the storage layer's job: every change
 * made here is reported through `changed`, and it writes them out.
 *
 * Where `changed` or `removed` writes at once (the login service's database), a write that
 * throws undoes the change here too, and the error goes to whoever asked: what is in memory is
 * only ever what was written.
 */
export class AccountStore {
  private readonly accounts = new Map<string, AccountRecord>();
  /** The time now, in milliseconds since 1970: what a timed ban is measured against. Tests set it. */
  now: () => number = Date.now;
  /** Told when a login finds a timed ban run out and lifts it. Set by the server. */
  banEnded: (account: AccountRecord, ban: AccountBan) => void = () => undefined;
  /** Told when an account is made or removed. Set by the server once the world exists. */
  announce: (type: 'account.created' | 'account.deleted', account: AccountRecord) => void = () =>
    undefined;

  private readonly changed: (account: AccountRecord) => void;
  private readonly removed: (account: AccountRecord) => void;
  /**
   * The login service, on a shard that shares its accounts with others: an
   * account is made, changed and deleted there, and this store keeps a copy
   * of what it has, with this shard's characters.
   */
  upstream: AccountUpstream | undefined;

  constructor(
    records: Iterable<AccountRecord>,
    changed: (account: AccountRecord) => void,
    removed: (account: AccountRecord) => void = () => undefined,
  ) {
    this.changed = (account) => {
      if (this.get(account.username) === account) changed(account);
    };
    this.removed = removed;
    for (const account of records) this.accounts.set(AccountStore.key(account.username), account);
  }

  static key(username: string): string {
    return username.toLowerCase();
  }

  get size(): number {
    return this.accounts.size;
  }

  all(): IterableIterator<AccountRecord> {
    return this.accounts.values();
  }

  get(username: string): AccountRecord | undefined {
    return this.accounts.get(AccountStore.key(username));
  }

  /** Where each character's account was last found: checked at each use, as characters come and go. */
  private readonly found = new Map<number, AccountRecord>();

  /** The account a character is on. */
  ofCharacter(serial: number): AccountRecord | undefined {
    const known = this.found.get(serial);
    if (known && this.get(known.username) === known && known.characters.includes(serial))
      return known;
    for (const account of this.accounts.values())
      if (account.characters.includes(serial)) {
        this.found.set(serial, account);
        return account;
      }
    this.found.delete(serial);
    return undefined;
  }

  /** Says a character is off its account, once deleted. */
  forgetCharacter(serial: number): void {
    this.found.delete(serial);
  }

  /**
   * Gives an account the slots of the world's era, where it has fewer: one made in an earlier era,
   * or before the later slots were given. No slot is ever taken away.
   */
  openSlots(account: AccountRecord, era: EraKey): void {
    const slots = characterSlots(era);
    if (account.characters.length >= slots) return;
    while (account.characters.length < slots) account.characters.push(null);
    this.changed(account);
  }

  /** Call after changing an account's fields, such as its character slots, so the change is saved. */
  touch(account: AccountRecord): void {
    this.changed(account);
  }

  /**
   * Changes an account and saves it, as one: if saving throws, the account is put back as it was
   * and the error thrown. `change` returning false changed nothing, and nothing is saved.
   */
  change(account: AccountRecord, change: (account: AccountRecord) => boolean | void): void {
    const was = snapshot(account);
    if (change(account) === false) return;
    try {
      this.changed(account);
    } catch (error) {
      putBack(account, was);
      throw error;
    }
  }

  /**
   * Checks a name and password. With `autoCreate` an unknown name is made an
   * account, if `mayCreate` (the limit of accounts to an address) allows it;
   * if not, the login is refused as ServUO refuses it, as a problem of
   * communication.
   */
  async authenticate(
    username: string,
    password: string,
    autoCreate: boolean,
    mayCreate: () => boolean = () => true,
  ): Promise<AuthResult> {
    if (!USERNAME_PATTERN.test(username) || password.length === 0) {
      return { ok: false, reason: LoginRejectReason.invalid };
    }
    let existing = this.get(username);
    if (!existing) {
      if (!autoCreate) return { ok: false, reason: LoginRejectReason.invalid };
      if (!mayCreate()) return { ok: false, reason: LoginRejectReason.badComm };
      const account = await this.create(username, password);
      if (account.made) return { ok: true, account: account.account };
      // Another login made the name its own while this one's password was hashed: it is theirs, and this password is checked against it.
      existing = account.account;
    }
    if (bannedNow(existing, this.now())) return { ok: false, reason: LoginRejectReason.blocked };
    const originalHash = existing.hash;
    const stillCurrent = () =>
      this.get(username) === existing &&
      !bannedNow(existing, this.now()) &&
      existing.hash === originalHash;
    const { cost, key: expected } = readHash(existing.hash);
    // An account kept to the login service's password has no hash of its own to check.
    if (expected.length === 0) return { ok: false, reason: LoginRejectReason.badPassword };
    const actual = await hashPassword(password, Buffer.from(existing.salt, 'hex'), cost);
    if (
      !stillCurrent() ||
      expected.length !== actual.length ||
      !timingSafeEqual(expected, actual)
    ) {
      return { ok: false, reason: LoginRejectReason.badPassword };
    }
    // A password hashed at an older, lighter cost is hashed again at today's, now that it is known.
    // Not on a shard that shares its accounts: the login service, which checks its logins, does it there.
    if (!this.upstream && weakerHash(existing.hash)) {
      const upgraded = await newHash(password);
      if (!stillCurrent()) return { ok: false, reason: LoginRejectReason.invalid };
      try {
        this.change(existing, (account) => void Object.assign(account, upgraded));
      } catch {
        // Kept at the older cost, as it was written: the login is good, and the next one tries again.
      }
    }
    if (existing.banned) await this.liftEndedBan(existing);
    return { ok: true, account: existing };
  }

  /**
   * Lifts a timed ban whose time has run out, as its account logs in: the ban is taken off for good
   * and `banEnded` told. One that could not be lifted (the login service out of reach) stays on the
   * account, and is lifted at its next login: it no longer keeps anyone out meanwhile.
   */
  private async liftEndedBan(account: AccountRecord): Promise<void> {
    const ban = account.ban;
    if (!ban || bannedNow(account, this.now())) return;
    try {
      await this.update(account, { banned: false });
    } catch {
      return;
    }
    this.banEnded(account, ban);
  }

  /**
   * Adds a step of moderation to an account's history on this shard, and saves it: the one way it is
   * written. The oldest go once there are more than MOST_HISTORY.
   */
  addHistory(account: AccountRecord, entry: ModerationEntry): void {
    this.change(account, (one) => {
      const history = [...(one.history ?? []), structuredClone(entry)];
      one.history = history.slice(-MOST_HISTORY);
    });
  }

  /** Makes an account on an admin's say-so. Returns what is wrong, or undefined when it was made. */
  async createAccount(username: string, password: string): Promise<string | undefined> {
    if (!USERNAME_PATTERN.test(username))
      return 'An account name is 1 to 30 letters, digits, dots, dashes or underscores.';
    const problem = passwordProblem(password);
    if (problem) return problem;
    if (this.get(username)) return 'There is already an account with that name.';
    if (this.upstream) {
      const made = await this.upstream.create(username, password);
      if ('problem' in made) return made.problem;
      this.share(made);
      return undefined;
    }
    const { made } = await this.create(username, password);
    return made ? undefined : 'There is already an account with that name.';
  }

  /** Replaces an account's password. Returns what is wrong, or undefined when it was changed. */
  async setPassword(account: AccountRecord, password: string): Promise<string | undefined> {
    const problem = passwordProblem(password);
    if (problem) return problem;
    if (this.upstream) {
      const changed = await this.upstream.setPassword(
        account.username,
        password,
        account.accountId,
      );
      if ('problem' in changed) return changed.problem;
      if (this.get(account.username) !== account) return 'The account has changed.';
      this.share(changed);
      return undefined;
    }
    const replacement = await newHash(password);
    if (this.get(account.username) !== account) return 'The account has changed.';
    this.change(account, (one) => void Object.assign(one, replacement));
    return undefined;
  }

  /** Changes what staff may change on an account: whether it is banned, its comments, tags and address restrictions. */
  async update(account: AccountRecord, changes: AccountChanges): Promise<void> {
    if (this.upstream) {
      const changed = await this.upstream.update(account.username, changes, account.accountId);
      if (this.get(account.username) !== account) throw new Error('The account has changed.');
      this.share(changed);
      return;
    }
    this.change(account, (one) => applyChanges(one, changes));
  }

  /** Forgets an account, on the login service too where there is one. Its characters are the caller's to delete first. */
  async remove(account: AccountRecord): Promise<void> {
    if (this.upstream) await this.upstream.remove(account.username, account.accountId);
    if (this.get(account.username) === account) this.forget(account.username);
  }

  /** Forgets an account here only: one the login service has deleted. Its characters are the caller's to delete first. */
  forget(username: string): AccountRecord | undefined {
    const account = this.get(username);
    if (!account) return undefined;
    this.accounts.delete(AccountStore.key(username));
    try {
      this.removed(account);
    } catch (error) {
      // Not deleted where it is kept: it is not deleted here either.
      this.accounts.set(AccountStore.key(username), account);
      throw error;
    }
    for (const [serial, on] of this.found) if (on === account) this.found.delete(serial);
    this.announce('account.deleted', account);
    return account;
  }

  /**
   * Sets the gold in an account's currency account on this shard, and saves
   * it. False, and nothing changed, for anything but a whole number of gold
   * from none to the most an account holds.
   */
  setGold(account: AccountRecord, gold: number): boolean {
    if (!Number.isSafeInteger(gold) || gold < 0 || gold > MOST_ACCOUNT_GOLD) return false;
    if ((account.gold ?? 0) === gold) return true;
    if (gold === 0) delete account.gold;
    else account.gold = gold;
    this.changed(account);
    return true;
  }

  /**
   * Sets an account's kind on this shard, and saves it: "full" (kept as no
   * kind at all) or "endless". False, and nothing changed, for any other.
   */
  setKind(account: AccountRecord, kind: AccountKind): boolean {
    if (!ACCOUNT_KINDS.includes(kind)) return false;
    if ((account.kind ?? 'full') === kind) return true;
    if (kind === 'full') delete account.kind;
    else account.kind = kind;
    this.changed(account);
    return true;
  }

  /** Notes that a character of the account is in the game on this shard now, or has just left it. */
  seen(account: AccountRecord, at = Date.now()): void {
    account.lastSeen = at;
    this.changed(account);
  }

  /**
   * Takes an account as the login service has it, keeping this shard's
   * characters, account gold, kind and last sight of it. Returns it; a new
   * one is told as made.
   */
  share(shared: SharedAccount): AccountRecord {
    const existing = this.get(shared.username);
    if (
      existing?.accountId &&
      existing.accountId === shared.accountId &&
      (existing.accountRevision ?? 0) > (shared.accountRevision ?? 0)
    )
      return existing;
    // Only what the service shares is taken from it: whatever else came with it is not this shard's to believe.
    const {
      characters: _characters,
      gold: _gold,
      kind: _kind,
      lastSeen: _lastSeen,
      history: _history,
      ...only
    } = shared as AccountRecord;
    const account: AccountRecord = {
      ...only,
      characters: existing?.characters ?? new Array<number | null>(CHARACTER_SLOTS).fill(null),
      ...(existing?.gold ? { gold: existing.gold } : {}),
      ...(existing?.kind ? { kind: existing.kind } : {}),
      ...(existing?.lastSeen !== undefined ? { lastSeen: existing.lastSeen } : {}),
      ...(existing?.history ? { history: existing.history } : {}),
    };
    // A name may differ from the service's in its capitals only: the service's is kept, and the old written over.
    if (existing) {
      if (existing.accountId && shared.accountId !== existing.accountId)
        throw new Error('The shared account identity changed before reconciliation.');
      if (existing.username !== account.username) this.removed(existing);
      // Live connections hold this record too. Keep it current as shared fields change.
      this.change(existing, (one) => {
        delete one.comments;
        delete one.tags;
        delete one.loginAddresses;
        delete one.addressRestrictions;
        delete one.ban;
        Object.assign(one, account);
      });
      return existing;
    }
    this.add(account);
    this.announce('account.created', account);
    return account;
  }

  /** Makes an account. `made` is false if another was made by the name meanwhile: that one is returned, and is not this password's. */
  private async create(
    username: string,
    password: string,
  ): Promise<{ account: AccountRecord; made: boolean }> {
    const { salt, hash } = await newHash(password);
    // Another login for the same new name may have finished while we hashed.
    const raced = this.get(username);
    if (raced) return { account: raced, made: false };
    const account: AccountRecord = {
      username,
      salt,
      hash,
      banned: false,
      created: new Date().toISOString(),
      characters: new Array<number | null>(CHARACTER_SLOTS).fill(null),
    };
    this.add(account);
    this.announce('account.created', account);
    return { account, made: true };
  }

  /** A new account, held and saved; not held if it could not be saved. */
  private add(account: AccountRecord): void {
    const key = AccountStore.key(account.username);
    this.accounts.set(key, account);
    const was = snapshot(account);
    try {
      this.changed(account);
    } catch (error) {
      if (this.accounts.get(key) === account) this.accounts.delete(key);
      putBack(account, was);
      throw error;
    }
  }
}
