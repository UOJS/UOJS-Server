import { system, untilScriptsRead, type Being, type Thing } from '@uojs/server/scripting';
import {
  allJobs,
  allSeasons,
  declarationMark,
  forgetAtStart,
  forgetDeclaredBefore,
  toForget,
  type Announcement,
  type Holder,
  type Job,
  type JobView,
  type Schedule,
  type Season,
  type SeasonView,
} from './_api.ts';
import {
  between,
  checkRule,
  describeRule,
  knownZone,
  momentOf,
  nextOf,
  partsOf,
  periodBounds,
  periodNumber,
  seasonAt,
  tidyRule,
  WEEKDAYS,
  type Period,
  type Rule,
  type SeasonSpan,
  type Weekday,
} from './_calendar.ts';

/**
 * Runs the jobs and seasons scripts name (`_api.ts`) by the real world's
 * clock, in the shard's time zone: each job done as its time comes, and as
 * the server comes back, what fell due while it was down done once, for
 * each, or not at all, as the job says; each season begun and ended once
 * each time, whether the server was up as it turned or not. What has been
 * done is kept in the store, so that a restart, or the scripts read again,
 * neither does a thing twice nor forgets one.
 *
 * Also the cooldowns of "once a day" and "once a week" kept on characters,
 * things and accounts, and staff's own announcements: words to everyone at
 * a time, with warnings before. Staff see it all on the panel's World page,
 * under Schedule, and in the API; in the game, "[schedule".
 */

const COOLDOWNS = 'cooldowns';
/** A warning is not given later than this after its time (the server was down). */
const WARN_LATE = 60;
/** An announcement is not made later than this after its time. */
const SAY_LATE = 5 * 60;

/** What is kept of a season: whether it was on, and the one it was. */
interface SeasonKept {
  on: boolean;
  from: number;
  to: number;
}

