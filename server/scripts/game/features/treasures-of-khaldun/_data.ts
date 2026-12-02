import type { Season } from '../seasonal-events/_data.ts';

/**
 * What the Treasures of Khaldun are made of (Endless Journey, Publish 101;
 * index.ts runs them, game/features/treasures-of-khaldun/items.ts
 * makes their things): its season, the camp before Khaldun's way in and who
 * stands there, the fences only a detective passes, the corners of the camp
 * where Caddellite is worked, Khal Ankur's champion spawn, the hidden chests
 * and what they hold, the Researcher's rewards, and the sum for the chance
 * of an Artifact of the Cult.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export const FELUCCA = 0;
export const TRAMMEL = 1;
/** The dungeon's name among the regions, on both facets. */
export const DUNGEON = 'Khaldun';

type Rect = readonly [x: number, y: number, width: number, height: number];
export const inRect = (r: Rect, x: number, y: number): boolean =>
  x >= r[0] && y >= r[1] && x < r[0] + r[2] && y < r[1] + r[3];

/**
 * The season: "Held in October and November" (Publish 101's notes), from 1
 * October for 61 days, through the last of November (the reference servers
 * give it sixty days, ending a day short).
 */
export const KHALDUN_SEASON: Season = { from: [10, 1], days: 61 };

/** The Lost Lands, on Felucca and Trammel: where Caddellite is to be had with Caddellite tools. */
export const inLostLands = (map: number, x: number, y: number): boolean =>
  (map === FELUCCA || map === TRAMMEL) && x >= 5120 && y >= 2304 && x < 6144 && y < 4096;

// ---- the camp ------------------------------------------------------------------------------------

/** The camp before Khaldun's way in, in the Lost Lands ("near 57°7'S, 5°20'E"): nobody recalls or gates in or out of it. */
export const CAMP: Rect = [5990, 3706, 52, 88];
/** Where its people stand: the Researcher (Artifacts of the Cult Trader), the Lead Investigator, and Krett the Tinker who sells the Caddellite tools. */
export const RESEARCHER = { x: 6009, y: 3771, z: 21 } as const;
export const INVESTIGATOR = { x: 6010, y: 3776, z: 19 } as const;
export const TINKER = { x: 6018, y: 3749, z: 21 } as const;
/** Its guards, in plate with halberds, who never leave their posts. */
export const GUARDS: readonly { x: number; y: number; z: number }[] = [
  { x: 6024, y: 3713, z: 1 },
  { x: 6035, y: 3752, z: 11 },
  { x: 5999, y: 3726, z: 22 },
  { x: 5992, y: 3752, z: 9 },
  { x: 6023, y: 3777, z: 20 },
];
/**
 * The ways through its fences, each a line of unseen tiles. One without the
 * RBG Detective Branch's credential about their neck passes only going out
 * (the ways each line lets them through, as the client numbers the eight:
 * 0 north, 1 north-east, 2 east, 3 south-east, 4 south, 5 south-west, 6
 * west, 7 north-west); one tile, at (5991, 3749), lets nobody without one
 * through at all. Whoever stands on one may go on along it.
 */
export const FENCES: readonly {
  ways: readonly number[];
  tiles: readonly (readonly [number, number])[];
}[] = [
  {
    ways: [0, 7, 6],
    tiles: [
      [5995, 3727],
      [5995, 3726],
      [5996, 3726],
      [5996, 3725],
      [5997, 3725],
      [5997, 3724],
      [5998, 3724],
      [5998, 3723],
      [5999, 3723],
      [5999, 3722],
    ],
  },
  {
    ways: [0, 7, 1],
    tiles: [
      [6023, 3710],
      [6024, 3710],
      [6025, 3710],
      [6026, 3710],
      [6027, 3710],
      [6028, 3710],
      [6029, 3710],
      [6030, 3710],
      [6031, 3710],
    ],
  },
  {
    ways: [0, 7, 1],
    tiles: [
      [6036, 3748],
      [6037, 3748],
      [6038, 3748],
      [6039, 3748],
      [6040, 3748],
      [6041, 3748],
    ],
  },
  {
    ways: [4, 3, 2],
    tiles: [
      [6025, 3782],
      [6026, 3782],
      [6026, 3781],
      [6027, 3781],
      [6027, 3780],
      [6027, 3779],
    ],
  },
  {
    ways: [6, 7, 5],
    tiles: [
      [5991, 3755],
      [5991, 3754],
      [5991, 3753],
      [5991, 3752],
      [5991, 3751],
      [5991, 3750],
      [5991, 3749],
    ],
  },
  {
    ways: [0, 1],
    tiles: [
      [5992, 3749],
      [5993, 3749],
      [5994, 3749],
      [5995, 3749],
    ],
  },
];
/** The one tile of the fences nobody passes without a credential, whichever way. */
export const SHUT_TILE = [5991, 3749] as const;

