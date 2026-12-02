import type { Season } from '../seasonal-events/_data.ts';

/**
 * Rising Tide (Endless Journey, Publish 104, 19 March 2019), as index.ts
 * runs it: what a cargo is worth, where the plunderbeacons stand and how they
 * are built, and the Black Market's rewards. Not a script itself (it begins
 * with an underscore).
 *
 * "Players fight ships and a fortified plunderbeacon to recover Maritime
 * Trade Cargo. Cargo can be sold to the Pirate Merchant on Buc's Den for
 * doubloons, or delivered to a City Trade minister to fund the city's
 * treasury. The Pirate Merchant sells rewards for doubloons, and new rewards
 * are added each month the event runs."
 */

/** It has no season: it ran from its publish on, and runs while staff have it on (on, as it was, by default). */
export const RISING_TIDE_SEASON: Season | null = null;

// ---- maritime trade cargo --------------------------------------------------------------------

/** A cargo's quality: Grandmaster, Exalted and Legendary from ships and the sea, Mythical from a sunken beacon alone. */
export const QUALITIES = ['grandmaster', 'exalted', 'legendary', 'mythical'] as const;
export type CargoQuality = (typeof QUALITIES)[number];

/**
 * What each quality fetches from the Black Market, in doubloons ("Grandmaster:
 * 100 to 200, Exalted: 500 to 600, Legendary: 1,000 to 1,100, Mythical:
 * 10,000+"), and the words of its tooltip (1158903 to 1158905; the
 * Mythical's own, 1158969).
 */
export const QUALITY: Readonly<
  Record<CargoQuality, { doubloons: readonly [number, number]; cliloc: number }>
> = {
  grandmaster: { doubloons: [100, 200], cliloc: 1158903 },
  exalted: { doubloons: [500, 600], cliloc: 1158904 },
  legendary: { doubloons: [1000, 1100], cliloc: 1158905 },
  mythical: { doubloons: [10000, 10100], cliloc: 1158969 },
};
/** A Mythical cargo's colour; the others are their goods'. */
export const MYTHICAL_HUE = 1177;

/** A cargo's quality by a roll from 0 to 1: Legendary one time in twenty, Exalted till a third, else Grandmaster. */
export const qualityOf = (roll: number): CargoQuality =>
  roll < 0.05 ? 'legendary' : roll < 0.33 ? 'exalted' : 'grandmaster';

/** Its goods: each with its colour and the client's words for it. */
export const GOODS = [
  { key: 'cloth', hue: 1257, cliloc: 1044286 },
  { key: 'jewelry', hue: 353, cliloc: 1011172 },
  { key: 'wood', hue: 1155, cliloc: 1079435 },
  { key: 'metal', hue: 1175, cliloc: 1049567 },
  { key: 'munitions', hue: 1157, cliloc: 1158902 },
  { key: 'granite', hue: 2498, cliloc: 1158900 },
  { key: 'reagents', hue: 1156, cliloc: 1002127 },
  { key: 'glassware', hue: 1158, cliloc: 1158901 },
] as const;
export type CargoGoods = (typeof GOODS)[number]['key'];

/** What a cargo is: its quality, goods and the loyalty city it is bound for. */
export interface Cargo {
  quality: CargoQuality;
  goods: CargoGoods;
  city: string;
}

/** The cargo's graphic, either way it faces. */
export const CARGO_GRAPHICS = [0xa2c4, 0xa2c5] as const;

/**
 * Delivered to a City Trade minister's crate: the doubloons it would fetch,
 * a thousand times in gold to the treasury of the city it is bound for, or
 * five hundred to any other ("Delivering to the intended city's trade minister
 * is worth 100,000gp or more for Grandmaster cargo and roughly 10,000,000gp
 * for Mythical cargo. Delivering to a different Britannia city's trade
 * minister is worth about half as much"); and fifty points of love for the
 * giver, as the crate's other gifts earn love.
 */
export const TREASURY_OWN = 1000;
export const TREASURY_OTHER = 500;
export const CARGO_LOVE = 50;

