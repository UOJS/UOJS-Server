import { creature, lootPack } from '@uojs/server/scripting';

/**
 * An Undead Gargoyle. Goes for people on sight.
 * Its body yields 1 meat.
 * One in forty carries a gargoyle's pickaxe, and each one to four gems.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('undead gargoyle', {
  name: 'an Undead Gargoyle',
  bodies: [722],
  hits: [200, 300],
  damage: [15, 27],
  str: 300,
  dex: 130,
  int: 300,
  stepSeconds: 0.4,
  wrestling: 65,
  tactics: 65,
  skills: { 'Evaluating Intelligence': 100.1, Magery: 120, 'Resisting Spells': 110.1 },
  armor: 32,
  resists: {
    physical: [45, 55],
    fire: [30, 40],
    cold: [40, 55],
    poison: [55, 65],
    energy: [40, 50],
  },
  damageTypes: { physical: 10, cold: 50, energy: 40 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sound: 372,
  loot: [
    ...lootPack('average'),
    ...lootPack('medium scrolls'),
    ...lootPack('gems', [1, 4]),
    { item: 'undead garg horn', chance: 0.2, since: 'sa' },
    { item: 'undead gargoyle medallions', chance: 0.2, since: 'sa' },
    { item: "gargoyle's pickaxe", chance: 0.025 },
  ],
});
