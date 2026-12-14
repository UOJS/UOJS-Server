import { directionOffset } from './mobile.ts';
import { TileFlag, type TileData } from './tile-data.ts';
import type { StaticTile } from './tile-matrix.ts';

/**
 * Walkability and step height, following the algorithm RunUO and ServUO use
 * (and the client mirrors), so client and server agree on every step.
 * Dynamic items are not considered yet; only land and statics.
 */

/** What the movement rules need to know about a map: its land, and everything solid standing on each tile. */
export interface TerrainTiles {
  contains(x: number, y: number): boolean;
  landId(x: number, y: number): number;
  landZ(x: number, y: number): number;
  staticsAt(x: number, y: number): readonly StaticTile[];
}

export interface Terrain {
  tiles: TerrainTiles;
  data: TileData;
}

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

/**
 * How something moves, where not as a person on foot does. One `flying` may
 * cross the tiles made to be flown over. One that `swims` goes over water as
 * over ground, and one that is `waterOnly` over nothing else (a sea serpent,
 * a dolphin). A creature (`cutsCorners`) takes a diagonal step with either
 * of the two tiles beside it clear; a player needs both.
 */
export interface Gait {
  flying?: boolean;
  swims?: boolean;
  waterOnly?: boolean;
  cutsCorners?: boolean;
  /** Walks through doors, shut or open: a ghost, a dead bonded pet, or one in the staff's grey body. */
  passesDoors?: boolean;
}

/**
 * Doors, for those who pass them: what the client's data flags a door, and
 * the few door graphics it does not (ServUO's Movement has the same list).
 */
const UNFLAGGED_DOORS = new Set([0x692, 0x846, 0x873, 0x6f5, 0x6f6]);
const isDoor = (data: TileData, id: number): boolean =>
  (data.itemFlag(id) & TileFlag.door) !== 0 || UNFLAGGED_DOORS.has(id);

const ON_FOOT: Gait = {};

const PERSON_HEIGHT = 16;
const STEP_HEIGHT = 2;
const IMPASSABLE_OR_SURFACE = TileFlag.impassable | TileFlag.surface;

/** Land tiles that mark "nothing here" (void and cave/dungeon filler). */
function landIgnored(id: number): boolean {
  return id === 2 || id === 0x1db || (id >= 0x1ae && id <= 0x1b5);
}

/** Whether the ground of a tile is closed to something moving so: rock and the like to all, water to all but swimmers, dry land to what lives in water. */
function landClosed(data: TileData, landId: number, gait: Gait): boolean {
  const flags = data.landFlag(landId);
  const wet = (flags & TileFlag.wet) !== 0;
  if (gait.waterOnly && !wet) return true;
  if ((flags & TileFlag.impassable) === 0) return false;
  return !(wet && (gait.swims || gait.waterOnly));
}

/** Whether a static is something to go on for one moving so: a floor that does not block, or water for a swimmer; never dry footing for what lives in water. */
function carries(data: TileData, id: number, gait: Gait): boolean {
  const flags = data.itemFlag(id);
  const wet = (flags & TileFlag.wet) !== 0;
  if (gait.waterOnly && !wet) return false;
  if ((flags & IMPASSABLE_OR_SURFACE) === TileFlag.surface) return true;
  return wet && (gait.swims === true || gait.waterOnly === true);
}

/** Land is a sloped quad; this gives its lowest corner, the height a mobile stands at, and its highest corner. */
function landHeights(
  tiles: TerrainTiles,
  x: number,
  y: number,
): { low: number; center: number; top: number } {
  const zTop = tiles.landZ(x, y);
  const zLeft = tiles.landZ(x, y + 1);
  const zRight = tiles.landZ(x + 1, y);
  const zBottom = tiles.landZ(x + 1, y + 1);
  const center =
    Math.abs(zTop - zBottom) > Math.abs(zLeft - zRight)
      ? Math.floor((zLeft + zRight) / 2)
      : Math.floor((zTop + zBottom) / 2);
  return {
    low: Math.min(zTop, zLeft, zRight, zBottom),
    center,
    top: Math.max(zTop, zLeft, zRight, zBottom),
  };
}

