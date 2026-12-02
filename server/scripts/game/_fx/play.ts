import type { Being, EffectPlace, EffectSpec, Engine, Spot, Thing } from '@uojs/server/scripting';
import { plan, type Fx, type Plan, type PlanOptions, type Shot } from './fx.ts';
import type { Offset } from './shapes.ts';

/**
 * Plays an effect in the world: plans it, sets each tile on the ground (or
 * leaves it at the height it is played at), sends each moment's effects
 * together to whoever can see them, and tells the script as each tile is
 * reached and each missile lands, so that it can harm what stands there.
 *
 * What is sent is cosmetic: what a script does in `onTile` and `onLand` is
 * the game. A tile is told once for each step that reaches it, however many
 * looks it shows.
 *
 * Every effect playing is listed (`playingNow`), for staff to see and stop;
 * an aura (`aura`) is an effect played over and over on someone until it is
 * stopped, or they die, go, or leave the map.
 */

export interface PlayOptions extends Omit<PlanOptions, 'target'> {
  /** The way it faces, 0 north round by the east; that of whoever it is played on if not said. */
  facing?: number;
  /** Who or what missiles fly at (and follow), or a spot. */
  target?: EffectPlace;
  /**
   * Where each tile's effect stands: on the ground there (where someone could
   * stand), or at the height it is played at, `flat`. On the ground if not said.
   */
  ground?: 'ground' | 'flat';
  /** Leaves out the tiles out of sight of where it is played, as a wall would hide them. */
  sight?: boolean;
  /**
   * Played on someone or something, it moves with them: each moment is put
   * where they are then, not where they were as it began.
   */
  follow?: boolean;
  /** Seen only by these, of those near enough: a vision, a quest's marker, a warning to one. */
  seenBy?: readonly Being[];
  /** What it is called in the list of what is playing (`playingNow`). */
  label?: string;
  /** Each tile as a step reaches it, once a step. */
  onTile?(spot: Required<Spot>, step: number): void;
  /** Where each missile lands, as it lands. */
  onLand?(spot: Required<Spot>): void;
  /** Once all of it has been sent. */
  onDone?(): void;
}

/** An effect playing: to stop it, and what was planned. */
export interface Playing {
  readonly id: number;
  readonly plan: Plan;
  /** How long it lasts, in seconds. */
  readonly lasts: number;
  readonly stopped: boolean;
  /** Stops what has not been sent yet. What has is still drawn out by the clients. */
  stop(): void;
}

/** What is playing, as staff see it. */
export interface PlayingEntry {
  id: number;
  kind: 'effect' | 'aura';
  label: string;
  /** Where it is (where it began, or where whoever it is on stands now). */
  map: number;
  x: number;
  y: number;
  /** The serial of whoever or whatever it is on, if any. */
  on: number | null;
  /** When it began, by the game's clock, and how long it lasts (null for an aura with no end). */
  began: number;
  lasts: number | null;
}

/** Moments closer than this are sent together. */
const BATCH = 0.05;

const isPlace = (place: unknown): place is Being | Thing =>
  typeof place === 'object' &&
  place !== null &&
  typeof (place as { serial?: unknown }).serial === 'number';

/** Where a place is, now. */
export function spotOf(place: EffectPlace): Required<Spot> | undefined {
  if (!isPlace(place)) {
    const spot = place as Spot;
    return { map: spot.map ?? 0, x: spot.x, y: spot.y, z: spot.z ?? 0 };
  }
  const being = place as Partial<Being>;
  if (typeof being.hits === 'number' && typeof being.x === 'number') {
    if (being.gone) return undefined;
    return { map: being.map ?? 0, x: being.x, y: being.y ?? 0, z: being.z ?? 0 };
  }
  const thing = place as Thing;
  if (!thing.exists) return undefined;
  const spot = thing.spot;
  if (spot) return { map: thing.map ?? 0, x: spot.x, y: spot.y, z: spot.z ?? 0 };
  const holder = thing.holder;
  return holder ? spotOf(holder) : undefined;
}

// ---- what is playing ----------------------------------------------------------------------------

let nextId = 1;
const now = new Map<number, { entry: () => PlayingEntry; stop: () => void }>();

/** Every effect and aura playing now, the oldest first. */
export const playingNow = (): PlayingEntry[] => [...now.values()].map((one) => one.entry());
/** Stops one of them by its id; whether there was one. */
export function stopPlaying(id: number): boolean {
  const one = now.get(id);
  if (!one) return false;
  one.stop();
  return true;
}
/** Stops every one; how many there were. */
export function stopAllPlaying(): number {
  const all = [...now.values()];
  for (const one of all) one.stop();
  return all.length;
}

