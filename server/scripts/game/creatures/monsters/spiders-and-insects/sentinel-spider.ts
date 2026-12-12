import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A Sentinel spider, from Stygian Abyss on. Goes for people on sight, hunts with its pack (arachnid).
 * Three in a hundred leave a lucky coin.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('sentinel spider', {
  name: 'a Sentinel spider',
  since: 'sa',
  bodies: [157],
  hue: 0x475,
  hits: [260, 265],
  damage: [15, 22],
  str: 98,
  dex: 143,
  int: 43,
  stepSeconds: 0.4,
  wrestling: 120,
  tactics: 104,
  anatomy: 88,
  skills: { 'Resisting Spells': 89.3, Poisoning: 101.5 },
  armor: 28,
  resists: {
    physical: [45, 50],
    fire: [30, 35],
    cold: [30, 35],
    poison: [70, 75],
    energy: [30, 35],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 904,
  pack: 'arachnid',
  loot: [...lootPack('meager'), ...lootPack('poor'), { item: 'lucky coin', chance: 0.03 }],
});