/** What the movement rules ask of one tile, read once: its ground, and everything solid standing on it. */
export interface Footing {
  landId: number;
  low: number;
  center: number;
  top: number;
  statics: readonly StaticTile[];
}

export function footingAt(tiles: TerrainTiles, x: number, y: number): Footing {
  const { low, center, top } = landHeights(tiles, x, y);
  return { landId: tiles.landId(x, y), low, center, top, statics: tiles.staticsAt(x, y) };
}

/** True if nothing solid overlaps the space from ourZ to ourTop. */
function isClear(
  data: TileData,
  statics: readonly StaticTile[],
  ourZ: number,
  ourTop: number,
  gait: Gait = ON_FOOT,
): boolean {
  for (const tile of statics) {
    if ((data.itemFlag(tile.id) & IMPASSABLE_OR_SURFACE) === 0) continue;
    if (gait.passesDoors && isDoor(data, tile.id)) continue;
    const checkTop = tile.z + data.itemCalcHeight(tile.id);
    if (checkTop > ourZ && ourTop > tile.z) return false;
  }
  return true;
}

/** The bottom and top of whatever a mobile at a height on a tile is standing on. */
export function standingOn(
  data: TileData,
  land: Footing,
  standing: number,
  gait: Gait = ON_FOOT,
): { z: number; top: number } {
  const { landId } = land;
  const landBlocks = landClosed(data, landId, gait);
  const swimmer = gait.swims === true || gait.waterOnly === true;

  let low = 0;
  let center = 0;
  let top = 0;
  let found = false;

  if (!landIgnored(landId) && !landBlocks && standing >= land.center) {
    low = land.low;
    center = land.center;
    top = land.top;
    found = true;
  }

  for (const tile of land.statics) {
    const calcTop = tile.z + data.itemCalcHeight(tile.id);
    const flags = data.itemFlag(tile.id);
    const wet = (flags & TileFlag.wet) !== 0;
    const isSurface = (flags & TileFlag.surface) !== 0 || (swimmer && wet);
    if ((!found || calcTop >= center) && isSurface && standing >= calcTop) {
      if (gait.waterOnly && !wet) continue;
      low = tile.z;
      center = calcTop;
      const tileTop = tile.z + data.itemHeight(tile.id);
      if (!found || tileTop > top) top = tileTop;
      found = true;
    }
  }

  if (!found) return { z: standing, top: standing };
  return { z: low, top: Math.max(top, standing) };
}

/**
 * Whether a static is one made to be flown over (Stygian Abyss's flight
 * paths): flagged so, or named "hover over" as the client's data has it.
 */
function hoverTile(data: TileData, id: number): boolean {
  return (
    (data.itemFlag(id) & TileFlag.hoverOver) !== 0 ||
    data.itemName?.(id).toLowerCase() === 'hover over'
  );
}

/** Whether a tile is one made to be flown over: something on it is. */
export function overFlightPath(terrain: Terrain, x: number, y: number): boolean {
  return terrain.tiles.staticsAt(x, y).some((tile) => hoverTile(terrain.data, tile.id));
}

/**
 * Whether there is room for something so high at a height on a tile, and
 * something to stand on at exactly that height: the ground, or a floor's
 * top (ServUO's CanFit, asking for a surface). Where a gargoyle in the air
 * may come down.
 */
