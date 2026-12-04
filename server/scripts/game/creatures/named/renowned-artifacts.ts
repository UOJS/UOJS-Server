import { item } from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';
import type { Artifact } from '../_paragon-artifacts.ts';

/**
 * The artifacts of Stygian Abyss's renowned creatures that are theirs and no
 * boss's, from that expansion on (game/creatures/named/_renowned.ts gives them): each made on
 * the plain thing it is and given its name, colour and properties as it is
 * made, as any artifact is (game/items/_artifacts.ts). What is made on a gargish thing is
 * for gargoyles only, as that thing is (game/people/race-equipment.ts).
 *
 * - The Acid Elemental's: the Breastplate of the Berserker (and the terathan
 *   warrior costume).
 * - The Ancient Lich's: the Spined Bloodworm Bracers and the Defender of the
 *   Magus, a shield with one resonance of the five at ten and ten more
 *   resistance to one kind of harm, each drawn as it is made.
 * - The Fire Daemon's: the Resonant Staff of Enlightenment and the Mantle of
 *   the Fallen.
 * - The Fire Elemental's: the Jade War Axe.
 * - The Green Goblin Alchemist's: the Obsidian Earrings and the Impaler's Pick.
 * - The Pixie's: the Demon Hunter's Standard and the Dragon Jade Earrings.
 * - Tikitavi's: the Basilisk Hide Breastplate.
 * - Shared among them: the Animated Legs of the Insane Tinker, the Storm
 *   Caller, the Legacy of Despair, the Torc of the Guardians, Cavalry's Folly,
 *   the Axe of Abandon and the Void Infused Kilt.
 *
 * The others they give are the bosses' (game/items/sa-artifacts.ts) and Blackthorn's.
 * The Acid Elemental's terathan warrior costume is game/items/halloween-costumes.ts's.
 */

type Own = Omit<Artifact, 'key' | 'graphic' | 'hues' | 'cliloc'> & { hue?: number };
const LASTING = 255;
const KINDS = ['physical', 'fire', 'cold', 'poison', 'energy'] as const;
const RESONANCES = [
  'resonanceKinetic',
  'resonanceFire',
  'resonanceCold',
  'resonancePoison',
  'resonanceEnergy',
] as const;
const drawn = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;

/** Every artifact made here, by its key. */
export const RENOWNED_ARTIFACT_KEYS: string[] = [];

function artifact(key: string, graphic: number, cliloc: number, own: Own): ReturnType<typeof item> {
  const made: Artifact = { key, graphic, cliloc, hues: [own.hue ?? 0], ...own };
  RENOWNED_ARTIFACT_KEYS.push(key);
  return item(key, {
    graphic,
    since: 'sa',
    onCreate(thing) {
      dressArtifact(thing, made);
      if (key !== 'defender of the magus') return;
      thing.set('properties', {
        ...((thing.data['properties'] as Record<string, number> | undefined) ?? {}),
        [drawn(RESONANCES)]: 10,
      });
      const kind = drawn(KINDS);
      const resists = (thing.data['resists'] as Record<string, number> | undefined) ?? {};
      thing.set('resists', { ...resists, [kind]: (resists[kind] ?? 0) + 10 });
    },
  });
}

