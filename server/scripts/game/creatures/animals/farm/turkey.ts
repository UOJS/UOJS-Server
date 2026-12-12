import { creature } from '@uojs/server/scripting';

/**
 * A turkey. Fights only when it is attacked, runs when badly hurt.
 * Its body yields 1 meat, 25 feathers.
 * It came with High Seas, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('turkey', {
  name: 'a turkey',
  since: 'hs',
  bodies: [95],
  hits: [75, 75],
  damage: [5, 5],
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
  flees: 0.1,
  carves: { meat: 1, feathers: 25, meatKind: 'bird' },
  sound: 1642,
  sounds: { anger: 0x66a, hurt: 0x66b, death: 0x66b },
});
