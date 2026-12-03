import type { EffectBlend } from '@uojs/server/scripting';
import {
  allAtOnce,
  directionOf,
  distance,
  type Offset,
  type Shape,
  type ShapeContext,
} from './shapes.ts';

/**
 * An effect as a plan: what plays where and when, worked out before any of
 * it is sent. An effect is made of parts:
 *
 * - `pattern(shape, looks)`: a shape's steps, one after another, each tile
 *   of a step showing every look (fire, then smoke a moment after);
 * - `missile(look)`: something flying, from where it is played to its target
 *   (or between two offsets), with what follows where it lands;
 * - `sequence(...)`, `together(...)`, `repeat(...)`, `wait(...)`: one after
 *   another, all at once, over and over, and a pause.
 *
 * `plan` turns an effect into its shots: each one effect the client draws,
 * with when it comes (seconds from the start) and where (an offset from
 * where it is played). The plan is the same wherever it is played; the
 * player (`play`) puts it on the ground and sends it, and the panel draws it.
 */

/** A tile of a pattern as a look sees it, to choose its art or hue by where it is. */
export interface TileInfo extends Required<Offset> {
  /** Which step of the pattern it is in, from 0. */
  step: number;
  /** How many steps the pattern has. */
  steps: number;
  /** How far it is from the centre, round. */
  distance: number;
  /** The direction from the centre to it, 0 north round by the east; nothing for the centre. */
  direction: number | undefined;
  /** The way the effect faces, 0 north round by the east. */
  facing: number;
}

type Pick<T> = T | readonly T[] | ((tile: TileInfo, random: () => number) => T);

/** One layer of what a tile shows: its art and how it is drawn. */
export interface Look {
  /** Its art: one graphic, one picked at random from a list, or one chosen by the tile. */
  graphic: Pick<number>;
  /** Its hue: one, one of a list at random, a range [least, most] with `range`, or chosen by the tile. */
  hue?: Pick<number> | { range: readonly [number, number] };
  blend?: Pick<EffectBlend>;
  /** How fast its frames turn (10 if not said). */
  speed?: number;
  /** How long it plays (10 if not said), in the client's tenths of its frames. */
  duration?: number;
  /** Seconds after its step that it comes: smoke a moment after fire. */
  delay?: number;
  /** So high above the tile. */
  dz?: number;
  /** A sound when its step comes, once for the step, however many tiles it has. */
  sound?: number;
}

export type Fx =
  | {
      kind: 'pattern';
      shape: Shape;
      looks: readonly Look[];
      /** Seconds between its steps. */
      every: number;
      sound?: number;
      /** Whether its tiles are told to `onTile` (not a warning's). */
      touch: boolean;
      priority?: Priority;
    }
  | {
      kind: 'missile';
      look: Look;
      /** From where (an offset from where it is played; the centre if not said). */
      from?: Offset;
      /** To where: an offset, or the target the effect is played at. */
      to: Offset | 'target';
      explodes: boolean;
      /** What plays where it lands, as it lands. */
      then?: Fx;
      priority?: Priority;
    }
  | { kind: 'sequence'; parts: readonly Fx[] }
  | { kind: 'together'; parts: readonly Fx[] }
  | { kind: 'repeat'; fx: Fx; times: number; every: number }
  | { kind: 'wait'; seconds: number }
  | { kind: 'at'; fx: Fx; by: Offset }
  | {
      kind: 'each';
      shape: Shape;
      /** Played at each tile of each step, as the step comes. */
      fx: Fx;
      every: number;
    }
  | { kind: 'lightning'; sound?: number }
  | {
      kind: 'choose';
      /** One of these, by its weight, each time it is planned. */
      options: readonly { fx: Fx; weight: number }[];
    };

/**
 * How much an effect matters when a player is sent more than their share in
 * a second (see the engine's budget): `high` is always sent (a warning of
 * what is about to strike, a missile), `low` is the first left out (dust,
 * sparkles), `normal` between.
 */
export type Priority = 'high' | 'normal' | 'low';

