/**
 * The doors of the towns, found in the map's own door frames.
 *
 * The map files hold the frames of the towns' doorways but not their doors:
 * a door is a thing that opens and shuts, so it is placed in the world
 * (game/world/decoration.ts hangs these, with the rest of the decoration).
 * Each doorway is found as the world's doors have always been found: a
 * west frame with its east frame two tiles on (one door) or three (a double
 * door), or a north frame with its south frame so far below; a dark wood door
 * is hung in it, on the frame's height, swinging as a door in that wall does.
 *
 * Britannia's towns are looked over on Felucca and Trammel alike, Ilshenar
 * and Malas whole. A few doorways the world leaves open are passed by.
 */

/** A rectangle of a map, `[x0, y0, x1, y1]`: from its first corner to short of its second. */
export type Area = readonly [number, number, number, number];

/** Britannia's towns and the places with doors about them, on Felucca and Trammel. */
const BRITANNIA: readonly Area[] = [
  [250, 750, 775, 1330],
  [525, 2095, 925, 2430],
  [1025, 2155, 1265, 2310],
  [1635, 2430, 1705, 2508],
  [1775, 2605, 2165, 2975],
  [1055, 3520, 1570, 4075],
  [2860, 3310, 3120, 3630],
  [2470, 1855, 3950, 3045],
  [3425, 990, 3900, 1455],
  [4175, 735, 4840, 1600],
  [2375, 330, 3100, 1045],
  [2100, 1090, 2310, 1450],
  [1495, 1400, 1550, 1475],
  [1085, 1520, 1415, 1910],
  [1410, 1500, 1745, 1795],
  [5120, 2300, 6143, 4095],
];

/** Where doors are looked for, by map: Felucca's and Trammel's towns, Ilshenar and Malas whole. */
export const DOOR_AREAS: Readonly<Record<number, readonly Area[]>> = {
  0: BRITANNIA,
  1: BRITANNIA,
  2: [[0, 0, 288 * 8, 200 * 8]],
  3: [[0, 0, 320 * 8, 256 * 8]],
};

/** The frames of each side of a doorway, by their graphics. */
export const SOUTH_FRAMES = new Set([
  0x06, 0x08, 0x0b, 0x1a, 0x1b, 0x1f, 0x38, 0x57, 0x59, 0x5b, 0x5d, 0x80, 0x81, 0x82, 0x84, 0x90,
  0x91, 0x94, 0x96, 0x99, 0xa6, 0xa7, 0xaa, 0xae, 0xb0, 0xb3, 0xc7, 0xc9, 0xf8, 0xfa, 0xfd, 0xfe,
  0x100, 0x103, 0x104, 0x106, 0x109, 0x127, 0x129, 0x12b, 0x12d, 0x12f, 0x131, 0x132, 0x134, 0x135,
  0x137, 0x139, 0x13b, 0x14c, 0x14e, 0x14f, 0x151, 0x153, 0x155, 0x157, 0x158, 0x15a, 0x15d, 0x15e,
  0x15f, 0x162, 0x1cf, 0x1d1, 0x1d4, 0x1ff, 0x204, 0x206, 0x208, 0x20a,
]);
export const NORTH_FRAMES = new Set([
  0x06, 0x08, 0x0d, 0x1a, 0x1b, 0x20, 0x3a, 0x57, 0x59, 0x5b, 0x5d, 0x80, 0x81, 0x82, 0x84, 0x90,
  0x91, 0x94, 0x96, 0x99, 0xa6, 0xa7, 0xac, 0xae, 0xb0, 0xc7, 0xc9, 0xf8, 0xfa, 0xfd, 0xfe, 0x100,
  0x103, 0x104, 0x106, 0x109, 0x127, 0x129, 0x12b, 0x12d, 0x12f, 0x131, 0x132, 0x134, 0x135, 0x137,
  0x139, 0x13b, 0x14c, 0x14e, 0x14f, 0x151, 0x153, 0x155, 0x157, 0x158, 0x15a, 0x15d, 0x15e, 0x15f,
  0x162, 0x1cf, 0x1d1, 0x1d4, 0x1ff, 0x201, 0x204, 0x208, 0x20a,
]);
export const EAST_FRAMES = new Set([
  0x07, 0x0a, 0x1a, 0x1c, 0x1e, 0x37, 0x58, 0x59, 0x5c, 0x5e, 0x80, 0x81, 0x82, 0x84, 0x90, 0x92,
  0x95, 0x97, 0x98, 0xa6, 0xa8, 0xab, 0xae, 0xaf, 0xb2, 0xc7, 0xc8, 0xea, 0xf8, 0xf9, 0xfc, 0xfe,
  0xff, 0x102, 0x104, 0x105, 0x108, 0x127, 0x128, 0x12b, 0x12c, 0x12e, 0x130, 0x132, 0x133, 0x135,
  0x136, 0x138, 0x13a, 0x14c, 0x14d, 0x14f, 0x150, 0x152, 0x154, 0x156, 0x158, 0x159, 0x15c, 0x15e,
  0x160, 0x163, 0x1cf, 0x1d0, 0x1d3, 0x1ff, 0x203, 0x205, 0x207, 0x209,
]);
export const WEST_FRAMES = new Set([
  0x07, 0x0c, 0x1a, 0x1c, 0x21, 0x39, 0x58, 0x59, 0x5c, 0x5e, 0x80, 0x81, 0x82, 0x84, 0x90, 0x92,
  0x95, 0x97, 0x98, 0xa6, 0xa8, 0xad, 0xae, 0xaf, 0xb5, 0xc7, 0xc8, 0xea, 0xf8, 0xf9, 0xfc, 0xfe,
  0xff, 0x102, 0x104, 0x105, 0x108, 0x127, 0x128, 0x12c, 0x12e, 0x130, 0x132, 0x133, 0x135, 0x136,
  0x138, 0x13a, 0x14c, 0x14d, 0x14f, 0x150, 0x152, 0x154, 0x156, 0x158, 0x159, 0x15c, 0x15e, 0x160,
  0x163, 0x1cf, 0x1d0, 0x1d3, 0x1ff, 0x200, 0x203, 0x207, 0x209,
]);

