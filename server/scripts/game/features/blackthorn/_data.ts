/**
 * Castle Blackthorn's dungeon's numbers (Publish 85, 21 November 2013, with
 * Publish 84's invasions as Publish 85 sealed them inside the dungeon): its
 * places, the invasions' kinds and cities, the Minax artifacts' chance, and
 * the artifacts bearing the crest of Blackthorn the Agents of the Crown give
 * for them. The system is index.ts.
 */

export const FELUCCA = 0;
export const TRAMMEL = 1;

/** The dungeon, the same on Felucca and Trammel. */
export const DUNGEON = [6151, 2301, 413, 539] as const;
/** Castle Blackthorn on Trammel, where the Agent of the Crown stands: an event area. */
export const CASTLE: readonly (readonly [number, number, number, number])[] = [
  [1503, 1377, 79, 120],
  [1520, 1482, 6, 23],
  [1466, 1407, 40, 88],
];
/** Where a pet that cannot be stabled is sent out of the castle. */
export const STABLE_SPOTS: readonly (readonly [number, number, number])[] = [
  [1510, 1543, 25],
  [1516, 1542, 25],
  [1520, 1542, 25],
  [1525, 1542, 25],
];

export const inRect = (
  [rx, ry, rw, rh]: readonly [number, number, number, number],
  x: number,
  y: number,
): boolean => x >= rx && y >= ry && x < rx + rw && y < ry + rh;
export const inDungeon = (map: number, x: number, y: number): boolean =>
  (map === FELUCCA || map === TRAMMEL) && inRect(DUNGEON, x, y);
export const inCastle = (map: number, x: number, y: number): boolean =>
  map === TRAMMEL && CASTLE.some((rect) => inRect(rect, x, y));

/**
 * Felucca's way between the castle and the dungeon (Trammel's is the
 * world's teleporters'): five tiles at the dungeon's stairs up to the castle,
 * four back down, landing beside the stairs as Trammel's do, not on them.
 */
export const FELUCCA_STAIRS: readonly {
  readonly from: readonly [number, number, number];
  readonly to: readonly [number, number, number];
}[] = [
  { from: [6440, 2677, 20], to: [1517, 1417, 9] },
  { from: [6440, 2678, 20], to: [1517, 1418, 9] },
  { from: [6440, 2679, 20], to: [1517, 1419, 9] },
  { from: [6440, 2680, 20], to: [1517, 1420, 9] },
  { from: [6440, 2681, 20], to: [1517, 1420, 9] },
  { from: [1517, 1417, 9], to: [6432, 2677, 0] },
  { from: [1517, 1418, 9], to: [6432, 2678, 0] },
  { from: [1517, 1419, 9], to: [6432, 2679, 0] },
  { from: [1517, 1420, 9], to: [6432, 2680, 0] },
];

/** The dungeon's doors (metal, closed, by their look) and the blockers by the Britain zone's ledge, on each facet. */
export const DOORS: readonly (readonly [number, number, number, number])[] = [
  [0x679, 6409, 2695, 0],
  [0x67b, 6410, 2695, 0],
  [0x675, 6409, 2664, 0],
  [0x677, 6410, 2664, 0],
  [0x67d, 6394, 2680, 0],
  [0x67f, 6394, 2679, 0],
  [0x683, 6425, 2679, 0],
  [0x681, 6425, 2680, 0],
];
export const BLOCKER = 0x21a4;
export const BLOCKERS: readonly (readonly [number, number, number])[] = [
  [6435, 2425, -5],
  [6435, 2424, -5],
  [6435, 2423, -5],
  [6435, 2422, -5],
  [6435, 2421, -5],
  [6434, 2421, -5],
  [6433, 2421, -5],
  [6432, 2421, -5],
  [6442, 2425, -5],
  [6442, 2424, -5],
  [6442, 2423, -5],
  [6442, 2422, -5],
  [6442, 2421, -5],
  [6443, 2421, -5],
  [6444, 2421, -5],
  [6445, 2421, -5],
];

// ---- the Minax artifacts from the dungeon's creatures -------------------------------------------

