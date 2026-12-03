/**
 * Where Going Gumshoe's people and clues are (Endless Journey, Publish 101;
 * the quest is index.ts): Inspector Jasper's Detective Branch in
 * East Britain, the Grave Digger at Britain's cemetery, the four damaged
 * headstones and their towns' trap doors, the cultists' four hidden supply
 * caches below them, the Cryptologist at the Lycaeum and the bookcases the
 * cipher text may be hidden in, and Sage Humbolt's ghost below Papua's
 * shipwright's.
 *
 * All on Trammel (or on Felucca, for a world without Trammel).
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

type At = { readonly x: number; readonly y: number; readonly z: number };

export const JASPER: At = { x: 1675, y: 1584, z: 7 };
export const GRAVE_DIGGER: At = { x: 1382, y: 1447, z: 10 };
export const CRYPTOLOGIST: At = { x: 4325, y: 949, z: 10 };
export const HUMBOLT: At = { x: 5808, y: 3270, z: -15 };
/** Within how many tiles of Jasper one who has read the Town Cryer finds him; and of Humbolt one may speak with the dead. */
export const FIND_JASPER = 3;
export const SPEAK_HUMBOLT = 3;

/** Where the cultists' hidden supply caches are laid (game/features/treasures-of-khaldun/_pieces.ts). */
export const CACHES_AT: At = { x: 6232, y: 2887, z: -1 };

/** One town's trail: its headstone (and what it shows), its trap door and the passcode it takes, and its supply cache's book, dust and way back. */
export interface Trail {
  readonly town: 'britain' | 'vesper' | 'moonglow' | 'yew';
  /** The headstone, its look, and the epitaph its gump shows (the surname a Caesar cipher hides). */
  readonly headstone: At;
  readonly headstoneGraphic: number;
  readonly epitaph: number;
  readonly door: At;
  readonly keyword: string;
  /** Where the door leads, in the cache, and where the cache's way back stands (taking one to the door). */
  readonly cache: At;
  readonly book: At;
  readonly dust: At;
  /** The page copied from its book (rolled parchment). */
  readonly page: number;
}
export const TRAILS: readonly Trail[] = [
  {
    town: 'britain',
    headstone: { x: 1378, y: 1445, z: 10 },
    headstoneGraphic: 0x1180,
    epitaph: 1158607,
    door: { x: 1369, y: 1465, z: 10 },
    keyword: 'boreas',
    cache: { x: 6242, y: 2892, z: 17 },
    book: { x: 6240, y: 2885, z: 8 },
    dust: { x: 6256, y: 2889, z: 13 },
    page: 1158629,
  },
  {
    town: 'vesper',
    headstone: { x: 2747, y: 882, z: 0 },
    headstoneGraphic: 4477,
    epitaph: 1158608,
    door: { x: 2762, y: 848, z: 0 },
    keyword: 'moriens',
    cache: { x: 6154, y: 2898, z: 17 },
    book: { x: 6167, y: 2896, z: 6 },
    dust: { x: 6163, y: 2885, z: 0 },
    page: 1158630,
  },
  {
    town: 'moonglow',
    headstone: { x: 4545, y: 1316, z: 8 },
    headstoneGraphic: 0x1180,
    epitaph: 1158609,
    door: { x: 4550, y: 1306, z: 8 },
    keyword: 'carthax',
    cache: { x: 6198, y: 2893, z: 17 },
    book: { x: 6207, y: 2884, z: 7 },
    dust: { x: 6208, y: 2885, z: 12 },
    page: 1158631,
  },
  {
    town: 'yew',
    headstone: { x: 723, y: 1104, z: 0 },
    headstoneGraphic: 0x1180,
    epitaph: 1158610,
    door: { x: 712, y: 1104, z: 0 },
    keyword: 'tenebrae',
    cache: { x: 6294, y: 2891, z: 17 },
    book: { x: 6294, y: 2887, z: 6 },
    dust: { x: 6291, y: 2875, z: 9 },
    page: 1158632,
  },
];
/** The clues a trail has: its book identified, its book copied, its dust identified. Twelve in all. */
export const CLUES_PER_TRAIL = ['book', 'copy', 'dust'] as const;
export type Clue = `${Trail['town']} ${(typeof CLUES_PER_TRAIL)[number]}`;
export const ALL_CLUES: readonly Clue[] = TRAILS.flatMap((trail) =>
  CLUES_PER_TRAIL.map((clue): Clue => `${trail.town} ${clue}`),
);

