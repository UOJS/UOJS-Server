import { creature } from '@uojs/server/scripting';

/**
 * A chicken. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of -0.9 or better. Its body yields 1 meat, 25 feathers.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('chicken', {
  name: 'a chicken',
  bodies: [208],
  hits: [3, 3],
  damage: [1, 1],
  str: 5,
  dex: 15,
  int: 5,
  stepSeconds: 0.4,
  wrestling: 5,
  tactics: 5,
  skills: { 'Resisting Spells': 4 },
  armor: 2,
  resists: { physical: [1, 5] },
  aggroRange: 0,
  taming: -0.9,
  eats: ['grains and hay'],
  flees: 0.2,
  carves: { meat: 1, feathers: 25, meatKind: 'bird' },
  sound: 110,
});
