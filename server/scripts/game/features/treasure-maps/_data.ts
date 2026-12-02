/**
 * The treasure hunting of Publish 67 (4 August 2010), within Stygian Abyss's
 * years and so from that expansion on: what game/features/treasure-maps/index.ts
 * asks of each facet. "Hunting is back": a map leads to a spot of open
 * country chosen afresh, not to one of a fixed list; maps are found for
 * every facet; and each facet's chests have guardians of its own.
 *
 * Before it, maps are for Britannia only and lead to the content folder's
 * fixed spots, guarded by Britannia's creatures (the first of the tables
 * below).
 */

/** The facets, by map number. */
export const FELUCCA = 0;
export const TRAMMEL = 1;
export const ILSHENAR = 2;
export const MALAS = 3;
export const TOKUNO = 4;
export const TER_MUR = 5;

/** A stretch of a facet, from its north-west corner, so many tiles across and down. */
type Stretch = readonly [x: number, y: number, width: number, height: number];

/**
 * Where on each facet treasure may lie: the open country of each, a stretch
 * at a time (Britannia is the whole of it short of the Lost Lands and the
 * dungeons east of them). A spot is then taken within one of them at random
 * and kept only if fit (index.ts says what fit is).
 */
export const STRETCHES: Readonly<Record<number, readonly Stretch[]>> = {
  [FELUCCA]: [[0, 0, 5119, 4095]],
  [TRAMMEL]: [[0, 0, 5119, 4095]],
  [ILSHENAR]: [
    [221, 314, 657, 286],
    [530, 600, 212, 205],
    [261, 805, 495, 655],
    [908, 925, 90, 170],
    [1031, 904, 730, 450],
    [1028, 630, 318, 161],
    [1205, 368, 265, 237],
    [1551, 516, 200, 130],
  ],
  [MALAS]: [
    [611, 67, 1862, 705],
    [1540, 852, 286, 182],
    [602, 784, 546, 746],
    [1160, 1035, 1299, 871],
  ],
  [TOKUNO]: [
    [155, 207, 30, 40],
    [280, 230, 157, 45],
    [445, 215, 30, 35],
    [447, 53, 58, 40],
    [612, 240, 20, 17],
    [167, 275, 53, 60],
    [734, 407, 14, 22],
    [753, 489, 8, 30],
    [624, 619, 20, 24],
    [624, 725, 8, 8],
    [574, 734, 20, 16],
    [431, 752, 25, 27],
    [348, 968, 52, 135],
    [282, 1188, 90, 100],
    [348, 1335, 50, 50],
    [228, 284, 500, 316],
    [95, 600, 345, 243],
    [155, 842, 146, 1358],
    [495, 812, 435, 350],
    [501, 1156, 100, 150],
    [876, 1156, 90, 150],
    [970, 1159, 14, 25],
    [990, 1151, 5, 15],
    [1004, 1120, 16, 30],
    [1008, 1032, 12, 15],
    [1163, 383, 20, 20],
    [839, 30, 168, 120],
    [707, 150, 307, 250],
    [845, 397, 179, 75],
    [1068, 382, 60, 80],
    [787, 687, 60, 72],
    [848, 473, 557, 655],
  ],
  // Ter Mur's open land about the Royal City and the Holy City (not the Abyss, the Underworld or the Valley of Eodon).
  [TER_MUR]: [
    [535, 2895, 85, 117],
    [525, 3085, 115, 70],
    [755, 2860, 400, 270],
    [1025, 3280, 190, 100],
    [305, 3445, 175, 255],
    [480, 3540, 90, 110],
    [605, 3880, 200, 170],
    [750, 3830, 80, 80],
  ],
};

/** The grounds treasure may lie under, by the client's names for them: open country, not rock, sand, water or floors. */
export const OPEN_GROUND: ReadonlySet<string> = new Set([
  'dirt',
  'grass',
  'jungle',
  'forest',
  'snow',
]);

/** How far a map shows, a side, by facet: three hundred tiles, two hundred on Ter Mur. */
export const MAP_SIZE = (facet: number): number => (facet === TER_MUR ? 200 : 300);

/** How far a map's south-east corner may reach on each facet, so that it shows only the facet's own land. */
export const MAP_EDGES: Readonly<
  Record<number, { x: readonly [number, number]; y: readonly [number, number] }>
> = {
  [FELUCCA]: { x: [0, 5119], y: [0, 4095] },
  [TRAMMEL]: { x: [0, 5119], y: [0, 4095] },
  [ILSHENAR]: { x: [121, 1889], y: [106, 1464] },
  [MALAS]: { x: [516, 2521], y: [1, 1989] },
  [TOKUNO]: { x: [1, 1427], y: [1, 1419] },
  [TER_MUR]: { x: [261, 1270], y: [2761, 4093] },
};

/** What each facet's treasure map is called for: "a tattered, plainly drawn treasure map for Malas". */
export const FACET_NAMES: Readonly<Record<number, string>> = {
  [FELUCCA]: 'Felucca',
  [TRAMMEL]: 'Trammel',
  [ILSHENAR]: 'Ilshenar',
  [MALAS]: 'Malas',
  [TOKUNO]: 'Tokuno',
  [TER_MUR]: 'Ter Mur',
};

