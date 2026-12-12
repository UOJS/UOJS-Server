import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A bogling. Goes for people on sight.
 * Its body yields 1 meat, 6 hides.
 * It carries a seed and four logs.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('bogling', {
  name: 'a bogling',
  bodies: [779],
  hits: [58, 72],
  damage: [5, 7],
  str: 108,
  dex: 103,
  int: 33,
  stepSeconds: 0.4,
  wrestling: 65,
  tactics: 68,
  skills: { 'Resisting Spells': 87.6 },
  armor: 28,
  resists: {
    physical: [20, 25],
    fire: [10, 20],
    cold: [15, 25],
    poison: [15, 25],
    energy: [15, 25],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1, hides: 6 },
  sound: 422,
  loot: [...lootPack('meager'), { item: 'seed' }, { item: 'log', amount: 4 }],
});
