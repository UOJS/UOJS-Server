import type { EraKey } from '@uojs/server/scripting';
import { DOOM_ARTIFACTS } from './_artifacts.ts';
import type { Artifact } from '../../creatures/_paragon-artifacts.ts';

/**
 * Dungeon Doom as Time of Legends' Publish 96 (9 February 2017) reworked it
 * (rework.ts does it, index.ts asks it; game/features/doom/items-artifacts.ts
 * makes the things): the Gauntlet's rewards, its new artifacts and those made
 * from the old ones with the blood of the Dark Father, the blood itself, the
 * bosses' new skills, and Vrulkax, who makes the new things a gargoyle's.
 *
 * The rewards. "Doom drops now come from the Guaranteed Reward System as
 * equal drops": fifteen entries, each as likely as any other. Eight of the
 * old artifacts on their own (the Hat and Staff of the Magi, the Ornament of
 * the Magician, the Shadow Dancer Leggings, the Ring of the Elements, the
 * Gauntlets of Nobility, the Leggings of Bane, the Midnight Bracers); the
 * four new ones (Glenda, the Bow of the Infinite Swarm, The Deceiver, The
 * Scholar's Halo); a recipe scroll of one of the four new crafts; "a random
 * legacy doom artifact", the other twenty-five "condensed into one reward
 * entry"; and "a randomly generated 'Prized' magic item that is at least a
 * Lesser Artifact, with no additional negative properties" (a budget of 800
 * to 1,200 for the random item generator, game/items/loot-revamp.ts).
 *
 * The recipes ("Artifact Recipes", Publish 96): the britches of warding and
 * gloves of feudal grip of Blacksmithy, the cuffs of the archmage of
 * Tailoring, at 5% at 120, and the bracelet of primal consumption of
 * Tinkering, at 5% at 100 (its notes still call it a ring); each from one
 * old artifact, five blood of the Dark Father and four gems.
 *
 * The blood: "The Dark Father drops 10 blood. The top three attackers on the
 * damage list (damage dealt, received, and healed) get 5, 3, and 2."
 *
 * The creatures: "The Fleshrenderer, Darknight Creeper, Impaler, Shadow
 * Knight, Abyssmal Horror, and Dark Father have updated AIs, stats, and
 * skills." The notes give no numbers; the only ones known are today's game's
 * (as the emulators have them), and what they have beyond Age of Shadows'
 * is taken from Time of Legends: the Necromancy and Spirit Speak of the
 * impaler, the shadow knight, the abysmal horror and the Dark Father (the
 * last two casting as necromancers do too), the flesh renderer's Necromancy,
 * the Focus of three, and the moves (the impaler's Armor Ignore, the abysmal
 * horror's Block, the Dark Father's Double Strike given up). The darknight
 * creeper's numbers are as they were.
 *
 * Vrulkax, the Exalted Artificer, "at the Royal City Crafting Plaza converts
 * new Doom crafted artifacts to gargoyle equivalents", only those whole
 * (1157368). The bracelet needs none: a gargoyle wears it as it is. Where in
 * the plaza he stands no source says; he stands by its artificers.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

const ALL = (value: number) =>
  ({ physical: value, fire: value, cold: value, poison: value, energy: value }) as const;

/** The four new artifacts of the Gauntlet. */
export const TOL_DOOM_ARTIFACTS: readonly Artifact[] = [
  {
    key: 'glenda',
    cliloc: 1157346,
    graphic: 0x13b4, // a club
    hues: [0],
    properties: {
      boneBreaker: 1,
      hitLeechMana: 20,
      hitLowerDefend: 70,
      strBonus: 16,
      damageIncrease: 100,
    },
    durability: 255,
  },
  {
    key: 'bow of the infinite swarm',
    cliloc: 1157347,
    graphic: 0x26c2, // a composite bow
    hues: [0],
    properties: {
      hitSwarm: 20,
      hitLeechMana: 50,
      hitLeechStam: 50,
      stamBonus: 8,
      regenStam: 3,
      swingSpeed: 30,
      damageIncrease: 50,
    },
    durability: 255,
  },
  {
    key: 'the deceiver',
    cliloc: 1157344,
    graphic: 0x1443, // a two-handed axe
    hues: [0],
    properties: {
      hitSparks: 20,
      hitLowerAttack: 20,
      hitEnergyArea: 75,
      hitLowerDefend: 20,
      hitLeechStam: 30,
      lowerManaCost: 8,
      damageIncrease: 75,
    },
    durability: 255,
  },
  {
    key: 'the scholars halo',
    cliloc: 1157354,
    graphic: 0x1540, // a bandana
    hues: [0],
    properties: { manaBonus: 15, regenMana: 2, spellDamage: 15, castSpeed: 1, lowerManaCost: 10 },
    baseResists: ALL(15),
    durability: 255,
  },
];

/** The eaters one of the britches of warding may have, one at random, at nine. */
export const BRITCHES_EATERS = [
  'eaterKinetic',
  'eaterFire',
  'eaterCold',
  'eaterPoison',
  'eaterEnergy',
  'eaterDamage',
] as const;
export const BRITCHES_EATER = 9;

