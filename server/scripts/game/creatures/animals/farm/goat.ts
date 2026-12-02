import { creature } from '@uojs/server/scripting';

/**
 * A goat. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of 11.1 or better. Its body yields 2 meat, 8 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('goat', {
  name: 'a goat',
  bodies: [209],
  hits: [12, 12],
  damage: [3, 4],
  str: 19,
  dex: 15,
  int: 5,
  stepSeconds: 0.4,
  wrestling: 5,
  tactics: 5,
  skills: { 'Resisting Spells': 5 },
  armor: 10,
  resists: { physical: [5, 15] },
  aggroRange: 0,
  taming: 11.1,
  eats: ['fruits and vegetables', 'grains and hay'],
  flees: 0.2,
  carves: { meat: 2, hides: 8 },
  sound: 153,
});
