import { creature } from '@uojs/server/scripting';

/**
 * A ridgeback. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of 83.1 or better. Its body yields 1 meat, 12 hides.
 * Its master may ride it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ridgeback', {
  name: 'a ridgeback',
  bodies: [187],
  hits: [41, 54],
  damage: [3, 5],
  str: 79,
  dex: 66,
  int: 23,
  stepSeconds: 0.4,
  wrestling: 40,
  tactics: 37,
  skills: { 'Resisting Spells': 32.7 },
  resists: { physical: [15, 25], fire: [5, 10], cold: [5, 10], poison: [5, 10], energy: [5, 10] },
  aggroRange: 0,
  taming: 83.1,
  eats: ['fruits and vegetables', 'grains and hay'],
  flees: 0.1,
  carves: { meat: 1, hides: 12 },
  sound: 1011,
  ridable: true,
});
