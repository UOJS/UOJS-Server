/**
 * What the towns' chests, crates, barrels and bookcases fill with, and the
 * lists of arms, armour, shields, gems, scrolls and library books they draw
 * on. Each kind of content has a level (how hard its
 * lock is and how likely its trap), the shopkeepers whose nearness gives a
 * container that content, and its entries, each with a weight.
 *
 * An entry is made of one of its things, chosen evenly: a kind or plain thing
 * this server knows by name, a graphic (for what it knows only by its look,
 * written beside the name of what it stands for), a library book with its words,
 * or a bottle, jug or pitcher full of a drink. Where a thing takes one of
 * several looks at random (a fish, a key, the decorative lockpicks) its looks
 * are listed, so that the choice is the same.
 *
 * The shopkeepers are keyed as this server keys creatures (their names,
 * without spaces): this server's shopkeeper armourer is spelt "armourer", so
 * both spellings are there. Every entry has a thing here, but for those that
 * are never made (smaller ore, folded cloth, wheat, key rings, arrow
 * shafts), which stay out.
 *
 * Not a script itself: a file whose name begins with an underscore is a helper
 * for the scripts beside it.
 */

export type Drink = 'ale' | 'wine' | 'liquor' | 'cider' | 'milk';
/** One thing an entry may make. */
export type Make = string | number | { book: string } | { drink: Drink; vessel: number };

export interface FillableContent {
  level: number;
  vendors: readonly string[];
  entries: readonly (readonly [weight: number, ...things: Make[]])[];
}

