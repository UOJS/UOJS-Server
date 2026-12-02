/**
 * Shadowguard's places and numbers, from Time of Legends (Publish 90, 8
 * October 2015): the lobby on Ter Mur, its seventeen instances (thirteen
 * towers and four rooftops), where each encounter puts its people and its
 * things, the Orchard's virtues, the Fountain's canals and how they join,
 * and the Roof's four lieutenants (index.ts does what is done with
 * them).
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export const TER_MUR = 5;

export type Point = readonly [x: number, y: number, z: number];
export type Rect = readonly [x: number, y: number, width: number, height: number];

/** The encounters, in the crystal ball's order; the Roof needs the other five. */
export const ENCOUNTERS = ['bar', 'orchard', 'armory', 'fountain', 'belfry', 'roof'] as const;
export type EncounterType = (typeof ENCOUNTERS)[number];
export const TOWERS: readonly EncounterType[] = ENCOUNTERS.filter((one) => one !== 'roof');

/** Each encounter's name in the client's words (1156165 the Bar to 1156170 the Roof). */
export const ENCOUNTER_CLILOC: Readonly<Record<EncounterType, number>> = {
  bar: 1156165,
  orchard: 1156166,
  armory: 1156167,
  fountain: 1156168,
  belfry: 1156169,
  roof: 1156170,
};

/** The enchanting crystal ball at the lobby, where encounters are chosen (1156235). */
export const BALL: Point = [501, 2192, 50];
export const BALL_GRAPHIC = 0x468b;
/** Where those put out of an instance stand, by the lobby's ankh. */
export const KICK: Point = [505, 2192, 25];
/** The lobby, where a party waits while its encounter is prepared: x, y, width, height. */
export const LOBBY: Rect = [497, 2153, 50, 80];
/** The lobby's fittings: its red metal doors (two pairs) and its ankh. */
export const DOORS: readonly (readonly [x: number, y: number, z: number, graphic: number])[] = [
  // A metal door: the north-facing counter-clockwise leaf, and the south-facing clockwise one.
  [519, 2188, 25, 0x067f],
  [519, 2189, 25, 0x067d],
  [519, 2192, 25, 0x067f],
  [519, 2193, 25, 0x067d],
];
export const DOOR_HUE = 1779;
/** The ankh's two halves, facing west: its head, and its foot a tile south. */
export const ANKH: readonly Point[] = [
  [503, 2191, 25],
  [503, 2192, 25],
];
export const ANKH_GRAPHICS = [0x3, 0x2] as const;
/** The rooftops' centrepieces (19343), one on each of the four. */
export const ROOF_PIECE = 19343;

export interface Instance {
  readonly index: number;
  readonly roof: boolean;
  readonly bounds: Rect;
  readonly centre: Point;
}

const TOWER_BOUNDS: readonly Rect[] = [
  [70, 1990, 51, 51],
  [198, 1990, 51, 51],
  [326, 1990, 51, 51],
  [454, 1990, 51, 51],
  [134, 2054, 51, 51],
  [262, 2054, 51, 51],
  [390, 2054, 51, 51],
  [70, 2118, 51, 51],
  [198, 2118, 51, 51],
  [326, 2118, 51, 51],
  [134, 2182, 51, 51],
  [262, 2182, 51, 51],
  [390, 2182, 51, 51],
];
const ROOF_BOUNDS: readonly Rect[] = [
  [31, 2303, 64, 64],
  [127, 2303, 64, 64],
  [31, 2399, 64, 64],
  [127, 2399, 64, 64],
];

/** The seventeen instances: thirteen towers, any of which holds any of the five tower encounters, then the four rooftops. */
export const INSTANCES: readonly Instance[] = [
  ...TOWER_BOUNDS.map((bounds, index): Instance => ({
    index,
    roof: false,
    bounds,
    centre: [bounds[0] + 26, bounds[1] + 26, -20],
  })),
  ...ROOF_BOUNDS.map((bounds, i): Instance => ({
    index: TOWER_BOUNDS.length + i,
    roof: true,
    bounds,
    centre: [bounds[0] + 33, bounds[1] + 33, 0],
  })),
];

export const inRect = (r: Rect, spot: { x: number; y: number }): boolean =>
  spot.x >= r[0] && spot.y >= r[1] && spot.x < r[0] + r[2] && spot.y < r[1] + r[3];

/** The instance a spot on Ter Mur lies in, if any. */
export const instanceAt = (spot: { map?: number; x: number; y: number }): Instance | undefined =>
  (spot.map ?? TER_MUR) === TER_MUR ? INSTANCES.find((one) => inRect(one.bounds, spot)) : undefined;

export interface EncounterDef {
  /** Where its party arrives, from the instance's centre. */
  readonly start: Point;
  readonly points: readonly Point[];
  readonly rects: readonly Rect[];
}

