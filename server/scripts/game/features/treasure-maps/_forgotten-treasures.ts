/**
 * The treasure hunting of Endless Journey's Publish 105, "Forgotten
 * Treasures" (18 June 2019): what game/features/treasure-maps/index.ts and
 * game/features/treasure-maps/forgotten-treasures.ts ask of a map and its chest from that
 * era on. The seven levels of before became five, each map leads to the
 * treasure of one of five professions ("A Tattered Treasure Map Leading to a
 * Mage's Hoard"), the Valley of Eodon has maps of its own, and a chest is
 * filled by its level, its profession, its quality and its facet.
 *
 * Where the publish gives numbers they are its own (the levels, the
 * conversion, the guardians' redistribution); the rest are uo.com's
 * Treasure Maps page (decoding, digging, the guardians by facet, the locks
 * and Magic Unlock), and where neither says (amounts, chances, the
 * disarming's times) the numbers kept by the game's own reference servers
 * are taken, their slips put right as the notes have it.
 */

import type { Artifact } from '../../creatures/_paragon-artifacts.ts';

/** The facets, by map number. */
export const FELUCCA = 0;
export const TRAMMEL = 1;
export const ILSHENAR = 2;
export const MALAS = 3;
export const TOKUNO = 4;
export const TER_MUR = 5;

/** The five levels, 1 to 5 (a youthful map stays level 0). */
export const STASH = 1;
export const SUPPLY = 2;
export const CACHE = 3;
export const HOARD = 4;
export const TROVE = 5;
export const LEVEL_NAMES = ['youthful', 'Stash', 'Supply', 'Cache', 'Hoard', 'Trove'] as const;

/**
 * A level of before as Publish 105 has it: 1 → Stash, 2 and 3 → Supply, 4
 * and 5 → Cache, 6 → Hoard, 7 → Trove ("Seven old levels were reduced to
 * five"). What creatures carry is still by their old level, converted as it
 * drops ("Drop sources are unchanged"); a youthful map stays one.
 */
export function convertLevel(old: number): number {
  if (old <= 0) return 0;
  if (old === 1) return STASH;
  if (old <= 3) return SUPPLY;
  if (old <= 5) return CACHE;
  if (old === 6) return HOARD;
  return TROVE;
}

/** The professions a chest is themed by, in the order their words come. */
export const PACKAGES = ['artisan', 'assassin', 'mage', 'ranger', 'warrior'] as const;
export type Package = (typeof PACKAGES)[number];
/** Who the treasure was: "a Mage" (1158986 and on) in "A Treasure Map Leading to a Mage's Hoard". */
export const PACKAGE_WHO: Readonly<Record<Package, string>> = {
  artisan: 'an Artisan',
  assassin: 'an Assassin',
  mage: 'a Mage',
  ranger: 'a Ranger',
  warrior: 'a Warrior',
};
export const PACKAGE_CLILOC: Readonly<Record<Package, number>> = {
  artisan: 1158989,
  assassin: 1158987,
  mage: 1158986,
  ranger: 1158990,
  warrior: 1158988,
};

/** A map's name, by the client's words: 1158975 and on undecoded ("A Tattered Treasure Map Leading to ~1_TYPE~'s Stash"), 1158980 and on decoded. */
export const NAME_TATTERED = 1158975;
export const NAME_DECODED = 1158980;
/** The words of a facet in a map's tooltip: "for somewhere in Felucca" and on. */
export const FACET_CLILOC: Readonly<Record<number, number>> = {
  [FELUCCA]: 1041502,
  [TRAMMEL]: 1041503,
  [ILSHENAR]: 1060850,
  [MALAS]: 1060851,
  [TOKUNO]: 1115645,
  [TER_MUR]: 1115646,
};
export const EODON_CLILOC = 1158985;

/** The Cartography it takes to decode a map of each level (uo.com: "~27.0, 70.0, 90.0, 100, 100"). */
export const DECODE_SKILL = [0, 27, 70, 90, 100, 100] as const;
/** How near the chest a dig must be, by the digger's Cartography: a step, two from 51, three from 81, four at 100. */
export const digReach = (cartography: number): number =>
  cartography >= 100 ? 4 : cartography >= 81 ? 3 : cartography >= 51 ? 2 : 1;