export default system(
  'schedule',
  ({ engine, shard, store, every, settings, provide, command }) => {
    const mine = settings({
      timeZone: {
        label: 'Time zone',
        help: 'The time zone the shard keeps its days, weeks and times in: "UTC", or a place\'s, as "Europe/Dublin" or "America/New_York". Daily and weekly resets come at its midnight; staff times are written in it.',
        type: 'text',
        default: 'UTC',
        maxLength: 64,
      },
      weekStart: {
        label: 'The week begins on',
        help: 'The day "this week" begins on, for weekly resets.',
        type: 'choice',
        default: 'monday',
        options: WEEKDAYS,
      },
    });
    const zone = (): string => {
      const said = String(mine.timeZone).trim() || 'UTC';
      return knownZone(said) ? said : 'UTC';
    };
    const weekStart = (): Weekday =>
      (WEEKDAYS as readonly string[]).includes(String(mine.weekStart))
        ? (String(mine.weekStart) as Weekday)
        : 'monday';
    const now = (): number => engine.wallClock();

    // ---- jobs ------------------------------------------------------------------------------------

    /** When each job was last due and done (or let pass): kept, so that nothing is done twice. */
    const lastOf = (name: string): number | undefined =>
      store.get<number>(`job:${name.toLowerCase()}`);
    const setLast = (name: string, at: number): void => store.set(`job:${name.toLowerCase()}`, at);
    /** Each job's rule as last worked out, and when it is next due: worked out again as either changes. */
    const due = new Map<string, { rule: string; zone: string; at: number | undefined }>();

    const ruleOf = (job: Job): Rule | undefined => {
      let rule: Rule | undefined;
      engine.attempt(`schedule: ${job.name} rule`, () => {
        rule = typeof job.rule === 'function' ? job.rule() : job.rule;
      });
      return rule && checkRule(rule) === undefined ? tidyRule(rule) : undefined;
    };
    const enabled = (job: Job): boolean => {
      if (!job.when) return true;
      let yes = false;
      engine.attempt(`schedule: ${job.name} when`, () => {
        yes = job.when!();
      });
      return yes;
    };

    function doJob(job: Job, at: number, missed: number, byStaff: boolean): void {
      const time = now();
      engine.attempt(`schedule: ${job.name}`, () => {
        job.run({ at, late: Math.max(0, time - at), missed, byStaff });
      });
      engine.announce('schedule.ran', {
        job: job.name,
        at: Math.round(at),
        late: Math.round(Math.max(0, time - at)),
        missed,
        byStaff,
      });
    }

    /** A job's times come and gone since it was last done: done as it says. */
    function check(job: Job, time: number): void {
      const key = job.name.toLowerCase();
      const rule = ruleOf(job);
      if (!rule) {
        due.delete(key);
        return;
      }
      let last = lastOf(job.name);
      // Never seen before: from when the job's own system says it was last done (so that a time missed is not lost
      // the first time it is named), or from now, with nothing before it done.
      if (last === undefined) {
        let since: number | undefined;
        if (job.since)
          engine.attempt(`schedule: ${job.name} since`, () => {
            since = job.since!();
          });
        last = since !== undefined && Number.isFinite(since) ? Math.min(since, time) : time;
        setLast(job.name, last);
      }
      const ruleKey = JSON.stringify(rule);
      let cached = due.get(key);
      if (!cached || cached.rule !== ruleKey || cached.zone !== zone()) {
        cached = { rule: ruleKey, zone: zone(), at: nextOf(rule, last, zone()) };
        due.set(key, cached);
      }
      if (cached.at === undefined || cached.at > time) return;
      const within = job.within ?? (job.catchUp === 'skip' ? 60 : undefined);
      // Due while it says not now, and it waits: kept until it says yes (or its time is more than `within` gone by).
      if (job.waits && !enabled(job) && (within === undefined || time - cached.at <= within))
        return;
      const fresh = (at: number): boolean => within === undefined || time - at <= within;
      if (job.catchUp === 'each') {
        // Each time from the last to now, a thousand at most at once (the rest at the next second).
        const times = between(rule, last, time, zone());
        setLast(job.name, times.at(-1) ?? time);
        cached.at = nextOf(rule, times.at(-1) ?? time, zone());
        if (!enabled(job)) return;
        for (const at of times) if (fresh(at)) doJob(job, at, 0, false);
        return;
      }
      // Once (or none) for every time from the last to now: the last of them, counted.
      let latest: number | undefined;
      let count = 0;
      let counted = 0;
      if ('every' in rule && typeof rule.every === 'number') {
        // So many seconds apart: worked out at once, however long the server was down.
        const step = Math.max(1, rule.every);
        const from = rule.from ?? 0;
        const top = from + Math.floor((time - from) / step) * step;
        if (top > last && top >= from) {
          latest = top;
          count = Math.floor((top - Math.max(last, from - step)) / step);
          counted = within === undefined ? count : Math.min(count, Math.floor(within / step) + 1);
        }
      } else
        for (let at = last; count < 1_000_000;) {
          const next = nextOf(rule, at, zone());
          if (next === undefined || next > time) break;
          latest = next;
          at = next;
          count++;
          if (fresh(next)) counted++;
        }
      setLast(job.name, latest ?? time);
      cached.at = nextOf(rule, latest ?? time, zone());
      if (latest === undefined || !enabled(job) || !fresh(latest)) return;
      doJob(job, latest, counted - 1, false);
    }

    // ---- seasons ---------------------------------------------------------------------------------

    const spanOf = (season: Season): SeasonSpan | undefined => {
      let span: SeasonSpan | undefined;
      engine.attempt(`schedule: ${season.name} span`, () => {
        span = typeof season.span === 'function' ? season.span() : season.span;
      });
      return span;
    };
    const modeOf = (season: Season): 'season' | 'on' | 'off' => {
      let mode: 'season' | 'on' | 'off' = 'season';
      if (season.mode)
        engine.attempt(`schedule: ${season.name} mode`, () => {
          mode = season.mode!();
        });
      return mode;
    };
    /** A season as it was last seen (one with no end is kept with none, `to` null in the store). */
    const keptSeason = (name: string): SeasonKept | undefined => {
      const kept = store.get<{ on: boolean; from: number; to: number | null }>(
        `season:${name.toLowerCase()}`,
      );
      return kept ? { ...kept, to: kept.to ?? Infinity } : undefined;
    };
    const keepSeason = (key: string, kept: SeasonKept): void =>
      store.set(key, { ...kept, to: Number.isFinite(kept.to) ? kept.to : null });
    /** A season as it stands now: on or not, and its bounds (switched on by staff: from when it was). */
    function seasonNow(season: Season, time: number): SeasonKept | undefined {
      const mode = modeOf(season);
      const span = spanOf(season);
      const found = span ? seasonAt(span, time, zone()) : undefined;
      if (mode === 'off') return found ? { ...found, on: false } : undefined;
      // Switched on: on from when it was, until it is switched off (no end of its own).
      if (mode === 'on') {
        const kept = keptSeason(season.name);
        return { on: true, from: kept?.on ? kept.from : time, to: Infinity };
      }
      return found;
    }
    function turn(season: Season, time: number, first: boolean): void {
      const key = `season:${season.name.toLowerCase()}`;
      const was = keptSeason(season.name);
      const is = seasonNow(season, time);
      const on = is?.on === true;
      const changed = !was?.on !== !on || (on && was?.from !== is?.from);
      if (!changed) {
        if (is && (!was || was.to !== is.to)) keepSeason(key, is);
        return;
      }
      keepSeason(key, is ?? { on: false, from: 0, to: 0 });
      // Ended: the one that was (as the server came back, it ended while it was down).
      if (was?.on) {
        const run = { from: was.from, to: Math.min(was.to, time), late: first && was.to < time };
        engine.attempt(`schedule: ${season.name} onEnd`, () => season.onEnd?.(run));
        engine.announce('season.ended', { season: season.name, from: run.from, to: run.to });
      }
      if (on && is) {
        const run = { from: is.from, to: is.to, late: first && time - is.from > 60 };
        engine.attempt(`schedule: ${season.name} onStart`, () => season.onStart?.(run));
        engine.announce('season.started', {
          season: season.name,
          from: is.from,
          to: Number.isFinite(is.to) ? is.to : null,
        });
      }
    }

    // ---- announcements -----------------------------------------------------------------------------

    let announcements = store.get<Announcement[]>('announcements') ?? [];
    let nextAnnouncement = store.get<number>('nextAnnouncement') ?? 1;
    const keepAnnouncements = (): void => store.set('announcements', announcements);
    /** Each announcement's next time and the warnings given for it, so that none is given twice. */
    const warned = (id: number): { at: number; given: number[] } | undefined =>
      store.get(`warned:${id}`);

    function sayAnnouncements(time: number): void {
      for (const one of [...announcements]) {
        const key = `announcement:${one.id}`;
        const last = store.get<number>(key) ?? one.made;
        const next = nextOf(one.rule, last, zone());
        if (next === undefined) {
          // A once gone by: done with.
          announcements = announcements.filter((a) => a.id !== one.id);
          keepAnnouncements();
          store.delete(key);
          store.delete(`warned:${one.id}`);
          continue;
        }
        // Warnings before it, each once, none long after its time.
        const w = warned(one.id);
        const given = w && w.at === next ? w.given : [];
        for (const minutes of one.warn) {
          const at = next - minutes * 60;
          if (given.includes(minutes) || time < at) continue;
          given.push(minutes);
          if (time - at <= WARN_LATE && time < next)
            shard.broadcast(
              `In ${minutes} minute${minutes === 1 ? '' : 's'}: ${one.words}`,
              one.hue,
            );
        }
        store.set(`warned:${one.id}`, { at: next, given });
        if (time < next) continue;
        // Its time: said (not long after), and on to the next.
        const times = between(one.rule, last, time, zone());
        store.set(key, times.at(-1) ?? time);
        if (time - (times.at(-1) ?? time) <= SAY_LATE) {
          shard.broadcast(one.words, one.hue);
          engine.announce('schedule.announced', { id: one.id, words: one.words });
        }
      }
    }

    // ---- the clock ---------------------------------------------------------------------------------

    // Read again in this start of the shard: what the reading before declared, and this one has not, goes.
    const forget = toForget(engine.run);
    if (forget !== undefined) forgetDeclaredBefore(forget);

    let first = true;
    /** What had been declared once every system had started: what a system's start declared is at or before it. */
    let mark: number | undefined;
    function tick(): void {
      const time = now();
      if (first) mark = declarationMark();
      for (const job of allJobs()) check(job, time);
      for (const season of allSeasons()) turn(season, time, first);
      sayAnnouncements(time);
      first = false;
    }
    every(1, tick);
    // Read again: the files are read before this, so what the new reading declares as its files are read is after
    // the mark, and stays; what the reading before declared, as its files were read or its systems started, goes,
    // unless declared again (a system's start declares its own again as it starts once more).
    untilScriptsRead(() => {
      if (mark !== undefined) forgetAtStart(mark, engine.run);
    });

    // ---- cooldowns ---------------------------------------------------------------------------------

    const isBeing = (holder: Holder): holder is Being => 'save' in holder;
    const isThing = (holder: Holder): holder is Thing => 'data' in holder && 'set' in holder;
    function cooldownsOf(holder: Holder): Record<string, number> {
      const found = isBeing(holder)
        ? holder.saved[COOLDOWNS]
        : isThing(holder)
          ? holder.data[COOLDOWNS]
          : store.get(`${COOLDOWNS}:${holder.account.toLowerCase()}`);
      return found && typeof found === 'object' ? { ...(found as Record<string, number>) } : {};
    }
    function keepCooldowns(holder: Holder, all: Record<string, number>): void {
      // Those over are forgotten as others are kept.
      const time = now();
      for (const [key, until] of Object.entries(all)) if (until <= time) delete all[key];
      const value = Object.keys(all).length > 0 ? all : undefined;
      if (isBeing(holder)) holder.save(COOLDOWNS, value);
      else if (isThing(holder)) holder.set(COOLDOWNS, value);
      else if (value) store.set(`${COOLDOWNS}:${holder.account.toLowerCase()}`, value);
      else store.delete(`${COOLDOWNS}:${holder.account.toLowerCase()}`);
    }

    const show = (at: number, withZone = false): string => {
      const p = partsOf(at, zone());
      const two = (n: number) => String(n).padStart(2, '0');
      return `${p.year}-${two(p.month)}-${two(p.day)} ${two(p.hour)}:${two(p.minute)}${withZone ? ` ${zone()}` : ''}`;
    };

    const service: Schedule = {
      timeZone: zone,
      weekStart,
      now,
      parts: (at = now()) => partsOf(at, zone()),
      period: (period: Period, at = now()) => periodNumber(period, at, zone(), weekStart()),
      bounds: (period: Period, at = now()) => periodBounds(period, at, zone(), weekStart()),
      moment: (year, month, day, hour = 0, minute = 0) =>
        momentOf(zone(), year, month, day, hour, minute),
      next: (rule, after = now()) =>
        checkRule(rule) ? undefined : nextOf(tidyRule(rule), after, zone()),
      show,

      season(name) {
        const season = allSeasons().find((one) => one.name.toLowerCase() === name.toLowerCase());
        if (!season) return undefined;
        const is = seasonNow(season, now());
        return is ? { on: is.on, from: is.from, to: is.to } : undefined;
      },
      isOn: (name) => service.season(name)?.on === true,

      ready: (holder, key) => service.left(holder, key) === 0,
      left(holder, key) {
        const until = cooldownsOf(holder)[key];
        return until === undefined ? 0 : Math.max(0, until - now());
      },
      use(holder, key, length) {
        const all = cooldownsOf(holder);
        all[key] =
          typeof length === 'number'
            ? now() + Math.max(0, length)
            : periodBounds(length, now(), zone(), weekStart()).to;
        keepCooldowns(holder, all);
      },
      clear(holder, key) {
        const all = cooldownsOf(holder);
        delete all[key];
        keepCooldowns(holder, all);
      },

      jobs: () => {
        const time = now();
        const made: JobView[] = allJobs().map((job) => {
          const rule = ruleOf(job);
          const last = lastOf(job.name);
          return {
            name: job.name,
            title: job.title ?? null,
            rule: rule ?? null,
            says: rule ? describeRule(rule) : 'not now',
            catchUp: job.catchUp ?? 'once',
            last: last ?? null,
            next: rule ? (nextOf(rule, Math.max(last ?? time, time), zone()) ?? null) : null,
            enabled: enabled(job),
            announcement: false,
            file: job.file ?? null,
          };
        });
        for (const one of announcements) {
          const last = store.get<number>(`announcement:${one.id}`) ?? one.made;
          made.push({
            name: `announcement ${one.id}`,
            title: one.words,
            rule: one.rule,
            says: describeRule(one.rule),
            catchUp: 'skip',
            last: last === one.made ? null : last,
            next: nextOf(one.rule, Math.max(last, time), zone()) ?? null,
            enabled: true,
            announcement: true,
            file: null,
          });
        }
        return made;
      },
      seasons: () => {
        const time = now();
        return allSeasons().map((season): SeasonView => {
          const is = seasonNow(season, time);
          return {
            name: season.name,
            title: season.title ?? null,
            span: spanOf(season) ?? null,
            mode: modeOf(season),
            on: is?.on === true,
            from: is?.from ?? null,
            to: is && Number.isFinite(is.to) ? is.to : null,
            file: season.file ?? null,
          };
        });
      },
      runNow(name) {
        const job = allJobs().find((one) => one.name.toLowerCase() === name.toLowerCase());
        if (job) {
          doJob(job, now(), 0, true);
          return undefined;
        }
        const id = /^announcement (\d+)$/i.exec(name)?.[1];
        const one = announcements.find((a) => a.id === Number(id));
        if (!one) return `There is no job called ${name}.`;
        shard.broadcast(one.words, one.hue);
        engine.announce('schedule.announced', { id: one.id, words: one.words });
        return undefined;
      },
      announcements: () => announcements.map((one) => ({ ...one, warn: [...one.warn] })),
      announce(made, by) {
        const words = String(made.words ?? '').trim();
        if (!words) return { error: 'Say what is to be said.' };
        if (words.length > 200) return { error: 'At most 200 letters.' };
        const wrong = checkRule(made.rule, zone());
        if (wrong) return { error: wrong };
        const rule = tidyRule(made.rule as Rule);
        const time = now();
        if (nextOf(rule, time, zone()) === undefined)
          return { error: 'That time has gone by already.' };
        const warn = [...new Set((made.warn ?? []).map((m) => Math.floor(Number(m))))]
          .filter((m) => Number.isFinite(m) && m >= 1 && m <= 24 * 60)
          .sort((a, b) => b - a);
        const one: Announcement = {
          id: nextAnnouncement++,
          words,
          rule,
          warn,
          ...(made.hue !== undefined ? { hue: Math.max(0, Math.floor(made.hue)) } : {}),
          by,
          made: time,
        };
        store.set('nextAnnouncement', nextAnnouncement);
        announcements = [...announcements, one];
        keepAnnouncements();
        return one;
      },
      removeAnnouncement(id) {
        if (!announcements.some((one) => one.id === id)) return false;
        announcements = announcements.filter((one) => one.id !== id);
        keepAnnouncements();
        store.delete(`announcement:${id}`);
        store.delete(`warned:${id}`);
        return true;
      },
    };
    provide<Schedule>('schedule', service);

    command('schedule', {
      access: 'gm',
      usage: 'schedule [jobs | seasons | now | run <job>]',
      help: 'lists the jobs done by the clock and when each is next, or the seasons and which are on; "now" says the time by the shard\'s clock; "run <job>" does one now',
      run(by, args) {
        const what = args[0]?.toLowerCase() ?? 'jobs';
        if (what === 'now') {
          const time = now();
          return by.tell(
            `It is ${show(time, true)}: day ${service.period('day')}, week ${service.period('week')} (from ${weekStart()}).`,
          );
        }
        if (what === 'seasons') {
          const all = service.seasons();
          if (all.length === 0) return by.tell('No season is named.');
          for (const one of all)
            by.tell(
              `${one.name}: ${one.on ? 'on' : 'off'}${one.mode !== 'season' ? ` (switched ${one.mode})` : ''}${one.from !== null ? `, ${one.on ? 'since' : 'from'} ${show(one.from)} ${one.to === null ? '' : 'to '}${one.to === null ? 'until switched off' : show(one.to)}` : ''}`,
            );
          return;
        }
        if (what === 'run') {
          const name = args.slice(1).join(' ');
          const wrong = service.runNow(name);
          return by.tell(wrong ?? `${name} is done.`);
        }
        const all = service.jobs();
        if (all.length === 0) return by.tell('No job is named.');
        for (const one of all)
          by.tell(
            `${one.name}: ${one.says}${one.next !== null ? `, next ${show(one.next)}` : ''}${one.enabled ? '' : ' (not now)'}`,
          );
      },
    });
  },
  "The scheduler and calendar: jobs done at times of the real clock in the shard's time zone, kept over a restart, seasons begun and ended, cooldowns, and staff's announcements.",
);
