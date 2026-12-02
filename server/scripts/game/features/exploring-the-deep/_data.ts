/**
 * Exploring the Deep's tables (Publish 83, 12 September 2013): the steps of
 * its chain, its people and where they stand, its places, the creatures that
 * come when one of the right step goes looking for them, the things it
 * places, and the conversations its people have, each a page of the
 * client's own words with the choices that turn to the next. What is done
 * with them is game/features/exploring-the-deep/index.ts.
 */

export const FELUCCA = 0,
  TRAMMEL = 1,
  ILSHENAR = 2,
  MALAS = 3;

/** The chain's steps, in order: a character's is kept as its index. */
export const STEPS = [
  'none', // not begun
  'hepler', // Hepler has asked for the remains of a shipwreck
  'heplerDone', // the remains given: on to Cousteau Perron's house in Britain
  'house', // her house searched: on to Cousteau herself, in the frozen north
  'cousteau', // she wants an ice wyrm's scale
  'sorcerers', // the scale given: the Salvager's Suit's plans are in the Sorcerer's Dungeon
  'components', // the plans given: the four craftsmen make the suit's pieces
  'componentsDone', // Hepler has seen the suit: the map to the wreck is theirs
] as const;
export type Step = (typeof STEPS)[number];
export const stepIndex = (step: Step): number => STEPS.indexOf(step);
export const stepOf = (saved: Readonly<Record<string, unknown>>): Step => {
  const kept = saved['exploringTheDeep'];
  return typeof kept === 'number' && STEPS[kept] !== undefined ? STEPS[kept] : 'none';
};

/** The title the chain ends with, Salvager of the Deep (1154505). */
export const TITLE = 1154505;

/** Words the chain says again and again. */
export const SAY = {
  missingOut: 1154325, // You feel as though by doing this you are missing out on an important part of your journey...
  notInterested: 501550, // I am not interested in this.
  questItem: 1154489, // You received a Quest Item!
  alreadyDone: 1154320, // You've already completed this task.
  header: 1154327, // Exploring the Deep
} as const;

/** One page of a conversation: its words, and the choices that turn to another page. */
export interface Page {
  readonly words: number;
  readonly choices?: readonly { readonly words: number; readonly page: number }[];
}
const page = (words: number, ...choices: [number, number][]): Page => ({
  words,
  ...(choices.length > 0 ? { choices: choices.map(([w, p]) => ({ words: w, page: p })) } : {}),
});

/** The conversations, by name, each its pages from the first. */
export const STORIES: Readonly<Record<string, readonly Page[]>> = {
  // Hepler, at the beginning: what he asks, two ways about.
  hepler: [
    page(1154279, [1154280, 2], [1154282, 3]),
    page(1154281, [1154282, 4]),
    page(1154283, [1154280, 5]),
    page(1154283),
    page(1154281),
  ],
  heplerDone: [page(1154284, [1154285, 2]), page(1154286)],
  heplerSuit: [page(1154319)],
  // *She looks up from the slowly rotating rabbit on a spit* ... / Hepler sent me to ask about Shipwrecks... / ... an Ice Wyrm Scale ...
  cousteau: [page(1154287, [1154288, 2]), page(1154289, [1154290, 3]), page(1154291)],
  cousteauScale: [page(1154292)],
  cousteauPlans: [page(1154293)],
  josef: [page(1154294, [1154295, 2]), page(1154296, [1154297, 3]), page(1154298)],
  josefDone: [page(1154299)],
  madeline: [page(1154300, [1154301, 2]), page(1154335)],
  madelineDone: [page(1154302)],
  zalia: [
    page(1154311, [1154312, 2]),
    page(1154313, [1154314, 3]),
    page(1154315, [1154316, 4]),
    page(1154317),
  ],
  zaliaDone: [page(1154318)],
  champ: [
    page(1154303, [1154304, 2]),
    page(1154305, [1154306, 3]),
    page(1154307, [1154308, 4]),
    page(1154309),
  ],
  champDone: [page(1154310)],
};

