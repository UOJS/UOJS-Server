import { creature } from '@uojs/server/scripting';

/**
 * A llama. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of 35.1 or better. Its body yields 1 meat, 12 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('llama', {
  name: 'a llama',
  bodies: [220],
  hits: [15, 27],
  damage: [3, 5],
  str: 35,
  dex: 46,
  int: 23,
  stepSeconds: 0.4,
  wrestling: 24,
  tactics: 24,
  skills: { 'Resisting Spells': 17.6 },
  armor: 16,
  resists: { physical: [15, 20] },
  aggroRange: 0,
  taming: 35.1,
  eats: ['fruits and vegetables', 'grains and hay'],
  flees: 0.2,
  carves: { meat: 1, hides: 12 },
  sound: 1011,
});