/** The three qualities a chest may be, set at the dig; each its own look. */
export const QUALITIES = ['rusty', 'standard', 'gold'] as const;
export type Quality = (typeof QUALITIES)[number];
export const QUALITY_GRAPHIC: Readonly<Record<Quality, number>> = {
  rusty: 0xa306,
  standard: 0xa304,
  gold: 0xa308,
};
/**
 * A chest's quality by its digger's Cartography: gold where a roll up to a
 * hundred times its level comes under the skill, standard where another
 * comes under twice it, rusty otherwise.
 */
export function qualityFor(level: number, cartography: number, roll: () => number): Quality {
  const most = 100 * Math.max(1, level);
  if (Math.floor(roll() * most) <= cartography) return 'gold';
  if (Math.floor(roll() * most) <= cartography * 2) return 'standard';
  return 'rusty';
}

/**
 * The lock of each level's chest: the Lockpicking it takes to try (uo.com's
 * least, 11, 76, 84, 92 and 100), checked from ten below that to forty above.
 * Magic Unlock opens a Stash, a Supply or a Cache only, with 50, 80 and 100
 * Magery; a Hoard or a Trove only a lockpick.
 */
export const LOCK_SKILL = [0, 11, 76, 84, 92, 100] as const;
export const UNLOCK_MAGERY: readonly (number | undefined)[] = [
  undefined,
  50,
  80,
  100,
  undefined,
  undefined,
];
/** Each level's trap: an explosion of so much power and level, its fire 10 to 30 a level on whoever sets it off. */
export const TRAP_POWER = [0, 25, 75, 125, 150, 170] as const;
export const TRAP_LEVEL = [0, 1, 3, 5, 6, 7] as const;
/** At 100 Remove Trap a trap gives way for certain once so long has passed since the dig, by level, in seconds. */
export const SURE_DISARM_SECONDS = [0, 20, 60, 180, 420, 540] as const;
/** How often a disarming is tried, in seconds, and how far from the chest it may be kept up. */
export const DISARM_TICK = 10;
export const DISARM_REACH = 16;
/** An Ancient Chest Guardian's buffs: a paragon's. */
export const ANCIENT_GUARDIAN = {
  name: 'Ancient Chest Guardian',
  hue: 1960,
  hits: 5,
  str: 1.05,
  int: 1.2,
  dex: 1.2,
  skills: 1.2,
} as const;
/** How long a dug-up chest stays, in hours (uo.com: "roughly 1 hour after being raised"). */
export const CHEST_HOURS = 1;
/** How many come up about a chest as it rises, and how often one is a guardian rather than a creature of the place. */
export const SPAWNS = [4, 8] as const;
export const GUARDIAN_CHANCE = 0.7;
/** How far a guardian may stray from its chest before it is brought back. */
export const GUARDIAN_LEASH = 25;
/** How long a decoded map's spot holds, in days, before it is tattered again with a new one. */
export const RESET_DAYS = 30;

/**
 * What comes up about a chest, by facet and level (Stash first), as uo.com
 * gives them. The tameable ones are never guardians.
 */