/** Each kill in the dungeon adds half the creature's fame, more by luck, to its slayer's count. */
export const counterGain = (fame: number, luck: number): number =>
  Math.trunc(Math.trunc(fame / 2) * (1 + Math.sqrt(Math.max(0, luck)) / 100));
/** The chance of a Minax artifact on a kill, by the count: under a tenth of a per cent at first, certain at about 720,000. */
export const minaxChance = (count: number): number =>
  0.000863316841 * Math.pow(10, 0.00000425531915 * count);

/** What an artifact bearing the crest of Minax is called and coloured ("~1_ITEM~ bearing the crest of Minax"). */
export const MINAX = { cliloc: 1154507, hue: 1157 } as const;
export const BLACKTHORN_CREST = 1154548;
/** A Minax artifact's budget from a beacon or a captain. */
export const INVASION_BUDGET = [700, 800] as const;

// ---- the invasions -----------------------------------------------------------------------------

export interface InvasionKind {
  readonly key: string;
  /** Its words on an invader's tooltip (1154196 on). */
  readonly cliloc: number;
  readonly creatures: readonly string[];
}
export const INVASIONS: readonly InvasionKind[] = [
  ['dragons', ['dragon', 'drake', 'giantserpent', 'reptalon', 'hydra']],
  ['undead', ['lich', 'wraith', 'mummy', 'zombie', 'skeletalknight', 'boneknight']],
  [
    'elemental',
    [
      'mudelemental',
      'moltenearthelemental',
      'diseasedbloodelemental',
      'greaterairelemental',
      'greaterbloodelemental',
      'greaterearthelemental',
      'greaterwaterelemental',
      'shamegreaterpoisonelemental',
      'stoneelemental',
    ],
  ],
  ['daemon', ['daemon', 'succubus', 'imp', 'chaosdaemon', 'bonedemon']],
  ['orc', ['orc', 'orcbomber', 'orcishmage', 'orcishlord']],
  ['wildlings', ['swamptentacle', 'plaguebeast', 'bogling', 'feraltreefellow']],
  ['frost', ['iceelemental', 'snowelemental', 'icefiend', 'frosttroll', 'iceserpent']],
  ['arachnid', ['dreadspider', 'giantblackwidow', 'scorpion', 'terathanwarrior', 'wolfspider']],
  ['fey', ['satyr', 'centaur', 'cusidhe', 'wisp', 'mldryad']],
  ['nature', ['direwolf', 'giantrat', 'troglodyte', 'ragingrizzlybear', 'greatermongbat']],
].map(([key, creatures], i) => ({
  key: key as string,
  cliloc: 1154196 + i,
  creatures: creatures as string[],
}));

export interface InvadedCity {
  readonly key: string;
  readonly name: string;
  readonly zones: readonly (readonly [number, number, number, number])[];
  readonly beacon: readonly [number, number, number];
}
/** The loyalty cities, each a part of the dungeon now: where its invaders come and its beacon stands. */
export const CITIES: readonly InvadedCity[] = [
  {
    key: 'moonglow',
    name: 'Moonglow',
    zones: [
      [6314, 2571, 10, 5],
      [6288, 2535, 8, 15],
      [6322, 2527, 8, 8],
      [6302, 2524, 10, 5],
    ],
    beacon: [6317, 2555, 0],
  },
  {
    key: 'britain',
    name: 'Britain',
    zones: [
      [6296, 2464, 7, 7],
      [6332, 2473, 8, 10],
      [6320, 2508, 3, 8],
      [6287, 2494, 8, 8],
    ],
    beacon: [6316, 2477, 11],
  },
  {
    key: 'jhelom',
    name: 'Jhelom',
    zones: [
      [6450, 2465, 10, 8],
      [6418, 2497, 15, 5],
      [6417, 2469, 5, 10],
      [6432, 2507, 10, 5],
    ],
    beacon: [6448, 2492, 5],
  },
  {
    key: 'yew',
    name: 'Yew',
    zones: [
      [6314, 2397, 12, 5],
      [6317, 2440, 10, 10],
      [6286, 2432, 8, 8],
      [6289, 2405, 5, 5],
    ],
    beacon: [6305, 2423, 0],
  },
  {
    key: 'minoc',
    name: 'Minoc',
    zones: [
      [6309, 2339, 10, 5],
      [6290, 2367, 5, 10],
      [6304, 2378, 10, 5],
      [6323, 2344, 5, 10],
    ],
    beacon: [6307, 2362, 15],
  },
  {
    key: 'trinsic',
    name: 'Trinsic',
    zones: [
      [6356, 2371, 10, 10],
      [6354, 2344, 5, 10],
      [6366, 2344, 5, 7],
      [6386, 2355, 8, 8],
    ],
    beacon: [6402, 2368, 25],
  },
  {
    key: 'skara brae',
    name: 'Skara Brae',
    zones: [
      [6434, 2330, 10, 5],
      [6456, 2342, 5, 10],
      [6458, 2368, 15, 6],
      [6440, 2384, 10, 3],
      [6412, 2360, 12, 12],
    ],
    beacon: [6442, 2351, 0],
  },
  {
    key: 'new magincia',
    name: 'New Magincia',
    zones: [
      [6426, 2397, 10, 5],
      [6444, 2446, 10, 5],
      [6436, 2395, 5, 8],
      [6419, 2446, 10, 5],
    ],
    beacon: [6440, 2419, 26],
  },
  {
    key: 'vesper',
    name: 'Vesper',
    zones: [
      [6428, 2534, 10, 5],
      [6458, 2534, 5, 10],
      [6460, 2551, 5, 10],
      [6433, 2561, 6, 6],
    ],
    beacon: [6444, 2553, 0],
  },
];
/** One New Magincia zone lies on a ledge the map's heights do not tell: its invaders stand at -2. */
export const LEDGE_ZONE = { x: 6444, y: 2446, z: -2 } as const;

