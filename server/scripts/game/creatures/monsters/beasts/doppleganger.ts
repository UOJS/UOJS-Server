import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A doppleganger, from Mondain's Legacy on. Goes for people on sight.
 * Its body yields 1 meat, 6 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('doppleganger', {
  name: 'a doppleganger',
  since: 'ml',
  bodies: [777],
  hits: [101, 120],
  damage: [8, 12],
  str: 96,
  dex: 66,
  int: 93,
  stepSeconds: 0.4,
  wrestling: 85,
  tactics: 75,
  skills: { 'Resisting Spells': 80.1 },
  armor: 55,
  resists: {
    physical: [50, 60],
    fire: [10, 20],
    cold: [40, 50],
    poison: [50, 60],
    energy: [30, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1, hides: 6 },
  sound: 1105,
  loot: [...lootPack('average')],
});
