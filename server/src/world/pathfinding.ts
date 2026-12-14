import { directionOffset } from './mobile.ts';
import { checkTile, footingAt, standingOn, type Footing, type Terrain } from './movement.ts';
import type { World } from './world.ts';

/**
 * Finding a way round obstacles, for a creature whose straight line to its
 * target is blocked.
 *
 * A* over the tiles within a fixed distance of the start, using the same
 * rules as all other movement (movement.ts's `checkMovement`), so a path
 * never crosses anything a creature could not walk. Nothing moves while it
 * looks, so each tile is read once a search, and from each tile each of its
 * neighbours is judged once: a diagonal step asks of the two straight ones
 * beside it again. Every step costs the same in this game, diagonal
 * or not, so the distance left is simply the larger of the two axis gaps.
 * The search is bounded twice over, by the area and by a count of tiles
 * examined, so one creature behind a long wall cannot hold up a tick.
 */

/** How far from the start a path may wander, in tiles. */
const RADIUS = 20;
const SIDE = RADIUS * 2 + 1;
const UNVISITED = 0xffff;

// Scratch space reused between searches; the server is single-threaded.
const cost = new Uint16Array(SIDE * SIDE);
const height = new Int8Array(SIDE * SIDE);
const cameFrom = new Int32Array(SIDE * SIDE);
const cameBy = new Uint8Array(SIDE * SIDE);
const closed = new Uint8Array(SIDE * SIDE);
const footings = new Array<Footing | undefined>(SIDE * SIDE).fill(undefined);
/** The heights of the steps in each direction from the tile being looked at: undefined where blocked, null where not asked yet. */
const around = new Array<number | undefined | null>(8).fill(null);

/**
 * Returns the directions to walk from `from` to stand next to `goal`, an
 * empty list if already there, or undefined if no way was found within the
 * limits.
 */
export function findPath(
  world: World,
  from: { map: number; x: number; y: number; z: number },
  goal: { x: number; y: number },
  maxTiles = 300,
): number[] | undefined {
  const distanceLeft = (x: number, y: number): number =>
    Math.max(Math.abs(goal.x - x), Math.abs(goal.y - y));
  if (distanceLeft(from.x, from.y) <= 1) return [];
  // The way is found as whoever asks would walk it: a swimmer's through water, a creature's round corners.
  const gait = world.gaitOf(from);
  if (distanceLeft(from.x, from.y) > RADIUS) return undefined;

  const map = world.map(from.map);
  const terrain = world.terrainOf(from.map);

  footings.fill(undefined);
  cost.fill(UNVISITED);
  closed.fill(0);
  const keyOf = (x: number, y: number): number =>
    (x - from.x + RADIUS) * SIDE + (y - from.y + RADIUS);
  const xOf = (key: number): number => Math.floor(key / SIDE) - RADIUS + from.x;
  const yOf = (key: number): number => (key % SIDE) - RADIUS + from.y;

  const footing = (key: number, x: number, y: number): Footing => {
    const known = footings[key];
    if (known) return known;
    const read = footingAt((terrain as Terrain).tiles, x, y);
    footings[key] = read;
    return read;
  };

  // The open list is small, so a plain array scanned for its best entry is enough.
  const open: number[] = [];
  const start = keyOf(from.x, from.y);
  cost[start] = 0;
  height[start] = Math.max(-128, Math.min(127, from.z));
  cameFrom[start] = -1;
  open.push(start);

  for (let examined = 0; open.length > 0 && examined < maxTiles; examined++) {
    let best = 0;
    let bestScore = Infinity;
    for (let i = 0; i < open.length; i++) {
      const key = open[i] ?? 0;
      const left = distanceLeft(xOf(key), yOf(key));
      // Prefer the lowest total, and among equals the one nearest the goal.
      const score = ((cost[key] ?? 0) + left) * 64 + left;
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    }
    const current = open[best] ?? 0;
    open[best] = open[open.length - 1] ?? 0;
    open.pop();
    if (closed[current]) continue;
    closed[current] = 1;

    const x = xOf(current);
    const y = yOf(current);
    if (distanceLeft(x, y) <= 1) {
      const path: number[] = [];
      for (let key = current; (cameFrom[key] ?? -1) !== -1; key = cameFrom[key] ?? -1)
        path.push(cameBy[key] ?? 0);
      return path.reverse();
    }

    const z = height[current] ?? 0;
    const nextCost = (cost[current] ?? 0) + 1;
    const start = terrain && standingOn(terrain.data, footing(current, x, y), z, gait);
    around.fill(null);
    // Where a step in a direction leads, the corners beside a diagonal aside. Asked only of tiles the search may reach.
    const stepTo = (direction: number): number | undefined => {
      if (!terrain || !start) return z;
      let to = around[direction];
      if (to === null) {
        const [dx, dy] = directionOffset(direction);
        const beside = footing(current + dx * SIDE + dy, x + dx, y + dy);
        to = around[direction] = checkTile(terrain.data, beside, z, start, gait);
      }
      return to;
    };
    for (let direction = 0; direction < 8; direction++) {
      const [dx, dy] = directionOffset(direction);
      const [toX, toY] = [x + dx, y + dy];
      if (toX < 0 || toY < 0 || toX >= map.width || toY >= map.height) continue;
      if (terrain && !terrain.tiles.contains(toX, toY)) continue;
      if (Math.abs(toX - from.x) > RADIUS || Math.abs(toY - from.y) > RADIUS) continue;
      const key = keyOf(toX, toY);
      if (closed[key] || nextCost >= (cost[key] ?? UNVISITED)) continue;
      const to = stepTo(direction);
      if (to === undefined) continue;
      if ((direction & 1) === 1) {
        const left = stepTo((direction + 7) & 7) !== undefined;
        const right = stepTo((direction + 1) & 7) !== undefined;
        if (gait.cutsCorners ? !left && !right : !left || !right) continue;
      }
      cost[key] = nextCost;
      height[key] = Math.max(-128, Math.min(127, to));
      cameFrom[key] = current;
      cameBy[key] = direction;
      open.push(key);
    }
  }
  return undefined;
}