/** A look: a graphic, and anything else about it. */
export const look = (graphic: Look['graphic'], more: Omit<Look, 'graphic'> = {}): Look => ({
  graphic,
  ...more,
});

/** A shape's steps, a tenth of a second apart unless said, each tile showing every look. */
export const pattern = (
  shape: Shape,
  looks: Look | readonly Look[],
  options: { every?: number; sound?: number; touch?: boolean; priority?: Priority } = {},
): Fx => ({
  kind: 'pattern',
  shape,
  looks: Array.isArray(looks) ? looks : [looks as Look],
  every: Math.max(0, options.every ?? 0.1),
  ...(options.sound !== undefined ? { sound: options.sound } : {}),
  touch: options.touch ?? true,
  ...(options.priority ? { priority: options.priority } : {}),
});

/** Something flying to the target (or to an offset), with what plays where it lands. */
export const missile = (
  flying: Look,
  options: {
    from?: Offset;
    to?: Offset | 'target';
    explodes?: boolean;
    then?: Fx;
    priority?: Priority;
  } = {},
): Fx => ({
  kind: 'missile',
  look: flying,
  ...(options.from ? { from: options.from } : {}),
  to: options.to ?? 'target',
  explodes: options.explodes ?? false,
  ...(options.then ? { then: options.then } : {}),
  priority: options.priority ?? 'high',
});

export const sequence = (...parts: Fx[]): Fx => ({ kind: 'sequence', parts });
export const together = (...parts: Fx[]): Fx => ({ kind: 'together', parts });
/** So many times, each so many seconds after the last began (or, with none, after it ended). */
export const repeat = (fx: Fx, times: number, every?: number): Fx => ({
  kind: 'repeat',
  fx,
  times: Math.max(1, Math.floor(times)),
  every: every ?? -1,
});
export const wait = (seconds: number): Fx => ({ kind: 'wait', seconds: Math.max(0, seconds) });
/** An effect played at every tile of a shape, step by step: a meteor at each tile of a scatter. */
export const atEach = (shape: Shape, fx: Fx, options: { every?: number } = {}): Fx => ({
  kind: 'each',
  shape,
  fx,
  every: Math.max(0, options.every ?? 0.1),
});
/** A bolt of lightning where it is played. */
export const lightning = (options: { sound?: number } = {}): Fx => ({
  kind: 'lightning',
  ...(options.sound !== undefined ? { sound: options.sound } : {}),
});
/** An effect played so far from where it is played. */
export const offsetBy = (fx: Fx, by: Offset): Fx => ({ kind: 'at', fx, by });

/** One of several effects, picked at random by weight each time it is planned: `choose(a, b)`, or `choose([a, 3], [b, 1])`. */
export function choose(...options: (Fx | readonly [Fx, number])[]): Fx {
  return {
    kind: 'choose',
    options: options.map((one) =>
      Array.isArray(one)
        ? {
            fx: (one as readonly [Fx, number])[0],
            weight: Math.max(0, (one as readonly [Fx, number])[1]),
          }
        : { fx: one as Fx, weight: 1 },
    ),
  };
}
/** An effect one time in so many: `chance(0.25, sparks)`. */
export const chance = (odds: number, fx: Fx): Fx =>
  choose([fx, Math.max(0, Math.min(1, odds))], [wait(0), Math.max(0, 1 - odds)]);

/**
 * A warning of where something is about to strike, then the strike: the
 * whole shape shown at once in a warning look for so many seconds (red
 * sparkles if not said), then the shape played as asked. Only the strike's
 * tiles are told to `onTile`, as it lands, so that what harms there comes
 * when the player was warned it would. The warning is always sent.
 */
