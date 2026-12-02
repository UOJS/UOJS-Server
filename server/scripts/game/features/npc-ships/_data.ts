/**
 * The reckonings of High Seas' pirate and merchant ships (index.ts):
 * where they sail, how they are crewed, what their holds carry, how their
 * captains steer and how often their guns go off, and what a bounty pays.
 * Not a script itself (it begins with an underscore), so that each can be
 * checked on its own.
 */

export type NpcSort = 'pirate' | 'merchant';

/** A stretch of sea a sort of ship is put out in, on a facet, and the courses it may sail from there. */
export interface Zone {
  key: string;
  sort: NpcSort;
  map: number;
  /** Where it is put out: x, y, width and height. */
  rect: readonly [x: number, y: number, width: number, height: number];
  courses: readonly (readonly (readonly [x: number, y: number])[])[];
  /** The publish it came with: Tokuno's waters were Publish 76's (15 June 2012). */
  publish: number;
}

const FELUCCA = 0;
const TRAMMEL = 1;
const TOKUNO = 4;

/*
 * The courses' points are where a galleon has room to come about, its whole
 * deck within the waters: the southernmost off Jhelom are at 4064 (a galleon
 * reaches twelve tiles from its middle, and the waters end sixteen from the
 * map's edge), Tokuno's easternmost at 1418 for the same, and one of
 * Tokuno's pirates' rounds the islet south-east of its western point
 * (1060, 1100) instead of running onto it.
 */
const PIRATES_JHELOM: Zone['courses'] = [
  [
    [1598, 3861],
    [1520, 3470],
    [1418, 3314],
    [1159, 3277],
    [1320, 3508],
    [1527, 3584],
  ],
  [
    [1947, 3536],
    [2023, 4016],
    [1795, 3855],
    [1613, 3887],
  ],
  [
    [2135, 4064],
    [2802, 4064],
    [2620, 3761],
    [1725, 3794],
  ],
  [
    [2154, 3775],
    [2378, 3652],
    [2388, 3812],
    [1696, 3797],
  ],
  [
    [1599, 3933],
    [1299, 3953],
    [971, 3799],
    [813, 3326],
    [1247, 3296],
    [1655, 3890],
  ],
  [
    [1694, 3735],
    [1960, 3678],
    [1808, 3966],
  ],
  [
    [1799, 4064],
    [1810, 3727],
    [2150, 3727],
    [1691, 3916],
  ],
];
const PIRATES_MOONGLOW: Zone['courses'] = [
  [
    [4415, 792],
    [3927, 900],
    [4069, 1630],
    [4799, 1670],
    [4861, 1061],
    [4533, 589],
  ],
  [
    [4265, 145],
    [5015, 153],
    [5001, 669],
    [4950, 720],
    [4573, 663],
  ],
  [
    [4265, 145],
    [3709, 107],
    [3703, 773],
    [4131, 913],
    [4533, 713],
  ],
  [
    [5043, 155],
    [4447, 231],
    [4531, 609],
  ],
];
const PIRATES_TOKUNO: Zone['courses'] = [
  [
    [1324, 1178],
    [1358, 1334],
    [1032, 1358],
    [1070, 1240],
  ],
  [
    [1370, 1074],
    [1418, 962],
    [1416, 620],
    [1418, 1310],
  ],
  [
    [1032, 1104],
    [982, 1078],
    [942, 914],
    [942, 1086],
    [982, 1078],
    [1060, 1100],
    [1134, 1202],
  ],
  [
    [1320, 1378],
    [1050, 1204],
    [1356, 1088],
    [1244, 1300],
  ],
];
const MERCHANTS_TOKUNO: Zone['courses'] = [
  [
    [460, 1408],
    [878, 1408],
    [500, 1408],
  ],
  [
    [460, 1408],
    [460, 768],
    [460, 1350],
  ],
];
const MERCHANTS_WEST: Zone['courses'] = [
  [
    [2420, 1708],
    [2420, 1400],
    [3516, 1400],
    [3516, 1696],
    [2500, 1696],
  ],
  [
    [2420, 1708],
    [2420, 2760],
    [3164, 2760],
    [3164, 1696],
    [2500, 1696],
  ],
];
const MERCHANTS_EAST: Zone['courses'] = [
  [
    [4129, 2367],
    [4129, 1891],
    [4773, 1891],
    [4773, 2639],
    [4129, 2639],
    [4129, 2351],
  ],
  [
    [4000, 2415],
    [4000, 3515],
    [3141, 3515],
    [3141, 3043],
    [4093, 3043],
    [4093, 2371],
  ],
];

