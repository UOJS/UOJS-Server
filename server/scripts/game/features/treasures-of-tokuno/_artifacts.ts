/**
 * The treasures of Tokuno: the first Treasures of Tokuno's twenty minor
 * artifacts that Tokuno's creatures may give, and the ten greater rewards Ihara
 * Soko gives for ten of them; then what the second and third added (the metal
 * and lesser pigments, Leurocian's Mempo of Fortune) and what each of the three
 * gives. Each is in the same shape as a paragon's artifact
 * (game/creatures/_paragon-artifacts.ts): its graphic, the client's name for it by number, its
 * colour, and its properties in this server's keys (game/items/_properties.ts).
 * `baseResists` are what its armour (or hat) resists in place of its kind's;
 * `resists` are added on top (a weapon's resistance bonuses). `durability` is
 * the condition it is made with.
 *
 * Six of the minor treasures are more than a dressed item, and are made by the
 * treasures-of-tokuno system itself: the Ancient Urn and the Honorable Swords
 * (each of a name), the Pigments of Tokuno, the Flute of Renewal (a slayer
 * flute whose uses come back), and the Chest of Heirlooms (locked, trapped and
 * full). They are listed here by `special`.
 *
 * Not a script itself: a file whose name begins with an underscore is a helper
 * for the scripts beside it.
 */

import type { Artifact } from '../../creatures/_paragon-artifacts.ts';

export interface TokunoTreasure extends Artifact {
  /** One the treasures-of-tokuno system makes in its own way. */
  readonly special?:
    'urn' | 'swords' | 'pigments' | 'flute' | 'chest' | 'metal pigments' | 'lesser pigments';
  /** Kept with its owner when they die (blessed). */
  readonly blessed?: boolean;
}

const LASTING = 255;