/**
 * Where Caddellite is worked ("Caddellite Crafting can only be performed at
 * the Khaldun Camp site"): a cook's and an alchemist's at the camp's fire,
 * a scribe's at its table, and every other trade's in its workshop.
 */
export const WORKPLACES = {
  cooking: [6002, 3779, 7, 2],
  scribe: [5999, 3771, 5, 2],
  workshop: [6017, 3743, 8, 8],
} as const satisfies Record<string, Rect>;
/** Which corner a trade works Caddellite in. */
export const workplaceOf = (trade: string): keyof typeof WORKPLACES =>
  trade === 'Cooking' || trade === 'Alchemy'
    ? 'cooking'
    : trade === 'Inscription'
      ? 'scribe'
      : 'workshop';

/** Where the camp's built pieces are laid, on Trammel (_pieces.ts): its tents, the way down, its workshop. */
export const CAMP_AT = { x: 6003, y: 3772, z: 24 } as const;
export const ENTRANCE_AT = { x: 6013, y: 3785, z: 18 } as const;
export const WORKSHOP_AT = { x: 6020, y: 3747, z: 18 } as const;

/** What Krett the Tinker sells, at 500 gold each: the Caddellite pickaxe, hatchet and fishing pole. */
export const TOOLS = [
  'caddellite pickaxe',
  'caddellite hatchet',
  'caddellite fishing pole',
] as const;
export const TOOL_PRICE = 500;

// ---- Caddellite ----------------------------------------------------------------------------------

/** What a thing is infused with, when it is Caddellite infused (its `infused`). */
export const CADDELLITE = 'caddellite';
/**
 * The chance of a rough meteorite with a Caddellite harvest: one in two
 * hundred, the reference servers' (Publish 101's notes say only that "The
 * rough meteorite drop rate was reduced" during its test, by how much they
 * do not say).
 */
export const METEORITE_CHANCE = 0.005;
/** A rough meteorite's looks and colour, and the twelve polished ones'. */
export const ROUGH_METEORITES = [0x1364, 0x1365, 0x1366] as const;
export const ROUGH_HUE = 1910;
export const POLISHED_METEORITES = Array.from({ length: 12 }, (_, i) => 0xa1ce + i);
/** How long a Caddellite tasty treat infuses a pet: "They last 30 minutes" (the event's page; the reference servers say an hour). */
export const TREAT_MINUTES = 30;

// ---- the champion spawn --------------------------------------------------------------------------

/** Khal Ankur's champion spawn, deep in Khaldun, on Felucca and on Trammel. */
export const CHAMPION_AT = { x: 5469, y: 1461, z: 20 } as const;
/** How many of the six power scrolls of a Felucca Khal Ankur are 120s: "4 of the 6 powerscrolls created will be guaranteed 120 level scrolls". */
export const SURE_LEGENDARY = 4;
/** Khal Ankur's own: a General every two to three minutes while he is shielded, his word every twenty to forty seconds. */
export const GENERAL_SECONDS = [120, 180] as const;
export const SAY_SECONDS = [20, 40] as const;
/** What he says while shielded, one at random: 1158752 to 1158756. */
export const SAYINGS = [1158752, 1158753, 1158754, 1158755, 1158756] as const;
/** His meteors: below 60% of his hits, one blow in five, again 200 to 300 seconds on. */
export const METEOR_BELOW = 0.6;
export const METEOR_CHANCE = 0.2;
export const METEOR_REST = [200, 300] as const;
/** The ranks of his warriors: random among the first four, the General his own. */
export const WARRIOR_RANKS = ['scout', 'corporal', 'lieutenant', 'captain', 'general'] as const;
export type WarriorRank = (typeof WARRIOR_RANKS)[number];

// ---- the hidden chests ---------------------------------------------------------------------------

