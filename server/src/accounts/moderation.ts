import type { EventBus, GameEvent } from '../events.ts';
import {
  bannedNow,
  type AccountBan,
  type AccountRecord,
  type AccountStore,
  type ModerationEntry,
  type ModerationStep,
} from './account-store.ts';
import { addressMatches } from './security.ts';

/**
 * Moderation: timed bans with their reasons, and each account's history of what staff have done
 * to it and its characters.
 *
 * A ban is made and lifted here, whichever way it is asked for (a command, the panel, the API), and
 * announced as "account.banned" and "account.unbanned". The history is written from the events
 * every step of moderation already announces, so a step is written down whether it came from the
 * game, the panel or the API, and nothing that moderates need know of the history:
 *
 * - jail.jailed, jail.released: jail, release;
 * - staff.squelched, staff.unsquelched, staff.frozen, staff.unfrozen, staff.kicked, staff.warned;
 * - help.paging: paging-off, paging-on (stopped from paging staff, or let again);
 * - account.banned, account.unbanned;
 * - firewall.added: on every account that has logged in from an address the entry covers;
 * - account.changed with `what: comments` and `added`: a note.
 *
 * Each is written through AccountStore.addHistory, on this shard.
 */

/** The units a ban's length is given in: minutes, hours, days and weeks. */
const UNITS: Readonly<Record<string, number>> = {
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
  w: 7 * 86_400_000,
};

/** The longest a timed ban may be: ten years. Longer is for good. */
export const LONGEST_BAN_MS = 3650 * 86_400_000;

/**
 * A length of time as staff type it: a whole number and a unit, as 30m, 12h, 7d or 2w (minutes,
 * hours, days, weeks), in milliseconds. Undefined if it is not one, or is none, or is past ten years.
 */
export function parseDuration(text: string): number | undefined {
  const found = /^(\d{1,6})\s*([mhdw])$/i.exec(text.trim());
  if (!found) return undefined;
  const ms = Number(found[1]) * UNITS[found[2]!.toLowerCase()]!;
  return ms > 0 && ms <= LONGEST_BAN_MS ? ms : undefined;
}

/** A length of time in words: "30 minutes", "12 hours", "7 days", "2 weeks". */
export function durationWords(ms: number): string {
  const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
  if (ms % UNITS['w']! === 0) return plural(ms / UNITS['w']!, 'week');
  if (ms % UNITS['d']! === 0) return plural(ms / UNITS['d']!, 'day');
  if (ms % UNITS['h']! === 0) return plural(ms / UNITS['h']!, 'hour');
  return plural(Math.max(1, Math.round(ms / UNITS['m']!)), 'minute');
}

/** A moment as players and staff read it, on the shard's clock in UTC: "5 Dec 2026, 14:30 UTC". */
export function momentWords(iso: string): string {
  const at = new Date(iso);
  const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const two = (n: number) => String(n).padStart(2, '0');
  return `${at.getUTCDate()} ${months[at.getUTCMonth()]} ${at.getUTCFullYear()}, ${two(at.getUTCHours())}:${two(at.getUTCMinutes())} UTC`;
}

/** What a ban says of itself to whoever it keeps out: for good or until when, and why. */
export function banWords(ban: AccountBan | undefined): string {
  const until = ban?.until ? `until ${momentWords(ban.until)}` : 'for good';
  return `Your account is banned ${until}.${ban?.reason ? ` Reason: ${ban.reason}` : ''}`;
}

/** Words of a step, as the history shows it. */
export const STEP_WORDS: Readonly<Record<ModerationStep, string>> = {
  jail: 'Jailed',
  release: 'Released from jail',
  squelch: 'Squelched',
  unsquelch: 'Unsquelched',
  freeze: 'Frozen',
  unfreeze: 'Unfrozen',
  kick: 'Disconnected',
  ban: 'Banned',
  unban: 'Ban lifted',
  warn: 'Warned',
  'paging-off': 'Stopped from paging',
  'paging-on': 'Let page again',
  firewall: 'Address firewalled',
  note: 'Note',
};

/** An account another shares an address with: its name, the addresses, and whether it is banned now. */
export interface LinkedAccount {
  account: string;
  addresses: string[];
  banned: boolean;
}

/** How a ban is asked for: by whom, why, and until when (milliseconds since 1970; none is for good). */
export interface BanAsked {
  by: string;
  reason?: string;
  until?: number;
}

/** The events of steps done to a character, and the step each is. */
const CHARACTER_STEPS: Readonly<Record<string, ModerationStep>> = {
  'jail.jailed': 'jail',
  'jail.released': 'release',
  'staff.squelched': 'squelch',
  'staff.unsquelched': 'unsquelch',
  'staff.frozen': 'freeze',
  'staff.unfrozen': 'unfreeze',
  'staff.kicked': 'kick',
  'staff.warned': 'warn',
};

const words = (value: unknown, most = 300): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value.trim().slice(0, most) : undefined;