/** A trap door's looks hidden and found, how long it stays found, and how often one passing within four tiles senses it (passive Detecting Hidden). */
export const DOOR_HIDDEN = 0xa1cd;
export const DOOR_FOUND = 0xa1cc;
export const DOOR_FOUND_MINUTES = 20;
export const DOOR_NOTICE = 0.1;

/** The bloody footprints from Britain's cemetery to its trap door: their look (south, west) and where. */
export const FOOTPRINTS: readonly (readonly [graphic: number, x: number, y: number, z: number])[] =
  [
    [0x1e06, 1383, 1452, 10],
    [0x1e06, 1383, 1456, 10],
    [0x1e06, 1383, 1461, 10],
    [0x1e06, 1383, 1464, 10],
    [0x1e03, 1378, 1464, 10],
  ];
export const FOOTPRINT_HUE = 1975;

/** What else lies in the caches, each for Forensic Evaluation to read: bottles, a deed, rope, a map, tools, with what each shows. */
export const EVIDENCE: Readonly<Record<string, { graphic: number; name: string; cliloc: number }>> =
  {
    bottles: { graphic: 0x09c5, name: 'bottles of wine', cliloc: 1158572 },
    deed: { graphic: 0x14ef, name: 'deed', cliloc: 1158575 },
    rope: { graphic: 0x14fa, name: 'rope', cliloc: 1158573 },
    map: { graphic: 0x14eb, name: 'map', cliloc: 1158574 },
    tools: { graphic: 0x1ebb, name: 'tools', cliloc: 1158576 },
  };
export const EVIDENCE_AT: readonly (readonly [
  key: keyof typeof EVIDENCE & string,
  x: number,
  y: number,
  z: number,
])[] = [
  // Vesper's cache.
  ['bottles', 6154, 2901, 6],
  ['bottles', 6154, 2902, 6],
  ['deed', 6161, 2901, 6],
  ['rope', 6163, 2896, 0],
  ['rope', 6163, 2896, 1],
  ['map', 6166, 2895, 6],
  ['map', 6166, 2895, 7],
  ['tools', 6160, 2901, 6],
  // Moonglow's.
  ['bottles', 6198, 2888, 6],
  ['rope', 6200, 2887, 0],
  ['rope', 6200, 2887, 1],
  ['map', 6198, 2887, 6],
  ['map', 6198, 2887, 7],
  ['tools', 6198, 2889, 6],
  // Britain's.
  ['bottles', 6240, 2884, 6],
  ['bottles', 6239, 2885, 6],
  ['rope', 6241, 2884, 0],
  ['rope', 6241, 2884, 1],
  ['map', 6240, 2885, 6],
  ['map', 6240, 2885, 7],
  ['tools', 6239, 2886, 6],
  // Yew's.
  ['bottles', 6303, 2887, 6],
  ['bottles', 6304, 2887, 6],
  ['rope', 6299, 2887, 0],
  ['rope', 6299, 2887, 1],
  ['map', 6294, 2888, 6],
  ['map', 6294, 2888, 7],
  ['tools', 6294, 2889, 6],
];

/** The two bodies below Papua's shipwright's, by Sage Humbolt: Liane's (a woman's body) and an Ophidian Berserker's. */
export const PAPUA_BODIES: readonly (readonly [
  body: number,
  x: number,
  y: number,
  z: number,
  name: string,
])[] = [
  [0x191, 5808, 3270, -15, 'A Corpse of Liane'],
  [86, 5807, 3268, -15, 'A Corpse of an Ophidian Beserker'],
];
export const PAPUA_BODY_HUE = 0x47e;

/** The Lycaeum's four rooms of bookcases, among which the cipher text is hidden: one bookcase, for each who seeks it. */
export const LIBRARY: readonly (readonly [x: number, y: number, width: number, height: number])[] =
  [
    [4285, 961, 10, 18],
    [4325, 961, 10, 18],
    [4285, 989, 10, 18],
    [4325, 989, 10, 18],
  ];
/** How often one seeking it, walking in the room it is in, senses it (1158714), and how long before they may again. */
export const LIBRARY_HINT = 0.2;
export const LIBRARY_HINT_SECONDS = 15;
