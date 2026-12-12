import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Enraged Earth Elemental. Goes for people on sight.
 * It carries one to four fertile dirt, a mandrake root and five iron ore.
 * From Stygian Abyss three in a hundred leave a lucky coin.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('enraged earth elemental', {
  name: 'Enraged Earth Elemental',
  bodies: [14],
  hue: 0x1ba,
  hits: [500, 550],
  damage: [9, 16],
  str: 151,
  dex: 84,
  int: 105,
  stepSeconds: 0.4,
  wrestling: 120,
  tactics: 100,
  skills: { 'Resisting Spells': 100, Parrying: 120 },
  armor: 34,
  resists: {
    physical: [55, 65],
    fire: [20, 30],
    cold: [20, 30],
    poison: [45, 55],
    energy: [25, 35],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  sound: 268,
  loot: [
    ...lootPack('average'),
    ...lootPack('meager'),
    ...lootPack('gems'),
    { item: 0x0f81, amount: [1, 4] },
    { item: 0x0f86 },
    { item: 'iron ore', amount: 5 },
    { item: 'lucky coin', chance: 0.03, since: 'sa' },
  ], // and fertile dirt
});
