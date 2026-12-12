import { creature } from '@uojs/server/scripting';

/**
 * A savage ridgeback. Fights only when it is attacked.
 * It can be tamed, by a tamer of 83.1 or better. Its body yields 1 meat, 12 hides.
 * Its master may ride it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('savage ridgeback', {
  name: 'a savage ridgeback',
  bodies: [188],
  hits: [41, 54],
  damage: [3, 5],
  str: 79,
  dex: 66,
  int: 23,
  stepSeconds: 0.4,
  wrestling: 40,
  tactics: 37,
  skills: { 'Resisting Spells': 32.7 },
  resists: {
    physical: [15, 20],
    fire: [10, 15],
    cold: [15, 20],
    poison: [10, 15],
    energy: [10, 15],
  },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  taming: 83.1,
  eats: ['fruits and vegetables', 'grains and hay'],
  carves: { meat: 1, hides: 12 },
  sound: 1011,
  ridable: true,
});
