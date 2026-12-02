import type { Spot } from '@uojs/server/scripting';

/**
 * The Valley of Eodon's bounds and what its creatures carry, from Time of
 * Legends (index.ts says what is done with them).
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

const TER_MUR = 5,
  FELUCCA = 0;

/**
 * The Valley: in Ter Mur's map, x 0 to 1087 and y 1344 to 2495; and its copy
 * on Felucca, the strip at x 6945 to 7166 reached from Destard (its
 * decoration's), y 1800 to 2115. The reference server's Felucca box (x 6975
 * to 7042, y 2048 to 2115) holds only the way in from Destard, not the
 * Dragon Turtle's spawn at 7042,1889, so nothing slain there was the Valley's.
 */
export const EODON_BOUNDS: readonly {
  map: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}[] = [
  { map: TER_MUR, x1: 0, y1: 1344, x2: 1087, y2: 2495 },
  { map: FELUCCA, x1: 6945, y1: 1800, x2: 7166, y2: 2115 },
];

/** Whether a spot is in the Valley of Eodon (on Ter Mur, or its copy on Felucca). */
export const inEodon = (at: Spot): boolean =>
  EODON_BOUNDS.some(
    (box) =>
      (at.map ?? 0) === box.map &&
      at.x >= box.x1 &&
      at.x <= box.x2 &&
      at.y >= box.y1 &&
      at.y <= box.y2,
  );

/**
 * Aloron's and Darden's armour, which a third of the Valley's drops are
 * (game/items/_item-sets.ts): every piece of either. (The reference server's list
 * leaves out Aloron's shorts, for no reason given.)
 */
export const EODON_ARMOUR: readonly string[] = [
  'alorons bustier',
  'alorons gorget',
  'alorons helm',
  'alorons legs',
  'alorons long skirt',
  'alorons shorts',
  'alorons skirt',
  'alorons tunic',
  'dardens bustier',
  'dardens helm',
  'dardens legs',
  'dardens sleeves',
  'dardens tunic',
];

/**
 * How likely a creature slain in the Valley is to give a drop: a millionth
 * of its fame, and a 152,000th of its killer's luck (at most 1,800). "Luck
 * increases the chance at receiving a recipe" (Publish 90); the numbers are
 * the reference server's.
 */
export const dropChance = (fame: number, luck: number): number =>
  Math.max(0, fame) / 1_000_000 + Math.min(1800, Math.max(0, luck)) / 152_000;

/** A third of the drops are a piece of armour; the rest a recipe scroll. */
export const ARMOUR_SHARE = 0.33;

/** The macaw nests in the trees above the Valley, on Ter Mur: the reference server's 23 spots. */
export const MACAW_NESTS: readonly (readonly [number, number, number])[] = [
  [491, 1863, 95],
  [496, 1865, 85],
  [496, 1852, 85],
  [490, 1867, 75],
  [494, 1859, 95],
  [498, 1845, 75],
  [502, 1859, 55],
  [484, 1871, 55],
  [476, 1867, 75],
  [500, 1864, 65],
  [484, 1865, 85],
  [500, 1852, 65],
  [493, 1847, 94],
  [479, 1869, 65],
  [502, 1871, 55],
  [502, 1848, 55],
  [498, 1860, 75],
  [498, 1849, 75],
  [500, 1845, 65],
  [472, 1871, 55],
  [495, 1869, 65],
  [490, 1871, 55],
  [478, 1865, 85],
];

/** A nest's pieces about its spot: [graphic, x, y]. Its foil sheet lies a tile east, nine up. */
export const NEST_LAYOUT: readonly (readonly [number, number, number])[] = [
  [3235, 0, 0],
  [3232, 0, 0],
  [3236, 1, 0],
  [3232, 1, -1],
  [3231, 0, -1],
];
