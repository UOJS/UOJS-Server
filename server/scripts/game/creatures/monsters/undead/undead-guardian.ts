import { creature, lootPack } from '@uojs/server/scripting';
import { NECRO_REAGENTS } from '../../_tokuno-creatures.ts';

/**
 * An undead guardian, from Stygian Abyss on. Goes for people on sight.
 * Its body yields 1 meat.
 * It carries ten to fifteen of a necromancer's reagent.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('undead guardian', {
  name: 'an undead guardian',
  since: 'sa',
  bodies: [722],
  hits: [138, 138],
  damage: [8, 18],
  str: 212,
  dex: 76,
  int: 56,
  stepSeconds: 0.4,
  wrestling: 87,
  tactics: 86,
  skills: { 'Resisting Spells': 66.6 },
  resists: {
    physical: [38, 38],
    fire: [24, 24],
    cold: [58, 58],
    poison: [28, 28],
    energy: [38, 38],
  },
  damageTypes: { physical: 40, cold: 60 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sounds: { idle: 0x649, anger: 0x646, hurt: 0x648, death: 0x647 },
  loot: [...lootPack('filthy rich', 3), { item: NECRO_REAGENTS, amount: [10, 15] }],
});