/** The Black Market holds no more than 300,000 doubloons for anyone: he buys no more until some are spent. */
export const DOUBLOON_CAP = 300000;

/** The chance of a cargo from one of a beacon's crew or creatures slain, to the slayer's pack; from a pirate's or merchant's crew, to the corpse; from a captain. */
export const CARGO_CHANCE = 0.1;
export const CAPTAIN_CARGO_CHANCE = 0.33;
/** A ship of the pirates' or merchants' has two cargoes in its hold, an Orc ship three, and one time in two a fourth. */
export const HOLD_CARGO = 2;

// ---- the Black Market Merchant -------------------------------------------------------------

/** He stands outside Buccaneer's Den's bank, on Felucca and Trammel. */
export const MERCHANT_SPOT = { x: 2719, y: 2187, z: 0 } as const;
export const MERCHANT_KIND = 'blackmarketmerchant';

// ---- the plunderbeacons --------------------------------------------------------------------

/**
 * Where the beacons stand: five in the waters south of Britannia on Felucca
 * and on Trammel, and three in each of four stretches of the Tokuno Islands'.
 */
export const ZONES = [
  { key: 'trammel', map: 1, rect: [1574, 3620, 766, 465], count: 5 },
  { key: 'felucca', map: 0, rect: [1574, 3620, 766, 465], count: 5 },
  { key: 'tokuno 1', map: 4, rect: [403, 843, 80, 335], count: 3 },
  { key: 'tokuno 2', map: 4, rect: [631, 20, 189, 110], count: 3 },
  { key: 'tokuno 3', map: 4, rect: [1037, 20, 190, 150], count: 3 },
  { key: 'tokuno 4', map: 4, rect: [1274, 977, 141, 221], count: 3 },
] as const;
/** The water a beacon stands in is -5, and the fifteen tiles about it are clear deep water. */
export const BEACON_Z = -5;
export const CLEAR = 7;
/** How often the beacons are counted, and the tries for a place. */
export const SPAWN_CHECK_SECONDS = 60;
export const PLACE_TRIES = 30;

/** The beacon's own hit points, while its gunners live none of them to be had; and those who struck it from within twenty tiles have their Mythical cargo. */
export const BEACON_HITS = 70000;
export const BEACON_REWARD_RANGE = 20;
/** The lighthouse at the heart of it and its lamp, a tile and fourteen up from the beacon's place. */
export const BEACON_GRAPHIC = 18212;
export const BEACON_LAMP = 18223;
/** Sunk: it sinks a step every three seconds, four times, and is gone. */
export const SINK_SECONDS = 3;
export const SINK_STEPS = 4;

/**
 * The beacon's sea creatures: water elementals, sea serpents and deep sea
 * serpents, five at most, a new one thirty to sixty seconds after the last,
 * within fifteen tiles of it or eight of whoever struck it last.
 */
export const BEACON_SPAWN = ['water elemental', 'sea serpent', 'deep sea serpent'] as const;
export const MOST_SPAWN = 5;
export const SPAWN_SECONDS = [30, 60] as const;
export const SPAWN_RANGE = 15;
export const NEAR_STRIKER = 8;

/**
 * The beacon's cannons: eight blundercannons of twelve tiles along its north
 * and south sides, each with a gunner of the pirates' orc crew behind it who
 * never moves, and three culverins of ten tiles to each of east and west that
 * fire alone. While any gunner lives every cannon fires, at most every two
 * seconds, at a player's galleon in its way that is not yet severely damaged
 * (a seventh of a cannonball's 5,000 to its hull), and the beacon cannot be
 * harmed. "Guardians must be removed first."
 */
