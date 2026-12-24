/**
 * Doors as the client draws them: which way each faces, whether it stands open, and from where it is used
 * from the inside.
 */

/** The doors' families of sixteen graphics: eight facings, each shut and then open. */
const FAMILIES = [
  0x675, 0x685, 0x695, 0x6a5, 0x6b5, 0x6c5, 0x6d5, 0x6e5, 0x84c, 0x824, 0x839, 0x866, 0x1fed, 0x0e8,
  0x314, 0x324, 0x334, 0x344, 0x354,
];

const familyOf = (graphic: number): number | undefined =>
  FAMILIES.find((one) => graphic >= one && graphic < one + 16);

/** Which door faces which across a double door, and where: by facing, the facing of its other half and how far off it is. */
export const DOOR_LINKS: readonly [facing: number, dx: number, dy: number][] = [
  [1, 1, 0],
  [0, -1, 0],
  [3, 1, 0],
  [2, -1, 0],
  [5, 0, -1],
  [4, 0, 1],
  [7, 0, -1],
  [6, 0, 1],
  // Samurai Empire's sliding doors: south-west and south-east, west-south and west-north.
  [9, 1, 0],
  [8, -1, 0],
  [11, 0, -1],
  [10, 0, 1],
];

/** Which way a door faces, by its graphic; undefined if it is no door. */
export const doorFacing = (graphic: number): number | undefined => {
  const base = familyOf(graphic);
  if (base !== undefined) return ((graphic - base) >> 1) % 8;
  // Samurai Empire's: two Japanese doors of one facing each, and sliding doors.
  if (graphic >= 0x241f && graphic < 0x2421) return 5;
  if (graphic >= 0x2423 && graphic < 0x2425) return 0;
  if (graphic >= 0x2a05 && graphic < 0x2a1d) return (((graphic - 0x2a05) >> 1) % 4) + 8;
  return undefined;
};

/** How far south each of the eight facings moves as it opens. */
const SWING_SOUTH = [1, 1, 0, -1, 1, -1, 0, -1];

/** The row a door stands in when shut. */
export function shutRow(door: { graphic: number; y: number }): number {
  const base = familyOf(door.graphic);
  if (base === undefined || ((door.graphic - base) & 1) === 0) return door.y;
  return door.y - SWING_SOUTH[((door.graphic - base) >> 1) % 8]!;
}

interface At {
  x: number;
  y: number;
  z: number;
}

/**
 * Whether someone stands on the inner side of a shut house door: within two tiles of it, on its own row or
 * behind it, and at its height. Undefined for a door whose facing does not say.
 */
export function onInnerSide(door: At & { graphic: number }, who: At): boolean | undefined {
  const facing = doorFacing(door.graphic);
  if (facing === undefined || facing > 7) return undefined;
  const [dx, dy] = [who.x - door.x, who.y - door.y];
  if (Math.abs(dx) > 2 || Math.abs(dy) > 2 || Math.abs(who.z - door.z) > 4) return false;
  if (facing < 2) return dy <= 0;
  if (facing < 4) return dy >= 0;
  return facing < 6 ? dx <= 0 : dx >= 0;
}
