import { creature, fireBreath, lootPack } from '@uojs/server/scripting';

/**
 * An ant lion. Goes for people on sight, breathes fire.
 * It carries one to five fertile dirt, three bones, and one to ten of dull copper, shadow iron, copper or bronze ore.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ant lion', {
  name: 'an ant lion',
  bodies: [787],
  hits: [151, 162],
  damage: [7, 21],
  str: 308,
  dex: 93,
  int: 48,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 90,
  skills: { 'Resisting Spells': 70 },
  armor: 45,
  resists: {
    physical: [45, 60],
    fire: [25, 35],
    cold: [30, 40],
    poison: [40, 50],
    energy: [30, 35],
  },
  damageTypes: { physical: 70, poison: 30 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 1006,
  sounds: { idle: 0x5a, anger: 0x5a, attack: 0x164, hurt: 0x187, death: 0x1ba },
  abilities: [fireBreath()],
  loot: [
    ...lootPack('average', 2),
    { item: 0x0f81, amount: [1, 5] },
    { item: 'bone', amount: 3 },
    { item: ['dull copper ore', 'shadow iron ore', 'copper ore', 'bronze ore'], amount: [1, 10] },
  ], // and fertile dirt
  since: 'lbr',
});
