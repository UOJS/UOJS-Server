/**
 * High Seas' revamped Covetous and its Void Pool (Publish 76, 15 June 2012):
 * the numbers and places game/features/void-pool/index.ts works by.
 */

export const FELUCCA = 0;
export const TRAMMEL = 1;

/** The Void Pool's region: Covetous's second level, where no magic takes anyone or marks a rune. */
export const POOL_REGION: readonly (readonly [number, number, number, number])[] = [
  [5383, 1960, 236, 80],
  [5429, 1948, 12, 10],
];
/** The pool itself, whose walls Cora's creatures batter from within. */
export const POOL_WALLS = [5495, 1993, 10, 10] as const;
/** The tiles of the pool, as the game lays them: the rim of a 7 by 7 square, and its water within. */
export const POOL_TILES = { x: 5497, y: 1995, size: 7, z: 5 } as const;
/** Where each wave comes through its two gates, how far about them, and where it makes for. */
export const GATES = [
  { x: 5592, y: 2012, z: 0 },
  { x: 5466, y: 2007, z: 0 },
] as const;
export const GATE_SPREAD = 8;
export const POOL_CENTRE = { x: 5500, y: 1998, z: 5 } as const;
/** The way from each gate to the pool. */
export const WAYS: readonly (readonly (readonly [number, number])[])[] = [
  [
    [5590, 2024],
    [5578, 2029],
    [5566, 2027],
    [5555, 2021],
    [5545, 2015],
    [5537, 2020],
    [5527, 2015],
    [5509, 2005],
    [5500, 1998],
  ],
  [
    [5469, 2016],
    [5478, 2025],
    [5484, 2029],
    [5490, 2027],
    [5504, 2027],
    [5516, 2020],
    [5524, 2012],
    [5513, 2005],
    [5502, 2004],
    [5500, 1998],
  ],
];

/** A battle begins fifteen minutes after the last (with someone there to fight it), and the pool can take fifteen blows. */
export const RESTART_MINUTES = 15;
export const POOL_HITS = 15;
/** Seconds between waves: the second ten after the first, then from 30 to 90, the less the later the wave. */
export const RESPAWN = [60, 90] as const;

/** How many come in a wave: one and a half times the greater of five and twice the root of the wave, rounded up. */
export const waveSize = (wave: number): number => Math.ceil(Math.max(5, Math.sqrt(wave) * 2) * 1.5);
/** A wave's stage, by which it is scored and its creatures are made strong: none for the first, then one for every five waves (one at least). */
export const stageOf = (wave: number): number => (wave < 2 ? 0 : Math.max(1, Math.trunc(wave / 5)));
/** The seconds before the next wave. */
export function nextWaveSeconds(wave: number, roll: (low: number, high: number) => number): number {
  if (wave === 1) return 10;
  const low = Math.max(30, RESPAWN[0] - wave) + roll(0, 10);
  const high = Math.max(45, RESPAWN[1] - wave) - roll(0, 5);
  return roll(Math.min(low, high), Math.max(low, high));
}
/**
 * A battle's reward points for one who helped clear each of its waves: each
 * wave's own stage, twice that on Felucca. (Counting every wave at the
 * battle's last stage, as the game's scripts do, overpays the early waves.)
 */
export function battlePoints(stages: readonly number[], felucca: boolean): number {
  return stages.reduce((sum, stage) => sum + stage * (felucca ? 2 : 1), 0);
}
/** What a kill is worth to the battle's score, by its creature's level, and what clearing a wave adds to everyone's who helped. */
export const fameOfLevel = (level: number): number => Math.min(8500, level * 142);
export const killScore = (level: number): number => Math.trunc(fameOfLevel(level) / 998);
export const WAVE_BONUS = 125;