export default [
  artifact('breastplate of the berserker', 0x30a, 1113539, {
    hue: 1172,
    properties: {
      swingSpeed: 10,
      damageIncrease: 15,
      lowerManaCost: 4,
      hitsBonus: 5,
      regenStam: 3,
    },
    baseResists: { physical: 18, fire: 16, cold: 5, poison: 11, energy: 5 },
    durability: LASTING,
  }),
  artifact('spined bloodworm bracers', 0x404, 1113865, {
    hue: 1642,
    properties: {
      regenHits: 2,
      regenStam: 2,
      damageIncrease: 10,
      reflectPhysical: 30,
      eaterKinetic: 10,
    },
    baseResists: { physical: 11, fire: 10, cold: 15, poison: 15, energy: 10 },
    durability: LASTING,
  }),
  artifact('defender of the magus', 0x1b7b, 1113851, {
    hue: 590,
    properties: { spellChanneling: 1, defendChance: 10, castRecovery: 1 },
    baseResists: { physical: 0, fire: 1, cold: 0, poison: 0, energy: 0 },
  }),
  artifact('animated legs of the insane tinker', 0x1411, 1113760, {
    hue: 2310,
    properties: {
      dexBonus: 5,
      regenStam: 2,
      damageIncrease: 10,
      swingSpeed: 10,
      lowerRequirements: 50,
    },
    baseResists: { physical: 17, fire: 15, cold: 7, poison: 15, energy: 2 },
    durability: LASTING,
  }),
  artifact('storm caller', 0x8ff, 1113530, {
    hue: 456,
    properties: {
      battleLust: 1,
      strBonus: 5,
      hitLightning: 40,
      hitLowerDefend: 30,
      swingSpeed: 30,
      damageIncrease: 40,
    },
    damageKinds: { physical: 20, fire: 20, cold: 20, poison: 20, energy: 20 },
    durability: LASTING,
  }),
  artifact('resonant staff of enlightenment', 0xe89, 1113757, {
    hue: 2401,
    properties: {
      hitMagicArrow: 40,
      mageWeapon: 20,
      spellChanneling: 1,
      defendChance: 10,
      swingSpeed: 20,
      damageIncrease: -40,
      lowerManaCost: 5,
      resonanceCold: 20,
      intBonus: 5,
    },
    damageKinds: { cold: 100 },
    durability: LASTING,
  }),
  artifact('mantle of the fallen', 0x406, 1113819, {
    hue: 1512,
    properties: {
      lowerReagentCost: 25,
      intBonus: 8,
      manaBonus: 8,
      regenMana: 1,
      castingFocus: 3,
      spellDamage: 5,
    },
    baseResists: { physical: 5, fire: 8, cold: 11, poison: 12, energy: 8 },
    durability: LASTING,
  }),
  artifact('jade war axe', 0x13b0, 1115445, {
    hue: 1162,
    properties: {
      eaterFire: 10,
      hitFireball: 30,
      hitLowerDefend: 60,
      swingSpeed: 20,
      damageIncrease: 50,
    },
    slayer: 'reptilian death',
    durability: LASTING,
  }),
  artifact('legacy of despair', 0x90b, 1113519, {
    hue: 48,
    properties: {
      swingSpeed: 30,
      damageIncrease: 60,
      hitLowerDefend: 50,
      hitLowerAttack: 50,
      hitCurse: 10,
    },
    damageKinds: { cold: 75, poison: 25 },
    durability: LASTING,
  }),
  artifact('torc of the guardians', 0x1088, 1113721, {
    hue: 1837,
    properties: {
      intBonus: 5,
      strBonus: 5,
      dexBonus: 5,
      regenStam: 2,
      regenMana: 2,
      lowerManaCost: 5,
    },
    resists: { physical: 5, fire: 5, cold: 5, poison: 5, energy: 5 },
    durability: LASTING,
  }),
  artifact('cavalrys folly', 0x26bd, 1115446, {
    hue: 1165,
    properties: {
      hitsBonus: 2,
      hitChance: 10,
      damageIncrease: 45,
      swingSpeed: 35,
      hitLowerDefend: 40,
      hitFireball: 40,
    },
    durability: LASTING,
  }),
  artifact('obsidian earrings', 0x4213, 1113820, {
    properties: { manaBonus: 8, regenMana: 2, regenStam: 2, spellDamage: 8, castingFocus: 4 },
    baseResists: { physical: 4, fire: 10, cold: 10, poison: 3, energy: 13 },
    durability: LASTING,
  }),
  artifact('the impalers pick', 0x143d, 1113822, {
    hue: 2101,
    properties: {
      hitManaDrain: 10,
      hitLightning: 40,
      hitLowerDefend: 40,
      swingSpeed: 30,
      damageIncrease: 45,
    },
    slayer: 'repond',
    durability: LASTING,
  }),
  artifact('demon hunters standard', 0xf62, 1113864, {
    hue: 1377,
    properties: {
      castSpeed: 1,
      swingSpeed: 25,
      damageIncrease: 50,
      hitLeechStam: 50,
      hitLightning: 40,
      hitLowerDefend: 30,
    },
    slayer: 'exorcism',
    durability: LASTING,
  }),
  artifact('dragon jade earrings', 0x4213, 1113720, {
    hue: 2129,
    properties: {
      dexBonus: 5,
      strBonus: 5,
      regenHits: 2,
      regenStam: 3,
      lowerManaCost: 5,
      eaterFire: 10,
    },
    baseResists: { physical: 9, fire: 16, cold: 5, poison: 13, energy: 3 },
    durability: LASTING,
  }),
  artifact('axe of abandon', 0xf47, 1113863, {
    hue: 556,
    properties: {
      hitLowerDefend: 40,
      battleLust: 1,
      hitChance: 15,
      defendChance: 10,
      castSpeed: 1,
      swingSpeed: 30,
      damageIncrease: 50,
    },
    durability: LASTING,
  }),
  artifact('void infused kilt', 0x30c, 1113868, {
    hue: 2124,
    properties: {
      hitChance: 5,
      strBonus: 5,
      dexBonus: 5,
      regenMana: 1,
      regenStam: 1,
      eaterDamage: 10,
    },
    baseResists: { physical: 13, fire: 12, cold: 8, poison: 9, energy: 9 },
    durability: LASTING,
  }),
  artifact('basilisk hide breastplate', 0x2641, 1115444, {
    hue: 1366,
    properties: {
      eaterDamage: 10,
      dexBonus: 5,
      regenHits: 2,
      regenStam: 2,
      regenMana: 1,
      defendChance: 5,
      lowerManaCost: 5,
    },
    baseResists: { physical: 12, fire: 14, cold: 6, poison: 11, energy: 5 },
    durability: LASTING,
  }),
];
