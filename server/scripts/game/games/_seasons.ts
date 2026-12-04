import type { ApiAction, ApiAnswer, Engine, Shard, Store } from '@uojs/server/scripting';
import {
  declareJob,
  momentOf,
  partsOf,
  periodBounds,
  periodNumber,
  removeJob,
  scheduleOf,
} from '../schedule/_api.ts';

/**
 * The calendar of a game, for `game()` to hand it: seasons (a calendar month's standings, settled
 * as it turns, its top three named champions), weeks (a weekly challenge drawn from the week's
 * number, and its Halls let go after a while) and staff's bonus events (the game's earnings the
 * richer for a while, or a field featured). Each is kept in the game's own store, under the keys
 * it has always had: `season`, `season-<key>`, `season-champions`, `events`, `event-last`.
 */

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/** Which season: its month (year × 12 + month − 1, as the shard's calendar numbers months), and its part (0 unless staff settled one early). */
export interface SeasonOf {
  month: number;
  part: number;
}
/** A season's name: "November 2026", or "November 2026, part 2" after one settled early. */
export const seasonName = (season: SeasonOf): string =>
  `${MONTH_NAMES[((season.month % 12) + 12) % 12]} ${Math.floor(season.month / 12)}${
    season.part > 0 ? `, part ${season.part + 1}` : ''
  }`;
/** A season as a key of the store: "24322", or "24322.1" for its second part. */
export const seasonKey = (season: SeasonOf): string =>
  season.part > 0 ? `${season.month}.${season.part}` : String(season.month);
/** And back. */
export const seasonOfKey = (key: string): SeasonOf | undefined => {
  const found = /^(\d+)(?:\.(\d+))?$/.exec(key);
  return found ? { month: Number(found[1]), part: Number(found[2] ?? 0) } : undefined;
};

/** One account's part in a season: who ran last for it, its points and runs, and the game's own bests (the hottest heat). */
export interface SeasonEntry {
  serial: number;
  name: string;
  points: number;
  runs: number;
  [best: string]: number | string;
}
/** One of a season's champions. */
export type Champion = SeasonEntry & { owner: string; place: number };
/** A season settled: its top places, kept always. */
export interface SeasonSettled {
  season: string;
  name: string;
  /** When it was settled (seconds since 1970), and whether by staff before its month was out. */
  settled: number;
  early?: boolean;
  top: Champion[];
}

/** "first", "second", "third", "number 4". */
export const ordinal = (n: number): string =>
  n === 1 ? 'first' : n === 2 ? 'second' : n === 3 ? 'third' : `number ${n}`;

/** The week's draw: numbers the same for everyone, all the week, from the week's number. */
export function weekDraw(week: number): (n: number) => number {
  let seed = (week * 2654435761) >>> 0;
  return (n: number): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed % n;
  };
}

/** "×2", "×2.5": a multiplier in words. */
export const times = (multiplier: number): string =>
  `×${Number.isInteger(multiplier) ? multiplier : multiplier.toFixed(2).replace(/0$/, '')}`;

// ---- the spec ---------------------------------------------------------------------------------

export interface SeasonsSpec {
  /** What the points are, in a few words: "soul shards", "gold won". */
  points: string;
  /** The job that settles each season, by name: "<system> season" if not said. */
  job?: string;
  /** How many are named champions: 3 if not said. */
  places?: number;
  /** How many seasons' standings are kept once settled: 12 if not said. Their champions are kept always. */
  kept?: number;
  /** Between two of as many points: below nothing for the first. The fewer runs, then by name, after. */
  tie?(a: SeasonEntry, b: SeasonEntry): number;
  /** A season settled: its champions, for the game to give them their due (a title, an award). */
  crowned?(champions: readonly Champion[], season: { key: string; name: string }): void;
  /** What each champion is told: "You are first for November 2026." if not said. */
  told?(one: Champion, season: { key: string; name: string }): string;
  /** What champions are given, in the settle action's words: ", each with a title". */
  given?: string;
}

export interface WeeklySpec {
  /** The job that lets the weekly Halls of long ago go, by name: "<system> weekly" if not said. */
  job?: string;
  /** How many weeks' Halls are kept: this one and those before it. 8 if not said. */
  kept?: number;
}