/** The people of the chain, by kind: where they stand, and their place in it. */
export const PEOPLE = [
  { kind: 'heplerpaulson', map: TRAMMEL, x: 2039, y: 2842, z: 0 }, // the Sons of the Sea, Trinsic
  { kind: 'cousteauperron', map: TRAMMEL, x: 5212, y: 2314, z: 28 }, // her camp in the frozen north
  { kind: 'josefskimmons', map: TRAMMEL, x: 2630, y: 2092, z: 10 }, // the Cutlass Smithing, Buccaneer's Den
  { kind: 'madelineharte', map: TRAMMEL, x: 1364, y: 3780, z: 0 }, // the Adventurer's Needle, Jhelom
  { kind: 'gipsygemologist', map: ILSHENAR, x: 1509, y: 618, z: -16 }, // the gypsy camp, Ilshenar
  { kind: 'champhuthwait', map: TRAMMEL, x: 2995, y: 635, z: 0 }, // the Adventurer's Supply, Vesper
] as const;

/** Each craftsman: what they want, what they make of it, and their conversations. */
export const CRAFTSMEN: Readonly<
  Record<string, { wants: string; makes: string; gargish?: string; story: string; done: string }>
> = {
  josefskimmons: {
    wants: 'orcish schematics',
    makes: 'nictitating lens',
    gargish: 'gargish nictitating lens',
    story: 'josef',
    done: 'josefDone',
  },
  madelineharte: {
    wants: 'willem hartes hat',
    makes: 'canvass robe',
    story: 'madeline',
    done: 'madelineDone',
  },
  gipsygemologist: { wants: 'aqua gem', makes: 'aqua pendant', story: 'zalia', done: 'zaliaDone' },
  champhuthwait: {
    wants: 'mercutios cutlass',
    makes: 'boots of ballast',
    story: 'champ',
    done: 'champDone',
  },
};

/** The four pieces of the Salvager's Suit. */
export const SUIT = [
  ['nictitating lens', 'gargish nictitating lens'],
  ['canvass robe'],
  ['aqua pendant'],
  ['boots of ballast'],
] as const;

/** A rectangle: [x, y, width, height]. */
export type Rect = readonly [number, number, number, number];
export const inRect = (rect: Rect, x: number, y: number): boolean =>
  x >= rect[0] && y >= rect[1] && x < rect[0] + rect[2] && y < rect[1] + rect[3];

/** The places. */
export const PLACES = {
  /** Gravewater Lake under the water, in Malas: only the suited go in. */
  underwater: { map: MALAS, rects: [[1698, 1567, 5, 60] as Rect, [1687, 1627, 26, 26] as Rect] },
  /** The wreck of the BMV Ararat and the sea floor about it: no magic carries anyone in or out. */
  wreck: { map: TRAMMEL, rects: [[6251, 1613, 222, 200] as Rect] },
  /** Cousteau Perron's house in Britain: no magic in or out. */
  house: { map: TRAMMEL, rects: [[1648, 1544, 8, 8] as Rect] },
} as const;

/** What comes for one of its step who goes looking for it: where, what it leaves them, and how long it stays. */
export const BOSSES = [
  {
    kind: 'icewyrm',
    name: 'Ice Wyrm', // in Ice
    map: TRAMMEL,
    area: [5799, 232, 15, 15] as Rect,
    at: { x: 5805, y: 240, z: 0 },
    step: 'cousteau' as Step,
    drop: 'ice wyrm scale',
    minutes: 60,
  },
  {
    kind: 'mercutiotheunsavory',
    name: 'Mercutio The Unsavory', // the ruins southwest of Vesper
    map: TRAMMEL,
    area: [2580, 1112, 8, 13] as Rect,
    at: { x: 2582, y: 1118, z: 0 },
    step: 'components' as Step,
    drop: 'mercutios cutlass',
    minutes: 60,
  },
  {
    kind: 'djinn',
    name: 'Djinn', // the sandy paths about the gypsy camp
    map: ILSHENAR,
    area: [1724, 508, 18, 22] as Rect,
    at: { x: 1732, y: 520, z: 8 },
    step: 'components' as Step,
    drop: 'aqua gem',
    minutes: 60,
  },
  {
    kind: 'obsidianwyvern',
    name: 'Obsidian Wyvern', // in Destard
    map: TRAMMEL,
    area: [5133, 959, 10, 12] as Rect,
    at: { x: 5136, y: 966, z: 0 },
    step: 'components' as Step,
    drop: 'willem hartes hat',
    minutes: 60,
  },
  {
    kind: 'orcengineer',
    name: 'Orc Engineer', // the Orc Cave outside Yew
    map: TRAMMEL,
    area: [5308, 1964, 11, 11] as Rect,
    at: { x: 5311, y: 1968, z: 0 },
    step: 'components' as Step,
    drop: 'orcish schematics',
    minutes: 10,
  },
] as const;

