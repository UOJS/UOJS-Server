import { creature } from '@uojs/server/scripting';

/**
 * A doppleganger. Fights only when it is attacked.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('summoned doppleganger', {
  name: 'a doppleganger',
  bodies: [777],
  hits: [101, 120],
  damage: [8, 12],
  str: 96,
  dex: 66,
  int: 93,
  stepSeconds: 0.2,
  wrestling: 85,
  tactics: 75,
  skills: { 'Resisting Spells': 80.1 },
  resists: {
    physical: [50, 60],
    fire: [10, 20],
    cold: [40, 50],
    poison: [50, 60],
    energy: [30, 40],
  },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  sound: 1105,
  since: 'ml',
});
