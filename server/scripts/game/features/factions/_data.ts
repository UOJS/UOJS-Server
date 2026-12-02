import type { EraKey } from '@uojs/server/scripting';

/**
 * The factions and their towns. Not a script itself: game/features/factions/index.ts
 * reads it.
 */

type Point = readonly [x: number, y: number, z: number];
type Rect = readonly [x: number, y: number, width: number, height: number];

export interface Stronghold {
  area: readonly Rect[];
  joinStone: Point;
  factionStone: Point;
  /** One for each town, in the towns' order. */
  monoliths: readonly Point[];
}

export interface FactionDefinition {
  key: string;
  name: string;
  /** What its guards are told to do about it by ("attack minax"). */
  keyword: string;
  abbreviation: string;
  primary: number;
  secondary: number;
  join: number;
  broadcast: number;
  /** "the faction signup stone for…", "the Faction Stone of…", "This city is controlled by…", ": …" */
  signup: number;
  stone: number;
  control: number;
  owner: number;
  /** "This sigil has been corrupted by…" */
  corrupted: number;
  /** What a sheriff is told when guards are set to ignore, warn or attack its members. */
  orders: readonly [ignore: number, warn: number, attack: number];
  /** Its ranks' titles, from the highest (rank 10) down: ranks 10, 9, 8–7, 6–4, 3–1. */
  titles: readonly (readonly [cliloc: number, text: string])[];
  /** The kinds of its war horses (creatures/mounts). */
  warHorse: string;
  warHorseBody: number;
  /** Its own two kinds of guard, after the henchman and the mercenary every faction has. */
  guards: readonly [string, string];
  stronghold: Stronghold;
  /** Where its stronghold was until an era, and where it was moved to from it. */
  movedFrom?: { stronghold: Stronghold; until: EraKey };
}

export interface TownDefinition {
  key: string;
  name: string;
  sigil: number;
  monolith: Point;
  stone: Point;
  /** "Faction Town Sigil of…", "Corrupted Faction Town Sigil of…", "The Faction Sigil Monolith of…" (in a stronghold), "The Faction Town Sigil Monolith of…", "Faction Town Stone of…" */
  sigilName: number;
  corruptedName: number;
  strongholdMonolith: number;
  townMonolith: number;
  stoneName: number;
}

export const TOWNS: readonly TownDefinition[] = [
  {
    key: 'britain',
    name: 'Britain',
    sigil: 0x1869,
    monolith: [1592, 1680, 10],
    stone: [1588, 1676, 10],
    sigilName: 1041395,
    corruptedName: 1041386,
    strongholdMonolith: 1041034,
    townMonolith: 1041404,
    stoneName: 1041413,
  },
  {
    key: 'trinsic',
    name: 'Trinsic',
    sigil: 0x186a,
    monolith: [1914, 2717, 20],
    stone: [1909, 2720, 20],
    sigilName: 1041396,
    corruptedName: 1041387,
    strongholdMonolith: 1041035,
    townMonolith: 1041405,
    stoneName: 1041414,
  },
  {
    key: 'minoc',
    name: 'Minoc',
    sigil: 0x186b,
    monolith: [2471, 439, 15],
    stone: [2469, 445, 15],
    sigilName: 1041397,
    corruptedName: 1041388,
    strongholdMonolith: 1041036,
    townMonolith: 1041406,
    stoneName: 1041415,
  },
  {
    key: 'moonglow',
    name: 'Moonglow',
    sigil: 0x186c,
    monolith: [4436, 1083, 0],
    stone: [4432, 1086, 0],
    sigilName: 1041398,
    corruptedName: 1041389,
    strongholdMonolith: 1041037,
    townMonolith: 1041407,
    stoneName: 1041416,
  },
  {
    key: 'yew',
    name: 'Yew',
    sigil: 0x186d,
    monolith: [548, 979, 0],
    stone: [542, 980, 0],
    sigilName: 1041399,
    corruptedName: 1041390,
    strongholdMonolith: 1041038,
    townMonolith: 1041408,
    stoneName: 1041417,
  },
  {
    key: 'vesper',
    name: 'Vesper',
    sigil: 0x186e,
    monolith: [2982, 818, 0],
    stone: [2985, 821, 0],
    sigilName: 1041400,
    corruptedName: 1041391,
    strongholdMonolith: 1041039,
    townMonolith: 1041409,
    stoneName: 1041418,
  },
  {
    key: 'skara brae',
    name: 'Skara Brae',
    sigil: 0x186f,
    monolith: [576, 2200, 0],
    stone: [572, 2196, 0],
    sigilName: 1041401,
    corruptedName: 1041392,
    strongholdMonolith: 1041040,
    townMonolith: 1041410,
    stoneName: 1041419,
  },
  {
    key: 'magincia',
    name: 'Magincia',
    sigil: 0x1870,
    monolith: [3714, 2235, 20],
    stone: [3712, 2230, 20],
    sigilName: 1041402,
    corruptedName: 1041393,
    strongholdMonolith: 1041041,
    townMonolith: 1041411,
    stoneName: 1041420,
  },
];

