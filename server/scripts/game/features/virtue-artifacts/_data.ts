import type { Artifact } from '../../creatures/_paragon-artifacts.ts';

/**
 * The virtue artifacts, from Mondain's Legacy on (the tenth anniversary's,
 * index.ts gives them): fifteen things the creatures of seven of
 * the old dungeons may give those who slay them. Seven are pieces of the
 * Virtue Armor Set (game/items/_item-sets.ts, their kinds in game/items/set-pieces.ts);
 * the other eight are here, in the shape of a paragon's artifact
 * (game/creatures/_paragon-artifacts.ts), their kinds in game/features/virtue-artifacts/items.ts:
 *
 * - Katrina's Crook, a shepherd's crook; Jaana's Staff, a gnarled staff
 *   (Mage Weapon, Magery twenty lower); Dragon's End, a longsword of cold,
 *   a dragon slayer, which adds twenty to its wielder's fire resistance.
 * - Sentinel's Guard, an order shield, and Lord Blackthorn's Exemplar, a
 *   chaos shield.
 * - The Ankh Pendant, the Map of the Known World and the 10th Anniversary
 *   Sculpture, which do what their own scripts say.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export const VIRTUE_ARTIFACTS: readonly Artifact[] = [
  {
    key: 'katrinas crook',
    cliloc: 1079789,
    graphic: 0x0e81,
    hues: [0],
    properties: {
      hitLeechStam: 40,
      hitLeechMana: 55,
      hitLeechHits: 55,
      damageIncrease: 60,
      defendChance: 15,
    },
    durability: 255,
  },
  {
    key: 'jaanas staff',
    cliloc: 1079790,
    graphic: 0x13f8,
    hues: [0x58c],
    properties: { mageWeapon: 20, spellChanneling: 1, luck: 220, defendChance: 15 },
    durability: 225,
  },
  {
    key: 'dragons end',
    cliloc: 1079791,
    graphic: 0x0f61,
    hues: [0x554],
    slayer: 'dragon slaying',
    properties: { hitChance: 10, damageIncrease: 60 },
    resists: { fire: 20 },
    damageKinds: { cold: 100 },
    durability: 225,
  },
  { key: 'ankh pendant', cliloc: 1079525, graphic: 0x3bb5, hues: [2213, 0] },
  {
    key: 'sentinels guard',
    cliloc: 1079792,
    graphic: 0x1bc4,
    hues: [0x21],
    baseResists: { physical: 16, fire: 10, cold: 10, poison: 5, energy: 10 },
    durability: 150,
  },
  {
    key: 'lord blackthorns exemplar',
    cliloc: 1079793,
    graphic: 0x1bc3,
    hues: [0x501],
    baseResists: { physical: 6, fire: 10, cold: 10, poison: 15, energy: 10 },
    durability: 150,
  },
  { key: 'map of the known world', cliloc: 0, graphic: 0x3bb6, hues: [0] },
  { key: 'tenth anniversary sculpture', cliloc: 1079532, graphic: 0x3bb3, hues: [0] },
];

/** The fifteen given, by kind: the eight above and the seven armour pieces of the Virtue Armor Set (not the Cloak of Humility, its quest's). */
export const VIRTUE_GIVEN: readonly string[] = [
  ...VIRTUE_ARTIFACTS.map((one) => one.key),
  'compassion arms',
  'justice breastplate',
  'valor gauntlets',
  'honesty gorget',
  'spirituality helm',
  'honor legs',
  'sacrifice sollerets',
];

/** The dungeons whose creatures give them. */
export const VIRTUE_DUNGEONS: readonly string[] = [
  'Covetous',
  'Deceit',
  'Despise',
  'Destard',
  'Hythloth',
  'Shame',
  'Wrong',
];

/**
 * The eight virtues for the Ankh Pendant: the word that is spoken, the
 * shrine where it is (two tiles square, on Felucca or Trammel), the client's
 * name for the virtue, and what an hour's meditation there gives in hit
 * point, stamina and mana regeneration (drawn as it is begun: `chance` the
 * likelihood of one point more where it says `bump`; Humility one of the
 * three at three).
 */
export interface Shrine {
  readonly virtue: string;
  readonly word: string;
  readonly at: readonly [x: number, y: number];
  readonly cliloc: number;
}
export const SHRINES: readonly Shrine[] = [
  { virtue: 'honesty', word: 'ahm', at: [4208, 563], cliloc: 1079539 },
  { virtue: 'compassion', word: 'mu', at: [1857, 874], cliloc: 1079535 },
  { virtue: 'valor', word: 'ra', at: [2491, 3930], cliloc: 1079543 },
  { virtue: 'justice', word: 'beh', at: [1300, 633], cliloc: 1079536 },
  { virtue: 'sacrifice', word: 'cah', at: [3354, 289], cliloc: 1079538 },
  { virtue: 'honor', word: 'summ', at: [1726, 3527], cliloc: 1079540 },
  { virtue: 'spirituality', word: 'om', at: [1605, 2489], cliloc: 1079542 },
  { virtue: 'humility', word: 'lum', at: [4273, 3696], cliloc: 1079541 },
];

/** What an hour at a shrine gives: hit point, stamina and mana regeneration. */
export function shrineBonus(
  virtue: string,
  roll: () => number = Math.random,
): { regenHits: number; regenStam: number; regenMana: number } {
  const coin = (): boolean => roll() < 0.5;
  const quarter = (): boolean => roll() < 0.25;
  switch (virtue) {
    case 'honesty':
      return { regenHits: 0, regenStam: 0, regenMana: 2 };
    case 'compassion':
      return { regenHits: 2, regenStam: 0, regenMana: 0 };
    case 'valor':
      return { regenHits: 0, regenStam: 2, regenMana: 0 };
    case 'justice': {
      const n = coin() ? 2 : 1;
      return { regenHits: n, regenStam: 0, regenMana: n };
    }
    case 'sacrifice': {
      const n = coin() ? 2 : 1;
      return { regenHits: n, regenStam: n, regenMana: 0 };
    }
    case 'honor': {
      const n = coin() ? 2 : 1;
      return { regenHits: 0, regenStam: n, regenMana: n };
    }
    case 'spirituality':
      return {
        regenHits: quarter() ? 2 : 1,
        regenStam: quarter() ? 2 : 1,
        regenMana: quarter() ? 2 : 1,
      };
    case 'humility': {
      const which = Math.floor(roll() * 3);
      return {
        regenHits: which === 0 ? 3 : 0,
        regenStam: which === 1 ? 3 : 0,
        regenMana: which === 2 ? 3 : 0,
      };
    }
    default:
      return { regenHits: 0, regenStam: 0, regenMana: 0 };
  }
}