/** The things a creature of the chain leaves to whoever fought it: Anshu's key, the Shadowlord's chance of an artifact. */
export const ANSHU = { at: { x: 105, y: 38, z: -28 }, minutes: 60, platesAgain: 10 } as const;
export const SHADOWLORD = { at: { x: 6417, y: 1649, z: 0 }, minutes: 180 } as const;
/** Where a drain of the Shadowlord's may throw one: about the cargo hold, or where he stands. */
export const SHADOWLORD_THROWS = [
  [6431, 1664],
  [6432, 1634],
  [6401, 1657],
  [6401, 1637],
] as const;

/** The Shadowlord's artifacts, any one alike. */
export const SHADOWLORD_ARTIFACTS = [
  'abhorrence',
  'captain johnes blade',
  'craven',
  'equivocation',
  'gargish captain johnes blade',
  'gargish equivocation',
  'gargish pincer',
  'pincer',
] as const;

/** The Sorcerer's Dungeon's five pure reagents: each plate's (from north to south), and where each is found. */
export const REAGENTS = [
  { kind: 'perfect black pearl', plate: 47, clue: 1154249, at: { x: 161, y: 63, z: -21 } },
  { kind: 'bursting brimstone', plate: 46, clue: 1154250, at: { x: 125, y: 9, z: -28 } },
  { kind: 'bright daemon blood', plate: 45, clue: 1154251, at: { x: 149, y: 26, z: -28 } },
  { kind: 'mighty mandrake', plate: 44, clue: 1154252, at: { x: 98, y: 36, z: -18 } },
  { kind: 'burly bone', plate: 43, clue: 1154253, at: { x: 159, y: 7, z: -23 } },
] as const;
export const PLATE_X = 101;
export const PLATE_Z = -22;
export const SORCERERS_CHEST = { x: 100, y: 41, z: -22 } as const;

/** The wreck's four storage lockers, each holding one part of the winch. */
export const LOCKERS = [
  { part: 'fly wheel', label: 1154427, x: 6421, y: 1753, z: 0 },
  { part: 'bearing assembly', label: 1154430, x: 6441, y: 1753, z: 0 },
  { part: 'power core', label: 1154429, x: 6441, y: 1733, z: 0 },
  { part: 'wire spool', label: 1154428, x: 6421, y: 1733, z: 0 },
] as const;
export const WINCH_PARTS = ['fly wheel', 'wire spool', 'power core', 'bearing assembly'] as const;
/** The winch's words for each part, there and missing. */
export const WINCH_LINES: Readonly<Record<string, readonly [number, number]>> = {
  'fly wheel': [1154448, 1154432],
  'wire spool': [1154449, 1154434],
  'power core': [1154450, 1154435],
  'bearing assembly': [1154451, 1154436],
};
export const WINCH = { x: 6310, y: 1704, z: 0 } as const;
export const LEVER = { x: 6310, y: 1705, z: 0 } as const;
export const HATCH = { x: 6303, y: 1711, z: 10, open: 1, fallsTo: { x: 6415, y: 1647, z: 0 } };
/** The hatch's tiles, about its middle: two blocks of four by six either side, with a walk between. */
export const HATCH_TILES: readonly (readonly [number, number])[] = [
  -4, -3, -2, -1, 2, 3, 4, 5,
].flatMap((dx) => [-6, -5, -4, -3, -2, -1, 2, 3, 4, 5, 6, 7].map((dy) => [dx, dy] as const));

/** Ways about the wreck that are stepped on, and where each leads. */
export const PADS: readonly {
  from: readonly [number, number, number];
  to: readonly [number, number, number];
}[] = [
  { from: [6321, 1710, -35], to: [6445, 1743, 0] },
  { from: [6321, 1711, -35], to: [6445, 1743, 0] },
  ...[1741, 1742, 1743, 1744, 1745].map((y) => ({
    from: [6447, y, 1] as const,
    to: [6322, 1710, -35] as const,
  })),
];

/** Ladders and the rope, used from two tiles: where each stands, its look, and where it leads (the rope to the lake's surface, in Malas). */
export const LADDERS = [
  { at: [6431, 1699, 0], graphic: 0x08a6, to: [6302, 1672, 0], map: TRAMMEL },
  { at: [6304, 1672, -5], graphic: 0x08a6, to: [6432, 1699, 0], map: TRAMMEL },
  { at: [6400, 1656, 0], graphic: 0x08a1, to: [6292, 1720, 0], map: TRAMMEL },
  { at: [6278, 1773, 0], graphic: 0x14fa, to: [1699, 1646, -115], map: MALAS },
] as const;

