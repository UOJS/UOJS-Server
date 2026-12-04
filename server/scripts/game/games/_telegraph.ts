import type { Engine, Spot } from '@uojs/server/scripting';
import {
  DIRECTIONS,
  allAtOnce,
  disc,
  lineBetween,
  look,
  missile,
  pattern,
  play,
  shockwave,
  telegraph,
  together,
  type Fx,
  type Look,
  type Offset,
  type Playing,
  type Shape,
} from '../_fx/index.ts';
import type { Game, GameHolder, GameRun } from './_api.ts';

/**
 * Telegraphs: a strike warned of on the ground before it lands. The ground it
 * will strike is shown first (a red disc about a stomp, a lane toward whoever
 * a breath is aimed at), then the strike plays, and only those still on a
 * struck tile as it lands there are hit, once each however many of its tiles
 * reach them. A summoning is warned of the same way, in purple, and harms
 * nobody: what comes is the game's to bring.
 *
 * The plain functions need no game: `warnedStrike` plays a strike, `stomp` and
 * `breath` make the usual ones, `glow` warns of a summoning. A game that would
 * have every strike of a run stop as the run ends takes up `telegraphs(g)`.
 */

/** Being dodgeable, a warned strike harms a fifth more than a blow that could not be. */
export const WARNED_HARM = 1.2;

/** Someone who may be struck: where they stand. A being will do. */
export interface Placed {
  serial: number;
  x: number;
  y: number;
  map?: number;
}

/** A warned strike: where it is played, what it looks like, and whom it may hit. */
export interface Strike<T extends Placed = Placed> {
  /** Where it is played from: the one who strikes, as they stand. */
  at: Spot;
  /** The warning and the strike: `stomp`, `breath`, or any `telegraph` of the effects library. */
  fx: Fx;
  /** What it is called in the list of effects playing: "the lich's stomp". */
  label: string;
  /** The most shots it is sent as (300 if not said): a field of many players is not flooded. */
  most?: number;
  /** The way it faces, 0 north round by the east, for shapes that turn with it. */
  facing?: number;
  /** Those it may strike, as each of its tiles lands. */
  targets(): Iterable<T>;
  /** What striking one of them does: once each, however many of its tiles reach them. */
  hit(who: T): void;
  /** Whether it strikes no more (the one striking slain, the run over): it stops where it is. */
  stopped?(): boolean;
}

/**
 * Plays a warned strike: as each of its strike's tiles lands (never the warning's), those of its
 * targets standing there are hit, each once. Stopped before it lands, it strikes nobody.
 */
export function warnedStrike<T extends Placed>(engine: Engine, strike: Strike<T>): Playing {
  const struck = new Set<number>();
  let over = false;
  let playing: Playing | undefined;
  playing = play(engine, strike.fx, strike.at, {
    most: strike.most ?? 300,
    label: strike.label,
    ...(strike.facing !== undefined ? { facing: strike.facing } : {}),
    onTile: (spot) => {
      if (over) return;
      if (strike.stopped?.()) {
        over = true;
        playing?.stop();
        return;
      }
      for (const who of strike.targets()) {
        if (struck.has(who.serial)) continue;
        if ((who.map ?? spot.map) !== spot.map || who.x !== spot.x || who.y !== spot.y) continue;
        struck.add(who.serial);
        strike.hit(who);
      }
    },
  });
  if (over) playing.stop();
  return playing;
}

/** A stomp: a red disc about the one who stomps for so many seconds, then dust thrown out as far. */
export function stomp(
  radius: number,
  seconds: number,
  options: { warn?: Look; strike?: Fx } = {},
): Fx {
  return telegraph(disc(radius), options.strike ?? shockwave({ range: radius }), {
    seconds,
    ...(options.warn ? { warn: options.warn } : {}),
  });
}

/**
 * The tiles of a lane from beside a spot toward an offset from it, so long, one after another:
 * past whoever it is aimed at if it is longer than the way to them. Aimed at the spot itself, it
 * goes the way given as `facing` (north if not said).
 */
export function laneTiles(dx: number, dy: number, length: number, facing = 0): Offset[] {
  if (dx === 0 && dy === 0) [dx, dy] = DIRECTIONS[facing & 7]!;
  const far = Math.max(Math.abs(dx), Math.abs(dy), 1);
  const end = { dx: Math.round((dx * length) / far), dy: Math.round((dy * length) / far) };
  return lineBetween({ dx: 0, dy: 0 }, end)
    .slice(1)
    .map((tile) => ({ dx: tile.dx, dy: tile.dy }));
}

/** A lane as a shape: its tiles one step after another, as what goes down it travels. */
export const lane =
  (dx: number, dy: number, length: number, facing = 0): Shape =>
  () =>
    laneTiles(dx, dy, length, facing).map((tile) => [tile]);