export interface BonusesSpec<R> {
  /** What a bonus makes more of, in a few words: "soul shards", "renown". */
  what: string;
  /** Where it is had, in words: "the Survivors' Gate". */
  at: string;
  /** Whether what it makes more of is had in an amount, not counted ("renown is half as much again"): counted if not said. */
  amount?: boolean;
  /** The fields one may be featured on, if the game has fields of different kinds: by key and name. */
  fields?(): readonly { key: string; name: string }[];
  /** What of a run a bonus counts for: since it began, until now (or `until`), on its field kind. */
  span(run: R): { from: number; until?: number; field?: string };
  /** A bonus begun or ended: the game shows it (the run windows). */
  changed?(): void;
}

/** A bonus event staff set, as the store keeps it. */
export interface StaffEvent {
  id: number;
  kind: 'double' | 'featured';
  /** The multiplier, for a double. */
  multiplier: number;
  /** The field featured. */
  field?: string;
  /** When it begins and ends (seconds since 1970), and when it was set. */
  from: number;
  to: number;
  made: number;
  /** When staff cancelled it, if they did: before it began, it never does; while on, it ends then. */
  cancelled?: number;
  warned?: boolean;
  started?: boolean;
  ended?: boolean;
}
/** What staff's events make of a run's earnings. */
export interface Bonus {
  multiplier: number;
  featured: boolean;
}

export const EVENT_MULTIPLIER = { least: 1.5, most: 3, default: 2 } as const;
/** What a featured field's earnings are, in proportion. */
export const FEATURED_BONUS = 1.5;
/** How long before an event begins everyone is told it is coming, in seconds. */
export const EVENT_WARNING = 15 * 60;
/** How long an event may last, in hours: from half an hour to a fortnight. */
export const EVENT_HOURS = { least: 0.5, most: 336 } as const;
/** How many past events are kept, to be listed to staff. */
export const EVENTS_KEPT = 20;

const capital = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);

// ---- what the game is handed ------------------------------------------------------------------

export interface Seasons {
  /** The season a run ending now counts towards: this month's, in the part staff left it at. */
  now(at?: number): SeasonOf;
  /** Counts points to an account in the season now, with the game's bests kept as the greatest. */
  count(
    owner: string,
    who: { serial: number; name: string },
    points: number,
    bests?: Record<string, number>,
  ): void;
  /** A season's standings in order: the most points first. */
  ranked(season: SeasonOf): (SeasonEntry & { owner: string })[];
  /** Every season settled, the first first. */
  settled(): SeasonSettled[];
  /** Settles the season kept: as its month turns, or by staff (`early`). */
  settle(at: number, early: boolean): string | { error: string };
  /** When the season now ends (seconds since 1970). */
  endsAt(at?: number): number;
  /** Where an account stands in the season now, or nothing where it has not run in it. */
  standingOf(owner: string): { name: string; place: number; points: number; runs: number } | null;
  /** The season as staff see it: this one's standings, when it ends, and every season's champions, the last first. */
  read(): unknown;
  readonly action: ApiAction;
  readonly events: { 'season-settled': string };
}

export interface Weeks {
  /** The week a moment is in, by the shard's calendar. */
  at(at: number): number;
  /** The week now. */
  now(): number;
  /** A weekly Hall's key: "hall-weekly-<week>", or "hall-weekly-<variant>-<week>". */
  hall(week?: number, variant?: string): string;
  /** Lets the weekly Halls of weeks long gone go. */
  prune(week: number): void;
}

export interface Bonuses<R> {
  /** What staff's events make of a run's earnings: those on at any moment of it so far. */
  of(run: R): Bonus;
  /** The same in a few words: "Renown ×2", or nothing. */
  words(run: R): string | undefined;
  /** Those on now, each in a line for the gate. */
  lines(): string[];
  /** The fields featured now, by key. */
  featured(): string[];
  /** What an event is, in a few words. */
  named(one: StaffEvent): string;
  /** Sets an event, as staff ask. */
  schedule(order: {
    kind: string;
    multiplier?: number;
    field?: string;
    start?: string;
    hours: number;
  }): string | { error: string; status: 400 };
  /** Cancels an event: one to come never begins; one on ends now. */
  cancel(id: number): string | { error: string; status: 404 | 409 };
  /** Each second: events warned of, begun and ended at their times. */
  check(at: number): void;
  /** A run ended: what it had of events let go is let go too. */
  forget(run: R): void;
  read(): unknown;
  readonly actions: { 'schedule-event': ApiAction; 'cancel-event': ApiAction };
  readonly events: {
    'event-scheduled': string;
    'event-started': string;
    'event-ended': string;
    'event-cancelled': string;
  };
}

