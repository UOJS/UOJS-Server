import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Clan Scratch Henchrat, from Stygian Abyss on, of the Cavern of the Discarded. Goes for people on sight.
 * Its body yields 8 hides. It rummages through corpses.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('clan sh', {
  name: 'Clan Scratch Henchrat',
  since: 'sa',
  bodies: [42],
  hits: [2065, 2065],
  damage: [5, 7],
  str: 227,
  dex: 183,
  int: 93,
  stepSeconds: 0.4,
  wrestling: 65,
  tactics: 63,
  anatomy: 75,
  skills: { 'Resisting Spells': 37.7 },
  armor: 48,
  resists: {
    physical: [26, 30],
    fire: [29, 35],
    cold: [30, 35],
    poison: [15, 20],
    energy: [13, 15],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { hides: 8 },
  sound: 437,
  loot: [...lootPack('rich', 3)],
});
