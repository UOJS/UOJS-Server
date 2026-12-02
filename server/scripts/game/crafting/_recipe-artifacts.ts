import type { Thing } from '@uojs/server/scripting';
import { dressArtifact } from '../items/_artifacts.ts';
import type { Artifact } from '../creatures/_paragon-artifacts.ts';
import { SLAYER_GROUPS } from '../items/_slayers.ts';

/**
 * The arms, armour and jewels of Mondain's Legacy's recipe scrolls
 * (_recipes.ts), each a thing of its own made on the plain thing it is (a
 * true spellblade an elven spellblade, the Bramble Coat a woodland chest),
 * and given its name, colour and properties as it is made, as an artifact is
 * (game/items/_artifacts.ts). A smith, a bowyer, a carpenter, a tailor and a tinker make
 * them once they have learnt how; crafting/recipe-artifacts.ts is their kinds.
 *
 * In the shape of a paragon's artifact (game/creatures/_paragon-artifacts.ts): its key is
 * the name of its kind, as its trade lists it; its graphic is the plain
 * thing's; its properties are in this server's keys (game/items/_properties.ts), what a
 * weapon or jewel resists besides as `resists`, what armour resists in place
 * of its kind's as `baseResists`. Besides:
 *
 * - `plainThing`: one the game does not count as an artifact (the serrated
 *   war cleaver, the heavy ornate axe, the ruby, emerald and silver-etched
 *   maces, the lightweight shortbow), which is made the same way.
 * - `randomSlayer`: a slayer of one of the six groups, as a runic tool gives
 *   one (their super slayer one time in ten): the slayer longbow.
 * - `talismanSlayer`: a slayer of one of the talismans' kinds too
 *   (game/items/_talismans.ts): the butcher's war cleaver of cattle.
 * - `elfOnly`: elven armour, which only an elf may wear (game/features/ml-dungeons/artifacts.ts).
 *
 * A weapon whose harm is all of one kind is coloured for it, as the game
 * colours such a weapon (cold 1266, fire 1260, energy 1278), where it has
 * no colour of its own. The Runesabre is a Mage Weapon of -29 skill.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export interface RecipeArtifact extends Artifact {
  readonly plainThing?: true;
  readonly randomSlayer?: true;
  readonly talismanSlayer?: string;
  readonly elfOnly?: true;
}

const SPELLBLADE = 0x2d20;
const ASSASSIN_SPIKE = 0x2d21;
const LEAFBLADE = 0x2d22;
const WAR_CLEAVER = 0x2d2f;
const MACHETE = 0x2d35;
const RUNE_BLADE = 0x2d32;
const RADIANT_SCIMITAR = 0x2d33;
const ORNATE_AXE = 0x2d28;
const DIAMOND_MACE = 0x2d24;
const LONGBOW = 0x2d1e;
const SHORTBOW = 0x2d2b;
const REPEATING_CROSSBOW = 0x26c3;
const WILD_STAFF = 0x2d25;

const COLD = 1266;
const FIRE = 1260;
const ENERGY = 1278;

/** One of these, by its key, client's words, plain thing and what it has. */
const a = (
  key: string,
  cliloc: number,
  graphic: number,
  rest: Omit<RecipeArtifact, 'key' | 'cliloc' | 'graphic' | 'hues'> & { hue?: number } = {},
): RecipeArtifact => {
  const { hue, ...more } = rest;
  return { key, cliloc, graphic, hues: [hue ?? 0], ...more };
};

