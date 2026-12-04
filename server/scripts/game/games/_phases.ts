import type { Being, Creature, Spot, Thing } from '@uojs/server/scripting';
import {
  column,
  previews,
  progress,
  text,
  window,
  type BoxProps,
  type Node,
} from '../_ui/index.ts';
import type { Game, GameHolder, GameRun } from './_api.ts';
import { apart, areaWords, inArea, type Area } from './_area.ts';

/**
 * Phases: a run as stages, one after another. Hold out for so long; slay something; collect so
 * many; protect something; take and hold a place; bring someone somewhere; carry flags home; or
 * anything the game counts for itself. Each may have a time to be done in: a stage held out (or
 * protected) is won as its time runs out, any other is lost if its time runs out first. Any stage
 * may also be lost when the game says (`failed`: the keep fallen). Every stage done, the run is
 * won. The library ends the run with the game's outcome for either, and gives the game's window of
 * the run a line and a bar for the stage it is in (`phaseBar`).
 *
 * Who counts as on the run for the stages that look at where people stand (taking a place,
 * walking a flag in, an escort following): those on it, in the world, alive and not fallen (the
 * game says who has fallen, `down`).
 */

/** Someone on a run, as the game keeps them. */
type HolderOf<R> = R extends GameRun<infer H> ? H : GameHolder;

interface PhaseBase<R> {
  /** What the stage is called, as the party sees it: "Hold out", "Slay the lich". */
  name: string;
  /** Said to the party as the stage begins. */
  says?: string;
  /** Lost the moment this is true (the keep fallen), whatever else the stage is. */
  failed?(run: R): boolean;
}

/** One stage of a run. */
export type Phase<R> =
  /** Done when its time is up. */
  | (PhaseBase<R> & { kind: 'hold'; seconds: number })
  /** Done when the game says (the boss slain); lost if its time, if it has one, runs out first. */
  | (PhaseBase<R> & {
      kind: 'slay';
      done(run: R): boolean;
      seconds?: number;
      /** How far along, as [done, of]: shown on its bar. */
      progress?(run: R): readonly [number, number];
    })
  /** Done when so many are counted (`count`); lost if its time, if it has one, runs out first. */
  | (PhaseBase<R> & { kind: 'collect'; need: number | ((run: R) => number); seconds?: number })
  /** Done when the game says, with what it counts as how far along. */
  | (PhaseBase<R> & {
      kind: 'custom';
      done(run: R): boolean;
      progress?(run: R): readonly [number, number];
      seconds?: number;
    })
  /**
   * Something kept safe until its time is up: lives, taken one or more at a time by the game
   * (`hit`: one of the horde in at the gate), and lost when they are spent; or a creature, lost
   * when it is dead or gone; or both. Won as its time runs out, as a stage held out is; with no
   * time, it lasts until the game says it is done (`next`).
   */
  | (PhaseBase<R> & {
      kind: 'protect';
      seconds?: number;
      /** How many lives, asked as the stage begins. */
      lives?: number | ((run: R) => number);
      /** What is kept alive: the stage is lost when this is nothing, dead or gone. */
      target?(run: R): Being | undefined;
    })
  /**
   * A place taken and held: the time builds while someone on the run stands in it, and the stage
   * is won once it has been held so many seconds. With sides, only one side there counts; two
   * sides there contest it, and the time stands still (or, `reset`, every side's begins again).
   * Each side keeps its own time; the side that holds it is told to the game's `done`.
   */
  | (PhaseBase<R> & {
      kind: 'capture';
      area: Area;
      /** Seconds it must be held. */
      seconds: number;
      /** The time it must be taken in: lost if it runs out first. Any time if not said. */
      within?: number;
      /** The side someone is on: nothing counts them for no side. No sides if not said. */
      sideOf?(run: R, holder: HolderOf<R>): string | undefined;
      /** What two sides there at once do: stand the time still (`pause`, if not said), or start every side's again (`reset`). */
      contested?: 'pause' | 'reset';
    })
  /**
   * Someone brought somewhere: won when the creature stands in the area, lost if it dies or is
   * gone. With `follow`, the library walks it after the nearest one on the run within 12 tiles;
   * otherwise the game moves it itself. It is the game's own creature (`owns`), so that nothing
   * else steers it.
   */
  | (PhaseBase<R> & {
      kind: 'escort';
      who(run: R): Creature | undefined;
      to: Area;
      follow?: boolean;
      seconds?: number;
    })
  /**
   * Flags carried home: one laid at a spot, taken up by walking onto it, its carrier marked for
   * everyone to see (a hue) with the flag gone from the ground. The carrier walking into the area
   * brings it in, and counts one; a new one is laid at the spot until enough are brought. A
   * carrier who falls, leaves the run or goes out of the world drops it where they were. Flags
   * lying are taken away as the stage or the run ends.
   */
  | (PhaseBase<R> & {
      kind: 'carry';
      /** Where each flag is laid. */
      from: Spot;
      /** Where it is brought. */
      to: Area;
      /** How many must be brought: 1 if not said. */
      need?: number | ((run: R) => number);
      /** What a flag is made as: an item kind or a graphic. A standing flag (0x160B) if not said. */
      flag?: string | number;
      /** The flag's hue. */
      hue?: number;
      /** What the flag is called in the words said: "the flag" if not said. */
      called?: string;
      /** The hue its carrier is shown in while they carry it (not saved), or false for none: 1161 if not said. */
      mark?: number | false;
      seconds?: number;
      /** Whether the library says nothing as a flag is taken, dropped or brought in (the game saying it itself). */
      quiet?: boolean;
      /** A flag taken up. */
      taken?(run: R, holder: HolderOf<R>): void;
      /** A flag dropped where its carrier was. */
      dropped?(run: R, holder: HolderOf<R>): void;
      /** A flag brought in: how many now. */
      brought?(run: R, holder: HolderOf<R>, brought: number): void;
    });

