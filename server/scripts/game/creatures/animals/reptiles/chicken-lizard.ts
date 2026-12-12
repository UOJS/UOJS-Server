import { creature } from '@uojs/server/scripting';

/**
 * A chicken lizard, from Stygian Abyss on. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of 0 or better. Its body yields 3 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('chicken lizard', {
  name: 'a chicken lizard',
  since: 'sa',
  bodies: [716],
  hits: [74, 95],
  damage: [2, 5],
  str: 85,
  dex: 87,
  int: 8,
  stepSeconds: 0.4,
  wrestling: 32,
  tactics: 38,
  skills: { 'Resisting Spells': 27.4 },
  resists: { physical: [15, 20], fire: [5, 15] },
  aggroRange: 0,
  taming: 0,
  eats: ['meat'],
  flees: 0.1,
  carves: { meat: 3, meatKind: 'bird' },
  sounds: { idle: 0x5e7, anger: 0x5e4, hurt: 0x5e6, death: 0x5e5 },
});