const BRITANNIA = [
  ['mongbat', 'ratman', 'headless one', 'skeleton', 'zombie'],
  [
    'air elemental',
    'dread spider',
    'earth elemental',
    'fire elemental',
    'gargoyle',
    'gazer',
    'hell hound',
    'lich',
    'evil mage',
    'ogre lord',
    'orc',
  ],
  [
    'blood elemental',
    'daemon',
    'dread spider',
    'elder gazer',
    'lich lord',
    'ogre lord',
    'poison elemental',
  ],
  [
    'ancient wyrm',
    'balron',
    'blood elemental',
    'poison elemental',
    'titan',
    'greater dragon',
    'cold drake',
    'dragon wolf',
  ],
  [
    'ancient wyrm',
    'balron',
    'blood elemental',
    'poison elemental',
    'titan',
    'greater dragon',
    'cold drake',
    'frost dragon',
  ],
];
export const EODON = 'eodon';
export const GUARDIANS: Readonly<Record<number | typeof EODON, readonly (readonly string[])[]>> = {
  [FELUCCA]: BRITANNIA,
  [TRAMMEL]: BRITANNIA,
  [ILSHENAR]: [
    BRITANNIA[0]!,
    BRITANNIA[1]!,
    [
      'daemon',
      'dark guardian',
      'dread spider',
      'elder gazer',
      'exodus minion',
      'gargoyle destroyer',
      'gargoyle enforcer',
      'lich lord',
      'ogre lord',
      'poison elemental',
    ],
    ['exodus minion', 'gargoyle destroyer', 'titan', 'changeling', 'enslaved satyr', 'dragon wolf'],
    ['exodus minion', 'gargoyle destroyer', 'titan', 'renegade changeling', 'enslaved satyr'],
  ],
  [MALAS]: [
    BRITANNIA[0]!,
    BRITANNIA[1]!,
    [
      'daemon',
      'dread spider',
      'elder gazer',
      'lich lord',
      'ogre lord',
      'ravager',
      'wanderer of the void',
    ],
    [
      'devourer',
      'rotting corpse',
      'wanderer of the void',
      'minotaur captain',
      'minotaur scout',
      'dragon wolf',
    ],
    [
      'devourer',
      'rotting corpse',
      'wanderer of the void',
      'minotaur captain',
      'minotaur scout',
      'minotaur general',
    ],
  ],
  [TOKUNO]: [
    BRITANNIA[0]!,
    BRITANNIA[1]!,
    [
      'daemon',
      'devourer',
      'dread spider',
      'elder gazer',
      'fan dancer',
      'lich lord',
      'ogre lord',
      'revenant lion',
      'ronin',
      'rune beetle',
    ],
    [
      'rune beetle',
      'lady of the snow',
      'yomotsu elder',
      'yomotsu priest',
      'yomotsu warrior',
      'hiryu',
      'oni',
      'dragon wolf',
    ],
    [
      'rune beetle',
      'lady of the snow',
      'yomotsu elder',
      'yomotsu priest',
      'yomotsu warrior',
      'hiryu',
      'oni',
      'yamandon',
    ],
  ],
  [TER_MUR]: [
    ['mongbat', 'ratman', 'headless one', 'skeleton', 'clockwork scorpion', 'corrosive slime'],
    ['acid slug', 'slith', 'water elemental', 'leather wolf', 'stone slith', 'toxic slith'],
    [
      'blood worm',
      'fire ant',
      'kepetch',
      'lava elemental',
      'maddening horror',
      'stone slith',
      'toxic slith',
    ],
    ['lava elemental', 'greater poison elemental', 'enraged earth elemental', 'fire daemon'],
    [
      'lava elemental',
      'greater poison elemental',
      'enraged earth elemental',
      'fire daemon',
      'enraged colossus',
    ],
  ],
  // The Valley of Eodon's own: uo.com's "Infernal Fire Elemental" is Infernus and a fire elemental here.
  [EODON]: [
    ['myrmidex larvae', 'silverback gorilla', 'panther', 'wild tiger'],
    ['acid elemental', 'sand vortex', 'lion', 'sabertoothed tiger'],
    ['infernus', 'fire elemental', 'dimetrosaur', 'saurosaurus'],
    ['kotl automaton', 'myrmidex drone', 'allosaurus', 'triceratops'],
    ['anchisaur', 'allosaurus', 'sand vortex'],
  ],
};

/** Where in the Valley of Eodon a map's treasure may lie (Ter Mur's map), and how far its maps reach. */
export const EODON_STRETCHES: readonly (readonly [number, number, number, number])[] = [
  [259, 1400, 354, 510],
  [688, 1440, 46, 88],
  [613, 1466, 65, 139],
  [678, 1568, 43, 40],
  [613, 1720, 91, 72],
  [618, 1792, 44, 273],
  [662, 1969, 84, 166],
  [754, 1963, 100, 65],
  [174, 1540, 85, 420],
];
export const EODON_EDGES = { x: [63, 959], y: [1344, 2239] } as const;
export const EODON_MAP_SIZE = 200;

// ---- what a chest holds ------------------------------------------------------------------------

/** The facet a chest's arms are of: Britannia's (Felucca and Trammel), each other's, and the Valley's. */
export type ArmsFacet = 'britannia' | 'ilshenar' | 'malas' | 'tokuno' | 'termur' | 'eodon';
export const armsFacet = (facet: number, eodon: boolean): ArmsFacet =>
  eodon
    ? 'eodon'
    : facet === ILSHENAR
      ? 'ilshenar'
      : facet === MALAS
        ? 'malas'
        : facet === TOKUNO
          ? 'tokuno'
          : facet === TER_MUR
            ? 'termur'
            : 'britannia';

