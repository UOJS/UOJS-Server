import type { Being, Engine, Thing } from '@uojs/server/scripting';
import type { Parts, Period, Rule, SeasonSpan, Weekday } from './_calendar.ts';

export {
  between,
  checkRule,
  describeRule,
  isTimeOfDay,
  knownZone,
  momentOf,
  monthDay,
  nextOf,
  partsOf,
  periodBounds,
  periodNumber,
  seasonAt,
  WEEKDAYS,
  type Parts,
  type Period,
  type Rule,
  type SeasonSpan,
  type Weekday,
} from './_calendar.ts';

/**
 * The scheduler and calendar: things done at times of the real world's
 * clock, kept over a restart. A script names a job (`declareJob`): when (a
 * rule: each day at eight, each Friday at twenty, the first of March and
 * September, once on a date), and what is done, with what is to happen to
 * times missed while the server was down. It names a season
 * (`declareSeason`): a part of each year, begun and ended once each time
 * whether the server was up or not. And it asks the `schedule` system
 * (index.ts) which day, week or month it is in the shard's time zone (a
 * key for "today's" and "this week's"), when the next begins, and whether
 * someone's "once a day" has come round again.
 *
 * The time zone and the first day of the week are the shard's, set by staff.
 * Staff see every job and season on the panel, and make announcements of
 * their own there: words to everyone at a time, with warnings before.
 *
 * The game's own scripts import this as `../schedule/_api.ts`; a shard's
 * own as `@uojs/server/schedule`.
 */

/** What a job is told as it is done. */
export interface JobRun {
  /** The moment it was due (seconds since 1970). */
  at: number;
  /** How late it is done: more than a second or so only after the server was down. */
  late: number;
  /** How many more times it fell due while the server was down, not done (`catchUp: 'once'`). */
  missed: number;
  /** Done by staff ("Do it now"), not by its time. */
  byStaff: boolean;
}

export interface Job {
  /** Its name, as staff and the API know it: "survivors weekly". */
  name: string;
  /** What it is, in a few words, for the panel. */
  title?: string;
  /** When: a rule, or worked out afresh (from a setting): none, and it is not done. */
  rule: Rule | (() => Rule | undefined);
  /**
   * What is done with times it fell due while the server was down:
   * `'once'` (if not said), done once for the last of them, told how many
   * more were missed; `'each'`, done for each, the first first (at most a
   * thousand); `'skip'`, none of them: only times due as the server runs.
   */
  catchUp?: 'once' | 'each' | 'skip';
  /** A time more than so many seconds gone by is not done at all (with any catch-up). */
  within?: number;
  /** Whether it is to be done now: if not, its time passes by and it is not done (unless it `waits`). */
  when?(): boolean;
  /**
   * A time due while `when` says no waits until it says yes, instead of
   * passing by: so long as it is no more than `within` seconds gone by, if
   * said (a month's turn that counts only once the era has come, a week of
   * nominations that may yet be opened).
   */
  waits?: boolean;
  /**
   * When it was last done, as the job's own system knows it (seconds since
   * 1970): asked once, as the job is named for the first time, so that a time
   * missed before is done as it says (`catchUp`). Not said, a job named for
   * the first time does nothing for times before it.
   */
  since?(): number | undefined;
  run(run: JobRun): void;
  /** The file it is named in. */
  file?: string;
}

/** What a season's start and end are told. */
export interface SeasonRun {
  /** When it began and ends (or ended): seconds since 1970; `to` Infinity for one switched on by staff, on until switched off. */
  from: number;
  to: number;
  /** Begun or ended while the server was down: told as it came back. */
  late: boolean;
}

export interface Season {
  /** Its name: "winter festival". */
  name: string;
  title?: string;
  /** Which part of each year: from a day ("12-01") for so many days, or to a day; or worked out afresh (from settings). */
  span: SeasonSpan | (() => SeasonSpan | undefined);
  /**
   * Staff's say: `'season'` (if not said) as the calendar has it; `'on'`
   * always; `'off'` never. Worked out afresh, as from a setting.
   */
  mode?(): 'season' | 'on' | 'off';
  onStart?(run: SeasonRun): void;
  onEnd?(run: SeasonRun): void;
  file?: string;
}

/** A job as staff see it. */
export interface JobView {
  name: string;
  title: string | null;
  rule: Rule | null;
  /** The rule in words. */
  says: string;
  catchUp: 'once' | 'each' | 'skip';
  /** When it was last due and done, and when it is next: seconds since 1970, or null. */
  last: number | null;
  next: number | null;
  /** Whether it is to be done now (its `when`). */
  enabled: boolean;
  /** Staff's own announcement, if it is one. */
  announcement: boolean;
  file: string | null;
}

/** A season as staff see it. */
export interface SeasonView {
  name: string;
  title: string | null;
  span: SeasonSpan | null;
  mode: 'season' | 'on' | 'off';
  on: boolean;
  /** This one's (or the next one's) start and end, or null when off. */
  from: number | null;
  to: number | null;
  file: string | null;
}