/** What the four recipes make, as Publish 96's notes have them at the World Wide release. */
export const DOOM_CRAFTED: readonly Artifact[] = [
  {
    key: 'britches of warding',
    cliloc: 1157345,
    graphic: 0x13be, // chainmail leggings
    hues: [0],
    properties: { stamBonus: 12, hitChance: 10, lowerManaCost: 8 },
    baseResists: ALL(20),
    durability: 255,
  },
  {
    key: 'gloves of feudal grip',
    cliloc: 1157349,
    graphic: 0x2643, // dragon gloves
    hues: [0],
    properties: { strBonus: 8, stamBonus: 8, regenHits: 3, regenMana: 3, damageIncrease: 30 },
    baseResists: ALL(15),
    durability: 255,
  },
  {
    key: 'cuffs of the archmage',
    cliloc: 1157348,
    graphic: 0x144e, // bone arms
    hues: [0],
    properties: { manaBonus: 5, regenMana: 4, spellDamage: 20, mageArmour: 1 },
    skillBonuses: { 'Resisting Spells': 15 },
    baseResists: ALL(15),
    durability: 255,
  },
  {
    key: 'bracelet of primal consumption',
    cliloc: 1157350,
    graphic: 0x1086, // a bracelet
    hues: [0],
    properties: { eaterDamage: 6, luck: 200 },
    resists: ALL(20),
  },
];

/** The gargoyles' forms Vrulkax makes: each of a human artifact, by its key. */
export const GARGISH_FORMS: readonly (Artifact & { readonly from: string })[] = [
  {
    ...DOOM_CRAFTED[0]!,
    key: 'gargish britches of warding',
    from: 'britches of warding',
    graphic: 0x030e, // gargish platemail leggings
  },
  {
    ...DOOM_CRAFTED[1]!,
    key: 'kilt of feudal vise',
    from: 'gloves of feudal grip',
    cliloc: 1157367,
    graphic: 0x030c, // a gargish platemail kilt
  },
  {
    ...DOOM_CRAFTED[2]!,
    key: 'gargish cuffs of the archmage',
    from: 'cuffs of the archmage',
    graphic: 0x0284, // gargish stone arms
  },
  {
    ...TOL_DOOM_ARTIFACTS[1]!,
    key: 'glaive of the infinite swarm',
    from: 'bow of the infinite swarm',
    cliloc: 1157366,
    graphic: 0x090a, // a soul glaive
  },
];

/** The old artifacts each of their own in the rewards. */
export const EQUAL_LEGACY = [
  'hat of the magi',
  'staff of the magi',
  'ornament of the magician',
  'shadow dancer leggings',
  'ring of the elements',
  'gauntlets of nobility',
  'leggings of bane',
  'midnight bracers',
] as const;

/** One of the fifteen rewards. */
export type Reward =
  | { readonly kind: 'artifact'; readonly keys: readonly string[] }
  | { readonly kind: 'recipe' }
  | { readonly kind: 'prized' };

/** The fifteen equal rewards, in order. */
export const TOL_REWARDS: readonly Reward[] = [
  ...EQUAL_LEGACY.map((key) => ({ kind: 'artifact' as const, keys: [key] })),
  ...TOL_DOOM_ARTIFACTS.map((one) => ({ kind: 'artifact' as const, keys: [one.key] })),
  { kind: 'recipe' },
  {
    kind: 'artifact',
    keys: DOOM_ARTIFACTS.map((one) => one.key).filter(
      (key) => !(EQUAL_LEGACY as readonly string[]).includes(key),
    ),
  },
  { kind: 'prized' },
];

/** The recipe scrolls of the rework, one at random: the britches, the gloves, the bracelet, the cuffs. */
export const DOOM_RECIPES = [355, 356, 456, 585] as const;

/** The random item generator's budget for the Prized item, and the least power it must be (a Lesser Artifact). */
export const PRIZED_BUDGET = [800, 1200] as const;
export const PRIZED_LEAST_POWER = 5;
/** How often the generator is asked again for one strong enough before the last is taken. */
export const PRIZED_TRIES = 48;

/** The blood of the Dark Father given his three most busy foes, the first first. */
export const BLOOD_SHARES = [5, 3, 2] as const;

/** What the bosses have from Time of Legends besides their Age of Shadows numbers: skills, a skill drawn between two, or set. */
export const BOSS_SKILLS: Readonly<
  Record<string, Readonly<Record<string, number | readonly [number, number]>>>
> = {
  impaler: { Necromancy: [110, 120], 'Spirit Speak': [100, 110] },
  demonknight: { Necromancy: 120, 'Spirit Speak': 120 },
  fleshrenderer: { Necromancy: [105, 110], Focus: [5, 15] },
  shadowknight: { Necromancy: 110, 'Spirit Speak': 110, Focus: 120 },
  abysmalhorror: { Necromancy: 120, 'Spirit Speak': 120, Focus: [10, 20] },
};
export const REWORK_ERA: EraKey = 'tol';

/** Vrulkax: Ter Mur, the Royal City's crafting plaza, by its artificers (Beninort 792, 3436; Aurvidlem 792, 3427; Ansikart 801, 3436). The first of these he may stand on. */
export const TER_MUR = 5;
export const VRULKAX_SPOTS: readonly (readonly [number, number, number])[] = [
  [796, 3436, -10],
  [797, 3436, -10],
  [795, 3436, -10],
  [796, 3432, -10],
  [794, 3430, -10],
];
/** He says it to those who come near, no oftener than this, in seconds. */
export const VRULKAX_SPEAKS = 25;