export interface PhasesSpec<R, O> {
  /** A run's stages, in order: asked once, as it starts. */
  phases(run: R): readonly Phase<R>[];
  /** How the run ends when every stage is done. */
  won: O | ((run: R) => O);
  /** How it ends when a stage's time runs out before it is done (never a stage held out), or it is failed. */
  lost: O | ((run: R, phase: Phase<R>, index: number) => O);
  /** Whether the run's clock stands still now (the field held while someone chooses): no stage's time runs meanwhile. */
  held?(run: R): boolean;
  /** Whether someone on the run has fallen (`revive`'s `down`): they hold no place, carry no flag and are followed by nobody. */
  down?(run: R, holder: HolderOf<R>): boolean;
  /** How often, in seconds, the stage is checked for done and its time: a quarter of a second if not said. */
  pace?: number;
  /** A stage has begun. */
  entered?(run: R, phase: Phase<R>, index: number): void;
  /** A stage is done: called before the next begins, or the run is won. A place taken with sides says the side that took it. */
  done?(run: R, phase: Phase<R>, index: number, winner?: string): void;
}

/** What staff see of a stage that is more than a count: lives, a place held, an escort, flags. */
export type PhaseObjective =
  | {
      kind: 'protect';
      lives: number | null;
      livesMax: number | null;
      target: {
        serial: number;
        name: string;
        hits: number;
        hitsMax: number;
        x: number;
        y: number;
      } | null;
    }
  | {
      kind: 'capture';
      area: string;
      seconds: number;
      /** Seconds held, by side ("" where there are no sides). */
      held: Record<string, number>;
      /** Who stands in it alone now: a side ("" with none), or nobody. */
      holding: string | null;
      contested: boolean;
    }
  | {
      kind: 'escort';
      to: string;
      who: {
        serial: number;
        name: string;
        hits: number;
        hitsMax: number;
        x: number;
        y: number;
        map: number;
      } | null;
      /** Tiles from the area, where the area says (not one of tiles of its own). */
      away: number | null;
      following: { serial: number; name: string } | null;
    }
  | {
      kind: 'carry';
      to: string;
      brought: number;
      need: number;
      carrier: { serial: number; name: string } | null;
      /** Where the flag lies, if it lies on the ground. */
      lying: { x: number; y: number } | null;
    };

/** Where a run is: its stage, how far along, and the time it has left (for a stage with a time). */
export interface PhaseOf<R> {
  index: number;
  /** How many stages in all. */
  of: number;
  phase: Phase<R>;
  progress: readonly [number, number] | null;
  secondsLeft: number | null;
  /** For a stage that protects, takes a place, escorts or carries: what it stands at. */
  objective?: PhaseObjective;
}

/** What a run's window shows of its stage: a line, and a bar if there is anything to fill one. */
export interface PhaseHud {
  line: string;
  bar: { value: number; max: number } | null;
}

