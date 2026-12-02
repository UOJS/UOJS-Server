import type { World } from './world.ts';

/**
 * Finding a way round obstacles, for a creature whose straight line to its
 * target is blocked.
 *
 * A* over the tiles within a fixed distance of the start, using the same
 * step check as all other movement, so a path never crosses anything a
 * creature could not walk. Every step costs the same in this game, diagonal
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

  cost.fill(UNVISITED);
  closed.fill(0);
  const keyOf = (x: number, y: number): number =>
    (x - from.x + RADIUS) * SIDE + (y - from.y + RADIUS);
  const xOf = (key: number): number => Math.floor(key / SIDE) - RADIUS + from.x;
  const yOf = (key: number): number => (key % SIDE) - RADIUS + from.y;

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

    const here = { map: from.map, x, y, z: height[current] ?? 0 };
    const nextCost = (cost[current] ?? 0) + 1;
    for (let direction = 0; direction < 8; direction++) {
      const step = world.tryStep(here, direction, gait);
      if (!step || Math.abs(step.x - from.x) > RADIUS || Math.abs(step.y - from.y) > RADIUS)
        continue;
      const key = keyOf(step.x, step.y);
      if (closed[key] || nextCost >= (cost[key] ?? UNVISITED)) continue;
      cost[key] = nextCost;
      height[key] = Math.max(-128, Math.min(127, step.z));
      cameFrom[key] = current;
      cameBy[key] = direction;
      open.push(key);
    }
  }
  return undefined;
}
