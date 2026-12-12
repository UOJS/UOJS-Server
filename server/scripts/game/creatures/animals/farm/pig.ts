import { creature } from '@uojs/server/scripting';

/**
 * A pig. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of 11.1 or better. Its body yields 1 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('pig', {
  name: 'a pig',
  bodies: [203],
  hits: [12, 12],
  damage: [2, 4],
  str: 20,
  dex: 20,
  int: 5,
  stepSeconds: 0.4,
  wrestling: 5,
  tactics: 5,
  skills: { 'Resisting Spells': 5 },
  armor: 12,
  resists: { physical: [10, 15] },
  aggroRange: 0,
  taming: 11.1,
  eats: ['fruits and vegetables', 'grains and hay'],
  flees: 0.1,
  carves: { meat: 1 },
  sound: 196,
});
