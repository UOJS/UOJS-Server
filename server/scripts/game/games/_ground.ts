import type { ApiRead, Engine, Shard } from '@uojs/server/scripting';

/**
 * The ground check: whether each of a game's fields is fit to play on, on the map it is on now. A
 * field wants open, level ground that anyone may stand on, with nothing of the map's own on it
 * (trees, rocks, walls) and no house or thing lying there. Every shard's map files are its own, so
 * what was fit on one may not be on another: staff read it on the panel (each game's `ground`),
 * and a game's own tests can ask it of their rooms.
 */

/** What the check found on one field. */
export interface GroundReport {
  /** The field, by its number from 1, and where it lies. */
  field: number;
  map: number;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Whether the map's files were there to read: nothing below is known where they were not. */
  checked: boolean;
  /** Tiles nobody may stand on (water, rock, the map's walls). */
  blocked: number;
  /** Tiles off the field's level by more than a step (its most common height). */
  uneven: number;
  /** Tiles with something of the map's own on them (a tree, a rock, a fence). */
  fixtures: number;
  /** Tiles a house covers, and tiles with things lying on them (but the game's own). */
  houses: number;
  things: number;
  /** Tiles of the game's own layout that are open but cannot be reached from its start: not counted by the map's check, but by a layout's. */
  cutOff?: number;
  /** Fit to play on: every tile open, level and clear. */
  fit: boolean;
  /** A few of the tiles at fault, with why, to go and see. */
  faults: { x: number; y: number; why: string }[];
}

/** How far off the field's level a tile may be and still be level: a step. */
const STEP = 2;
/** How many faults each report names. */
const NAMED = 8;

/**
 * Checks each room as a field on a map: every tile of it, but its edge (the field's wall of
 * nothing, which players never stand on) where `edge` is given.
 */
export function checkGround(
  engine: Engine,
  shard: Shard,
  map: number,
  rooms: readonly (readonly [x: number, y: number, width: number, height: number])[],
  options: { edge?: number; owns?(serial: number): boolean } = {},
): GroundReport[] {
  const edge = options.edge ?? 0;
  return rooms.map(([x0, y0, width, height], i) => {
    const report: GroundReport = {
      field: i + 1,
      map,
      x: x0,
      y: y0,
      width,
      height,
      checked: engine.groundAt({ map, x: x0 + edge, y: y0 + edge }) !== undefined,
      blocked: 0,
      uneven: 0,
      fixtures: 0,
      houses: 0,
      things: 0,
      fit: false,
      faults: [],
    };
    if (!report.checked) return report;
    const fault = (x: number, y: number, why: string): void => {
      if (report.faults.length < NAMED) report.faults.push({ x, y, why });
    };
    const heights = new Map<number, number>();
    const tiles: { x: number; y: number; z: number | undefined }[] = [];
    for (let y = y0 + edge; y < y0 + height - edge; y++)
      for (let x = x0 + edge; x < x0 + width - edge; x++) {
        const z = engine.standableZ({ map, x, y });
        tiles.push({ x, y, z });
        if (z !== undefined) heights.set(z, (heights.get(z) ?? 0) + 1);
      }
    const level = [...heights].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
    for (const { x, y, z } of tiles) {
      const spot = { map, x, y };
      if (z === undefined) {
        report.blocked++;
        fault(x, y, 'nobody may stand here');
      } else if (Math.abs(z - level) > STEP) {
        report.uneven++;
        fault(x, y, `at height ${z}, not ${level}`);
      }
      const ground = engine.groundAt(spot);
      if (ground && ground.fixtures.length > 0) {
        report.fixtures++;
        fault(x, y, `the map's own 0x${ground.fixtures[0]!.toString(16)}`);
      }
      if (engine.houseAt(spot)) {
        report.houses++;
        fault(x, y, 'a house');
      }
      const lying = shard.thingsAt(spot).filter((thing) => !options.owns?.(thing.serial));
      if (lying.length > 0) {
        report.things++;
        fault(x, y, `${lying[0]!.name} lies here`);
      }
    }
    report.fit =
      report.blocked === 0 &&
      report.uneven === 0 &&
      report.fixtures === 0 &&
      report.houses === 0 &&
      report.things === 0;
    return report;
  });
}

/** Open ground found for a field: its corner and size, on a map. */
export interface GroundSpot {
  map: number;
  x: number;
  y: number;
  width: number;
  height: number;
  /** How far its corner is from where the search began, in tiles. */
  away: number;
}

/** What a search for ground found, and how far it went. */
export interface GroundSearch {
  spots: GroundSpot[];
  /** Places looked at, and whether the time ran out before the area was all looked over. */
  looked: number;
  timedOut: boolean;
}

/** How far apart the corners looked at lie: a field's corner on every so many tiles. */
const SEARCH_STEP = 8;
/** Tiles kept clear between a spot found and any other field, found or a game's. */
const SEARCH_GAP = 4;

/**
 * Looks for open, level, clear ground for fields of a size, nearest a spot first: the same test
 * as `checkGround` gives each field, every tile, its edge left out. Places that overlap `avoid`
 * (the fields of every game, say), or a spot already found, are passed over. Stops at `count`
 * spots, at `within` tiles of the start, or when `ms` of the server's time are spent. All at once:
 * `findGroundSoon` does it a slice at a time.
 */
