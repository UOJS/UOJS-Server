import type { ResistKind, Thing } from '@uojs/server/scripting';

/**
 * Coloured metals and leathers: what each is, where it is mined or skinned,
 * and what smithing and tailoring make of it. A metal's colour is a granite's
 * too: a mason works it as a smith works the metal, by the same skill, and
 * what is made of it takes its colour.
 *
 * Coloured ore is mined from veins (gathering.ts) and smelted into coloured
 * ingots; spined, horned and barbed hides are carved from the beasts that
 * have them, from Age of Shadows on (game/items/blade.ts). What is made of them takes
 * their colour and their name, and is better for them: before Age of Shadows
 * coloured metal armour is so many points the better; from it on, metal and
 * leather give resistances, and some of them luck, Lower Requirements or
 * Durability, and a weapon of coloured metal deals some of its harm as fire,
 * cold, poison or energy. All of this is written on the thing when it is
 * made, so it holds whatever the era becomes.
 *
 * From Mondain's Legacy on there are coloured woods too: oak, ash, yew,
 * heartwood, bloodwood and frostwood, cut from trees as coloured ore is dug
 * from veins (gathering.ts), and worked by carpenters and bowyers.
 *
 * A runic tool of a material (runic-tools.ts) gives what it makes magic
 * properties too: so many, so strong, by the material.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

/** What a coloured wood gives, beyond resistances: properties by key, as an item keeps them (game/items/_properties.ts). */
export type WoodProperties = Readonly<Record<string, number>>;

export interface Material {
  /** Its name, as the client's words say it and as it is written before what is made of it: "dull copper". */
  readonly name: string;
  readonly sort: 'metal' | 'leather' | 'wood';
  readonly hue: number;
  /** The client's word for it, by number, for a tooltip: "~1_oretype~ ~2_armortype~". */
  readonly cliloc: number;
  /** Mining or tailoring: the skill it takes to have it at all (mine, smelt, or cut). */
  readonly gatherSkill: number;
  /** The skill at the trade it takes to work it. */
  readonly craftSkill: number;
  /** Before Age of Shadows: points it adds to armour. */
  readonly armourRating: number;
  /** From Age of Shadows on, what armour made of it has. */
  readonly armour: {
    /** What it adds to each resistance, as it was before Publish 81 (April 2013). */
    readonly resists: Partial<Record<ResistKind, number>>;
    /** From High Seas on, what Publish 81 set those to, where it changed them (armourResists). */
    readonly hsResists?: Partial<Record<ResistKind, number>>;
    readonly durability?: number;
    readonly lowerRequirements?: number;
    readonly luck?: number;
    /** A wood's: what it gives armour made of it as it is made (Damage Increase, Hit Point Regeneration). */
    readonly properties?: WoodProperties;
    /** A wood's: one of these at random as it is made, in place of the rest (heartwood's). */
    readonly oneOf?: readonly WoodProperties[];
  };
  /** From Age of Shadows on, what a weapon made of it has: a share of its harm of other kinds, in per cent, and the rest physical. */
  readonly weapon: {
    readonly kinds?: Partial<Record<ResistKind, number>>;
    readonly durability?: number;
    readonly lowerRequirements?: number;
    readonly luck?: number;
    readonly properties?: WoodProperties;
    readonly oneOf?: readonly WoodProperties[];
  };
  /** A wood's: what a shield made of it has, which is not what other armour has of it. */
  readonly shield?: {
    readonly resists: Partial<Record<ResistKind, number>>;
    readonly lowerRequirements?: number;
    readonly luck?: number;
    readonly properties?: WoodProperties;
    /** One of these at random as it is made: properties, or more of a resistance (`resists`). */
    readonly oneOf?: readonly (
      WoodProperties | { readonly resists: Partial<Record<ResistKind, number>> }
    )[];
  };
  /** A wood's: what anything else of it that may have properties has (a fishing pole). */
  readonly other?: WoodProperties;
  /**
   * What a runic tool of it gives: how many properties, and how strong, in
   * per cent; from Mondain's Legacy on, stronger (`mlIntensity`), always up
   * to a hundred. Nothing for one of which there is no runic tool (bloodwood,
   * frostwood).
   */
  readonly runic?: {
    readonly properties: readonly [number, number];
    readonly intensity: readonly [number, number];
    readonly mlIntensity: readonly [number, number];
  };
}