/** Where each encounter puts things, from its instance's centre. */
export const DEFS: Readonly<Record<EncounterType, EncounterDef>> = {
  bar: {
    start: [0, 0, 0],
    // The pirates' tables, the first of each pair of rows.
    points: [
      [-16, 8, 0],
      [-16, 4, 0],
      [-16, -6, 0],
      [-16, -10, 0],
    ],
    // Where the bottles stand, the first of four rows of tables.
    rects: [
      [-15, -12, 1, 8],
      [-15, 2, 1, 8],
    ],
  },
  orchard: {
    start: [0, 0, 0],
    // The sixteen trees' places, in four groves.
    points: [
      [-10, -11, 0],
      [-18, -15, 0],
      [-11, -19, 0],
      [-17, -10, 0],
      [-21, 10, 0],
      [-17, 16, 0],
      [-13, 12, 0],
      [-11, 18, 0],
      [10, -20, 0],
      [10, -11, 0],
      [14, -15, 0],
      [17, -10, 0],
      [10, 10, 0],
      [9, 16, 0],
      [13, 16, 0],
      [15, 10, 0],
    ],
    rects: [],
  },
  armory: {
    start: [0, 0, 0],
    // The cursed suits of armour on their stands: the first fourteen face one way, the rest the other.
    points: [
      [5, -7, 0],
      [5, -9, 0],
      [5, -11, 0],
      [5, -13, 0],
      [5, -17, 0],
      [5, -19, 0],
      [5, -21, 0],
      [5, 16, 0],
      [5, 18, 0],
      [5, 11, 0],
      [5, 9, 0],
      [-23, -10, 0],
      [-20, -15, 0],
      [-16, -19, 0],
      [9, 5, 0],
      [11, 5, 0],
      [16, 5, 0],
      [18, 5, 0],
      [-21, 5, 0],
      [-19, 5, 0],
      [-17, 5, 0],
      [-12, 5, 0],
      [-10, 5, 0],
      [-8, 5, 0],
      [-23, 5, 0],
      [-18, -17, 0],
      [-10, -23, 0],
      [-13, -21, 0],
    ],
    // The four wings the ensorcelled armour walks.
    rects: [
      [-25, -24, 18, 18],
      [-25, 4, 18, 18],
      [4, 20, 18, 18],
      [4, -6, 18, 18],
    ],
  },
  fountain: {
    start: [11, 11, 0],
    // The four spigots: two facing south, two facing east.
    points: [
      [-6, 7, 0],
      [5, 7, 0],
      [7, 5, 0],
      [7, -6, 0],
    ],
    // The four courts the water elementals rise in, then where each of the two drains lies.
    rects: [
      [-24, 8, 45, 17],
      [-24, -25, 45, 16],
      [-25, -8, 16, 15],
      [8, -8, 16, 15],
      [12, -4, 2, 6],
      [-4, 12, 6, 2],
    ],
  },
  belfry: {
    start: [15, 1, 0],
    // The greater dragon's perch, and where a magic drake wing carries one up to it.
    points: [
      [0, 0, 22],
      [-5, -5, 22],
    ],
    // The east and west courts, where the drakes come when a bell is rung.
    rects: [
      [8, -9, 15, 15],
      [-24, -9, 15, 18],
    ],
  },
  roof: {
    start: [-8, -8, 0],
    // Minax's dais, where her lieutenants come.
    points: [[0, 0, 30]],
    rects: [],
  },
};

/** The Armory's braziers and their purifying flames, and the Belfry's feeding bells, from the centre. */
export const ARMORY_BRAZIERS: readonly Point[] = [
  [-4, 2, 0],
  [-4, -4, 0],
  [2, -4, 0],
];
export const BRAZIER_GRAPHIC = 3633;
export const BELLS: readonly Point[] = [
  [16, 6, 0],
  [16, -7, 0],
  [-20, -7, 0],
  [-20, 6, 0],
];
/** A feeding bell's pieces about its spot: [graphic, x, y]; the one rung is 19548. */
export const BELL_PIECES: readonly (readonly [number, number, number])[] = [
  [38955, 0, 0],
  [38951, 1, 0],
  [3892, 0, 0],
  [3892, 1, 0],
  [3893, 0, 1],
];
export const BELL_GRAPHIC = 19548;
/** The Orchard's withered bones, with the tattered book. */
export const BONES: Point = [-15, -11, 0];

// ---- the Orchard's virtues ----------------------------------------------------------------