/**
 * Where the pirates and merchants sail: off Jhelom and off Moonglow for the
 * pirates, about the Britain bay and off the eastern isles for the
 * merchants, on Felucca and on Trammel alike (Publish 68); and from
 * Publish 76 in Tokuno's waters, a pirate and a merchant.
 */
export const ZONES: readonly Zone[] = [
  ...[TRAMMEL, FELUCCA].flatMap((map): Zone[] => {
    const facet = map === TRAMMEL ? 'trammel' : 'felucca';
    return [
      {
        key: `${facet} jhelom pirates`,
        sort: 'pirate',
        map,
        rect: [1500, 3600, 180, 400],
        courses: PIRATES_JHELOM,
        publish: 68,
      },
      {
        key: `${facet} moonglow pirates`,
        sort: 'pirate',
        map,
        rect: [4570, 630, 400, 100],
        courses: PIRATES_MOONGLOW,
        publish: 68,
      },
      {
        key: `${facet} western merchants`,
        sort: 'merchant',
        map,
        rect: [1780, 1650, 300, 200],
        courses: MERCHANTS_WEST,
        publish: 68,
      },
      {
        key: `${facet} eastern merchants`,
        sort: 'merchant',
        map,
        rect: [3780, 2300, 100, 200],
        courses: MERCHANTS_EAST,
        publish: 68,
      },
    ];
  }),
  {
    key: 'tokuno pirates',
    sort: 'pirate',
    map: TOKUNO,
    rect: [1022, 1182, 350, 200],
    courses: PIRATES_TOKUNO,
    publish: 76,
  },
  {
    key: 'tokuno merchants',
    sort: 'merchant',
    map: TOKUNO,
    rect: [425, 1335, 160, 80],
    courses: MERCHANTS_TOKUNO,
    publish: 76,
  },
];

/** How often the seas are looked at for a zone with fewer ships than it should have, in minutes. */
export const SPAWN_MINUTES = 15;
/** How many tries a ship is given to find open water in its zone. */
export const SPAWN_TRIES = 25;
/** A crew of three to five besides the captain. */
export const CREW = [3, 5] as const;
/** A pirate's bounty: 1,000 to 10,000 gold. */
export const BOUNTY = [1000, 10000] as const;
/** What a bounty pays where nothing else is known of it (a captain the board had lost). */
export const BOUNTY_FALLBACK = 7523;
/** How long a ship is left on the water once its captain is dead, and how often it is tried again with players aboard, in seconds. */
export const DECAY_SECONDS = 15 * 60;
export const DECAY_RETRY_SECONDS = 30;
/** How long a ship waits, stopped and out of a fight, before it takes up its course again (30 to 45 seconds), and how long it loiters after a fight. */
export const RESUME_SECONDS = [30, 45] as const;
export const LOITER_SECONDS = 120;
/** How often the crew are looked for aboard, in seconds. */
export const CREW_CHECK_SECONDS = 30 * 60;
/** A pirate draws near what it fights from 35 tiles to 10; a merchant runs from within 25. */
export const CHASE = [10, 35] as const;
export const FLEE = 25;
/** How far off a ship a captain looks for the ship of who he fights. */
export const TARGET_SHIP_RANGE = 25;

/** How many seconds between a cannon's shots: twenty, less two and a half for each of the crew alive, and up to three more. */
export function shootSeconds(crewAlive: number, roll: number): number {
  return Math.min(20, 20 - crewAlive * 2.5) + Math.floor(roll * 4);
}

/**
 * Which way a captain steers for (or, a merchant, away from) a point: the
 * way to it among the eight, as the ship faces (0 ahead, 2 to starboard, 4
 * astern, 6 to port). Ahead or a point either side of it, it sails that
 * way; abeam to starboard or astern of that, it turns to starboard; abeam
 * to port or astern of that, or dead astern, to port. A merchant does the
 * same for the point as far the other side of it, so it turns its stern to
 * what it runs from.
 *
 * The reference server's merchant turned the opposite of where its reversed bearing said,
 * as well as reversing it, so that it swung to and fro across the bearing
 * of what it fled; here it turns away once and runs.
 */
