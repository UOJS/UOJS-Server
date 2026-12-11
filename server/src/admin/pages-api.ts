import type { ServerContext } from '../network/connection.ts';
import { HttpError, type Action, type Body, type Read } from './admin-api.ts';

/**
 * The panel's and the API's help page queue beyond working a page (admin-api.ts has those):
 * the queue as the Help pages page reads it, assigning a page to a staff account, staff notes,
 * the urgent mark, the page history with its search, and the figures drawn from it. The queue
 * and its history are the help script's (scripts/game/social/help.ts), reached through the
 * "help" service it offers; the server never imports scripts.
 */

/** A line someone heard, in a speech log. */
interface Heard {
  from: number;
  name: string;
  text: string;
  at: number;
}
interface Said {
  by: string;
  text: string;
  at: number;
}
interface Spot {
  map: number;
  x: number;
  y: number;
  z: number;
}

/** A page in the queue, as the help script keeps it. */
export interface QueuedPage {
  id: number;
  sender: number;
  senderName: string;
  account: string | undefined;
  type: string;
  message: string;
  sent: number;
  at: Spot;
  handler?: { serial?: number; name: string };
  speechLog?: Heard[];
  responses: Said[];
  assigned?: { account: string; by: string; at: number };
  notes?: Said[];
  urgent?: { by: string; at: number };
  away?: number;
  firstHandled?: number;
  firstBy?: string;
}

/** A page that has left the queue, as the page history keeps it. */
export interface PastPage {
  id: number;
  sender: number;
  senderName: string;
  account: string | undefined;
  type: string;
  message: string;
  sent: number;
  at: Spot;
  ended: number;
  outcome: string;
  endedBy: string;
  handler?: string;
  assigned?: string;
  urgent: boolean;
  firstHandled?: number;
  firstBy?: string;
  responses: Said[];
  notes: Said[];
  speechLog?: Heard[];
}

/** What the help script offers, as far as these ask it. */
interface HelpService {
  pages(): QueuedPage[];
  history(): PastPage[];
  predefined(): { title: string; message: string }[];
  keepsAway(): boolean;
  assign(id: number, account: string | undefined, by: string): string | undefined;
  note(id: number, by: string, text: string): string | undefined;
  setUrgent(id: number, on: boolean, by: string): string | undefined;
}

/** The kinds of page and how a page leaves the queue, as the help script names them. */
export const PAGE_KINDS = [
  'question',
  'stuck',
  'bug',
  'suggestion',
  'account',
  'other',
  'verbal',
  'physical',
] as const;
export const PAGE_OUTCOMES = ['handled', 'answered', 'deleted', 'cancelled', 'logout'] as const;
/** The outcomes that are staff closing a page, which the time to close is measured by. */
const CLOSED_BY_STAFF = new Set(['handled', 'answered', 'deleted']);

const DAY_MS = 86_400_000;
/** The most the history read hands back at once, and the figures' longest period. */
const HISTORY_PAGE_MOST = 200;
const STATS_DAYS_MOST = 180;

const iso = (time: number | undefined): string | null =>
  time === undefined ? null : new Date(time).toISOString();
const saidView = (list: readonly Said[] | undefined) =>
  (list ?? []).map((one) => ({ ...one, at: iso(one.at) }));

/** A page of the history as the API shows it: its times as ISO times, how long it waited. */
export function pastView(past: PastPage): Record<string, unknown> {
  return {
    ...past,
    account: past.account ?? null,
    sent: iso(past.sent),
    ended: iso(past.ended),
    firstHandled: iso(past.firstHandled),
    firstBy: past.firstBy ?? null,
    handler: past.handler ?? null,
    assigned: past.assigned ?? null,
    waitedSeconds:
      past.firstHandled === undefined ? null : Math.round((past.firstHandled - past.sent) / 1000),
    openSeconds: Math.round((past.ended - past.sent) / 1000),
    responses: saidView(past.responses),
    notes: saidView(past.notes),
    speechLog: past.speechLog?.map((line) => ({ ...line, at: iso(line.at) })) ?? null,
  };
}

/** What the history is searched by: each left out matches every page. */
export interface HistoryFilter {
  /** Words in the message, an answer or a note. */
  words?: string;
  /** One page, by its number. */
  id?: number;
  /** A character, by part of their name. */
  player?: string;
  serial?: number;
  account?: string;
  /** A staff member, by part of their name: who handled, answered, noted, ended or was assigned it. */
  staff?: string;
  kind?: string;
  outcome?: string;
  /** Ended at or after, and before (real time). */
  from?: number;
  to?: number;
}