type ByFacet = Partial<Record<ArmsFacet, readonly string[]>> & { britannia: readonly string[] };
/** A list by facet: its own where it has one, Britannia's otherwise. */
export const byFacet = (lists: ByFacet, facet: ArmsFacet): readonly string[] =>
  lists[facet] ?? lists.britannia;

const ARTISAN_TOOLS = [
  'hammer pick',
  'sledge hammer weapon',
  'smith hammer',
  'war axe',
  'war hammer',
  'axe',
  'battle axe',
  'double axe',
  'executioners axe',
  'hatchet',
  'large battle axe',
  'ornate axe',
  'two handed axe',
  'pickaxe',
];
const BLADES = ['dagger', 'kryss', 'cleaver', 'cutlass'];
const BOWS = [
  'bow',
  'crossbow',
  'heavy crossbow',
  'composite bow',
  'butcher knife',
  'skinning knife',
];
const POLES = [
  'lance',
  'pike',
  'pitchfork',
  'short spear',
  'war fork',
  'club',
  'mace',
  'maul',
  'war axe',
  'bardiche',
  'broadsword',
  'crescent blade',
  'halberd',
  'longsword',
  'scimitar',
  'viking sword',
];
/** "Equipment matches the package's profession and the facet's release era": each profession's weapons. */
export const WEAPONS: Readonly<Record<Package, ByFacet>> = {
  artisan: { britannia: ARTISAN_TOOLS, termur: [...ARTISAN_TOOLS, 'dual short axes'] },
  assassin: {
    britannia: [...BLADES, 'elven machete'],
    termur: BLADES,
    eodon: [...BLADES, 'bladed whip', 'barbed whip', 'spiked whip'],
  },
  mage: { britannia: ['black staff', 'shepherds crook', 'gnarled staff', 'quarter staff'] },
  ranger: {
    britannia: BOWS,
    ilshenar: [...BOWS, 'soul glaive'],
    // "Ranger Malas maps suit Repeating Crossbows".
    malas: [...BOWS, 'elven composite longbow', 'repeating crossbow'],
    termur: [...BOWS, 'gargish butcher knife', 'cyclone', 'soul glaive'],
  },
  warrior: { britannia: POLES, tokuno: [...POLES, 'bokuto', 'daisho'] },
};

const HATS = [
  'bonnet',
  'cap',
  'circlet',
  'elven glasses',
  'feathered hat',
  'flower garland',
  'jester hat',
  'skull cap',
  'straw hat',
  'tall straw hat',
  'wide brim hat',
];
const MAIL = [
  'chain legs',
  'chain coif',
  'chain chest',
  'ringmail legs',
  'ringmail gloves',
  'ringmail chest',
  'ringmail arms',
  'bandana',
];
const LEATHER = [
  'leather arms',
  'leather chest',
  'leather legs',
  'leather gloves',
  'leather gorget',
];
const LEAVES = [
  'leaf gloves',
  'leaf legs',
  'leaf tonlet',
  'leaf gorget',
  'leaf arms',
  'leaf chest',
];
const STUDDED = [
  'studded legs',
  'studded gorget',
  'studded gloves',
  'studded chest',
  'studded bustier arms',
  'studded arms',
];
const HIDES = [
  'hide pants',
  'hide pauldrons',
  'hide gorget',
  'hide female chest',
  'hide chest',
  'hide gloves',
];
const PLATE = [
  'plate legs',
  'plate helm',
  'plate gorget',
  'plate gloves',
  'plate chest',
  'plate arms',
  'bascinet',
  'close helm',
  'helmet',
  'leather cap',
  'norse helm',
  'tricorne hat',
  'bronze shield',
  'buckler',
  'chaos shield',
  'heater shield',
  'metal kite shield',
  'metal shield',
  'order shield',
  'wooden kite shield',
];
export const ARMOUR: Readonly<Record<Package, ByFacet>> = {
  artisan: { britannia: HATS, eodon: [...HATS, 'chefs toque'] },
  assassin: {
    britannia: MAIL,
    tokuno: [
      ...MAIL,
      'leather suneate',
      'leather mempo',
      'leather jingasa',
      'leather hiro sode',
      'leather haidate',
      'leather do',
    ],
  },
  mage: {
    britannia: [...LEAVES, ...LEATHER, 'wizards hat'],
    malas: [
      ...LEAVES,
      ...LEATHER,
      'wizards hat',
      'bone legs',
      'bone helm',
      'bone gloves',
      'bone chest',
      'bone arms',
    ],
    termur: [...LEATHER, 'wizards hat'],
    eodon: [...LEATHER, 'wizards hat'],
  },
  ranger: {
    britannia: [...HIDES, ...STUDDED, 'raven helm', 'vulture helm', 'winged helm'],
    tokuno: STUDDED,
    termur: [
      ...HIDES,
      ...STUDDED,
      'gargish leather kilt',
      'gargish leather legs',
      'gargish leather arms',
      'gargish leather chest',
    ],
    eodon: [
      ...STUDDED,
      'tiger pelt skirt',
      'tiger pelt shorts',
      'tiger pelt legs',
      'tiger pelt long skirt',
      'tiger pelt helm',
      'tiger pelt chest',
      'tiger pelt collar',
      'tiger pelt bustier',
      'vulture helm',
      'tribal mask',
    ],
  },
  warrior: {
    britannia: PLATE,
    malas: [...PLATE, 'dragon helm', 'dragon gloves', 'dragon chest', 'dragon arms', 'dragon legs'],
    tokuno: [
      ...PLATE,
      'plate suneate',
      'plate mempo',
      'plate hiro sode',
      'plate hatsuburi',
      'plate haidate',
      'plate do',
      'plate battle kabuto',
      'decorative plate kabuto',
      'light plate jingasa',
      'small plate jingasa',
    ],
    termur: [
      ...PLATE,
      'gargish plate arms',
      'gargish plate chest',
      'gargish plate kilt',
      'gargish plate legs',
      'gargish stone kilt',
      'gargish stone legs',
      'gargish stone arms',
      'gargish stone chest',
    ],
    eodon: [
      ...PLATE,
      'dragon turtle hide helm',
      'dragon turtle hide legs',
      'dragon turtle hide chest',
      'dragon turtle hide bustier',
      'dragon turtle hide arms',
    ],
  },
};
export const JEWELS: ByFacet = {
  britannia: ['gold ring', 'gold bracelet', 'silver ring', 'silver bracelet'],
  termur: ['gold ring', 'gold bracelet', 'silver ring', 'silver bracelet', 'gargish bracelet'],
};

