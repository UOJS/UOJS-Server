import { creature, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from '../../named/_arcanist-scrolls.ts';

/**
 * A troglodyte, from Mondain's Legacy on. Goes for people on sight.
 * It carries five bandages and ribs, and one in ten leaves a primitive fetish.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('troglodyte', {
  name: 'a troglodyte',
  since: 'ml',
  bodies: [267],
  hits: [302, 340],
  damage: [11, 14],
  str: 183,
  dex: 106,
  int: 61,
  stepSeconds: 0.4,
  wrestling: 82,
  tactics: 88,
  anatomy: 83,
  skills: { 'Resisting Spells': 58.4, Healing: 82.5 },
  armor: 28,
  resists: {
    physical: [30, 35],
    fire: [20, 30],
    cold: [35, 40],
    poison: [30, 40],
    energy: [30, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 1439,
  loot: [
    arcanistScrolls(0, 1),
    ...lootPack('rich'),
    { item: 'bandage', amount: 5 },
    { item: 0x09f2 }, // ribs
    { item: 'primitive fetish', chance: 0.1 },
  ],
});
