import type { Being } from '@uojs/server/scripting';
import type { Game, GameHolder, GameRun } from './_api.ts';
import { inArea, type Area } from './_area.ts';
import { plural } from './_words.ts';

/**
 * Zones: parts of a run's field that do something as one comes into them, stays in them or goes
 * out of them. A trap on a stretch of floor, the keep's gate the horde must not reach, the edge of
 * the field that sends a wanderer back to its middle. A zone is the run's own, set off by those on
 * the run (or by creatures the game lists), and taken away as the run ends.
 *
 * Beside them, a run's own clock: something done once after so many seconds, or every so many
 * seconds, and a creature watched until it dies or is gone. The clock runs only while the field
 * does not hold still (`still`: someone choosing), so a minute is a minute of play.
 *
 * The shard's own regions are the whole world's and cannot be made for one run, and listening to
 * every step of everyone is costly; so zones look, like drops do, each quarter of a second (or as
 * the game's own round calls `check`, `pace: false`). Someone stepping in and out again between two
 * looks is not noticed: a zone is for standing in, not for a single tile stepped over at a run.
 *
 * What it costs each look: nothing for a run with no zone, watched creature or timer. Otherwise,
 * for each zone, one look-up and one place test per one on the run (or per creature listed), the
 * look-ups made once for all the zones of a run; one test per creature watched; and one per timer.
 * Nothing is listened to between looks.
 *
 * Who is in a zone: one in the world, alive, on the run's map and in its area. One who leaves the
 * run, goes out of the world (out of the game, a creature taken away) or dies is out of every zone,
 * and its `leave` is told: at once for one leaving the run, at the next look for the rest. One
 * brought back to life inside comes in again. A zone added (or the run first looked at) under
 * someone's feet counts as them coming in. A zone taken away (`remove`, or the run ended) tells no
 * one of leaving.
 */

/** Something the field does by its area. */
export interface Zone<R, H> {
  /** Its own name on the run: another added with the same takes its place. */
  key: string;
  /** Where it is: a box, a circle about a spot, or any tiles the game says. */
  area: Area;
  /** Who sets it off: those on the run if not said, or the creatures the game lists (asked at each look). */
  who?: 'holders' | ((run: R) => readonly Being[]);
  /** One has come in. `holder` is theirs on the run, or nothing for a creature the game lists. */
  enter?(run: R, who: Being, holder: H | undefined): void;
  /** One has gone out: walked out, left the run, gone from the world or died. */
  leave?(run: R, who: Being, holder: H | undefined): void;
  /** Told at each look for each one in it, the look they came in too (after `enter`). */
  inside?(run: R, who: Being, holder: H | undefined): void;
  /**
   * Told at each look for each one it watches who is in the world but off the run's map or out of
   * its area, alive or dead (the dead in its area are neither in it nor outside). What keeps those on a run in the field (send them back, and the next
   * look asks again if that failed), whether or not they were ever in it.
   */
  outside?(run: R, who: Being, holder: H | undefined): void;
  /** Set off once only: the first one in is told of (`enter`, then `inside`), and the zone is taken away. */
  once?: boolean;
}

export interface ZonesSpec<R> {
  /** Seconds between looks: 0.25 if not said. False: the game calls `check` from its own round. */
  pace?: number | false;
  /** Whether the field holds still now (someone choosing): nothing is set off and the run's clock stands meanwhile. */
  still?(run: R): boolean;
}

export interface Zones<R, H> {
  /** A zone on a run's field (in place of one of the same key). Nothing for a run ending. */
  add(run: R, zone: Zone<R, H>): void;
  /** A zone taken away, telling no one of leaving: whether there was one. */
  remove(run: R, key: string): boolean;
  /** Who is in a zone, as of the last look: nobody for no such zone. */
  inside(run: R, key: string): Being[];
  /** A creature watched: `slain` is told once, as it dies or is gone. A way to stop watching. */
  watch(run: R, creature: Being, slain: (run: R) => void): () => void;
  /** Something done once, so many seconds of the run's clock from now. A way to call it off. */
  after(run: R, seconds: number, fn: (run: R) => void): () => void;
  /** Something done every so many seconds of the run's clock, the first so many from now. A way to call it off. */
  every(run: R, seconds: number, fn: (run: R) => void): () => void;
  /** Looks now: the game's own round calls it when `pace` is false (and may at any time). */
  check(run: R): void;
}

