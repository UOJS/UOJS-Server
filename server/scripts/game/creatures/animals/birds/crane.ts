import { creature } from '@uojs/server/scripting';

/**
 * A crane, of Tokuno, from Samurai Empire on. Fights only when it is attacked, runs when badly hurt.
 * Its body yields 1 meat, 25 feathers.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('crane', {
  name: 'a crane',
  bodies: [254],
  hits: [26, 35],
  damage: [1, 1],
  str: 31,
  dex: 21,
  int: 13,
  stepSeconds: 0.4,
  wrestling: 11,
  tactics: 11,
  skills: { 'Resisting Spells': 4.6 },
  armor: 5,
  resists: { physical: [5, 5] },
  aggroRange: 0,
  flees: 0.1,
  since: 'se',
  carves: { meat: 1, feathers: 25 },
  sound: 1239,
  sounds: { idle: 0x4d8, anger: 0x4d9, attack: 0x4d7, death: 0x4d6 },
});