export const IRON = 'iron';
export const LEATHER = 'leather';

export const METALS: readonly Material[] = [
  {
    name: 'dull copper',
    sort: 'metal',
    hue: 0x973,
    cliloc: 1053108,
    gatherSkill: 65,
    craftSkill: 65,
    armourRating: 2,
    armour: {
      resists: { physical: 6 },
      hsResists: { physical: 10 },
      durability: 50,
      lowerRequirements: 20,
    },
    weapon: { durability: 100, lowerRequirements: 50 },
    runic: { properties: [1, 2], intensity: [10, 35], mlIntensity: [40, 100] },
  },
  {
    name: 'shadow iron',
    sort: 'metal',
    hue: 0x966,
    cliloc: 1053107,
    gatherSkill: 70,
    craftSkill: 70,
    armourRating: 4,
    armour: {
      resists: { physical: 2, fire: 1, energy: 5 },
      hsResists: { physical: 3, fire: 2, energy: 7 },
      durability: 100,
    },
    weapon: { kinds: { cold: 20 }, durability: 50 },
    runic: { properties: [2, 2], intensity: [20, 45], mlIntensity: [45, 100] },
  },
  {
    name: 'copper',
    sort: 'metal',
    hue: 0x96d,
    cliloc: 1053106,
    gatherSkill: 75,
    craftSkill: 75,
    armourRating: 6,
    armour: {
      resists: { physical: 1, fire: 1, poison: 5, energy: 2 },
      hsResists: { physical: 2, fire: 2, poison: 7, energy: 2 },
    },
    weapon: { kinds: { poison: 10, energy: 20 } },
    runic: { properties: [2, 3], intensity: [25, 50], mlIntensity: [50, 100] },
  },
  {
    name: 'bronze',
    sort: 'metal',
    hue: 0x972,
    cliloc: 1053105,
    gatherSkill: 80,
    craftSkill: 80,
    armourRating: 8,
    armour: {
      resists: { physical: 3, cold: 5, poison: 1, energy: 1 },
      hsResists: { physical: 3, cold: 7, poison: 2, energy: 2 },
    },
    weapon: { kinds: { fire: 40 } },
    runic: { properties: [3, 3], intensity: [30, 65], mlIntensity: [55, 100] },
  },
  {
    name: 'golden',
    sort: 'metal',
    hue: 0x8a5,
    cliloc: 1053104,
    gatherSkill: 85,
    craftSkill: 85,
    armourRating: 10,
    armour: {
      resists: { physical: 1, fire: 1, cold: 2, energy: 2 },
      hsResists: { physical: 2, fire: 2, cold: 3, energy: 3 },
      luck: 40,
      lowerRequirements: 30,
    },
    weapon: { luck: 40, lowerRequirements: 50 },
    runic: { properties: [3, 4], intensity: [35, 75], mlIntensity: [60, 100] },
  },
  {
    name: 'agapite',
    sort: 'metal',
    hue: 0x979,
    cliloc: 1053103,
    gatherSkill: 90,
    craftSkill: 90,
    armourRating: 12,
    armour: {
      resists: { physical: 2, fire: 3, cold: 2, poison: 2, energy: 2 },
      hsResists: { physical: 2, fire: 7, cold: 2, poison: 2, energy: 2 },
    },
    weapon: { kinds: { cold: 30, energy: 20 } },
    runic: { properties: [4, 4], intensity: [40, 80], mlIntensity: [65, 100] },
  },
  {
    name: 'verite',
    sort: 'metal',
    hue: 0x89f,
    cliloc: 1053102,
    gatherSkill: 95,
    craftSkill: 95,
    armourRating: 14,
    armour: {
      resists: { physical: 3, fire: 3, cold: 2, poison: 3, energy: 1 },
      hsResists: { physical: 4, fire: 4, cold: 3, poison: 4, energy: 1 },
    },
    weapon: { kinds: { poison: 40, energy: 20 } },
    runic: { properties: [4, 5], intensity: [45, 90], mlIntensity: [70, 100] },
  },
  {
    name: 'valorite',
    sort: 'metal',
    hue: 0x8ab,
    cliloc: 1053101,
    gatherSkill: 99,
    craftSkill: 99,
    armourRating: 16,
    armour: {
      resists: { physical: 4, cold: 3, poison: 3, energy: 3 },
      hsResists: { physical: 5, cold: 4, poison: 4, energy: 4 },
      durability: 50,
    },
    weapon: { kinds: { fire: 10, cold: 20, poison: 10, energy: 20 } },
    runic: { properties: [5, 5], intensity: [50, 100], mlIntensity: [85, 100] },
  },
];

