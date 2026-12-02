import { creature } from '@uojs/server/scripting';

/**
 * A sheep. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of 11.1 or better. Its body yields 3 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('sheep', {
  name: 'a sheep',
  bodies: [207],
  hits: [12, 12],
  damage: [1, 2],
  str: 19,
  dex: 25,
  int: 5,
  stepSeconds: 0.4,
  wrestling: 5,
  tactics: 6,
  skills: { 'Resisting Spells': 5 },
  armor: 6,
  resists: { physical: [5, 10] },
  aggroRange: 0,
  taming: 11.1,
  eats: ['fruits and vegetables', 'grains and hay'],
  flees: 0.2,
  carves: { meat: 3, meatKind: 'lamb leg' },
  sound: 214,
});