interface Context<R> {
  engine: Engine;
  shard: Shard;
  store: Store;
  system: string;
  title: string;
  every(seconds: number, run: () => void): void;
  untilScriptsRead(run: () => void): void;
  said(answer: ApiAnswer): ApiAnswer;
  /** Whether the game is in use: its gate stands. */
  inUse(): boolean;
  runs(): Iterable<R>;
  file: string;
}

/** A moment as the shard's clock shows it, in words: "24 December, 18:00". */
function dayAndTime(engine: Engine, at: number): string {
  const calendar = scheduleOf(engine);
  const p = calendar ? calendar.parts(at) : partsOf(at, 'UTC');
  const two = (n: number) => String(n).padStart(2, '0');
  return `${p.day} ${MONTH_NAMES[p.month - 1]}, ${two(p.hour)}:${two(p.minute)}`;
}

export function seasonsOf<R>(ctx: Context<R>, spec: SeasonsSpec | undefined): Seasons {
  const { engine, shard, store } = ctx;
  const places = spec?.places ?? 3;
  const keptSeasons = spec?.kept ?? 12;
  const job = spec?.job ?? `${ctx.system} season`;

  const monthAt = (at: number): number =>
    scheduleOf(engine)?.period('month', at) ?? periodNumber('month', at);
  const monthStart = (month: number): number => {
    const year = Math.floor(month / 12);
    const of = (month % 12) + 1;
    return scheduleOf(engine)?.moment(year, of, 1) ?? momentOf('UTC', year, of, 1);
  };
  const monthEnd = (at: number): number =>
    scheduleOf(engine)?.bounds('month', at).to ?? periodBounds('month', at).to;

  /**
   * The season last begun, as kept: the one under way, or one whose month is out and which waits
   * to be settled (the server down as its month turned, or the schedule system off). Nothing
   * before the first run of all.
   */
  const seasonKept = (): SeasonOf | undefined => store.get<SeasonOf>('season');
  function now(at = engine.wallClock()): SeasonOf {
    const month = monthAt(at);
    const kept = seasonKept();
    return kept && kept.month === month ? { ...kept } : { month, part: 0 };
  }
  const standingsKey = (season: SeasonOf): string => `season-${seasonKey(season)}`;
  const standingsOf = (season: SeasonOf): Record<string, SeasonEntry> =>
    store.get<Record<string, SeasonEntry>>(standingsKey(season)) ?? {};
  const ranked = (season: SeasonOf): (SeasonEntry & { owner: string })[] =>
    Object.entries(standingsOf(season))
      .map(([owner, entry]) => ({ owner, ...entry }))
      .sort(
        (a, b) =>
          b.points - a.points ||
          (spec?.tie?.(a, b) ?? 0) ||
          a.runs - b.runs ||
          a.name.localeCompare(b.name),
      );
  const settled = (): SeasonSettled[] => store.get<SeasonSettled[]>('season-champions') ?? [];

  function count(
    owner: string,
    who: { serial: number; name: string },
    points: number,
    bests: Record<string, number> = {},
  ): void {
    const season = now();
    if (!seasonKept()) store.set('season', season);
    const all = standingsOf(season);
    const had = all[owner];
    all[owner] = {
      serial: who.serial,
      name: who.name,
      points: (had?.points ?? 0) + points,
      runs: (had?.runs ?? 0) + 1,
      ...Object.fromEntries(
        Object.entries(bests).map(([key, n]) => [key, Math.max(Number(had?.[key] ?? 0), n)]),
      ),
    };
    store.set(standingsKey(season), all);
  }

  /**
   * Settles the season kept: its top places are its champions (the game gives them their due),
   * the new season is told to everyone, and the season after it begins. As its month turns
   * (`early` false), only once its month is out; by staff (`early`), at once, the rest of the
   * month a season of its own. Settled once only.
   */
  function settle(at: number, early: boolean): string | { error: string } {
    const month = monthAt(at);
    const kept = seasonKept() ?? (early ? { month, part: 0 } : undefined);
    if (!kept) {
      store.set('season', { month, part: 0 });
      return { error: 'No season has begun yet.' };
    }
    if (!early && kept.month >= month)
      return { error: `The season of ${seasonName(kept)} is not over yet.` };
    const standings = ranked(kept);
    const top: Champion[] = standings
      .filter((entry) => entry.points > 0)
      .slice(0, places)
      .map((entry, i) => ({ ...entry, place: i + 1 }));
    const key = seasonKey(kept);
    const named = { key, name: seasonName(kept) };
    spec?.crowned?.(top, named);
    store.set('season-champions', [
      ...settled(),
      { season: key, name: named.name, settled: at, ...(early ? { early: true } : {}), top },
    ]);
    const next: SeasonOf =
      early && kept.month === month ? { month, part: kept.part + 1 } : { month, part: 0 };
    store.set('season', next);
    // The standings of seasons long settled let go; their champions are kept always.
    for (const one of store.keys()) {
      const of = one.startsWith('season-') ? seasonOfKey(one.slice('season-'.length)) : undefined;
      if (of && of.month <= month - keptSeasons) store.delete(one);
    }
    const list = top.map((one) => `${one.name} (${one.points.toLocaleString('en-US')} points)`);
    // Told to all where the game is in use: its gate stands, or someone ran that season.
    if (ctx.inUse() || standings.length > 0)
      shard.broadcast(
        `A new season of ${ctx.title} begins: ${seasonName(next)}.${
          list.length > 0 ? ` The champions of ${named.name}: ${list.join(', ')}.` : ''
        }`,
        0x0501,
      );
    for (const one of top)
      shard
        .being(one.serial)
        ?.tell(spec?.told?.(one, named) ?? `You are ${ordinal(one.place)} for ${named.name}.`);
    shard.emit('season-settled', {
      season: key,
      name: named.name,
      early,
      champions: top.map((one) => ({
        place: one.place,
        serial: one.serial,
        name: one.name,
        account: one.owner,
        points: one.points,
        runs: one.runs,
      })),
      next: seasonKey(next),
    });
    return top.length > 0
      ? `The season of ${named.name} is settled: ${top.map((one) => `${one.place}. ${one.name}`).join(', ')}. ${seasonName(next)} begins.`
      : `The season of ${named.name} is settled, with nobody among its points. ${seasonName(next)} begins.`;
  }

  if (spec) {
    // As each month begins, the season before it settled: once, even where the month turned while the server was down.
    declareJob({
      name: job,
      title: `${ctx.title}: the season settled, and its champions named`,
      rule: { every: 'month', day: 1 },
      catchUp: 'once',
      // Last done as the season kept began: a turn missed before the job was first named is still settled.
      since: () => {
        const kept = seasonKept();
        return kept ? monthStart(kept.month) : undefined;
      },
      run: ({ at }) => void settle(at, false),
      file: ctx.file,
    });
    ctx.untilScriptsRead(() => void removeJob(job));
    // Where the shard's schedule system is off (its job not done), the season settled as its month turns, here.
    ctx.every(1, () => {
      if (scheduleOf(engine)) return;
      const kept = seasonKept();
      if (kept && kept.month < monthAt(engine.wallClock()))
        engine.attempt(`${ctx.system} season`, () => settle(engine.wallClock(), false));
    });
  }

  function standingOf(owner: string) {
    const season = now();
    const list = ranked(season);
    const at = list.findIndex((one) => one.owner === owner);
    return at < 0
      ? null
      : { name: seasonName(season), place: at + 1, points: list[at]!.points, runs: list[at]!.runs };
  }

  function read() {
    const at = engine.wallClock();
    const season = now(at);
    return {
      season: {
        key: seasonKey(season),
        name: seasonName(season),
        endsAt: monthEnd(at),
        left: Math.max(0, Math.round(monthEnd(at) - at)),
      },
      standings: ranked(season)
        .slice(0, 20)
        .map(({ owner, serial, name, points, runs, ...bests }, i) => ({
          place: i + 1,
          account: owner,
          serial,
          name,
          points,
          runs,
          ...bests,
        })),
      champions: [...settled()].reverse().map((one) => ({
        season: one.season,
        name: one.name,
        settled: one.settled,
        early: one.early === true,
        top: one.top.map((entry) => ({
          place: entry.place,
          account: entry.owner,
          serial: entry.serial,
          name: entry.name,
          points: entry.points,
          runs: entry.runs,
        })),
      })),
    };
  }

  const placesWords = places === 3 ? 'three' : String(places);
  return {
    now,
    count,
    ranked,
    settled,
    settle,
    endsAt: (at = engine.wallClock()) => monthEnd(at),
    standingOf,
    read,
    action: {
      label: 'Settle the season now',
      summary: `Settles the season as it stands, before its month is out: its top ${placesWords} by points are its champions${spec?.given ?? ''}, and everyone is told. The rest of the month is a season of its own.`,
      access: 'admin',
      confirm: `This season's top ${placesWords} are named its champions now, and its points begin again from nothing for the rest of the month.`,
      run: () => ctx.said(settle(engine.wallClock(), true)),
    },
    events: {
      'season-settled': `A season was settled, as its month turned or by staff (\`season\`, its key; \`name\`; whether \`early\`, by staff before its month was out; \`champions\`, each \`place\`, \`serial\`, \`name\`, \`account\`, \`points\` and \`runs\`; the \`next\` season begun).`,
    },
  };
}

