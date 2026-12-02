/**
 * The calendar's sums: what a moment is in a time zone, when the next (or
 * last) time a rule says comes, which day, week, month or year a moment is
 * in, and whether a season is on. All in seconds since 1970 (as
 * `engine.wallClock()` gives), and none of it keeps anything: the
 * `schedule` system (index.ts) keeps what has been done.
 *
 * A helper for the scripts beside it, not a script itself.
 */

export const WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/**
 * When something is to be done: each a plain record, so that staff may write
 * one on the panel as well as a script in code.
 *
 * - `{ every: 'day', at: '08:00' }`: each day at that time (midnight if not said);
 * - `{ every: 'week', on: 'friday', at: '20:00' }` (or several days);
 * - `{ every: 'month', day: 1, months: [3, 9] }`: a day of the month (-1 the last), in some months;
 * - `{ every: 'year', month: 12, day: 25 }`;
 * - `{ every: 'hour', minute: 30 }`: each hour at that minute;
 * - `{ every: 3600, from }`: so many seconds apart, counted from a moment (1970 if not said);
 * - `{ once: '2026-12-31T23:00' }`: once, at a time in the shard's time zone (or seconds since 1970).
 */
export type Rule =
  | { every: 'day'; at?: string }
  | { every: 'week'; on: Weekday | readonly Weekday[]; at?: string }
  | { every: 'month'; day: number; months?: readonly number[]; at?: string }
  | { every: 'year'; month: number; day: number; at?: string }
  | { every: 'hour'; minute?: number }
  | { every: number; from?: number }
  | { once: string | number };

/** A moment's parts in a time zone: month 1 to 12, weekday 0 (Sunday) to 6. */
export interface Parts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number;
}

const formats = new Map<string, Intl.DateTimeFormat>();
function format(zone: string): Intl.DateTimeFormat {
  let found = formats.get(zone);
  if (!found) {
    found = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      weekday: 'short',
    });
    formats.set(zone, found);
  }
  return found;
}

/** Whether a time zone is one the world knows ("UTC", "Europe/Dublin", "America/New_York"). */
export function knownZone(zone: string): boolean {
  try {
    format(zone);
    return true;
  } catch {
    return false;
  }
}

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** A moment's parts in a time zone. */
export function partsOf(at: number, zone = 'UTC'): Parts {
  if (zone === 'UTC') {
    const d = new Date(Math.floor(at) * 1000);
    return {
      year: d.getUTCFullYear(),
      month: d.getUTCMonth() + 1,
      day: d.getUTCDate(),
      hour: d.getUTCHours(),
      minute: d.getUTCMinutes(),
      second: d.getUTCSeconds(),
      weekday: d.getUTCDay(),
    };
  }
  const parts: Record<string, string> = {};
  for (const part of format(zone).formatToParts(new Date(Math.floor(at) * 1000)))
    parts[part.type] = part.value;
  return {
    year: Number(parts['year']),
    month: Number(parts['month']),
    day: Number(parts['day']),
    hour: Number(parts['hour']) % 24,
    minute: Number(parts['minute']),
    second: Number(parts['second']),
    weekday: SHORT_DAYS.indexOf(parts['weekday'] ?? 'Sun'),
  };
}

/**
 * The moment a time on a day is in a time zone. Where the clocks go forward
 * past it, as much later as they went forward (half past one, skipped, is
 * half past two); where they go back over it, the first of the two.
 */
export function momentOf(
  zone: string,
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
): number {
  const wanted = Date.UTC(year, month - 1, day, hour, minute, second) / 1000;
  if (zone === 'UTC') return wanted;
  // The zone's offset a day before and a day after: the moment is the wanted time less one of them.
  const offset = (at: number): number => {
    const p = partsOf(at, zone);
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) / 1000 - Math.floor(at);
  };
  const before = wanted - offset(wanted - 86400);
  const after = wanted - offset(wanted + 86400);
  const shows = (at: number): boolean => offset(at) + at === wanted;
  const fits = [before, after].filter(shows).sort((a, b) => a - b);
  // Skipped by the clocks going forward: by the offset before them, which comes out after the gap.
  return fits[0] ?? before;
}

/** "08:30" as hours and minutes; midnight if not said or not a time. */
export function timeOfDay(at: string | undefined): { hour: number; minute: number } {
  const found = /^(\d{1,2}):(\d{2})$/.exec(at?.trim() ?? '');
  if (!found) return { hour: 0, minute: 0 };
  return {
    hour: Math.min(23, Number(found[1])),
    minute: Math.min(59, Number(found[2])),
  };
}