/** How many pieces of magic arms a chest holds by level, one more for each other in the finder's party half the time. */
export const EQUIPMENT = [0, 6, 8, 12, 18, 36] as const;
/** Their budget: from 250 to what Imbuing lets the piece hold (and 100 more) in a Stash or a Supply, 500 to 1,300 deeper. */
export const budgetRange = (level: number, mostWeight: number): readonly [number, number] =>
  level <= SUPPLY ? [250, Math.max(250, mostWeight + 100)] : [500, 1300];

/** Gold, in its own bag, by level, in piles of 20,000 at most. */
export const GOLD = [
  [0, 0],
  [10000, 40000],
  [20000, 50000],
  [30000, 60000],
  [40000, 70000],
  [50000, 70000],
] as const;
export const GOLD_PILE = 20000;
/** Gems, in their own bag: of every kind so many, by quality (rusty 7; standard 7 or 9; gold 7, 9 or 11), and five more a level after the Stash. */
export const GEM_BASE: Readonly<Record<Quality, readonly number[]>> = {
  rusty: [7],
  standard: [7, 9],
  gold: [7, 9, 11],
};
export const GEMS = [
  'amber',
  'amethyst',
  'citrine',
  'diamond',
  'emerald',
  'ruby',
  'sapphire',
  'star sapphire',
  'tourmaline',
];
/** A Mage's Stash: a bag of reagents (so many by quality) of its facet: Malas's necromancers', Ter Mur's mystics', the mages' elsewhere. */
export const REAGENT_COUNT: Readonly<Record<Quality, number>> = {
  rusty: 20,
  standard: 40,
  gold: 60,
};
export const REAGENTS: Readonly<Record<'mage' | 'necro' | 'mystic', readonly string[]>> = {
  mage: [
    'black pearl',
    'bloodmoss',
    'garlic',
    'ginseng',
    'mandrake root',
    'nightshade',
    "spiders' silk",
    'sulfurous ash',
  ],
  necro: ['bat wing', 'grave dust', 'daemon blood', 'nox crystal', 'pig iron'],
  mystic: ['bone', 'daemon bone', 'dragon blood', 'fertile dirt'],
};
/** An Artisan's Stash or Supply: crafting materials (wood, metal or leather) of its quality, 50 in a Stash and 100 in a Supply. */
export const MATERIALS: Readonly<Record<Quality, readonly string[]>> = {
  rusty: [
    'spined leather',
    'oak board',
    'ash board',
    'dull copper ingot',
    'shadow iron ingot',
    'copper ingot',
  ],
  standard: [
    'horned leather',
    'yew board',
    'heartwood board',
    'bronze ingot',
    'gold ingot',
    'agapite ingot',
  ],
  gold: ['barbed leather', 'bloodwood board', 'frostwood board', 'valorite ingot', 'verite ingot'],
};
export const MATERIAL_COUNT = [0, 50, 100] as const;
/** An Artisan's Supply: its facet's special materials ("essences and Mondain's Legacy ingredients"), one to three of each by quality. */
export const SPECIAL_MATERIALS: Readonly<Partial<Record<ArmsFacet, readonly string[]>>> = {
  malas: [
    'luminescent fungi',
    'bark fragment',
    'blight',
    'corruption',
    'muculent',
    'putrefaction',
    'scourge',
    'taint',
  ],
  termur: [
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
  ],
};
export const SPECIAL_MATERIAL_COUNT: Readonly<Record<Quality, number>> = {
  rusty: 1,
  standard: 2,
  gold: 3,
};
/** An Artisan's Stash: Armor Refinement's components, so many tries by quality, each nine in ten. */
export const REFINEMENT_ROLLS: Readonly<Record<Quality, number>> = {
  rusty: 2,
  standard: 4,
  gold: 6,
};