/** The pages of the history a filter matches, newest first as the history has them. */
export function searchHistory(all: readonly PastPage[], filter: HistoryFilter): PastPage[] {
  const has = (text: string | undefined, part: string): boolean =>
    text !== undefined && text.toLowerCase().includes(part);
  const words = filter.words?.trim().toLowerCase();
  const player = filter.player?.trim().toLowerCase();
  const account = filter.account?.trim().toLowerCase();
  const staff = filter.staff?.trim().toLowerCase();
  return all.filter(
    (past) =>
      (!words ||
        has(past.message, words) ||
        past.responses.some((r) => has(r.text, words)) ||
        past.notes.some((n) => has(n.text, words))) &&
      (filter.id === undefined || past.id === filter.id) &&
      (!player || has(past.senderName, player)) &&
      (filter.serial === undefined || past.sender === filter.serial) &&
      (!account || past.account?.toLowerCase() === account) &&
      (!staff ||
        [past.handler, past.assigned, past.firstBy, past.endedBy].some((who) => has(who, staff)) ||
        past.responses.some((r) => has(r.by, staff)) ||
        past.notes.some((n) => has(n.by, staff))) &&
      (!filter.kind || past.type === filter.kind) &&
      (!filter.outcome || past.outcome === filter.outcome) &&
      (filter.from === undefined || past.ended >= filter.from) &&
      (filter.to === undefined || past.ended < filter.to),
  );
}

/** The value at a share (0 to 1) of a list of numbers, by the nearest rank; null for none. */
export function percentile(values: readonly number[], share: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil(share * sorted.length));
  return sorted[rank - 1]!;
}

/** Waits, in seconds: how many there were, the median and the 90th percentile. */
function waits(seconds: readonly number[]) {
  return {
    count: seconds.length,
    median: percentile(seconds, 0.5),
    p90: percentile(seconds, 0.9),
  };
}

const dayOf = (time: number): string => new Date(time).toISOString().slice(0, 10);
/** The Monday (UTC) of a day's week. */
const weekOf = (time: number): string => {
  const day = new Date(Math.floor(time / DAY_MS) * DAY_MS);
  const back = (day.getUTCDay() + 6) % 7;
  return dayOf(day.getTime() - back * DAY_MS);
};

/**
 * The figures of the help queue over the last `days` days to `now`: pages sent by day and by
 * week, how they ended, the wait to first handling (handled or answered) and to closing (handled,
 * answered or deleted) as median and 90th percentile, by kind and by staff member; and the queue
 * as it stands. Times are real time in milliseconds; waits are in seconds.
 */