export const FACTIONS: readonly FactionDefinition[] = [
  {
    key: 'minax',
    name: 'Minax',
    keyword: 'minax',
    abbreviation: 'Min',
    primary: 1645,
    secondary: 1109,
    join: 1645,
    broadcast: 1645,
    signup: 1041043,
    stone: 1041381,
    control: 1011453,
    owner: 1011463,
    corrupted: 1042252,
    orders: [1005190, 1005191, 1005192],
    titles: [
      [1060784, 'Avenger of Mondain'],
      [1060783, 'Dread Knight'],
      [1060782, 'Warlord'],
      [1060781, 'Executioner'],
      [1060780, 'Defiler'],
    ],
    warHorse: 'minax war horse',
    warHorseBody: 0x78,
    guards: ['faction berserker', 'faction dragoon'],
    stronghold: {
      area: [[1097, 2570, 70, 50]],
      joinStone: [1172, 2593, 0],
      factionStone: [1117, 2587, 18],
      monoliths: [
        [1113, 2601, 18],
        [1113, 2598, 18],
        [1113, 2595, 18],
        [1113, 2592, 18],
        [1116, 2601, 18],
        [1116, 2598, 18],
        [1116, 2595, 18],
        [1116, 2592, 18],
      ],
    },
  },
  {
    key: 'council',
    name: 'Council of Mages',
    keyword: 'council',
    abbreviation: 'CoM',
    primary: 1325,
    secondary: 1310,
    join: 1325,
    broadcast: 1325,
    signup: 1041044,
    stone: 1041382,
    control: 1011455,
    owner: 1011464,
    corrupted: 1042253,
    orders: [1005187, 1005188, 1005189],
    titles: [
      [1060789, 'Inquisitor of the Council'],
      [1060788, 'Archon of Principle'],
      [1060787, 'Luminary'],
      [1060786, 'Diviner'],
      [1060785, 'Mystic'],
    ],
    warHorse: 'co mwar horse',
    warHorseBody: 0x77,
    guards: ['faction sorceress', 'faction wizard'],
    stronghold: {
      area: [
        [4463, 1488, 16, 31],
        [4445, 1519, 47, 55],
      ],
      joinStone: [4469, 1486, 0],
      factionStone: [4457, 1544, 0],
      monoliths: [
        [4464, 1534, 21],
        [4464, 1536, 21],
        [4466, 1534, 21],
        [4466, 1536, 21],
        [4468, 1534, 21],
        [4468, 1536, 21],
        [4470, 1534, 21],
        [4470, 1536, 21],
      ],
    },
    // In old Magincia until the city fell, between Mondain's Legacy and Stygian Abyss.
    movedFrom: {
      until: 'sa',
      stronghold: {
        area: [
          [3756, 2232, 4, 23],
          [3760, 2227, 60, 28],
          [3782, 2219, 18, 8],
          [3778, 2255, 35, 17],
        ],
        joinStone: [3750, 2241, 20],
        factionStone: [3795, 2259, 20],
        monoliths: [
          [3793, 2255, 20],
          [3793, 2252, 20],
          [3793, 2249, 20],
          [3793, 2246, 20],
          [3797, 2255, 20],
          [3797, 2252, 20],
          [3797, 2249, 20],
          [3797, 2246, 20],
        ],
      },
    },
  },
  {
    key: 'true',
    name: 'True Britannians',
    keyword: 'true',
    abbreviation: 'TB',
    primary: 1254,
    secondary: 2125,
    join: 2214,
    broadcast: 2125,
    signup: 1041045,
    stone: 1041383,
    control: 1011454,
    owner: 1011465,
    corrupted: 1042254,
    orders: [1005181, 1005182, 1005183],
    titles: [
      [1060794, 'Knight of the Codex'],
      [1060793, 'Knight of Virtue'],
      [1060792, 'Crusader'],
      [1060791, 'Sentinel'],
      [1060790, 'Defender'],
    ],
    warHorse: 'tbwar horse',
    warHorseBody: 0x76,
    guards: ['faction knight', 'faction paladin'],
    stronghold: {
      area: [
        [1292, 1556, 25, 25],
        [1292, 1676, 120, 25],
        [1388, 1556, 25, 25],
        [1317, 1563, 71, 18],
        [1300, 1581, 105, 95],
        [1405, 1612, 12, 21],
        [1405, 1633, 11, 5],
      ],
      joinStone: [1419, 1622, 20],
      factionStone: [1330, 1621, 50],
      monoliths: [
        [1328, 1627, 50],
        [1328, 1621, 50],
        [1334, 1627, 50],
        [1334, 1621, 50],
        [1340, 1627, 50],
        [1340, 1621, 50],
        [1345, 1621, 50],
        [1345, 1627, 50],
      ],
    },
  },
  {
    key: 'shadow',
    name: 'Shadowlords',
    keyword: 'shadow',
    abbreviation: 'SL',
    primary: 1109,
    secondary: 2211,
    join: 1109,
    broadcast: 2211,
    signup: 1041046,
    stone: 1041384,
    control: 1011456,
    owner: 1011466,
    corrupted: 1042255,
    orders: [1005184, 1005185, 1005186],
    titles: [
      [1060799, 'Purveyor of Darkness'],
      [1060798, 'Agent of Evil'],
      [1060797, 'Bringer of Sorrow'],
      [1060796, 'Keeper of Lies'],
      [1060795, 'Servant'],
    ],
    warHorse: 'slwar horse',
    warHorseBody: 0x79,
    guards: ['faction death knight', 'faction necromancer'],
    stronghold: {
      area: [
        [960, 688, 8, 9],
        [944, 697, 24, 23],
      ],
      joinStone: [969, 768, 0],
      factionStone: [947, 713, 0],
      monoliths: [
        [953, 713, 20],
        [953, 709, 20],
        [953, 705, 20],
        [953, 701, 20],
        [957, 713, 20],
        [957, 709, 20],
        [957, 705, 20],
        [957, 701, 20],
      ],
    },
  },
];