/** The five armies Cora sends, each of five kinds: the commoner first. */
export const ARMIES: readonly (readonly [string, string, string, string, string])[] = [
  ['daemonmongbat', 'gargoyleassassin', 'covetousdoppleganger', 'lesseroni', 'covetousfiredaemon'],
  [
    'lizardmanwitchdoctor',
    'orcfootsoldier',
    'ratmanassassin',
    'ogrebonecrusher',
    'titanrockhunter',
  ],
  ['angeredspirit', 'boneswordslinger', 'vilecadaver', 'diseasedlich', 'covetousrevenant'],
  ['waralligator', 'magmalizard', 'viciousdrake', 'corruptedwyvern', 'covetouswyrm'],
  [
    'covetousearthelemental',
    'covetouswaterelemental',
    'vortexelemental',
    'searingelemental',
    'venomelemental',
  ],
];
export const ARMY_NAMES = ['the abyss', 'Repond', 'the undead', 'reptiles', 'elementals'] as const;
/** Which of an army's kinds, by a roll from 0 to 12 (to 14 from stage ten, 15 from fifteen): the first nine in sixteen, the next four, three, two and two. */
export function kindOfRoll(roll: number): number {
  if (roll <= 4) return 0;
  if (roll <= 8) return 1;
  if (roll <= 11) return 2;
  if (roll <= 13) return 3;
  return 4;
}
export const rollTop = (stage: number): number => (stage < 10 ? 12 : stage < 15 ? 14 : 15);

/**
 * How a creature of Covetous grows with its level: its skills, resistances
 * and stats a fifteenth of the way to their most for each stage (a level's
 * fifth), its hit points, stamina and mana a sixtieth for each level.
 */
export const GROWTH = {
  maxStage: 15,
  skillMax: 160,
  resistMax: 95,
  str: 410,
  dex: 422,
  int: 250,
  hits: 2400,
  stam: 3000,
  mana: { magic: 8500, plain: 1500 },
} as const;
export const creatureStage = (level: number): number => Math.max(1, Math.trunc(level / 5));

/** The third level's nine areas, each with how many it keeps, of an army chosen afresh each time it is cleared (levels 5 to 15). */
export const LEVEL3_AREAS: readonly {
  rects: readonly (readonly [number, number, number, number])[];
  count: number;
}[] = [
  { rects: [[5564, 1888, 26, 31]], count: 8 },
  { rects: [[5554, 1888, 8, 28]], count: 8 },
  { rects: [[5596, 1888, 8, 28]], count: 8 },
  {
    rects: [
      [5536, 1876, 8, 8],
      [5552, 1840, 11, 42],
    ],
    count: 8,
  },
  {
    rects: [
      [5600, 1860, 8, 8],
      [5596, 1872, 15, 12],
    ],
    count: 8,
  },
  {
    rects: [
      [5608, 1832, 15, 15],
      [5616, 1848, 11, 34],
    ],
    count: 8,
  },
  { rects: [[5568, 1852, 22, 14]], count: 15 },
  { rects: [[5568, 1824, 22, 11]], count: 8 },
  { rects: [[5501, 1800, 42, 19]], count: 15 },
];
/** The third level, whose old spawn points the areas replace. */
export const LEVEL3 = [5501, 1799, 127, 129] as const;
/** The first level's "few surprises": its gazers, headless and harpies are the revamp's own. */
export const LEVEL1 = [5383, 1845, 125, 115] as const;
export const LEVEL1_KINDS: Readonly<Record<string, string>> = {
  gazer: 'strangegazer',
  gazerlarva: 'strangegazer',
  headlessone: 'headlessminer',
  harpy: 'dazzledharpy',
  stoneharpy: 'vampiremongbat',
};

/** Cora's lair on the third level, where she comes again an hour or an hour and a half after she is slain; Vela's place in Cove. */
export const CORA_SPOT = { x: 5457, y: 1808, z: 0 } as const;
export const CORA_RESPAWN = [60 * 60, 90 * 60] as const;
export const VELA_SPOT = { x: 2254, y: 1207, z: 0 } as const;