// Misc/Loot.cs's lists.
const WEAPONS: readonly Make[] = [
  0x0f49 /* Axe */, 0x0f47 /* BattleAxe */, 0x0f4b /* DoubleAxe */, 0x0f45 /* ExecutionersAxe */,
  0x0f43 /* Hatchet */, 0x13fb /* LargeBattleAxe */, 0x1443 /* TwoHandedAxe */, 0x13b0 /* WarAxe */,
  0x13b4 /* Club */, 0x0f5c /* Mace */, 0x143b /* Maul */, 0x1439 /* WarHammer */,
  0x1407 /* WarMace */, 0x0f4d /* Bardiche */, 0x143e /* Halberd */, 0x0f62 /* Spear */,
  0x1403 /* ShortSpear */, 0x0e87 /* Pitchfork */, 0x1405 /* WarFork */, 0x0df0 /* BlackStaff */,
  0x13f8 /* GnarledStaff */, 0x0e89 /* QuarterStaff */, 0x0f5e /* Broadsword */,
  0x1441 /* Cutlass */, 0x13ff /* Katana */, 0x1401 /* Kryss */, 0x0f61 /* Longsword */,
  0x13b6 /* Scimitar */, 0x13b9 /* VikingSword */, 0x0e86 /* Pickaxe */, 0x143d /* HammerPick */,
  0x13f6 /* ButcherKnife */, 0x0ec3 /* Cleaver */, 0x0f52 /* Dagger */, 0x0ec4 /* SkinningKnife */,
  0x0e81 /* ShepherdsCrook */,
];
const ARMOUR: readonly Make[] = [
  0x144e /* BoneArms */, 0x144f /* BoneChest */, 0x1450 /* BoneGloves */, 0x1452 /* BoneLegs */,
  0x1451 /* BoneHelm */, 0x13bf /* ChainChest */, 0x13be /* ChainLegs */, 0x13bb /* ChainCoif */,
  0x140c /* Bascinet */, 0x1408 /* CloseHelm */, 0x140a /* Helmet */, 0x140e /* NorseHelm */,
  0x1f0b /* OrcHelm */, 0x1c06 /* FemaleLeatherChest */, 0x13cd /* LeatherArms */,
  0x1c0a /* LeatherBustierArms */, 0x13cc /* LeatherChest */, 0x13c6 /* LeatherGloves */,
  0x13c7 /* LeatherGorget */, 0x13cb /* LeatherLegs */, 0x1c00 /* LeatherShorts */,
  0x1c08 /* LeatherSkirt */, 0x1db9 /* LeatherCap */, 0x1c04 /* FemalePlateChest */,
  0x1410 /* PlateArms */, 0x1415 /* PlateChest */, 0x1414 /* PlateGloves */,
  0x1413 /* PlateGorget */, 0x1412 /* PlateHelm */, 0x1411 /* PlateLegs */,
  0x13ee /* RingmailArms */, 0x13ec /* RingmailChest */, 0x13eb /* RingmailGloves */,
  0x13f0 /* RingmailLegs */, 0x1c02 /* FemaleStuddedChest */, 0x13dc /* StuddedArms */,
  0x1c0c /* StuddedBustierArms */, 0x13db /* StuddedChest */, 0x13d5 /* StuddedGloves */,
  0x13d6 /* StuddedGorget */, 0x13da /* StuddedLegs */,
];
const SHIELDS: readonly Make[] = [
  'bronze shield',
  'buckler',
  'heater shield',
  'metal shield',
  'metal kite shield',
  'wooden kite shield',
  'wooden shield',
];
const GEMS: readonly Make[] = [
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
/** The eight scrolls of a circle, from the first. */
const CIRCLES: readonly (readonly string[])[] = [
  [
    'reactive armor',
    'clumsy',
    'create food',
    'feeblemind',
    'heal',
    'magic arrow',
    'night sight',
    'weaken',
  ],
  ['agility', 'cunning', 'cure', 'harm', 'magic trap', 'magic untrap', 'protection', 'strength'],
  [
    'bless',
    'fireball',
    'magic lock',
    'poison',
    'telekinesis',
    'teleport',
    'unlock',
    'wall of stone',
  ],
  [
    'arch cure',
    'arch protection',
    'curse',
    'fire field',
    'greater heal',
    'lightning',
    'mana drain',
    'recall',
  ],
  [
    'blade spirits',
    'dispel field',
    'incognito',
    'magic reflection',
    'mind blast',
    'paralyze',
    'poison field',
    'summon creature',
  ],
  [
    'dispel',
    'energy bolt',
    'explosion',
    'invisibility',
    'mark',
    'mass curse',
    'paralyze field',
    'reveal',
  ],
  [
    'chain lightning',
    'energy field',
    'flamestrike',
    'gate travel',
    'mana vampire',
    'mass dispel',
    'meteor swarm',
    'polymorph',
  ],
  [
    'earthquake',
    'energy vortex',
    'resurrection',
    'air elemental',
    'summon daemon',
    'earth elemental',
    'fire elemental',
    'water elemental',
  ],
];
const circle = (n: number): Make[] => CIRCLES[n]!.map((spell) => `${spell} scroll`);
const LIBRARY_BOOKS: readonly Make[] = [
  'GrammarOfOrcish',
  'CallToAnarchy',
  'ArmsAndWeaponsPrimer',
  'SongOfSamlethe',
  'TaleOfThreeTribes',
  'GuideToGuilds',
  'BirdsOfBritannia',
  'BritannianFlora',
  'ChildrenTalesVol2',
  'TalesOfVesperVol1',
  'DeceitDungeonOfHorror',
  'DimensionalTravel',
  'EthicalHedonism',
  'MyStory',
  'DiversityOfOurLand',
  'QuestOfVirtues',
  'RegardingLlamas',
  'TalkingToWisps',
  'TamingDragons',
  'BoldStranger',
  'BurningOfTrinsic',
  'TheFight',
  'LifeOfATravellingMinstrel',
  'MajorTradeAssociation',
  'RankingsOfTrades',
  'WildGirlOfTheForest',
  'TreatiseOnAlchemy',
  'VirtueBook',
].map((book) => ({ book }));

// Things several tables share, by their names.
const FISH: readonly Make[] = [0x09cc, 0x09cd, 0x09ce, 0x09cf]; // Fish
const SMALL_FISH: readonly Make[] = [0x0dd6, 0x0dd7]; // SmallFish
const SLEDGE_HAMMER = 0x0fb5,
  PAINTS_AND_BRUSH = 0x0fc1,
  FORGED_METAL = 0x0fb8,
  SLAB_OF_BACON = 0x0976,
  FISH_STEAK = 0x097b,
  RIBS = 0x09f2;
const CHEESE_WEDGE = 0x097d,
  CHEESE_SLICE = 0x097c,
  TURNIP = 0x0d3a,
  EAR_OF_CORN = 0x0c81,
  SACK_OF_FLOUR = 'sack of flour';
const SHIRT = 0x1517,
  SHORT_PANTS = 0x152e,
  SKIRT = 0x1516,
  PLAIN_DRESS = 0x1f01,
  CAP = 0x1715,
  SANDALS = 0x170d,
  SHOES = 0x170f,
  BOOTS = 0x170b,
  THIGH_BOOTS = 0x1711;
const GNARLED_STAFF = 0x13f8,
  PITCHFORK = 0x0e87,
  ORC_HELM = 0x1f0b,
  BEAR_MASK = 0x1545,
  DEER_MASK = 0x1547,
  TRIBAL_MASK = 0x154b,
  HORNED_TRIBAL_MASK = 0x1549;
const FEATHERED_HAT = 0x171a,
  LEATHER_ARMS = 0x13cd,
  LEATHER_LEGS = 0x13cb,
  LEATHER_CHEST = 0x13cc,
  LEATHER_GLOVES = 0x13c6,
  LEATHER_GORGET = 0x13c7;
const CLOCK = 0x104b,
  SEXTANT = 0x1058;

/** What the merchants' and the provisioners' tables share: cheese, eggs and fish, fruit, meat (whose fish steaks differ in weight) and vegetables. */
const larder: FillableContent['entries'] = [
  [1, 'cheese wheel'],
  [1, CHEESE_WEDGE],
  [1, CHEESE_SLICE],
  [1, 'eggs'],
  [4, ...FISH],
];
const produce: FillableContent['entries'] = [
  [1, 'apple'],
  [2, 0x171f /* Banana */],
  [2, 0x1721 /* Bananas */],
  [2, 0x1723 /* OpenCoconut */],
  [1, 0x1725 /* SplitCoconut */],
  [1, 0x1726 /* Coconut */],
  [1, 0x1727 /* Dates */],
  [1, 'grapes'],
  [1, 'lemon'],
  [1, 0x1729 /* Lemons */],
  [1, 'lime'],
  [1, 0x172b /* Limes */],
  [1, 'peach'],
  [1, 'pear'],
];
const meat = (fishSteaks: number): FillableContent['entries'] => [
  [2, SLAB_OF_BACON],
  [2, 'bacon'],
  ...(fishSteaks === 1
    ? ([
        [1, 'raw fish steak'],
        [1, FISH_STEAK],
      ] as const)
    : []),
  [2, 'cooked bird'],
  [2, 'raw bird'],
  [2, 'ham'],
  [1, 'raw leg of lamb'],
  [1, 'leg of lamb'],
  [1, RIBS],
  [1, 'raw ribs'],
  [2, 'sausage'],
  [1, 'raw chicken leg'],
  [1, 'chicken leg'],
];
const vegetables: FillableContent['entries'] = [
  [1, 'watermelon'],
  [1, 0x0c5d /* SmallWatermelon */],
  [3, TURNIP],
  [2, 'yellow gourd'],
  [2, 'green gourd'],
  [2, 'pumpkin'],
  [1, 0x0c6c /* SmallPumpkin */],
  [2, 'onion'],
  [2, 'lettuce'],
  [2, 'squash'],
  [2, 'honeydew melon'],
  [1, 'carrot'],
  [2, 'cantaloupe'],
  [2, 'cabbage'],
  [4, EAR_OF_CORN],
];

/** The kinds of content, each with what it holds. */
export const FILLABLE_CONTENTS: Readonly<Record<string, FillableContent>> = {
  Weaponsmith: {
    level: 2,
    vendors: ['weaponsmith'],
    entries: [
      [8, ...WEAPONS],
      [1, 'arrow'],
    ],
  },
  Provisioner: {
    level: 1,
    vendors: ['provisioner'],
    entries: [
      ...larder,
      [1, 0x09de /* DirtyFrypan */],
      [1, 0x09e8 /* DirtyPan */],
      [1, 0x09dc /* DirtyKettle */],
      [1, 0x09e7 /* DirtySmallRoundPot */],
      [1, 0x09df /* DirtyRoundPot */],
      [1, 0x09dd /* DirtySmallPot */],
      [1, 0x09e6 /* DirtyPot */],
      ...produce,
      ...meat(1),
      ...vegetables,
    ],
  },
  Mage: {
    level: 2,
    vendors: ['mage', 'holymage', 'mageguildmaster'],
    entries: [
      [16, 'blank scroll'],
      [14, 'spellbook'],
      [12, ...circle(0)],
      [11, ...circle(1)],
      [10, ...circle(2)],
      [9, ...circle(3)],
      [8, ...circle(4)],
      [7, ...circle(5)],
      [6, ...circle(6)],
      [5, ...circle(7)],
    ],
  },
  Alchemist: {
    level: 1,
    vendors: ['alchemist'],
    entries: [
      [1, 'night sight potion'],
      [1, 'lesser cure potion'],
      [1, 'agility potion'],
      [1, 'strength potion'],
      [1, 'lesser poison potion'],
      [1, 'refresh potion'],
      [1, 'lesser heal potion'],
      [1, 'lesser explosion potion'],
      [1, 'mortar and pestle'],
    ],
  },
  Armorer: {
    level: 2,
    vendors: ['armorer', 'armourer'],
    entries: [
      [2, 0x13bb /* ChainCoif */],
      [1, 0x1413 /* PlateGorget */],
      [1, 'bronze shield'],
      [1, 'buckler'],
      [2, 'metal kite shield'],
      [2, 'heater shield'],
      [1, 'wooden shield'],
      [1, 'metal shield'],
    ],
  },
  ArtisanGuild: {
    level: 1,
    vendors: [],
    entries: [
      [1, PAINTS_AND_BRUSH],
      [1, SLEDGE_HAMMER],
      [2, "smith's hammer"],
      [2, 'tongs'],
      [4, 'lockpick'],
      [4, "tinker's tools"],
      [1, 0x12b3 /* MalletAndChisel */],
      [1, 0x1224 /* StatueEast2 */],
      [1, 0x139a /* StatueSouth */],
      [1, 0x1225 /* StatueSouthEast */],
      [1, 0x1226 /* StatueWest */],
      [1, 0x139b /* StatueNorth */],
      [1, 0x139c /* StatueEast */],
      [1, 0x12ca /* BustEast */],
      [1, 0x12cb /* BustSouth */],
      [1, BEAR_MASK],
      [1, DEER_MASK],
      [4, ORC_HELM],
      [1, TRIBAL_MASK],
      [1, HORNED_TRIBAL_MASK],
    ],
  },
  Baker: {
    level: 1,
    vendors: ['baker'],
    entries: [
      [1, 'rolling pin'],
      [2, SACK_OF_FLOUR],
      [2, 'loaf of bread'],
      [1, 'french bread'],
    ],
  },
  Bard: {
    level: 1,
    vendors: ['bard', 'bardguildmaster'],
    entries: [
      [1, 'lap harp'],
      [2, 'lute'],
      [1, 'drums'],
      [1, 'tambourine'],
      [1, 'tambourine with tassels'],
    ],
  },
  Blacksmith: {
    level: 2,
    vendors: ['blacksmith', 'blacksmithguildmaster'],
    entries: [
      [8, "smith's hammer"],
      [8, 'tongs'],
      [8, SLEDGE_HAMMER],
      [8, 'iron ingot'],
      [1, 0x1876 /* IronWire */],
      [1, 0x1877 /* SilverWire */],
      [1, 0x1878 /* GoldWire */],
      [1, 0x1879 /* CopperWire */],
      [1, 0x0fb6 /* HorseShoes */],
      [1, FORGED_METAL],
    ],
  },
  Bowyer: {
    level: 2,
    vendors: ['bowyer'],
    entries: [
      [2, 'bow'],
      [2, 'crossbow'],
      [1, 'arrow'],
    ],
  },
  Butcher: {
    level: 1,
    vendors: ['butcher'],
    entries: [
      [2, 'cleaver'],
      [2, SLAB_OF_BACON],
      [2, 'bacon'],
      [1, 'raw fish steak'],
      [1, FISH_STEAK],
      [2, 'cooked bird'],
      [2, 'raw bird'],
      [2, 'ham'],
      [1, 'raw leg of lamb'],
      [1, 'leg of lamb'],
      [1, RIBS],
      [1, 'raw ribs'],
      [2, 'sausage'],
      [1, 'raw chicken leg'],
      [1, 'chicken leg'],
    ],
  },
  Carpenter: {
    level: 1,
    vendors: ['carpenter', 'architect', 'realestatebroker'],
    entries: [
      [1, 0x1026 /* ChiselsNorth */],
      [1, 0x1027 /* ChiselsWest */],
      [2, 0x1028 /* DovetailSaw */],
      [2, 0x102a /* Hammer */],
      [2, 0x102c /* MouldingPlane */],
      [2, 0x102e /* Nails */],
      [2, 0x1030 /* JointingPlane */],
      [2, 0x1032 /* SmoothingPlane */],
      [2, 'saw'],
      [2, 0x10e4 /* DrawKnife */],
      [1, 'log'],
      [1, 0x10e5 /* Froe */],
      [1, 0x10e6 /* Inshave */],
      [1, 0x10e7 /* Scorp */],
    ],
  },
  Clothier: {
    level: 1,
    vendors: ['tailor', 'weaver', 'tailorguildmaster'],
    entries: [
      [1, 'cotton'],
      [1, 'wool'],
      [1, 0x0e1d /* DarkYarn */],
      [1, 0x0e1e /* LightYarn */],
      [1, 0x0e1f /* LightYarnUnraveled */],
      [1, 'spool of thread'],
      [1, 'dyes'],
      [2, 'cut leather'],
    ],
  },
  Cobbler: {
    level: 1,
    vendors: ['cobbler'],
    entries: [
      [1, BOOTS],
      [2, SHOES],
      [2, SANDALS],
      [1, THIGH_BOOTS],
    ],
  },
  Docks: {
    level: 1,
    vendors: ['fisherman', 'fisherguildmaster'],
    entries: [
      [1, 'fishing pole'],
      [1, ...SMALL_FISH],
      [1, ...SMALL_FISH],
      [4, ...FISH],
    ],
  },
  Farm: {
    level: 1,
    vendors: ['farmer', 'rancher'],
    entries: [
      [1, SHIRT],
      [1, SHORT_PANTS],
      [1, SKIRT],
      [1, PLAIN_DRESS],
      [1, CAP],
      [2, SANDALS],
      [2, GNARLED_STAFF],
      [2, PITCHFORK],
      [1, 'bag'],
      [1, 'kindling'],
      [1, 'lettuce'],
      [1, 'onion'],
      [1, TURNIP],
      [1, 'ham'],
      [1, 'bacon'],
      [1, 'raw leg of lamb'],
      [1, 'sheaf of hay'],
      [1, { drink: 'milk', vessel: 0x09f0 }],
    ],
  },
  FighterGuild: {
    level: 3,
    vendors: ['warriorguildmaster'],
    entries: [
      [12, ...ARMOUR],
      [8, ...WEAPONS],
      [3, ...SHIELDS],
      [1, 'arrow'],
    ],
  },
  Guard: {
    level: 3,
    vendors: [],
    entries: [
      [12, ...ARMOUR],
      [8, ...WEAPONS],
      [3, ...SHIELDS],
      [1, 'arrow'],
    ],
  },
  Healer: {
    level: 1,
    vendors: ['healer', 'healerguildmaster'],
    entries: [
      [1, 'bandage'],
      [1, 'mortar and pestle'],
      [1, 'lesser heal potion'],
    ],
  },
  Herbalist: {
    level: 1,
    vendors: ['herbalist'],
    entries: [
      [10, 'garlic'],
      [10, 'ginseng'],
      [10, 'mandrake root'],
      [1, 0x0f90 /* DeadWood */],
      [1, 0x0c3c /* WhiteDriedFlowers */],
      [1, 0x0c3e /* GreenDriedFlowers */],
      [1, 0x0c40 /* DriedOnions */],
      [1, 0x0c42 /* DriedHerbs */],
    ],
  },
  Inn: {
    level: 1,
    vendors: [],
    entries: [
      [1, 'candle'],
      [1, 'torch'],
      [1, 'lantern'],
    ],
  },
  Jeweler: {
    level: 2,
    vendors: ['jeweler'],
    entries: [
      [1, 0x108a /* GoldRing */],
      [1, 0x1086 /* GoldBracelet */],
      [1, 0x1087 /* GoldEarrings */],
      [1, 0x1088 /* GoldNecklace */],
      [1, 0x1089 /* GoldBeadNecklace */],
      [1, 0x1085 /* Necklace */],
      [1, 0x108b /* Beads */],
      [9, ...GEMS],
    ],
  },
  Library: {
    level: 1,
    vendors: ['scribe'],
    entries: [
      [8, ...LIBRARY_BOOKS],
      [1, 0x0ff1 /* RedBook */],
      [1, 0x0ff2 /* BlueBook */],
    ],
  },
  Merchant: {
    level: 1,
    vendors: ['merchantguildmaster'],
    entries: [
      ...larder,
      [2, 'raw fish steak'],
      [2, FISH_STEAK],
      ...produce,
      ...meat(2),
      ...vegetables,
    ],
  },
  Mill: { level: 1, vendors: [], entries: [[1, SACK_OF_FLOUR]] },
  Mine: {
    level: 1,
    vendors: ['miner'],
    entries: [
      [2, 'pickaxe'],
      [2, 'shovel'],
      [2, 'iron ingot'],
      [1, FORGED_METAL],
    ],
  },
  Observatory: {
    level: 1,
    vendors: [],
    entries: [
      [2, SEXTANT],
      [2, CLOCK],
      [1, 'spyglass'],
    ],
  },
  Painter: {
    level: 1,
    vendors: [],
    entries: [
      [1, PAINTS_AND_BRUSH],
      [2, 0x0fbf /* PenAndInk */],
    ],
  },
  Ranger: {
    level: 2,
    vendors: ['ranger', 'rangerguildmaster'],
    entries: [
      [2, 0x13db /* StuddedChest */],
      [2, 0x13da /* StuddedLegs */],
      [2, 0x13dc /* StuddedArms */],
      [2, 0x13d5 /* StuddedGloves */],
      [1, 0x13d6 /* StuddedGorget */],
      [2, LEATHER_CHEST],
      [2, LEATHER_LEGS],
      [2, LEATHER_ARMS],
      [2, LEATHER_GLOVES],
      [1, LEATHER_GORGET],
      [2, FEATHERED_HAT],
      [1, 0x1408 /* CloseHelm */],
      [1, 0x1716 /* TallStrawHat */],
      [1, 0x1540 /* Bandana */],
      [1, 0x1515 /* Cloak */],
      [2, BOOTS],
      [2, THIGH_BOOTS],
      [2, GNARLED_STAFF],
      [1, 0x166e /* Whip */],
      [2, 'bow'],
      [2, 'crossbow'],
      [2, 'heavy crossbow'],
      [4, 'arrow'],
    ],
  },
  Stables: { level: 1, vendors: ['animaltrainer', 'gypsyanimaltrainer'], entries: [[1, 'carrot']] },
  Tanner: {
    level: 2,
    vendors: ['tanner', 'leatherworker', 'furtrader'],
    entries: [
      [1, FEATHERED_HAT],
      [1, LEATHER_ARMS],
      [2, LEATHER_LEGS],
      [2, LEATHER_CHEST],
      [2, LEATHER_GLOVES],
      [1, LEATHER_GORGET],
      [2, 'cut leather'],
    ],
  },
  Tavern: {
    level: 1,
    vendors: ['tavernkeeper', 'barkeeper', 'waiter', 'cook'],
    entries: [
      [1, { drink: 'ale', vessel: 0x099f }],
      [1, { drink: 'wine', vessel: 0x09c7 }],
      [1, { drink: 'liquor', vessel: 0x099b }],
      [1, { drink: 'cider', vessel: 0x09c8 }],
    ],
  },
  ThiefGuild: {
    level: 1,
    vendors: ['thief', 'thiefguildmaster'],
    entries: [
      [1, 'lockpick'],
      [1, BEAR_MASK],
      [1, DEER_MASK],
      [1, TRIBAL_MASK],
      [1, HORNED_TRIBAL_MASK],
      [4, ORC_HELM],
    ],
  },
  Tinker: {
    level: 1,
    vendors: ['tinker', 'tinkerguildmaster'],
    entries: [
      [1, 'lockpick'],
      [2, CLOCK],
      [2, 0x104f /* ClockParts */],
      [2, 0x1051 /* AxleGears */],
      [2, 0x1053 /* Gears */],
      [2, 0x1055 /* Hinge */],
      [2, SEXTANT],
      [2, 0x1059 /* SextantParts */],
      [2, 0x105b /* Axle */],
      [2, 0x105d /* Springs */],
      [5, "tinker's tools"],
      [4, 0x100e, 0x100f, 0x1010, 0x1013 /* Key: copper, gold, iron or rusty */],
      [1, 0x1024, 0x1025 /* DecoArrowShafts */],
      [1, 0x14fd, 0x14fe /* Lockpicks */],
      [1, 0x1eba, 0x1ebb /* ToolKit */],
    ],
  },
  Veterinarian: {
    level: 1,
    vendors: ['veterinarian'],
    entries: [
      [1, 'bandage'],
      [1, 'mortar and pestle'],
      [1, 'lesser heal potion'],
      [1, 'carrot'],
    ],
  },
};

/** How many of a thing an entry makes: arrows and bolts two to six, bandages and lockpicks one to three. */
export const AMOUNTS: Readonly<Record<string, readonly [number, number]>> = {
  arrow: [2, 6],
  'crossbow bolt': [2, 6],
  bandage: [1, 3],
  lockpick: [1, 3],
};

/** The fillable containers, by kind: their most to hold (three to five at random, if not said), and whether they lock and are trapped. */
export const FILLABLE_BOXES: Readonly<
  Record<string, { most?: number; lockable: boolean; library?: true }>
> = {
  LibraryBookcase: { most: 5, lockable: false, library: true },
  FillableBarrel: { lockable: false },
  FillableLargeCrate: { lockable: true },
  FillableSmallCrate: { lockable: true },
  FillableWoodenBox: { lockable: true },
  FillableMetalBox: { lockable: true },
  FillableMetalChest: { lockable: true },
  FillableMetalGoldenChest: { lockable: true },
  FillableWoodenChest: { lockable: true },
};
