import { creature } from '@uojs/server/scripting';

/**
 * An orc brute. Fights only when it is attacked.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('summoned orc brute', {
  name: 'an orc brute',
  bodies: [189],
  hits: [476, 552],
  damage: [20, 25],
  str: 856,
  dex: 71,
  int: 58,
  stepSeconds: 0.2,
  wrestling: 95,
  tactics: 95,
  skills: { 'Mace Fighting': 95.1, 'Resisting Spells': 132.6 },
  resists: {
    physical: [45, 55],
    fire: [40, 50],
    cold: [25, 35],
    poison: [25, 35],
    energy: [25, 35],
  },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  sound: 1114,
  since: 'ml',
});
