import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A cyclopean warrior. Goes for people on sight.
 * Its body yields 4 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('cyclops', {
  name: 'a cyclopean warrior',
  bodies: [75],
  hits: [202, 231],
  damage: [7, 23],
  str: 361,
  dex: 106,
  int: 43,
  stepSeconds: 0.4,
  wrestling: 85,
  tactics: 90,
  skills: { 'Resisting Spells': 82.7 },
  armor: 48,
  resists: {
    physical: [45, 50],
    fire: [30, 40],
    cold: [25, 35],
    poison: [30, 40],
    energy: [30, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 4 },
  sound: 604,
  loot: [...lootPack('rich'), ...lootPack('average')],
});
