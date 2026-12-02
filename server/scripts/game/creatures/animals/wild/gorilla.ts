import { creature } from '@uojs/server/scripting';

/**
 * A gorilla. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of -18.9 or better. Its body yields 1 meat, 6 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('gorilla', {
  name: 'a gorilla',
  bodies: [29],
  hits: [38, 51],
  damage: [4, 10],
  str: 74,
  dex: 46,
  int: 48,
  stepSeconds: 0.4,
  wrestling: 51,
  tactics: 51,
  skills: { 'Resisting Spells': 52.6 },
  armor: 20,
  resists: { physical: [20, 25], fire: [5, 10], cold: [10, 15] },
  aggroRange: 0,
  taming: -18.9,
  eats: ['fruits and vegetables', 'grains and hay'],
  flees: 0.2,
  carves: { meat: 1, hides: 6 },
  sound: 158,
});
