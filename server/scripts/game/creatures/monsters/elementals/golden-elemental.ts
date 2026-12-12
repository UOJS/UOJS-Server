import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A golden elemental. Goes for people on sight, sends back what is summoned against it.
 * It carries two golden ore.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('golden elemental', {
  name: 'a golden elemental',
  bodies: [166],
  hits: [136, 153],
  damage: [9, 16],
  str: 241,
  dex: 136,
  int: 82,
  stepSeconds: 0.4,
  wrestling: 80,
  tactics: 80,
  skills: { 'Resisting Spells': 72.6 },
  armor: 60,
  resists: {
    physical: [60, 75],
    fire: [10, 20],
    cold: [30, 40],
    poison: [30, 40],
    energy: [30, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  sound: 268,
  dispels: true,
  loot: [...lootPack('average'), ...lootPack('gems', 2), { item: 'golden ore', amount: 2 }],
  since: 'uor',
});