export function canFit(terrain: Terrain, x: number, y: number, z: number, height = 16): boolean {
  const { tiles, data } = terrain;
  if (!tiles.contains(x, y)) return false;
  const landId = tiles.landId(x, y);
  const land = landHeights(tiles, x, y);
  const landImpassable = (data.landFlag(landId) & TileFlag.impassable) !== 0;
  let surface = false;
  if (landImpassable && land.center > z && z + height > land.low) return false;
  if (!landImpassable && z === land.center && !landIgnored(landId)) surface = true;
  for (const tile of tiles.staticsAt(x, y)) {
    const flags = data.itemFlag(tile.id);
    const isSurface = (flags & TileFlag.surface) !== 0;
    const impassable = (flags & TileFlag.impassable) !== 0;
    const top = tile.z + data.itemCalcHeight(tile.id);
    if ((isSurface || impassable) && top > z && z + height > tile.z) return false;
    if (isSurface && !impassable && z === top) surface = true;
  }
  return surface;
}

/** Returns the height a mobile would stand at on a tile beside its own, or undefined if it cannot step there. `start` is what it stands on (`standingOn`). */
export function checkTile(
  data: TileData,
  land: Footing,
  mobileZ: number,
  start: { z: number; top: number },
  gait: Gait = ON_FOOT,
): number | undefined {
  const { landId, statics } = land;
  // One in the air crosses a tile made to be flown over at its height, whatever else is there.
  if (gait.flying) for (const tile of statics) if (hoverTile(data, tile.id)) return tile.z;
  const landBlocks = landClosed(data, landId, gait);
  const considerLand = !landIgnored(landId);

  const stepTop = start.top + STEP_HEIGHT;
  const checkTop = start.z + PERSON_HEIGHT;
  let newZ: number | undefined;

  // Prefer the candidate closest to the current height; on a tie, the lower one.
  const worseThanCurrent = (ourZ: number): boolean => {
    if (newZ === undefined) return false;
    const cmp = Math.abs(ourZ - mobileZ) - Math.abs(newZ - mobileZ);
    return cmp > 0 || (cmp === 0 && ourZ > newZ);
  };

  for (const tile of statics) {
    const flags = data.itemFlag(tile.id);
    if (!carries(data, tile.id, gait)) continue;

    const height = data.itemHeight(tile.id);
    const isBridge = (flags & TileFlag.bridge) !== 0;
    const ourZ = tile.z + data.itemCalcHeight(tile.id);
    if (worseThanCurrent(ourZ)) continue;

    const testTop = Math.max(checkTop, ourZ + PERSON_HEIGHT);
    const itemTop = isBridge ? tile.z : tile.z + height;
    if (stepTop < itemTop) continue;

    const landCheck = tile.z + Math.min(height, STEP_HEIGHT);
    if (considerLand && landCheck < land.center && land.center > ourZ && testTop > land.low)
      continue;
    if (isClear(data, statics, ourZ, testTop, gait)) newZ = ourZ;
  }

  if (considerLand && !landBlocks && stepTop >= land.low) {
    const ourZ = land.center;
    const testTop = Math.max(checkTop, ourZ + PERSON_HEIGHT);
    if (!worseThanCurrent(ourZ) && isClear(data, statics, ourZ, testTop, gait)) newZ = ourZ;
  }
  return newZ;
}

/**
 * The lowest height on a tile where a mobile has room to stand: the ground,
 * or a floor laid over it. For putting something on a tile directly (a staff
 * teleport), where there is no step to check.
 */
export function surfaceZ(terrain: Terrain, x: number, y: number): number {
  return standableZ(terrain, x, y) ?? landHeights(terrain.tiles, x, y).center;
}

/**
 * Where something put down on a tile comes to rest: the top of the highest
 * thing there to lie on (the ground, a floor, a table) that is no higher
 * than `maxZ`. Undefined if there is nothing to lie on: water, solid rock,
 * a void, or off the map.
 */