/** Fire standing a moment on each tile of a breath's lane, as it travels down it. */
export const BREATH_FIRE = look(0x3709, { duration: 20 });
/** The fireball flying down a breath's lane. */
export const BREATH_BALL = look(0x36d4, { speed: 7, sound: 0x15e });

/** A breath made: its effect, its lane's shape and tiles, and the far end. */
export interface Breath {
  fx: Fx;
  shape: Shape;
  tiles: readonly Offset[];
  end: Offset;
}

/**
 * A breath toward an offset (whoever it is aimed at, as they stand now): its lane shown for so many
 * seconds, then a fireball down it and fire on each tile as it passes. The lane runs `beyond`
 * tiles past them (2 if not said), and never more than `reach` long (12 if not said), so that one
 * who steps aside is missed and one who runs on down it is not.
 */
export function breath(
  dx: number,
  dy: number,
  seconds: number,
  options: {
    reach?: number;
    beyond?: number;
    facing?: number;
    ball?: Look;
    fire?: Look;
    warn?: Look;
  } = {},
): Breath {
  const far = Math.max(Math.abs(dx), Math.abs(dy), 1);
  const length = Math.min(options.reach ?? 12, far + (options.beyond ?? 2));
  const tiles = laneTiles(dx, dy, length, options.facing);
  const shape: Shape = () => tiles.map((tile) => [tile]);
  const end = tiles[tiles.length - 1] ?? { dx: 0, dy: 0 };
  const fx = telegraph(
    shape,
    together(
      missile(options.ball ?? BREATH_BALL, { to: end }),
      pattern(shape, options.fire ?? BREATH_FIRE, { every: 0.05 }),
    ),
    { seconds, ...(options.warn ? { warn: options.warn } : {}) },
  );
  return { fx, shape, tiles, end };
}

/** A summoning's warning, in its own purple. */
export const SUMMON_GLOW = look(0x376a, { hue: 0x0013, blend: 'lighten more' });

/**
 * Warns of a summoning: the ground within so far glows purple for so many seconds, where what is
 * summoned will come. It harms nobody.
 */
export function glow(
  engine: Engine,
  at: Spot,
  radius: number,
  seconds: number,
  options: { look?: Look; most?: number } = {},
): Playing {
  const warning = {
    ...(options.look ?? SUMMON_GLOW),
    duration: Math.max(1, Math.min(255, Math.round(seconds * 20))),
  };
  return play(
    engine,
    pattern(allAtOnce(disc(radius)), warning, { every: 0, touch: false, priority: 'high' }),
    at,
    { most: options.most ?? 300 },
  );
}

/** A game's telegraphs: every strike of a run stopped as the run ends. */
export interface Telegraphs<R> {
  /** A warned strike on a run's field: it strikes nobody once the run is ending. */
  strike<T extends Placed>(run: R, strike: Strike<T>): Playing;
  /** A summoning warned of on a run's field, unless the run is ending (it is all sent at once). */
  glow(
    run: R,
    at: Spot,
    radius: number,
    seconds: number,
    options?: { look?: Look; most?: number },
  ): Playing | undefined;
  /** How many strikes of a run are playing. */
  playing(run: R): number;
  /** Stops every strike of a run. */
  stop(run: R): void;
}

/** Takes up telegraphs for a game: shown in the `game` read as how many strikes are playing on a run. */
export function telegraphs<R extends GameRun<H>, H extends GameHolder, O extends string>(
  g: Game<R, H, O>,
): Telegraphs<R> {
  const { engine } = g.tools;
  /** What plays on each run, and until when. */
  const ofRun = new WeakMap<R, Map<Playing, number>>();
  const held = (run: R): Map<Playing, number> => {
    let playing = ofRun.get(run);
    if (!playing) ofRun.set(run, (playing = new Map()));
    const now = engine.now();
    for (const [one, until] of playing) if (one.stopped || now >= until) playing.delete(one);
    return playing;
  };
  const hold = (run: R, playing: Playing): void => {
    held(run).set(playing, engine.now() + playing.lasts);
  };
  const over = (run: R): boolean => run.ending || !g.runs.has(run.id);
  const stop = (run: R): void => {
    for (const one of ofRun.get(run)?.keys() ?? []) one.stop();
    ofRun.delete(run);
  };
  g.part({
    name: 'telegraphs',
    view: (run) => ({ playing: held(run).size }),
    ended: stop,
  });
  return {
    strike(run, strike) {
      const playing = warnedStrike(engine, {
        ...strike,
        stopped: () => over(run) || (strike.stopped?.() ?? false),
      });
      hold(run, playing);
      return playing;
    },
    glow: (run, at, radius, seconds, options) =>
      over(run) ? undefined : glow(engine, at, radius, seconds, options),
    playing: (run) => held(run).size,
    stop,
  };
}
