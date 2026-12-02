import type { Season } from '../seasonal-events/_data.ts';

/**
 * What the Treasures of Kotl City are made of (index.ts runs them,
 * game/features/kotl-city/items.ts makes their things): where the city's ways in and
 * fixtures stand in the Valley of Eodon, on Ter Mur, the rewards and what
 * each costs, the journals, the battle simulation's numbers, and the sum for
 * the chance of an Artifact of the Kotl.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export const TER_MUR = 5;

type Rect = readonly [x: number, y: number, width: number, height: number];
const inside = (r: Rect, x: number, y: number): boolean =>
  x >= r[0] && y >= r[1] && x < r[0] + r[2] && y < r[1] + r[3];

/** Kotl City, below the pyramid between the Barako's and the Urali's villages (the content folder's KotlCity region). */
export const KOTL_CITY: Rect = [435, 2270, 240, 220];
export const inKotlCity = (map: number, x: number, y: number): boolean =>
  map === TER_MUR && inside(KOTL_CITY, x, y);

const at = (x: number, y: number, z: number) => ({ map: TER_MUR, x, y, z }) as const;
export type At = ReturnType<typeof at>;

/** Hal the Researcher, at the way in, on the road between the Barako and the Urali. */
export const HAL = at(489, 1606, 40);

/**
 * The city's ways in and out, each a tile and where it leads: from the road
 * (492-493, 1613-1614) down to the city's gate and back; from the city's far
 * end back to its gate; from beyond the rock barrier down to the power cores'
 * room; and from the city's centre to its southern halls.
 */
export const PADS: readonly { readonly from: At; readonly to: At }[] = [
  ...(
    [
      [492, 1613, 542, 2478],
      [493, 1613, 543, 2478],
      [492, 1614, 542, 2479],
      [493, 1614, 543, 2479],
    ] as const
  ).flatMap(([x, y, tx, ty]) => [
    { from: at(x, y, 40), to: at(tx, ty, 0) },
    { from: at(tx, ty, 0), to: at(x, y, 40) },
  ]),
  { from: at(643, 2307, 0), to: at(542, 2478, 0) },
  { from: at(644, 2307, 0), to: at(543, 2478, 0) },
  { from: at(643, 2308, 0), to: at(542, 2479, 0) },
  // The reference server mended this one's height later: to 2, not 0.
  { from: at(644, 2308, 0), to: at(543, 2479, 2) },
  { from: at(638, 2399, 0), to: at(631, 2423, -20) },
  { from: at(639, 2399, 0), to: at(632, 2423, -20) },
  { from: at(638, 2400, 0), to: at(631, 2424, -20) },
  { from: at(639, 2400, 0), to: at(632, 2424, -20) },
  { from: at(543, 2303, 0), to: at(575, 2463, 0) },
  { from: at(544, 2303, 0), to: at(576, 2463, 0) },
  { from: at(543, 2304, 0), to: at(575, 2464, 0) },
  { from: at(544, 2304, 0), to: at(576, 2464, 0) },
];

/** The ten switches of the city's circuit, side by side from here eastward, each lit (0x9CDE) until it is thrown (0x9D0B). */
export const PUZZLE = at(595, 2289, 8);
export const SWITCHES = 10;
export const SWITCH_LIT = 0x9cde,
  SWITCH_THROWN = 0x9d0b;
/** How many switches a circuit asks, in a random order of its own. */
export const CIRCUIT = [5, 10] as const;
/** What a wrong switch does: 100 to 150 of energy. */
export const SHOCK = [100, 150] as const;
/** How long the Time Room's door stays unsealed once the circuit is done. */
export const DOOR_OPEN_MINUTES = 5;
/** The door to the Time Room: a metal door, east, turning clockwise (shut 0x67B), coloured 2591. */
export const DOOR = at(610, 2319, 0);
export const DOOR_GRAPHIC = 0x67b;
export const KOTL_HUE = 2591;