/** The eight virtues and the dungeons of their opposites, in pairs: an apple of one destroys a tree of the other. */
export const VIRTUE_PAIRS: readonly (readonly [virtue: string, opposite: string])[] = [
  ['Honesty', 'Deceit'],
  ['Compassion', 'Despise'],
  ['Valor', 'Destard'],
  ['Justice', 'Wrong'],
  ['Sacrifice', 'Covetous'],
  ['Honor', 'Shame'],
  ['Spirituality', 'Hythloth'],
  ['Humility', 'Pride'],
];
export const opposes = (one: string, other: string): boolean =>
  VIRTUE_PAIRS.some(([a, b]) => (a === one && b === other) || (b === one && a === other));

// ---- the Fountain's canals ----------------------------------------------------------------

export type Side = 'north' | 'south' | 'east' | 'west';
export type Flow = 'ns' | 'ew' | 'nw' | 'ne' | 'sw' | 'se';

/**
 * The six pieces of canal, each by its graphic dry (one less is the same
 * filled) and the two sides it is open on. A corner piece is named for the
 * corner of a bend it sits in: the south-east one opens north and west.
 */
export const CANALS: Readonly<Record<Flow, { graphic: number; open: readonly [Side, Side] }>> = {
  ns: { graphic: 39911, open: ['north', 'south'] },
  se: { graphic: 39915, open: ['north', 'west'] },
  sw: { graphic: 39919, open: ['north', 'east'] },
  ew: { graphic: 39924, open: ['east', 'west'] },
  ne: { graphic: 39928, open: ['south', 'west'] },
  nw: { graphic: 39932, open: ['south', 'east'] },
};
export const FLOWS = Object.keys(CANALS) as Flow[];
export const flowOf = (graphic: number): Flow | undefined =>
  FLOWS.find((flow) => CANALS[flow].graphic === graphic || CANALS[flow].graphic - 1 === graphic);
export const STEP: Readonly<Record<Side, readonly [number, number]>> = {
  north: [0, -1],
  south: [0, 1],
  east: [1, 0],
  west: [-1, 0],
};
export const OPPOSITE: Readonly<Record<Side, Side>> = {
  north: 'south',
  south: 'north',
  east: 'west',
  west: 'east',
};

/** A spigot: dry, facing south (39922) or east (39909); running, 17294 and 17278. */
export const SPIGOTS = {
  south: { dry: 0x9bf2, running: 17294 },
  east: { dry: 0x9be5, running: 17278 },
} as const;
export const DRAIN_GRAPHIC = 0x9bff;
/** The grey of a dry canal or drain. */
export const DRY_HUE = 2500;

/**
 * The run of canal from a spigot to a drain, if water poured there would
 * reach one: the pieces in order, and the drain's place. `at(x, y)` says what
 * lies on a tile at the canals' height: a piece of canal by its flow, or the
 * drain. The first piece is the one the spigot faces, and must open towards
 * it; each next one must open back towards the last.
 */
export function flowPath(
  spigot: { x: number; y: number; facing: 'south' | 'east' },
  at: (x: number, y: number) => Flow | 'drain' | undefined,
): { pieces: { x: number; y: number }[]; drain: { x: number; y: number } } | undefined {
  const facing: Side = spigot.facing;
  const [dx, dy] = STEP[facing];
  const first = { x: spigot.x + dx, y: spigot.y + dy };
  const firstFlow = at(first.x, first.y);
  if (!firstFlow || firstFlow === 'drain' || !CANALS[firstFlow].open.includes(OPPOSITE[facing]))
    return undefined;
  const seen = new Set<string>();
  const walk = (
    x: number,
    y: number,
    from: Side,
    path: { x: number; y: number }[],
  ): { pieces: { x: number; y: number }[]; drain: { x: number; y: number } } | undefined => {
    const key = `${x},${y}`;
    if (seen.has(key)) return undefined;
    seen.add(key);
    const flow = at(x, y) as Flow;
    const here = [...path, { x, y }];
    for (const side of CANALS[flow].open) {
      if (side === from) continue;
      const [sx, sy] = STEP[side];
      const next = at(x + sx, y + sy);
      if (next === 'drain') return { pieces: here, drain: { x: x + sx, y: y + sy } };
      if (next && CANALS[next].open.includes(OPPOSITE[side])) {
        const found = walk(x + sx, y + sy, OPPOSITE[side], here);
        if (found) return found;
      }
    }
    return undefined;
  };
  return walk(first.x, first.y, OPPOSITE[facing], []);
}

// ---- the Roof ---------------------------------------------------------------------------

export interface Lieutenant {
  readonly kind: string;
  /** What Minax says as it comes. */
  readonly call: number;
  /** What it calls up to fight beside it. */
  readonly summons: readonly string[];
}