/** The first Treasures of Tokuno's minor artifacts. */
export const MINOR_TREASURES: readonly TokunoTreasure[] = [
  {
    key: 'ancient farmers kasa',
    cliloc: 1070922,
    graphic: 0x2798,
    hues: [0],
    properties: { strBonus: 5, stamBonus: 5, regenStam: 5 },
    skillBonuses: { 'Animal Lore': 5 },
    baseResists: { cold: 19 },
    durability: LASTING,
  },
  {
    key: 'ancient samurai do',
    cliloc: 1070926,
    graphic: 0x277d,
    hues: [0],
    properties: { lowerRequirements: 100, mageArmour: 1 },
    skillBonuses: { Parrying: 10 },
    baseResists: { physical: 15, fire: 12, cold: 10, poison: 11, energy: 8 },
    durability: LASTING,
  },
  {
    key: 'arms of tactical excellence',
    cliloc: 1070921,
    graphic: 0x277e,
    hues: [0],
    properties: { dexBonus: 5 },
    skillBonuses: { Tactics: 12 },
    baseResists: { fire: 9, cold: 13, poison: 8 },
    durability: LASTING,
  },
  {
    key: 'black lotus hood',
    cliloc: 1070919,
    graphic: 0x278f,
    hues: [0],
    properties: { lowerManaCost: 6, hitChance: 6, selfRepair: 5 },
    baseResists: { physical: 0, fire: 11, cold: 15, poison: 11, energy: 11 },
    durability: LASTING,
  },
  {
    key: 'daimyos helm',
    cliloc: 1070920,
    graphic: 0x2785,
    hues: [0],
    properties: { lowerRequirements: 100, mageArmour: 1, selfRepair: 3, swingSpeed: 10 },
    baseResists: { cold: 10 },
    durability: LASTING,
  },
  {
    key: 'demon forks',
    cliloc: 1070917,
    graphic: 0x27af,
    hues: [0],
    properties: { reflectPhysical: 10, damageIncrease: 35, defendChance: 10 },
    resists: { fire: 10, poison: 10 },
    durability: LASTING,
  },
  {
    key: 'dragon nunchaku',
    cliloc: 1070914,
    graphic: 0x27ae,
    hues: [0],
    properties: { selfRepair: 3, hitFireball: 50, damageIncrease: 40, swingSpeed: 20 },
    resists: { fire: 5 },
    durability: LASTING,
  },
  {
    key: 'exiler',
    cliloc: 1070913,
    graphic: 0x27a6,
    hues: [0],
    properties: { hitDispel: 33, damageIncrease: 40, swingSpeed: 20 },
    slayer: 'exorcism',
    damageKinds: { energy: 100 },
    durability: LASTING,
  },
  {
    key: 'gloves of the sun',
    cliloc: 1070924,
    graphic: 0x2792,
    hues: [0],
    properties: { regenHits: 2, nightSight: 1, lowerManaCost: 5, lowerReagentCost: 18 },
    baseResists: { fire: 24 },
    durability: LASTING,
  },
  {
    key: 'hanzos bow',
    cliloc: 1070918,
    graphic: 0x27a5,
    hues: [0],
    properties: { hitLeechHits: 40, selfRepair: 3, damageIncrease: 50 },
    skillBonuses: { Ninjitsu: 10 },
    durability: LASTING,
  },
  {
    key: 'legs of stability',
    cliloc: 1070925,
    graphic: 0x2788,
    hues: [0],
    properties: { stamBonus: 5, selfRepair: 3, lowerRequirements: 100, mageArmour: 1 },
    baseResists: { physical: 20, poison: 18 },
    durability: LASTING,
  },
  {
    key: 'peasants bokuto',
    cliloc: 1070912,
    graphic: 0x27a8,
    hues: [0],
    properties: { selfRepair: 3, hitLowerDefend: 30, damageIncrease: 35, swingSpeed: 10 },
    slayer: 'snakes bane',
    durability: LASTING,
  },
  {
    key: 'pilfered dancer fans',
    cliloc: 1070916,
    graphic: 0x27a3,
    hues: [0],
    properties: {
      damageIncrease: 20,
      swingSpeed: 20,
      castRecovery: 2,
      defendChance: 5,
      spellChanneling: 1,
    },
    durability: LASTING,
  },
  {
    key: 'the destroyer',
    cliloc: 1070915,
    graphic: 0x27a2,
    hues: [0],
    properties: { hitLeechStam: 40, strBonus: 6, hitChance: 10, damageIncrease: 50 },
    durability: LASTING,
  },
  {
    key: 'tome of enlightenment',
    cliloc: 1070934,
    graphic: 0x0efa,
    hues: [0x455],
    properties: { intBonus: 5, spellDamage: 10, castSpeed: 1 },
  },
  { key: 'ancient urn', cliloc: 1071014, graphic: 0x241d, hues: [0], special: 'urn' },
  { key: 'honorable swords', cliloc: 1071015, graphic: 0x2853, hues: [0], special: 'swords' },
  {
    key: 'pigments of tokuno',
    cliloc: 1070933,
    graphic: 0x0eff,
    hues: [0],
    special: 'pigments',
    kind: 'pigments of tokuno',
  },
  { key: 'flute of renewal', cliloc: 1070927, graphic: 0x2805, hues: [0], special: 'flute' },
  { key: 'chest of heirlooms', cliloc: 1070937, graphic: 0x2811, hues: [0], special: 'chest' },
];