export function telegraph(
  shape: Shape,
  strike: Look | readonly Look[] | Fx,
  options: { seconds?: number; warn?: Look; every?: number; sound?: number } = {},
): Fx {
  const seconds = Math.max(0, options.seconds ?? 1);
  const warn = options.warn ?? {
    graphic: 0x376a,
    hue: 0x0021,
    blend: 'lighten more' as const,
  };
  const struck =
    typeof strike === 'object' && strike !== null && 'kind' in strike
      ? (strike as Fx)
      : pattern(shape, strike as Look | readonly Look[], {
          every: options.every ?? 0,
          ...(options.sound !== undefined ? { sound: options.sound } : {}),
        });
  return sequence(
    pattern(
      allAtOnce(shape),
      { ...warn, duration: warn.duration ?? Math.min(255, Math.round(seconds * 20)) },
      { every: 0, touch: false, priority: 'high' },
    ),
    wait(seconds),
    struck,
  );
}

/** A value for each step of a pattern, from the first to the last, spread evenly: a hue fading as it spreads. */
export const byStep =
  <T>(values: readonly T[]) =>
  (tile: TileInfo): T =>
    values[
      Math.min(
        values.length - 1,
        Math.floor((tile.step / Math.max(1, tile.steps - 1)) * (values.length - 1) + 0.5),
      )
    ]!;
/** A value by how far a tile is from the centre, out to so far, spread evenly. */
export const byDistance =
  <T>(values: readonly T[], far: number) =>
  (tile: TileInfo): T =>
    values[
      Math.min(
        values.length - 1,
        Math.floor((tile.distance / Math.max(1, far)) * (values.length - 1) + 0.5),
      )
    ]!;
/** A value for each of the eight ways from the centre, north first; the centre takes the first. */
export const byDirection =
  <T>(values: readonly [T, T, T, T, T, T, T, T]) =>
  (tile: TileInfo): T =>
    values[tile.direction ?? 0]!;

/** One effect the client draws, as planned. */
export interface Shot {
  /** Seconds from the start. */
  t: number;
  kind: 'at' | 'moving' | 'lightning';
  /** Where it plays (or flies from), from where the effect is played. */
  at: Required<Offset>;
  /** Where it flies to; `target` for the target itself, which it follows. */
  to?: Required<Offset> | 'target';
  graphic: number;
  hue: number;
  blend: EffectBlend;
  speed: number;
  duration: number;
  explodes?: boolean;
  /** For a moving one: when it lands, seconds from the start. */
  lands?: number;
  /** The pattern step it is of (counted across the whole effect), for what is done on each tile. */
  step: number;
  /** How much it matters when a player's share of effects runs short (`normal` if not said). */
  priority?: Priority;
}

/** A tile reached by a pattern's step: what a script may act on (harm what stands there), once whatever looks it shows. */
export interface Touch {
  t: number;
  at: Required<Offset>;
  step: number;
}

export interface Plan {
  shots: Shot[];
  /** The tiles touched, once each for each step: for `onTile`. */
  touches: Touch[];
  /** Where missiles land, and when. */
  landings: { t: number; at: Required<Offset> }[];
  /** The sounds, each once where and when it is heard. */
  sounds: { t: number; at: Required<Offset>; sound: number }[];
  /** How long it lasts, to the last shot sent (seconds). */
  lasts: number;
  /** Shots left out to keep within the most allowed. */
  trimmed: number;
}

export interface PlanOptions {
  facing?: number;
  /** Where the target is, from where the effect is played, for missiles. */
  target?: Offset;
  /** The effect's own random numbers come from this: the same seed, the same plan. */
  seed?: number;
  /** The most shots it may have (1,500 if not said): more are thinned evenly, step by step. */
  most?: number;
  /**
   * The most work it may come to before any of it is worked out (`MOST_WORK`
   * if not said; see `workOf`): more, and it is refused with an
   * `EffectTooBigError` rather than planned and thinned.
   */
  limit?: number;
}

/**
 * The most work an effect may come to (`workOf`): far more than any of the
 * game's own at their greatest, few enough that planning one takes a moment
 * and little memory. The 1,500 shots a player is sent are thinned from this.
 */
export const MOST_WORK = 100_000;