/** One zone on a run, and who was in it at the last look, by serial. */
interface Placed<R, H> {
  zone: Zone<R, H>;
  in: Map<number, { who: Being; holder: H | undefined }>;
}

interface Timer<R> {
  at: number;
  every?: number;
  fn: (run: R) => void;
}

interface Watched<R> {
  creature: Being;
  slain: (run: R) => void;
}

/** What is held for one run. */
interface Held<R, H> {
  zones: Map<string, Placed<R, H>>;
  watched: Set<Watched<R>>;
  timers: Set<Timer<R>>;
  /** The run's own clock, in seconds counted while the field did not hold still. */
  clock: number;
  /** The game's time at the last look, for what has gone by since. */
  last: number;
}

/** The smallest gap a timer repeats at: anything less is taken as this. */
const LEAST = 0.05;

/** Takes up zones, watched creatures and timers for a game's runs. */
export function zones<R extends GameRun<H>, H extends GameHolder, O extends string>(
  g: Game<R, H, O>,
  spec: ZonesSpec<R> = {},
): Zones<R, H> {
  const { engine, shard, every } = g.tools;
  const ofRun = new Map<R, Held<R, H>>();

  const heldOf = (run: R): Held<R, H> | undefined => {
    if (run.ending) return undefined;
    let held = ofRun.get(run);
    if (!held)
      ofRun.set(
        run,
        (held = {
          zones: new Map(),
          watched: new Set(),
          timers: new Set(),
          clock: 0,
          last: engine.now(),
        }),
      );
    return held;
  };

  /** A game's own doing, kept apart so one that fails stops nothing else. */
  const call = (run: R, what: string, fn: () => void): void =>
    void engine.attempt(`${g.spec.system} zones, field ${run.field.number}, ${what}`, fn);

  /** Whether a run's looking should stop: ended, or its things let go. */
  const over = (run: R, held: Held<R, H>): boolean => run.ending || ofRun.get(run) !== held;

  /** Those on the run as one may be in a zone: each one's being, looked up once a look. */
  function holdersOf(run: R): { who: Being; holder: H }[] {
    const out: { who: Being; holder: H }[] = [];
    for (const holder of g.present(run)) {
      const who = shard.being(holder.serial);
      if (who) out.push({ who, holder });
    }
    return out;
  }

  /** One zone looked at: who came in, who went out, who is in. */
  function look(
    run: R,
    held: Held<R, H>,
    placed: Placed<R, H>,
    holders: () => { who: Being; holder: H }[],
  ): void {
    const { zone } = placed;
    const map = run.instance.room.map;
    const candidates =
      typeof zone.who === 'function'
        ? zone.who(run).map((who) => ({ who, holder: undefined as H | undefined }))
        : holders();
    const now = new Map<number, { who: Being; holder: H | undefined }>();
    const out: { who: Being; holder: H | undefined }[] = [];
    for (const one of candidates) {
      const { who } = one;
      if (who.gone) continue;
      if (who.map !== map || !inArea(zone.area, who)) out.push(one);
      else if (!who.dead) now.set(who.serial, one);
    }
    const alive = (): boolean => !over(run, held) && held.zones.get(zone.key) === placed;

    if (zone.once) {
      const first = [...now.values()].find((one) => !placed.in.has(one.who.serial));
      if (!first) return;
      held.zones.delete(zone.key);
      if (zone.enter)
        call(run, `${zone.key} enter`, () => zone.enter!(run, first.who, first.holder));
      if (zone.inside && !over(run, held))
        call(run, `${zone.key} inside`, () => zone.inside!(run, first.who, first.holder));
      return;
    }

    for (const [serial, was] of [...placed.in]) {
      if (now.has(serial)) continue;
      placed.in.delete(serial);
      if (zone.leave) call(run, `${zone.key} leave`, () => zone.leave!(run, was.who, was.holder));
      if (!alive()) return;
    }
    for (const [serial, one] of now) {
      if (placed.in.has(serial)) continue;
      placed.in.set(serial, one);
      if (zone.enter) call(run, `${zone.key} enter`, () => zone.enter!(run, one.who, one.holder));
      if (!alive()) return;
    }
    if (zone.inside)
      for (const one of [...placed.in.values()]) {
        if (!placed.in.has(one.who.serial)) continue;
        call(run, `${zone.key} inside`, () => zone.inside!(run, one.who, one.holder));
        if (!alive()) return;
      }
    if (zone.outside)
      for (const one of out) {
        call(run, `${zone.key} outside`, () => zone.outside!(run, one.who, one.holder));
        if (!alive()) return;
      }
  }

  function check(run: R): void {
    const held = ofRun.get(run);
    if (!held || run.ending) return;
    const now = engine.now();
    const gone = Math.max(0, now - held.last);
    held.last = now;
    if (spec.still?.(run)) return;
    held.clock += gone;

    // Creatures watched: told once, as one dies or is gone.
    for (const one of [...held.watched]) {
      if (!one.creature.dead && !one.creature.gone) continue;
      held.watched.delete(one);
      call(run, 'watch', () => one.slain(run));
      if (over(run, held)) return;
    }

    // Zones, each in the order added; those on the run looked up once for them all.
    if (held.zones.size > 0) {
      let found: { who: Being; holder: H }[] | undefined;
      const holders = () => (found ??= holdersOf(run));
      for (const placed of [...held.zones.values()]) {
        if (held.zones.get(placed.zone.key) !== placed) continue;
        look(run, held, placed, holders);
        if (over(run, held)) return;
      }
    }

    // Timers whose time has come, soonest first; one that repeats as often as its time has come.
    for (;;) {
      let next: Timer<R> | undefined;
      for (const timer of held.timers)
        if (timer.at <= held.clock + 1e-9 && (!next || timer.at < next.at)) next = timer;
      if (!next) return;
      if (next.every !== undefined) next.at += next.every;
      else held.timers.delete(next);
      const fn = next.fn;
      call(run, 'timer', () => fn(run));
      if (over(run, held)) return;
    }
  }

  if (spec.pace !== false)
    every(spec.pace ?? 0.25, () => {
      for (const run of [...ofRun.keys()]) check(run);
    });

  function timer(run: R, seconds: number, fn: (run: R) => void, repeat: boolean): () => void {
    const held = heldOf(run);
    if (!held) return () => {};
    const gap = repeat ? Math.max(LEAST, seconds) : Math.max(0, seconds);
    const one: Timer<R> = { at: held.clock + gap, fn, ...(repeat ? { every: gap } : {}) };
    held.timers.add(one);
    return () => void held.timers.delete(one);
  }

  g.part({
    name: 'zones',
    line: (run) => {
      const held = ofRun.get(run);
      if (!held) return null;
      const words: string[] = [];
      if (held.zones.size > 0) words.push(plural(held.zones.size, 'zone', 'zones'));
      if (held.watched.size > 0)
        words.push(`${plural(held.watched.size, 'creature', 'creatures')} watched`);
      if (held.timers.size > 0) words.push(plural(held.timers.size, 'timer', 'timers'));
      return words.length > 0 ? words.join(', ') : null;
    },
    view: (run) => {
      const held = ofRun.get(run);
      if (!held) return null;
      return {
        zones: [...held.zones.values()].map((p) => ({ key: p.zone.key, inside: p.in.size })),
        watched: held.watched.size,
        timers: held.timers.size,
      };
    },
    // One gone from the run is out of every zone at once.
    left: (run, holder) => {
      const held = ofRun.get(run);
      if (!held || run.ending) return;
      for (const placed of [...held.zones.values()]) {
        const was = placed.in.get(holder.serial);
        if (!was || held.zones.get(placed.zone.key) !== placed) continue;
        placed.in.delete(holder.serial);
        const { zone } = placed;
        if (zone.leave) call(run, `${zone.key} leave`, () => zone.leave!(run, was.who, was.holder));
        if (over(run, held)) return;
      }
    },
    ended: (run) => void ofRun.delete(run),
  });

  return {
    add(run, zone) {
      heldOf(run)?.zones.set(zone.key, { zone, in: new Map() });
    },
    remove: (run, key) => ofRun.get(run)?.zones.delete(key) ?? false,
    inside: (run, key) =>
      [...(ofRun.get(run)?.zones.get(key)?.in.values() ?? [])].map((o) => o.who),
    watch(run, creature, slain) {
      const held = heldOf(run);
      if (!held) return () => {};
      const one: Watched<R> = { creature, slain };
      held.watched.add(one);
      return () => void held.watched.delete(one);
    },
    after: (run, seconds, fn) => timer(run, seconds, fn, false),
    every: (run, seconds, fn) => timer(run, seconds, fn, true),
    check,
  };
}
