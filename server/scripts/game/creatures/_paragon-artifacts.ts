/**
 * The artifacts a paragon may give its killer, from Age of Shadows on. Each is its graphic, the client's
 * name for it by number, its colour (one of two, for some), and its properties in this
 * server's keys (game/items/_properties.ts). `baseResists` are what its armour resists in place of
 * its kind's; `resists` are added on top. `durability` is the condition it is made with.
 *
 * Not a script itself: a file whose name begins with an underscore is a helper for the
 * scripts beside it.
 */

export interface Artifact {
  readonly key: string;
  readonly cliloc: number;
  readonly graphic: number;
  readonly hues: readonly number[];
  readonly properties?: Readonly<Record<string, number>>;
  readonly resists?: Readonly<Record<string, number>>;
  readonly baseResists?: Readonly<Record<string, number>>;
  readonly damageKinds?: Readonly<Record<string, number>>;
  readonly skillBonuses?: Readonly<Record<string, number>>;
  readonly slayer?: string;
  readonly slayer2?: string;
  readonly durability?: number;
  /** A scripted kind of item it is made as, in place of a plain one of its graphic: a monster statuette (game/features/veteran-rewards/index.ts). */
  readonly kind?: string;
}

export const PARAGON_ARTIFACTS: readonly Artifact[] = [
  { key: 'gold bricks', cliloc: 1063489, graphic: 7147, hues: [0] },
  { key: 'phillips wooden steed', cliloc: 1063488, graphic: 16382, hues: [0] },
  {
    key: 'alchemists bauble',
    cliloc: 1070638,
    graphic: 4230,
    hues: [656],
    properties: { enhancePotions: 30, lowerReagentCost: 20 },
    resists: { poison: 10 },
    skillBonuses: { Magery: 10 },
  },
  {
    key: 'arctic death dealer',
    cliloc: 1063481,
    graphic: 5127,
    hues: [1152],
    properties: { hitHarm: 33, hitLowerAttack: 40, swingSpeed: 20, damageIncrease: 40 },
    resists: { cold: 10 },
    damageKinds: { cold: 50 },
    durability: 255,
  },
  {
    key: 'blaze of death',
    cliloc: 1063486,
    graphic: 5182,
    hues: [1281],
    properties: {
      hitFireArea: 50,
      hitFireball: 50,
      swingSpeed: 25,
      damageIncrease: 35,
      lowerRequirements: 100,
    },
    resists: { fire: 10 },
    damageKinds: { fire: 50 },
    durability: 255,
  },
  {
    key: 'bow of the juka king',
    cliloc: 1070636,
    graphic: 5042,
    hues: [1120],
    properties: { hitMagicArrow: 25, hitChance: 15, damageIncrease: 40 },
    slayer: 'reptilian death',
    durability: 255,
  },
  {
    key: 'burglars bandana',
    cliloc: 1063473,
    graphic: 5440,
    hues: [1420, 16],
    properties: { dexBonus: 5 },
    baseResists: { physical: 10, fire: 5, cold: 7, poison: 10, energy: 10 },
    skillBonuses: { Stealing: 10, Stealth: 10, Snooping: 10 },
    durability: 255,
  },
  {
    key: 'cavorting club',
    cliloc: 1063472,
    graphic: 5044,
    hues: [1427],
    properties: { selfRepair: 3, swingSpeed: 25, damageIncrease: 35 },
    resists: { fire: 8, cold: 8, poison: 8, energy: 8 },
    durability: 255,
  },
  {
    key: 'enchanted titan leg bone',
    cliloc: 1063482,
    graphic: 5123,
    hues: [2213],
    properties: { hitLowerDefend: 40, hitLightning: 40, hitChance: 10, damageIncrease: 20 },
    resists: { physical: 10 },
    durability: 255,
  },
  {
    key: 'gwennos harp',
    cliloc: 1063480,
    graphic: 3762,
    hues: [1150],
    slayer2: 'reptilian death',
    slayer: 'repond',
  },
  {
    key: 'iolos lute',
    cliloc: 1063479,
    graphic: 3763,
    hues: [1150],
    slayer2: 'exorcism',
    slayer: 'silver',
  },
  {
    key: 'luna lance',
    cliloc: 1063469,
    graphic: 9920,
    hues: [1150],
    properties: { strBonus: 5, swingSpeed: 20, damageIncrease: 35, useBestSkill: 1 },
    skillBonuses: { Chivalry: 10 },
    durability: 255,
  },
  {
    key: 'nights kiss',
    cliloc: 1063475,
    graphic: 3922,
    hues: [1109],
    properties: { hitLeechHits: 40, swingSpeed: 30, damageIncrease: 35 },
    slayer: 'repond',
    durability: 255,
  },
  {
    key: 'nox rangers heavy crossbow',
    cliloc: 1063485,
    graphic: 5117,
    hues: [1420],
    properties: { hitLeechStam: 40, spellChanneling: 1, swingSpeed: 30, damageIncrease: 20 },
    resists: { poison: 10 },
    damageKinds: { poison: 50 },
    durability: 255,
  },
  {
    key: 'orcish visage',
    cliloc: 1070691,
    graphic: 7947,
    hues: [1426],
    properties: { selfRepair: 3, strBonus: 10, stamBonus: 5 },
    baseResists: { physical: 8, fire: 5, cold: 3, poison: 3, energy: 5 },
    durability: 255,
  },
  {
    key: 'polar bear mask',
    cliloc: 1070637,
    graphic: 5445,
    hues: [1153, 1150],
    properties: { selfRepair: 3, regenHits: 2, nightSight: 1 },
    baseResists: { physical: 15, cold: 21 },
    durability: 255,
  },
  {
    key: 'shield of invulnerability',
    cliloc: 1070693,
    graphic: 7108,
    hues: [1266],
    properties: {
      spellChanneling: 1,
      reflectPhysical: 10,
      defendChance: 15,
      lowerRequirements: 100,
    },
    baseResists: { physical: 8, fire: 0, cold: 0, poison: 0, energy: 0 },
    durability: 255,
  },
  {
    key: 'staff of power',
    cliloc: 1070692,
    graphic: 3568,
    hues: [1266, 1263],
    properties: {
      mageWeapon: 15,
      spellChanneling: 1,
      spellDamage: 5,
      castRecovery: 2,
      lowerManaCost: 5,
    },
    durability: 255,
  },
  {
    key: 'violet courage',
    cliloc: 1063471,
    graphic: 7172,
    hues: [1158, 1168],
    properties: { luck: 95, defendChance: 15, lowerRequirements: 100, mageArmour: 1 },
    baseResists: { physical: 14, fire: 12, cold: 12, poison: 8, energy: 9 },
    durability: 255,
  },
  {
    key: 'heart of the lion',
    cliloc: 1070817,
    graphic: 5141,
    hues: [1281],
    properties: { luck: 95, defendChance: 15, lowerRequirements: 100, mageArmour: 1 },
    baseResists: { physical: 15, fire: 10, cold: 10, poison: 10, energy: 10 },
    durability: 255,
  },
  {
    key: 'wrath of the dryad',
    cliloc: 1070853,
    graphic: 5112,
    hues: [668],
    properties: { hitLeechMana: 50, hitLightning: 33, hitChance: 15, damageIncrease: 40 },
    damageKinds: { poison: 100 },
    durability: 255,
  },
  {
    key: 'pixie swatter',
    cliloc: 1070854,
    graphic: 9916,
    hues: [138],
    properties: { hitPoisonArea: 75, swingSpeed: 30, useBestSkill: 1 },
    resists: { fire: 12, energy: 12 },
    damageKinds: { fire: 100 },
    slayer: 'fey',
    durability: 255,
  },
  {
    key: 'gloves of the pugilist',
    cliloc: 1070690,
    graphic: 5062,
    hues: [1745],
    properties: { dexBonus: 8, damageIncrease: 15 },
    baseResists: { physical: 18 },
    skillBonuses: { Wrestling: 10 },
    durability: 255,
  },
];