/** An effect that would come to more work than it may: refused before any of it is planned. */
export class EffectTooBigError extends Error {
  /** About how much work it would be, and the most it may be. */
  readonly work: number;
  readonly limit: number;
  constructor(work: number, limit: number) {
    super(
      `it would make ${Number.isFinite(work) ? `about ${Math.round(work).toLocaleString('en')}` : 'endless'} effects and tiles when played, more than the most, ${limit.toLocaleString('en')}: repeat it fewer times, or make its shapes smaller`,
    );
    this.work = work;
    this.limit = limit;
  }
}

/**
 * The most an effect's plan can come to, counted from its parts without
 * planning it: every effect sent and tile reached, and every part and step
 * walked, a repeat's work so many times over and the work at each tile of an
 * `atEach` once for each tile. A choice counts its greatest. Each shape is
 * laid once, for the ways given (the shapes turn alike every other way), so
 * the count costs as much as the effect's parts, not as its plan would.
 * Counting stops once past `most`.
 */
export function workOf(
  fx: Fx,
  options: {
    most?: number;
    facings?: readonly number[];
    /** Work already counted, by part: shared by one who counts the parts as they are made. */
    known?: WeakMap<Fx, number>;
  } = {},
): number {
  const most = options.most ?? Infinity;
  const facings = options.facings ?? [0, 1];
  const known = options.known ?? new WeakMap<Fx, number>();
  const random = seeded(1);
  /** A shape's steps and tiles at its greatest over the ways given. */
  const sizeOf = (shape: Shape): { steps: number; tiles: number } => {
    let steps = 0;
    let tiles = 0;
    for (const facing of facings) {
      const laid = shape({ facing: facing & 7, random });
      steps = Math.max(steps, laid.length);
      tiles = Math.max(
        tiles,
        laid.reduce((sum, step) => sum + step.length, 0),
      );
    }
    return { steps, tiles };
  };
  const count = (part: Fx): number => {
    const already = known.get(part);
    if (already !== undefined) return already;
    let work: number;
    switch (part.kind) {
      case 'wait':
        work = 1;
        break;
      case 'lightning':
        work = 3;
        break;
      case 'at':
        work = 1 + count(part.fx);
        break;
      case 'sequence':
      case 'together':
        work = 1;
        for (const one of part.parts) {
          work += count(one);
          if (work > most) break;
        }
        break;
      case 'repeat':
        work = 1 + part.times * count(part.fx);
        break;
      case 'choose':
        work = 1 + Math.max(0, ...part.options.map((one) => count(one.fx)));
        break;
      case 'missile':
        work = 3 + (part.then ? count(part.then) : 0);
        break;
      case 'each': {
        const size = sizeOf(part.shape);
        work = 1 + size.steps + size.tiles * count(part.fx);
        break;
      }
      case 'pattern': {
        const size = sizeOf(part.shape);
        work = 1 + size.steps * (1 + part.looks.length) + size.tiles * (1 + part.looks.length);
        break;
      }
    }
    known.set(part, work);
    return work;
  };
  return count(fx);
}

/** A small, quick, seeded random number (mulberry32): the same seed, the same numbers. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickOf<T>(pick: Pick<T>, tile: TileInfo, random: () => number): T {
  if (typeof pick === 'function')
    return (pick as (t: TileInfo, r: () => number) => T)(tile, random);
  if (Array.isArray(pick)) return pick[Math.floor(random() * pick.length)] as T;
  return pick as T;
}
const hueOf = (hue: Look['hue'], tile: TileInfo, random: () => number): number => {
  if (hue === undefined) return 0;
  if (typeof hue === 'object' && !Array.isArray(hue) && 'range' in hue) {
    const [least, most] = hue.range;
    return least + Math.floor(random() * (most - least + 1));
  }
  return pickOf(hue as Pick<number>, tile, random);
};

/**
 * How long a moving effect takes to land, as ClassicUO draws it: it moves
 * (speed + 1) × 100 pixels a second over the screen's diamond of tiles
 * (44 across, 44 down, a step of height 4 pixels), and is gone within 22
 * pixels of where it is going.
 */