/** The scrolls' skills by profession: transcendence (a Stash, a Hoard, a Trove), alacrity (a Supply and deeper), and power (Felucca's Cache and deeper, none for an Artisan). */
export const TRANSCENDENCE_SKILLS: Readonly<Record<Package, readonly string[]>> = {
  artisan: [
    'Arms Lore',
    'Blacksmithy',
    'Carpentry',
    'Cartography',
    'Cooking',
    'Bowcraft and Fletching',
    'Mining',
    'Tailoring',
  ],
  assassin: [
    'Anatomy',
    'Detecting Hidden',
    'Fencing',
    'Poisoning',
    'Remove Trap',
    'Snooping',
    'Stealth',
  ],
  mage: ['Magery', 'Meditation', 'Resisting Spells', 'Spellweaving'],
  ranger: ['Alchemy', 'Animal Lore', 'Animal Taming', 'Archery'],
  warrior: ['Chivalry', 'Focus', 'Parrying', 'Swordsmanship', 'Tactics', 'Wrestling'],
};
export const ALACRITY_SKILLS: Readonly<Record<Package, readonly string[]>> = {
  artisan: [
    'Arms Lore',
    'Blacksmithy',
    'Carpentry',
    'Cartography',
    'Cooking',
    'Bowcraft and Fletching',
    'Mining',
    'Tailoring',
    'Lumberjacking',
  ],
  assassin: [
    'Detecting Hidden',
    'Fencing',
    'Hiding',
    'Lockpicking',
    'Poisoning',
    'Remove Trap',
    'Snooping',
    'Stealing',
    'Stealth',
  ],
  mage: [
    'Alchemy',
    'Evaluating Intelligence',
    'Inscription',
    'Magery',
    'Meditation',
    'Spellweaving',
    'Spirit Speak',
  ],
  ranger: [
    'Animal Lore',
    'Animal Taming',
    'Archery',
    'Musicianship',
    'Peacemaking',
    'Provocation',
    'Tinkering',
    'Tracking',
    'Veterinary',
  ],
  warrior: ['Chivalry', 'Focus', 'Mace Fighting', 'Parrying', 'Swordsmanship', 'Wrestling'],
};
export const POWER_SKILLS: Readonly<Record<Package, readonly string[]>> = {
  artisan: [],
  assassin: ['Ninjitsu'],
  mage: ['Magery', 'Meditation', 'Mysticism', 'Spellweaving', 'Spirit Speak'],
  ranger: ['Animal Taming', 'Discordance', 'Provocation', 'Veterinary'],
  warrior: ['Bushido', 'Chivalry', 'Focus', 'Healing', 'Parrying', 'Swordsmanship', 'Tactics'],
};
/** A power scroll's worth by the chest's quality ("up to +10"): +5 but from a gold chest. */
export const POWER_VALUE: Readonly<Record<Quality, number>> = {
  rusty: 105,
  standard: 105,
  gold: 110,
};
/** A scroll of transcendence's worth, in tenths of a point: one to five, or to seven on Felucca. */
export const TRANSCENDENCE_TENTHS = (facet: number): readonly [number, number] =>
  facet === FELUCCA ? [1, 7] : [1, 5];

