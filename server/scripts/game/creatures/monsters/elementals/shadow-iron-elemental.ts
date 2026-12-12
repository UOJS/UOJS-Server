import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A shadow iron elemental. Goes for people on sight, sends back what is summoned against it.
 * No poison up to deadly harms it.
 * It carries 25 shadow iron ore.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('shadow iron elemental', {
  name: 'a shadow iron elemental',
  bodies: [111],
  hits: [136, 153],
  damage: [9, 16],
  str: 241,
  dex: 136,
  int: 82,
  stepSeconds: 0.4,
  wrestling: 80,
  tactics: 80,
  skills: { 'Resisting Spells': 72.6 },
  armor: 23,
  resists: {
    physical: [30, 40],
    fire: [30, 40],
    cold: [20, 30],
    poison: [10, 20],
    energy: [30, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 3,
  sound: 268,
  dispels: true,
  loot: [...lootPack('average'), ...lootPack('gems', 2), { item: 'shadow iron ore', amount: 25 }],
  since: 'uor',
});