/** The artifacts: a void creature from the eleventh wave on, Cora three times in ten, and Vela's. */
export const ARTIFACTS = [
  'prismatic lenses',
  'brightblade',
  'bracelet of protection',
  'blight of the tundra',
  'hephaestus',
] as const;
/** What a gargoyle is given of each, where it has a gargish form. */
export const GARGISH: Readonly<Record<string, string>> = {
  'prismatic lenses': 'gargish prismatic lenses',
  brightblade: 'gargish brightblade',
  'blight of the tundra': 'gargish blight of the tundra',
  hephaestus: 'gargish hephaestus',
};
export const artifactChance = (wave: number): number =>
  0.001 + (wave > 10 ? Math.min(60, wave - 10) / 1000 : 0);

/** What Vela gives for the pool's points: each by its kind, its material where it has one, its words, and its price. */
export interface Reward {
  readonly kind: string;
  readonly material?: string;
  readonly cliloc: number;
  readonly graphic: number;
  readonly points: number;
}
const reward = (
  kind: string,
  graphic: number,
  cliloc: number,
  points: number,
  material?: string,
): Reward => ({ kind, graphic, cliloc, points, ...(material ? { material } : {}) });
export const REWARDS: readonly Reward[] = [
  reward('cauldron of transmutation deed', 0x09ed, 1152656, 100, 'bronze'),
  reward('cauldron of transmutation deed', 0x09ed, 1152657, 200, 'golden'),
  reward('cauldron of transmutation deed', 0x09ed, 1152658, 500, 'agapite'),
  reward('cauldron of transmutation deed', 0x09ed, 1152659, 1000, 'verite'),
  reward('cauldron of transmutation deed', 0x09ed, 1152660, 100, 'ash'),
  reward('cauldron of transmutation deed', 0x09ed, 1152661, 200, 'yew'),
  reward('cauldron of transmutation deed', 0x09ed, 1152662, 500, 'heartwood'),
  reward('cauldron of transmutation deed', 0x09ed, 1152663, 1000, 'bloodwood'),
  reward('harvest map', 0x14ec, 1152665, 250, 'golden'),
  reward('harvest map', 0x14ec, 1152666, 500, 'agapite'),
  reward('harvest map', 0x14ec, 1152667, 1000, 'verite'),
  reward('harvest map', 0x14ec, 1152668, 2000, 'valorite'),
  reward('harvest map', 0x14ec, 1152669, 250, 'yew'),
  reward('harvest map', 0x14ec, 1152670, 500, 'heartwood'),
  reward('harvest map', 0x14ec, 1152671, 1000, 'bloodwood'),
  reward('harvest map', 0x14ec, 1152672, 2000, 'frostwood'),
  reward('smelters talisman', 0x2f5b, 1152674, 50, 'golden'),
  reward('smelters talisman', 0x2f5b, 1152675, 100, 'agapite'),
  reward('smelters talisman', 0x2f5b, 1152676, 200, 'verite'),
  reward('smelters talisman', 0x2f5b, 1152677, 500, 'valorite'),
  reward('woodsmans talisman', 0x2f5a, 1152678, 50, 'yew'),
  reward('woodsmans talisman', 0x2f5a, 1152679, 100, 'heartwood'),
  reward('woodsmans talisman', 0x2f5a, 1152680, 200, 'bloodwood'),
  reward('woodsmans talisman', 0x2f5a, 1152681, 500, 'frostwood'),
  reward('temporary forge deed', 0x0fb1, 1152682, 250),
  reward('magical fish finder', 0x14f6, 1152683, 250),
  reward('bracelet of protection', 0x1086, 1152730, 1840),
  reward('hephaestus', 0x1b76, 1152909, 2000),
  reward('gargish hephaestus', 0x4204, 1152909, 2000),
  reward('blight of the tundra', 0x26c2, 1152910, 2515),
  reward('gargish blight of the tundra', 0x090a, 1152910, 2515),
];

