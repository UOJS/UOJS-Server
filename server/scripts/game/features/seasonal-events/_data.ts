import type { Engine, EraKey, SettingSpecs } from '@uojs/server/scripting';
import { declareSeason, scheduleOf, seasonAt, type SeasonRun } from '../../schedule/_api.ts';

/**
 * What the seasonal events share (index.ts lists them): the three
 * ways one may be set, off, on, or in season, and its season, the day of the
 * year it begins and how many days it lasts, which staff may change.
 *
 * An event's own system offers its settings, made here (`seasonSettings`),
 * and says how it stands (`SeasonalEvent`) to the listing. Its season is
 * named to the scheduler (`eventSeason`, game/schedule), which begins and
 * ends it once each time, over a restart too, and shows it to staff; its days
 * begin at the shard's midnight, in the time zone staff set (UTC unless they
 * set another). The events that
 * came before the listing keep the settings they had (the Treasures of
 * Tokuno's drops, the Treasures of Doom's off, on or in season, the 2014
 * holiday gift), so that what a shard has set stays as it was.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

/** The ways an event may be set: never, always, or each year in its season. */
export const EVENT_MODES = ['off', 'on', 'in season'] as const;
export type EventMode = (typeof EVENT_MODES)[number];

/** When an event comes each year: from a month and day (the months counted from one), for so many days. */
export interface Season {
  readonly from: readonly [month: number, day: number];
  readonly days: number;
}

/** How an event stands, as its system tells the listing. */
export interface SeasonalEvent {
  /** Its system's name, by which it is known: "kotl-city". */
  readonly key: string;
  /** Its name in the game's words: "Treasures of Kotl City". */
  readonly name: string;
  /** The expansion it came with, and the publish. */
  readonly since: EraKey;
  readonly publish: string;
  /** How it is set: off, on or in season, or (for one with no season) off or on. */
  readonly mode: EventMode;
  /** Whether it runs now: its setting, its season and its era all allowing. */
  readonly running: boolean;
  /** Its season, if it has one. */
  readonly season: Season | null;
  /** The setting that turns it, for the panel's Scripts page: its script and its name. */
  readonly setting: { readonly script: string; readonly name: string };
  /** What it does while it runs, in a line. */
  readonly about: string;
}

/** A season as the scheduler writes it: from a day ("10-01") for so many days. */
export const spanOf = (season: Season): { from: string; days: number } => ({
  from: dayText(season.from),
  days: season.days,
});

/**
 * The stretch of a season that a moment falls in, if it falls in one: this
 * year's, or last year's running into this. Its days begin at midnight in a
 * time zone, UTC if none is said (the scheduler's sums, game/schedule).
 */
export function seasonAround(
  season: Season,
  when: Date,
  zone = 'UTC',
): { start: number; end: number } | undefined {
  const found = seasonAt(spanOf(season), when.getTime() / 1000, zone);
  return found?.on ? { start: found.from * 1000, end: found.to * 1000 } : undefined;
}

export const inSeason = (season: Season, when: Date, zone = 'UTC'): boolean =>
  seasonAround(season, when, zone) !== undefined;

/** When a season next begins after a moment (or this one, if it is in it): its start and end. */
export function nextSeason(
  season: Season,
  when: Date,
  zone = 'UTC',
): { start: number; end: number } {
  const found = seasonAt(spanOf(season), when.getTime() / 1000, zone)!;
  return { start: found.from * 1000, end: found.to * 1000 };
}

/** A month and day as staff write it ("10-01"), or nothing if it is not one. */
export function parseDay(text: string): readonly [number, number] | undefined {
  const match = /^\s*(\d{1,2})-(\d{1,2})\s*$/.exec(text);
  if (!match) return undefined;
  const month = Number(match[1]),
    day = Number(match[2]);
  if (month < 1 || month > 12 || day < 1) return undefined;
  const longest = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]!;
  return day > longest ? undefined : [month, day];
}

const two = (n: number): string => String(n).padStart(2, '0');
export const dayText = ([month, day]: readonly [number, number]): string =>
  `${two(month)}-${two(day)}`;

/**
 * The settings of an event with a season: how it is set (`running`), when
 * its season begins (`seasonStarts`, a month and day) and how long it lasts
 * (`seasonDays`).
 */