/** What guards each level's treasure (youthful first, then one to six), in Britannia, and before Publish 67 everywhere. */
export const BRITANNIA_GUARDIANS: readonly (readonly string[])[] = [
  ['headless one', 'skeleton'],
  ['mongbat', 'ratman', 'headless one', 'skeleton', 'zombie'],
  ['orcish mage', 'gargoyle', 'gazer', 'hell hound', 'earth elemental'],
  ['lich', 'ogre lord', 'dread spider', 'air elemental', 'fire elemental'],
  ['dread spider', 'lich lord', 'daemon', 'elder gazer', 'ogre lord'],
  ['lich lord', 'daemon', 'elder gazer', 'poison elemental', 'blood elemental'],
  ['ancient wyrm', 'balron', 'blood elemental', 'poison elemental', 'titan'],
];

/**
 * From Publish 67, what guards each level's treasure on each facet but
 * Britannia: the first five levels as Britannia's (Ter Mur's own from the
 * first), the deepest of each its own.
 */
export const FACET_GUARDIANS: Readonly<Record<number, readonly (readonly string[])[]>> = {
  [ILSHENAR]: [
    ...BRITANNIA_GUARDIANS.slice(0, 5),
    [
      'dark guardian',
      'exodus overseer',
      'gargoyle destroyer',
      'gargoyle enforcer',
      'poison elemental',
    ],
    ['changeling', 'exodus minion', 'gargoyle enforcer', 'gargoyle destroyer', 'titan'],
  ],
  [MALAS]: [
    ...BRITANNIA_GUARDIANS.slice(0, 5),
    ['lich lord', 'ravager', 'wanderer of the void', 'minotaur'],
    ['devourer', 'minotaur scout', 'minotaur captain', 'rotting corpse', 'wanderer of the void'],
  ],
  [TOKUNO]: [
    ...BRITANNIA_GUARDIANS.slice(0, 5),
    ['fan dancer', 'revenant lion', 'ronin', 'rune beetle'],
    ['hiryu', 'lady of the snow', 'oni', 'rune beetle', 'yomotsu warrior', 'yomotsu priest'],
  ],
  [TER_MUR]: [
    ['headless one', 'skeleton'],
    ['clockwork scorpion', 'corrosive slime', 'greater mongbat'],
    ['acid slug', 'fire elemental', 'water elemental'],
    ['leather wolf', 'stone slith', 'toxic slith'],
    ['blood worm', 'kepetch', 'stone slith', 'toxic slith'],
    ['fire ant', 'lava elemental', 'maddening horror'],
    [
      'enraged earth elemental',
      'fire daemon',
      'greater poison elemental',
      'lava elemental',
      'dragon wolf',
    ],
  ],
};

/**
 * High Seas' seventh level (Publish 68: "Level 7 chests contain new
 * creatures and loot. Not a solo encounter."), its guardians on each facet:
 * Britannia's (Felucca's and Trammel's) dragons and drakes of the cold, and
 * from Publish 67's facets' own each facet's deepest.
 */
export const LEVEL_SEVEN_GUARDIANS: Readonly<Record<number, readonly string[]>> = {
  [FELUCCA]: [
    'blood elemental',
    'cold drake',
    'frost dragon',
    'frost drake',
    'greater dragon',
    'poison elemental',
  ],
  [TRAMMEL]: [
    'blood elemental',
    'cold drake',
    'frost dragon',
    'frost drake',
    'greater dragon',
    'poison elemental',
  ],
  [ILSHENAR]: [
    'renegade changeling',
    'exodus minion',
    'gargoyle enforcer',
    'gargoyle destroyer',
    'titan',
  ],
  [MALAS]: [
    'devourer',
    'minotaur general',
    'minotaur captain',
    'rotting corpse',
    'wanderer of the void',
  ],
  [TOKUNO]: ['yamandon', 'lady of the snow', 'rune beetle', 'yomotsu priest'],
  [TER_MUR]: [
    'enraged colossus',
    'enraged earth elemental',
    'fire daemon',
    'greater poison elemental',
    'lava elemental',
  ],
};

/** The imbuing ingredients a chest of level two or more holds one kind of, as many as its level. */
export const CHEST_INGREDIENTS: readonly string[] = [
  'abyssal cloth',
  'essence precision',
  'essence achievement',
  'essence balance',
  'essence control',
  'essence diligence',
  'essence direction',
  'essence feeling',
  'essence order',
  'essence passion',
  'essence persistence',
  'essence singularity',
];

/** The four artifacts of the deepest chests (level five and six): "Treasure Map Specific Artifacts". */
export const CHEST_ARTIFACTS: readonly string[] = [
  'forged pardon',
  'mana phasing orb',
  'runed sash of warding',
  'surge shield',
];

/** How long a map decoded before Publish 67 still leads to its old spot once the world has come to it: thirty days. */
export const OLD_MAP_DAYS = 30;
