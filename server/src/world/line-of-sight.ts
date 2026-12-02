import type { Point3, TerrainTiles } from './movement.ts';
import { TileFlag, type TileData } from './tile-data.ts';
import type { StaticTile } from './tile-matrix.ts';

/**
 * Whether one point can be seen from another: whether a spell, an arrow or a
 * hand can go between them.
 *
 * The rule is the one RunUO and ServUO use, kept because it decides fights
 * and players know its edges: a straight line is walked from one point to the
 * other a step at a time, and at every tile it passes the ground must not
 * rise into it and nothing marked as a wall or a window in the client's own
 * tile data may stand in it. What stands on the very tile being looked at
 * does not hide that tile, so a wall can itself be targeted.
 */

/** How high above its feet a mobile's eyes are, and where on it others aim. */
export const EYE_HEIGHT = 14;
/** Nothing is seen from farther than this, whatever is in between. */
export const MAX_SIGHT = 19;
/** The black tile of a cave wall: solid rock unless something is drawn over it. */
const SOLID_ROCK = 0x244;

/** What a line of sight needs to know about a map. */
export interface Sighted {
  tiles: TerrainTiles;
  data: TileData;
  /** Everything standing on a tile that is not part of the map itself: buildings, and things lying or placed there. */
  objectsAt(x: number, y: number): readonly StaticTile[];
}

/** Land tiles that mark "nothing here" (void and cave/dungeon filler); the same set movement ignores. */
function landIgnored(id: number): boolean {
  return id === 2 || id === 0x1db || (id >= 0x1ae && id <= 0x1b5);
}

const within = (value: number, a: number, b: number): boolean =>
  value < Math.max(a, b) + 0.5 && value > Math.min(a, b) - 0.5;

/** The tiles, with heights, that a straight line between two points passes through. */
function pathBetween(from: Point3, to: Point3): Point3[] {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const path: Point3[] = [];
  let { x, y, z } = from;
  while (within(x, to.x, from.x) && within(y, to.y, from.y) && within(z, to.z, from.z)) {
    const point = { x: Math.round(x), y: Math.round(y), z: Math.round(z) };
    const last = path[path.length - 1];
    if (!last || last.x !== point.x || last.y !== point.y || last.z !== point.z) path.push(point);
    x += dx / length;
    y += dy / length;
    z += dz / length;
  }
  const last = path[path.length - 1];
  if (last && (last.x !== to.x || last.y !== to.y || last.z !== to.z)) path.push({ ...to });
  return path;
}

export function lineOfSight(map: Sighted, origin: Point3, target: Point3): boolean {
  if (Math.abs(origin.x - target.x) > MAX_SIGHT || Math.abs(origin.y - target.y) > MAX_SIGHT)
    return false;
  // The line is always walked the same way, so that what A sees of B, B sees of A.
  const swap =
    origin.x > target.x ||
    (origin.x === target.x &&
      (origin.y > target.y || (origin.y === target.y && origin.z > target.z)));
  const [from, to] = swap ? [target, origin] : [origin, target];
  if (from.x === to.x && from.y === to.y && from.z === to.z) return true;

  const { tiles, data } = map;
  const blocks = TileFlag.window | TileFlag.noShoot;
  const endTop = target.z + 1;
  for (const point of pathBetween(from, to)) {
    if (!tiles.contains(point.x, point.y)) return false;
    const top = point.z + 1;
    const atEnd = point.x === target.x && point.y === target.y;

    const landId = tiles.landId(point.x, point.y);
    const corners = [
      tiles.landZ(point.x, point.y),
      tiles.landZ(point.x, point.y + 1),
      tiles.landZ(point.x + 1, point.y),
      tiles.landZ(point.x + 1, point.y + 1),
    ];
    const low = Math.min(...corners);
    const high = Math.max(...corners);
    if (
      low <= top &&
      high >= point.z &&
      (!atEnd || low > endTop || high < target.z) &&
      !landIgnored(landId)
    )
      return false;

    const fixed = tiles.staticsAt(point.x, point.y);
    const placed = map.objectsAt(point.x, point.y);
    if (landId === SOLID_ROCK && fixed.length === 0 && placed.length === 0) return false;

    for (const tile of [...fixed, ...placed]) {
      if ((data.itemFlag(tile.id) & blocks) === 0) continue;
      const tileTop = tile.z + data.itemCalcHeight(tile.id);
      if (tile.z > top || tileTop < point.z) continue;
      if (!atEnd || tile.z > endTop || tileTop < target.z) return false;
    }
  }
  return true;
}