export const WAVE_GROUPS = 2;
export const GROUP_SIZE = [8, 10] as const;
export const INVADERS_PER_GROUP = 3;
/** The beacon's hit points (an easy damageable thing's: 100 and 2,000) and what it shrugs off. */
export const BEACON_HITS = 2100;
export const BEACON_RESISTS = { physical: 50, fire: 85, cold: 99, poison: 99, energy: 70 } as const;
/** The lighthouse, its lamp beside it, and its look once half broken. */
export const BEACON_GRAPHIC = 18212;
export const BEACON_LAMP = 18223;
export const BEACON_BROKEN = 39299;
/** Its rubble once destroyed: a graphic and where it lies from the beacon. */
export const BEACON_RUBBLE: readonly (readonly [number, number, number])[] = [
  [634, -2, 0],
  [633, -2, 1],
  [635, 2, -2],
  [632, 3, -2],
  [634, 2, 0],
  [633, 2, 1],
];
/** Who may hope for a Minax artifact from the beacon's rubble: within twelve tiles, having done a sixteenth of its health; one time in seven or so (15 in 100). */
export const BEACON_REWARD = { range: 12, share: 1 / 16, chance: 0.15 } as const;
export const RESTART_SECONDS = 120;

/** What an invader may be: its specialty, the skill it fights by. Bushido twice as likely. */
export const SPECIALTIES = [
  'Swordsmanship',
  'Fencing',
  'Mace Fighting',
  'Archery',
  'Magery',
  'Mysticism',
  'Spellweaving',
  'Bushido',
  'Bushido',
  'Ninjitsu',
  'Chivalry',
  'Necromancy',
  'Poisoning',
] as const;
export type Specialty = (typeof SPECIALTIES)[number];
/** Those that fight with spells (a mage's, a mystic's, an arcanist's, a necromancer's mind). */
export const CASTERS: ReadonlySet<string> = new Set([
  'Magery',
  'Mysticism',
  'Spellweaving',
  'Necromancy',
]);
/** Those that fight as warriors plain (a melee mind), of the rest. */
export const PLAIN_FIGHTERS: ReadonlySet<string> = new Set([
  'Swordsmanship',
  'Fencing',
  'Mace Fighting',
  'Archery',
  'Poisoning',
]);
/** An invader's damage by its mind: a plain warrior's, another fighter's, a caster's; a captain's above. */
export const INVADER_DAMAGE = {
  plain: [15, 28],
  fighter: [12, 22],
  caster: [8, 18],
} as const;
export const CAPTAIN_DAMAGE = {
  plain: [22, 30],
  fighter: [20, 28],
  caster: [10, 20],
} as const;