/** The first Treasures of Tokuno's greater rewards, as Ihara Soko offers them, with the words shown when the pointer rests on each. The last is a choice of pigments. */
export const GREATER_TREASURES: readonly (TokunoTreasure & { readonly about: number })[] = [
  {
    key: 'swords of prosperity',
    cliloc: 1070963,
    about: 1071002,
    graphic: 0x27a9,
    hues: [0],
    properties: { mageWeapon: 0, spellChanneling: 1, castSpeed: 1, luck: 200 },
    damageKinds: { fire: 100 },
    durability: LASTING,
  },
  {
    key: 'sword of the stampede',
    cliloc: 1070964,
    about: 1070978,
    graphic: 0x27a2,
    hues: [0],
    properties: { hitHarm: 100, hitChance: 10, damageIncrease: 60 },
    damageKinds: { cold: 100 },
    durability: LASTING,
  },
  {
    key: 'winds edge',
    cliloc: 1070965,
    about: 1071003,
    graphic: 0x27a3,
    hues: [0],
    properties: { hitLeechMana: 40, damageIncrease: 50, swingSpeed: 50, defendChance: 10 },
    damageKinds: { energy: 100 },
    durability: LASTING,
  },
  {
    key: 'darkened sky',
    cliloc: 1070966,
    about: 1071004,
    graphic: 0x27ad,
    hues: [0],
    properties: { hitLightning: 60, swingSpeed: 25, damageIncrease: 50 },
    damageKinds: { cold: 50, energy: 50 },
    durability: LASTING,
  },
  {
    key: 'the horselord',
    cliloc: 1070967,
    about: 1071005,
    graphic: 0x27a5,
    hues: [0],
    properties: { dexBonus: 5, regenMana: 1, luck: 125, damageIncrease: 50 },
    slayer: 'elemental ban',
    slayer2: 'reptilian death',
    durability: LASTING,
  },
  {
    key: 'rune beetle carapace',
    cliloc: 1070968,
    about: 1071006,
    graphic: 0x277d,
    hues: [0],
    properties: {
      manaBonus: 10,
      regenMana: 3,
      lowerManaCost: 15,
      lowerRequirements: 100,
      mageArmour: 1,
    },
    baseResists: { cold: 14, energy: 14 },
    durability: LASTING,
  },
  {
    key: 'kasa of the rajin',
    cliloc: 1070969,
    about: 1071007,
    graphic: 0x2798,
    hues: [0],
    properties: { spellDamage: 12 },
    baseResists: { physical: 12, fire: 17, cold: 21, poison: 17, energy: 17 },
    durability: LASTING,
  },
  {
    key: 'stormgrip',
    cliloc: 1070970,
    about: 1071008,
    graphic: 0x2792,
    hues: [0],
    properties: { intBonus: 8, luck: 125, damageIncrease: 25 },
    baseResists: { physical: 10, cold: 18, energy: 18 },
    durability: LASTING,
  },
  {
    key: 'tome of lost knowledge',
    cliloc: 1070971,
    about: 1071009,
    graphic: 0x0efa,
    hues: [0x530],
    properties: { intBonus: 8, lowerManaCost: 15, spellDamage: 15 },
    skillBonuses: { Magery: 15 },
    blessed: true,
  },
  {
    key: 'pigments of tokuno',
    cliloc: 1070933,
    about: 1071011,
    graphic: 0x0eff,
    hues: [0],
    special: 'pigments',
    kind: 'pigments of tokuno',
  },
];

/** The first Treasures of Tokuno's pigments of Tokuno: each colour's name, its hue and the client's words for it. Fifty uses each. */
export const PIGMENTS: readonly { key: string; hue: number; cliloc: number }[] = [
  { key: 'paragon gold', hue: 0x501, cliloc: 1070987 },
  { key: 'violet courage purple', hue: 0x486, cliloc: 1070988 },
  { key: 'invulnerability blue', hue: 0x4f2, cliloc: 1070989 },
  { key: 'luna white', hue: 0x47e, cliloc: 1070990 },
  { key: 'dryad green', hue: 0x48f, cliloc: 1070991 },
  { key: 'shadow dancer black', hue: 0x455, cliloc: 1070992 },
  { key: 'berserker red', hue: 0x21, cliloc: 1070993 },
  { key: 'nox green', hue: 0x58c, cliloc: 1070994 },
  { key: 'rum red', hue: 0x66c, cliloc: 1070995 },
  { key: 'fire orange', hue: 0x54f, cliloc: 1070996 },
];

/** The second Treasures of Tokuno's pigments of Tokuno, the metal colours, as Ihara Soko offers them then. Fifty uses each. */
export const METAL_PIGMENTS: readonly { key: string; hue: number; cliloc: number }[] = [
  { key: 'faded coal', hue: 0x96a, cliloc: 1079579 },
  { key: 'coal', hue: 0x96b, cliloc: 1079580 },
  { key: 'faded gold', hue: 0x972, cliloc: 1079581 },
  { key: 'storm bronze', hue: 0x977, cliloc: 1079582 },
  { key: 'rose', hue: 0x97c, cliloc: 1079583 },
  { key: 'midnight coal', hue: 0x96c, cliloc: 1079584 },
  { key: 'faded bronze', hue: 0x975, cliloc: 1079585 },
  { key: 'faded rose', hue: 0x97b, cliloc: 1079586 },
  { key: 'deep rose', hue: 0x97e, cliloc: 1079587 },
];