/** The chance of a decoration and of a special find, by level. */
export const DECORATION_CHANCE = [0, 0, 0.1, 0.2, 0.4, 0.5] as const;
export const SPECIAL_CHANCE = [0, 0, 0.1, 0.2, 0.5, 0.75] as const;
/** The chance of a map a level deeper, in any chest short of a Trove. */
export const DEEPER_MAP_CHANCE = 0.1;
/** A Cache's and deeper decorations by profession; on Malas a piece of a coffin in their place. */
export const DECORATIONS: Readonly<Record<Package, readonly string[]>> = {
  artisan: ['skull tiled floor deed'],
  assassin: ['ancient weapon 3'],
  mage: ['decorative hourglass'],
  ranger: ['ancient weapon 1', 'creeping vine'],
  warrior: ['ancient weapon 2'],
};
export const MALAS_DECORATIONS: readonly string[] = ['coffin piece'];
/** A Supply's decoration: one of the decorative minor artifacts, in a backpack of its own colour. */
export const DECORATIVE_MINORS: readonly string[] = [
  'candelabra of souls',
  'gold bricks',
  'phillips wooden steed',
  'ancient ship model of the hms cape',
  'admirals hearty rum',
];
export const ARTIFACT_PACK_HUE = 1278;
/** A Supply's special find by profession ("recipe" a recipe scroll), and the functional minor artifacts any may hold. */
export const SUPPLY_FINDS: Readonly<Record<Package, readonly string[]>> = {
  artisan: [
    'legendary mapmakers glasses',
    'mana phasing orb',
    'runed sash of warding',
    'shield engraving tool',
    'recipe',
  ],
  assassin: [
    'forged pardon',
    'legendary mapmakers glasses',
    'mana phasing orb',
    'runed sash of warding',
    'skeleton key',
    'master skeleton key',
    'surge shield',
  ],
  mage: ['legendary mapmakers glasses', 'mana phasing orb', 'runed sash of warding'],
  ranger: [
    'legendary mapmakers glasses',
    'mana phasing orb',
    'runed sash of warding',
    'tasty treat',
  ],
  warrior: ['legendary mapmakers glasses', 'mana phasing orb', 'runed sash of warding'],
};
export const FUNCTIONAL_MINORS: readonly string[] = [
  'arctic death dealer',
  'blaze of death',
  'burglars bandana',
  'cavorting club',
  'dread pirate hat',
  'enchanted titan leg bone',
  'gwennos harp',
  'iolos lute',
  'luna lance',
  'nights kiss',
  'nox rangers heavy crossbow',
  'polar bear mask',
  'violet courage',
  'heart of the lion',
  'cold blood',
  'alchemists bauble',
  'captain quacklebushs cutlass',
  'shield of invulnerability',
];
/** A Cache's and deeper special find: the new arms, a gargoyle's half the time; an Artisan's Cache a recipe besides. */
export const DEEP_FINDS: readonly string[] = [
  'octopus necklace',
  'skull gnarled staff',
  'skull longsword',
];
export const GARGISH_OF: Readonly<Record<string, string>> = {
  'octopus necklace': 'gargish octopus necklace',
  'skull gnarled staff': 'gargish skull gnarled staff',
  'skull longsword': 'gargish skull longsword',
};

/** An octopus necklace's gem: its colour and the client's word for it ("~1_type~ octopus necklace", 1159018). */
export const OCTOPUS_GEMS: readonly { gem: string; hue: number }[] = [
  { gem: 'star sapphire', hue: 1928 },
  { gem: 'emerald', hue: 1914 },
  { gem: 'sapphire', hue: 1926 },
  { gem: 'ruby', hue: 1911 },
  { gem: 'citrine', hue: 1955 },
  { gem: 'amethyst', hue: 1919 },
  { gem: 'tourmaline', hue: 1924 },
  { gem: 'amber', hue: 1923 },
  { gem: 'diamond', hue: 2067 },
];

