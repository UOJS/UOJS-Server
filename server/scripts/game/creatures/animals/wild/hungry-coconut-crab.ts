import { creature } from '@uojs/server/scripting';

/**
 * Hungry coconut crab. Goes for people on sight.
 * It can be tamed, by a tamer of 0 or better.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('hungry coconut crab', {
  name: 'hungry coconut crab',
  bodies: [1511],
  hue: 0xa99,
  hits: [12, 12],
  damage: [3, 4],
  str: 19,
  dex: 15,
  int: 5,
  stepSeconds: 0.4,
  wrestling: 5,
  tactics: 5,
  skills: { 'Resisting Spells': 5 },
  resists: { physical: [10, 20] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 0,
  eats: ['fruits and vegetables'],
  sound: 1266,
  since: 'ej',
});
