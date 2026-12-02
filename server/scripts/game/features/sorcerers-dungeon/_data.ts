import type { Season } from '../seasonal-events/_data.ts';

/**
 * What the Treasures of the Sorcerer's Dungeon are made of
 * (index.ts runs them, game/features/sorcerers-dungeon/items.ts makes
 * their things): the nine rooms of the dungeon and their leaders, the
 * troops that fill them, where the Researcher stands, his rewards and what
 * each costs, the Serpent's Jawbone's places, and the sum for the chance of
 * an Artifact of Enchanted Origin.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export const ILSHENAR = 2;
/** The dungeon's name among the regions. */
export const DUNGEON = "Sorcerer's Dungeon";

type Rect = readonly [x: number, y: number, width: number, height: number];
export const inRect = (r: Rect, x: number, y: number): boolean =>
  x >= r[0] && y >= r[1] && x < r[0] + r[2] && y < r[1] + r[3];

/**
 * The season, as the event first ran: from Publish 98, on every shard with
 * Publish 98.1 (15 August 2017), "through November 14th, 2017": 92 days.
 */
export const SORCERERS_SEASON: Season = { from: [8, 15], days: 92 };

/** One room: its leader, where it is, and how many of its troops fall before the leader comes. */
export interface Room {
  readonly boss: string;
  readonly area: Rect;
}
/**
 * The rooms, in the order they wake: "Only one room in the dungeon is active
 * at any time, each room is ruled by one of the Pumpkin King's minions" (the
 * event's page), Jack the Pumpkin King's the last.
 */
export const ROOMS: readonly Room[] = [
  { boss: 'nightmare fairy', area: [327, 26, 29, 32] },
  { boss: 'jack in the box', area: [296, 10, 17, 26] },
  { boss: 'headless elf', area: [271, 4, 20, 33] },
  { boss: 'abominable snowman', area: [227, 39, 21, 19] },
  { boss: 'twisted holiday tree', area: [251, 68, 25, 32] },
  { boss: 'rabid reindeer', area: [144, 5, 23, 19] },
  { boss: 'garish gingerman', area: [60, 53, 13, 34] },
  { boss: 'stocking serpent', area: [152, 48, 16, 23] },
  { boss: 'jack the pumpkin king', area: [291, 73, 37, 36] },
];
/** The room's occupants, one of these at random each time. */
export const TROOPS = ['zombie', 'skeletal knight', 'gargoyle', 'lich', 'lich lord'] as const;
/** How many of a room's occupants fall before its leader appears, and how many stand at once. */
export const TO_KILL = 70;
export const MOST_AT_ONCE = 15;
/** Seconds between one occupant and the next, least and most. */
export const TROOP_SECONDS = [2, 5] as const;
/** Minutes after a leader falls before the next room wakes, least and most. */
export const NEXT_ROOM_MINUTES = [1, 3] as const;

/** The undead a cursed jack o' lantern hatches, one at random, five to ten seconds after it falls. */
export const HATCHLINGS = [
  'skeleton',
  'zombie',
  'wraith',
  'spectre',
  'ghoul',
  'mummy',
  'bogle',
  'rotting corpse',
  'bone knight',
  'skeletal knight',
  'lich',
  'lich lord',
] as const;
export const HATCH_SECONDS = [5, 10] as const;
/** The jack o' lanterns' looks. */
export const LANTERNS = [0xc6a, 0xc6b, 0xc6c] as const;

/** The Researcher outside the dungeon's way in, and what stands about his camp. */
export const RESEARCHER = { map: ILSHENAR, x: 536, y: 456, z: -53 } as const;
export const CAMP: readonly (readonly [graphic: number, x: number, y: number, z: number])[] = [
  [0x9d2b, 546, 460, 6],
  [0x9d2c, 548, 460, 6],
  [0x9d2d, 548, 458, 6],
  [0x9f34, 545, 462, -53],
  [0x9f34, 550, 462, -53],
  [0x9f28, 545, 463, -55],
  [0x9f24, 550, 463, -55],
];

/** An Artifact of Enchanted Origin: its name ("~1_ITEM~ of Enchanted Origin"), its colour, and the least budget it is made of. */
export const ENCHANTED_ARTIFACT = { cliloc: 1157614, hue: 1171, leastBudget: 100 } as const;

/** The count toward an Artifact of Enchanted Origin a kill adds: a quarter of the creature's fame, more by the square root of the slayer's luck in a hundred. */
export const countGain = (fame: number, luck: number): number =>
  Math.trunc(Math.trunc(fame / 4) * (1 + Math.sqrt(Math.max(0, luck)) / 100));
