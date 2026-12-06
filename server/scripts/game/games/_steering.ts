import type { Being, Creature, Spot } from '@uojs/server/scripting';
import type { Game, GameHolder, GameRun } from './_api.ts';
import type { Foe, Foes } from './_foes.ts';
import { WAYS } from './_layout.ts';
import { apart, wayTowards } from './_area.ts';

/**
 * Steering: how a run's creatures move, each by a way of its own.
 *
 * - `chase`: straight at its quarry (the nearest of those the game names, or one it picks), and on
 *   reaching it, the game's own doing (a touch, a bite). Stopped by a fence, a river or a wall for
 *   a while, it looks for a way round and walks some of it; with no way near enough, it is put
 *   back near the party (`relocate`), or the game does its own (a boss stepping through). Left far
 *   behind, it is brought nearer. Where the game says what may be broken (`breaks`: a wall the party
 *   built), one shut out from its quarry batters what stands before it instead, until it falls; or,
 *   with nothing before it, walks to where the game says it may break in (a door) and batters that.
 * - `flee`: away from the nearest, until its time to get away comes (`_foes` escapes).
 * - `route`: along a way the game lays (a flow of directions to a goal, or tiles in order), with
 *   an end the game says (a keep's gate breached). Held by someone in its way, it pushes past in a
 *   moment. One that flies goes straight over whatever lies between.
 * - `follow`: beside its owner, hunting what the game names near them (a familiar).
 *
 * A step's pace is the creature's own (seconds), slowed by `_foes` slowness and the game's own
 * (`pace`); one held fast (`_foes.held`, or the game's `held`) or on a field holding still does
 * not move.
 *
 * Driven either way: `think` (the creatures system asks the game's `steer` as each thinks, and is
 * told how long until it thinks again), or `walk` (the game's own round calls `walk(run)`, and each
 * moves as its time comes).
 *
 * What a step costs: one look-up of the creature, the game's quarries once, a distance to each of
 * them, and the step tried in up to five directions. Looking for a way round (the costly part) is
 * shared out: so many of a run's creatures a second (bosses always).
 */

export type Way = 'chase' | 'flee' | 'route' | 'follow';

/** One creature steered. */
export interface Mover<R, F, M> {
  readonly serial: number;
  readonly run: R;
  readonly creature: Creature;
  /** The foe it is, where it is one of `_foes`. */
  readonly foe: Foe<R, F> | undefined;
  readonly way: Way;
  /** It flies: over whatever lies between, on a route. */
  readonly flies: boolean;
  /** Its own step, seconds, where the game does not say one (`step`). */
  readonly step: number;
  /** The game's own, for one not a foe (a familiar's owner). */
  data: M;
}

/** A way laid for `route` movers. */
export interface Route<R, F, M> {
  /** Where it stands on the way (a tile's number, or a leg's): nothing if off it. */
  at(run: R, mover: Mover<R, F, M>): number | undefined;
  /** Off the way: put back on it (Siege: back to its gate). */
  off(run: R, mover: Mover<R, F, M>): void;
  /** Whether where it stands is the way's end. */
  ended(run: R, mover: Mover<R, F, M>, at: number): boolean;
  /** At the end: the game's doing (it is taken off, usually). */
  end(run: R, mover: Mover<R, F, M>): void;
  /** The directions (0 north round to 7) that lead on, best first: none if shut in. */
  ways(run: R, mover: Mover<R, F, M>, at: number): readonly number[];
  /** Held where it stands by someone in its way: whether it is at the end anyway (just before the gate). */
  endsHeld?(run: R, mover: Mover<R, F, M>, at: number): boolean;
  /** For one that flies: the spot it flies straight at. */
  toward?(run: R, mover: Mover<R, F, M>, at: number): { x: number; y: number };
  /** How many of the best directions it tries: 2 if not said. */
  tries?: number;
  /** Seconds held by someone in its way before it pushes past: 0.6 if not said. */
  pushPast?: number;
  /** Seconds before trying again when shut in: 0.5 if not said. */
  waitShut?: number;
  /** Seconds before trying again when held by someone: 0.15 if not said. */
  waitHeld?: number;
}