/** Whether a time of day is written right ("08:30", "20:00"). */
export const isTimeOfDay = (at: string): boolean =>
  /^(\d{1,2}):(\d{2})$/.test(at.trim()) &&
  Number(at.split(':')[0]) < 24 &&
  Number(at.split(':')[1]) < 60;

/** A day's number since 1 January 1970, in a time zone, of a moment. */
export function dayNumber(at: number, zone = 'UTC'): number {
  const p = partsOf(at, zone);
  return Math.floor(Date.UTC(p.year, p.month - 1, p.day) / 86_400_000);
}

/** The date of a day's number: year, month, day. */
function dateOf(dayNo: number): { year: number; month: number; day: number; weekday: number } {
  const d = new Date(dayNo * 86_400_000);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    weekday: d.getUTCDay(),
  };
}

const daysInMonth = (year: number, month: number): number =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

/** A once's moment: seconds as they are, or a date and time ("2026-12-31", "2026-12-31T23:00") in the zone. */
export function onceMoment(once: string | number, zone = 'UTC'): number | undefined {
  if (typeof once === 'number') return Number.isFinite(once) ? once : undefined;
  const found = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{1,2}):(\d{2}))?$/.exec(once.trim());
  if (!found) return undefined;
  return momentOf(
    zone,
    Number(found[1]),
    Number(found[2]),
    Number(found[3]),
    Number(found[4] ?? 0),
    Number(found[5] ?? 0),
  );
}

/** Whether a day (by its date) is one a calendar rule says, and the time on it. */
function dayFits(
  rule: Exclude<Rule, { every: number } | { once: string | number } | { every: 'hour' }>,
  date: { year: number; month: number; day: number; weekday: number },
): boolean {
  switch (rule.every) {
    case 'day':
      return true;
    case 'week': {
      const days = typeof rule.on === 'string' ? [rule.on] : rule.on;
      return days.some((one) => WEEKDAYS.indexOf(one) === date.weekday);
    }
    case 'month': {
      if (rule.months && rule.months.length > 0 && !rule.months.includes(date.month)) return false;
      const last = daysInMonth(date.year, date.month);
      const wanted = rule.day < 0 ? last + 1 + rule.day : Math.min(rule.day, last);
      return date.day === wanted;
    }
    case 'year': {
      if (date.month !== rule.month) return false;
      return date.day === Math.min(rule.day, daysInMonth(date.year, date.month));
    }
  }
}

/** The first moment a rule says after one (not at it), or undefined if there is none (a once gone by). */
export function nextOf(rule: Rule, after: number, zone = 'UTC'): number | undefined {
  if ('once' in rule) {
    const at = onceMoment(rule.once, zone);
    return at !== undefined && at > after ? at : undefined;
  }
  if (typeof rule.every === 'number') {
    const step = Math.max(1, rule.every);
    const from = rule.from ?? 0;
    if (after < from) return from;
    return from + (Math.floor((after - from) / step) + 1) * step;
  }
  if (rule.every === 'hour') {
    const minute = Math.max(0, Math.min(59, rule.minute ?? 0));
    // Each hour of the zone: tried from the hour after's start back by one, for zones half an hour off.
    const p = partsOf(after, zone);
    for (let h = 0; h < 50; h++) {
      const at = momentOf(zone, p.year, p.month, p.day, p.hour + h - 1, minute);
      if (at > after) return at;
    }
    return undefined;
  }
  const { hour, minute } = timeOfDay(rule.at);
  const today = dayNumber(after, zone);
  // Four years and a day: every rule comes within it (the 29th of February).
  for (let d = today; d <= today + 1462; d++) {
    const date = dateOf(d);
    if (!dayFits(rule, date)) continue;
    const at = momentOf(zone, date.year, date.month, date.day, hour, minute);
    if (at > after) return at;
  }
  return undefined;
}

/** Every moment a rule says after one and up to another (at it, too), the first first: at most `most`. */
export function between(
  rule: Rule,
  after: number,
  until: number,
  zone = 'UTC',
  most = 1000,
): number[] {
  const found: number[] = [];
  let at = after;
  while (found.length < most) {
    const next = nextOf(rule, at, zone);
    if (next === undefined || next > until) break;
    found.push(next);
    at = next;
  }
  return found;
}

