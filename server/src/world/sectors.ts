/** The squares of 16 by 16 tiles that mobiles and items on the ground are indexed by, so that looking about a spot stays local. */
export const SECTOR_SHIFT = 4;

export interface Spot2 {
  readonly x: number;
  readonly y: number;
}

/** The key of a sector, by its own coordinates (a tile's, shifted by `SECTOR_SHIFT`). */
export const sectorKeyOf = (map: number, sectorX: number, sectorY: number): number =>
  (map * 4096 + sectorX) * 4096 + sectorY;

/**
 * The sectors with any tile within `range` of `at` that is not within `butRange` of `but` (squares,
 * as the client measures range). After a step that is the edge that came into view, a few sectors
 * in a row, where the whole of the view is nine or more.
 */
export function stripSectors(
  map: number,
  at: Spot2,
  but: Spot2,
  range: number,
  butRange: number = range,
): number[] {
  const found: number[] = [];
  const [x1, y1] = [Math.max(0, at.x - range), Math.max(0, at.y - range)];
  const [x2, y2] = [at.x + range, at.y + range];
  for (let sx = x1 >> SECTOR_SHIFT; sx <= x2 >> SECTOR_SHIFT; sx++) {
    const left = sx << SECTOR_SHIFT;
    // Whether what is asked of this column of sectors was all within the other square, from side to side.
    const across =
      Math.max(x1, left) >= but.x - butRange &&
      Math.min(x2, left + (1 << SECTOR_SHIFT) - 1) <= but.x + butRange;
    for (let sy = y1 >> SECTOR_SHIFT; sy <= y2 >> SECTOR_SHIFT; sy++) {
      const top = sy << SECTOR_SHIFT;
      if (
        across &&
        Math.max(y1, top) >= but.y - butRange &&
        Math.min(y2, top + (1 << SECTOR_SHIFT) - 1) <= but.y + butRange
      )
        continue;
      found.push(sectorKeyOf(map, sx, sy));
    }
  }
  return found;
}