// ---- the Agents of the Crown's rewards -----------------------------------------------------------

/** A garment, hat or belt of a crest set: its kind's words, its look, and its own name where its look has none. */
export interface CrestPiece {
  readonly name: string;
  readonly graphic: number;
  readonly label?: number;
}
export interface CrestSet {
  /** The artifact it is a likeness of, by the key of its items. */
  readonly key: string;
  readonly cost: number;
  readonly hue: number;
  readonly properties: Readonly<Record<string, number>>;
  readonly skillBonuses?: Readonly<Record<string, number>>;
  /** Its resistances as the piece's own (what its look resists is replaced). */
  readonly baseResists?: Readonly<Record<string, number>>;
  readonly durability?: number;
  readonly pieces: readonly CrestPiece[];
}

const GARB: readonly CrestPiece[] = [
  { name: 'hooded robe', graphic: 0x2683 },
  { name: 'gargish fancy robe', graphic: 0x4002 },
  { name: 'gargish epaulette', graphic: 0x9986, label: 1123326 },
  { name: 'epaulette', graphic: 0x9985, label: 1123325 },
  { name: 'gargish robe', graphic: 0x4000 },
  { name: 'plain dress', graphic: 0x1f01 },
  { name: 'gilded dress', graphic: 0x230e },
  { name: 'fancy dress', graphic: 0x1f00 },
  { name: 'female kimono', graphic: 0x2783 },
  { name: 'male kimono', graphic: 0x2782 },
  { name: 'robe', graphic: 0x1f03 },
];
const HATS: readonly CrestPiece[] = [
  { name: 'bandana', graphic: 0x1540 },
  { name: 'bascinet', graphic: 0x140c },
  { name: 'circlet', graphic: 0x2b6e },
  { name: 'feathered hat', graphic: 0x171a },
  { name: 'gargish earrings', graphic: 0x4213 },
  { name: 'gargish glasses', graphic: 0x4644 },
  { name: 'jester hat', graphic: 0x171c },
  { name: 'norse helm', graphic: 0x140e },
  { name: 'plate helm', graphic: 0x1412 },
  { name: 'royal circlet', graphic: 0x2b6f },
  { name: 'skullcap', graphic: 0x1544 },
  { name: 'tricorne hat', graphic: 0x171b },
  { name: 'wizards hat', graphic: 0x1718 },
];
const BELTS: readonly CrestPiece[] = [
  { name: 'gargish half apron', graphic: 0x50d8 },
  { name: 'leather ninja belt', graphic: 0x2790 },
  { name: 'obi', graphic: 0x27a0 },
  { name: 'woodland belt', graphic: 0x2b68 },
];
const all = (n: number): Record<string, number> => ({
  physical: n,
  fire: n,
  cold: n,
  poison: n,
  energy: n,
});

