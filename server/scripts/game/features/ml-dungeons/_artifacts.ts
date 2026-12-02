import type { Thing } from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';
import type { Artifact } from '../../creatures/_paragon-artifacts.ts';

/**
 * Mondain's Legacy's twenty-one minor artifacts, and who gives them.
 *
 * Each is in the shape of a paragon's artifact (game/creatures/_paragon-artifacts.ts): its
 * key is the name of its kind of item (features/ml-dungeons/items-artifacts.ts, the talismans
 * in items/talismans-items.ts, the quivers in items/quivers-items.ts), its graphic the
 * plain thing's it is made on (a rune blade, a dragon helm), its colour, its
 * properties in this server's keys (game/items/_properties.ts), what its armour resists
 * in place of its kind's, and its condition. Besides:
 *
 * - `elfOnly`: only an elf may wear it, as it comes from a named creature;
 *   from a peerless boss's body anyone may.
 * - `talismanSlayer`: a weapon that is a slayer of one of the talismans' kinds
 *   too (game/items/_talismans.ts): the Flesh Ripper of mages.
 * - `velocity`: a bow's, the chance in a hundred that an arrow strikes the
 *   harder the farther it flies.
 * - `alsoAs`: another kind it is made as one time in two, in another look:
 *   the Aegis of Grace as a circlet.
 *
 * The talismans' and the quivers' own numbers are in their files.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export interface MlArtifact extends Artifact {
  readonly sort: 'weapon' | 'armour' | 'clothing' | 'quiver' | 'talisman';
  readonly elfOnly?: true;
  readonly talismanSlayer?: string;
  readonly alsoAs?: string;
}

const LASTING = 255;

export const ML_ARTIFACTS: readonly MlArtifact[] = [
  {
    key: 'aegis of grace',
    sort: 'armour',
    cliloc: 1075047,
    graphic: 0x2645, // a dragon helm
    hues: [0],
    skillBonuses: { 'Resisting Spells': 10 },
    properties: { defendChance: 20, selfRepair: 2 },
    baseResists: { physical: 10, fire: 9, cold: 7, poison: 7, energy: 15 },
    durability: LASTING,
    alsoAs: 'aegis of grace circlet',
  },
  {
    key: 'blade dance',
    sort: 'weapon',
    cliloc: 1075033,
    graphic: 0x2d32, // a rune blade
    hues: [0x66c],
    properties: {
      manaBonus: 8,
      spellChanneling: 1,
      damageIncrease: 30,
      hitLeechMana: 20,
      useBestSkill: 1,
    },
    durability: LASTING,
  },
  {
    key: 'bloodwood spirit',
    sort: 'talisman',
    cliloc: 1075034,
    graphic: 0x2f5a,
    hues: [0x27],
    skillBonuses: { 'Spirit Speak': 10, Necromancy: 5 },
  },
  {
    key: 'bonesmasher',
    sort: 'weapon',
    cliloc: 1075030,
    graphic: 0x2d24, // a diamond mace
    hues: [0x482],
    skillBonuses: { 'Mace Fighting': 10 },
    properties: { hitLeechMana: 40, selfRepair: 2 },
    durability: LASTING,
  },
  {
    key: 'boomstick',
    sort: 'weapon',
    cliloc: 1075032,
    graphic: 0x2d25, // a wild staff
    hues: [0x25],
    properties: { spellChanneling: 1, regenMana: 3, castSpeed: 1, lowerReagentCost: 20 },
    damageKinds: { chaos: 100 },
    durability: LASTING,
  },
  {
    key: 'brightsight lenses',
    sort: 'armour',
    cliloc: 1075039,
    graphic: 0x2fb8, // elven glasses
    hues: [0x501],
    properties: { nightSight: 1, regenMana: 3, selfRepair: 3 },
    baseResists: { physical: 9, fire: 29, cold: 7, poison: 8, energy: 7 },
    durability: LASTING,
  },
  {
    key: 'fey leggings',
    sort: 'armour',
    cliloc: 1075041,
    graphic: 0x13be, // chain legs
    hues: [0],
    properties: { hitsBonus: 6, defendChance: 20, mageArmour: 1 },
    baseResists: { physical: 12, fire: 8, cold: 7, poison: 4, energy: 19 },
    durability: LASTING,
    elfOnly: true,
  },
  {
    key: 'flesh ripper',
    sort: 'weapon',
    cliloc: 1075045,
    graphic: 0x2d21, // an assassin spike
    hues: [0x341],
    skillBonuses: { Anatomy: 10 },
    properties: { strBonus: 5, hitChance: 15, swingSpeed: 40, useBestSkill: 1 },
    talismanSlayer: 'mage',
    durability: LASTING,
  },
  {
    key: 'helm of swiftness',
    sort: 'armour',
    cliloc: 1075037,
    graphic: 0x2689, // a winged helm in a look of its own
    hues: [0x592],
    properties: { intBonus: 5, castSpeed: 1, castRecovery: 2, mageArmour: 1 },
    baseResists: { physical: 6, fire: 5, cold: 6, poison: 6, energy: 8 },
    durability: LASTING,
    elfOnly: true,
  },
  {
    key: 'pads of the cu sidhe',
    sort: 'clothing',
    cliloc: 1075048,
    graphic: 0x2307, // fur boots
    hues: [0x47e],
  },
  {
    key: 'quiver of rage',
    sort: 'quiver',
    cliloc: 1075038,
    graphic: 0x2fb7,
    hues: [0x24c],
  },
  {
    key: 'quiver of elements',
    sort: 'quiver',
    cliloc: 1075040,
    graphic: 0x2fb7,
    hues: [0xeb],
  },
  {
    key: "raed's glory",
    sort: 'weapon',
    cliloc: 1075036,
    graphic: 0x2d2f, // a war cleaver
    hues: [0x1e6],
    properties: { manaBonus: 8, spellChanneling: 1, swingSpeed: 20, hitLeechHits: 40 },
    durability: LASTING,
  },
  {
    key: 'righteous anger',
    sort: 'weapon',
    cliloc: 1075049,
    graphic: 0x2d35, // an elven machete
    hues: [0x284],
    properties: { hitChance: 15, defendChance: 5, swingSpeed: 35, damageIncrease: 40 },
    durability: LASTING,
  },
  {
    key: 'robe of the eclipse',
    sort: 'clothing',
    cliloc: 1075082,
    graphic: 0x1f03,
    hues: [0x486],
    properties: { luck: 95 },
  },
  {
    key: 'robe of the equinox',
    sort: 'clothing',
    cliloc: 1075042,
    graphic: 0x1f04,
    hues: [0xd6],
    properties: { luck: 95 },
    elfOnly: true,
  },
  {
    key: 'soul seeker',
    sort: 'weapon',
    cliloc: 1075046,
    graphic: 0x2d33, // a radiant scimitar
    hues: [0x38c],
    properties: { hitLeechStam: 40, hitLeechMana: 30, hitLeechHits: 30, swingSpeed: 60 },
    damageKinds: { cold: 100 },
    slayer: 'repond',
    durability: LASTING,
  },
  {
    key: 'talon bite',
    sort: 'weapon',
    cliloc: 1075029,
    graphic: 0x2d28, // an ornate axe
    hues: [0x47e],
    skillBonuses: { Tactics: 10 },
    properties: { dexBonus: 8, swingSpeed: 20, damageIncrease: 35, hitHarm: 33, useBestSkill: 1 },
    durability: LASTING,
  },
  {
    key: 'totem of the void',
    sort: 'talisman',
    cliloc: 1075035,
    graphic: 0x2f5b,
    hues: [0x2d0],
    properties: { regenHits: 2, lowerManaCost: 10 },
  },
  {
    key: 'wildfire bow',
    sort: 'weapon',
    cliloc: 1075044,
    graphic: 0x2d1e, // an elven composite longbow
    hues: [1161],
    skillBonuses: { Archery: 10 },
    properties: { velocity: 15 },
    resists: { fire: 25 },
    damageKinds: { fire: 100 },
    durability: LASTING,
  },
  {
    key: 'windsong',
    sort: 'weapon',
    cliloc: 1075031,
    graphic: 0x2d2b, // a magical shortbow
    hues: [172],
    properties: { damageIncrease: 35, selfRepair: 3, velocity: 25 },
    durability: LASTING,
  },
];

export const ML_ARTIFACT: ReadonlyMap<string, MlArtifact> = new Map(
  ML_ARTIFACTS.map((artifact) => [artifact.key, artifact]),
);

/** The Aegis of Grace's other look, one time in two: a circlet, as light (two stones) and as easy to meditate in. */
export const AEGIS_CIRCLET = 0x2b6e;