/** How `follow` movers keep beside their owner. */
export interface Follow<R, F, M> {
  /** Its owner, standing: nothing, and it waits (`idle`). */
  owner(run: R, mover: Mover<R, F, M>): Being | undefined;
  /** What it hunts near its owner: nothing, and it keeps beside them. */
  prey?(run: R, mover: Mover<R, F, M>, owner: Being): Being | undefined;
  /** Beside its prey: the game's doing (a bite). Seconds until it moves again: 0.25 if not said. */
  reached?(run: R, mover: Mover<R, F, M>, prey: Being, now: number): number | void;
  /** Whether it is done with (its owner gone from the run): it goes. */
  gone?(run: R, mover: Mover<R, F, M>): boolean;
  /** Further from its owner than this, it is put back beside them: 12 if not said. */
  leash?: number;
  /** Nearer its owner than this, with nothing to hunt, it waits: 2 if not said. */
  close?: number;
  /** Seconds a step towards its prey takes: 0.26 if not said. */
  hunt?: number;
  /** Seconds a step back towards its owner (or after being put back) takes: 0.3 if not said. */
  back?: number;
  /** Seconds it waits with nothing to do: 0.5 if not said. */
  idle?: number;
}

export interface SteeringSpec<R, F, M> {
  /** The run's foes: each spawned is steered (by `way`), each taken off is let go, and their slowness and holding count. */
  foes?: Foes<R, F, unknown>;
  /** How a foe spawned moves: `flee` for one that gets away, else `chase`, if not said. */
  way?(run: R, foe: Foe<R, F>): Way;
  /** Whether a foe spawned flies. */
  flies?(run: R, foe: Foe<R, F>): boolean;
  /** Driven by the creatures system asking `steer` (`think`, if not said), or by the game's round calling `walk`. */
  drive?: 'think' | 'walk';
  /** A creature's own step, seconds, now: the one it was added with if not said (0.4 for a foe added by itself). */
  step?(run: R, mover: Mover<R, F, M>): number;
  /** Its step now, seconds, slowed or quickened: its `step` times its `_foes` slowness if not said. */
  pace?(run: R, mover: Mover<R, F, M>): number;
  /** A step quicker than this is run: 0.4 if not said. */
  runBelow?: number;
  /** Those it may chase or flee: those on the run, in the world and alive, if not said. */
  quarries?(run: R): readonly Being[];
  /** The one it chases, of the quarries: the nearest if not said. */
  pick?(run: R, mover: Mover<R, F, M>, quarries: readonly Being[]): Being | undefined;
  /** Whether the whole field holds still: nothing moves. */
  still?(run: R): boolean;
  /** Whether one holds still now, beyond `_foes` holding (an hourglass, a boss gathering itself). Not for `follow`. */
  held?(run: R, mover: Mover<R, F, M>): boolean;
  /** Seconds before one held looks again: 0.3 if not said. */
  heldWait?: number;
  /** Seconds before one with no quarry looks again: 0.8 if not said. */
  noneWait?: number;
  /** How near is reached: 1 if not said. */
  reach?: number;
  /** A chaser beside its quarry (after facing it): the game's doing. Seconds until it moves again: 0.25 if not said. */
  reached?(run: R, mover: Mover<R, F, M>, quarry: Being, now: number): number | void;
  /** Further than this from every quarry as it steps, it is brought nearer: 24 if not said. */
  far?: number;
  /** Getting nowhere: after so many seconds (3), so many of a run a second may look for a way round (8; `first` always may), and so much of it is walked (12 steps). */
  stuck?: { seconds?: number; perSecond?: number; steps?: number };
  /**
   * Whether a chaser whose way straight on is blocked looks for a way round at its next step, rather
   * than after getting nowhere for `stuck.seconds`: for a field of walls (huts), where it would
   * otherwise press against one before going round. False if not said.
   */
  lookWhenBlocked?: boolean;
  /** Whether one may always look for a way round: a boss, if not said. */
  first?(run: R, mover: Mover<R, F, M>): boolean;
  /** One with no way round: the game's own doing, true if done (a boss stepping through). Else it is put back near the party. */
  unstick?(run: R, mover: Mover<R, F, M>, quarry: Being): boolean;
  /** Where one put back goes: so far (14 to 18 tiles) from one of the quarries, at random. */
  relocate?: { least?: number; most?: number };
  /**
   * What a chaser may break: where the tile straight before it, on its way to its quarry, holds
   * something the game says it may strike (`at`), and there is no way round, it faces that and
   * strikes it (`strike`) every so many seconds (`every`: 1 if not said) until it is gone, looking
   * again for a way round after so many strikes (`recheck`: 4 if not said). Shut out with nothing
   * to strike before it, it asks `wayIn`: where it may break in to its quarry (a door of the hut
   * they shut themselves in). It walks to beside that spot and batters it there the same way, for
   * as long as `wayIn` still names it and there is no way to its quarry. With no `wayIn`, or none
   * given, it is put back near the party (or the game's `unstick`) as any other.
   */
  breaks?: {
    at(run: R, mover: Mover<R, F, M>, spot: { x: number; y: number }): boolean;
    strike(run: R, mover: Mover<R, F, M>, spot: { x: number; y: number }): void;
    every?(run: R, mover: Mover<R, F, M>): number;
    recheck?: number;
    wayIn?(run: R, mover: Mover<R, F, M>, quarry: Being): { x: number; y: number } | undefined;
  };
  /** A spot so far from someone where one may stand: on the field within its edge if not said. */
  spot?(run: R, near: { x: number; y: number }, least: number, most: number): Spot;
  /** Every so many seconds (2), those gone are let go, those whose time is up get away, and chasers further than `beyond` (22) from every quarry are put back. False: the game calls `sweep`. */
  sweep?: { every?: number | false; beyond?: number };
  /** Whether a chaser stays where it is, however far (one summoning). */
  stays?(run: R, mover: Mover<R, F, M>): boolean;
  /** The way laid for `route` movers. */
  route?: Route<R, F, M>;
  /** How `follow` movers keep beside their owner. */
  follow?: Follow<R, F, M>;
  /** One let go: by `remove`, gone, or the run ended. */
  removed?(run: R, mover: Mover<R, F, M>): void;
}