/** The colours the third Treasures of Tokuno's lesser pigments come in, one use each: one in eleven is of no colour. */
export const LESSER_PIGMENTS: readonly { hue: number; cliloc?: number }[] = [
  { hue: 0 },
  { hue: 0x02e, cliloc: 1071458 }, // Pale Orange
  { hue: 0x4b9, cliloc: 1071455 }, // Fresh Rose
  { hue: 0x005, cliloc: 1071459 }, // Chaos Blue
  { hue: 0x3e9, cliloc: 1071451 }, // Silver
  { hue: 0x227, cliloc: 1071457 }, // Noble Gold
  { hue: 0x1c8, cliloc: 1071454 }, // Light Green
  { hue: 0x24f, cliloc: 1071456 }, // Pale Blue
  { hue: 0x145, cliloc: 1071450 }, // Fresh Plum
  { hue: 0x3f0, cliloc: 1071452 }, // Deep Brown
  { hue: 0x41a, cliloc: 1071453 }, // Burnt Brown
];

/**
 * What the second and third Treasures of Tokuno added to the minor treasures: the metal pigments
 * (one use, of one of the twenty-nine metal hues, or one time in thirty of none), the lesser
 * pigments (one use, of one of ten colours) and Leurocian's Mempo of Fortune.
 */
export const LATER_TREASURES: readonly TokunoTreasure[] = [
  {
    key: 'metal pigments of tokuno',
    cliloc: 1070933,
    graphic: 0x0eff,
    hues: [0],
    special: 'metal pigments',
    kind: 'pigments of tokuno',
  },
  {
    key: 'lesser pigments of tokuno',
    cliloc: 1070933,
    graphic: 0x0eff,
    hues: [0],
    special: 'lesser pigments',
    kind: 'pigments of tokuno',
  },
  {
    key: 'leurocians mempo of fortune',
    cliloc: 1071460,
    graphic: 0x277a,
    hues: [0x501],
    properties: { luck: 300, regenMana: 1 },
    baseResists: { physical: 15, fire: 10, cold: 10, poison: 10, energy: 15 },
    durability: LASTING,
  },
];

/** Which of the three Treasures of Tokuno. */
export type TokunoRound = 1 | 2 | 3;

const WITHOUT_PIGMENTS = MINOR_TREASURES.filter((one) => one.special !== 'pigments').map(
  (one) => one.key,
);
const six = (key: string): string[] => Array.from({ length: 6 }, () => key);

/**
 * What Tokuno's creatures give in each of the three, by key, each as likely as the next: the
 * first's twenty; in the second the pigments are metal ones, six times as likely as any other;
 * in the third lesser ones, as likely again, and the mempo besides.
 */
export const MINOR_DROPS: Readonly<Record<TokunoRound, readonly string[]>> = {
  1: MINOR_TREASURES.map((one) => one.key),
  2: [...WITHOUT_PIGMENTS, ...six('metal pigments of tokuno')],
  3: [...WITHOUT_PIGMENTS, ...six('lesser pigments of tokuno'), 'leurocians mempo of fortune'],
};

/** The names an Ancient Urn or the Honorable Swords may be of (AncientUrn's list). */
export const HEIRLOOM_NAMES = [
  'Akira',
  'Avaniaga',
  'Aya',
  'Chie',
  'Emiko',
  'Fumiyo',
  'Gennai',
  'Gennosuke',
  'Genjo',
  'Hamato',
  'Harumi',
  'Ikuyo',
  'Juri',
  'Kaori',
  'Kaoru',
  'Kiyomori',
  'Mayako',
  'Motoki',
  'Musashi',
  'Nami',
  'Nobukazu',
  'Roku',
  'Romi',
  'Ryo',
  'Sanzo',
  'Sakamae',
  'Satoshi',
  'Takamori',
  'Takuro',
  'Teruyo',
  'Toshiro',
  'Yago',
  'Yeijiro',
  'Yoshi',
  'Zeshin',
] as const;