/** The chance of an artifact on a kill, by the count: under a tenth of a per cent at first. */
export const artifactChance = (count: number): number =>
  0.000863316841 * Math.pow(10, 0.00000425531915 * count);

/** The three titles a reward deed bestows. */
export const TITLES = [1157649, 1157651, 1157650] as const;

/** One of the Researcher's rewards: what it is made as, how it looks in his window, and how many artifacts it costs. */
export interface Reward {
  readonly key: string;
  readonly kind: string;
  readonly graphic: number;
  readonly hue: number;
  readonly cliloc: number;
  readonly cost: number;
  readonly title?: number;
}
/**
 * The rewards and their costs, as the event's page lists them ("Jack in the
 * Box 30"; the reference servers ask 20).
 */
export const REWARDS: readonly Reward[] = [
  {
    key: 'jacks bag of tricks',
    kind: 'jacks bag of tricks',
    graphic: 0x9f85,
    hue: 0,
    cliloc: 1157656,
    cost: 75,
  },
  {
    key: 'serpents jawbone',
    kind: 'serpents jawbone',
    graphic: 0x9f74,
    hue: 0,
    cliloc: 1157654,
    cost: 50,
  },
  {
    key: 'jack in the box',
    kind: 'decorative jack in the box',
    graphic: 0x9f64,
    hue: 0,
    cliloc: 1157655,
    cost: 30,
  },
  {
    key: 'shackled heart',
    kind: 'shackled heart of the pumpkin king',
    graphic: 0x4a9c,
    hue: 0,
    cliloc: 1157653,
    cost: 20,
  },
  ...TITLES.map((title, i): Reward => ({
    key: `title ${title}`,
    kind: 'sorcerers dungeon reward title deed',
    graphic: 0x14f0,
    hue: 0,
    cliloc: title,
    cost: [20, 30, 50][i]!,
    title,
  })),
  {
    key: 'sterling silver ring',
    kind: 'sterling silver ring',
    graphic: 0x1f09,
    hue: 0,
    cliloc: 1155606,
    cost: 50,
  },
  {
    key: 'talons of escaping',
    kind: 'talons of escaping',
    graphic: 0x41d8,
    hue: 0,
    cliloc: 1155682,
    cost: 50,
  },
  {
    key: 'boots of escaping',
    kind: 'boots of escaping',
    graphic: 0x1711,
    hue: 0,
    cliloc: 1155607,
    cost: 50,
  },
];

/**
 * The Serpent's Jawbone's places in Ilshenar, by their names in the client's
 * words, as the event's page lists them (sixteen: the reference servers add
 * the Rock Dungeon, which the page does not name).
 */
export const JAWBONE_PLACES: readonly (readonly [
  cliloc: number,
  x: number,
  y: number,
  z: number,
])[] = [
  [1157135, 1156, 1143, -24], // The Village of Lakeshire
  [1157619, 644, 854, -56], // The Rat Fort
  [1157620, 1363, 1075, -13], // Reg Volom
  [1016410, 1572, 1046, -8], // Twin Oaks Tavern
  [1157621, 984, 622, -80], // The Oasis
  [1078308, 1746, 1221, -1], // Blood Dungeon
  [1111764, 912, 1362, -21], // Cyclops Dungeon
  [1111765, 824, 774, -80], // Exodus Dungeon
  [1111766, 349, 1434, 16], // The Kirin Passage
  [1157622, 971, 303, 54], // Pass of Karnaugh
  [1157623, 1033, 1154, -24], // The Rat Cave
  [1078315, 541, 466, -72], // Terort Skitas
  [1111825, 1450, 1477, -29], // Twisted Weald
  [1113002, 642, 1307, -55], // Wisp Dungeon
  [1157624, 753, 497, -62], // Gwenno's Memorial
  [1157625, 1504, 628, -14], // Desert Gypsy Camp
];

/** Jack's Bag of Tricks: the rare things it may give (the rest of the time a sweet), and the sweets. */
export const TRICKS = [
  'rancid reindeer meat',
  'glass candy cane',
  'named severed elf ears',
  'suspicious gift box',
  'insulting doll',
  'spiked egg nog',
] as const;
export const SWEETS = [
  'lollipops',
  'wrapped candy',
  'jellybeans',
  'taffy',
  'nougat swirl',
] as const;
/** How often the bag gives one of its rare things: "Collect candy, or if you're lucky a rare item" (no number is given; one time in ten). */
export const TRICK_CHANCE = 0.1;
/** The elves whose ears they are. */
export const ELF_NAMES = [
  'Alabaster Snowball',
  'Pepper Minstix',
  'Wunorse Openslae',
  'Sugarplum Mary',
] as const;
