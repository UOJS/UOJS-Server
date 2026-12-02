import { creature } from '@uojs/server/scripting';

/**
 * A mountain goat. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of -0.9 or better. Its body yields 2 meat, 12 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('mountain goat', {
  name: 'a mountain goat',
  bodies: [88],
  hits: [20, 33],
  damage: [3, 7],
  str: 43,
  dex: 66,
  int: 23,
  stepSeconds: 0.4,
  wrestling: 37,
  tactics: 37,
  skills: { 'Resisting Spells': 27.6 },
  armor: 10,
  resists: {
    physical: [10, 20],
    fire: [5, 10],
    cold: [10, 20],
    poison: [10, 15],
    energy: [10, 15],
  },
  aggroRange: 0,
  taming: -0.9,
  eats: ['fruits and vegetables', 'grains and hay'],
  flees: 0.2,
  carves: { meat: 2, hides: 12 },
  sound: 153,
});
