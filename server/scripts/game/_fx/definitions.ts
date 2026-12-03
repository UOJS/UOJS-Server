import type { EffectBlend } from '@uojs/server/scripting';
import {
  atEach,
  byDistance,
  byStep,
  choose,
  lightning,
  look,
  missile,
  offsetBy,
  pattern,
  repeat,
  sequence,
  telegraph,
  together,
  wait,
  type Fx,
  type Look,
  type Priority,
} from './fx.ts';
import { EffectTooBigError, MOST_WORK, plan, workOf, type Plan } from './fx.ts';
import { EFFECTS_BRIDGE, numbersFor, presetOf } from './presets.ts';
import {
  allAtOnce,
  burst,
  cone,
  disc,
  funnel,
  line,
  picture,
  pillar,
  point,
  reversed,
  ring,
  rotated,
  scaled,
  scatter,
  shifted,
  spinning,
  spiral,
  square,
  star,
  tiles,
  wall,
  type Offset,
  type Shape,
} from './shapes.ts';
import { words } from './words.ts';

/**
 * An effect written as plain data (JSON), so that one can be made without a
 * script: on the panel, kept with the shard, played by name like the game's
 * own. Each part is an object named by what it is:
 *
 *     { "pattern": { "burst": "$range" },
 *       "looks": [{ "graphic": 14089, "blend": "half transparent", "duration": 20 }],
 *       "every": 0.1, "sound": 520 }
 *
 * Parts: `pattern` (with `looks`, `every`, `sound`, `touch`, `priority`),
 * `missile` (a look, with `from`, `to`, `explodes`, `then`), `sequence`,
 * `together`, `repeat` (with `times`, `every`), `wait`, `at` (with `by`),
 * `each` (a shape, with `play`, `every`), `lightning`, `choose` (a list, each
 * an effect or `{ "effect", "weight" }`), `telegraph` (a shape, with
 * `strike`, `seconds`, `warn`), and `preset` (a named effect, with its
 * `numbers`).
 *
 * Shapes: `burst`, `ring`, `disc`, `point`, `line`, `cone` (with `spread`),
 * `square`, `star` (with `points`, `skip`, `turn`), `spiral` (with `turns`),
 * `scatter` (with `radius`, `steps`), `funnel` (with `travel`, `height`,
 * `climb`, `width`), `pillar` (with `climb`), `wall` (with `ahead`), `tiles`
 * (steps of offsets), `words` (with `ground`, `gap`), `picture` (rows of
 * text); and on any, `reversed`, `rotate`, `spin`, `scale`, `shift`,
 * `atOnce`.
 *
 * A number may be one of the effect's own numbers, `"$range"`, or worked
 * from one: `"$range*2"`, `"$range+1"`, `"$speed/10"`.
 */

export type Definition = Record<string, unknown>;

/** What is wrong with a definition, and where in it. */
export class DefinitionError extends Error {
  readonly path: string;
  constructor(path: string, message: string) {
    super(`${path || 'the effect'}: ${message}`);
    this.path = path;
  }
}

const BLENDS: readonly EffectBlend[] = [
  'normal',
  'darken',
  'lighten',
  'lighten more',
  'lighten less',
  'half transparent',
  'shadow',
];
const PRIORITIES: readonly Priority[] = ['high', 'normal', 'low'];
const SHAPES = [
  'burst',
  'ring',
  'disc',
  'point',
  'line',
  'cone',
  'square',
  'star',
  'spiral',
  'scatter',
  'funnel',
  'pillar',
  'wall',
  'tiles',
  'words',
  'picture',
] as const;
const PARTS = [
  'pattern',
  'missile',
  'sequence',
  'together',
  'repeat',
  'wait',
  'at',
  'each',
  'lightning',
  'choose',
  'telegraph',
  'preset',
] as const;
/** How deep parts may go, and how many a definition may have: a definition is the shard's to trust, but not to run away with. */
const MOST_DEPTH = 12;
const MOST_PARTS = 200;
/** How deep named effects may name others. */
const MOST_NESTING = 4;
let presetNesting = 0;
/**
 * How many times over its repeats may play a part, each within the last
 * (10 × 10 × 10 is 1,000): a repeat of 50 alone is allowed, but repeats
 * within repeats grow too fast for a shard to plan.
 */
const MOST_REPEATS = 1000;
/**
 * The most a definition may come to when played, counted as it is read
 * (`workOf`: every effect sent and tile reached, repeats and `each` counted
 * so many times over): refused before any of it is planned.
 */