export function seasonSettings(name: string, help: string, season: Season) {
  return {
    running: {
      label: name,
      help: `${help} Off, on, or in season (each year from its season's first day, for its days).`,
      type: 'choice',
      default: 'off',
      options: EVENT_MODES,
    },
    seasonStarts: {
      label: `${name}: its season begins`,
      help: 'The month and day its season begins each year, as 10-01 for the first of October.',
      type: 'text',
      default: dayText(season.from),
      maxLength: 5,
    },
    seasonDays: {
      label: `${name}: days its season lasts`,
      help: 'How many days its season lasts from the day it begins.',
      type: 'number',
      default: season.days,
      min: 1,
      max: 366,
      unit: 'days',
    },
  } as const satisfies SettingSpecs;
}

/** An event's season as its settings now say, the default where the day written is not one. */
export function seasonOf(
  values: { readonly seasonStarts: string; readonly seasonDays: number },
  fallback: Season,
): Season {
  return {
    from: parseDay(values.seasonStarts) ?? fallback.from,
    days: Math.max(1, Math.trunc(values.seasonDays)),
  };
}

/** Whether an event runs by its mode, its season and the moment: always on, never off, in season only then. */
export const runsBy = (mode: string, season: Season | null, when: Date): boolean =>
  mode === 'on' || (mode === 'in season' && season !== null && inSeason(season, when));

/** What an event says of its season (`eventSeason`). */
export interface EventSeasonOf {
  /** Its name to the scheduler and on the panel's Schedule list: "artisan festival". */
  readonly name: string;
  /** What it is, in a few words, for the panel. */
  readonly title: string;
  /** How staff have it set: off, on, or in season. */
  mode(): string;
  /** Its season as its settings now say, or none (an event only on or off). */
  season(): Season | null;
  /** Whether it may run at all here: its era come, its facet open. */
  allowed?(): boolean;
  onStart?(run: SeasonRun): void;
  onEnd?(run: SeasonRun): void;
  /** The file it is named in. */
  readonly file?: string;
}

/** An event's season, as the scheduler keeps it. */
export interface EventSeason {
  /** Whether the event runs now: its setting, its season and what it is allowed all saying so. */
  running(): boolean;
  /** When the season it is in began (in milliseconds), or null when it is not in one. */
  began(): number | null;
}

/**
 * Names an event's season to the scheduler (game/schedule), so that staff see
 * it on the panel's Schedule list with when it is next on, and it is begun
 * and ended once each time, over a restart too. Its days begin at the
 * shard's midnight, in its time zone (UTC unless staff set another). With the
 * schedule system switched off, the event goes by its season in UTC, by the
 * world's clock, as it did before there was a scheduler.
 *
 * Named as the event's system starts, so that it goes with the system.
 */
export function eventSeason(engine: Engine, of: EventSeasonOf): EventSeason {
  const allowed = (): boolean => of.allowed?.() ?? true;
  declareSeason({
    name: of.name,
    title: of.title,
    span: () => {
      const season = of.season();
      return season ? spanOf(season) : undefined;
    },
    mode: () => {
      const mode = of.mode();
      if (!allowed() || mode === 'off') return 'off';
      return mode === 'on' ? 'on' : mode === 'in season' ? 'season' : 'off';
    },
    ...(of.onStart ? { onStart: of.onStart } : {}),
    ...(of.onEnd ? { onEnd: of.onEnd } : {}),
    ...(of.file !== undefined ? { file: of.file } : {}),
  });
  const now = (): Date => new Date(engine.wallClock() * 1000);
  return {
    running(): boolean {
      if (!allowed()) return false;
      const schedule = scheduleOf(engine);
      return schedule ? schedule.isOn(of.name) : runsBy(of.mode(), of.season(), now());
    },
    began(): number | null {
      if (of.mode() !== 'in season') return null;
      const season = of.season();
      if (!season) return null;
      const schedule = scheduleOf(engine);
      if (!schedule) return seasonAround(season, now())?.start ?? null;
      const found = schedule.season(of.name);
      return found?.on ? found.from * 1000 : null;
    },
  };
}