export const BEACON_CANNONS: readonly {
  facing: 0 | 1 | 2 | 3;
  massive: boolean;
  at: readonly [number, number, number];
}[] = [
  ...[-3, -1, 1, 3].map((x) => ({ facing: 2 as const, massive: true, at: [x, 5, 7] as const })),
  ...[-3, -1, 1, 3].map((x) => ({ facing: 0 as const, massive: true, at: [x, -4, 7] as const })),
  ...[-2, 0, 2].map((y) => ({ facing: 3 as const, massive: false, at: [-2, y, 12] as const })),
  ...[-2, 0, 2].map((y) => ({ facing: 1 as const, massive: false, at: [2, y, 12] as const })),
];
/** A gunner stands a tile behind his cannon. */
export const GUNNER_BEHIND: Readonly<Record<number, readonly [number, number]>> = {
  0: [0, 1],
  1: [-1, 0],
  2: [0, -1],
  3: [1, 0],
};
export const GUNNER_KINDS = ['orcish crew mage', 'orcish crew bomber', 'orcish crew archer'];
export const FIRE_SECONDS = 2;
export const BEACON_SHOT = 5000;
export const HULL_SHARE = 7;
/** Each cannon's look by the way it faces (north, east, south, west): the blundercannon's and the culverin's. */
export const BEACON_CANNON_GRAPHICS = {
  massive: [41666, 41667, 41664, 41665],
  light: [16920, 16921, 16918, 16919],
} as const;
/** The tiles a beacon's cannon looks along, nearest first: three wide all the way, to the tile past its reach. */
export function beaconLine(
  from: { x: number; y: number },
  facing: number,
  range: number,
): { distance: number; tiles: { x: number; y: number }[] }[] {
  const [dx, dy] = (
    [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ] as const
  )[((facing % 4) + 4) % 4]!;
  const out: { distance: number; tiles: { x: number; y: number }[] }[] = [];
  for (let distance = 1; distance <= range + 1; distance++) {
    const tiles: { x: number; y: number }[] = [];
    for (let across = -1; across <= 1; across++)
      tiles.push(
        dx === 0
          ? { x: from.x + across, y: from.y + dy * distance }
          : { x: from.x + dx * distance, y: from.y + across },
      );
    out.push({ distance, tiles });
  }
  return out;
}