/** The hidden chests: five on each facet, somewhere in Khaldun. */
export const CHEST_AREA: Rect = [5383, 1287, 241, 216];
export const CHESTS_PER_FACET = 5;
/** What a hidden chest is: its looks and colour, its lock and trap, how hard it is to find, and when it goes once opened and another comes. */
export const CHEST = {
  graphics: [0xe3c, 0xe3d, 0xe3e, 0xe3f, 0xe40, 0xe41, 0xe42, 0xe43],
  hue: 2745,
  lock: 90,
  hardest: 100,
  /** A trap of greater poison. */
  poison: 2,
  /** Detecting Hidden finds one from 80 to 100; one of 80 or more passing within four tiles may notice it. */
  reveal: [80, 100],
  noticeRange: 4,
  /** Five minutes after it is opened it goes, and thirty seconds to a minute later another is hidden elsewhere. */
  goneMinutes: 5,
  againSeconds: [30, 60],
} as const;
/** What a hidden chest holds. */
export const CHEST_FILL = {
  gems: [6, 12],
  gold: [800, 1100],
  /** Three times in ten one of the supplies. */
  supply: 0.3,
  counterfeit: 0.25,
  painting: 0.2,
  artifact: 0.1,
  relic: 0.01,
} as const;
/** The supplies, each with how many: bandages, smoke bombs, invisibility potions, lockpicks, dread horn mane, corruption and taint. */
export const SUPPLIES: readonly (readonly [kind: string, least: number, most: number])[] = [
  ['bandage', 10, 39],
  ['smoke bomb', 3, 8],
  ['invisibility potion', 1, 3],
  ['lockpick', 1, 10],
  ['dread horn mane', 1, 2],
  ['corruption', 1, 2],
  ['taint', 1, 2],
];
export const PAINTINGS = [
  'khaldun zombie painting',
  'khaldun skeleton portrait',
  'khaldun lich painting',
] as const;
export const RELICS = [
  'relic of hydros',
  'relic of lithos',
  'relic of pyros',
  'relic of stratos',
] as const;
/**
 * Khaldun's puzzle chests while the event runs: "Puzzle chest loot was
 * updated to give better odds of premium rewards than hidden chests". By how
 * much is not said; here, twice a hidden chest's odds of each.
 */
export const PUZZLE_ODDS = 2;

// ---- the artifacts and the rewards ---------------------------------------------------------------

/** An Artifact of the Cult: "~1_ITEM~ of the Cult", coloured 2745, of the creature's budget (100 at least). */
export const CULT_ARTIFACT = { cliloc: 1158672, hue: 2745, leastBudget: 100 } as const;
/** The count toward an Artifact of the Cult a kill adds: a quarter of the creature's fame, more by the square root of the slayer's luck in a hundred. */
export const countGain = (fame: number, luck: number): number =>
  Math.trunc(Math.trunc(fame / 4) * (1 + Math.sqrt(Math.max(0, luck)) / 100));
/** The chance of an artifact on a kill, by the count: under a tenth of a per cent at first. */
export const artifactChance = (count: number): number =>
  0.000863316841 * Math.pow(10, 0.00000425531915 * count);

/** The three titles a reward deed bestows: Seeker of the Fallen Star, Zealot of Khal Ankur, Prophet. */
export const TITLES = [1158682, 1158684, 1158683] as const;
/** The title Going Gumshoe's deed bestows: Gumshoe. */
export const GUMSHOE_TITLE = 1158638;

export interface Reward {
  readonly key: string;
  readonly kind: string;
  readonly graphic: number;
  readonly hue: number;
  readonly cliloc: number;
  readonly cost: number;
  readonly title?: number;
}
/** The Researcher's rewards and their costs, as the event's page lists them. */
export const REWARDS: readonly Reward[] = [
  {
    key: 'first aid belt',
    kind: 'khaldun first aid belt',
    graphic: 0xa1f6,
    hue: 0,
    cliloc: 1158681,
    cost: 30,
  },
  {
    key: 'mask of khal ankur',
    kind: 'mask of khal ankur',
    graphic: 0xa1c7,
    hue: 0,
    cliloc: 1158701,
    cost: 50,
  },
  {
    key: 'pendant of khal ankur',
    kind: 'pendant of khal ankur',
    graphic: 0xa1c9,
    hue: 0,
    cliloc: 1158731,
    cost: 50,
  },
  ...TITLES.map((title, i): Reward => ({
    key: `title ${title}`,
    kind: 'khaldun reward title deed',
    graphic: 0x14f0,
    hue: 0,
    cliloc: title,
    cost: [20, 30, 50][i]!,
    title,
  })),
  {
    key: 'cultists ritual tome',
    kind: 'cultists ritual tome',
    graphic: 0xefa,
    hue: 2745,
    cliloc: 1158717,
    cost: 50,
  },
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

/** The mask's and the pendant's Meteor Breath: one charge, again five minutes after it is spent, counted only while worn. */
export const METEOR_BREATH_SECONDS = 300;