export function steerFor(
  facing: number,
  from: { x: number; y: number },
  to: { x: number; y: number },
  toward: boolean,
): { turn: 1 | -1 } | { sail: number } | undefined {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  if (dx === 0 && dy === 0) return undefined;
  const bearing = (directionOf(dx, dy) - facing * 2 + 8 + (toward ? 0 : 4)) % 8;
  if (bearing === 4 || bearing === 5 || bearing === 6) return { turn: -1 };
  if (bearing === 2 || bearing === 3) return { turn: 1 };
  return { sail: bearing };
}

/** The client's direction (0 north, clockwise to 7 north-west) of a step from one tile toward another, as the game reckons it. */
export function directionOf(dx: number, dy: number): number {
  const [ax, ay] = [Math.abs(dx), Math.abs(dy)];
  if (ax >= ay * 3) return dx > 0 ? 2 : 6;
  if (ay >= ax * 3) return dy > 0 ? 4 : 0;
  if (dx > 0) return dy > 0 ? 3 : 1;
  return dy > 0 ? 5 : 7;
}

/** Whether a pirate (or a merchant) would move for one so many tiles off: a pirate closes from 35 to 10; a merchant runs from within 25. */
export const shouldMove = (sort: NpcSort, distance: number): boolean =>
  sort === 'pirate' ? distance >= CHASE[0] && distance <= CHASE[1] : distance < FLEE;

/** How far ahead of a galleon's middle a captured captain is bound, by its kind: the binding pole's place. */
export const POLE_OFFSET: Readonly<Record<string, number>> = {
  'tokuno ship deed': 2,
  'gargoyle ship deed': 3,
  'orc ship deed': 4,
  'britannian ship deed': 5,
};

/**
 * A pirate captain's name, as the client's words have it: "~1_val~ ~2_val~
 * ~3_val~" (1116690), an adjective (1116631 to 1116650), a noun (1116651
 * to 1116670) and a name (1116671 to 1116686), or one time in ten a
 * murderer's of the shard where there are any. Three of the names are
 * women's.
 */
export const PIRATE_NAME_LINE = 1116690;
export const ADJECTIVES = [1116631, 1116650] as const;
export const NOUNS = [1116651, 1116670] as const;
export const NAMES = [1116671, 1116686] as const;
export const WOMEN_NAMES: ReadonlySet<number> = new Set([1116679, 1116680, 1116683]);
export interface PirateName {
  adjective: number;
  noun: number;
  /** A name of the client's words, or a murderer's. */
  name: number | string;
}
export function pirateName(rolls: readonly number[], murderers: readonly string[]): PirateName {
  const pick = ([least, most]: readonly [number, number], roll: number): number =>
    least + Math.floor(roll * (most - least + 1));
  const adjective = pick(ADJECTIVES, rolls[0] ?? 0);
  const noun = pick(NOUNS, rolls[1] ?? 0);
  const name =
    murderers.length > 0 && (rolls[2] ?? 0) >= 0.9
      ? murderers[Math.floor((rolls[3] ?? 0) * murderers.length)]!
      : pick(NAMES, rolls[3] ?? 0);
  return { adjective, noun, name };
}
/** The arguments of 1116690 for a pirate's name. */
export const nameArgs = (name: PirateName): string =>
  `#${name.adjective}\t#${name.noun}\t${typeof name.name === 'number' ? `#${name.name}` : name.name}`;

/**
 * What a captain caught alive brings besides the bounty, one of these: the
 * ruined plans of an Orc ship one time in five (Publish 68: "An Orc Ship is
 * given as a quest item; you will receive the deed in pieces"), else five to
 * ten of the flame or frost cannonballs, light or heavy ("Frost/Flame cannon
 * ball", which are made by nobody).
 */
export const CAPTURED_REWARDS = [
  'ruined ship plans',
  'ruined ship plans',
  'light flame cannonball',
  'heavy flame cannonball',
  'light frost cannonball',
  'heavy frost cannonball',
  'light flame cannonball',
  'heavy flame cannonball',
  'light frost cannonball',
  'heavy frost cannonball',
] as const;
/**
 * From Endless Journey (Publish 104), the cannonballs are of no size: one
 * time in five the plans, else five to ten flame or frost cannonballs.
 */
export const EJ_CAPTURED_REWARDS = [
  'ruined ship plans',
  'ruined ship plans',
  'flame cannonball',
  'frost cannonball',
  'flame cannonball',
  'frost cannonball',
  'flame cannonball',
  'frost cannonball',
  'flame cannonball',
  'frost cannonball',
] as const;
/** How many parts an Orc ship's plans are in. */
export const PLAN_PARTS = 8;