// ---- playing -----------------------------------------------------------------------------------

/** Plays an effect at a spot, or on someone or something (where they are as it begins, or as they go with `follow`). */
export function play(engine: Engine, fx: Fx, at: EffectPlace, options: PlayOptions = {}): Playing {
  let origin = spotOf(at);
  const target = options.target ? spotOf(options.target) : undefined;
  const facing =
    options.facing ??
    (isPlace(at) && typeof (at as Partial<Being>).facing === 'number'
      ? (at as Being).facing & 7
      : 0);
  const laid = plan(fx, {
    facing,
    ...(options.seed !== undefined ? { seed: options.seed } : {}),
    ...(options.most !== undefined ? { most: options.most } : {}),
    ...(origin && target
      ? { target: { dx: target.x - origin.x, dy: target.y - origin.y, dz: target.z - origin.z } }
      : {}),
  });
  const id = nextId++;
  const began = engine.now();
  let stopped = false;
  const stop = (): void => {
    stopped = true;
    now.delete(id);
  };
  const playing: Playing = {
    id,
    plan: laid,
    lasts: laid.lasts,
    get stopped() {
      return stopped;
    },
    stop,
  };
  if (!origin) {
    stopped = true;
    options.onDone?.();
    return playing;
  }

  // Each tile put where it stands: on the ground there, unless flat; out of sight left out.
  const ground = options.ground ?? 'ground';
  const heights = new Map<string, number | null>();
  const placed = (offset: Required<Offset>): Required<Spot> | null => {
    const from = origin!;
    const x = from.x + offset.dx;
    const y = from.y + offset.dy;
    const key = `${x},${y}`;
    let z = heights.get(key);
    if (z === undefined) {
      const floor =
        ground === 'ground' && (offset.dx !== 0 || offset.dy !== 0)
          ? (engine.standableZ({ map: from.map, x, y, z: from.z }) ?? from.z)
          : from.z;
      const seen =
        !options.sight ||
        (offset.dx === 0 && offset.dy === 0) ||
        engine.lineOfSight(from, { map: from.map, x, y, z: floor });
      heights.set(key, (z = seen ? floor : null));
    }
    if (z === null) return null;
    return { map: from.map, x, y, z: Math.max(-128, Math.min(127, z + offset.dz)) };
  };

  const seenBy = options.seenBy;
  const toSpec = (shot: Shot): EffectSpec | undefined => {
    const from = placed(shot.at);
    if (!from) return undefined;
    const look = {
      graphic: shot.graphic,
      hue: shot.hue,
      blend: shot.blend,
      speed: shot.speed,
      duration: shot.duration,
      ...(shot.priority ? { priority: shot.priority } : {}),
      ...(seenBy ? { seenBy } : {}),
    };
    if (shot.kind === 'moving') {
      const to = shot.to === 'target' && options.target ? options.target : shot.to;
      const end =
        to === undefined || to === 'target'
          ? undefined
          : isPlace(to)
            ? to
            : placed(to as Required<Offset>);
      if (!end) return undefined;
      // From whoever it is played on, where it leaves them: the client draws it from them.
      const fromThem = isPlace(at) && shot.at.dx === 0 && shot.at.dy === 0 && shot.at.dz === 0;
      return { ...look, from: fromThem ? at : from, to: end, explodes: shot.explodes === true };
    }
    if (shot.kind === 'lightning') return { ...look, graphic: 0, lightning: from };
    // An effect played on someone and not moved off them follows them.
    const onThem = isPlace(at) && shot.at.dx === 0 && shot.at.dy === 0 && shot.at.dz === 0;
    return { ...look, at: onThem ? at : from };
  };

  // Every moment's sends, together.
  type Moment = {
    shots: Shot[];
    sounds: Plan['sounds'];
    touches: Plan['touches'];
    landings: Plan['landings'];
  };
  const moments = new Map<number, Moment>();
  const momentOf = (t: number): Moment => {
    const key = Math.round(t / BATCH);
    let one = moments.get(key);
    if (!one) moments.set(key, (one = { shots: [], sounds: [], touches: [], landings: [] }));
    return one;
  };
  for (const shot of laid.shots) momentOf(shot.t).shots.push(shot);
  for (const sound of laid.sounds) momentOf(sound.t).sounds.push(sound);
  if (options.onTile) for (const touch of laid.touches) momentOf(touch.t).touches.push(touch);
  if (options.onLand)
    for (const landing of laid.landings) momentOf(landing.t).landings.push(landing);

  const follows = options.follow === true && isPlace(at);
  const send = (moment: Moment): void => {
    if (stopped) return;
    // Following: put where they are now; gone, it stops.
    if (follows) {
      const there = spotOf(at);
      if (!there) return stop();
      if (there.map !== origin!.map || there.x !== origin!.x || there.y !== origin!.y) {
        origin = there;
        heights.clear();
      }
    }
    const specs = moment.shots.flatMap((shot) => toSpec(shot) ?? []);
    if (specs.length > 0) engine.effect(specs);
    // A private effect's sounds are not heard by everyone: they are left out.
    if (!seenBy)
      for (const one of moment.sounds) {
        const spot = placed(one.at);
        if (spot) engine.soundAt(spot, one.sound);
      }
    for (const touch of moment.touches) {
      const spot = placed(touch.at);
      if (spot) options.onTile?.(spot, touch.step);
      if (stopped) return;
    }
    for (const landing of moment.landings) {
      const spot = placed(landing.at);
      if (spot) options.onLand?.(spot);
      if (stopped) return;
    }
  };

  const keys = [...moments.keys()].sort((a, b) => a - b);
  const finish = (): void => {
    if (stopped) return;
    stop();
    options.onDone?.();
  };
  const end = Math.max(0, laid.lasts, ...laid.landings.map((l) => l.t));
  // Listed while it plays: an effect sent all at once is over as it begins.
  if (end > 0)
    now.set(id, {
      entry: () => ({
        id,
        kind: 'effect',
        label: options.label ?? 'an effect',
        map: origin!.map,
        x: origin!.x,
        y: origin!.y,
        on: isPlace(at) ? at.serial : null,
        began,
        lasts: end,
      }),
      stop,
    });
  for (const key of keys) {
    const moment = moments.get(key)!;
    const seconds = key * BATCH;
    if (seconds <= 0) send(moment);
    else engine.later(seconds, () => send(moment));
  }
  if (end <= 0) finish();
  else engine.later(end + BATCH, finish);
  return playing;
}