/** The rewards' lives: a deed, map or talisman a day, a cauldron, forge or fish finder four hours. */
export const DAY = 24 * 60 * 60 * 1000;
export const FOUR_HOURS = 4 * 60 * 60 * 1000;
/** A cauldron's charges, a smelter's talisman's and a woodsman's uses, a harvest map's uses. */
export const CAULDRON_CHARGES = 5000;
export const SMELTER_USES = 6000;
export const WOODSMAN_USES = 300;
export const HARVEST_MAP_USES = [235, 255] as const;
/** A fish school: where the fish finder shows them, how near is "right here", and how many each facet has. */
export const SCHOOL_RANGE = 20;
export const SCHOOL_SHOWN = 100;
export const SCHOOLS: Readonly<Record<number, number>> = { 0: 150, 1: 150, 2: 50, 4: 50 };
/** The way to a spot, by the client's words (1152639 north, and round by the east). */
export const DIRECTION_WORDS = 1152639;

/** The Covetous creatures of the void: each one's name, body, sound, and whether it casts. */
export const VOID_KINDS: Readonly<
  Record<
    string,
    {
      name: string;
      bodies: readonly number[];
      sound?: number;
      mage: boolean;
      hue?: number;
      hues?: readonly number[];
      /** The venom elemental's: no poison harms it, and three blows in four poison lethally. */
      poison?: boolean;
    }
  >
> = {
  daemonmongbat: { name: 'a daemon mongbat', bodies: [39], sound: 422, mage: false },
  gargoyleassassin: { name: 'a gargoyle assassin', bodies: [4], sound: 0x174, mage: true },
  covetousdoppleganger: { name: 'a doppleganger', bodies: [0x309], sound: 0x451, mage: false },
  lesseroni: { name: 'a lesser oni', bodies: [241], sound: 0x4e3, mage: true },
  covetousfiredaemon: { name: 'a fire daemon', bodies: [9], sound: 357, mage: true },
  lizardmanwitchdoctor: {
    name: 'a lizardman witchdoctor',
    bodies: [35, 36],
    sound: 417,
    mage: true,
  },
  orcfootsoldier: { name: 'an orc foot soldier', bodies: [17], sound: 0x45a, mage: false },
  ratmanassassin: { name: 'a ratman assassin', bodies: [42], sound: 437, mage: false },
  ogrebonecrusher: { name: 'an ogre bone crusher', bodies: [1], sound: 427, mage: false },
  titanrockhunter: { name: 'a titan rockhurler', bodies: [76], sound: 609, mage: true },
  angeredspirit: { name: 'an angered spirit', bodies: [3], sound: 471, mage: true },
  boneswordslinger: { name: 'a bone sword slinger', bodies: [147], sound: 451, mage: false },
  vilecadaver: { name: 'a vile cadaver', bodies: [154], sound: 471, mage: false },
  diseasedlich: { name: 'a diseased lich', bodies: [24], sound: 0x3e9, mage: true },
  covetousrevenant: { name: 'a covetous revenant', bodies: [400], mage: true, hue: 0x847e },
  waralligator: { name: 'a war alligator', bodies: [0xca], sound: 660, mage: false },
  magmalizard: {
    name: 'a magma lizard',
    bodies: [0xce],
    sound: 0x5a,
    mage: false,
    hues: [0x647, 0x650, 0x659, 0x662, 0x66b, 0x674],
  },
  viciousdrake: { name: 'a vicious drake', bodies: [60, 61], sound: 362, mage: false },
  corruptedwyvern: { name: 'a corrupted wyvern', bodies: [62], sound: 362, mage: true },
  covetouswyrm: { name: 'a covetous wyrm', bodies: [106], sound: 362, mage: true },
  covetousearthelemental: { name: 'an earth elemental', bodies: [14], sound: 268, mage: false },
  covetouswaterelemental: { name: 'a water elemental', bodies: [16], sound: 278, mage: true },
  vortexelemental: {
    name: 'a vortex elemental',
    bodies: [13],
    sound: 655,
    mage: false,
    hue: 0x4001,
  },
  searingelemental: { name: 'a searing elemental', bodies: [15], sound: 838, mage: true },
  venomelemental: {
    name: 'a venom elemental',
    bodies: [162],
    sound: 263,
    mage: true,
    poison: true,
  },
};
/**
 * Where a harvest map may lead, by map: a miner's to an ore vein, a
 * lumberjack's to a stand of trees (forty of each map's, taken evenly from
 * the game's lists of them).
 */