export interface Steering<R, F, M> {
  /** A creature steered on a run, by a way. Its foe is found by its serial, where it is one. */
  add(
    run: R,
    creature: Creature,
    how: { way: Way; step?: number; flies?: boolean; data?: M },
  ): Mover<R, F, M> | undefined;
  /** One let go: and, with `remove`, taken out of the world (a foe is taken off through `_foes`). */
  remove(serial: number, remove?: boolean): void;
  get(serial: number): Mover<R, F, M> | undefined;
  has(serial: number): boolean;
  /** Those of a run, oldest first: live, not a copy. */
  of(run: R): ReadonlyMap<number, Mover<R, F, M>>;
  /** For the creatures system (`drive: 'think'`): moves it, and says how long until it thinks again, in milliseconds. */
  steer(self: Creature): number | undefined;
  /** For the game's round (`drive: 'walk'`): each of a run moves as its time comes. */
  walk(run: R): void;
  /** Those gone let go, those whose time is up away, those far brought nearer: as of these quarries, or the run's. */
  sweep(run: R, quarries?: readonly Being[]): void;
  /** One put back near one of the quarries, at random, and woken. */
  relocate(run: R, mover: Mover<R, F, M>): void;
  /** A step towards a spot: straight, or to either side, or wider. */
  stepTowards(self: Creature, target: { x: number; y: number }, step: number): void;
}

/** The direction, 0 north round by the east to 7, that goes most nearly so far across and down. */
export const directionTowards = wayTowards;
export { apart };

/** The order turns are tried in: straight, a little either side, then wider. */
const TURNS = [0, 1, 7, 2, 6] as const;

interface Moving<R, F, M> extends Mover<R, F, M> {
  nextAt: number;
  /** Where it last got somewhere, how near its quarry it was then, and when. */
  progress: { x: number; y: number; apart: number; since: number } | undefined;
  /** The way round what stopped it, as it walks it. */
  path: number[] | undefined;
  /** Since when someone has held it where it stands, on a route. */
  heldSince: number | undefined;
  /**
   * What it is battering, shut out from its quarry, and how many strikes since it last looked for a
   * way; `in` for the way in the game gave (`wayIn`).
   */
  breaking?: { x: number; y: number; strikes: number; in?: boolean } | undefined;
  /** Where it walks to break in (`wayIn`), shut out from its quarry. */
  goingIn?: { x: number; y: number } | undefined;
  /** For tiles in order: the next to reach. */
  leg: number | undefined;
}

interface RunSteering<R, F, M> {
  movers: Map<number, Moving<R, F, M>>;
  /** Ways looked for this second. */
  looked: { second: number; count: number };
}

/**
 * A route along tiles in order: each reached in turn (straight, or a little either side), the
 * game's `end` told at the last.
 */
export function along<R, F, M>(
  tiles: (run: R, mover: Mover<R, F, M>) => readonly { x: number; y: number }[],
  end: (run: R, mover: Mover<R, F, M>) => void,
): Route<R, F, M> {
  const legOf = (mover: Mover<R, F, M>): number => (mover as Moving<R, F, M>).leg ?? 0;
  const at = (run: R, mover: Mover<R, F, M>): number => {
    const list = tiles(run, mover);
    let leg = legOf(mover);
    while (leg < list.length && apart(list[leg]!, mover.creature) === 0) leg++;
    (mover as Moving<R, F, M>).leg = leg;
    return leg;
  };
  return {
    at,
    off: () => {},
    ended: (run, mover, leg) => leg >= tiles(run, mover).length,
    end,
    ways: (run, mover, leg) => {
      const next = tiles(run, mover)[leg];
      if (!next) return [];
      const c = mover.creature;
      const towards = directionTowards(next.x - c.x, next.y - c.y);
      return TURNS.slice(0, 3).map((turn) => (towards + turn) & 7);
    },
    toward: (run, mover, leg) => tiles(run, mover)[leg] ?? mover.creature,
  };
}