/** Minax's four lieutenants, who come one after another, in an order of chance. */
export const LIEUTENANTS: readonly Lieutenant[] = [
  { kind: 'anon', call: 1156259, summons: ['eldergazer', 'evilmage', 'wisp'] },
  { kind: 'virtuebane', call: 1156260, summons: ['minotaurcaptain', 'daemon', 'titan'] },
  { kind: 'ozymandias', call: 1156261, summons: ['lesserhiryu', 'eliteninja', 'tsukiwolf'] },
  {
    kind: 'juonar',
    call: 1156258,
    summons: ['skeletaldragon', 'lichlord', 'wailingbanshee', 'fleshgolem'],
  },
];
export const isLieutenant = (kind: string): boolean =>
  LIEUTENANTS.some((one) => one.kind === kind.replaceAll(' ', ''));
/** How many a lieutenant calls up at once: one of these at random. */
export const SUMMON_COUNTS = [1, 2, 2, 2, 3, 3, 4, 5] as const;

/** The reward title for besting the Roof: Destroyer of the Time Rift. */
export const ROOF_TITLE = 1156318;

/**
 * The artifacts the last of Minax's lieutenants may give: the sixteen of
 * Publish 90's list ("These artifacts are available as rewards from completing
 * Shadowguard"), Balakai's Shaman Staff in its gargoyle's make too (a wand),
 * and the Unstable Time Rift, a curio of the same years' words.
 */
export const ARTIFACT_DROPS: readonly string[] = [
  'anons boots',
  'anons spellbook',
  'balakais shaman staff',
  'enchantress cameo',
  'grugors shield',
  'wamaps bone earrings',
  'halawas hunting bow',
  'hawkwinds robe',
  'jumus sacred hide',
  'juonars grimoire',
  'lereis hunting spear',
  'unstable time rift',
  'minaxs sandals',
  'mocapotls obsidian sword',
  'ozymandias obi',
  'shantys waders',
  'totem of the tribe',
  'balakais shaman staff gargoyle',
];

/**
 * The chance for each who had a right to the last lieutenant's loot of an
 * artifact: one in five, and a fifteenth of their luck in five thousand more.
 */
export const artifactChance = (luck: number): number =>
  Math.min(1, (1000 + Math.max(0, luck) / 15) / 5000);

/**
 * The creatures of the Valley a Protection may be against, each by its kinds
 * and its name in the client's words: Wamap's Bone Earrings take forty in a
 * hundred off the harm of one of them, Grugor's Shield sixty.
 */
export const EODON_PROTECTIONS: readonly { kinds: readonly string[]; cliloc: number }[] = [
  { kinds: ['tribewarrior', 'tribeshaman', 'tribechieftan'], cliloc: 1156291 },
  { kinds: ['myrmidexlarvae'], cliloc: 1156276 },
  { kinds: ['silverbackgorilla'], cliloc: 1156292 },
  { kinds: ['infernus'], cliloc: 1156278 },
  { kinds: ['dimetrosaur'], cliloc: 1156279 },
  { kinds: ['allosaurus'], cliloc: 1156280 },
  { kinds: ['gallusaurus'], cliloc: 1156281 },
  { kinds: ['archaeosaurus'], cliloc: 1156282 },
  { kinds: ['najasaurus'], cliloc: 1156283 },
  { kinds: ['anchisaur'], cliloc: 1156284 },
  { kinds: ['dragonturtlehatchling'], cliloc: 1156285 },
  { kinds: ['wildtiger'], cliloc: 1156286 },
  { kinds: ['saurosaurus'], cliloc: 1156289 },
  { kinds: ['greaterphoenix'], cliloc: 1156293 },
  { kinds: ['dragonturtle'], cliloc: 1156238 },
  { kinds: ['myrmidexdrone'], cliloc: 1156134 },
  { kinds: ['myrmidexwarrior'], cliloc: 1156135 },
];

// ---- the clock --------------------------------------------------------------------------

/** Seconds a party waits in the lobby while its encounter is prepared. */
export const READY_SECONDS = 30;
/** A tower's time limit, and when the party is warned of its end. */
export const TOWER_SECONDS = 30 * 60;
export const WARNING_SECONDS = 5 * 60;
/** Bested, the seconds before those inside are put out: a tower's (Publish 90: "The exit time for Shadowguard Towers has been changed to 60 seconds"), and the Roof's ("...for the Shadowguard Finale has been changed to 3 minutes"). */
export const TOWER_EXIT_SECONDS = 60;
export const ROOF_EXIT_SECONDS = 3 * 60;
/** How long an instance freed is held for the party at the head of the queue. */
export const QUEUE_HOLD_SECONDS = 2 * 60;
/** The Fountain's cap on water elementals (Publish 92). */
export const MAX_ELEMENTALS = 30;
/** How many bottles of liquor stand in the Bar at once. */
export const BOTTLES = 10;

/** The lifespans of the encounters' things, in seconds. */
export const LIFESPANS: Readonly<Record<string, number>> = {
  'shadowguard bottle of liquor': 60,
  'shadowguard apple': 30,
  phylactery: 60,
  'shadowguard canal': 1800,
  'magic drake wing': 90,
};