/** What a rule says, in words. */
export function describeRule(rule: Rule): string {
  if ('once' in rule)
    return `once, at ${typeof rule.once === 'number' ? new Date(rule.once * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : rule.once.replace('T', ' ')}`;
  if (typeof rule.every === 'number') {
    const s = rule.every;
    return s % 86400 === 0
      ? `every ${s / 86400} day${s === 86400 ? '' : 's'}`
      : s % 3600 === 0
        ? `every ${s / 3600} hour${s === 3600 ? '' : 's'}`
        : s % 60 === 0
          ? `every ${s / 60} minute${s === 60 ? '' : 's'}`
          : `every ${s} seconds`;
  }
  const at = (text: string | undefined) => ` at ${text ?? '00:00'}`;
  switch (rule.every) {
    case 'hour':
      return `every hour at ${String(rule.minute ?? 0).padStart(2, '0')} minutes past`;
    case 'day':
      return `every day${at(rule.at)}`;
    case 'week': {
      const days = typeof rule.on === 'string' ? [rule.on] : [...rule.on];
      const named = days.map((one) => one[0]!.toUpperCase() + one.slice(1));
      return `every ${named.length > 1 ? `${named.slice(0, -1).join(', ')} and ${named.at(-1)}` : named[0]}${at(rule.at)}`;
    }
    case 'month': {
      const day =
        rule.day < 0
          ? rule.day === -1
            ? 'the last day'
            : `${-rule.day} days from the end`
          : `the ${ordinal(rule.day)}`;
      const months = rule.months?.length
        ? ` of ${rule.months.map((m) => MONTHS[m - 1] ?? m).join(', ')}`
        : ' of every month';
      return `${day}${months}${at(rule.at)}`;
    }
    case 'year':
      return `every ${ordinal(rule.day)} of ${MONTHS[rule.month - 1] ?? rule.month}${at(rule.at)}`;
  }
}

