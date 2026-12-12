import { creature, lootPack } from '@uojs/server/scripting';
import { NECRO_REAGENTS } from '../../_tokuno-creatures.ts';

/**
 * A putrid undead guardian, from Stygian Abyss on. Goes for people on sight.
 * Its body yields 1 meat.
 * It carries ten to fifteen of a necromancer's reagent.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('putrid undead guardian', {
  name: 'an putrid undead guardian',
  since: 'sa',
  bodies: [722],
  hits: [553, 553],
  damage: [3, 7],
  str: 79,
  dex: 63,
  int: 187,
  stepSeconds: 0.4,
  wrestling: 51,
  tactics: 45,
  skills: { 'Resisting Spells': 62.7 },
  resists: {
    physical: [40, 40],
    fire: [23, 23],
    cold: [57, 57],
    poison: [29, 29],
    energy: [39, 39],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sounds: { idle: 0x649, anger: 0x646, hurt: 0x648, death: 0x647 },
  loot: [...lootPack('filthy rich', 3), { item: NECRO_REAGENTS, amount: [10, 15] }],
});
