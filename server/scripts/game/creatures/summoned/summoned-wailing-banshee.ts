import { creature } from '@uojs/server/scripting';

/**
 * A wailing banshee. Fights only when it is attacked.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('summoned wailing banshee', {
  name: 'a wailing banshee',
  bodies: [310],
  hits: [76, 90],
  damage: [10, 14],
  str: 138,
  dex: 88,
  int: 98,
  stepSeconds: 0.2,
  wrestling: 60,
  tactics: 58,
  skills: { 'Resisting Spells': 82.6 },
  resists: {
    physical: [50, 60],
    fire: [25, 30],
    cold: [70, 80],
    poison: [30, 40],
    energy: [40, 50],
  },
  damageTypes: { physical: 20, cold: 60, poison: 20 },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  sound: 1154,
  since: 'ml',
});