/** The Wheels of Time, in the Time Room: set in motion, they lower the rock barrier for two hours. */
export const WHEELS = at(607, 2323, 0);
export const WHEELS_HOURS = 2;
/** The rock barrier, before the energy tiles: each piece's look and where it stands from its centre. */
export const BARRIER = at(584, 2399, 0);
export const BARRIER_SINK = 50;
export const BARRIER_PIECES: readonly (readonly [
  graphic: number,
  dx: number,
  dy: number,
  dz: number,
])[] = [
  [6270, -1, 3, 0],
  [6270, -3, 4, 0],
  [6270, -3, 2, 0],
  [4943, -3, 1, 0],
  [4944, -2, 1, 0],
  [4954, 0, 1, 0],
  [3117, 1, 4, 0],
  [18129, 0, 5, 0],
  [4958, -1, 2, 0],
  [4957, -1, 3, 0],
  [4956, -2, 4, 1],
  [17864, 0, 6, 0],
  [18116, 0, 2, 0],
  [18129, 0, 3, 0],
  [4954, -1, 1, 0],
  [4954, -2, 6, 0],
  [4955, -2, 5, 0],
  [17850, 0, 7, 0],
  [6270, -3, -3, 0],
  [4945, -2, 0, 0],
  [4954, -2, -4, 0],
  [4955, -2, -5, 0],
  [4955, 0, 0, 0],
  [3117, 1, -7, 0],
  [3117, -1, -1, 0],
  [18129, 0, -5, 0],
  [4949, -1, -4, 0],
  [4955, -1, 0, 0],
  [17864, 0, -6, 0],
  [4952, -1, -2, 0],
  [17850, 0, -7, 0],
  [4953, -1, -3, 0],
  [4950, -1, -5, 0],
  [18111, 0, -4, 0],
  [4951, -2, -1, 0],
  [18116, 0, -2, 0],
  [4948, -1, -7, 0],
  [4947, -1, -6, 0],
  [18129, 0, -1, 0],
  [4962, -2, 7, 0],
];
/** What keeps the corridor beyond the barrier out of sight: blockers of sight, unseen, along x 583. */
export const SIGHT_BLOCKERS: readonly At[] = Array.from({ length: 15 }, (_, i) =>
  at(583, 2392 + i, 0),
);
export const SIGHT_BLOCKER = 0x21a2;

/** The five rows of energy tiles beyond the barrier, each thirteen long southward; one tile of each is safe, chosen again every two hours. */
export const TILE_ROWS: readonly At[] = [592, 600, 608, 616, 624].map((x) => at(x, 2393, 0));
export const TILES_PER_ROW = 13;
export const ENERGY_TILE = 0x9b3a;
export const TILES_SHUFFLE_HOURS = 2;

/** The eight power core docking stations, in the room below the tiles: all eight powered begin the battle simulation. */
export const STATIONS: readonly At[] = [
  at(623, 2447, -20),
  at(639, 2447, -20),
  at(647, 2455, -20),
  at(647, 2463, -20),
  at(639, 2471, -20),
  at(615, 2455, -20),
  at(615, 2463, -20),
  at(623, 2471, -20),
];
/** A station's pieces, each its look, where it stands from the station, its height, and its name in the client's words where it has one. */
export const STATION_PIECES: readonly (readonly [
  graphic: number,
  dx: number,
  dy: number,
  dz: number,
  cliloc?: number,
])[] = [
  [40157, 0, 0, 36, 1124171],
  [40157, 1, 0, 36, 1124171],
  [40157, 0, 1, 36, 1124171],
  [40157, 1, 1, 36, 1124171],
  [40146, 0, 0, 11, 1157023],
  [40173, 1, -1, 0],
  [40173, 2, 0, 0],
  [40174, 0, 2, 0],
  [39736, 1, 0, 11],
  [39728, 0, 1, 11],
  [39734, 1, 1, 11],
  [39730, 0, 0, 11],
  [39714, -1, -1, 0],
  [39713, -1, 1, 0],
  [39713, -1, 0, 0],
  [39712, 0, -1, 0],
  [39712, 1, -1, 0],
  [39713, 1, 0, 0],
  [39712, 0, 1, 0],
  [39711, 1, 1, 0],
];
/** The pieces left uncoloured: the tops and the floor beside the station (0x9CE5). */
export const STATION_PLAIN = new Set([40157, 0x9ce5]);
export const STATION_FLOOR: readonly [graphic: number, dx: number, dy: number] = [0x9ce5, -1, 2];
/** A station's two docks, where a power core is set: their look and where they stand from the station. */
export const DOCK = 16421;
export const DOCKS: readonly (readonly [dx: number, dy: number, dz: number])[] = [
  [1, 1, 11],
  [0, 1, 11],
];
/** What a powered station's pieces become, and back when it is spent. */
export const POWERED: ReadonlyMap<number, number> = new Map([
  [40146, 40147],
  [40173, 40142],
  [40174, 40169],
]);