export function findGround(...args: Parameters<typeof searching>): GroundSearch {
  const search = searching(...args);
  for (;;) {
    const step = search.next();
    if (step.done) return step.value;
  }
}

/**
 * The same, a slice at a time: a few milliseconds of looking, then the server left to run the
 * game, then on. What the panel's Find other ground asks, so a long search holds nobody up.
 */
export async function findGroundSoon(...args: Parameters<typeof searching>): Promise<GroundSearch> {
  const search = searching(...args);
  for (;;) {
    const step = search.next();
    if (step.done) return step.value;
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
}

/** How long one slice of a search looks before the server is left to run. */
const SLICE_MS = 15;

/** The search: it yields when a slice's time is up, and gives what it found as it ends. */
function* searching(
  engine: Engine,
  shard: Shard,
  map: number,
  size: { width: number; height: number },
  options: {
    near: { x: number; y: number };
    count?: number;
    within?: number;
    edge?: number;
    avoid?: readonly (readonly [x: number, y: number, width: number, height: number])[];
    owns?(serial: number): boolean;
    ms?: number;
    now?: () => number;
  },
): Generator<void, GroundSearch> {
  const count = options.count ?? 4;
  const within = options.within ?? 1024;
  const edge = options.edge ?? 0;
  const now = options.now ?? (() => performance.now());
  const budget = options.ms ?? 2000;
  /** The time spent in slices before this one. */
  let spent = 0;
  let sliceFrom = now();
  const bounds = engine.mapSize(map);
  const taken: [number, number, number, number][] = (options.avoid ?? []).map(([x, y, w, h]) => [
    x,
    y,
    w,
    h,
  ]);
  const overlaps = (x: number, y: number): boolean =>
    taken.some(
      ([tx, ty, tw, th]) =>
        x < tx + tw + SEARCH_GAP &&
        tx < x + size.width + SEARCH_GAP &&
        y < ty + th + SEARCH_GAP &&
        ty < y + size.height + SEARCH_GAP,
    );
  // One tile fit: open, level with the field's first, and clear.
  const fitAt = (x: number, y: number, level: number | undefined): number | undefined => {
    const spot = { map, x, y };
    const z = engine.standableZ(spot);
    if (z === undefined || (level !== undefined && Math.abs(z - level) > STEP)) return undefined;
    const ground = engine.groundAt(spot);
    if (!ground || ground.fixtures.length > 0 || engine.houseAt(spot)) return undefined;
    if (shard.thingsAt(spot).some((thing) => !options.owns?.(thing.serial))) return undefined;
    return z;
  };
  // A place fit: a few tiles across it first, which most places fail at once, then every one.
  const fit = (x0: number, y0: number): boolean => {
    const x1 = x0 + size.width - edge;
    const y1 = y0 + size.height - edge;
    const level = fitAt(x0 + edge, y0 + edge, undefined);
    if (level === undefined) return false;
    for (let y = y0 + edge; y < y1; y += 4)
      for (let x = x0 + edge; x < x1; x += 4) if (fitAt(x, y, level) === undefined) return false;
    for (let y = y0 + edge; y < y1; y++)
      for (let x = x0 + edge; x < x1; x++) if (fitAt(x, y, level) === undefined) return false;
    return true;
  };

  const spots: GroundSpot[] = [];
  let looked = 0;
  const start = {
    x: Math.floor(options.near.x / SEARCH_STEP) * SEARCH_STEP,
    y: Math.floor(options.near.y / SEARCH_STEP) * SEARCH_STEP,
  };
  // Ring by ring outwards from the start, a corner every so many tiles.
  for (let ring = 0; ring * SEARCH_STEP <= within; ring++) {
    const r = ring * SEARCH_STEP;
    const corners: [number, number][] = [];
    if (ring === 0) corners.push([start.x, start.y]);
    else
      for (let d = -r; d < r; d += SEARCH_STEP)
        corners.push(
          [start.x + d, start.y - r],
          [start.x + r, start.y + d],
          [start.x - d, start.y + r],
          [start.x - r, start.y - d],
        );
    for (const [x, y] of corners) {
      if (x < 0 || y < 0 || x + size.width > bounds.width || y + size.height > bounds.height)
        continue;
      if (overlaps(x, y)) continue;
      looked++;
      if (fit(x, y)) {
        spots.push({
          map,
          x,
          y,
          width: size.width,
          height: size.height,
          away: Math.max(Math.abs(x - options.near.x), Math.abs(y - options.near.y)),
        });
        taken.push([x, y, size.width, size.height]);
        if (spots.length >= count) return { spots, looked, timedOut: false };
      }
      const slice = now() - sliceFrom;
      if (spent + slice > budget) return { spots, looked, timedOut: true };
      if (slice > SLICE_MS) {
        spent += slice;
        yield;
        sliceFrom = now();
      }
    }
  }
  return { spots, looked, timedOut: false };
}

/** The read every game offers as `ground`: its fields checked, on the map it is on now. */
export function groundRead(check: () => GroundReport[]): ApiRead {
  return {
    summary:
      "Whether each field is fit to play on, on the map the game is on now: for each, where it lies, whether the map's files were there to read, and how many tiles nobody may stand on, are off its level, have something of the map's own on them, are under a house or have something lying on them; whether it is fit; and a few of the tiles at fault, with why. Every shard's map files are its own: a field fit on one may not be on another.",
    read: () => {
      const fields = check();
      return { fit: fields.every((one) => one.fit || !one.checked), fields };
    },
  };
}