export const RECIPE_ARTIFACTS: readonly RecipeArtifact[] = [
  // The smith's, of a gem each.
  a('true spellblade', 1073513, SPELLBLADE, {
    properties: { spellChanneling: 1, castSpeed: -1 },
  }),
  a('icy spellblade', 1073514, SPELLBLADE, { resists: { cold: 5 } }),
  a('fiery spellblade', 1073515, SPELLBLADE, { resists: { fire: 5 } }),
  a('spellblade of defense', 1073516, SPELLBLADE, { properties: { defendChance: 5 } }),
  a('true assassin spike', 1073517, ASSASSIN_SPIKE, {
    properties: { hitChance: 4, damageIncrease: 4 },
  }),
  a('charged assassin spike', 1073518, ASSASSIN_SPIKE, { properties: { hitLightning: 10 } }),
  a('magekiller assassin spike', 1073519, ASSASSIN_SPIKE, { properties: { hitLeechMana: 16 } }),
  a('wounding assassin spike', 1073520, ASSASSIN_SPIKE, { properties: { hitHarm: 15 } }),
  a('true leafblade', 1073521, LEAFBLADE, { resists: { poison: 5 } }),
  a('luckblade', 1073522, LEAFBLADE, { properties: { luck: 20 } }),
  a('magekiller leafblade', 1073523, LEAFBLADE, { properties: { hitLeechMana: 16 } }),
  a('leafblade of ease', 1073524, LEAFBLADE, { properties: { useBestSkill: 1 } }),
  a('knights war cleaver', 1073525, WAR_CLEAVER, { properties: { regenHits: 3 } }),
  a('butchers war cleaver', 1073526, WAR_CLEAVER, { talismanSlayer: 'bovine' }),
  a('serrated war cleaver', 1073527, WAR_CLEAVER, {
    properties: { damageIncrease: 7 },
    plainThing: true,
  }),
  a('true war cleaver', 1073528, WAR_CLEAVER, {
    properties: { damageIncrease: 4, regenHits: 2 },
  }),
  a('adventurers machete', 1073533, MACHETE, { properties: { luck: 20 } }),
  a('orcish machete', 1073534, MACHETE, { properties: { intBonus: -5, damageIncrease: 10 } }),
  a('machete of defense', 1073535, MACHETE, { properties: { defendChance: 5 } }),
  a('diseased machete', 1073536, MACHETE, { properties: { hitPoisonArea: 25 } }),
  a('runesabre', 1073537, RUNE_BLADE, {
    skillBonuses: { 'Resisting Spells': 5 },
    properties: { mageWeapon: 29 },
  }),
  a('mages rune blade', 1073538, RUNE_BLADE, { properties: { castSpeed: 1 } }),
  a('rune blade of knowledge', 1073539, RUNE_BLADE, { properties: { spellDamage: 5 } }),
  a('corrupted rune blade', 1073540, RUNE_BLADE, { resists: { physical: -5, poison: 12 } }),
  a('true radiant scimitar', 1073541, RADIANT_SCIMITAR, { properties: { nightSight: 1 } }),
  a('darkglow scimitar', 1073542, RADIANT_SCIMITAR, { properties: { hitDispel: 10 } }),
  a('icy scimitar', 1073543, RADIANT_SCIMITAR, { properties: { hitHarm: 15 } }),
  a('twinkling scimitar', 1073544, RADIANT_SCIMITAR, { properties: { defendChance: 6 } }),
  a('guardian axe', 1073545, ORNATE_AXE, { properties: { hitsBonus: 4, regenHits: 1 } }),
  a('singing axe', 1073546, ORNATE_AXE, { skillBonuses: { Musicianship: 5 } }),
  a('thundering axe', 1073547, ORNATE_AXE, { properties: { hitLightning: 10 } }),
  a('heavy ornate axe', 1073548, ORNATE_AXE, {
    properties: { damageIncrease: 8 },
    plainThing: true,
  }),
  a('ruby mace', 1073529, DIAMOND_MACE, { properties: { damageIncrease: 5 }, plainThing: true }),
  a('emerald mace', 1073530, DIAMOND_MACE, { resists: { poison: 5 }, plainThing: true }),
  a('sapphire mace', 1073531, DIAMOND_MACE, { resists: { energy: 5 } }),
  a('silver etched mace', 1073532, DIAMOND_MACE, { slayer: 'exorcism', plainThing: true }),
  // The smith's greater, of a peerless boss's parts.
  a('rune carving knife', 1072915, ASSASSIN_SPIKE, {
    hue: 0x48d,
    properties: {
      hitLeechMana: 40,
      regenStam: 2,
      lowerManaCost: 10,
      swingSpeed: 35,
      damageIncrease: 30,
    },
  }),
  a('cold forged blade', 1072916, SPELLBLADE, {
    hue: COLD,
    properties: {
      hitHarm: 40,
      spellChanneling: 1,
      nightSight: 1,
      swingSpeed: 25,
      damageIncrease: 50,
    },
    damageKinds: { cold: 100 },
  }),
  a('overseer sundered blade', 1072920, RADIANT_SCIMITAR, {
    hue: FIRE,
    properties: { regenStam: 2, hitChance: 10, swingSpeed: 35, damageIncrease: 45 },
    damageKinds: { fire: 100 },
  }),
  a('luminous rune blade', 1072922, RUNE_BLADE, {
    hue: ENERGY,
    properties: {
      hitLightning: 40,
      selfRepair: 5,
      nightSight: 1,
      swingSpeed: 25,
      damageIncrease: 55,
    },
    damageKinds: { energy: 100 },
  }),
  a('shard thrasher', 1072918, DIAMOND_MACE, {
    hue: 0x4f2,
    properties: {
      hitPhysicalArea: 30,
      stamBonus: 8,
      hitChance: 10,
      swingSpeed: 35,
      damageIncrease: 40,
    },
  }),
  // The bowyer's, of a gem each.
  a('barbed longbow', 1073505, LONGBOW, { properties: { reflectPhysical: 12 } }),
  a('slayer longbow', 1073506, LONGBOW, { randomSlayer: true }),
  a('frozen longbow', 1073507, LONGBOW, { properties: { swingSpeed: -5, defendChance: 10 } }),
  a('longbow of might', 1073508, LONGBOW, { properties: { damageIncrease: 5 } }),
  a('rangers shortbow', 1073509, SHORTBOW, { properties: { swingSpeed: 5 } }),
  a('lightweight shortbow', 1073510, SHORTBOW, { properties: { balanced: 1 }, plainThing: true }),
  a('mystical shortbow', 1073511, SHORTBOW, {
    properties: { spellChanneling: 1, castSpeed: -1 },
  }),
  a('assassins shortbow', 1073512, SHORTBOW, { properties: { hitChance: 3, damageIncrease: 4 } }),
  // The bowyer's greater.
  a('blight gripped longbow', 1072907, LONGBOW, {
    hue: 0x8a4,
    properties: {
      hitPoisonArea: 20,
      regenStam: 3,
      nightSight: 1,
      swingSpeed: 20,
      damageIncrease: 35,
    },
  }),
  a('faerie fire', 1072908, LONGBOW, {
    hue: 0x489,
    properties: {
      balanced: 1,
      dexBonus: 3,
      swingSpeed: 20,
      damageIncrease: 60,
      hitFireball: 25,
    },
    damageKinds: { fire: 100 },
    durability: 255,
  }),
  a('silvanis feywood bow', 1072955, LONGBOW, {
    hue: 0x1a,
    properties: { spellChanneling: 1, hitChance: 12, swingSpeed: 30, damageIncrease: 35 },
    damageKinds: { energy: 100 },
  }),
  a('mischief maker', 1072910, SHORTBOW, {
    hue: 0x8ab,
    properties: { balanced: 1, swingSpeed: 35, damageIncrease: 45 },
    slayer: 'silver',
    damageKinds: { cold: 100 },
  }),
  a('the night reaper', 1072912, REPEATING_CROSSBOW, {
    hue: 0x41c,
    properties: { nightSight: 1, swingSpeed: 25, damageIncrease: 55 },
    slayer: 'exorcism',
  }),
  // The carpenter's staves, of a gem each, and its greater: a staff, a crown and a coat.
  a('arcanists wild staff', 1073549, WILD_STAFF, {
    properties: { manaBonus: 3, damageIncrease: 3 },
  }),
  a('ancient wild staff', 1073550, WILD_STAFF, { resists: { poison: 5 } }),
  a('thorned wild staff', 1073551, WILD_STAFF, { properties: { reflectPhysical: 12 } }),
  a('hardened wild staff', 1073552, WILD_STAFF, { properties: { damageIncrease: 5 } }),
  a('phantom staff', 1072919, WILD_STAFF, {
    hue: 0x1,
    properties: { regenHits: 2, nightSight: 1, swingSpeed: 20, damageIncrease: 60 },
    damageKinds: { cold: 50, poison: 50 },
  }),
  a('ironwood crown', 1072924, 0x2b71, {
    hue: 0x1,
    properties: { selfRepair: 3, strBonus: 5, dexBonus: 5, intBonus: 5 },
    baseResists: { physical: 10, fire: 6, cold: 7, poison: 7, energy: 10 },
    elfOnly: true,
  }),
  a('bramble coat', 1072925, 0x2b67, {
    hue: 0x1,
    properties: { selfRepair: 3, hitsBonus: 4, luck: 150, reflectPhysical: 25, defendChance: 15 },
    baseResists: { physical: 10, fire: 8, cold: 7, poison: 8, energy: 7 },
    elfOnly: true,
  }),
  // The tailor's greater: leaf armour.
  a('song woven mantle', 1072931, 0x2fc8, {
    hue: 0x493,
    skillBonuses: { Musicianship: 10 },
    properties: { luck: 100, defendChance: 5 },
    baseResists: { physical: 14, cold: 14, energy: 16 },
    elfOnly: true,
  }),
  a('spell woven britches', 1072929, 0x2fc9, {
    hue: 0x487,
    skillBonuses: { Meditation: 10 },
    properties: { intBonus: 8, spellDamage: 10, lowerManaCost: 10 },
    baseResists: { fire: 15, poison: 16 },
    elfOnly: true,
  }),
  a('stitchers mittens', 1072932, 0x2fc6, {
    hue: 0x481,
    skillBonuses: { Healing: 10 },
    properties: { dexBonus: 5, lowerReagentCost: 30 },
    baseResists: { physical: 20, cold: 20 },
    elfOnly: true,
  }),
  // The tinker's jewels.
  a('essence of battle', 1072935, 0x108a, {
    hue: 0x550,
    properties: { dexBonus: 7, strBonus: 7, damageIncrease: 30 },
  }),
  a('pendant of the magi', 1072937, 0x1088, {
    hue: 0x48d,
    properties: {
      intBonus: 10,
      regenMana: 3,
      spellDamage: 5,
      lowerManaCost: 10,
      lowerReagentCost: 30,
    },
  }),
  a('resilient bracer', 1072933, 0x1086, {
    hue: 0x488,
    skillBonuses: { 'Resisting Spells': 15 },
    properties: { hitsBonus: 5, regenHits: 2, defendChance: 10 },
    resists: { physical: 20 },
  }),
];