/** The battle simulation, at the city's centre: who fights in it, where, and its numbers. */
export const SIMULATION = {
  /** Where its warriors appear. */
  bounds: [500, 2272, 87, 71] as Rect,
  home: at(544, 2303, 0),
  homeRange: 30,
  /** Its waves past the first, and how long it may run at most. */
  levels: 7,
  minutes: 60,
  /** How many fight at once at a level, and how many must fall to end it. */
  spawnAt: (level: number): number => 10 + level * 2,
  killsAt: (level: number): number => 20 + level * 2,
  /** How long, in seconds, before one more comes. */
  delay: [2, 25] as const,
  /** A kill in it counts four times its fame toward an artifact. */
  fameTimes: 4,
} as const;

/** The regal chests, hidden about the city (one of them of the other look, 0x4D0D). */
export const CHESTS: readonly { readonly at: At; readonly graphic: number }[] = [
  { at: at(484, 2289, 0), graphic: 0x4d0c },
  { at: at(483, 2305, 0), graphic: 0x4d0c },
  { at: at(485, 2321, 0), graphic: 0x4d0c },
  { at: at(497, 2289, 0), graphic: 0x4d0c },
  { at: at(499, 2305, 0), graphic: 0x4d0c },
  { at: at(500, 2321, 0), graphic: 0x4d0c },
  { at: at(634, 2321, 0), graphic: 0x4d0c },
  { at: at(633, 2292, 0), graphic: 0x4d0d },
  { at: at(649, 2289, 0), graphic: 0x4d0c },
  { at: at(649, 2321, 0), graphic: 0x4d0c },
];
/**
 * What a regal chest holds, laid again ten to fifteen minutes after it is
 * opened: 6 to 12 gems, 800 to 1,100 gold, and by chance a stasis chamber
 * power core, a card of Semidar (one of its five of this era), an
 * inoperative automaton head, an Artifact of the Kotl (while the event
 * runs) and one of the journals. Locked (80 to 89, hard to 90), trapped
 * (100), and hidden: Detecting Hidden of 80 finds one, and one of 80 or more
 * passing within four tiles may notice it.
 */
export const CHEST_FILL = {
  gems: [6, 12] as const,
  gold: [800, 1100] as const,
  core: 0.1,
  card: 0.1,
  head: 0.25,
  artifact: 0.1,
  journal: 0.25,
  refill: [10, 15] as const,
  lock: 90,
  trap: 100,
  reveal: 80,
} as const;

/** Dr. Spector's journals and the histories of the Great Work, found in the regal chests: each its kind, title and words (the client's). */
export const JOURNALS: readonly {
  readonly kind: string;
  readonly title: number;
  readonly body: number;
}[] = [
  { kind: 'journal of dr spector i', title: 1157034, body: 1157036 },
  { kind: 'journal of dr spector ii', title: 1157035, body: 1157037 },
  { kind: 'journal of dr spector iii', title: 1157052, body: 1157054 },
  { kind: 'journal of dr spector iv', title: 1157053, body: 1157055 },
  { kind: 'history of the great work i', title: 1157056, body: 1157060 },
  { kind: 'history of the great work ii', title: 1157057, body: 1157061 },
  { kind: 'history of the great work iii', title: 1157058, body: 1157062 },
  { kind: 'history of the great work iv', title: 1157059, body: 1157063 },
];

/** The automaton statues' places: each spot, how many statues it keeps within five tiles, and how long before one gone is replaced. */
export const STATUE_POINTS: readonly { readonly at: At; readonly count: number }[] = [
  { at: at(587, 2289, 0), count: 4 },
  { at: at(491, 2299, 0), count: 5 },
  { at: at(643, 2300, 0), count: 8 },
];
export const STATUE_RANGE = 5;
export const STATUE_DELAY = [60, 120] as const;
/** A statue wakes, half the time, as a player comes within five tiles. */
export const STATUE_WAKE = { range: 5, chance: 0.5 } as const;

/** An Artifact of the Kotl: its name ("~1_ITEM~ of the Kotl"), its colour, and the least budget it is made of. */
export const KOTL_ARTIFACT = { cliloc: 1156900, hue: 2591, leastBudget: 100 } as const;

/** The count toward an artifact a kill adds: half its fame (four times that in the simulation), more by the square root of the slayer's luck in a hundred. */
export const countGain = (fame: number, luck: number, simulated: boolean): number =>
  Math.trunc(
    Math.trunc(fame / 2) *
      (simulated ? SIMULATION.fameTimes : 1) *
      (1 + Math.sqrt(Math.max(0, luck)) / 100),
  );
/** The chance of an Artifact of the Kotl, by the count: under a tenth of a per cent at first. */
export const artifactChance = (count: number): number =>
  0.000863316841 * Math.pow(10, 0.00000425531915 * count);

