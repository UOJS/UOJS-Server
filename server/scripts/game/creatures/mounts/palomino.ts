import { creature } from '@uojs/server/scripting';

/**
 * A horse. Goes for people on sight.
 * It can be tamed, by a tamer of 29.1 or better. Its body yields 3 meat, 10 hides.
 * Its master may ride it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('palomino', {
  name: 'a horse',
  since: 'tol',
  bodies: [1408],
  hits: [28, 45],
  damage: [3, 4],
  str: 77,
  dex: 66,
  int: 8,
  stepSeconds: 0.4,
  wrestling: 37,
  tactics: 37,
  skills: { 'Resisting Spells': 27.6 },
  resists: { physical: [15, 20] },
  aggroRange: 10,
  flees: 0.1,
  taming: 29.1,
  eats: ['fruits and vegetables', 'grains and hay'],
  carves: { meat: 3, hides: 10 },
  sound: 168,
  ridable: true,
});