export const MINER_SPOTS: Readonly<Record<number, readonly (readonly [number, number])[]>> = {
  0: [
    [170, 1385],
    [475, 1620],
    [670, 1690],
    [745, 1695],
    [840, 1705],
    [910, 880],
    [965, 2440],
    [1015, 2345],
    [1050, 2440],
    [1095, 1975],
    [1150, 1525],
    [1200, 1320],
    [1265, 2550],
    [1330, 2040],
    [1375, 2815],
    [1420, 805],
    [1460, 2970],
    [1515, 2790],
    [1570, 1245],
    [1615, 2795],
    [1655, 2775],
    [1695, 3260],
    [1750, 910],
    [1805, 1220],
    [1850, 1435],
    [1920, 360],
    [1975, 1295],
    [2055, 215],
    [2140, 3080],
    [2315, 835],
    [2445, 3920],
    [2585, 240],
    [2680, 95],
    [2830, 220],
    [3260, 435],
    [3490, 365],
    [3985, 405],
    [4305, 3690],
    [4520, 1190],
    [4600, 1390],
  ],
  1: [
    [170, 1385],
    [475, 1620],
    [670, 1690],
    [745, 1695],
    [840, 1705],
    [910, 880],
    [965, 2440],
    [1015, 2345],
    [1050, 2440],
    [1095, 1975],
    [1150, 1525],
    [1200, 1320],
    [1265, 2455],
    [1330, 515],
    [1375, 2630],
    [1415, 2915],
    [1460, 2970],
    [1515, 2790],
    [1570, 1245],
    [1615, 2795],
    [1655, 2775],
    [1695, 3260],
    [1750, 910],
    [1795, 2770],
    [1850, 615],
    [1915, 430],
    [1975, 950],
    [2055, 130],
    [2135, 3415],
    [2315, 630],
    [2445, 140],
    [2580, 405],
    [2675, 790],
    [2800, 635],
    [3260, 240],
    [3530, 2390],
    [4090, 380],
    [4330, 3710],
    [4540, 1435],
    [4630, 1420],
  ],
  2: [
    [205, 1350],
    [275, 1370],
    [305, 1330],
    [335, 1385],
    [380, 230],
    [410, 410],
    [435, 625],
    [475, 340],
    [505, 245],
    [535, 680],
    [555, 385],
    [570, 705],
    [590, 795],
    [605, 630],
    [620, 1305],
    [650, 700],
    [675, 1060],
    [700, 1050],
    [715, 1260],
    [730, 545],
    [745, 1390],
    [795, 335],
    [850, 1320],
    [905, 1175],
    [940, 1200],
    [995, 1065],
    [1045, 670],
    [1085, 785],
    [1130, 450],
    [1165, 625],
    [1215, 430],
    [1240, 1305],
    [1260, 780],
    [1300, 345],
    [1325, 645],
    [1355, 615],
    [1370, 890],
    [1395, 920],
    [1440, 260],
    [1490, 395],
  ],
  3: [
    [750, 100],
    [810, 110],
    [1000, 260],
    [1035, 945],
    [1070, 1280],
    [1100, 1090],
    [1120, 270],
    [1140, 375],
    [1175, 410],
    [1200, 145],
    [1225, 270],
    [1250, 290],
    [1305, 290],
    [1340, 325],
    [1390, 1895],
    [1410, 410],
    [1450, 370],
    [1500, 370],
    [1555, 315],
    [1605, 350],
    [1630, 930],
    [1660, 305],
    [1675, 905],
    [1700, 475],
    [1725, 390],
    [1755, 495],
    [1815, 505],
    [1875, 655],
    [1915, 780],
    [1940, 1405],
    [1955, 1285],
    [1985, 715],
    [2010, 530],
    [2040, 705],
    [2075, 445],
    [2110, 1250],
    [2155, 545],
    [2200, 450],
    [2240, 510],
    [2285, 1425],
  ],
  4: [
    [220, 825],
    [240, 595],
    [250, 515],
    [255, 565],
    [270, 790],
    [305, 750],
    [335, 740],
    [575, 430],
    [595, 1105],
    [615, 405],
    [630, 1105],
    [665, 1150],
    [710, 1055],
    [760, 1060],
    [800, 1035],
    [820, 155],
    [840, 1050],
    [855, 1030],
    [865, 145],
    [870, 515],
    [875, 560],
    [880, 545],
    [890, 230],
    [900, 480],
    [910, 235],
    [930, 160],
    [945, 185],
    [1015, 755],
    [1035, 580],
    [1045, 585],
    [1055, 660],
    [1060, 780],
    [1075, 710],
    [1105, 675],
    [1130, 745],
    [1160, 555],
    [1180, 635],
    [1215, 605],
    [1240, 575],
    [1255, 700],
  ],
  5: [
    [360, 3220],
    [380, 3500],
    [400, 3190],
    [420, 3215],
    [455, 3540],
    [500, 3205],
    [520, 3160],
    [550, 3510],
    [590, 3525],
    [620, 3600],
    [660, 3190],
    [690, 3565],
    [715, 3080],
    [735, 3100],
    [750, 3970],
    [765, 3840],
    [785, 3900],
    [805, 3135],
    [820, 3775],
    [830, 3800],
    [840, 3775],
    [860, 2920],
    [865, 3750],
    [875, 3930],
    [885, 3975],
    [900, 3835],
    [905, 3980],
    [915, 3960],
    [925, 4020],
    [935, 3745],
    [950, 3805],
    [965, 3800],
    [985, 3825],
    [1005, 3835],
    [1025, 3820],
    [1040, 3415],
    [1070, 3825],
    [1095, 3670],
    [1130, 3755],
    [1150, 3470],
  ],
};
export const LUMBER_SPOTS: Readonly<Record<number, readonly (readonly [number, number])[]>> = {
  0: [
    [120, 1365],
    [480, 1410],
    [640, 1260],
    [760, 1050],
    [840, 495],
    [900, 1590],
    [960, 1965],
    [1020, 1320],
    [1060, 2130],
    [1140, 750],
    [1200, 1605],
    [1280, 300],
    [1340, 2175],
    [1400, 255],
    [1440, 3120],
    [1500, 3045],
    [1540, 2790],
    [1590, 3325],
    [1640, 1095],
    [1680, 3065],
    [1720, 2850],
    [1770, 2920],
    [1820, 585],
    [1860, 3465],
    [1940, 765],
    [2010, 3340],
    [2100, 525],
    [2300, 840],
    [2430, 3950],
    [2540, 255],
    [2640, 2305],
    [2740, 915],
    [2860, 720],
    [3100, 195],
    [3300, 540],
    [3580, 2565],
    [4360, 1185],
    [4470, 3665],
    [4530, 3945],
    [4620, 3740],
  ],
  1: [
    [120, 1365],
    [480, 1395],
    [640, 1170],
    [760, 825],
    [820, 2295],
    [900, 1515],
    [960, 1815],
    [1020, 1155],
    [1060, 1455],
    [1140, 180],
    [1200, 1005],
    [1260, 2205],
    [1340, 1350],
    [1380, 3030],
    [1440, 2550],
    [1500, 2310],
    [1540, 2295],
    [1590, 3055],
    [1620, 3225],
    [1680, 2565],
    [1720, 2280],
    [1760, 2430],
    [1800, 3440],
    [1860, 3150],
    [1920, 3275],
    [2000, 1335],
    [2080, 405],
    [2190, 4005],
    [2420, 435],
    [2520, 1065],
    [2640, 210],
    [2730, 1965],
    [2820, 3530],
    [3060, 570],
    [3260, 285],
    [3540, 2475],
    [4400, 1260],
    [4470, 3940],
    [4560, 990],
    [4650, 3380],
  ],
  2: [
    [215, 1355],
    [300, 1095],
    [325, 950],
    [345, 250],
    [355, 345],
    [375, 255],
    [385, 1380],
    [400, 365],
    [410, 1020],
    [430, 830],
    [440, 1295],
    [455, 500],
    [470, 1055],
    [485, 1240],
    [510, 1070],
    [535, 510],
    [550, 910],
    [565, 735],
    [580, 815],
    [590, 785],
    [600, 795],
    [610, 880],
    [625, 875],
    [635, 740],
    [645, 725],
    [660, 305],
    [670, 1220],
    [685, 400],
    [695, 315],
    [710, 1130],
    [730, 985],
    [770, 275],
    [810, 1190],
    [855, 1155],
    [1095, 755],
    [1220, 960],
    [1310, 1250],
    [1395, 270],
    [1460, 365],
    [1490, 1150],
  ],
  3: [
    [675, 915],
    [735, 860],
    [755, 1245],
    [785, 625],
    [815, 1110],
    [835, 890],
    [845, 1015],
    [860, 1220],
    [880, 815],
    [895, 1325],
    [925, 1375],
    [955, 1440],
    [990, 320],
    [1035, 330],
    [1110, 320],
    [1195, 545],
    [1250, 705],
    [1315, 1810],
    [1380, 590],
    [1415, 545],
    [1425, 1455],
    [1445, 1450],
    [1465, 1235],
    [1490, 1445],
    [1520, 1385],
    [1545, 565],
    [1580, 1300],
    [1625, 650],
    [1685, 585],
    [1800, 160],
    [1860, 225],
    [1945, 1200],
    [2025, 1295],
    [2100, 265],
    [2145, 1145],
    [2205, 1360],
    [2245, 1080],
    [2275, 255],
    [2300, 1245],
    [2330, 1110],
  ],
  4: [
    [130, 650],
    [190, 755],
    [220, 620],
    [240, 910],
    [295, 725],
    [330, 645],
    [350, 690],
    [365, 400],
    [380, 430],
    [410, 365],
    [460, 1350],
    [490, 485],
    [540, 475],
    [560, 540],
    [575, 535],
    [605, 535],
    [635, 535],
    [695, 1135],
    [740, 1080],
    [785, 210],
    [825, 185],
    [865, 665],
    [895, 285],
    [910, 455],
    [930, 735],
    [950, 265],
    [960, 450],
    [970, 95],
    [980, 330],
    [995, 605],
    [1015, 570],
    [1035, 500],
    [1070, 895],
    [1095, 450],
    [1115, 515],
    [1145, 515],
    [1185, 530],
    [1210, 1090],
    [1245, 515],
    [1280, 560],
  ],
  5: [
    [310, 3575],
    [430, 3635],
    [465, 3420],
    [505, 3635],
    [525, 3580],
    [540, 3330],
    [555, 3475],
    [575, 3290],
    [580, 3350],
    [590, 3440],
    [605, 3555],
    [630, 3090],
    [640, 3200],
    [670, 3110],
    [680, 3645],
    [695, 3640],
    [725, 3255],
    [755, 3985],
    [770, 3835],
    [780, 3560],
    [800, 3265],
    [820, 3220],
    [830, 3630],
    [855, 3640],
    [870, 3895],
    [895, 3545],
    [900, 3950],
    [920, 3530],
    [930, 3735],
    [945, 3510],
    [960, 3075],
    [975, 3040],
    [995, 3425],
    [1015, 3995],
    [1050, 4030],
    [1070, 3220],
    [1090, 3375],
    [1125, 3390],
    [1150, 3720],
    [1165, 3510],
  ],
};