/** A reason as staff give it: its words without control characters, at most 300 letters; undefined if none. */
export function cleanReason(value: unknown): string | undefined {
  return words(typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ') : value);
}

export class Moderation {
  private readonly accounts: AccountStore;
  private readonly events: EventBus;
  private readonly accountOf: (serial: number) => AccountRecord | undefined;
  private readonly closeSession: (username: string, told?: string) => void;

  constructor(deps: {
    accounts: AccountStore;
    events: EventBus;
    /** Puts the account's player out of the game, if one is in it: told something first, if `told` says what. */
    closeSession: (username: string, told?: string) => void;
  }) {
    this.accounts = deps.accounts;
    this.events = deps.events;
    this.closeSession = deps.closeSession;
    this.accountOf = (serial) =>
      [...this.accounts.all()].find((account) => account.characters.includes(serial));
    // A timed ban found run out as its account logged in is lifted, and told as any other lifting.
    this.accounts.banEnded = (account, ban) =>
      this.events.emit('account.unbanned', {
        account: account.username,
        by: 'the server',
        expired: true,
        reason: `The ban ${ban.until ? `ran out ${momentWords(ban.until)}` : 'ran out'}.`,
      });
    this.events.subscribe((event) => this.heard(event));
  }

  /**
   * Bans an account: for good, or until a time to come. The ban is kept with who made it, when and
   * why; its player is put out of the game. On a shard that shares its accounts it is made on the
   * login service, for every shard, and throws if the service cannot be reached.
   */
  async ban(account: AccountRecord, asked: BanAsked): Promise<AccountBan> {
    const now = this.accounts.now();
    if (asked.until !== undefined && !(asked.until > now))
      throw new Error('A ban ends after it is made.');
    const reason = cleanReason(asked.reason);
    const ban: AccountBan = {
      by: asked.by,
      at: new Date(now).toISOString(),
      ...(reason ? { reason } : {}),
      ...(asked.until !== undefined ? { until: new Date(asked.until).toISOString() } : {}),
    };
    await this.accounts.update(account, { banned: true, ban });
    this.closeSession(account.username, banWords(ban));
    this.events.emit('account.banned', {
      account: account.username,
      by: ban.by,
      ...(ban.reason ? { reason: ban.reason } : {}),
      until: ban.until ?? null,
    });
    return ban;
  }

  /** Lifts an account's ban. False if it was not banned (or its timed ban had run out, which is then cleared). */
  async unban(account: AccountRecord, by: string, reason?: string): Promise<boolean> {
    if (!account.banned) return false;
    const was = bannedNow(account, this.accounts.now());
    await this.accounts.update(account, { banned: false });
    if (!was) return false;
    const why = cleanReason(reason);
    this.events.emit('account.unbanned', {
      account: account.username,
      by,
      ...(why ? { reason: why } : {}),
    });
    return true;
  }

  /** An account's history of moderation, oldest first. */
  history(account: AccountRecord): readonly ModerationEntry[] {
    return account.history ?? [];
  }

  /** How many times an account has been warned. */
  warnings(account: AccountRecord): number {
    return (account.history ?? []).filter((entry) => entry.what === 'warn').length;
  }

  /** The other accounts that have logged in from an address this one has, most shared first. */
  linked(account: AccountRecord): LinkedAccount[] {
    const mine = new Set(account.loginAddresses ?? []);
    if (mine.size === 0) return [];
    const now = this.accounts.now();
    const found: LinkedAccount[] = [];
    for (const other of this.accounts.all()) {
      if (other === account) continue;
      const shared = (other.loginAddresses ?? []).filter((address) => mine.has(address));
      if (shared.length > 0)
        found.push({
          account: other.username,
          addresses: shared,
          banned: bannedNow(other, now),
        });
    }
    return found.sort(
      (a, b) => b.addresses.length - a.addresses.length || a.account.localeCompare(b.account),
    );
  }

  /** Writes a step on an account's history. Not for steps that are announced: those are written as they are heard. */
  record(account: AccountRecord, entry: Omit<ModerationEntry, 'at'> & { at?: string }): void {
    this.accounts.addHistory(account, {
      ...entry,
      at: entry.at ?? new Date(this.accounts.now()).toISOString(),
    });
  }

  /** An event heard: written on the history of the account it was done to, if it is a step of moderation. */
  private heard(event: GameEvent): void {
    const data = event.data;
    const by = words(data['by'], 60) ?? 'unknown';
    const reason = cleanReason(data['reason']);
    const at = event.time;
    const step = CHARACTER_STEPS[event.type];
    if (step !== undefined || event.type === 'help.paging') {
      const serial = typeof data['serial'] === 'number' ? data['serial'] : undefined;
      const named = words(data['account'], 60);
      const account =
        (named ? this.accounts.get(named) : undefined) ??
        (serial !== undefined ? this.accountOf(serial) : undefined);
      if (!account) return;
      const what: ModerationStep =
        step ?? (data['squelched'] === true ? 'paging-off' : 'paging-on');
      this.record(account, {
        what,
        by,
        at,
        ...(reason ? { reason } : {}),
        ...(serial !== undefined
          ? { character: { serial, name: words(data['name'], 60) ?? String(serial) } }
          : {}),
      });
      return;
    }
    if (event.type === 'account.banned' || event.type === 'account.unbanned') {
      const account = this.accounts.get(String(data['account'] ?? ''));
      if (!account) return;
      const until = typeof data['until'] === 'string' ? data['until'] : undefined;
      this.record(account, {
        what: event.type === 'account.banned' ? 'ban' : 'unban',
        by,
        at,
        ...(reason ? { reason } : {}),
        ...(until ? { until } : {}),
      });
      return;
    }
    if (event.type === 'firewall.added') {
      const entry = words(data['entry'], 64);
      if (!entry) return;
      const note = cleanReason(data['note']);
      for (const account of [...this.accounts.all()]) {
        if (!(account.loginAddresses ?? []).some((address) => addressMatches(entry, address)))
          continue;
        this.record(account, {
          what: 'firewall',
          by,
          at,
          entry,
          ...(note ? { reason: note } : {}),
        });
      }
      return;
    }
    if (event.type === 'account.changed' && data['what'] === 'comments') {
      const added = words(
        typeof data['added'] === 'string'
          ? data['added'].replace(/[\u0000-\u001f\u007f]/g, ' ')
          : '',
        1000,
      );
      const account = this.accounts.get(String(data['account'] ?? ''));
      if (added && account) this.record(account, { what: 'note', by, at, reason: added });
    }
  }
}