/** The beacon's pieces about its place: graphic, x, y and z, as the client's art builds it. */
export const BEACON_PARTS: readonly (readonly [number, number, number, number])[] = [
  [16017, -5, -3, 4],
  [16011, -2, 4, 4],
  [16011, -2, -4, 4],
  [16020, -5, -5, 4],
  [16008, -2, -5, 4],
  [16014, -4, -3, 4],
  [16011, 3, -4, 4],
  [16008, -2, 3, 4],
  [16021, -6, 4, 4],
  [15998, 3, -3, 4],
  [16016, -4, -5, 4],
  [16008, 1, 3, 4],
  [16011, -1, -3, 4],
  [16014, -4, 5, 4],
  [16011, 4, -4, 4],
  [16011, 1, 5, 4],
  [16011, 1, -4, 4],
  [16011, 2, 5, 4],
  [16010, 0, -6, 4],
  [16012, -3, -3, 4],
  [15996, 4, -3, 4],
  [16011, 3, 4, 4],
  [16010, 1, 2, 4],
  [15997, 4, -5, 4],
  [16010, 0, 2, 4],
  [15993, 5, -3, 4],
  [16010, 2, -6, 4],
  [15996, 4, 5, 4],
  [16011, -3, -4, 4],
  [16005, 1, -2, 4],
  [16011, 0, -4, 4],
  [15998, 3, 5, 4],
  [16011, 1, -3, 4],
  [16005, 2, 6, 4],
  [16017, -5, 5, 4],
  [16008, 2, 3, 4],
  [16011, -3, 4, 4],
  [16008, 0, 3, 4],
  [16010, 2, 2, 4],
  [16010, -1, 2, 4],
  [16011, 2, -3, 4],
  [16015, -4, -4, 4],
  [16005, 2, -2, 4],
  [16010, -2, -6, 4],
  [16008, 0, -5, 4],
  [16010, -2, 2, 4],
  [16011, 4, 4, 4],
  [16013, -3, -5, 4],
  [15997, 4, 3, 4],
  [16008, -1, 3, 4],
  [16005, 0, -2, 4],
  [15999, 3, -5, 4],
  [16011, 0, 5, 4],
  [16011, 0, -3, 4],
  [16005, 1, 6, 4],
  [15993, 5, 5, 4],
  [15999, 3, 3, 4],
  [16011, 0, 4, 4],
  [16011, 2, -4, 4],
  [16005, 0, 6, 4],
  [16010, 1, -6, 4],
  [16008, 2, -5, 4],
  [16011, -2, -3, 4],
  [15995, 5, -5, 4],
  [16015, -4, 4, 4],
  [16011, 1, 4, 4],
  [16021, -6, -4, 4],
  [16005, -2, 6, 4],
  [16012, -3, 5, 4],
  [16008, 1, -5, 4],
  [16013, -3, 3, 4],
  [16011, 2, 4, 4],
  [16016, -4, 3, 4],
  [15990, 6, 4, 4],
  [16020, -5, 3, 4],
  [15995, 5, 3, 4],
  [16011, -1, 5, 4],
  [16011, -2, 5, 4],
  [16008, -1, -5, 4],
  [15990, 6, -4, 4],
  [5367, 3, 0, 4],
  [2462, -1, 2, 17],
  [4014, 1, 1, 17],
  [4014, 1, 2, 12],
  [4014, 1, 1, 10],
  [16933, 1, 2, 17],
  [15991, 5, 5, 4],
  [19341, 0, 2, 12],
  [16035, -2, -1, 9],
  [16011, -1, 4, 4],
  [4014, -1, 1, 12],
  [4334, 4, 4, 7],
  [4014, -1, 2, 12],
  [16019, -5, 4, 4],
  [16036, 2, 1, 9],
  [16011, 1, -1, 9],
  [16011, 1, 0, 9],
  [16035, -2, 0, 9],
  [30715, -1, 3, 5],
  [30715, 0, 3, 5],
  [16036, 2, -1, 9],
  [16036, 2, 0, 9],
  [16011, -1, -1, 9],
  [16011, -1, 0, 9],
  [16036, 2, 2, 9],
  [16011, -1, 1, 9],
  [4335, 2, 4, 7],
  [16011, -1, 2, 9],
  [16011, 0, -1, 9],
  [16011, 0, 0, 9],
  [16011, 0, 1, 9],
  [7846, 3, -1, 0],
  [6941, 3, 2, 35],
  [16011, 0, 2, 9],
  [16011, 1, 2, 9],
  [6942, 1, 2, 24],
  [30715, -2, 3, 5],
  [7846, 3, 2, 0],
  [16035, -2, 1, 9],
  [16011, 1, 1, 9],
  [30715, 2, 3, 5],
  [4335, -3, 5, 7],
  [30715, 1, 3, 5],
  [16010, -1, 2, 7],
  [16035, -2, 2, 9],
  [16005, -1, 6, 4],
  [16011, 5, 4, 8],
  [16933, 0, -2, 17],
  [4335, 4, -4, 7],
  [30717, -2, -3, 5],
  [15991, 5, -3, 4],
  [30717, -1, -3, 5],
  [30717, 0, -3, 5],
  [16035, -2, -2, 9],
  [30717, 2, -3, 5],
  [4334, -2, -4, 7],
  [16019, -5, -4, 4],
  [4335, 3, -4, 7],
  [30717, 1, -3, 5],
  [16011, 1, -2, 9],
  [16036, 2, -2, 9],
  [4014, 0, -2, 12],
  [16011, -1, -2, 9],
  [16011, 0, -2, 9],
  [16011, -1, -4, 4],
  [16010, -1, -6, 4],
  [16005, -1, -2, 7],
  [16011, 5, -4, 8],
  // Its two lamps, alight.
  [2572, 0, 2, 37],
  [2567, 2, 0, 37],
];

// ---- the Black Market's rewards ---------------------------------------------------------------

/**
 * When a reward came: Rising Tide's months (Publish 104, from March 2019, a
 * month's apart), and the "Pirates Life" additions of Publish 110 (March
 * 2021), in three.
 */
export type RewardBatch =
  | 'month 1'
  | 'month 2'
  | 'month 3'
  | 'month 4'
  | 'pirates life 1'
  | 'pirates life 2'
  | 'pirates life 3';

