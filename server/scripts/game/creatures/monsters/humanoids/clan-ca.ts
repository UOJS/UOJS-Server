import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Clan Chitter Assistant, from Stygian Abyss on, of the Cavern of the Discarded: of a clan's first wave, it fights only when attacked (UOGuide's account of the Cavern: "First level creatures are neutral"), fights from a distance.
 * Its body yields 8 hides. It rummages through corpses.
 * It carries fifty to seventy arrows.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('clan ca', {
  name: 'Clan Chitter Assistant',
  since: 'sa',
  bodies: [142],
  hits: [120, 145],
  damage: [4, 10],
  str: 161,
  dex: 116,
  int: 128,
  stepSeconds: 0.4,
  wrestling: 69,
  tactics: 64,
  anatomy: 0,
  skills: { Archery: 85.1, 'Resisting Spells': 85.6 },
  armor: 56,
  resists: {
    physical: [23, 35],
    fire: [20, 30],
    cold: [30, 50],
    poison: [15, 20],
    energy: [10, 20],
  },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  ranged: { range: 10, effect: 0x0f42 },
  carves: { hides: 8 },
  sound: 437,
  loot: [...lootPack('rich'), { item: 'arrow', amount: [50, 70] }],
});