/** The whirlpool in the lake, down to the wreck. */
export const WHIRLPOOL = { at: [1700, 1638, -115], to: [6274, 1787, 0] } as const;

/** The signs. */
export const SIGNS = [
  { map: TRAMMEL, at: [6400, 1658, 0], graphic: 0xbd2, words: 1154461 }, // Use Ladder to Return to Foredeck
  { map: TRAMMEL, at: [6278, 1773, 0], graphic: 0xbcf, words: 1154492 }, // Use the rope to return to the surface
  { map: MALAS, at: [1698, 1566, -110], graphic: 0xbd1, words: 1154463 }, // Warning! Only those with proper gear may enter the lake...
] as const;

/** The scrolls lying about, each its title, author and words. */
export const SCROLLS = [
  {
    kind: 'captains log',
    title: 1154469,
    author: 1154470,
    words: 1154490,
    map: TRAMMEL,
    at: [6430, 1743, 0],
  },
  {
    kind: 'willem hartes letter',
    title: 1154394,
    author: 1154417,
    words: 1154395,
    map: TRAMMEL,
    at: [1359, 3779, 7],
  },
  {
    kind: 'madeline hartes letter',
    title: 1154394,
    author: 1154466,
    words: 1154399,
    map: TRAMMEL,
    at: [1359, 3780, 7],
  },
  {
    kind: 'liam defoes letter',
    title: 1154396,
    author: 1154418,
    words: 1154397,
    map: TRAMMEL,
    at: [1364, 3778, 1],
  },
  {
    kind: 'champs calculations',
    title: 1154400,
    author: 1154419,
    words: 1154401,
    map: TRAMMEL,
    at: [2997, 632, 9],
  },
  {
    kind: 'champs suspicions',
    title: 1154402,
    author: 1154419,
    words: 1154403,
    map: TRAMMEL,
    at: [2993, 632, 14],
  },
  {
    kind: 'champs sealed letters',
    title: 1154404,
    author: 1154419,
    words: 1154406,
    map: TRAMMEL,
    at: [2992, 636, 5],
  },
  {
    kind: 'mercutios ledger',
    title: 1154407,
    author: 1154420,
    words: 1154408,
    map: TRAMMEL,
    at: [2580, 1118, 5],
  },
  {
    kind: 'mercutios journal',
    title: 1094837,
    author: 1154420,
    words: 1154409,
    map: TRAMMEL,
    at: [2578, 1120, 0],
  },
  {
    kind: 'josefs private journal',
    title: 1154390,
    author: 1154416,
    words: 1154391,
    map: TRAMMEL,
    at: [2632, 2085, 21],
  },
  {
    kind: 'request for information',
    title: 1154392,
    author: 1154415,
    words: 1154393,
    map: TRAMMEL,
    at: [2632, 2081, 12],
  },
  {
    kind: 'trinsic tribune',
    title: 1154388,
    author: 1154376,
    words: 1154389,
    map: TRAMMEL,
    at: [2636, 2082, 16],
  },
  {
    kind: 'master thinker schematics',
    title: 1154384,
    author: 1154415,
    words: 1154385,
    map: TRAMMEL,
    at: [1649, 1547, 54],
  },
  {
    kind: 'magical reagents scroll',
    title: 1154328,
    author: 1154415,
    words: 1154329,
    map: ILSHENAR,
    at: [101, 42, -22],
  },
] as const;
/** Cousteau's note, given with the plans (not placed). */
export const NOTE = { kind: 'cousteaus note', title: 1154262, words: 1154263 } as const;

/** Cousteau Perron's house in Britain: its door, and the three things to look at inside. */
export const HOUSE = {
  door: { x: 1651, y: 1551, z: 25, graphic: 0x06a9 },
  clues: [
    { clue: 'book', graphic: 0x42bf, hue: 0, x: 1651, y: 1549, z: 49, says: 1154222 },
    { clue: 'pants', graphic: 0x1539, hue: 2017, x: 1651, y: 1545, z: 47, says: 1154221 },
    { clue: 'tunic', graphic: 0x1fa2, hue: 398, x: 1653, y: 1549, z: 47, says: 1154221 },
  ],
  scenery: [
    [0xb7f, 1651, 1549, 45],
    [0xb80, 1652, 1549, 45],
    [0xb7e, 1653, 1549, 45],
  ],
} as const;