/**
 * The named creatures of Mondain's Legacy that may give a minor artifact to
 * each player with a right to their loot, by kind as this server keys
 * creatures (squashed to letters): the bosses of its dungeons' lesser lairs,
 * the Citadel's and Bedlam's masters and the Labyrinth's and the Painted
 * Caves' few.
 */
export const ML_NAMED: readonly string[] = [
  'abscess',
  'coil',
  'flurry',
  'grim',
  'guile',
  'ladyjennifyr',
  'ladylissith',
  'ladymarai',
  'lurg',
  'malefic',
  'mastermikael',
  'mastertheophilus',
  'miasma',
  'mistral',
  'putrefier',
  'pyre',
  'reddeath',
  'rend',
  'silk',
  'sirpatrick',
  'spite',
  'swoop',
  'tangle',
  'tempest',
  'thrasher',
  'virulent',
];

/**
 * The peerless bosses whose bodies hold a minor artifact one time in two,
 * for anyone to wear (`bossDrop`): not the Shimmering Effusion's, nor
 * Travesty's.
 */
export const ML_PEERLESS: readonly string[] = [
  'chiefparoxysmus',
  'dreadhorn',
  'ladymelisande',
  'monstrousinterredgrizzle',
];

/**
 * Makes a thing one of the minor artifacts: as any artifact (game/items/_artifacts.ts),
 * and marked as which (`mlArtifact`), for elves only where it is, and a
 * slayer of the talismans' kinds where it is one. Asked by each artifact's
 * item script as it is made.
 */
export function dressMlArtifact(thing: Thing, artifact: MlArtifact): void {
  dressArtifact(thing, artifact);
  thing.set('mlArtifact', artifact.key);
  if (artifact.elfOnly) thing.set('elfOnly', true);
  if (artifact.talismanSlayer) thing.set('talismanSlayer', artifact.talismanSlayer);
}
