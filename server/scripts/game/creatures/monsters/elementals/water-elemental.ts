import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A water elemental. Goes for people on sight, casts spells.
 * It carries three black pearl.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('water elemental', {
  name: 'a water elemental',
  bodies: [16],
  hits: [76, 93],
  damage: [7, 9],
  str: 141,
  dex: 76,
  int: 113,
  stepSeconds: 0.4,
  wrestling: 60,
  tactics: 60,
  skills: { 'Evaluating Intelligence': 67.6, Magery: 67.6, 'Resisting Spells': 107.6 },
  armor: 40,
  resists: {
    physical: [35, 45],
    fire: [10, 25],
    cold: [10, 25],
    poison: [60, 70],
    energy: [5, 10],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  swims: true,
  bleedImmune: true,
  sound: 278,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('average'),
    ...lootPack('meager'),
    ...lootPack('potions'),
    { item: 'black pearl', amount: 3 },
  ],
});
