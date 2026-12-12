import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A gremlin. Goes for people on sight, fights from a distance.
 * It carries sixty to eighty arrows and five apples.
 * From Stygian Abyss one in a hundred leaves a lucky coin.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('gremlin', {
  name: 'a gremlin',
  bodies: [724],
  hits: [70, 70],
  damage: [5, 7],
  str: 106,
  dex: 130,
  int: 36,
  stepSeconds: 0.4,
  wrestling: 0,
  tactics: 65,
  anatomy: 79,
  skills: { 'Resisting Spells': 82.5 },
  resists: {
    physical: [26, 26],
    fire: [36, 36],
    cold: [22, 22],
    poison: [17, 17],
    energy: [30, 30],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  ranged: { range: 10, effect: 0x0f42 },
  loot: [
    ...lootPack('rich'),
    { item: 'arrow', amount: [60, 80] },
    { item: 0x09d0, amount: 5 }, // apples
    { item: 'lucky coin', chance: 0.01, since: 'sa' },
  ],
});