export interface Reward {
  /** How it is asked for: by staff, the API and the window's button. */
  key: string;
  /** The kind made. */
  kind: string;
  /** Its price in doubloons, as the Black Market Merchant's page has it. */
  cost: number;
  /** Shown in the window: its look and colour, and its words. */
  graphic: number;
  hue?: number;
  cliloc?: number;
  name: string;
  batch: RewardBatch;
  /** A reward title deed's title, by the client's words. */
  title?: number;
}

/** The titles' words: Rising Tide's four, and Publish 110's four. */
export const TITLES: Readonly<Record<string, number>> = {
  'powder monkey': 1158948,
  botswain: 1158949,
  'sailing master': 1158950,
  quartermaster: 1158951,
  landlubber: 1159576,
  'sea wasp': 1159577,
  'first mate': 1159578,
  'pirate lord': 1159579,
};

const title = (name: string, cost: number, batch: RewardBatch): Reward => ({
  key: `${name} title`,
  kind: 'rising tide title deed',
  cost,
  graphic: 0x14ef,
  name: `${name.replace(/\b\w/g, (c) => c.toUpperCase())} title deed`,
  batch,
  title: TITLES[name]!,
});

/** Every reward, by when it came, at its price in doubloons. */
export const REWARDS: readonly Reward[] = [
  // Rising Tide's beginning.
  title('powder monkey', 10000, 'month 1'),
  {
    key: 'wood carving',
    kind: 'decorative wood carving',
    cost: 15000,
    graphic: 0x4c26,
    hue: 2968,
    cliloc: 1158943,
    name: "Wood Carving of [Ship's Name]",
    batch: 'month 1',
  },
  {
    key: 'shoulder parrot',
    kind: 'shoulder parrot',
    cost: 100000,
    graphic: 0xa2ca,
    cliloc: 1158928,
    name: 'Shoulder Parrot',
    batch: 'month 1',
  },
  // The second month.
  title('botswain', 15000, 'month 2'),
  {
    key: 'blundercannon',
    kind: 'blundercannon deed',
    cost: 25000,
    graphic: 0x14f2,
    hue: 1126,
    cliloc: 1158942,
    name: 'Blundercannon',
    batch: 'month 2',
  },
  {
    key: 'dragon cannon',
    kind: 'decorative dragon cannon deed',
    cost: 120000,
    graphic: 0x14ef,
    cliloc: 1158926,
    name: 'Decorative Dragon Cannon',
    batch: 'month 2',
  },
  // The third.
  title('sailing master', 20000, 'month 3'),
  {
    key: 'mysterious statue',
    kind: 'mysterious statue',
    cost: 35000,
    graphic: 0xa2c6,
    cliloc: 1158935,
    name: 'Mysterious Statue',
    batch: 'month 3',
  },
  {
    key: 'triton',
    kind: 'triton statue',
    cost: 140000,
    graphic: 0xa2d8,
    hue: 2713,
    cliloc: 1158929,
    name: 'Triton',
    batch: 'month 3',
  },
  // The fourth.
  title('quartermaster', 25000, 'month 4'),
  {
    key: 'pirate wall map',
    kind: 'pirate wall map',
    cost: 45000,
    graphic: 0xa2c8,
    cliloc: 1158938,
    name: 'Pirate Wall Map',
    batch: 'month 4',
  },
  {
    key: 'spiked whip of plundering',
    kind: 'spiked whip of plundering',
    cost: 180000,
    graphic: 0xa292,
    cliloc: 1158925,
    name: 'Spiked Whip of Plundering',
    batch: 'month 4',
  },
  {
    key: 'bladed whip of plundering',
    kind: 'bladed whip of plundering',
    cost: 180000,
    graphic: 0xa28b,
    cliloc: 1158924,
    name: 'Bladed Whip of Plundering',
    batch: 'month 4',
  },
  {
    key: 'barbed whip of plundering',
    kind: 'barbed whip of plundering',
    cost: 180000,
    graphic: 0xa289,
    cliloc: 1158923,
    name: 'Barbed Whip of Plundering',
    batch: 'month 4',
  },
  // Publish 110's "Pirates Life", first.
  {
    key: 'fellowship medallion',
    kind: 'fellowship medallion',
    cost: 10000,
    graphic: 0xa429,
    cliloc: 1159248,
    name: 'Fellowship Medallion',
    batch: 'pirates life 1',
  },
  {
    key: 'gargish fellowship medallion',
    kind: 'gargish fellowship medallion',
    cost: 10000,
    graphic: 0xa42a,
    cliloc: 1159248,
    name: 'Gargish Fellowship Medallion',
    batch: 'pirates life 1',
  },
  {
    key: 'pirate chest',
    kind: 'pirate chest',
    cost: 180000,
    graphic: 0xa639,
    cliloc: 1159571,
    name: 'Pirate Chest',
    batch: 'pirates life 1',
  },
  {
    key: 'peculiar coconut',
    kind: 'peculiar coconut',
    cost: 75000,
    graphic: 0xa73e,
    cliloc: 1159572,
    name: 'Peculiar Coconut',
    batch: 'pirates life 1',
  },
  title('landlubber', 30000, 'pirates life 1'),
  title('sea wasp', 50000, 'pirates life 1'),
  {
    key: 'hooks treasure map',
    kind: 'hooks treasure map',
    cost: 150000,
    graphic: 0x14ed,
    hue: 2721,
    cliloc: 1159641,
    name: "Hook's Treasure Map",
    batch: 'pirates life 1',
  },
  // Second.
  ...(
    [
      ['orchid', 0xa648],
      ['orchid (two)', 0xa647],
      ['orchid (three)', 0xa646],
    ] as const
  ).map(([key, graphic], i): Reward => ({
    key,
    kind: `orchid ${i + 1}`,
    cost: 15000,
    graphic,
    cliloc: 1159575,
    name: 'Orchid',
    batch: 'pirates life 2',
  })),
  title('first mate', 150000, 'pirates life 2'),
  // Third.
  {
    key: 'pirate shield recipe',
    kind: 'recipe scroll',
    cost: 50000,
    graphic: 0x2831,
    cliloc: 1159585,
    name: 'Pirate Shield recipe',
    batch: 'pirates life 3',
  },
  {
    key: 'hooks shield',
    kind: 'hooks shield',
    cost: 200000,
    graphic: 0xa649,
    cliloc: 1159584,
    name: "Hook's Shield",
    batch: 'pirates life 3',
  },
  title('pirate lord', 300000, 'pirates life 3'),
];