/** Leathers from Age of Shadows on; the plain sort is leather as it always was. */
export const LEATHERS: readonly Material[] = [
  {
    name: 'spined',
    sort: 'leather',
    hue: 0x283,
    cliloc: 1061118,
    gatherSkill: 0,
    craftSkill: 65,
    armourRating: 10,
    armour: { resists: { physical: 5 }, hsResists: { physical: 9 }, luck: 40 },
    weapon: {},
    runic: { properties: [1, 3], intensity: [20, 40], mlIntensity: [40, 100] },
  },
  {
    name: 'horned',
    sort: 'leather',
    hue: 0x227,
    cliloc: 1061117,
    gatherSkill: 0,
    craftSkill: 80,
    armourRating: 13,
    armour: {
      resists: { physical: 2, fire: 3, cold: 2, poison: 2, energy: 2 },
      hsResists: { physical: 2, fire: 4, cold: 3, poison: 3, energy: 3 },
    },
    weapon: {},
    runic: { properties: [3, 4], intensity: [30, 70], mlIntensity: [45, 100] },
  },
  {
    name: 'barbed',
    sort: 'leather',
    hue: 0x1c1,
    cliloc: 1061116,
    gatherSkill: 0,
    craftSkill: 99,
    armourRating: 16,
    armour: {
      resists: { physical: 2, fire: 1, cold: 2, poison: 3, energy: 4 },
      hsResists: { physical: 3, fire: 2, cold: 3, poison: 3, energy: 5 },
    },
    weapon: {},
    runic: { properties: [4, 5], intensity: [40, 100], mlIntensity: [50, 100] },
  },
];

/**
 * The coloured woods, from Mondain's Legacy on: cut from trees by a
 * lumberjack with the skill for them, worked by carpenters and bowyers.
 * What is made of them is better for them: armour and shields take
 * resistances, and with the rest what each wood gives as it is made. A
 * heartwood thing has one thing of a list, at random, in place of what the
 * other woods give, and never more than the one. Bloodwood and frostwood
 * have no runic tools.
 */
