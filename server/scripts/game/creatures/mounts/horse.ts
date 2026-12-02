import { creature } from '@uojs/server/scripting';

/**
 * A horse. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of 29.1 or better. Its body yields 3 meat, 10 hides.
 * Its master may ride it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('horse', {
  name: 'a horse',
  bodies: [200, 226, 228, 204],
  hits: [28, 45],
  damage: [3, 4],
  str: 60,
  dex: 66,
  int: 8,
  stepSeconds: 0.4,
  wrestling: 37,
  tactics: 37,
  skills: { 'Resisting Spells': 27.6 },
  resists: { physical: [15, 20] },
  aggroRange: 0,
  taming: 29.1,
  eats: ['fruits and vegetables', 'grains and hay'],
  flees: 0.2,
  carves: { meat: 3, hides: 10 },
  sound: 168,
  ridable: true,
});
