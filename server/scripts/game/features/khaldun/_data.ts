/**
 * Where the moving parts of Khaldun stand, in Felucca (Publish 7, September
 * 2000): what the dungeon's decoration cannot be, as each changes or answers
 * to those who come near or use it. Placed by the khaldun system
 * (features/khaldun/index.ts).
 */

/** The map Khaldun's moving parts are on: Felucca. */
export const KHALDUN_MAP = 0;

/** All of them lie in this stretch of Felucca, `[x0, y0, x1, y1]`, with room to come near them. */
export const KHALDUN_AREA = [5360, 1300, 5550, 1520] as const;

/**
 * A thing that changes as someone comes near: its graphic while nobody is
 * within `near` tiles, and the one it takes while someone is, which it keeps
 * until nobody is within `far`. Graphic 1 is nothing to be seen: a wall that
 * is there until someone comes up to it, a floor that is not.
 */
export interface Morph {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly idle: number;
  readonly near: number;
  readonly active: number;
  readonly far: number;
}

const morph = (
  x: number,
  y: number,
  z: number,
  idle: number,
  active: number,
  near: number,
): Morph => ({ x, y, z, idle, active, near, far: 3 });

export const MORPHS: readonly Morph[] = [
  // The hidden passage by the switch: the wall gives way, and the floor and steps appear.
  morph(5459, 1416, 0, 0x1d0, 0x1, 1),
  morph(5460, 1416, 0, 0x1d0, 0x1, 1),
  morph(5459, 1416, 0, 0x1, 0x53d, 1),
  morph(5460, 1416, 0, 0x1, 0x53b, 1),
  morph(5459, 1425, 0, 0x1, 0x53b, 2),
  morph(5459, 1426, 0, 0x1, 0x53b, 2),
  morph(5459, 1427, 0, 0x1, 0x53b, 2),
  morph(5460, 1425, 0, 0x1, 0x53b, 2),
  morph(5460, 1426, 0, 0x1, 0x53b, 2),
  morph(5460, 1427, 0, 0x1, 0x53b, 2),
  morph(5461, 1427, 0, 0x1, 0x53b, 2),
  morph(5460, 1422, 0, 0x1, 0x544, 2),
  morph(5460, 1419, 0, 0x1, 0x545, 2),
  morph(5460, 1420, 0, 0x1, 0x545, 2),
  morph(5460, 1423, 0, 0x1, 0x545, 2),
  morph(5460, 1424, 0, 0x1, 0x545, 2),
  morph(5461, 1426, 0, 0x1, 0x545, 2),
  morph(5460, 1417, 0, 0x1, 0x546, 1),
  morph(5460, 1418, 0, 0x1, 0x546, 2),
  morph(5460, 1421, 0, 0x1, 0x546, 2),
  morph(5461, 1425, 0, 0x1, 0x548, 2),
  morph(5459, 1420, 0, 0x1, 0x54a, 2),
  morph(5459, 1421, 0, 0x1, 0x54a, 2),
  morph(5459, 1423, 0, 0x1, 0x54a, 2),
  morph(5459, 1418, 0, 0x1, 0x54b, 2),
  morph(5459, 1422, 0, 0x1, 0x54b, 2),
  morph(5459, 1417, 0, 0x1, 0x54c, 1),
  morph(5459, 1419, 0, 0x1, 0x54c, 2),
  morph(5459, 1424, 0, 0x1, 0x54c, 2),
  morph(5458, 1426, 0, 0x1, 0x1d1, 2),
  morph(5459, 1427, 0, 0x1, 0x1e3, 2),
  morph(5458, 1425, 3, 0x1, 0x1e4, 2),
  morph(5458, 1427, 6, 0x1, 0x1e5, 2),
  morph(5461, 1427, 0, 0x1, 0x1e8, 2),
  morph(5460, 1427, 0, 0x1, 0x1e9, 2),
  morph(5458, 1425, 0, 0x1, 0x1ea, 2),
  morph(5458, 1427, 0, 0x1, 0x1ea, 2),
  morph(5458, 1427, 3, 0x1, 0x1ea, 2),
  // Braziers and torches that light as someone comes up to them (the client gives each its light by its look).
  morph(5393, 1417, 0, 0x1857, 0x1858, 2),
  morph(5393, 1420, 0, 0x1857, 0x1858, 2),
  morph(5395, 1421, 0, 0x1857, 0x1858, 2),
  morph(5396, 1417, 0, 0x1857, 0x1858, 2),
  morph(5397, 1419, 0, 0x1857, 0x1858, 2),
  morph(5441, 1393, 5, 0x1f2b, 0x19bb, 2),
  morph(5446, 1393, 5, 0x1f2b, 0x19bb, 2),
  // The great teleporter's four corners, which glow as someone steps on.
  morph(5387, 1325, 0, 0x17dc, 0x17ee, 1),
  morph(5388, 1326, 0, 0x17dc, 0x17ee, 1),
  morph(5388, 1325, 0, 0x17ee, 0x17dc, 1),
  morph(5387, 1326, 0, 0x17ee, 0x17dc, 1),
];

/** A sound heard as someone comes within `range` tiles of a spot, from farther off. */
export interface Sound {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly sound: number;
  readonly range: number;
}

export const SOUNDS: readonly Sound[] = [
  { x: 5425, y: 1489, z: 5, sound: 0x102, range: 1 },
  { x: 5425, y: 1491, z: 5, sound: 0x102, range: 1 },
  { x: 5449, y: 1499, z: 10, sound: 0xf5, range: 1 },
  { x: 5451, y: 1499, z: 10, sound: 0xf5, range: 1 },
  { x: 5453, y: 1499, z: 10, sound: 0xf5, range: 1 },
  { x: 5524, y: 1367, z: 0, sound: 0x102, range: 1 },
  { x: 5450, y: 1370, z: 0, sound: 0x220, range: 2 },
  { x: 5450, y: 1372, z: 0, sound: 0x220, range: 2 },
  { x: 5460, y: 1416, z: 0, sound: 0x244, range: 2 },
  { x: 5483, y: 1439, z: 5, sound: 0x14, range: 3 },
];

/** A thing that rises when a switch is thrown and comes down again in its time. */
export interface Raisable {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly graphic: number;
  /** How far it rises. */
  readonly height: number;
  /** The grinding heard as it moves, and the thud as it stops. */
  readonly moving: number;
  readonly stopping: number;
  /** Seconds from its being thrown until it begins to come down. */
  readonly downAfter: number;
}

/**
 * Khaldun's way in: a switch in the hidden passage, seen only by whoever
 * comes near, raises the stone over a lever by the entrance for a minute and
 * a half; the lever raises the great door for five minutes.
 */
export const HIDDEN_SWITCH = { x: 5459, y: 1426, z: 10, graphic: 0x108f } as const;
export const LEVER = { x: 5403, y: 1359, z: 0, graphic: 0x1093, thrown: 0x1095 } as const;
export const STONE: Raisable = {
  x: 5403,
  y: 1360,
  z: 0,
  graphic: 0x788,
  height: 10,
  moving: 0x477,
  stopping: 0x475,
  downAfter: 90,
};
export const DOOR: Raisable = {
  x: 5524,
  y: 1367,
  z: 0,
  graphic: 0x1d0,
  height: 20,
  moving: 0x477,
  stopping: 0x475,
  downAfter: 300,
};

/** Where the pit in Khaldun's floor lets one down to, on the pit's own map. */
export const PIT_BOTTOM = { x: 5451, y: 1374, z: 0 } as const;