/** Cousteau's camp in the frozen north: a fire with a spit, furs and stones, about 5211, 2312. */
export const CAMP: readonly (readonly [number, number, number, number])[] = [
  [2602, 1, 2, 0],
  [7828, 1, 3, 3],
  [4602, 0, 1, 0],
  [4601, -1, 1, 0],
  [1560, 0, 0, 26],
  [1560, 1, 0, 26],
  [1560, 2, 0, 26],
  [1537, 0, 1, 14],
  [1537, -1, 1, 14],
  [1537, 1, 1, 14],
  [1544, 1, 0, 22],
  [1544, -1, 0, 22],
  [1544, 0, 0, 22],
  [740, 0, -2, 0],
  [740, -1, -2, 0],
  [741, -2, -1, 0],
  [741, -2, 0, 0],
  [738, -2, 1, 0],
  [734, 1, 1, 0],
  [736, 1, 0, 0],
  [736, 1, -1, 0],
  [739, 1, -2, 0],
  [6571, 1, 3, 3],
  [4012, 1, 3, 0],
];
export const CAMP_AT = { x: 5211, y: 2312, z: 28 } as const;

/** Ice crystals by the ice wyrm's lair. */
export const ICE_CRYSTALS: readonly (readonly [number, number, number])[] = [
  [5799, 234, -5],
  [5799, 235, -4],
  [5800, 236, -8],
  [5802, 234, -4],
  [5801, 239, -7],
  [5801, 240, -4],
  [5803, 243, -2],
  [5806, 244, -6],
  [5807, 240, -2],
  [5808, 237, -3],
];
export const ICE_CRYSTAL_LOOKS = [0x2208, 0x221d, 0x2fdc, 0x2228, 0x2209, 0x2fdd] as const;

/** The wreck's doors, its winch's scenery, and the lake's ankh and hitching post. */
export const WRECK_DOORS: readonly (readonly [number, number, number])[] = [
  [0x06dd, 6427, 1735],
  [0x06dd, 6427, 1752],
  [0x06e1, 6435, 1735],
  [0x06e1, 6435, 1752],
  [0x06d5, 6431, 1727],
  [0x06d7, 6432, 1727],
];
export const WINCH_SCENERY: readonly (readonly [number, number, number, number])[] = [
  [0x1eaf, 6310, 1704, 11],
  [0x1ed5, 6310, 1705, -5],
  [0x10a4, 6310, 1703, 8],
  [0x2e3d, 6311, 1703, 19],
  [0x3a8, 6309, 1704, 20],
  [0x3a8, 6310, 1704, 20],
  [0x3a6, 6309, 1703, 24],
  [0x3a6, 6310, 1703, 24],
];
export const LAKESIDE = {
  ankh: { graphic: 0x3, x: 1694, y: 1562, z: -109 },
  post: { graphic: 0x14e8, x: 1702, y: 1552, z: -109 },
} as const;

/** The salvage hook: how long it sinks, and what it may bring up. */
export const HOOK = {
  ticks: 14,
  tickSeconds: 1.25,
  /** Three times in ten the remains, three times in ten the deep's creatures, else nothing. */
  remains: 0.3,
  monsters: 0.6,
  creatures: ['seaserpent', 'deepseaserpent', 'waterelemental', 'kraken'],
  /** How long what it brings up stays. */
  creatureMinutes: 30,
} as const;

/** The barrels about a storage locker: a ring of eight about it, and seventy-two in a square of nine about those. */
export const BARREL_HITS = 60;
export const LOCKER_RESTART_MINUTES = 10;
export const LOCKER_KEY_SECONDS = 300;

/** How long each quest thing lasts, in seconds. */
export const LIFESPANS: Readonly<Record<string, number>> = {
  'broken shipwreck remains': 3600,
  'map to an unknown shipwreck': 3600,
  'ice wyrm scale': 3600,
  'salvager suit plans': 18000,
  'orcish schematics': 3600,
  'aqua gem': 3600,
  'perfect black pearl': 3600,
  'bursting brimstone': 3600,
  'bright daemon blood': 3600,
  'mighty mandrake': 3600,
  'burly bone': 3600,
  'strongbox key': 3600,
  'locker key': LOCKER_KEY_SECONDS,
  'fly wheel': 18000,
  'wire spool': 18000,
  'power core': 18000,
  'bearing assembly': 18000,
  'willem hartes hat': 3600,
  'mercutios cutlass': 18000,
};