/** The guards a sheriff may hire: what each costs to hire, and each day, in silver, and how many a town may have. */
export const GUARD_TYPES: Readonly<
  Record<string, { label: string; price: number; upkeep: number; most: number }>
> = {
  'faction henchman': { label: 'Henchman', price: 5000, upkeep: 1000, most: 10 },
  'faction mercenary': { label: 'Mercenary', price: 6000, upkeep: 2000, most: 10 },
  'faction sorceress': { label: 'Sorceress', price: 7000, upkeep: 3000, most: 10 },
  'faction wizard': { label: 'Elder Wizard', price: 8000, upkeep: 4000, most: 10 },
  'faction berserker': { label: 'Berserker', price: 7000, upkeep: 3000, most: 10 },
  'faction dragoon': { label: 'Dragoon', price: 8000, upkeep: 4000, most: 10 },
  'faction death knight': { label: 'Death Knight', price: 7000, upkeep: 3000, most: 10 },
  'faction necromancer': { label: 'Shadow Mage', price: 8000, upkeep: 4000, most: 10 },
  'faction knight': { label: 'Knight', price: 7000, upkeep: 3000, most: 10 },
  'faction paladin': { label: 'Paladin', price: 8000, upkeep: 4000, most: 10 },
};

/** The shopkeepers a finance minister may buy, likewise. */
export const VENDOR_TYPES: Readonly<
  Record<string, { label: string; price: number; upkeep: number; most: number }>
> = {
  'faction bottle vendor': { label: 'Potion Bottle Vendor', price: 5000, upkeep: 1000, most: 10 },
  'faction board vendor': { label: 'Wooden Board Vendor', price: 3000, upkeep: 500, most: 10 },
  'faction ore vendor': { label: 'Iron Ore Vendor', price: 3000, upkeep: 500, most: 10 },
  'faction reagent vendor': { label: 'Reagent Vendor', price: 5000, upkeep: 1000, most: 10 },
  'faction horse breeder': { label: 'Horse Breeder', price: 5000, upkeep: 1000, most: 1 },
};

/** What a crafted thing costs to imbue, in silver, and which shopkeeper must be near. */
export const IMBUE: Readonly<
  Record<'metal' | 'weapon' | 'ranged' | 'leather' | 'clothing', { silver: number; near: string }>
> = {
  metal: { silver: 1000, near: 'blacksmith' },
  weapon: { silver: 1000, near: 'blacksmith' },
  ranged: { silver: 1000, near: 'bowyer' },
  leather: { silver: 750, near: 'tailor' },
  clothing: { silver: 200, near: 'tailor' },
};

/** Ranks, from the highest: the share of the faction (in thousandths, by kill points) one must be above, and how many faction items one may wear. */
export const RANKS: readonly (readonly [rank: number, above: number, wear: number])[] = [
  [10, 991, 8],
  [9, 950, 7],
  [8, 900, 6],
  [7, 800, 6],
  [6, 700, 5],
  [5, 600, 5],
  [4, 500, 5],
  [3, 400, 4],
  [2, 200, 4],
  [1, 0, 4],
];

/** The town taxes a finance minister may set, in percent of the vendors' prices. */
export const TAXES: readonly number[] = [
  -30, -25, -20, -15, -10, -5, 0, 50, 100, 150, 200, 250, 300,
];

/** The merchant titles a member may take instead of their rank, with ninety points in a craft. */
export const MERCHANT_TITLES: readonly (readonly [skill: string, title: string, told: number])[] = [
  ['Inscription', 'Scribe', 1010121],
  ['Carpentry', 'Carpenter', 1010122],
  ['Tinkering', 'Tinker', 1010123],
  ['Blacksmithy', 'Blacksmith', 1010124],
  ['Bowcraft and Fletching', 'Bowyer', 1010125],
  ['Tailoring', 'Tailor', 1042162],
];
