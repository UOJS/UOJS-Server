import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A verite elemental. Goes for people on sight, sends back what is summoned against it.
 * It carries 25 verite ore.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('verite elemental', {
  name: 'a verite elemental',
  bodies: [113],
  hits: [136, 153],
  damage: [9, 16],
  str: 241,
  dex: 136,
  int: 82,
  stepSeconds: 0.4,
  wrestling: 80,
  tactics: 80,
  skills: { 'Resisting Spells': 72.6 },
  armor: 35,
  resists: {
    physical: [30, 40],
    fire: [10, 20],
    cold: [50, 60],
    poison: [50, 60],
    energy: [50, 60],
  },
  damageTypes: { physical: 50, energy: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  sound: 268,
  dispels: true,
  loot: [...lootPack('rich'), ...lootPack('gems', 2), { item: 'verite ore', amount: 25 }],
  since: 'uor',
});