// ---- auras --------------------------------------------------------------------------------------

export interface AuraOptions extends Omit<PlayOptions, 'onDone' | 'follow'> {
  /** Seconds from one playing to the next (the effect's own length if not said, and never less than a tenth). */
  every?: number;
  /** For so many seconds, and then it ends; for as long as it is not stopped if not said. */
  lasts?: number;
  /** Asked before each playing: true ends it (a spell's wearing off, a boss's rage spent). */
  until?(): boolean;
  /** Once it has ended, however it ended. */
  onEnd?(): void;
}

/** An aura playing: to stop it. */
export interface Aura {
  readonly id: number;
  readonly stopped: boolean;
  stop(): void;
}

/**
 * An effect played over and over on someone or something, moving with them,
 * until it is stopped, its time is up, `until` says so, or they die, are
 * gone or leave the map they were on. A burning aura, a boss's rage, a
 * blessing's glow.
 *
 * It goes on by the game's clock, which a reading of the scripts does not
 * stop: a system that starts one with no end stops it as its scripts are
 * read again (`untilScriptsRead`), or staff stop it from the list.
 */
export function aura(engine: Engine, fx: Fx, on: Being | Thing, options: AuraOptions = {}): Aura {
  const id = nextId++;
  const began = engine.now();
  const start = spotOf(on);
  let stopped = !start;
  let current: Playing | undefined;
  const end = (): void => {
    if (stopped) return;
    stopped = true;
    current?.stop();
    now.delete(id);
    options.onEnd?.();
  };
  const handle: Aura = {
    id,
    get stopped() {
      return stopped;
    },
    stop: end,
  };
  if (stopped) return handle;
  const alive = (): boolean => {
    const there = spotOf(on);
    if (!there || there.map !== start!.map) return false;
    const being = on as Partial<Being>;
    return being.dead !== true;
  };
  now.set(id, {
    entry: () => {
      const there = spotOf(on) ?? start!;
      return {
        id,
        kind: 'aura',
        label: options.label ?? 'an aura',
        map: there.map,
        x: there.x,
        y: there.y,
        on: on.serial,
        began,
        lasts: options.lasts ?? null,
      };
    },
    stop: end,
  });
  const round = (): void => {
    if (stopped) return;
    if (!alive() || options.until?.() === true) return end();
    if (options.lasts !== undefined && engine.now() - began >= options.lasts) return end();
    const { every: _every, lasts: _lasts, until: _until, onEnd: _onEnd, ...rest } = options;
    current = play(engine, fx, on, { ...rest, follow: true });
    // Not listed twice: the aura stands for the effects it plays.
    now.delete(current.id);
    const every = Math.max(0.1, options.every ?? Math.max(current.lasts, 0.5));
    engine.later(every, round);
  };
  round();
  return handle;
}