export const CREST_SETS: readonly CrestSet[] = [
  {
    key: 'rune beetle carapace',
    cost: 25,
    hue: 1773,
    properties: {
      manaBonus: 10,
      regenMana: 3,
      lowerManaCost: 15,
      lowerRequirements: 100,
      mageArmour: 1,
    },
    baseResists: { physical: 5, fire: 4, cold: 14, poison: 3, energy: 14 },
    durability: 255,
    pieces: [
      { name: 'gargish stone chest', graphic: 0x0286 },
      { name: 'gargish platemail chest', graphic: 0x030a },
      { name: 'dragon breastplate', graphic: 0x2641 },
      { name: 'chainmail tunic', graphic: 0x13bf },
      { name: 'ringmail tunic', graphic: 0x13ec },
      { name: 'platemail tunic', graphic: 0x1415 },
    ],
  },
  {
    key: 'quiver of infinity',
    cost: 25,
    hue: 1766,
    properties: { defendChance: 5 },
    pieces: [
      { name: 'gargish cloth wing armor', graphic: 0x45a4 },
      { name: 'cloak', graphic: 0x1515 },
    ],
  },
  {
    key: 'shroud of the condemned',
    cost: 25,
    hue: 2075,
    properties: { hitsBonus: 3, intBonus: 5 },
    pieces: GARB,
  },
  {
    key: 'mystics garb',
    cost: 50,
    hue: 1306,
    properties: { lowerManaCost: 1, manaBonus: 5 },
    pieces: GARB,
  },
  {
    key: 'night eyes',
    cost: 50,
    hue: 1233,
    properties: { nightSight: 1, defendChance: 10, castRecovery: 3 },
    baseResists: all(10),
    durability: 255,
    pieces: HATS,
  },
  {
    key: 'mace and shield',
    cost: 50,
    hue: 66,
    properties: { hitLowerDefend: 30, strBonus: 10, dexBonus: 5 },
    baseResists: { ...all(10), physical: 25 },
    durability: 255,
    pieces: HATS,
  },
  {
    key: 'folded steel',
    cost: 50,
    hue: 1150,
    properties: { nightSight: 1, strBonus: 8, defendChance: 15 },
    baseResists: { ...all(10), physical: 20 },
    durability: 255,
    pieces: HATS,
  },
  {
    key: 'cloak of silence',
    cost: 75,
    hue: 2130,
    properties: {},
    skillBonuses: { Stealth: 10 },
    pieces: GARB,
  },
  {
    key: 'cloak of power',
    cost: 75,
    hue: 2107,
    properties: { strBonus: 2, dexBonus: 2, intBonus: 2 },
    pieces: GARB,
  },
  {
    key: 'cloak of life',
    cost: 75,
    hue: 132,
    properties: { hitsBonus: 3, regenHits: 1 },
    pieces: GARB,
  },
  {
    key: 'cloak of death',
    cost: 75,
    hue: 2019,
    properties: { hitChance: 3, defendChance: 3, spellDamage: 3 },
    pieces: GARB,
  },
  {
    key: 'conjurers garb',
    cost: 100,
    hue: 1194,
    properties: { regenMana: 2, defendChance: 5, luck: 140 },
    pieces: GARB,
  },
  {
    key: 'royal britannian',
    cost: 100,
    hue: 0xe8,
    properties: { intBonus: 5, regenMana: 2, lowerReagentCost: 10 },
    durability: 150,
    pieces: [
      { name: 'doublet', graphic: 0x1f7b },
      { name: 'gargish sash', graphic: 0x46b4 },
      { name: 'surcoat', graphic: 0x1ffd },
      { name: 'tunic', graphic: 0x1fa1 },
    ],
  },
  {
    key: 'tangle',
    cost: 100,
    hue: 2527,
    properties: { intBonus: 10, regenMana: 2, defendChance: 5 },
    pieces: BELTS,
  },
  {
    key: 'crimson cincture',
    cost: 100,
    hue: 1157,
    properties: { dexBonus: 5, hitsBonus: 10, regenHits: 2 },
    pieces: BELTS,
  },
];

/** A crest piece's kind, by its likeness's place in the list from one: "crest 5 bandana" is Night Eyes' bandana. */
export const crestKind = (set: CrestSet, piece: CrestPiece): string =>
  `crest ${CREST_SETS.indexOf(set) + 1} ${piece.name}`;

/** Everything the Agents of the Crown give, by its kind, look and cost in points. */
export interface Reward {
  readonly kind: string;
  readonly graphic: number;
  readonly hue: number;
  readonly cost: number;
  /** Its words in the window, by number, or its kind's. */
  readonly cliloc?: number;
}
export const REWARDS: readonly Reward[] = [
  { kind: 'decorative shard shield deed', graphic: 0x14f0, hue: 0, cost: 10, cliloc: 1153729 },
  { kind: 'blackthorn painting', graphic: 0x4c62, hue: 0, cost: 10, cliloc: 1023744 },
  { kind: 'second blackthorn painting', graphic: 0x4c64, hue: 0, cost: 10, cliloc: 1023744 },
  ...CREST_SETS.flatMap((set) =>
    set.pieces.map((piece) => ({
      kind: crestKind(set, piece),
      graphic: piece.graphic,
      hue: set.hue,
      cost: set.cost,
    })),
  ),
];

/** The decorative shard shields: 27 looks facing east (0x6380 on), each with its south-facing twin 27 further. */
export const SHARD_SHIELDS = { first: 0x6380, count: 27, south: 27, tooltip: 1104344 } as const;
