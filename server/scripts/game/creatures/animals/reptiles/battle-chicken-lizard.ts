import { creature } from '@uojs/server/scripting';

/**
 * A battle chicken lizard, from Stygian Abyss on. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of 0 or better. Its body yields 3 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('battle chicken lizard', {
  name: 'a battle chicken lizard',
  since: 'sa',
  bodies: [716],
  hits: [94, 177],
  damage: [5, 15],
  str: 136,
  dex: 101,
  int: 10,
  stepSeconds: 0.2,
  wrestling: 56,
  tactics: 56,
  skills: { 'Resisting Spells': 41.5 },
  resists: { physical: [15, 20], fire: [5, 15] },
  aggroRange: 0,
  taming: 0,
  eats: ['grains and hay'],
  flees: 0.1,
  carves: { meat: 3, meatKind: 'bird' },
  sounds: { idle: 0x5e7, anger: 0x5e4, hurt: 0x5e6, death: 0x5e5 },
});
