import { creature } from '@uojs/server/scripting';

/**
 * A bogling. Fights only when it is attacked.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('summoned bogling', {
  name: 'a bogling',
  bodies: [779],
  hits: [58, 72],
  damage: [5, 7],
  str: 108,
  dex: 103,
  int: 33,
  stepSeconds: 0.2,
  wrestling: 65,
  tactics: 68,
  skills: { 'Resisting Spells': 87.6 },
  resists: {
    physical: [20, 25],
    fire: [10, 20],
    cold: [15, 25],
    poison: [15, 25],
    energy: [15, 25],
  },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  sound: 422,
  since: 'ml',
});