export const WOODS: readonly Material[] = [
  {
    name: 'oak',
    sort: 'wood',
    hue: 0x7da,
    cliloc: 1072533,
    gatherSkill: 65,
    craftSkill: 65,
    armourRating: 0,
    armour: { resists: { physical: 3, fire: 3, poison: 2, energy: 3 }, luck: 40 },
    weapon: { luck: 40, properties: { damageIncrease: 5 } },
    shield: { resists: { physical: 1, fire: 1, cold: 1, poison: 1, energy: 1 } },
    runic: { properties: [1, 2], intensity: [1, 50], mlIntensity: [1, 50] },
  },
  {
    name: 'ash',
    sort: 'wood',
    hue: 0x4a7,
    cliloc: 1072534,
    gatherSkill: 80,
    craftSkill: 75,
    armourRating: 0,
    armour: { resists: { physical: 2, cold: 4, poison: 1, energy: 6 }, lowerRequirements: 20 },
    weapon: { lowerRequirements: 20, properties: { swingSpeed: 10 } },
    shield: { resists: { energy: 3 }, lowerRequirements: 3 },
    other: { lowerRequirements: 20 },
    runic: { properties: [2, 3], intensity: [35, 75], mlIntensity: [35, 75] },
  },
  {
    name: 'yew',
    sort: 'wood',
    hue: 0x4a8,
    cliloc: 1072535,
    gatherSkill: 95,
    craftSkill: 85,
    armourRating: 0,
    armour: {
      resists: { physical: 6, fire: 3, cold: 3, energy: 3 },
      properties: { regenHits: 1 },
    },
    weapon: { properties: { hitChance: 5, damageIncrease: 10 } },
    shield: { resists: { physical: 3 }, properties: { regenHits: 1 } },
    other: { regenHits: 2 },
    runic: { properties: [3, 3], intensity: [40, 90], mlIntensity: [40, 90] },
  },
  {
    name: 'heartwood',
    sort: 'wood',
    hue: 0x4a9,
    cliloc: 1072536,
    gatherSkill: 100,
    craftSkill: 95,
    armourRating: 0,
    armour: {
      resists: { physical: 2, fire: 3, cold: 2, poison: 7, energy: 2 },
      oneOf: [
        { damageIncrease: 10 },
        { hitChance: 5 },
        { luck: 40 },
        { lowerRequirements: 20 },
        { mageArmour: 1 },
      ],
    },
    weapon: {
      oneOf: [
        { damageIncrease: 10 },
        { hitChance: 5 },
        { hitLeechHits: 13 },
        { luck: 40 },
        { lowerRequirements: 20 },
        { swingSpeed: 10 },
      ],
    },
    shield: {
      resists: {},
      oneOf: [
        { dexBonus: 2 },
        { strBonus: 2 },
        { resists: { physical: 5 } },
        { reflectPhysical: 5 },
        { selfRepair: 2 },
        { resists: { cold: 3 } },
        { spellChanneling: 1 },
      ],
    },
    runic: { properties: [4, 4], intensity: [50, 100], mlIntensity: [50, 100] },
  },
  {
    name: 'bloodwood',
    sort: 'wood',
    hue: 0x4aa,
    cliloc: 1072538,
    gatherSkill: 100,
    craftSkill: 95,
    armourRating: 0,
    armour: {
      resists: { physical: 3, fire: 8, cold: 1, poison: 3, energy: 3 },
      properties: { regenHits: 2 },
    },
    weapon: { properties: { regenHits: 2, hitLeechHits: 16 } },
    shield: { resists: { fire: 3 }, luck: 40, properties: { regenHits: 2 } },
    other: { luck: 20, regenHits: 2 },
  },
  {
    name: 'frostwood',
    sort: 'wood',
    hue: 0x47f,
    cliloc: 1072539,
    gatherSkill: 100,
    craftSkill: 95,
    armourRating: 0,
    armour: { resists: { physical: 2, fire: 1, cold: 8, poison: 3, energy: 4 } },
    weapon: { kinds: { cold: 40 }, properties: { damageIncrease: 12 } },
    shield: { resists: { cold: 3 }, properties: { spellChanneling: 1 } },
    other: { spellChanneling: 1 },
  },
];

export const MATERIALS: readonly Material[] = [...METALS, ...LEATHERS, ...WOODS];
export const materialNamed = (name: string | undefined): Material | undefined =>
  MATERIALS.find((material) => material.name === name);

/**
 * What armour of a material adds to each resistance in an era: before High
 * Seas as it was until Publish 81 (April 2013), from High Seas on as that
 * publish set it (more of every kind the ore or leather gave: dull copper 6
 * physical then 10, spined 5 then 9, valorite 4, 3, 3 and 3 then 5, 4, 4
 * and 4).
 */
export const armourResists = (
  material: Material,
  era: { atLeast(era: 'hs'): boolean },
): Partial<Record<ResistKind, number>> =>
  (era.atLeast('hs') ? material.armour.hsResists : undefined) ?? material.armour.resists;