export function pageStats(
  history: readonly PastPage[],
  queue: readonly QueuedPage[],
  now: number,
  days: number,
) {
  const since = now - days * DAY_MS;
  // Pages that ended in the period; and every page sent in it, ended or still waiting.
  const ended = history.filter((past) => past.ended >= since && past.ended <= now);
  const sent = [
    ...history.filter((past) => past.sent >= since && past.sent <= now),
    ...queue.filter((page) => page.sent >= since && page.sent <= now),
  ];
  const toFirst = (list: readonly PastPage[]) =>
    list
      .filter((past) => past.firstHandled !== undefined)
      .map((past) => Math.round((past.firstHandled! - past.sent) / 1000));
  const toClose = (list: readonly PastPage[]) =>
    list
      .filter((past) => CLOSED_BY_STAFF.has(past.outcome))
      .map((past) => Math.round((past.ended - past.sent) / 1000));

  const perDay = new Map<string, number>();
  for (let day = 0; day < days; day++) perDay.set(dayOf(now - (days - 1 - day) * DAY_MS), 0);
  for (const page of sent) {
    const key = dayOf(page.sent);
    if (perDay.has(key)) perDay.set(key, perDay.get(key)! + 1);
  }
  const perWeek = new Map<string, number>();
  for (const [day, count] of perDay) {
    const week = weekOf(Date.parse(`${day}T00:00:00Z`));
    perWeek.set(week, (perWeek.get(week) ?? 0) + count);
  }

  const staffNames = new Set<string>();
  for (const past of ended) {
    if (past.firstBy) staffNames.add(past.firstBy);
    if (CLOSED_BY_STAFF.has(past.outcome)) staffNames.add(past.endedBy);
  }
  const oldest = queue.reduce((least, page) => Math.min(least, page.sent), Infinity);
  return {
    days,
    from: iso(since),
    to: iso(now),
    sent: sent.length,
    ended: ended.length,
    perDay: [...perDay].map(([day, pages]) => ({ day, pages })),
    perWeek: [...perWeek].map(([week, pages]) => ({ week, pages })),
    outcomes: Object.fromEntries(
      PAGE_OUTCOMES.map((outcome) => [
        outcome,
        ended.filter((past) => past.outcome === outcome).length,
      ]),
    ),
    toFirstHandling: waits(toFirst(ended)),
    toClosing: waits(toClose(ended)),
    byKind: PAGE_KINDS.map((kind) => {
      const of = ended.filter((past) => past.type === kind);
      return {
        kind,
        sent: sent.filter((page) => page.type === kind).length,
        ended: of.length,
        waiting: queue.filter((page) => page.type === kind).length,
        toFirstHandling: waits(toFirst(of)),
        toClosing: waits(toClose(of)),
      };
    }).filter((row) => row.sent > 0 || row.ended > 0 || row.waiting > 0),
    byStaff: [...staffNames]
      .sort((a, b) => a.localeCompare(b))
      .map((staff) => {
        const first = ended.filter((past) => past.firstBy === staff);
        const closed = ended.filter(
          (past) => past.endedBy === staff && CLOSED_BY_STAFF.has(past.outcome),
        );
        return {
          staff,
          firstHandled: first.length,
          closed: closed.length,
          answers: ended.reduce(
            (sum, past) => sum + past.responses.filter((r) => r.by === staff).length,
            0,
          ),
          toFirstHandling: waits(toFirst(first)),
          toClosing: waits(toClose(closed)),
        };
      }),
    queue: {
      waiting: queue.length,
      urgent: queue.filter((page) => page.urgent !== undefined).length,
      unassigned: queue.filter((page) => !page.assigned).length,
      unhandled: queue.filter((page) => !page.handler).length,
      away: queue.filter((page) => page.away !== undefined).length,
      oldestSeconds: queue.length === 0 ? null : Math.round((now - oldest) / 1000),
    },
  };
}