/** Takes up steering for a game's runs. Call it once, as the game begins, after its foes. */
export function steering<
  R extends GameRun<H>,
  H extends GameHolder,
  F = unknown,
  M = undefined,
  O extends string = string,
>(g: Game<R, H, O>, spec: SteeringSpec<R, F, M> = {}): Steering<R, F, M> {
  const { engine, shard } = g.tools;
  const ofRun = new Map<R, RunSteering<R, F, M>>();
  const bySerial = new Map<number, Moving<R, F, M>>();
  const EMPTY: ReadonlyMap<number, Mover<R, F, M>> = new Map();
  const drive = spec.drive ?? 'think';
  const runBelow = spec.runBelow ?? 0.4;
  const heldWait = spec.heldWait ?? 0.3;
  const noneWait = spec.noneWait ?? 0.8;
  const reach = spec.reach ?? 1;
  const farAway = spec.far ?? 24;
  const stuckSeconds = spec.stuck?.seconds ?? 3;
  const perSecond = spec.stuck?.perSecond ?? 8;
  const wayLength = spec.stuck?.steps ?? 12;
  const least = spec.relocate?.least ?? 14;
  const most = spec.relocate?.most ?? 18;
  const beyond = spec.sweep?.beyond ?? 22;
  const foes = spec.foes;

  const stateOf = (run: R): RunSteering<R, F, M> => {
    let state = ofRun.get(run);
    if (!state) ofRun.set(run, (state = { movers: new Map(), looked: { second: -1, count: 0 } }));
    return state;
  };
  const call = (run: R, what: string, fn: () => void): void =>
    void engine.attempt(`${g.spec.system} steering, field ${run.field.number}, ${what}`, fn);

  /** Those on the run, in the world and alive. */
  function holdersStanding(run: R): Being[] {
    const out: Being[] = [];
    for (const holder of g.present(run)) {
      const one = shard.being(holder.serial);
      if (one && !one.dead) out.push(one);
    }
    return out;
  }
  const quarriesOf = (run: R): readonly Being[] =>
    spec.quarries ? spec.quarries(run) : holdersStanding(run);

  /** A spot on the field, so far from someone, where something may stand. */
  function spotNear(run: R, from: { x: number; y: number }, low: number, high: number): Spot {
    if (spec.spot) return spec.spot(run, from, low, high);
    const room = run.instance.room;
    const edge = g.spec.fields.edge ?? 0;
    const x0 = room.x + edge;
    const y0 = room.y + edge;
    const x1 = room.x + room.width - 1 - edge;
    const y1 = room.y + room.height - 1 - edge;
    for (let tries = 0; tries < 8; tries++) {
      const angle = Math.random() * Math.PI * 2;
      const far = low + Math.random() * (high - low);
      const x = Math.min(x1, Math.max(x0, Math.round(from.x + Math.cos(angle) * far)));
      const y = Math.min(y1, Math.max(y0, Math.round(from.y + Math.sin(angle) * far)));
      if (apart({ x, y }, from) < Math.min(low, 6)) continue;
      const z = engine.standableZ({ map: room.map, x, y });
      if (z !== undefined) return { map: room.map, x, y, z };
    }
    return { map: room.map, x: from.x, y: from.y };
  }

  function drop(m: Moving<R, F, M>, removeCreature: boolean): void {
    if (bySerial.get(m.serial) !== m) return;
    bySerial.delete(m.serial);
    ofRun.get(m.run)?.movers.delete(m.serial);
    if (removeCreature && !m.creature.gone) m.creature.remove();
    if (spec.removed) call(m.run, 'removed', () => spec.removed!(m.run, m));
  }
  /** One done with: a foe taken off through its foes, anything else out of the world. */
  function goes(m: Moving<R, F, M>): void {
    if (m.foe && foes?.get(m.serial) === m.foe) foes.forget(m.run, m.foe);
    drop(m, true);
  }

  function add(
    run: R,
    creature: Creature,
    how: { way: Way; step?: number; flies?: boolean; data?: M },
    foe = foes?.get(creature.serial),
  ): Moving<R, F, M> | undefined {
    if (run.ending || creature.gone) return undefined;
    const old = bySerial.get(creature.serial);
    if (old) drop(old, false);
    const step = how.step ?? 0.4;
    const m: Moving<R, F, M> = {
      serial: creature.serial,
      run,
      creature,
      foe: foe && foe.run === run ? foe : undefined,
      way: how.way,
      flies: how.flies === true,
      step,
      data: how.data as M,
      nextAt: engine.now() + step,
      progress: undefined,
      path: undefined,
      heldSince: undefined,
      leg: undefined,
    };
    stateOf(run).movers.set(m.serial, m);
    bySerial.set(m.serial, m);
    return m;
  }

  if (foes)
    foes.listen({
      spawned: (run, foe) => {
        const way = spec.way ? spec.way(run, foe) : foe.escapesAt !== undefined ? 'flee' : 'chase';
        const m = add(run, foe.creature, { way, flies: spec.flies?.(run, foe) ?? false }, foe);
        // Its own step, as the game says it, from the first.
        if (m && spec.step) {
          (m as { step: number }).step = spec.step(run, m);
          m.nextAt = engine.now() + m.step;
        }
      },
      forgotten: (_run, foe) => {
        const m = bySerial.get(foe.serial);
        if (m && m.foe === foe) drop(m, false);
      },
    });

  const stepOf = (run: R, m: Moving<R, F, M>): number => (spec.step ? spec.step(run, m) : m.step);
  function paceOf(run: R, m: Moving<R, F, M>): number {
    if (spec.pace) return spec.pace(run, m);
    const step = stepOf(run, m);
    if (!m.foe || !foes) return step;
    const share = foes.slowed(m.foe);
    return share > 0 ? step / (1 - share) : step;
  }
  const heldNow = (run: R, m: Moving<R, F, M>, now: number): boolean =>
    (m.foe !== undefined && now < m.foe.heldUntil) || (spec.held?.(run, m) ?? false);

  /** A step towards a spot: straight, or to either side, or wider. */
  /** A step towards a spot: straight on if it may, else the nearest way aside. Whether it went straight on. */
  function stepTowards(self: Creature, target: { x: number; y: number }, step: number): boolean {
    const towards = directionTowards(target.x - self.x, target.y - self.y);
    const running = step < runBelow;
    for (const turn of TURNS) if (self.step((towards + turn) & 7, running)) return turn === 0;
    return false;
  }

  function relocate(run: R, m: Mover<R, F, M>): void {
    const all = quarriesOf(run);
    const centre = all[Math.floor(Math.random() * all.length)];
    if (!centre || m.creature.gone) return;
    m.creature.moveTo(spotNear(run, centre, least, most));
    const moving = m as Moving<R, F, M>;
    moving.progress = undefined;
    moving.path = undefined;
    moving.breaking = undefined;
    moving.goingIn = undefined;
    g.tools.use<{ wake(self: Creature): void }>('creatures')?.wake(m.creature);
  }

  /** Whether one stuck may look for a way round now: the first always may; the rest take turns. */
  function mayLook(run: R, m: Moving<R, F, M>): boolean {
    if (spec.first ? spec.first(run, m) : m.foe?.boss === true) return true;
    const second = Math.floor(engine.now());
    const looked = stateOf(run).looked;
    if (looked.second !== second) {
      looked.second = second;
      looked.count = 1;
      return true;
    }
    if (looked.count >= perSecond) return false;
    looked.count++;
    return true;
  }

  function nearest(run: R, m: Moving<R, F, M>, all: readonly Being[]): Being | undefined {
    if (spec.pick) return spec.pick(run, m, all);
    let target: Being | undefined;
    let best = Infinity;
    for (const one of all) {
      const far = apart(one, m.creature);
      if (far < best) {
        best = far;
        target = one;
      }
    }
    return target;
  }

  /** The tile straight before one on its way to its quarry, if the game says it may be broken. */
  function breakable(
    run: R,
    m: Moving<R, F, M>,
    target: Being,
  ): { x: number; y: number } | undefined {
    const breaks = spec.breaks;
    if (!breaks) return undefined;
    const self = m.creature;
    const towards = directionTowards(target.x - self.x, target.y - self.y);
    const [dx, dy] = WAYS[towards]!;
    const spot = { x: self.x + dx, y: self.y + dy };
    return breaks.at(run, m, spot) ? spot : undefined;
  }

  /** One strike at what it batters: facing it. Seconds until it strikes again. */
  function batter(run: R, m: Moving<R, F, M>, spot: { x: number; y: number }): number {
    const self = m.creature;
    self.face(directionTowards(spot.x - self.x, spot.y - self.y));
    spec.breaks!.strike(run, m, spot);
    m.progress = undefined;
    m.path = undefined;
    return spec.breaks!.every?.(run, m) ?? 1;
  }

  /** The way in the game gives to a quarry, if it is still this spot. */
  const stillWayIn = (
    run: R,
    m: Moving<R, F, M>,
    target: Being,
    spot: { x: number; y: number },
  ) => {
    const into = spec.breaks?.wayIn?.(run, m, target);
    return into !== undefined && into.x === spot.x && into.y === spot.y;
  };

  /**
   * On its way to break in where the game said: beside it, it batters it; on its way, a step of
   * the way there. Nothing if it is let go of: the way in gone, or no way to it.
   */
  function goIn(
    run: R,
    m: Moving<R, F, M>,
    target: Being,
    step: number,
    running: boolean,
  ): number | undefined {
    const self = m.creature;
    const spot = m.goingIn!;
    if (!spec.breaks?.at(run, m, spot) || !stillWayIn(run, m, target, spot)) {
      m.goingIn = undefined;
      m.path = undefined;
      return undefined;
    }
    if (apart(self, spot) <= 1) {
      m.goingIn = undefined;
      m.breaking = { ...spot, strikes: 1, in: true };
      return batter(run, m, m.breaking);
    }
    if (m.path && m.path.length > 0 && self.step(m.path.shift()!, running)) return step;
    if (!mayLook(run, m)) {
      stepTowards(self, spot, step);
      return step;
    }
    const way = self.pathTo(spot);
    if (way === undefined) {
      // No way to it either: shut in, as any other.
      m.goingIn = undefined;
      m.path = undefined;
      if (!(spec.unstick?.(run, m, target) ?? false)) relocate(run, m);
      return step;
    }
    m.path = way.slice(0, wayLength);
    if (m.path.length > 0 && self.step(m.path.shift()!, running)) return step;
    stepTowards(self, spot, step);
    return step;
  }

  /** Shut out with nothing before it to break: the way in the game gives, walked to. */
  function wayIn(
    run: R,
    m: Moving<R, F, M>,
    target: Being,
    step: number,
    running: boolean,
  ): number | undefined {
    const into = spec.breaks?.wayIn?.(run, m, target);
    if (!into || !spec.breaks!.at(run, m, into)) return undefined;
    m.goingIn = { x: into.x, y: into.y };
    m.path = undefined;
    m.progress = undefined;
    return goIn(run, m, target, step, running);
  }

  function chase(run: R, m: Moving<R, F, M>, target: Being, step: number, now: number): number {
    const self = m.creature;
    const running = step < runBelow;
    // Battering what shuts it out: again while it stands, until it is time to look for a way again.
    if (m.breaking) {
      const at = m.breaking;
      if (
        spec.breaks?.at(run, m, at) &&
        apart(self, at) <= 1 &&
        (!at.in || stillWayIn(run, m, target, at))
      ) {
        if (at.strikes < (spec.breaks.recheck ?? 4)) {
          at.strikes++;
          return batter(run, m, at);
        }
        // Breaking in: it looks again for a way to its quarry, and with none batters on.
        if (at.in && (!mayLook(run, m) || self.pathTo(target) === undefined)) {
          at.strikes = 1;
          return batter(run, m, at);
        }
      }
      m.breaking = undefined;
    }
    // On its way to break in.
    if (m.goingIn) {
      const wait = goIn(run, m, target, step, running);
      if (wait !== undefined) return wait;
    }
    const near = apart(self, target);
    const was = m.progress;
    if (!was || near <= was.apart - 2 || apart(self, was) > 3)
      m.progress = { x: self.x, y: self.y, apart: near, since: now };
    // On its way round something: the next step of it, or, blocked, back to coming straight on.
    if (m.path && m.path.length > 0) {
      if (self.step(m.path.shift()!, running)) return step;
      m.path = undefined;
    }
    if (now - m.progress!.since >= stuckSeconds) {
      if (!mayLook(run, m)) {
        // Too many looking at once: it looks again in a moment.
        m.progress!.since = now - stuckSeconds + 1;
        stepTowards(self, target, step);
        return step;
      }
      m.progress = { x: self.x, y: self.y, apart: near, since: now };
      const way = self.pathTo(target);
      if (way === undefined) {
        const before = breakable(run, m, target);
        if (before) {
          m.breaking = { ...before, strikes: 1 };
          return batter(run, m, m.breaking);
        }
        const going = wayIn(run, m, target, step, running);
        if (going !== undefined) return going;
        if (!(spec.unstick?.(run, m, target) ?? false)) relocate(run, m);
        m.progress = undefined;
        m.path = undefined;
        return step;
      }
      m.path = way.slice(0, wayLength);
      if (m.path.length > 0 && self.step(m.path.shift()!, running)) return step;
    }
    // Something it may break straight before it: a way round, if there is one; else it batters it.
    const before = breakable(run, m, target);
    if (before && mayLook(run, m)) {
      const way = self.pathTo(target);
      if (way === undefined) {
        m.breaking = { ...before, strikes: 1 };
        return batter(run, m, m.breaking);
      }
      m.path = way.slice(0, wayLength);
      if (m.path.length > 0 && self.step(m.path.shift()!, running)) return step;
    }
    // Blocked straight on, where the game asks: it looks for a way round at its next step.
    if (!stepTowards(self, target, step) && spec.lookWhenBlocked && m.progress)
      m.progress.since = Math.min(m.progress.since, now - stuckSeconds);
    return step;
  }

  function route(run: R, m: Moving<R, F, M>, way: Route<R, F, M>, now: number): number {
    const c = m.creature;
    const pace = paceOf(run, m);
    const at = way.at(run, m);
    if (at === undefined) {
      // Carried off the way somehow: back onto it.
      way.off(run, m);
      return pace;
    }
    if (way.ended(run, m, at)) {
      way.end(run, m);
      return pace;
    }
    if (m.flies && way.toward) {
      const goal = way.toward(run, m, at);
      const dx = Math.sign(goal.x - c.x);
      const dy = Math.sign(goal.y - c.y);
      const dir = WAYS.findIndex(([wx, wy]) => wx === dx && wy === dy);
      if (dir >= 0) c.face(dir);
      c.moveTo({ x: c.x + dx, y: c.y + dy });
      return pace;
    }
    const ways = way.ways(run, m, at);
    if (ways.length === 0) return way.waitShut ?? 0.5;
    const running = pace < runBelow;
    for (const dir of ways.slice(0, way.tries ?? 2))
      if (c.step(dir, running)) {
        m.heldSince = undefined;
        return pace;
      }
    // Someone stands in its way: where that is the end anyway, it is in; elsewhere, a moment later, it pushes past.
    m.heldSince ??= now;
    if (way.endsHeld?.(run, m, at)) {
      way.end(run, m);
      return pace;
    }
    if (now - m.heldSince >= (way.pushPast ?? 0.6)) {
      const [dx, dy] = WAYS[ways[0]!]!;
      c.face(ways[0]!);
      c.moveTo({ x: c.x + dx, y: c.y + dy });
      m.heldSince = undefined;
      return pace;
    }
    return way.waitHeld ?? 0.15;
  }

  function follow(run: R, m: Moving<R, F, M>, how: Follow<R, F, M>, now: number): number {
    const self = m.creature;
    const owner = how.owner(run, m);
    if (!owner) return how.idle ?? 0.5;
    const back = how.back ?? 0.3;
    if (apart(self, owner) > (how.leash ?? 12)) {
      self.moveTo({ x: owner.x + 1, y: owner.y });
      return back;
    }
    const prey = how.prey?.(run, m, owner);
    if (!prey) {
      if (apart(self, owner) > (how.close ?? 2)) {
        stepTowards(self, owner, back);
        return back;
      }
      return how.idle ?? 0.5;
    }
    if (apart(prey, self) <= 1) {
      self.face(directionTowards(prey.x - self.x, prey.y - self.y));
      return how.reached?.(run, m, prey, now) ?? 0.25;
    }
    const hunt = how.hunt ?? 0.26;
    stepTowards(self, prey, hunt);
    return hunt;
  }

  /** One creature's move, now: seconds until its next. */
  function move(m: Moving<R, F, M>, now: number): number {
    const run = m.run;
    if (m.way === 'follow') {
      const how = spec.follow;
      if (!how || how.gone?.(run, m)) {
        goes(m);
        return 1;
      }
      if (spec.still?.(run)) return heldWait;
      return follow(run, m, how, now);
    }
    if (spec.still?.(run) || heldNow(run, m, now)) {
      // Held still is not stuck: it is judged afresh once it moves again.
      m.progress = undefined;
      return heldWait;
    }
    if (m.way === 'route') {
      if (!spec.route) return noneWait;
      return route(run, m, spec.route, now);
    }
    const all = quarriesOf(run);
    const target = nearest(run, m, all);
    if (!target) return noneWait;
    const self = m.creature;
    if (m.way === 'flee') {
      // It runs from whoever is nearest, and gets away in the end.
      if (m.foe && foes?.escapeDue(m.foe)) {
        foes.escape(run, m.foe);
        return 1;
      }
      const pace = paceOf(run, m);
      const away = directionTowards(self.x - target.x, self.y - target.y);
      const running = pace < runBelow;
      for (const turn of TURNS) if (self.step((away + turn) & 7, running)) break;
      return pace;
    }
    const near = apart(target, self);
    if (near > farAway) {
      relocate(run, m);
      return stepOf(run, m);
    }
    if (near <= reach) {
      m.progress = undefined;
      m.path = undefined;
      m.breaking = undefined;
      m.goingIn = undefined;
      const towards = directionTowards(target.x - self.x, target.y - self.y);
      if (self.facing !== towards) self.face(towards);
      return spec.reached?.(run, m, target, now) ?? 0.25;
    }
    return chase(run, m, target, paceOf(run, m), now);
  }

  function steer(self: Creature): number | undefined {
    const m = bySerial.get(self.serial);
    if (!m || m.run.ending) {
      // One of a run that is gone: it goes too.
      if (m) goes(m);
      else if (!self.gone) self.remove();
      return 1000;
    }
    if (drive === 'walk') return 2000;
    // Not wrapped: the creatures system's own timer keeps a fault to this one thought, and a
    // wrapper for every step of every creature would cost more than the step.
    return Math.round(move(m, engine.now()) * 1000);
  }

  function walk(run: R): void {
    const state = ofRun.get(run);
    if (!state || run.ending) return;
    const now = engine.now();
    for (const m of [...state.movers.values()]) {
      if (run.ending) return;
      if (state.movers.get(m.serial) !== m) continue;
      if (m.creature.gone) {
        goes(m);
        continue;
      }
      // A hair's leeway: a step due on this round's clock, by sums that come out a hair over, is taken now.
      if (now < m.nextAt - 1e-6) continue;
      let wait = 1;
      call(run, 'walk', () => {
        wait = move(m, now);
      });
      m.nextAt = now + wait;
    }
  }

  function sweep(run: R, quarries?: readonly Being[]): void {
    const state = ofRun.get(run);
    if (!state || run.ending) return;
    const up = quarries ?? quarriesOf(run);
    for (const m of [...state.movers.values()]) {
      if (run.ending) return;
      if (state.movers.get(m.serial) !== m || m.way === 'route' || m.way === 'follow') continue;
      if (m.creature.gone) {
        goes(m);
        continue;
      }
      // One that gets away does, whether or not it is near enough anyone to be stirring.
      if (m.way === 'flee') {
        if (m.foe && foes?.escapeDue(m.foe)) foes.escape(run, m.foe);
        continue;
      }
      if (spec.stays?.(run, m)) continue;
      if (up.every((one) => apart(one, m.creature) > beyond)) relocate(run, m);
    }
  }

  const every = spec.sweep?.every ?? 2;
  if (every !== false)
    g.tools.every(every, () => {
      for (const run of [...ofRun.keys()])
        if (!spec.still?.(run)) call(run, 'sweep', () => sweep(run));
    });

  g.part({
    name: 'steering',
    line: (run) => {
      const state = ofRun.get(run);
      if (!state || state.movers.size === 0) return null;
      const counts: Record<Way, number> = { chase: 0, flee: 0, route: 0, follow: 0 };
      let round = 0;
      for (const m of state.movers.values()) {
        counts[m.way]++;
        if (m.path && m.path.length > 0) round++;
      }
      const words = (
        [
          ['chase', 'chasing'],
          ['flee', 'fleeing'],
          ['route', 'on the way'],
          ['follow', 'following'],
        ] as const
      )
        .filter(([way]) => counts[way] > 0)
        .map(([way, word]) => `${counts[way]} ${word}`);
      if (round > 0) words.push(`${round} finding a way round`);
      return `${state.movers.size} moving: ${words.join(', ')}`;
    },
    view: (run) => {
      const state = ofRun.get(run);
      if (!state) return null;
      const counts: Record<Way, number> = { chase: 0, flee: 0, route: 0, follow: 0 };
      let round = 0;
      for (const m of state.movers.values()) {
        counts[m.way]++;
        if (m.path && m.path.length > 0) round++;
      }
      return { moving: state.movers.size, ...counts, findingWay: round };
    },
    // Every one of the run let go, and those not foes (a foe goes with its foes) out of the world.
    ended: (run) => {
      const state = ofRun.get(run);
      if (!state) return;
      for (const m of [...state.movers.values()]) drop(m, !m.foe || foes?.get(m.serial) !== m.foe);
      ofRun.delete(run);
    },
  });

  return {
    add: (run, creature, how) => add(run, creature, how),
    remove(serial, removeCreature = false) {
      const m = bySerial.get(serial);
      if (!m) return;
      if (removeCreature) goes(m);
      else drop(m, false);
    },
    get: (serial) => bySerial.get(serial),
    has: (serial) => bySerial.has(serial),
    of: (run) => ofRun.get(run)?.movers ?? EMPTY,
    steer,
    walk,
    sweep,
    relocate,
    stepTowards,
  };
}