export function weeksOf<R>(ctx: Context<R>, spec: WeeklySpec | undefined): Weeks {
  const { engine, store } = ctx;
  const kept = spec?.kept ?? 8;
  const job = spec?.job ?? `${ctx.system} weekly`;
  const at = (moment: number): number =>
    scheduleOf(engine)?.period('week', moment) ?? periodNumber('week', moment);
  const now = (): number => at(engine.wallClock());
  /** Lets go the weekly Halls of weeks before the last few, as of a week. */
  function prune(week: number): void {
    for (const key of store.keys()) {
      const of = /hall-weekly-(?:[a-z]+-)?(-?\d+)$/.exec(key)?.[1];
      if (of !== undefined && Number(of) <= week - kept) store.delete(key);
    }
  }
  if (spec) {
    // Each week as it begins: the weekly challenge's Halls of long ago let go, keeping the last few.
    declareJob({
      name: job,
      title: `${ctx.title}: the weekly challenge's old Halls let go`,
      rule: () => ({ every: 'week', on: scheduleOf(engine)?.weekStart() ?? 'monday' }),
      run: ({ at: moment }) => prune(at(moment)),
      file: ctx.file,
    });
    ctx.untilScriptsRead(() => void removeJob(job));
  }
  return {
    at,
    now,
    hall: (week = now(), variant) =>
      variant ? `hall-weekly-${variant}-${week}` : `hall-weekly-${week}`,
    prune,
  };
}