/** How a door hangs and swings, in the order the doors' graphics come: each facing's shut door is two graphics on from the last. */
export const FACING = {
  westCW: 0,
  eastCCW: 1,
  westCCW: 2,
  eastCW: 3,
  southCW: 4,
  northCCW: 5,
  southCCW: 6,
  northCW: 7,
} as const;

/** The dark wood door, shut, of each facing. */
export const darkWoodDoor = (facing: number): number => 0x6a5 + 2 * facing;

/** A doorway found: one door, or the two of a double door. */
export interface Doorway {
  readonly doors: readonly { x: number; y: number; z: number; facing: number }[];
}

/** Doorways the world leaves without a door (on every map, as they always were). */
function leftOpen(x: number, y: number): boolean {
  return (
    (y === 1743 && x >= 1343 && x <= 1344) ||
    (y === 1679 && x >= 1392 && x <= 1393) ||
    (x === 1320 && y >= 1618 && y <= 1640) ||
    (x === 1383 && y >= 1642 && y <= 1643)
  );
}

/** Every static of a map in an area, each told by its tile, graphic and height (the engine's `eachStatic`). */
export type EachStatic = (
  area: Area,
  each: (x: number, y: number, graphic: number, z: number) => void,
) => void;

/**
 * Every doorway in an area of a map, by its statics, in the order of their
 * tiles: column by column, west to east, each from north to south. A door is
 * left out where it would not fit (`fits`); a double door is left out whole
 * where either of its doors would not.
 */
export function findDoorways(
  area: Area,
  eachStatic: EachStatic,
  fits: (x: number, y: number, z: number) => boolean = () => true,
): Doorway[] {
  const [x0, y0, x1, y1] = area;
  // The frames a doorway may begin with, by their tiles in order; and those it may end with, by
  // tile and height, as far as three tiles past the area, where a doorway begun in it may end.
  const starts: { x: number; y: number; z: number; west: boolean; seen: number }[] = [];
  const ends = { east: new Set<string>(), south: new Set<string>() };
  eachStatic([x0, y0, x1 + 3, y1 + 3], (x, y, graphic, z) => {
    if (EAST_FRAMES.has(graphic)) ends.east.add(`${x},${y},${z}`);
    if (SOUTH_FRAMES.has(graphic)) ends.south.add(`${x},${y},${z}`);
    if (x >= x1 || y >= y1) return;
    // A frame that may be either side's begins a doorway westward first, as it always has.
    if (WEST_FRAMES.has(graphic)) starts.push({ x, y, z, west: true, seen: starts.length });
    else if (NORTH_FRAMES.has(graphic)) starts.push({ x, y, z, west: false, seen: starts.length });
  });
  starts.sort((a, b) => a.x - b.x || a.y - b.y || a.seen - b.seen);

  const may = (x: number, y: number, z: number): boolean => !leftOpen(x, y) && fits(x, y, z);
  const found: Doorway[] = [];
  for (const { x, y, z, west } of starts) {
    if (west) {
      if (ends.east.has(`${x + 2},${y},${z}`)) {
        if (may(x + 1, y, z)) found.push({ doors: [{ x: x + 1, y, z, facing: FACING.westCW }] });
      } else if (ends.east.has(`${x + 3},${y},${z}`)) {
        if (may(x + 1, y, z) && may(x + 2, y, z))
          found.push({
            doors: [
              { x: x + 1, y, z, facing: FACING.westCW },
              { x: x + 2, y, z, facing: FACING.eastCCW },
            ],
          });
      }
    } else if (ends.south.has(`${x},${y + 2},${z}`)) {
      if (may(x, y + 1, z)) found.push({ doors: [{ x, y: y + 1, z, facing: FACING.southCW }] });
    } else if (ends.south.has(`${x},${y + 3},${z}`)) {
      if (may(x, y + 1, z) && may(x, y + 2, z))
        found.push({
          doors: [
            { x, y: y + 1, z, facing: FACING.northCCW },
            { x, y: y + 2, z, facing: FACING.southCW },
          ],
        });
    }
  }
  return found;
}