/** Mining's veins: how often a bank of ore is each metal, in per cent; iron the rest. */
export const VEINS: readonly { readonly metal: string; readonly percent: number }[] = [
  { metal: 'dull copper', percent: 11.2 },
  { metal: 'shadow iron', percent: 9.8 },
  { metal: 'copper', percent: 8.4 },
  { metal: 'bronze', percent: 7.0 },
  { metal: 'golden', percent: 5.6 },
  { metal: 'agapite', percent: 4.2 },
  { metal: 'verite', percent: 2.8 },
  { metal: 'valorite', percent: 1.4 },
];
/** A coloured vein gives iron half the time all the same. */
export const VEIN_FALLBACK = 0.5;

/**
 * From Mondain's Legacy on a tree is a vein of one wood, chosen afresh each
 * time its bank fills: how often each, in per cent, plain wood the rest. A
 * coloured tree gives plain logs half the time all the same, and always to
 * a lumberjack without the skill for its wood.
 */
export const TREES: readonly { readonly wood: string; readonly percent: number }[] = [
  { wood: 'oak', percent: 30 },
  { wood: 'ash', percent: 10 },
  { wood: 'yew', percent: 5 },
  { wood: 'heartwood', percent: 3 },
  { wood: 'bloodwood', percent: 2 },
  { wood: 'frostwood', percent: 1 },
];
export const TREE_FALLBACK = 0.5;

/** The scripted kinds each material comes as. */
export const oreKind = (metal: string): string => `${metal} ore`;
export const ingotKind = (metal: string): string => `${metal} ingots`;
export const hidesKind = (leather: string): string => `${leather} hides`;
export const leatherKind = (leather: string): string => `${leather} leather`;
/** High quality granite of a metal's colour, dug from its vein by a miner who has learnt to (gathering.ts) and worked by a mason. */
export const graniteKind = (metal: string): string => `${metal} granite`;
/** A coloured wood's logs and boards, from Mondain's Legacy on. */
export const logKind = (wood: string): string => `${wood} log`;
export const boardKind = (wood: string): string => `${wood} board`;
/** The runic tool of a material: a hammer of a metal, a sewing kit of a leather. */
export const runicKind = (material: string): string =>
  `${material} runic ${METALS.some((metal) => metal.name === material) ? 'hammer' : 'sewing kit'}`;
/** A wood's two runic tools, from Mondain's Legacy on: a carpenter's dovetail saw and a bowyer's fletcher's tools. */
export const runicSawKind = (wood: string): string => `${wood} runic dovetail saw`;
export const runicFletcherKind = (wood: string): string => `${wood} runic fletcher tool`;
/** A metal's mason's runic tool, from Stygian Abyss on: a mallet and chisel, worked with granite of its colour. */
export const runicMalletKind = (metal: string): string => `${metal} runic mallet and chisel`;
/** The runic tools of a material, by kind: a leather's one, a metal's hammer and mallet, a wood's two where it has them. */
export const runicKindsOf = (material: Material): string[] =>
  material.sort === 'wood'
    ? material.runic
      ? [runicSawKind(material.name), runicFletcherKind(material.name)]
      : []
    : METALS.some((metal) => metal.name === material.name)
      ? [runicKind(material.name), runicMalletKind(material.name)]
      : [runicKind(material.name)];
/** The material a runic tool is of, if it is one. */
export const runicOf = (tool: Thing): Material | undefined =>
  MATERIALS.find(
    (material) => tool.kind !== undefined && runicKindsOf(material).includes(tool.kind),
  );

/** The material a pile is of, by its kind: nothing for the plain sort (iron, plain leather) or anything else. */
export function materialOf(thing: Thing): Material | undefined {
  const kind = thing.kind ?? '';
  return MATERIALS.find(
    (material) =>
      kind === oreKind(material.name) ||
      kind === ingotKind(material.name) ||
      kind === hidesKind(material.name) ||
      kind === leatherKind(material.name) ||
      kind === graniteKind(material.name) ||
      kind === logKind(material.name) ||
      kind === boardKind(material.name),
  );
}
