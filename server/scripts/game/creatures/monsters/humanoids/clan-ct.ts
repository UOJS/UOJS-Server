import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A Clan Chitter tinkerer, from Stygian Abyss on, of the Cavern of the Discarded (the tinkerers are Clan Chitter's, by Publish 60's list, not Clan Scratch's). Goes for people on sight, fights from a distance.
 * Its body yields 8 hides. It rummages through corpses.
 * It carries fifty to seventy arrows.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('clan ct', {
  name: 'Clan Chitter Tinkerer',
  since: 'sa',
  bodies: [142],
  hits: [2025, 2068],
  damage: [4, 10],
  str: 315,
  dex: 230,
  int: 258,
  stepSeconds: 0.4,
  wrestling: 74,
  tactics: 74,
  anatomy: 73,
  skills: { Archery: 85.1, 'Resisting Spells': 88.1 },
  armor: 56,
  resists: {
    physical: [20, 30],
    fire: [20, 30],
    cold: [35, 50],
    poison: [10, 20],
    energy: [10, 20],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  ranged: { range: 10, effect: 0x0f42 },
  carves: { hides: 8 },
  sound: 437,
  loot: [...lootPack('rich', 2), { item: 'arrow', amount: [50, 70] }],
});