/** A bounty shared out: the whole, and each one's share of it among so many (the captain who took the quest, and those who helped). */
export function shares(total: number, helpers: number): number {
  return helpers > 1 ? Math.floor(total / helpers) : total;
}

/** A captain may be bound once he is down to a tenth of his health. */
export const mayBind = (hits: number, hitsMax: number): boolean => hits <= hitsMax / 10;
/** Those within so many tiles of a captain when he is bound or killed share the bounty, if they are of the hunter's party or had a right to his loot. */
export const HELPER_RANGE = 19;
/** A captured captain counts as brought in within so many tiles of the officer. */
export const BROUGHT_IN_RANGE = 75;

/**
 * What a pirate's or a merchant's hold carries (one roll each, in order):
 * seven to fourteen magic weapons, armour and jewels of the random item
 * generator (a budget of 100 to 700 each), a cannon's tools and ammunition,
 * five to twenty-five thousand gold, now and then fish, wire, then ore or
 * ingots, wood and leather of a kind, more shot, and four times in five a
 * cannon's deed.
 */
export const HOLD = {
  items: [7, 14] as const,
  budget: [100, 700] as const,
  gold: [5000, 25000] as const,
  supplies: [
    ['swab', [1, 1]],
    ['ramrod', [1, 1]],
    ['matches', [25, 30]],
    ['heavy cannonball', [7, 10]],
    ['light cannonball', [7, 10]],
    ['heavy grapeshot', [7, 10]],
    ['light grapeshot', [7, 10]],
    ['heavy powder charge', [7, 10]],
    ['light powder charge', [7, 10]],
    ['fuse cord', [7, 10]],
  ] as const,
  /**
   * One time in ten, a liquor smuggler's cache (1150042): a crate or chest of fifteen to twenty bottles and
   * jugs of ale, cider, liquor or wine, and one or two (as often two as one) of the smugglers' own liquors.
   */
  cache: {
    chance: 0.1,
    graphics: [3644, 3645, 3646, 3647, 3648, 3649, 3650, 3651],
    cliloc: 1150042,
    drinks: [15, 20] as const,
    /** A bottle and a jug of each: what each looks like. */
    bottles: { ale: 0x099f, cider: 0x099f, liquor: 0x099b, wine: 0x09c7 },
    jug: 0x09c8,
  },
  /** One time in ten, five of a salted or spiced fish steak, by its name and colour. */
  fish: [
    ['Spiced Salmon', 1759],
    ['Dried Tuna', 2108],
    ['Salted Snapper', 1864],
    ['Salted Herring', 2302],
    ['Smoked Cod', 1637],
  ] as const,
  /**
   * Half the time one to five of a wire: iron three times in nine, copper
   * three, silver two, gold one. (The reference server rolled four ways for these nine,
   * so that silver and gold were never had.)
   */
  wire: [
    'iron wire',
    'iron wire',
    'iron wire',
    'copper wire',
    'copper wire',
    'copper wire',
    'silver wire',
    'silver wire',
    'gold wire',
  ] as const,
  metals: [
    ['ore', 'iron ingot'],
    ['dull copper ore', 'dull copper ingot'],
    ['shadow iron ore', 'shadow iron ingot'],
    ['copper ore', 'copper ingot'],
    ['bronze ore', 'bronze ingot'],
    ['agapite ore', 'agapite ingot'],
    ['verite ore', 'verite ingot'],
    ['valorite ore', 'valorite ingot'],
  ] as const,
  woods: [
    ['board', 'log'],
    ['oak board', 'oak log'],
    ['ash board', 'ash log'],
    ['yew board', 'yew log'],
    ['bloodwood board', 'bloodwood log'],
  ] as const,
  leathers: [
    ['leather', 'hides'],
    ['spined leather', 'spined hides'],
    ['horned leather', 'horned hides'],
    ['barbed leather', 'barbed hides'],
  ] as const,
  /**
   * From Endless Journey (Publish 104: no swab, matchcord or light and heavy
   * ammunition any more), a ramrod and seven to ten each of cannonballs,
   * grapeshot, powder charges and fuse cord.
   */
  ejSupplies: [
    ['ramrod', [1, 1]],
    ['cannonball', [7, 10]],
    ['grapeshot', [7, 10]],
    ['powder charge', [7, 10]],
    ['fuse cord', [7, 10]],
  ] as const,
  pile: [40, 50] as const,
  shot: ['heavy cannonball', 'light cannonball', 'heavy grapeshot', 'light grapeshot'] as const,
  ejShot: ['cannonball', 'grapeshot'] as const,
  /** From Endless Journey the deed is a carronade's or a culverin's. */
  ejDeeds: ['carronade deed', 'culverin deed'] as const,
  /** Four times in five a ship cannon's deed, heavy or light. */
  deed: 0.8,
  /**
   * One time in forty a rarity: on a merchant's a white cloth dye tub or a
   * permanent boat paint (Publish 69: "We have added additional loot to the
   * Merchant ships, you will have a chance to get a white cloth dye tub"), on
   * a pirate's the paint.
   */
  rare: 0.025,
  /** Armor Refinement's components (Publish 81): three tries of a quarter. */
  refinements: [3, 0.25] as const,
  /** A pirate's hold may hold a seventh level treasure map (Publish 68: "These maps can be found ... in the pirates hold"). */
  map: 0.05,
};