const MOST_DEFINITION_WORK = MOST_WORK;
/** The most a shape's own numbers may be. */
const MOST_RADIUS = 30;
const MOST_TURNS = 20;
const MOST_POINTS = 36;
const MOST_HEIGHT = 120;
const MOST_ROW = 80;
const MOST_TILES = 3000;

/** Builds an effect from its definition and numbers; a DefinitionError for what is wrong. */
export function fromDefinition(
  definition: unknown,
  numbers: Readonly<Record<string, number>> = {},
): Fx {
  return definitionReader(numbers).effect(definition, '');
}

/**
 * What reads the parts of a definition with so many numbers: its numbers,
 * offsets, shapes, looks and effects, each by its path in the whole (for what
 * is said of a fault). For other kinds of definition that hold shapes and
 * effects (an encounter's abilities).
 */
export interface DefinitionReader {
  num(value: unknown, path: string, fallback?: number): number;
  offset(value: unknown, path: string): Offset;
  shape(value: unknown, path: string): Shape;
  look(value: unknown, path: string): Look;
  effect(value: unknown, path: string): Fx;
}

export function definitionReader(numbers: Readonly<Record<string, number>> = {}): DefinitionReader {
  let parts = 0;
  /** Each part's work, counted once as it is made (`workOf`). */
  const known = new WeakMap<Fx, number>();
  const isObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

  const num = (value: unknown, path: string, fallback?: number): number => {
    if (value === undefined && fallback !== undefined) return fallback;
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string') {
      const m = /^\$([a-z][a-z0-9]*)\s*(?:([*/+-])\s*(-?\d+(?:\.\d+)?))?$/i.exec(value.trim());
      if (m) {
        const base = numbers[m[1]!];
        if (base === undefined) throw new DefinitionError(path, `it has no number called ${m[1]}`);
        const by = Number(m[3]);
        switch (m[2]) {
          case '*':
            return base * by;
          case '/':
            return by === 0 ? base : base / by;
          case '+':
            return base + by;
          case '-':
            return base - by;
          default:
            return base;
        }
      }
    }
    throw new DefinitionError(path, 'is to be a number, or one of its numbers ("$range")');
  };
  const nums = (value: unknown, path: string): number[] => {
    if (!Array.isArray(value) || value.length === 0)
      throw new DefinitionError(path, 'is to be a list of numbers');
    return value.map((one, i) => num(one, `${path}[${i}]`));
  };
  const offset = (value: unknown, path: string): Offset => {
    if (!isObject(value)) throw new DefinitionError(path, 'is to be { "dx", "dy", "dz" }');
    return {
      dx: Math.round(num(value['dx'], `${path}.dx`, 0)),
      dy: Math.round(num(value['dy'], `${path}.dy`, 0)),
      ...(value['dz'] !== undefined ? { dz: Math.round(num(value['dz'], `${path}.dz`)) } : {}),
    };
  };
  const words_ = (value: unknown, path: string): string => {
    if (typeof value !== 'string' || value.length === 0)
      throw new DefinitionError(path, 'is to be words');
    if (value.length > 40) throw new DefinitionError(path, 'is longer than 40 letters');
    return value;
  };

  /** A number no greater than the most it may be; a clear refusal if it is. */
  const upTo = (value: unknown, path: string, fallback: number, most: number): number => {
    const n = num(value, path, fallback);
    if (n > most) throw new DefinitionError(path, `is ${n}, more than the most, ${most}`);
    return n;
  };
  /** A number at least so much (a climb of nothing would never end). */
  const atLeast = (n: number, path: string, least: number): number => {
    if (n < least) throw new DefinitionError(path, `is ${n}, less than the least, ${least}`);
    return n;
  };

  const shapeOf = (value: unknown, path: string): Shape => {
    if (!isObject(value)) throw new DefinitionError(path, 'is to be a shape, as { "burst": 3 }');
    const kind = SHAPES.find((key) => key in value);
    if (!kind) throw new DefinitionError(path, `is to name a shape: ${SHAPES.join(', ')}`);
    const at = `${path}.${kind}`;
    const v = value[kind];
    const r = () => Math.max(0, Math.min(30, Math.round(num(v, at))));
    let shape: Shape;
    switch (kind) {
      case 'burst':
        shape = burst(r());
        break;
      case 'ring':
        shape = ring(r());
        break;
      case 'disc':
        shape = disc(r());
        break;
      case 'point':
        shape = point;
        break;
      case 'line':
        shape = line(r());
        break;
      case 'cone':
        shape = cone(r(), { spread: num(value['spread'], `${path}.spread`, 45) });
        break;
      case 'square':
        shape = square(r());
        break;
      case 'star':
        shape = star(r(), {
          points: upTo(value['points'], `${path}.points`, 5, MOST_POINTS),
          skip: upTo(value['skip'], `${path}.skip`, 2, MOST_POINTS),
          turn: num(value['turn'], `${path}.turn`, 0),
        });
        break;
      case 'spiral':
        shape = spiral(r(), { turns: upTo(value['turns'], `${path}.turns`, 2, MOST_TURNS) });
        break;
      case 'scatter':
        shape = scatter(
          Math.max(1, Math.min(200, Math.round(num(v, at)))),
          upTo(value['radius'], `${path}.radius`, 5, MOST_RADIUS),
          { steps: Math.max(1, Math.round(num(value['steps'], `${path}.steps`, 1))) },
        );
        break;
      case 'funnel': {
        const f = isObject(v) ? v : {};
        shape = funnel({
          travel: upTo(f['travel'], `${at}.travel`, 10, MOST_RADIUS),
          height: upTo(f['height'], `${at}.height`, 80, MOST_HEIGHT),
          climb: atLeast(upTo(f['climb'], `${at}.climb`, 8, MOST_HEIGHT), `${at}.climb`, 1),
          width: upTo(f['width'], `${at}.width`, 5, MOST_RADIUS),
        });
        break;
      }
      case 'pillar':
        shape = pillar(Math.min(MOST_HEIGHT, num(v, at)), {
          climb: atLeast(
            upTo(value['climb'], `${path}.climb`, 10, MOST_HEIGHT),
            `${path}.climb`,
            1,
          ),
        });
        break;
      case 'wall':
        shape = wall(r(), { ahead: upTo(value['ahead'], `${path}.ahead`, 0, MOST_RADIUS) });
        break;
      case 'tiles': {
        if (!Array.isArray(v))
          throw new DefinitionError(at, 'is to be a list of steps, each a list of offsets');
        const many = v.reduce<number>(
          (sum, step) => sum + (Array.isArray(step) ? step.length : 0),
          0,
        );
        if (many > MOST_TILES)
          throw new DefinitionError(at, `has ${many} tiles, more than the most, ${MOST_TILES}`);
        shape = tiles(
          v.map((step, i) => {
            if (!Array.isArray(step))
              throw new DefinitionError(`${at}[${i}]`, 'is to be a list of offsets');
            return step.map((one, j) => offset(one, `${at}[${i}][${j}]`));
          }),
        );
        break;
      }
      case 'words':
        shape = words(words_(v, at), {
          ground: value['ground'] === true,
          gap: num(value['gap'], `${path}.gap`, 1),
        });
        break;
      case 'picture': {
        if (!Array.isArray(v) || v.some((row) => typeof row !== 'string') || v.length > 40)
          throw new DefinitionError(at, 'is to be rows of text, at most 40');
        const widest = Math.max(0, ...(v as string[]).map((row) => row.length));
        if (widest > MOST_ROW)
          throw new DefinitionError(
            at,
            `has a row ${widest} letters long, more than the most, ${MOST_ROW}`,
          );
        shape = picture(v as string[]);
        break;
      }
    }
    if (value['reversed'] === true) shape = reversed(shape);
    if (value['rotate'] !== undefined)
      shape = rotated(shape, num(value['rotate'], `${path}.rotate`));
    if (value['spin'] !== undefined) shape = spinning(shape, num(value['spin'], `${path}.spin`));
    if (value['scale'] !== undefined)
      shape = scaled(shape, Math.min(5, num(value['scale'], `${path}.scale`)));
    if (value['shift'] !== undefined)
      shape = shifted(shape, offset(value['shift'], `${path}.shift`));
    if (value['atOnce'] === true) shape = allAtOnce(shape);
    return shape;
  };

  const lookOf = (value: unknown, path: string): Look => {
    if (!isObject(value))
      throw new DefinitionError(path, 'is to be a look, as { "graphic": 14089 }');
    const graphic = Array.isArray(value['graphic'])
      ? nums(value['graphic'], `${path}.graphic`).map(Math.round)
      : Math.round(num(value['graphic'], `${path}.graphic`));
    const hueAt = `${path}.hue`;
    const h = value['hue'];
    const hue: Look['hue'] =
      h === undefined
        ? undefined
        : Array.isArray(h)
          ? nums(h, hueAt)
          : isObject(h) && 'range' in h
            ? {
                range: nums(h['range'], `${hueAt}.range`).slice(0, 2) as unknown as readonly [
                  number,
                  number,
                ],
              }
            : isObject(h) && 'byStep' in h
              ? byStep(nums(h['byStep'], `${hueAt}.byStep`))
              : isObject(h) && 'byDistance' in h
                ? byDistance(
                    nums(h['byDistance'], `${hueAt}.byDistance`),
                    num(h['far'], `${hueAt}.far`),
                  )
                : Math.round(num(h, hueAt));
    const blendOf = (one: unknown, at: string): EffectBlend => {
      if (typeof one !== 'string' || !BLENDS.includes(one as EffectBlend))
        throw new DefinitionError(at, `is to be one of ${BLENDS.join(', ')}`);
      return one as EffectBlend;
    };
    const b = value['blend'];
    const blend =
      b === undefined
        ? undefined
        : Array.isArray(b)
          ? b.map((one, i) => blendOf(one, `${path}.blend[${i}]`))
          : blendOf(b, `${path}.blend`);
    const opt = (key: string) =>
      value[key] !== undefined ? { [key]: num(value[key], `${path}.${key}`) } : {};
    return look(graphic, {
      ...(hue !== undefined ? { hue } : {}),
      ...(blend !== undefined ? { blend } : {}),
      ...opt('speed'),
      ...opt('duration'),
      ...opt('delay'),
      ...opt('dz'),
      ...opt('sound'),
    });
  };
  const looksOf = (value: unknown, path: string): Look[] =>
    Array.isArray(value)
      ? value.map((one, i) => lookOf(one, `${path}[${i}]`))
      : [lookOf(value, path)];
  const priorityOf = (value: unknown, path: string): Priority | undefined => {
    if (value === undefined) return undefined;
    if (!PRIORITIES.includes(value as Priority))
      throw new DefinitionError(path, `is to be one of ${PRIORITIES.join(', ')}`);
    return value as Priority;
  };

  /**
   * A part, with what it would come to when played counted as it is made:
   * refused there, before anything is planned. `times` is how many times
   * over the repeats it is within play it.
   */
  const effectOf = (value: unknown, path: string, depth: number, times = 1): Fx => {
    const fx = partOf(value, path, depth, times);
    const work = workOf(fx, { most: MOST_DEFINITION_WORK, known });
    if (work > MOST_DEFINITION_WORK)
      throw new DefinitionError(path, new EffectTooBigError(work, MOST_DEFINITION_WORK).message);
    return fx;
  };
  const partOf = (value: unknown, path: string, depth: number, times: number): Fx => {
    if (depth > MOST_DEPTH)
      throw new DefinitionError(path, `goes more than ${MOST_DEPTH} parts deep`);
    if (++parts > MOST_PARTS) throw new DefinitionError(path, `has more than ${MOST_PARTS} parts`);
    if (!isObject(value)) throw new DefinitionError(path, 'is to be a part, as { "pattern": ... }');
    const kind = PARTS.find((key) => key in value);
    if (!kind) throw new DefinitionError(path, `is to name a part: ${PARTS.join(', ')}`);
    const at = `${path}.${kind}`;
    const v = value[kind];
    const list = (what: unknown, where: string): Fx[] => {
      if (!Array.isArray(what) || what.length === 0)
        throw new DefinitionError(where, 'is to be a list of parts');
      return what.map((one, i) => effectOf(one, `${where}[${i}]`, depth + 1, times));
    };
    switch (kind) {
      case 'pattern': {
        const priority = priorityOf(value['priority'], `${path}.priority`);
        return pattern(shapeOf(v, at), looksOf(value['looks'], `${path}.looks`), {
          every: num(value['every'], `${path}.every`, 0.1),
          ...(value['sound'] !== undefined ? { sound: num(value['sound'], `${path}.sound`) } : {}),
          ...(value['touch'] === false ? { touch: false } : {}),
          ...(priority ? { priority } : {}),
        });
      }
      case 'missile': {
        const to = value['to'];
        const priority = priorityOf(value['priority'], `${path}.priority`);
        return missile(lookOf(v, at), {
          ...(value['from'] !== undefined ? { from: offset(value['from'], `${path}.from`) } : {}),
          to: to === undefined || to === 'target' ? 'target' : offset(to, `${path}.to`),
          explodes: value['explodes'] === true,
          ...(value['then'] !== undefined
            ? { then: effectOf(value['then'], `${path}.then`, depth + 1, times) }
            : {}),
          ...(priority ? { priority } : {}),
        });
      }
      case 'sequence':
        return sequence(...list(v, at));
      case 'together':
        return together(...list(v, at));
      case 'repeat': {
        const n = Math.max(1, Math.min(50, Math.round(num(value['times'], `${path}.times`, 2))));
        if (times * n > MOST_REPEATS)
          throw new DefinitionError(
            `${path}.times`,
            `with the repeats it is within, plays its part ${times * n} times over, more than the most, ${MOST_REPEATS}`,
          );
        return repeat(
          effectOf(v, at, depth + 1, times * n),
          n,
          ...(value['every'] !== undefined ? [num(value['every'], `${path}.every`)] : []),
        );
      }
      case 'wait':
        return wait(Math.min(30, num(v, at)));
      case 'at':
        return offsetBy(effectOf(v, at, depth + 1, times), offset(value['by'], `${path}.by`));
      case 'each':
        return atEach(shapeOf(v, at), effectOf(value['play'], `${path}.play`, depth + 1, times), {
          every: num(value['every'], `${path}.every`, 0.1),
        });
      case 'lightning':
        return lightning(
          value['sound'] !== undefined ? { sound: num(value['sound'], `${path}.sound`) } : {},
        );
      case 'choose': {
        if (!Array.isArray(v) || v.length === 0)
          throw new DefinitionError(at, 'is to be a list of parts');
        return choose(
          ...v.map((one, i) =>
            isObject(one) && 'effect' in one
              ? ([
                  effectOf(one['effect'], `${at}[${i}].effect`, depth + 1, times),
                  num(one['weight'], `${at}[${i}].weight`, 1),
                ] as const)
              : effectOf(one, `${at}[${i}]`, depth + 1, times),
          ),
        );
      }
      case 'telegraph': {
        const strike = value['strike'];
        return telegraph(
          shapeOf(v, at),
          isObject(strike) && PARTS.some((key) => key in strike)
            ? effectOf(strike, `${path}.strike`, depth + 1, times)
            : looksOf(strike, `${path}.strike`),
          {
            seconds: num(value['seconds'], `${path}.seconds`, 1),
            ...(value['warn'] !== undefined ? { warn: lookOf(value['warn'], `${path}.warn`) } : {}),
          },
        );
      }
      case 'preset': {
        if (typeof v !== 'string') throw new DefinitionError(at, 'is to be the name of an effect');
        const preset = presetOf(v);
        if (!preset) throw new DefinitionError(at, `there is no effect called ${v}`);
        const given = isObject(value['numbers']) ? value['numbers'] : {};
        const asked = Object.fromEntries(
          Object.entries(given).map(([key, one]) => [key, num(one, `${path}.numbers.${key}`)]),
        );
        // A named effect made from a definition may name another: never round in a circle.
        if (presetNesting >= MOST_NESTING)
          throw new DefinitionError(
            at,
            `names effects more than ${MOST_NESTING} deep (one names itself?)`,
          );
        presetNesting++;
        try {
          return preset.make(numbersFor(preset, asked));
        } finally {
          presetNesting--;
        }
      }
    }
  };
  return {
    num,
    offset,
    shape: shapeOf,
    look: lookOf,
    effect: (value, path) => effectOf(value, path, 0),
  };
}

/** What is wrong with a definition, in words; nothing if it is right. */
export function checkDefinition(
  definition: unknown,
  numbers: Readonly<Record<string, number>> = {},
): string | undefined {
  try {
    fromDefinition(definition, numbers);
    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

/** A definition planned without being saved, for the panel's live preview: its plan, or what is wrong with it. */
export function planDefinition(
  definition: unknown,
  options: {
    numbers?: Readonly<Record<string, number>>;
    facing?: number;
    target?: { dx: number; dy: number; dz?: number };
    seed?: number;
  } = {},
): Plan | { error: string } {
  try {
    return plan(fromDefinition(definition, options.numbers ?? {}), {
      ...(options.facing !== undefined ? { facing: options.facing } : {}),
      ...(options.target ? { target: options.target } : {}),
      ...(options.seed !== undefined ? { seed: options.seed } : {}),
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}
(globalThis as { [EFFECTS_BRIDGE]?: Record<string, unknown> })[EFFECTS_BRIDGE]!['planDefinition'] =
  planDefinition;