export const RECIPE_ARTIFACT: ReadonlyMap<string, RecipeArtifact> = new Map(
  RECIPE_ARTIFACTS.map((one) => [one.key, one]),
);

/** A slayer of one of the six groups: their super slayer one time in ten, or one of their lesser. */
function randomSlayer(): string | undefined {
  const group = SLAYER_GROUPS[Math.floor(Math.random() * 6)] ?? SLAYER_GROUPS[0];
  if (!group) return undefined;
  if (group.entries.length === 0 || Math.random() < 0.1) return group.super.name;
  return group.entries[Math.floor(Math.random() * group.entries.length)]?.name;
}

/**
 * Makes a thing one of these, as it is made: as an artifact (game/items/_artifacts.ts),
 * though not counted one where the game does not, a slayer of the talismans'
 * kinds or of a random group where it is one, for elves only where it is.
 */
export function dressRecipeArtifact(thing: Thing, artifact: RecipeArtifact): void {
  dressArtifact(thing, artifact);
  if (artifact.plainThing) thing.set('artifact', undefined);
  if (artifact.randomSlayer) {
    const slayer = randomSlayer();
    if (slayer) thing.set('slayer', slayer);
  }
  if (artifact.talismanSlayer) thing.set('talismanSlayer', artifact.talismanSlayer);
  if (artifact.elfOnly) thing.set('elfOnly', true);
}
