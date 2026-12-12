import { creature } from '@uojs/server/scripting';

/**
 * A boar. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of 29.1 or better. Its body yields 2 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('boar', {
  name: 'a boar',
  bodies: [290],
  hits: [15, 15],
  damage: [3, 6],
  str: 25,
  dex: 15,
  int: 5,
  stepSeconds: 0.4,
  wrestling: 9,
  tactics: 9,
  skills: { 'Resisting Spells': 9 },
  armor: 10,
  resists: { physical: [10, 15], fire: [5, 10], poison: [5, 10] },
  aggroRange: 0,
  taming: 29.1,
  eats: ['fruits and vegetables', 'grains and hay'],
  flees: 0.1,
  carves: { meat: 2 },
  sound: 196,
});
