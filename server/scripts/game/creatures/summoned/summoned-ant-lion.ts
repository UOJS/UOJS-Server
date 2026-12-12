import { creature } from '@uojs/server/scripting';

/**
 * An ant lion. Fights only when it is attacked.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('summoned ant lion', {
  name: 'an ant lion',
  bodies: [787],
  hits: [151, 162],
  damage: [7, 21],
  str: 308,
  dex: 93,
  int: 48,
  stepSeconds: 0.2,
  wrestling: 90,
  tactics: 90,
  skills: { 'Resisting Spells': 70 },
  resists: {
    physical: [45, 60],
    fire: [25, 35],
    cold: [30, 40],
    poison: [40, 50],
    energy: [30, 35],
  },
  damageTypes: { physical: 70, poison: 30 },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  sound: 1006,
  since: 'ml',
});