/** The Pirate Shield's recipe scroll's number. */
export const PIRATE_SHIELD_RECIPE = 172;

/**
 * The famous ships a wood carving may be named after, where no ship of the
 * shard's has a name ("Named with a random famous ship, or if yer lucky -
 * named after you!").
 */
export const SHIP_NAMES = [
  'Adventure Galley',
  "Queen Anne's Revenge",
  'Fancy',
  'Whydah',
  'Royal Fortune',
  'The Black Pearl',
  'Satisfaction',
  'The Golden Fleece',
  "Bachelor's Delight",
  'The Revenge',
  'The Flying Dragon',
  'The Gabriel',
  "Privateer's Death",
  'Kiss of Death',
  "Devil's Doom",
  'Monkeebutt',
  'Mourning Star',
  'Cursed Sea-Dog',
  'The Howling Lusty Wench',
  'Scourge of the Seven Seas',
  "Neptune's Plague",
  "Sea's Hellish Plague",
  'The Salty Bastard',
] as const;

/** The orchids' colours: eight common, and one time in seven or so (15 in 100) one of eight rare. */
export const ORCHID_HUES = [0, 2, 12, 17, 38, 43, 52, 67] as const;
export const RARE_ORCHID_HUES = [1100, 1153, 1173, 1918, 1289, 2735, 2736, 2753] as const;
export const RARE_ORCHID_CHANCE = 0.15;
/** The palm trees a peculiar coconut grows into, locked down and used. */
export const PALM_TREES = [0xa63f, 0xa640, 0xa641, 0xa642, 0xa643, 0xa644] as const;