export const MONTHS = [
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
];
const ordinal = (n: number): string =>
  `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;

/** What is wrong with a rule, written by staff as a plain record; undefined if it is right. */
export function checkRule(rule: unknown, zone = 'UTC'): string | undefined {
  if (!rule || typeof rule !== 'object')
    return 'A rule is a record: { "every": "day", "at": "08:00" }.';
  const r = rule as Record<string, unknown>;
  if ('once' in r) {
    if (typeof r['once'] !== 'number' && typeof r['once'] !== 'string')
      return '"once" is a date and time, "2026-12-31T20:00".';
    return onceMoment(r['once'] as string | number, zone) === undefined
      ? '"once" is a date and time, "2026-12-31T20:00".'
      : undefined;
  }
  const every = r['every'];
  if (typeof every === 'number') return every >= 1 ? undefined : '"every" is at least 1 second.';
  if (r['at'] !== undefined && (typeof r['at'] !== 'string' || !isTimeOfDay(r['at'])))
    return '"at" is a time of day, "20:00".';
  switch (every) {
    case 'day':
      return undefined;
    case 'hour': {
      const m = r['minute'];
      return m === undefined || (typeof m === 'number' && m >= 0 && m < 60)
        ? undefined
        : '"minute" is 0 to 59.';
    }
    case 'week': {
      const on = r['on'];
      const days = typeof on === 'string' ? [on] : Array.isArray(on) ? on : [];
      if (days.length === 0) return '"on" names a day of the week, or several: "friday".';
      const wrong = days.find((d) => !WEEKDAYS.includes(String(d).toLowerCase() as Weekday));
      return wrong !== undefined ? `"${String(wrong)}" is not a day of the week.` : undefined;
    }
    case 'month': {
      const day = r['day'];
      if (typeof day !== 'number' || day === 0 || day > 31 || day < -28)
        return '"day" is 1 to 31, or -1 for the last.';
      const months = r['months'];
      if (
        months !== undefined &&
        (!Array.isArray(months) || months.some((m) => typeof m !== 'number' || m < 1 || m > 12))
      )
        return '"months" lists months, 1 to 12.';
      return undefined;
    }
    case 'year': {
      const month = r['month'];
      const day = r['day'];
      if (typeof month !== 'number' || month < 1 || month > 12) return '"month" is 1 to 12.';
      if (typeof day !== 'number' || day < 1 || day > 31) return '"day" is 1 to 31.';
      return undefined;
    }
    default:
      return '"every" is "hour", "day", "week", "month", "year" or a number of seconds; or say "once".';
  }
}

/** A rule written by staff, made tidy (days of the week in lower case). */
export function tidyRule(rule: Rule): Rule {
  if ('on' in rule)
    return {
      ...rule,
      on: (typeof rule.on === 'string' ? [rule.on] : rule.on).map(
        (d) => d.toLowerCase() as Weekday,
      ),
    };
  return rule;
}

// ---- periods -----------------------------------------------------------------------------------

export type Period = 'day' | 'week' | 'month' | 'year';

/**
 * Which day, week, month or year a moment is in, as a number that only grows:
 * days and weeks counted from 1970 (a week beginning on `weekStart`), months
 * as year × 12 + month - 1, years as they are. Two moments in the same one
 * have the same number: a key for "today's", "this week's".
 *
 * In UTC with weeks from Monday, the week's number is ⌊(days + 3) / 7⌋.
 */
export function periodNumber(
  period: Period,
  at: number,
  zone = 'UTC',
  weekStart: Weekday = 'monday',
): number {
  const p = partsOf(at, zone);
  switch (period) {
    case 'day':
      return dayNumber(at, zone);
    case 'week': {
      // 1 January 1970 was a Thursday (4).
      const shift = (4 - WEEKDAYS.indexOf(weekStart) + 7) % 7;
      return Math.floor((dayNumber(at, zone) + shift) / 7);
    }
    case 'month':
      return p.year * 12 + p.month - 1;
    case 'year':
      return p.year;
  }
}

/** When a period a moment is in began, and when the next begins. */
export function periodBounds(
  period: Period,
  at: number,
  zone = 'UTC',
  weekStart: Weekday = 'monday',
): { from: number; to: number } {
  const p = partsOf(at, zone);
  switch (period) {
    case 'day': {
      const d = dateOf(dayNumber(at, zone));
      const n = dateOf(dayNumber(at, zone) + 1);
      return {
        from: momentOf(zone, d.year, d.month, d.day),
        to: momentOf(zone, n.year, n.month, n.day),
      };
    }
    case 'week': {
      const back = (p.weekday - WEEKDAYS.indexOf(weekStart) + 7) % 7;
      const start = dateOf(dayNumber(at, zone) - back);
      const end = dateOf(dayNumber(at, zone) - back + 7);
      return {
        from: momentOf(zone, start.year, start.month, start.day),
        to: momentOf(zone, end.year, end.month, end.day),
      };
    }
    case 'month':
      return {
        from: momentOf(zone, p.year, p.month, 1),
        to: momentOf(
          zone,
          p.month === 12 ? p.year + 1 : p.year,
          p.month === 12 ? 1 : p.month + 1,
          1,
        ),
      };
    case 'year':
      return { from: momentOf(zone, p.year, 1, 1), to: momentOf(zone, p.year + 1, 1, 1) };
  }
}

// ---- seasons -----------------------------------------------------------------------------------

/** A part of each year: from a day ("12-01") for so many days, or to a day (the last day it is on). */
export interface SeasonSpan {
  from: string;
  days?: number;
  to?: string;
}

/** "12-01" as a month and day; undefined if it is not one. */
export function monthDay(text: string): { month: number; day: number } | undefined {
  const found = /^(\d{1,2})-(\d{1,2})$/.exec(text.trim());
  if (!found) return undefined;
  const month = Number(found[1]);
  const day = Number(found[2]);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(2024, month)) return undefined;
  return { month, day };
}

/** How many days a span lasts (to its `to` day, wrapping into the new year). */
function spanDays(span: SeasonSpan): number {
  if (span.days !== undefined) return Math.max(1, Math.floor(span.days));
  const from = monthDay(span.from);
  const to = span.to ? monthDay(span.to) : undefined;
  if (!from || !to) return 1;
  const a = Date.UTC(2023, from.month - 1, from.day);
  let b = Date.UTC(2023, to.month - 1, to.day);
  if (b < a) b = Date.UTC(2024, to.month - 1, to.day);
  return Math.round((b - a) / 86_400_000) + 1;
}

/**
 * The season about a moment: when the one that holds it began and ends, if
 * one does; else the next. `on` says whether the moment is within it. Its
 * `from` is its key: two moments in the same season have the same one.
 */
export function seasonAt(
  span: SeasonSpan,
  at: number,
  zone = 'UTC',
): { on: boolean; from: number; to: number } | undefined {
  const start = monthDay(span.from);
  if (!start) return undefined;
  const days = spanDays(span);
  const year = partsOf(at, zone).year;
  // Last year's (one that wraps over the new year), this year's, then next year's.
  for (const y of [year - 1, year, year + 1]) {
    const from = momentOf(zone, y, start.month, Math.min(start.day, daysInMonth(y, start.month)));
    const endDay = dateOf(dayNumber(from, zone) + days);
    const to = momentOf(zone, endDay.year, endDay.month, endDay.day);
    if (at < to) return { on: at >= from, from, to };
  }
  return undefined;
}
