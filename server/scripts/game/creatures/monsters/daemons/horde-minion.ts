import { creature } from '@uojs/server/scripting';

/**
 * A horde minion. Goes for people on sight.
 * It carries three bones.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('horde minion', {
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
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 357,
  sounds: { idle: 0x152, anger: 0x152, attack: 0x196, hurt: 0xc2, death: 0x152 },
  loot: [{ item: 'bone', amount: 3 }],
});
