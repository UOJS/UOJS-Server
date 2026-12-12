import { creature } from '@uojs/server/scripting';

/**
 * A captured horde minion: a horde minion that has no fight in it, and is named as an innocent is,
 * though it may be fought with no crime in it. It carries three bones.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('captured horde minion', {
  name: 'a horde minion',
  bodies: [776],
  hits: [10, 24],
  damage: [5, 10],
  str: 28,
  dex: 46,
  int: 18,
  stepSeconds: 0.4,
  wrestling: 33,
  tactics: 8,
  skills: { 'Resisting Spells': 10 },
  armor: 18,
  resists: { physical: [15, 20], fire: [5, 10] },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'innocent',
  initialInnocent: true,
  loot: [{ item: 'bone', amount: 3 }],
  sound: 357,
  sounds: { idle: 0x152, anger: 0x152, attack: 0x196, hurt: 0xc2, death: 0x152 },
});
