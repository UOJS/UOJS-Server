import { creature, lootPack } from '@uojs/server/scripting';

/**
 * An agapite elemental. Goes for people on sight, sends back what is summoned against it.
 * It carries two agapite ore.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('agapite elemental', {
  name: 'an agapite elemental',
  bodies: [107],
  hits: [136, 153],
  damage: [28, 28],
  str: 241,
  dex: 136,
  int: 82,
  stepSeconds: 0.4,
  wrestling: 80,
  tactics: 80,
  skills: { 'Resisting Spells': 72.6 },
  armor: 32,
  resists: {
    physical: [30, 40],
    fire: [40, 50],
    cold: [40, 50],
    poison: [30, 40],
    energy: [10, 20],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  sound: 268,
  dispels: true,
  loot: [...lootPack('average'), ...lootPack('gems', 2), { item: 'agapite ore', amount: 2 }],
  since: 'uor',
});