/** The minor artifacts the paragons' list does not hold, as treasure chests give them. */
export const CHEST_ARTIFACTS: readonly Artifact[] = [
  {
    key: 'dread pirate hat',
    cliloc: 1063467,
    graphic: 0x171b,
    hues: [0x497],
    properties: { dexBonus: 8, hitChance: 10, nightSight: 1 },
    baseResists: { physical: 0, fire: 5, cold: 14, poison: 10, energy: 5 },
    durability: 255,
  },
  {
    key: 'cold blood',
    cliloc: 1070818,
    graphic: 0x0ec3,
    hues: [0x4f2],
    properties: { swingSpeed: 40, hitsBonus: 6, stamBonus: 6, manaBonus: 6 },
    damageKinds: { cold: 100 },
    durability: 255,
  },
  {
    key: 'captain quacklebushs cutlass',
    cliloc: 1063474,
    graphic: 0x1441,
    hues: [0x66c],
    properties: { dexBonus: 5, hitChance: 10, swingSpeed: 20, damageIncrease: 50, useBestSkill: 1 },
    durability: 255,
  },
];

/** The circuit trap's paths, by its grid: nine, sixteen and twenty-five nodes. */
export const CIRCUIT_PATHS: Readonly<Record<9 | 16 | 25, readonly (readonly number[])[]>> = {
  9: [
    [0, 1, 2, 5, 8],
    [0, 1, 4, 5, 8],
    [0, 1, 4, 3, 6, 7, 8],
    [0, 1, 4, 7, 8],
    [0, 3, 6, 7, 8],
    [0, 3, 4, 5, 8],
    [0, 3, 4, 7, 8],
    [0, 3, 6, 7, 4, 5, 8],
    [0, 3, 6, 7, 4, 1, 2, 5, 8],
  ],
  16: [
    [0, 1, 2, 3, 7, 11, 15],
    [0, 1, 2, 6, 7, 11, 15],
    [0, 1, 2, 3, 7, 6, 5, 4, 8, 9, 10, 11, 15],
    [0, 1, 5, 6, 7, 11, 15],
    [0, 1, 5, 4, 8, 12, 13, 14, 15],
    [0, 1, 5, 4, 8, 9, 10, 14, 15],
    [0, 4, 8, 12, 13, 14, 15],
    [0, 4, 8, 9, 10, 6, 2, 3, 7, 11, 15],
    [0, 4, 8, 9, 5, 6, 7, 11, 15],
    [0, 4, 5, 6, 2, 3, 7, 11, 15],
    [0, 4, 5, 6, 7, 11, 10, 9, 8, 12, 13, 14, 15],
    [0, 4, 5, 9, 10, 11, 15],
  ],
  25: [
    [0, 1, 2, 3, 4, 9, 14, 19, 24],
    [0, 1, 2, 7, 8, 9, 14, 13, 12, 11, 10, 15, 20, 21, 22, 23, 24],
    [0, 1, 2, 3, 4, 9, 14, 13, 12, 17, 22, 23, 24],
    [0, 1, 6, 7, 8, 13, 12, 17, 18, 19, 24],
    [0, 1, 6, 5, 10, 11, 12, 17, 18, 19, 24],
    [0, 1, 6, 5, 10, 15, 16, 17, 12, 7, 8, 9, 14, 19, 24],
    [0, 5, 6, 7, 2, 3, 4, 9, 14, 19, 24],
    [0, 5, 6, 11, 12, 13, 18, 19, 24],
    [0, 5, 6, 11, 16, 21, 22, 17, 12, 7, 8, 9, 14, 19, 24],
    [0, 5, 10, 15, 20, 21, 22, 23, 24],
    [0, 5, 10, 11, 12, 13, 8, 7, 6, 1, 2, 3, 4, 9, 14, 19, 24],
    [0, 5, 10, 11, 16, 17, 18, 23, 24],
  ],
};
/** The circuit's grid by Remove Trap ("grid size grows with skill"): nine nodes below 80, sixteen below 100, twenty-five at it. */
export const circuitSize = (removeTrap: number): 9 | 16 | 25 =>
  removeTrap < 80 ? 9 : removeTrap < 100 ? 16 : 25;
/** The slider trap's pictures: eight of nine pieces each, from 0x9CEE, nine to a picture. */
export const SLIDER_FIRST = 0x9cee;
export const SLIDER_STYLES = 8;
/** What the trap training kits cost of the Collector of Oddities. */
export const KIT_PRICE = 99375;