/** A budget for an artifact found in a regal chest, as a treasure chest's: mostly 100 to 600, rarely up to 1,300. */
export function chestBudget(roll: number, pick: number): number {
  const [min, max] =
    roll < 0.02
      ? [500, 1300]
      : roll < 0.05
        ? [400, 1100]
        : roll < 0.25
          ? [350, 900]
          : roll < 0.5
            ? [250, 800]
            : [100, 600];
  return min + Math.floor(pick * (max - min + 1));
}

/**
 * The season the reference server gives the event: from 1 October, sixty
 * days. The event first ran from Publish 94 (10 August 2016) until Publish 95
 * (17 November 2016) turned its artifacts off, "a seasonal event" that
 * "will return next Halloween".
 */
export const KOTL_SEASON: Season = { from: [10, 1], days: 60 };

/** The title deeds' titles. */
export const TITLES = [1156987, 1156986, 1156985] as const;

/** The six tribal banners: each tribe's banner facing west, and north (one less). */
export const BANNERS: readonly { readonly tribe: string; readonly west: number }[] = [
  { tribe: 'Urali', west: 0x9d5e },
  { tribe: 'Barrab', west: 0x9d5c },
  { tribe: 'Sakkhra', west: 0x9d5a },
  { tribe: 'Barako', west: 0x9d58 },
  { tribe: 'Kurak', west: 0x9d56 },
  { tribe: 'Jukari', west: 0x9d54 },
];
/** A banner's name in the client's words, by its look. */
export const bannerCliloc = (graphic: number): number => graphic + 1084024;

/** One of Hal's rewards: what it is made as, how it looks in his window, and its cost in points. */
export interface KotlReward {
  readonly key: string;
  readonly kind: string;
  readonly graphic: number;
  readonly hue: number;
  readonly cliloc: number;
  readonly cost: number;
  /** A recipe scroll's recipe. */
  readonly recipe?: number;
  /** A title deed's title. */
  readonly title?: number;
  /** A banner's look. */
  readonly banner?: number;
}
export const REWARDS: readonly KotlReward[] = [
  {
    key: 'skeletal hangman',
    kind: 'skeletal hangman deed',
    graphic: 0x14ef,
    hue: 0,
    cliloc: 1156982,
    cost: 10,
  },
  {
    key: 'kotl sacrificial altar',
    kind: 'kotl sacrificial altar deed',
    graphic: 0x14ef,
    hue: 0,
    cliloc: 1124311,
    cost: 10,
  },
  {
    key: 'blackrock moonstone',
    kind: 'blackrock moonstone',
    graphic: 0x9caa,
    hue: 1175,
    cliloc: 1156993,
    cost: 10,
  },
  {
    key: 'recipe 170',
    kind: 'recipe scroll',
    graphic: 0x2831,
    hue: 0,
    cliloc: 1156995,
    cost: 10,
    recipe: 170,
  },
  {
    key: 'recipe 457',
    kind: 'recipe scroll',
    graphic: 0x2831,
    hue: 0,
    cliloc: 1156996,
    cost: 10,
    recipe: 457,
  },
  {
    key: 'recipe 458',
    kind: 'recipe scroll',
    graphic: 0x2831,
    hue: 0,
    cliloc: 1157016,
    cost: 10,
    recipe: 458,
  },
  {
    key: 'automaton actuator',
    kind: 'automaton actuator',
    graphic: 0x9ce9,
    hue: 0,
    cliloc: 1156997,
    cost: 5,
  },
  ...TITLES.map((title): KotlReward => ({
    key: `title ${title}`,
    kind: 'kotl reward title deed',
    graphic: 0x14ef,
    hue: 0,
    cliloc: title,
    cost: 10,
    title,
  })),
  ...BANNERS.map(({ tribe, west }): KotlReward => ({
    key: `${tribe.toLowerCase()} banner`,
    kind: 'tribal banner',
    graphic: west,
    hue: 0,
    cliloc: bannerCliloc(west),
    cost: 20,
    banner: west - 1,
  })),
  {
    key: 'katalkotls ring',
    kind: 'katalkotls ring',
    graphic: 0x1f09,
    hue: 2591,
    cliloc: 1156989,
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

/** The skills Katalkotl's Ring's third bonus may be given to, +20. */
export const RING_SKILLS = [
  'Necromancy',
  'Magery',
  'Bushido',
  'Chivalry',
  'Ninjitsu',
  'Mysticism',
] as const;
export const RING_BONUS = 20;
