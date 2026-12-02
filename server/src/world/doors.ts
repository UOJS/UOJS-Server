/**
 * What the client's files say of doors and houses: which graphics are doors,
 * how each stands open and shut, and how far off a house is drawn. Numbers
 * that are the client's, kept with the server; what a door or a house *does*
 * is scripts (game/items/door.ts, game/engines/houses.ts).
 */

/** How far away a house is shown from; houses are large, so further than ordinary items. */
export const HOUSE_RANGE = 30;

/**
 * Door graphics come in families: most of 16, eight facings, each closed then
 * open. These are ServUO's (Items/Functional/Doors.cs and SecretDoors.cs): the
 * doors, the gates, and the secret doors of the dungeons, which look like
 * the wall around them. Samurai Empire's doors, built only into houses of their
 * owner's design (ServUO's BaseHouse.AddDoor), come in smaller families: a
 * family's `facings` (eight if not said) start at `firstFacing` (0 if not
 * said). A sound of -1 is none.
 */
export interface DoorFamily {
  base: number;
  open: number;
  close: number;
  facings?: number;
  firstFacing?: number;
}
export const DOOR_FAMILIES: readonly DoorFamily[] = [
  { base: 0x675, open: 0xec, close: 0xf3 },
  { base: 0x685, open: 0xec, close: 0xf3 },
  { base: 0x695, open: 0xeb, close: 0xf2 },
  { base: 0x6a5, open: 0xea, close: 0xf1 },
  { base: 0x6b5, open: 0xea, close: 0xf1 },
  { base: 0x6c5, open: 0xec, close: 0xf3 },
  { base: 0x6d5, open: 0xea, close: 0xf1 },
  { base: 0x6e5, open: 0xea, close: 0xf1 },
  // Gates: short and tall iron, light and dark wood.
  { base: 0x84c, open: 0xec, close: 0xf3 },
  { base: 0x824, open: 0xec, close: 0xf3 },
  { base: 0x839, open: 0xeb, close: 0xf2 },
  { base: 0x866, open: 0xeb, close: 0xf2 },
  // The second barred metal door.
  { base: 0x1fed, open: 0xec, close: 0xf3 },
  // Secret doors: stone, dungeon, stone, wooden, light wood, stone.
  { base: 0x0e8, open: 0xed, close: 0xf4 },
  { base: 0x314, open: 0xed, close: 0xf4 },
  { base: 0x324, open: 0xed, close: 0xf4 },
  { base: 0x334, open: 0xed, close: 0xf4 },
  { base: 0x344, open: 0xed, close: 0xf4 },
  { base: 0x354, open: 0xed, close: 0xf4 },
  // Samurai Empire's: the two Japanese doors, of one facing each, silent.
  { base: 0x241f, open: -1, close: -1, facings: 1, firstFacing: 5 },
  { base: 0x2423, open: -1, close: -1, facings: 1, firstFacing: 0 },
  // Its three sliding doors, of the four sliding facings; only the second is heard.
  { base: 0x2a05, open: -1, close: -1, facings: 4, firstFacing: 8 },
  { base: 0x2a0d, open: 0x539, close: 0x539, facings: 4, firstFacing: 8 },
  { base: 0x2a15, open: -1, close: -1, facings: 4, firstFacing: 8 },
  // The later expansions' doors, built into Endless Journey's contest castles and keeps
  // (ServUO's BaseHouse.AddDoor): the crystal and shadow doors and two of Time of Legends'
  // families of eight facings, and the rest a shut and an open graphic for one facing each.
  { base: 0x367b, open: 0xed, close: 0xf4 },
  { base: 0x368b, open: 0xec, close: 0x3e7 },
  { base: 0x9ad7, open: 0xed, close: 0xf4 },
  { base: 0x9b3c, open: 0xed, close: 0xf4 },
  ...single(0x2d46, 0xea, 0xf1, [7]),
  ...single(0x2d48, 0xea, 0xf1, [6]),
  ...single(0x2fe2, 0xea, 0xf1, [6]),
  ...single(0x2fe4, 0xea, 0xf1, [2]),
  ...single(0x31ae, 0xea, 0xf1, [2]),
  // Mondain's Legacy's elven doors: south and west, by turns.
  ...single(0x2d63, 0xea, 0xf1, [6, 2, 6, 2, 6, 2]),
  ...single(0x319c, 0xea, 0xf1, [3, 7, 3, 7, 3, 7, 7, 3, 3]),
  // Stygian Abyss's and after: four to a set, west, east, south and north.
  ...single(0x409b, 0xea, 0xf1, [2, 3, 6, 7]),
  ...single(0x410c, 0xea, 0xf1, [2, 3, 6, 7]),
  ...single(0x41c2, 0xea, 0xf1, [2, 3, 6, 7]),
  ...single(0x41cf, 0xea, 0xf1, [2, 3, 6, 7]),
  ...single(0x436e, 0xea, 0xf1, [2, 3, 2, 3, 6, 7, 6, 7]),
  ...single(0x46dd, 0xeb, 0xf2, [2, 3, 6, 7]),
  ...single(0x4d22, 0xea, 0xf1, [2, 3, 6, 7]),
  ...single(0x50c8, 0xea, 0xf1, [2, 3, 6, 7]),
  ...single(0x50d0, 0xea, 0xf1, [2, 3, 6, 7]),
  ...single(0x5142, 0xf0, 0xef, [2, 3, 6, 7]),
];

/** Doors of one facing each, a shut graphic and its open one after it, from a first graphic on. */
function single(
  base: number,
  open: number,
  close: number,
  facings: readonly number[],
): DoorFamily[] {
  return facings.map((firstFacing, i) => ({
    base: base + i * 2,
    open,
    close,
    facings: 1,
    firstFacing,
  }));
}
/** How many graphics a family of doors has. */
export const doorGraphics = (family: DoorFamily): number => 2 * (family.facings ?? 8);
/** Where a door moves to when it opens, by facing. */
export const DOOR_SWING: readonly (readonly [number, number])[] = [
  [-1, 1],
  [1, 1],
  [-1, 0],
  [1, -1],
  [1, 1],
  [1, -1],
  [0, 0],
  [0, -1],
  // Sliding doors slide where they stand.
  [0, 0],
  [0, 0],
  [0, 0],
  [0, 0],
];

export function doorOf(
  itemId: number,
): { family: DoorFamily; facing: number; open: boolean } | undefined {
  const family = DOOR_FAMILIES.find((f) => itemId >= f.base && itemId < f.base + doorGraphics(f));
  if (!family) return undefined;
  const index = itemId - family.base;
  return { family, facing: (family.firstFacing ?? 0) + (index >> 1), open: (index & 1) === 1 };
}

export function isDoor(itemId: number): boolean {
  return doorOf(itemId) !== undefined;
}
