import { creature } from '@uojs/server/scripting';

/**
 * A frost spider. Fights only when it is attacked.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('summoned frost spider', {
  name: 'a frost spider',
  bodies: [20],
  hits: [46, 60],
  damage: [6, 16],
  str: 88,
  dex: 136,
  int: 48,
  stepSeconds: 0.2,
  wrestling: 58,
  tactics: 43,
  skills: { 'Resisting Spells': 32.6 },
  resists: {
    physical: [25, 30],
    fire: [5, 10],
    cold: [40, 50],
    poison: [20, 30],
    energy: [10, 20],
  },
  damageTypes: { physical: 20, cold: 80 },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  sound: 904,
  since: 'ml',
});