export function buildPagesApi(deps: { ctx: ServerContext }): {
  reads: Record<string, Read>;
  actions: Record<string, Action>;
} {
  const { ctx } = deps;
  const { world } = ctx;
  const help = (): HelpService => {
    const offered = world.services.get('help') as unknown as HelpService | undefined;
    if (!offered)
      throw new HttpError(
        409,
        'No script on this server offers "help", so there is nothing to do that with.',
      );
    return offered;
  };
  /** Who did something, as the queue names them: the account, without the staff tool's "game:". */
  const who = (admin: string): string => admin.replace(/^game:/, '');
  const pageId = (body: Body): number => {
    const id = body['id'];
    if (typeof id !== 'number' || !Number.isInteger(id) || id < 1)
      throw new HttpError(400, 'The page is a whole number: its "id".');
    return id;
  };
  const done = (problem: string | undefined, said: string): string => {
    if (problem)
      throw new HttpError(problem === 'That page has been removed.' ? 404 : 400, problem);
    return said;
  };
  const named = (id: number) =>
    help()
      .pages()
      .find((page) => page.id === id);
  const time = (query: URLSearchParams, key: string, endOfDay = false): number | undefined => {
    const raw = query.get(key)?.trim();
    if (!raw) return undefined;
    // A day alone is the whole of it: from its start, or to its end.
    const day = /^\d{4}-\d{2}-\d{2}$/.test(raw);
    const at = Date.parse(day ? `${raw}T00:00:00Z` : raw);
    if (Number.isNaN(at))
      throw new HttpError(400, `"${key}" is a day (2026-12-01) or an ISO time.`);
    return day && endOfDay ? at + DAY_MS : at;
  };
  const count = (query: URLSearchParams, key: string, least: number, most: number, or: number) => {
    const raw = query.get(key);
    if (raw === null || raw === '') return or;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < least || n > most)
      throw new HttpError(400, `"${key}" is a whole number from ${least} to ${most}.`);
    return n;
  };
  const oneOf = (query: URLSearchParams, key: string, from: readonly string[]) => {
    const raw = query.get(key)?.trim();
    if (!raw) return undefined;
    if (!from.includes(raw)) throw new HttpError(400, `"${key}" is one of ${from.join(', ')}.`);
    return raw;
  };

  const reads: Record<string, Read> = {
    '/api/pages': () => {
      const h = help();
      return {
        pages: h.pages().map((page) => ({
          ...page,
          sent: iso(page.sent),
          mapName: world.map(page.at.map).name,
          online: world.mobiles.get(page.sender)?.client !== undefined,
          waitingSeconds: Math.round((Date.now() - page.sent) / 1000),
          speechLog: page.speechLog?.map((line) => ({ ...line, at: iso(line.at) })) ?? null,
          responses: saidView(page.responses),
          notes: saidView(page.notes),
          assigned: page.assigned ? { ...page.assigned, at: iso(page.assigned.at) } : null,
          urgent: page.urgent ? { ...page.urgent, at: iso(page.urgent.at) } : null,
          away: iso(page.away),
          firstHandled: iso(page.firstHandled),
          firstBy: page.firstBy ?? null,
        })),
        predefined: h.predefined(),
        keepAway: h.keepsAway(),
        // Who a page may be assigned to: the accounts with a staff role here.
        staff: ctx.roles
          .all()
          .map((one) => ({ account: one.account, role: one.role }))
          .sort((a, b) => a.account.localeCompare(b.account)),
      };
    },
    '/api/pages/history': (_admin, query) => {
      const serial = query.get('serial');
      const id = query.get('id');
      const filter: HistoryFilter = {
        ...(id ? { id: count(query, 'id', 1, Number.MAX_SAFE_INTEGER, 0) } : {}),
        words: query.get('q') ?? undefined,
        player: query.get('player') ?? undefined,
        account: query.get('account') ?? undefined,
        staff: query.get('staff') ?? undefined,
        kind: oneOf(query, 'kind', PAGE_KINDS),
        outcome: oneOf(query, 'outcome', PAGE_OUTCOMES),
        from: time(query, 'from'),
        to: time(query, 'to', true),
        ...(serial ? { serial: count(query, 'serial', 1, 0x7fffffff, 0) } : {}),
      };
      const found = searchHistory(help().history(), filter);
      const offset = count(query, 'offset', 0, Number.MAX_SAFE_INTEGER, 0);
      const limit = count(query, 'limit', 1, HISTORY_PAGE_MOST, 50);
      return {
        total: found.length,
        offset,
        limit,
        pages: found.slice(offset, offset + limit).map(pastView),
      };
    },
    '/api/pages/stats': (_admin, query) => {
      const h = help();
      return pageStats(
        h.history(),
        h.pages(),
        Date.now(),
        count(query, 'days', 1, STATS_DAYS_MOST, 30),
      );
    },
  };

  const actions: Record<string, Action> = {
    '/api/pages/assign': {
      // Assigned to an admin is not acting on the admin: a game master hands a page up.
      accountIsRecipient: true,
      run: (body, admin) => {
        const id = pageId(body);
        const raw = body['account'];
        if (raw !== undefined && raw !== null && typeof raw !== 'string')
          throw new HttpError(400, '"account" is a staff account, or empty to unassign.');
        const account = typeof raw === 'string' && raw.trim() ? raw.trim() : undefined;
        // A page goes to an account with a staff role here, or to whoever asks (who is staff to be here at all).
        const role = account
          ? ctx.roles.all().find((one) => one.account.toLowerCase() === account.toLowerCase())
          : undefined;
        if (account && !role && account.toLowerCase() !== who(admin).toLowerCase())
          throw new HttpError(400, `${account} has no staff role on this shard.`);
        const to = role?.account ?? account;
        const page = named(id);
        const whose = page ? `${page.senderName}'s page` : 'The page';
        return done(
          help().assign(id, to, who(admin)),
          to ? `${whose} is assigned to ${to}.` : `${whose} is assigned to nobody.`,
        );
      },
    },
    '/api/pages/note': {
      run: (body, admin) => {
        const id = pageId(body);
        const text = typeof body['text'] === 'string' ? body['text'] : '';
        return done(help().note(id, who(admin), text), 'The note is added.');
      },
    },
    '/api/pages/urgent': {
      run: (body, admin) => {
        const id = pageId(body);
        if (typeof body['urgent'] !== 'boolean')
          throw new HttpError(400, '"urgent" is true or false.');
        const on = body['urgent'];
        return done(
          help().setUrgent(id, on, who(admin)),
          on ? 'The page is marked urgent.' : 'The page is no longer marked urgent.',
        );
      },
    },
  };

  return { reads, actions };
}