export function bonusesOf<R>(ctx: Context<R>, spec: BonusesSpec<R> | undefined): Bonuses<R> {
  const { engine, shard, store } = ctx;
  const what = spec?.what ?? 'rewards';
  const where = spec?.at ?? 'the gate';
  /** "half as many again", or "half as much again" of an amount. */
  const half = spec?.amount ? 'half as much again' : 'half as many again';
  const are = spec?.amount ? 'is' : 'are';
  const fields = (): readonly { key: string; name: string }[] => spec?.fields?.() ?? [];
  const fieldName = (key: string | undefined): string =>
    fields().find((one) => one.key === key)?.name ?? key ?? 'A field';
  const KINDS = {
    double: { option: `double ${what}` },
    featured: { option: 'a featured field' },
  } as const;
  const kinds = (): ('double' | 'featured')[] =>
    fields().length > 0 ? ['double', 'featured'] : ['double'];
  /** What a run had of events since let go: kept while it runs. */
  const past = new Map<R, Bonus>();
  const when = (at: number): string => dayAndTime(engine, at);

  const eventsKept = (): StaffEvent[] => store.get<StaffEvent[]>('events') ?? [];
  /** When an event ends: at its end, or as staff cancelled it, if that was sooner. */
  const endOf = (one: StaffEvent): number =>
    one.cancelled !== undefined ? Math.min(one.to, one.cancelled) : one.to;
  /** Whether an event is on at any moment between two. */
  const onBetween = (one: StaffEvent, from: number, to: number): boolean =>
    one.from < endOf(one) && one.from <= to && endOf(one) > from;
  const onNow = (at = engine.wallClock()): StaffEvent[] =>
    eventsKept().filter((one) => onBetween(one, at, at));
  /** What an event is, in a few words: "Double soul shards", "Soul shards ×2.5", "The Desert featured". */
  const named = (one: StaffEvent): string =>
    one.kind === 'featured'
      ? `${fieldName(one.field)} featured`
      : one.multiplier === 2
        ? `Double ${what}`
        : `${capital(what)} ${times(one.multiplier)}`;
  /** What the gate's banner says of one on now. */
  const line = (one: StaffEvent): string =>
    one.kind === 'featured'
      ? `${fieldName(one.field)} is featured, its ${what} ${half}, until ${when(endOf(one))}.`
      : `${named(one)} on every field until ${when(endOf(one))}.`;
  /** And as everyone is told it, in the game. */
  const told = (one: StaffEvent): string =>
    one.kind === 'featured'
      ? `${fieldName(one.field)} is featured at ${where}: its ${what} ${are} ${half}`
      : `${named(one)} at ${where}, on every field`;

  /**
   * What staff's events make of a run's earnings: those on at any moment of it so far. Of
   * doubles, the greatest multiplier on (they do not stack); a featured field's half again on
   * top, on that field alone.
   */
  function of(run: R, events = eventsKept()): Bonus {
    const bonus = { ...(past.get(run) ?? { multiplier: 1, featured: false }) };
    if (!spec) return bonus;
    const { from, until = engine.wallClock(), field } = spec.span(run);
    for (const event of events) {
      if (!onBetween(event, from, until)) continue;
      if (event.kind === 'double') bonus.multiplier = Math.max(bonus.multiplier, event.multiplier);
      else if (field !== undefined && event.field === field) bonus.featured = true;
    }
    return bonus;
  }
  const words = (run: R): string | undefined => {
    const { multiplier, featured } = of(run);
    const all = multiplier * (featured ? FEATURED_BONUS : 1);
    return all > 1 ? `${capital(what)} ${times(all)}` : undefined;
  };

  const view = (one: StaffEvent, at: number) => ({
    id: one.id,
    kind: KINDS[one.kind].option,
    words: named(one),
    multiplier: one.kind === 'double' ? one.multiplier : FEATURED_BONUS,
    field: one.field ?? null,
    from: one.from,
    to: endOf(one),
    shown: `${when(one.from)} to ${when(endOf(one))}`,
    state:
      one.cancelled !== undefined && !one.started
        ? 'cancelled'
        : at < one.from
          ? 'to come'
          : at < endOf(one)
            ? 'on'
            : 'past',
    cancelled: one.cancelled ?? null,
  });

  /** Keeps the events, letting go the oldest of those over past the last few. */
  function keep(list: StaffEvent[]): void {
    const over = list.filter((one) => one.ended).sort((a, b) => endOf(b) - endOf(a));
    const pruned = over.slice(EVENTS_KEPT);
    if (pruned.length > 0) for (const run of ctx.runs()) past.set(run, of(run, pruned));
    const gone = new Set(pruned.map((one) => one.id));
    store.set(
      'events',
      list.filter((one) => !gone.has(one.id)),
    );
  }
  /** An event over: said to all, and raised. */
  function ended(one: StaffEvent, cancelled: boolean): void {
    shard.broadcast(
      cancelled
        ? `${named(one)} at ${where} is ended early by the staff.`
        : `${named(one)} at ${where} is over.`,
      0x0501,
    );
    shard.emit('event-ended', {
      id: one.id,
      kind: KINDS[one.kind].option,
      field: one.field ?? null,
      cancelled,
    });
    spec?.changed?.();
  }
  /** "2 hours", "an hour and a half", "3 days". */
  const hoursWords = (seconds: number): string => {
    const hours = seconds / 3600;
    if (hours >= 48 && Number.isInteger(hours / 24)) return `${hours / 24} days`;
    if (hours === 1) return 'an hour';
    if (hours === 0.5) return 'half an hour';
    return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} hours`;
  };

  /**
   * Each second: an event coming within the quarter hour is told of once, one whose time has come
   * begins (said to all), and one whose end has come ends (said to all). One that came and went
   * while the server was down is let pass, unsaid.
   */
  function check(at: number): void {
    const list = eventsKept();
    let changed = false;
    for (const one of list) {
      if (one.ended) continue;
      const end = endOf(one);
      if (!one.started) {
        if (at >= end) {
          one.ended = true;
          changed = true;
          continue;
        }
        if (at >= one.from) {
          one.started = true;
          changed = true;
          shard.broadcast(`${told(one)}, until ${when(end)}.`, 0x0501);
          shard.emit('event-started', {
            id: one.id,
            kind: KINDS[one.kind].option,
            multiplier: one.kind === 'double' ? one.multiplier : FEATURED_BONUS,
            field: one.field ?? null,
            from: one.from,
            to: end,
          });
          spec?.changed?.();
        } else if (!one.warned && at >= one.from - EVENT_WARNING) {
          one.warned = true;
          changed = true;
          const minutes = Math.max(1, Math.round((one.from - at) / 60));
          shard.broadcast(
            `In ${minutes} minute${minutes === 1 ? '' : 's'}: ${told(one).replace(/^[A-Z]/, (c) => c.toLowerCase())}, for ${hoursWords(end - one.from)}.`,
            0x0501,
          );
        }
      }
      if (one.started && !one.ended && at >= end) {
        one.ended = true;
        changed = true;
        ended(one, false);
      }
    }
    if (changed) keep(list);
  }

  /** A moment written by staff: "now", or a date and time by the shard's clock ("2026-12-24 18:00"). */
  function momentWritten(written: string | undefined, at: number): number | undefined {
    const said = (written ?? '').trim().toLowerCase();
    if (said === '' || said === 'now') return at;
    const found = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ t](\d{1,2}):(\d{2}))?$/.exec(said);
    if (!found) return undefined;
    const [year, month, day, hour, minute] = found.slice(1).map((n) => Number(n ?? 0)) as [
      number,
      number,
      number,
      number,
      number,
    ];
    if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59)
      return undefined;
    return (
      scheduleOf(engine)?.moment(year, month, day, hour, minute) ??
      momentOf('UTC', year, month, day, hour, minute)
    );
  }

  function schedule(order: {
    kind: string;
    multiplier?: number;
    field?: string;
    start?: string;
    hours: number;
  }): string | { error: string; status: 400 } {
    const at = engine.wallClock();
    const kind = kinds().find((one) => KINDS[one].option === order.kind || one === order.kind);
    if (!kind) return { error: `There is no event called ${order.kind}.`, status: 400 };
    const multiplier =
      kind === 'double' ? (order.multiplier ?? EVENT_MULTIPLIER.default) : FEATURED_BONUS;
    if (
      kind === 'double' &&
      (multiplier < EVENT_MULTIPLIER.least || multiplier > EVENT_MULTIPLIER.most)
    )
      return {
        error: `The multiplier is from ${EVENT_MULTIPLIER.least} to ${EVENT_MULTIPLIER.most}.`,
        status: 400,
      };
    const field = fields().find((one) => one.key === order.field);
    if (kind === 'featured' && !field)
      return { error: 'Say which field is featured.', status: 400 };
    const from = momentWritten(order.start, at);
    if (from === undefined)
      return {
        error:
          'Say when it begins: now, or a date and time by the shard’s clock, as 2026-12-24 18:00.',
        status: 400,
      };
    if (from < at - 60)
      return { error: `${when(from)} has gone by: say now, or a time to come.`, status: 400 };
    const hours = order.hours;
    if (!(hours >= EVENT_HOURS.least && hours <= EVENT_HOURS.most))
      return {
        error: `It lasts from ${EVENT_HOURS.least} to ${EVENT_HOURS.most} hours.`,
        status: 400,
      };
    const list = eventsKept();
    const id = Math.max(0, store.get<number>('event-last') ?? 0, ...list.map((one) => one.id)) + 1;
    store.set('event-last', id);
    const one: StaffEvent = {
      id,
      kind,
      multiplier,
      ...(kind === 'featured' && field ? { field: field.key } : {}),
      from: Math.max(from, at),
      to: Math.max(from, at) + Math.round(hours * 3600),
      made: at,
    };
    keep([...list, one]);
    shard.emit('event-scheduled', {
      id,
      kind: KINDS[kind].option,
      multiplier,
      field: one.field ?? null,
      from: one.from,
      to: one.to,
    });
    // One begun now is said at once; one to come, as its time comes.
    check(at);
    return `${named(one)}, from ${when(one.from)} to ${when(one.to)} (event ${id}).`;
  }

  function cancel(id: number): string | { error: string; status: 404 | 409 } {
    const at = engine.wallClock();
    const list = eventsKept();
    const one = list.find((e) => e.id === id);
    if (!one) return { error: `There is no event ${id}.`, status: 404 };
    if (one.ended) return { error: `Event ${id} is over already.`, status: 409 };
    one.cancelled = at;
    one.ended = true;
    if (one.started) ended(one, true);
    else
      shard.emit('event-cancelled', { id, kind: KINDS[one.kind].option, field: one.field ?? null });
    keep(list);
    return one.started
      ? `${named(one)} is ended now.`
      : `${named(one)} is cancelled: it will not begin.`;
  }

  function read() {
    const at = engine.wallClock();
    const all = eventsKept().map((one) => view(one, at));
    return {
      now: at,
      on: all.filter((one) => one.state === 'on'),
      coming: all.filter((one) => one.state === 'to come').sort((a, b) => a.from - b.from),
      past: all
        .filter((one) => one.state === 'past' || one.state === 'cancelled')
        .sort((a, b) => b.to - a.to),
    };
  }

  if (spec)
    ctx.every(1, () => engine.attempt(`${ctx.system} events`, () => check(engine.wallClock())));

  const featuring = fields().length > 0;
  return {
    of,
    words,
    lines: () => onNow().map(line),
    featured: () =>
      onNow().flatMap((one) => (one.kind === 'featured' && one.field ? [one.field] : [])),
    named,
    schedule,
    cancel,
    check,
    forget: (run) => void past.delete(run),
    read,
    actions: {
      'schedule-event': {
        label: 'Set a bonus event',
        summary: `Sets a bonus event, now or at a time to come by the shard's clock, for so many hours: double ${what} (or a multiplier from ${EVENT_MULTIPLIER.least} to ${EVENT_MULTIPLIER.most})${featuring ? `, or a featured field (its ${what} ${half}, shown first at the gate)` : ''}. Everyone is told a quarter of an hour before, as it begins and as it ends.`,
        params: {
          kind: { label: 'Kind', type: 'choice', options: kinds().map((one) => KINDS[one].option) },
          multiplier: {
            label: `Multiplier (double ${what})`,
            help: `From ${EVENT_MULTIPLIER.least} to ${EVENT_MULTIPLIER.most}; ${EVENT_MULTIPLIER.default} if not said.`,
            type: 'number',
            min: EVENT_MULTIPLIER.least,
            max: EVENT_MULTIPLIER.most,
            step: 0.25,
            optional: true,
          },
          ...(featuring
            ? {
                field: {
                  label: 'Field (a featured field)',
                  type: 'choice' as const,
                  options: fields().map((one) => one.key),
                  optional: true,
                },
              }
            : {}),
          start: {
            label: 'Begins',
            help: "now, or a date and time by the shard's clock: 2026-12-24 18:00",
            type: 'text',
            maxLength: 20,
            optional: true,
          },
          hours: {
            label: 'Hours',
            type: 'number',
            min: EVENT_HOURS.least,
            max: EVENT_HOURS.most,
            step: 0.5,
          },
        },
        run: ({ kind, multiplier, field, start, hours }) =>
          ctx.said(
            schedule({
              kind: String(kind),
              ...(multiplier !== undefined ? { multiplier: Number(multiplier) } : {}),
              ...(field !== undefined ? { field: String(field) } : {}),
              ...(start !== undefined ? { start: String(start) } : {}),
              hours: Number(hours),
            }),
          ),
      },
      'cancel-event': {
        label: 'Cancel a bonus event',
        summary: 'Cancels a bonus event by its number: one to come never begins; one on ends now.',
        confirm: 'Everyone is told if it was on.',
        params: { id: { label: 'Event', type: 'number', min: 1 } },
        run: ({ id }) => ctx.said(cancel(Number(id))),
      },
    },
    events: {
      'event-scheduled':
        'Staff set a bonus event (`id`, `kind`, `multiplier`, `field`, `from`, `to`: seconds since 1970).',
      'event-started': 'A bonus event began (`id`, `kind`, `multiplier`, `field`, `from`, `to`).',
      'event-ended':
        'A bonus event ended, at its time or cancelled by staff while on (`id`, `kind`, `field`, `cancelled`).',
      'event-cancelled': 'Staff cancelled a bonus event before it began (`id`, `kind`, `field`).',
    },
  };
}