export interface Phases<R> {
  /** The run's first stage begins now. */
  start(run: R): void;
  /** The stage is done now, whatever it is: on to the next, or the run won. */
  next(run: R): void;
  /** So many more counted towards a stage that collects (1 if not said): done once there are enough. */
  count(run: R, n?: number): void;
  /**
   * So many lives taken from a stage that protects (1 if not said): lost at once when none are
   * left. The lives left; nothing in a stage with no lives.
   */
  hit(run: R, n?: number): number | undefined;
  /** More time for the stage (or less, below 0). */
  addTime(run: R, seconds: number): void;
  of(run: R): PhaseOf<R> | undefined;
  /** The line and bar for the run's window. */
  hud(run: R): PhaseHud | undefined;
  /** Lets the run go without ending it: its stages stop, and any flag is taken away. */
  stop(run: R): void;
}

const clock = (seconds: number): string => {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
/** The way to face to go from one place towards another: 0 north, round by the east to 7. */
const directionTowards = (dx: number, dy: number): number => {
  const sx = Math.sign(dx);
  const sy = Math.sign(dy);
  if (sx === 0) return sy < 0 ? 0 : 4;
  if (sy === 0) return sx > 0 ? 2 : 6;
  if (sx > 0) return sy < 0 ? 1 : 3;
  return sy < 0 ? 7 : 5;
};
/** How many steps from a spot into an area; nothing for an area of tiles of its own. */
const awayFrom = (area: Area, at: { x: number; y: number }): number | null => {
  if ('box' in area) {
    const [x, y, width, height] = area.box;
    const dx = at.x < x ? x - at.x : at.x >= x + width ? at.x - (x + width - 1) : 0;
    const dy = at.y < y ? y - at.y : at.y >= y + height ? at.y - (y + height - 1) : 0;
    return Math.max(dx, dy);
  }
  if ('around' in area) return Math.max(0, apart(area.around, at) - area.radius);
  return area.tiles(at.x, at.y) ? 0 : null;
};
const lifeWords = (n: number): string => (n === 1 ? 'life' : 'lives');
/** "Escort the healer" said of a creature as the party knows it: its name. */
const titled = (name: string): string => name.charAt(0).toUpperCase() + name.slice(1);

/** How far an escort follows: the nearest on the run within so many tiles. */
const FOLLOW_RANGE = 12;
/** Seconds a creature's step takes, walking and running, as it follows. */
const WALK_STEP = 0.4;
const RUN_STEP = 0.2;
/** A standing flag. */
const FLAG = 0x160b;
/** The hue a flag's carrier is shown in. */
const CARRIER_HUE = 1161;

/** A flag carried, and by whom. */
interface Carried {
  serial: number;
  name: string;
  /** Where they last stood, for dropping it there once they are gone. */
  at: Spot;
  /** Whether they were shown in the carrier's hue. */
  marked: boolean;
}

/** Where a run is, kept by the part. */
interface State<R> {
  phases: readonly Phase<R>[];
  index: number;
  /** The stage's time run so far, the clock standing still not counted; and the game's clock when it was last counted. */
  elapsed: number;
  last: number;
  /** For a stage that collects: how many counted, and how many it needs; for one that carries, how many brought. */
  counted: number;
  need: number;
  /** More (or less) time given to the stage. */
  extra: number;
  /** For a stage that protects with lives: how many left, and how many it began with. */
  lives: number | null;
  livesMax: number | null;
  /** For a stage that takes a place: seconds held by side, who holds it now, and whether two sides contest it. */
  held: Map<string, number>;
  holding: string | null;
  contested: boolean;
  /** For an escort: when it may take its next step, and whom it follows. */
  stepAt: number;
  following: { serial: number; name: string } | null;
  /** For a stage that carries: the flag lying, and who carries it. */
  flag: Thing | undefined;
  carrier: Carried | undefined;
}

/** Takes up phases for a game's runs. */
export function phases<R extends GameRun<H>, H extends GameHolder, O extends string = string>(
  g: Game<R, H, O>,
  spec: PhasesSpec<R, O>,
): Phases<R> {
  const { engine } = g.tools;
  const states = new WeakMap<R, State<R>>();
  const live = new Set<R>();
  const where = `${g.spec.system} phases`;

  const held = (run: R): boolean =>
    spec.held ? engine.attempt(`${where} held`, () => spec.held!(run)) === true : false;
  const phaseOf = (state: State<R>): Phase<R> => state.phases[state.index]!;

  /** Someone on the run as they stand in the world: nothing for one out of it, dead, fallen or gone. */
  function standing(run: R, holder: H): Being | undefined {
    if (holder.left !== undefined || holder.offline) return undefined;
    const who = g.tools.shard.being(holder.serial);
    if (!who || who.gone || who.dead) return undefined;
    if (spec.down && engine.attempt(`${where} down`, () => spec.down!(run, holder as never)))
      return undefined;
    const map = run.instance.room?.map;
    if (map !== undefined && who.map !== map) return undefined;
    return who;
  }
  const everyoneStanding = (run: R): [H, Being][] =>
    g.present(run).flatMap((holder) => {
      const who = standing(run, holder);
      return who ? [[holder, who] as [H, Being]] : [];
    });

  /** The stage's time counted up to now, and a place being taken held for it. */
  function tally(run: R, state: State<R>): void {
    const now = engine.now();
    const passed = held(run) ? 0 : Math.max(0, now - state.last);
    state.elapsed += passed;
    state.last = now;
    if (phaseOf(state).kind === 'capture') hold(run, state, passed);
  }
  /** Who stands in the place now, and the time held built for the one side alone there. */
  function hold(run: R, state: State<R>, passed: number): void {
    const phase = phaseOf(state);
    if (phase.kind !== 'capture') return;
    const sides = new Set<string>();
    for (const [holder, who] of everyoneStanding(run)) {
      if (!inArea(phase.area, who)) continue;
      const side = phase.sideOf
        ? engine.attempt(`${where} side`, () => phase.sideOf!(run, holder as never))
        : '';
      if (side !== undefined) sides.add(side);
    }
    state.contested = sides.size > 1;
    state.holding = sides.size === 1 ? [...sides][0]! : null;
    if (state.contested && phase.contested === 'reset') state.held.clear();
    if (state.holding === null || passed <= 0) return;
    const was = state.held.get(state.holding) ?? 0;
    state.held.set(state.holding, Math.min(phase.seconds, was + passed));
  }
  /** The side that has held the place long enough, if any. */
  const captured = (state: State<R>): string | undefined => {
    const phase = phaseOf(state);
    if (phase.kind !== 'capture') return undefined;
    for (const [side, seconds] of state.held) if (seconds >= phase.seconds) return side;
    return undefined;
  };
  /** The side that has held the place longest, the one holding it first among equals. */
  const leading = (state: State<R>): string | null => {
    let best: string | null = state.holding;
    let most = best !== null ? (state.held.get(best) ?? 0) : -1;
    for (const [side, seconds] of state.held)
      if (seconds > most) {
        best = side;
        most = seconds;
      }
    return best;
  };

  const limit = (state: State<R>): number | null => {
    const phase = phaseOf(state);
    const seconds = phase.kind === 'capture' ? phase.within : phase.seconds;
    return seconds === undefined ? null : seconds + state.extra;
  };
  const secondsLeft = (state: State<R>): number | null => {
    const most = limit(state);
    return most === null ? null : Math.max(0, most - state.elapsed);
  };

  const targetOf = (run: R, phase: Phase<R>): Being | undefined =>
    phase.kind === 'protect' && phase.target
      ? engine.attempt(`${where} target`, () => phase.target!(run))
      : undefined;
  const escorted = (run: R, phase: Phase<R>): Creature | undefined =>
    phase.kind === 'escort' ? engine.attempt(`${where} escort`, () => phase.who(run)) : undefined;
  const alive = (who: Being | undefined): who is Being =>
    who !== undefined && !who.gone && !who.dead;

  const progressOf = (run: R, state: State<R>): readonly [number, number] | null => {
    const phase = phaseOf(state);
    if (phase.kind === 'collect' || phase.kind === 'carry')
      return [Math.min(state.counted, state.need), state.need];
    if (phase.kind === 'slay' || phase.kind === 'custom')
      return phase.progress
        ? (engine.attempt(`${where} progress`, () => phase.progress!(run)) ?? null)
        : null;
    if (phase.kind === 'protect') {
      if (state.lives !== null) return [state.lives, state.livesMax!];
      const target = targetOf(run, phase);
      return alive(target) ? [Math.max(0, target.hits), target.hitsMax] : null;
    }
    if (phase.kind === 'capture') {
      const side = leading(state);
      return [Math.floor(side !== null ? (state.held.get(side) ?? 0) : 0), phase.seconds];
    }
    return null;
  };

  /** The stage's own words for how far along it is: "3 of 5 lives", "Vice 0:12 of 0:30". */
  function saidOf(run: R, state: State<R>, along: readonly [number, number] | null): string | null {
    const phase = phaseOf(state);
    if (phase.kind === 'protect') {
      if (state.lives !== null)
        return `${state.lives} of ${state.livesMax} ${lifeWords(state.livesMax!)}`;
      const target = targetOf(run, phase);
      return alive(target) ? `${titled(target.name)} ${along![0]} of ${along![1]}` : null;
    }
    if (phase.kind === 'capture') {
      if (state.contested) return 'contested';
      const side = leading(state);
      const time = `${clock(side !== null ? (state.held.get(side) ?? 0) : 0)} of ${clock(phase.seconds)}`;
      return side ? `${side} ${time}` : time;
    }
    if (phase.kind === 'escort') {
      const who = escorted(run, phase);
      if (!alive(who)) return null;
      const away = awayFrom(phase.to, who);
      return away === null || away === 0 ? null : `${away} ${away === 1 ? 'tile' : 'tiles'} to go`;
    }
    if (phase.kind === 'carry') {
      const said = `${along![0]} of ${along![1]}`;
      return state.carrier ? `${said}, carried by ${state.carrier.name}` : said;
    }
    return along ? `${along[0]} of ${along[1]}` : null;
  }

  function objectiveOf(run: R, state: State<R>): PhaseObjective | undefined {
    const phase = phaseOf(state);
    if (phase.kind === 'protect') {
      const target = targetOf(run, phase);
      return {
        kind: 'protect',
        lives: state.lives,
        livesMax: state.livesMax,
        target: alive(target)
          ? {
              serial: target.serial,
              name: target.name,
              hits: target.hits,
              hitsMax: target.hitsMax,
              x: target.x,
              y: target.y,
            }
          : null,
      };
    }
    if (phase.kind === 'capture')
      return {
        kind: 'capture',
        area: areaWords(phase.area),
        seconds: phase.seconds,
        held: Object.fromEntries([...state.held].map(([side, s]) => [side, Math.floor(s)])),
        holding: state.holding,
        contested: state.contested,
      };
    if (phase.kind === 'escort') {
      const who = escorted(run, phase);
      return {
        kind: 'escort',
        to: areaWords(phase.to),
        who: alive(who)
          ? {
              serial: who.serial,
              name: who.name,
              hits: who.hits,
              hitsMax: who.hitsMax,
              x: who.x,
              y: who.y,
              map: who.map,
            }
          : null,
        away: alive(who) ? awayFrom(phase.to, who) : null,
        following: state.following,
      };
    }
    if (phase.kind === 'carry') {
      const spot = state.flag?.exists ? state.flag.spot : undefined;
      return {
        kind: 'carry',
        to: areaWords(phase.to),
        brought: state.counted,
        need: state.need,
        carrier: state.carrier ? { serial: state.carrier.serial, name: state.carrier.name } : null,
        lying: spot ? { x: spot.x, y: spot.y } : null,
      };
    }
    return undefined;
  }

  const isDone = (run: R, state: State<R>): boolean => {
    const phase = phaseOf(state);
    if (phase.kind === 'collect' || phase.kind === 'carry') return state.counted >= state.need;
    if (phase.kind === 'slay' || phase.kind === 'custom')
      return engine.attempt(`${where} done`, () => phase.done(run)) === true;
    if (phase.kind === 'capture') return captured(state) !== undefined;
    if (phase.kind === 'escort') {
      const who = escorted(run, phase);
      return alive(who) && inArea(phase.to, who);
    }
    return false;
  };
  /** Lost now, whatever its time: failed, its lives spent, what it keeps dead, its escort lost. */
  const isLost = (run: R, state: State<R>): boolean => {
    const phase = phaseOf(state);
    if (phase.failed && engine.attempt(`${where} failed`, () => phase.failed!(run)) === true)
      return true;
    if (phase.kind === 'protect') {
      if (state.lives !== null && state.lives <= 0) return true;
      return phase.target !== undefined && !alive(targetOf(run, phase));
    }
    if (phase.kind === 'escort') return !alive(escorted(run, phase));
    return false;
  };

  // ---- flags ------------------------------------------------------------------------------------

  function layFlag(run: R, state: State<R>, at: Spot): void {
    const phase = phaseOf(state);
    if (phase.kind !== 'carry') return;
    const map = at.map ?? run.instance.room?.map;
    const flag = run.instance.create(
      phase.flag ?? FLAG,
      map !== undefined ? { ...at, map } : at,
      phase.hue !== undefined ? { hue: phase.hue } : {},
    );
    flag?.setFixed(true);
    state.flag = flag;
  }
  function takeAwayFlag(state: State<R>): void {
    if (state.flag?.exists) state.flag.remove();
    state.flag = undefined;
  }
  /** The carrier shown as they are again, if they are in the world to be. */
  function unmark(state: State<R>): void {
    const carried = state.carrier;
    state.carrier = undefined;
    if (carried?.marked) g.tools.shard.being(carried.serial)?.setHue();
  }
  const flagWords = (phase: Phase<R>): string =>
    phase.kind === 'carry' ? (phase.called ?? 'the flag') : 'the flag';
  const holderBy = (run: R, serial: number): H | undefined =>
    run.holders.find((h) => h.serial === serial);

  /** Flags taken up, carried, dropped and brought in. */
  function carry(run: R, state: State<R>): void {
    const phase = phaseOf(state);
    if (phase.kind !== 'carry') return;
    const flag = flagWords(phase);
    const say = (words: string): void => {
      if (!phase.quiet) g.tell(run, words);
    };
    const carried = state.carrier;
    if (carried) {
      const holder = holderBy(run, carried.serial);
      const who = holder ? standing(run, holder) : undefined;
      if (!holder || !who) {
        // Fallen, gone from the run or out of the world: it drops where they were.
        unmark(state);
        layFlag(run, state, carried.at);
        say(`${carried.name} drops ${flag}.`);
        if (holder && phase.dropped)
          engine.attempt(`${where} dropped`, () => phase.dropped!(run, holder as never));
        return;
      }
      carried.at = { map: who.map, x: who.x, y: who.y, z: who.z };
      if (!inArea(phase.to, who)) return;
      unmark(state);
      state.counted++;
      say(`${carried.name} brings in ${flag}: ${state.counted} of ${state.need}.`);
      if (phase.brought)
        engine.attempt(`${where} brought`, () =>
          phase.brought!(run, holder as never, state.counted),
        );
      if (state.counted < state.need && live.has(run) && !run.ending)
        layFlag(run, state, phase.from);
      return;
    }
    // One lying taken away by something else is laid again where flags are laid.
    if (!state.flag?.exists || !state.flag.spot) {
      takeAwayFlag(state);
      layFlag(run, state, phase.from);
      if (!state.flag) return;
    }
    const spot = state.flag!.spot!;
    const map = state.flag!.map;
    for (const [holder, who] of everyoneStanding(run)) {
      if ((map !== undefined && who.map !== map) || who.x !== spot.x || who.y !== spot.y) continue;
      takeAwayFlag(state);
      const mark = phase.mark ?? CARRIER_HUE;
      if (mark !== false) who.setHue(mark);
      state.carrier = {
        serial: holder.serial,
        name: holder.name,
        at: { map: who.map, x: who.x, y: who.y, z: who.z },
        marked: mark !== false,
      };
      say(`${holder.name} has ${flag}!`);
      if (phase.taken) engine.attempt(`${where} taken`, () => phase.taken!(run, holder as never));
      // Taken up already in the area: brought in at once.
      if (inArea(phase.to, who)) carry(run, state);
      return;
    }
  }

  // ---- an escort following ----------------------------------------------------------------------

  /** One step after the nearest on the run within reach, when its last step is done. */
  function follow(run: R, state: State<R>): void {
    const phase = phaseOf(state);
    if (phase.kind !== 'escort' || !phase.follow) return;
    const self = escorted(run, phase);
    if (!alive(self)) return;
    let nearest: [H, Being] | undefined;
    for (const one of everyoneStanding(run)) {
      if (one[1].map !== self.map) continue;
      const d = apart(one[1], self);
      if (d <= FOLLOW_RANGE && (!nearest || d < apart(nearest[1], self))) nearest = one;
    }
    state.following = nearest ? { serial: nearest[0].serial, name: nearest[0].name } : null;
    if (!nearest || held(run)) return;
    const [, leader] = nearest;
    const now = engine.now();
    const d = apart(leader, self);
    if (d <= 1 || now < state.stepAt) return;
    const running = d > 3;
    const path = self.pathTo(leader);
    const towards = directionTowards(leader.x - self.x, leader.y - self.y);
    const ways = [
      ...(path?.[0] !== undefined ? [path[0]] : []),
      ...[0, 1, 7, 2, 6].map((turn) => (towards + turn) & 7),
    ];
    for (const way of ways)
      if (self.step(way, running)) {
        state.stepAt = now + (running ? RUN_STEP : WALK_STEP);
        return;
      }
  }

  // ---- stages begun, done and lost --------------------------------------------------------------

  /** What a stage leaves on the field taken away: a flag, its carrier's mark. */
  function clearStage(state: State<R>): void {
    unmark(state);
    takeAwayFlag(state);
  }

  function enter(run: R, state: State<R>, index: number): void {
    clearStage(state);
    state.index = index;
    state.elapsed = 0;
    state.last = engine.now();
    state.counted = 0;
    state.extra = 0;
    state.held = new Map();
    state.holding = null;
    state.contested = false;
    state.stepAt = 0;
    state.following = null;
    const phase = state.phases[index]!;
    const asked = (n: number | ((run: R) => number) | undefined): number =>
      typeof n === 'function' ? n(run) : (n ?? 1);
    state.need =
      phase.kind === 'collect' || phase.kind === 'carry' ? Math.max(1, asked(phase.need)) : 0;
    state.lives =
      phase.kind === 'protect' && phase.lives !== undefined
        ? Math.max(1, asked(phase.lives))
        : null;
    state.livesMax = state.lives;
    if (phase.says) g.tell(run, phase.says);
    if (phase.kind === 'carry') layFlag(run, state, phase.from);
    if (spec.entered) engine.attempt(`${where} entered`, () => spec.entered!(run, phase, index));
  }

  /** The stage done: the next begins, or the run is won. */
  function advance(run: R, state: State<R>, winner?: string): void {
    const index = state.index;
    if (spec.done)
      engine.attempt(`${where} done`, () =>
        winner === undefined
          ? spec.done!(run, state.phases[index]!, index)
          : spec.done!(run, state.phases[index]!, index, winner),
      );
    if (!live.has(run) || run.ending) return;
    if (index + 1 < state.phases.length) return enter(run, state, index + 1);
    finish(run);
    g.end(run, typeof spec.won === 'function' ? spec.won(run) : spec.won);
  }

  function lose(run: R, state: State<R>): void {
    const phase = phaseOf(state);
    finish(run);
    g.end(run, typeof spec.lost === 'function' ? spec.lost(run, phase, state.index) : spec.lost);
  }

  function finish(run: R): void {
    const state = states.get(run);
    if (state) clearStage(state);
    live.delete(run);
    states.delete(run);
  }

  /** A run's stage checked: lost, done, or its time run out. */
  function check(run: R): void {
    const state = states.get(run);
    if (!state || run.ending || !g.runs.has(run.id)) return finish(run);
    tally(run, state);
    const kind = phaseOf(state).kind;
    if (kind === 'carry') carry(run, state);
    if (states.get(run) !== state) return;
    if (isLost(run, state)) return lose(run, state);
    if (isDone(run, state)) return advance(run, state, captured(state));
    if (kind === 'escort') follow(run, state);
    const left = secondsLeft(state);
    if (left === null || left > 0) return;
    if (kind === 'hold' || kind === 'protect') advance(run, state);
    else lose(run, state);
  }

  g.tools.every(spec.pace ?? 0.25, () => {
    for (const run of [...live])
      engine.attempt(`${where}, ${g.spec.run?.[0] ?? 'run'} ${run.id}`, () => check(run));
  });

  const of = (run: R): PhaseOf<R> | undefined => {
    const state = states.get(run);
    if (!state) return undefined;
    tally(run, state);
    const objective = objectiveOf(run, state);
    return {
      index: state.index,
      of: state.phases.length,
      phase: phaseOf(state),
      progress: progressOf(run, state),
      secondsLeft: secondsLeft(state),
      ...(objective ? { objective } : {}),
    };
  };

  function hud(run: R): PhaseHud | undefined {
    const at = of(run);
    if (!at) return undefined;
    const state = states.get(run)!;
    const { phase, progress: along, secondsLeft: left } = at;
    const time = left !== null ? clock(left) : null;
    const said = saidOf(run, state, along);
    const line = [phase.name, [said, time].filter(Boolean).join(', ')].filter(Boolean).join(': ');
    // The bar: how far along where it counts; else the time left, running down.
    const most = limit(state);
    const bar = along
      ? { value: along[0], max: along[1] }
      : left !== null && most !== null
        ? { value: left, max: most }
        : null;
    return { line, bar };
  }

  g.part({
    name: 'phase',
    line: (run) => {
      const at = of(run);
      if (!at) return null;
      const words = hud(run)!.line;
      const timed = at.secondsLeft !== null ? `${words} left` : words;
      return at.of > 1 ? `Phase ${at.index + 1} of ${at.of}: ${timed}` : timed;
    },
    view: (run) => {
      const at = of(run);
      if (!at) return null;
      return {
        index: at.index,
        of: at.of,
        name: at.phase.name,
        kind: at.phase.kind,
        progress: at.progress,
        secondsLeft: at.secondsLeft === null ? null : Math.ceil(at.secondsLeft),
        ...(at.objective ? { objective: at.objective } : {}),
      };
    },
    ended: (run) => finish(run),
  });

  return {
    start(run) {
      const list = spec.phases(run);
      if (list.length === 0 || run.ending) return;
      const state: State<R> = {
        phases: list,
        index: 0,
        elapsed: 0,
        last: engine.now(),
        counted: 0,
        need: 0,
        extra: 0,
        lives: null,
        livesMax: null,
        held: new Map(),
        holding: null,
        contested: false,
        stepAt: 0,
        following: null,
        flag: undefined,
        carrier: undefined,
      };
      states.set(run, state);
      live.add(run);
      enter(run, state, 0);
    },
    next(run) {
      const state = states.get(run);
      if (state && !run.ending) advance(run, state);
    },
    count(run, n = 1) {
      const state = states.get(run);
      if (!state || run.ending || phaseOf(state).kind !== 'collect') return;
      state.counted += n;
      if (state.counted >= state.need) advance(run, state);
    },
    hit(run, n = 1) {
      const state = states.get(run);
      if (!state || run.ending || phaseOf(state).kind !== 'protect' || state.lives === null)
        return undefined;
      state.lives = Math.max(0, state.lives - n);
      const left = state.lives;
      if (left <= 0) lose(run, state);
      return left;
    },
    addTime(run, seconds) {
      const state = states.get(run);
      if (state) state.extra += seconds;
    },
    of,
    hud,
    stop: finish,
  };
}

/**
 * The stage a run is in, for its window: the line ("Collect: 12 of 20, 0:41") and the bar under
 * it. Nothing where the run has no stage.
 */
export function phaseBar(view: PhaseHud | undefined, props: BoxProps = {}): Node<never> | false {
  if (!view) return false;
  return column<never>(
    { gap: 'xs', width: 'grow', ...props },
    text(view.line, { tone: 'heading', crop: true, width: 'grow' }),
    view.bar && progress(view.bar.value, view.bar.max),
  );
}

// ---- the panel's previews -----------------------------------------------------------------------

/** A run's window as a game might draw it, with the stage on top. */
const sampleHud = (view: PhaseHud, more: string) =>
  window<never>(
    { width: 260, gap: 's', at: [20, 60], closable: false },
    phaseBar(view),
    text(more, { tone: 'muted', size: 'small', wrap: true }),
  );
previews(
  'games phase',
  {
    'holding out': () =>
      sampleHud({ line: 'Hold out: 1:23', bar: { value: 83, max: 120 } }, 'Stay alive.'),
    collecting: () =>
      sampleHud(
        { line: 'Collect the relics: 12 of 20, 0:41', bar: { value: 12, max: 20 } },
        'Walk over a relic to take it up.',
      ),
    'slaying, untimed': () =>
      sampleHud({ line: 'Slay the lich', bar: null }, 'The lich waits at the heart of the field.'),
    protecting: () =>
      sampleHud(
        { line: 'Hold the gate: 3 of 5 lives, 1:12', bar: { value: 3, max: 5 } },
        'Let none of the horde in at the gate.',
      ),
    'taking a place, with sides': () =>
      sampleHud(
        { line: 'Take the altar: Vice 0:12 of 0:30', bar: { value: 12, max: 30 } },
        'Stand on the altar with none of the other side there.',
      ),
    escorting: () =>
      sampleHud(
        { line: 'Bring the healer home: 14 tiles to go, 2:05', bar: { value: 125, max: 180 } },
        'The healer follows the nearest of you.',
      ),
    carrying: () =>
      sampleHud(
        { line: 'Bring in the flags: 1 of 3, carried by Ardan', bar: { value: 1, max: 3 } },
        'Walk onto the flag to take it up; bring it to the camp.',
      ),
  },
  {
    description:
      "The games library's line and bar for the stage a run is in, as a game's window of the run shows it.",
    file: import.meta.url,
  },
);
