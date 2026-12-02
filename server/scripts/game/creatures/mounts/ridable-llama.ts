import { creature } from '@uojs/server/scripting';

/**
 * A ridable llama. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of 29.1 or better. Its body yields 1 meat, 12 hides.
 * Its master may ride it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ridable llama', {
  name: 'a ridable llama',
  bodies: [220],
  hits: [15, 27],
  damage: [3, 5],
  str: 35,
  dex: 66,
  int: 23,
  stepSeconds: 0.4,
  wrestling: 24,
  tactics: 24,
  skills: { 'Resisting Spells': 17.6 },
  resists: { physical: [10, 15], fire: [5, 10], cold: [5, 10], poison: [5, 10], energy: [5, 10] },
  aggroRange: 0,
  taming: 29.1,
  eats: ['fruits and vegetables', 'grains and hay'],
  flees: 0.2,
  carves: { meat: 1, hides: 12 },
  sound: 1011,
  ridable: true,
});