export function restingZ(terrain: Terrain, x: number, y: number, maxZ: number): number | undefined {
  const { tiles, data } = terrain;
  if (!tiles.contains(x, y)) return undefined;
  let z: number | undefined;
  const landId = tiles.landId(x, y);
  if (!landIgnored(landId) && (data.landFlag(landId) & TileFlag.impassable) === 0) {
    const ground = landHeights(tiles, x, y).center;
    if (ground <= maxZ) z = ground;
  }
  for (const tile of tiles.staticsAt(x, y)) {
    if ((data.itemFlag(tile.id) & TileFlag.surface) === 0) continue;
    const top = tile.z + data.itemCalcHeight(tile.id);
    if (top <= maxZ && (z === undefined || top > z)) z = top;
  }
  return z;
}

/**
 * Whether a thing `height` tall, put down to rest at `z` on a tile, has room there: the ground does
 * not rise through it, and none of `fixed` (the map's statics and a building's) stands where it
 * would lie. What it rests on ends at `z`, so is not in its way; nor is what lies flat beneath it.
 */
export function roomToLie(
  terrain: Terrain,
  fixed: readonly StaticTile[],
  x: number,
  y: number,
  z: number,
  height: number,
): boolean {
  const { tiles, data } = terrain;
  const landId = tiles.landId(x, y);
  if (!landIgnored(landId)) {
    const land = landHeights(tiles, x, y);
    if (land.center > z && z + height > land.low) return false;
  }
  for (const tile of fixed) {
    const top = tile.z + data.itemCalcHeight(tile.id);
    if (top > z && z + height > tile.z) return false;
  }
  return true;
}

/**
 * As surfaceZ, but undefined when there is nowhere on the tile to stand: water, a wall, solid rock.
 * For one that swims water is somewhere to be, and for one that lives in water nowhere else is.
 */
export function standableZ(
  terrain: Terrain,
  x: number,
  y: number,
  gait: Gait = ON_FOOT,
): number | undefined {
  const { tiles, data } = terrain;
  const statics = tiles.staticsAt(x, y);
  const landId = tiles.landId(x, y);
  const land = landHeights(tiles, x, y);
  const candidates: number[] = [];
  if (!landIgnored(landId) && !landClosed(data, landId, gait)) candidates.push(land.center);
  for (const tile of statics) {
    if (carries(data, tile.id, gait)) candidates.push(tile.z + data.itemCalcHeight(tile.id));
  }
  candidates.sort((a, b) => a - b);
  return candidates.find((z) => isClear(data, statics, z, z + PERSON_HEIGHT));
}

/**
 * Tries one step from `loc` in a direction (0-7). Returns the new height, or
 * undefined if the step is blocked. A diagonal step also needs both
 * neighbouring straight tiles to be walkable, so players cannot cut corners;
 * a creature needs only one of them. How the one stepping moves (in the air,
 * through water) is its `gait`: on foot, if not said.
 */
export function checkMovement(
  terrain: Terrain,
  loc: Point3,
  direction: number,
  gait: Gait | boolean = ON_FOOT,
): number | undefined {
  const how: Gait = typeof gait === 'boolean' ? { flying: gait } : gait;
  const facing = direction & 7;
  const [dx, dy] = directionOffset(facing);
  const x = loc.x + dx;
  const y = loc.y + dy;
  if (!terrain.tiles.contains(x, y)) return undefined;

  const { tiles, data } = terrain;
  const start = standingOn(data, footingAt(tiles, loc.x, loc.y), loc.z, how);
  const newZ = checkTile(data, footingAt(tiles, x, y), loc.z, start, how);
  if (newZ === undefined) return undefined;

  if ((facing & 1) === 1) {
    let clear = 0;
    for (const side of [(facing + 7) & 7, (facing + 1) & 7]) {
      const [sx, sy] = directionOffset(side);
      const beside = footingAt(tiles, loc.x + sx, loc.y + sy);
      if (checkTile(data, beside, loc.z, start, how) !== undefined) clear++;
    }
    if (clear < (how.cutsCorners ? 1 : 2)) return undefined;
  }
  return newZ;
}