export function travelTime(from: Required<Offset>, to: Required<Offset>, speed: number): number {
  const [dx, dy, dz] = [to.dx - from.dx, to.dy - from.dy, to.dz - from.dz];
  const px = Math.hypot((dx - dy) * 22, (dx + dy) * 22 - dz * 4);
  return Math.max(0, px - 22) / (Math.max(0, speed) * 100 + 100);
}

const full = (o: Offset): Required<Offset> => ({ dx: o.dx, dy: o.dy, dz: o.dz ?? 0 });
const plus = (a: Required<Offset>, b: Offset): Required<Offset> => ({
  dx: a.dx + b.dx,
  dy: a.dy + b.dy,
  dz: a.dz + (b.dz ?? 0),
});

/** Works out an effect's shots. */
export function plan(fx: Fx, options: PlanOptions = {}): Plan {
  const random = seeded(options.seed ?? 1);
  const context: ShapeContext = { facing: (options.facing ?? 0) & 7, random };
  // Counted before any of it is worked out: one too big is refused, not left to fill the memory.
  const limit = Math.max(1, options.limit ?? MOST_WORK);
  const work = workOf(fx, { most: limit, facings: [context.facing] });
  if (work > limit) throw new EffectTooBigError(work, limit);
  /** What has been made as it is walked, should the count above ever fall short. */
  let made = 0;
  const made1 = (): void => {
    if (++made > limit) throw new EffectTooBigError(made, limit);
  };
  const shots: Shot[] = [];
  const touches: Touch[] = [];
  const landings: { t: number; at: Required<Offset> }[] = [];
  const sounds: { t: number; at: Required<Offset>; sound: number }[] = [];
  let steps = 0;
  const target = options.target ? full(options.target) : undefined;

  /** Plans one part from a time and a place; how long it took. */
  const walk = (part: Fx, t: number, origin: Required<Offset>): number => {
    switch (part.kind) {
      case 'wait':
        return part.seconds;
      case 'at':
        return walk(part.fx, t, plus(origin, part.by));
      case 'sequence': {
        let took = 0;
        for (const one of part.parts) took += walk(one, t + took, origin);
        return took;
      }
      case 'together':
        return Math.max(0, ...part.parts.map((one) => walk(one, t, origin)));
      case 'repeat': {
        let took = 0;
        for (let i = 0; i < part.times; i++) {
          const once = walk(part.fx, t + took, origin);
          took += part.every >= 0 ? (i < part.times - 1 ? part.every : once) : once;
        }
        return took;
      }
      case 'choose': {
        const all = part.options.reduce((sum, one) => sum + one.weight, 0);
        let roll = random() * all;
        for (const one of part.options) {
          roll -= one.weight;
          if (roll < 0) return walk(one.fx, t, origin);
        }
        const last = part.options[part.options.length - 1];
        return last ? walk(last.fx, t, origin) : 0;
      }
      case 'lightning': {
        made1();
        shots.push({
          t,
          kind: 'lightning',
          at: origin,
          graphic: 0,
          hue: 0,
          blend: 'normal',
          speed: 0,
          duration: 0,
          step: steps,
          priority: 'high',
        });
        made1();
        touches.push({ t, at: origin, step: steps++ });
        if (part.sound !== undefined) sounds.push({ t, at: origin, sound: part.sound });
        return 0;
      }
      case 'each': {
        const laid = part.shape(context);
        let took = 0;
        laid.forEach((step, i) => {
          for (const offset of step)
            took = Math.max(
              took,
              i * part.every + walk(part.fx, t + i * part.every, plus(origin, offset)),
            );
        });
        return took;
      }
      case 'missile': {
        const from = part.from ? plus(origin, part.from) : origin;
        const to = part.to === 'target' ? (target ?? origin) : plus(origin, part.to);
        const tile: TileInfo = {
          ...from,
          step: 0,
          steps: 1,
          distance: 0,
          direction: undefined,
          facing: context.facing,
        };
        const speed = part.look.speed ?? 10;
        const lands = t + travelTime(from, to, speed);
        made1();
        shots.push({
          t,
          kind: 'moving',
          at: from,
          to: part.to === 'target' && target ? 'target' : to,
          graphic: pickOf(part.look.graphic, tile, random),
          hue: hueOf(part.look.hue, tile, random),
          blend: part.look.blend !== undefined ? pickOf(part.look.blend, tile, random) : 'normal',
          speed,
          duration: part.look.duration ?? 10,
          explodes: part.explodes,
          lands,
          ...(part.priority ? { priority: part.priority } : {}),
          step: steps,
        });
        if (part.look.sound !== undefined) sounds.push({ t, at: from, sound: part.look.sound });
        landings.push({ t: lands, at: to });
        const after = part.then ? walk(part.then, lands, to) : 0;
        return lands - t + after;
      }
      case 'pattern': {
        const laid = part.shape(context);
        let last = 0;
        laid.forEach((step, i) => {
          const when = t + i * part.every;
          const number = steps++;
          if (i === 0 && part.sound !== undefined)
            sounds.push({ t: when, at: origin, sound: part.sound });
          // Each look's sound once for the step, where its first tile is.
          if (step.length > 0)
            for (const one of part.looks)
              if (one.sound !== undefined)
                sounds.push({
                  t: when + Math.max(0, one.delay ?? 0),
                  at: plus(origin, step[0]!),
                  sound: one.sound,
                });
          for (const offset of step) {
            const at = plus(origin, offset);
            if (part.touch !== false) {
              made1();
              touches.push({ t: when, at, step: number });
            }
            const tile: TileInfo = {
              ...at,
              step: i,
              steps: laid.length,
              distance: distance(offset.dx, offset.dy),
              direction: directionOf(offset.dx, offset.dy),
              facing: context.facing,
            };
            for (const one of part.looks) {
              const delay = Math.max(0, one.delay ?? 0);
              made1();
              shots.push({
                t: when + delay,
                kind: 'at',
                at: one.dz ? { ...at, dz: at.dz + one.dz } : at,
                graphic: pickOf(one.graphic, tile, random),
                hue: hueOf(one.hue, tile, random),
                blend: one.blend !== undefined ? pickOf(one.blend, tile, random) : 'normal',
                speed: one.speed ?? 10,
                duration: one.duration ?? 10,
                step: number,
                ...(part.priority ? { priority: part.priority } : {}),
              });
              last = Math.max(last, i * part.every + delay);
            }
          }
        });
        return laid.length === 0 ? 0 : last;
      }
    }
  };

  walk(fx, 0, { dx: 0, dy: 0, dz: 0 });
  shots.sort((a, b) => a.t - b.t);
  touches.sort((a, b) => a.t - b.t);

  // Too many: thinned evenly within each step, so that the shape keeps its look; the first of every step, and every missile, kept.
  const most = Math.max(1, Math.floor(options.most ?? 1500));
  let kept = shots;
  if (shots.length > most) {
    const firsts = new Set<number>();
    let sure = 0;
    for (const shot of shots)
      if (shot.kind === 'moving' || !firsts.has(shot.step)) {
        if (shot.kind !== 'moving') firsts.add(shot.step);
        sure++;
      }
    const keep = Math.max(0, most - sure) / Math.max(1, shots.length - sure);
    const seen = new Map<number, number>();
    firsts.clear();
    kept = shots.filter((shot) => {
      if (shot.kind === 'moving') return true;
      if (!firsts.has(shot.step)) {
        firsts.add(shot.step);
        return true;
      }
      const n = (seen.get(shot.step) ?? 0) + 1;
      seen.set(shot.step, n);
      return Math.floor(n * keep) !== Math.floor((n - 1) * keep);
    });
  }
  return {
    shots: kept,
    touches,
    landings,
    sounds: sounds.sort((a, b) => a.t - b.t),
    lasts: Math.max(0, ...kept.map((shot) => shot.lands ?? shot.t)),
    trimmed: shots.length - kept.length,
  };
}