/** Words staff have the shard say at a time: once, or by a rule, with warnings before. */
export interface Announcement {
  id: number;
  words: string;
  rule: Rule;
  /** Minutes before each time to warn ("In 15 minutes: ..."). */
  warn: number[];
  hue?: number;
  by: string;
  made: number;
}

/** Who a cooldown is kept on: a character, a thing, or an account by name. */
export type Holder = Being | Thing | { account: string };

/** What the `schedule` system offers, as `engine.service<Schedule>('schedule')`. */
export interface Schedule {
  /** The shard's time zone ("UTC", "Europe/Dublin") and the first day of its week. */
  timeZone(): string;
  weekStart(): Weekday;
  /** Now, by the real world's clock (seconds since 1970). */
  now(): number;
  /** A moment's parts (now if not said) in the shard's time zone. */
  parts(at?: number): Parts;
  /** Which day, week, month or year a moment (now if not said) is in: a key for "today's", "this week's". */
  period(period: Period, at?: number): number;
  /** When the period a moment is in began, and the next begins. */
  bounds(period: Period, at?: number): { from: number; to: number };
  /** The moment of a date and time by the shard's clock (month 1 to 12). */
  moment(year: number, month: number, day: number, hour?: number, minute?: number): number;
  /** When a rule next says, after a moment (now if not said), in the shard's time zone. */
  next(rule: Rule, after?: number): number | undefined;
  /** A moment as the shard's clock shows it: "2026-12-01 20:00". */
  show(at: number, withZone?: boolean): string;

  /** Whether a season is on now, and when this one (or the next) begins and ends. */
  season(name: string): { on: boolean; from: number; to: number } | undefined;
  isOn(name: string): boolean;

  /**
   * Whether a cooldown is over for someone (or something, or an account):
   * so many seconds from when it was last used, or until the next day,
   * week or month of the shard's clock (`'day'`: "once a day", come round
   * at midnight, not twenty-four hours later).
   */
  ready(holder: Holder, key: string): boolean;
  /** Seconds before it is over: 0 if it is. */
  left(holder: Holder, key: string): number;
  /** Uses it: over again in so many seconds, or as the next period begins. */
  use(holder: Holder, key: string, length: number | Period): void;
  /** Ends it now. */
  clear(holder: Holder, key: string): void;

  jobs(): JobView[];
  seasons(): SeasonView[];
  /** Does a job now, as staff ask: its time is not changed. Why not, if it cannot be. */
  runNow(name: string): string | undefined;
  announcements(): Announcement[];
  /** Staff's own words at a time: why not, or the one made. */
  announce(
    made: { words: string; rule: unknown; warn?: number[]; hue?: number },
    by: string,
  ): Announcement | { error: string };
  removeAnnouncement(id: number): boolean;
}

/**
 * Each declaration numbered, in the order made: what a reading of the
 * scripts declares (as its files are read, or as its systems start) is told
 * apart from what the reading before declared, so that a system switched off
 * takes its jobs and seasons with it.
 */
let counter = 0;
const jobs = new Map<string, { job: Job; n: number }>();
const seasons = new Map<string, { season: Season; n: number }>();

/** Names a job. A name given again replaces it (the scripts read again). */
export function declareJob(job: Job): Job {
  jobs.set(job.name.toLowerCase(), { job, n: ++counter });
  return job;
}
/** Takes a job away. */
export const removeJob = (name: string): boolean => jobs.delete(name.toLowerCase());
/** Every job named. */
export const allJobs = (): Job[] => [...jobs.values()].map((one) => one.job);

/** Names a season. A name given again replaces it. */
export function declareSeason(season: Season): Season {
  seasons.set(season.name.toLowerCase(), { season, n: ++counter });
  return season;
}
export const removeSeason = (name: string): boolean => seasons.delete(name.toLowerCase());
/** Every season named. */
export const allSeasons = (): Season[] => [...seasons.values()].map((one) => one.season);

/** What is to be forgotten as the schedule system starts again, if in the same start of the shard (`engine.run`). */
let forgetting: { mark: number; run: number } | undefined;
/** Asks for what was declared up to a mark to be forgotten as the schedule system starts again, in the same start of the shard. */
export const forgetAtStart = (mark: number, run: number): void => {
  forgetting = { mark, run };
};
/** What is to be forgotten as the schedule system starts in this start of the shard, if anything. */
export function toForget(run: number): number | undefined {
  const found = forgetting;
  forgetting = undefined;
  return found && found.run === run ? found.mark : undefined;
}

/** How many declarations have been made: the `schedule` system's mark, once every system has started. */
export const declarationMark = (): number => counter;
/**
 * Forgets what was declared up to a mark and not declared again since: as the
 * scripts are read again (their files read, their systems not yet started),
 * what the reading before declared and this one has not is gone with it.
 */
export function forgetDeclaredBefore(mark: number): void {
  forgetting = undefined;
  for (const [key, one] of jobs) if (one.n <= mark) jobs.delete(key);
  for (const [key, one] of seasons) if (one.n <= mark) seasons.delete(key);
}

/** The `schedule` system's service, from any engine. */
export const scheduleOf = (engine: Engine): Schedule | undefined =>
  engine.service<Schedule>('schedule');
