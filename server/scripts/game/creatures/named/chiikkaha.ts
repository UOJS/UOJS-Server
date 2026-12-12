import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * Chiikkaha the Toothed, from Mondain's Legacy on. Goes for people on sight, casts spells.
 * Its body yields 1 meat, 8 hides. It rummages through corpses.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('chiikkaha', {
  name: 'Chiikkaha the Toothed',
  since: 'ml',
  bodies: [143],
  hits: [400, 425],
  damage: [10, 17],
  str: 463,
  dex: 168,
  int: 263,
  stepSeconds: 0.4,
  wrestling: 63,
  tactics: 63,
  skills: { 'Evaluating Intelligence': 75.1, Magery: 80.1, 'Resisting Spells': 80.6 },
  armor: 44,
  resists: {
    physical: [40, 45],
    fire: [10, 20],
    cold: [10, 20],
    poison: [10, 20],
    energy: [100, 100],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 1, hides: 8 },
  sound: 437,
  abilities: [castsSpells()],
  loot: [...lootPack('rich'), ...lootPack('low scrolls')],
});
