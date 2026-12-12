import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A gazer larva. Goes for people on sight.
 * Its body yields 1 meat.
 * It carries two or three nightshade.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('gazer larva', {
  name: 'a gazer larva',
  bodies: [778],
  hits: [36, 47],
  damage: [2, 9],
  str: 88,
  dex: 63,
  int: 68,
  stepSeconds: 0.4,
  wrestling: 70,
  tactics: 70,
  skills: { 'Resisting Spells': 70 },
  armor: 25,
  resists: { physical: [15, 25] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sound: 377,
  loot: [...lootPack('poor'), { item: 0x0f88, amount: [2, 3] }],
});
