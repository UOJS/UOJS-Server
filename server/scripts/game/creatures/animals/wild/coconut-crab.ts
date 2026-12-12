import { creature } from '@uojs/server/scripting';

/**
 * Coconut Crab. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of 30 or better. Its body yields 3 meat, 10 hides.
 * Its master may ride it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('coconut crab', {
  name: 'Coconut Crab',
  bodies: [1510],
  hits: [240, 240],
  damage: [1, 4],
  str: 400,
  dex: 125,
  int: 53,
  stepSeconds: 0.4,
  wrestling: 33,
  tactics: 35,
  skills: { 'Resisting Spells': 27.5 },
  resists: {
    physical: [40, 50],
    fire: [30, 40],
    cold: [30, 40],
    poison: [30, 40],
    energy: [30, 40],
  },
  aggroRange: 0,
  taming: 30,
  eats: ['fruits and vegetables'],
  flees: 0.1,
  carves: { meat: 3, hides: 10 },
  sound: 1266,
  ridable: true,
  since: 'ej',
});