/** What the Sea Market's people say of a pirate to a player standing near them, with his name and where he is (1149856 to 1149865); once a minute to each. */
export const BLAB = [1149856, 1149865] as const;
export const BLAB_SECONDS = 60;
export const BLAB_RANGE = 4;

/** What a captured captain says to those near, once a minute (1149701 to 1149720). */
export const CAPTIVE_SAYS = [1149701, 1149720] as const;

/**
 * The smugglers' liquors, one of which a cache always holds: each a bottle (2459) or a jug (2504) of its own
 * colour and name, five drinks of ale, wine or liquor.
 */
export const SMUGGLERS_LIQUORS: readonly {
  cliloc: number;
  graphic: number;
  hue: number;
  drink: 'ale' | 'wine' | 'liquor';
}[] = [
  { cliloc: 1150020, graphic: 2504, hue: 692, drink: 'liquor' }, // Apple Isle Whiskey
  { cliloc: 1150033, graphic: 2459, hue: 507, drink: 'ale' }, // Arabella's Gargish Stout
  { cliloc: 1150034, graphic: 2459, hue: 675, drink: 'ale' }, // Diablo's Blaze Port
  { cliloc: 1150029, graphic: 2459, hue: 540, drink: 'wine' }, // Eldador Elven Elderberry Wine
  { cliloc: 1150037, graphic: 2459, hue: 634, drink: 'wine' }, // Equinox Wine
  { cliloc: 1150035, graphic: 2459, hue: 687, drink: 'ale' }, // Fitch's White Ale
  { cliloc: 1150026, graphic: 2459, hue: 654, drink: 'liquor' }, // Gathered Spirits Blended Whiskey
  { cliloc: 1150039, graphic: 2459, hue: 584, drink: 'liquor' }, // Golden Brew Tavern's Spiced Rum
  { cliloc: 1150027, graphic: 2459, hue: 535, drink: 'ale' }, // Joe's Spicy Creb Shek Brew
  { cliloc: 1150036, graphic: 2504, hue: 512, drink: 'wine' }, // Kazola's Treetop Wine
  { cliloc: 1150041, graphic: 2504, hue: 555, drink: 'liquor' }, // moonshine
  { cliloc: 1150025, graphic: 2459, hue: 600, drink: 'wine' }, // Napa Valley's Finest Chardonnay
  { cliloc: 1150019, graphic: 2459, hue: 680, drink: 'ale' }, // Otis' Original Homemade Brew
  { cliloc: 1150023, graphic: 2459, hue: 621, drink: 'wine' }, // Pandora's Perfect Pinot Noir
  { cliloc: 1150022, graphic: 2459, hue: 687, drink: 'liquor' }, // Red Eye Tavern Specialty Rum
  { cliloc: 1150024, graphic: 2504, hue: 651, drink: 'ale' }, // Royal Guard Brand Ale
  { cliloc: 1150028, graphic: 2504, hue: 566, drink: 'ale' }, // Salty Dog Paws Mead
  { cliloc: 1150040, graphic: 2459, hue: 557, drink: 'wine' }, // Sapewin Wines
  { cliloc: 1150031, graphic: 2459, hue: 593, drink: 'ale' }, // Serpent's Cross Lager
  { cliloc: 1150038, graphic: 2459, hue: 663, drink: 'ale' }, // Summer Solstice Brew
  { cliloc: 1150032, graphic: 2504, hue: 519, drink: 'ale' }, // Vesper Ale
  { cliloc: 1150030, graphic: 2459, hue: 567, drink: 'ale' }, // Waxing Dark Brew - From The Moonglow Garden
];
