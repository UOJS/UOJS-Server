import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Clan Scratch Scrounger, from Stygian Abyss on, of the Cavern of the Discarded: of a clan's first wave, it fights only when attacked (UOGuide's account of the Cavern: "First level creatures are neutral"), fights from a distance.
 * Its body yields 8 hides. It rummages through corpses.
 * It carries fifty to seventy arrows.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('clan ss', {
  name: 'Clan Scratch Scrounger',
  since: 'sa',
  bodies: [142],
  hits: [135, 135],
  damage: [4, 5],
  str: 99,
  dex: 99,
  int: 48,
  stepSeconds: 0.4,
  wrestling: 74,
  tactics: 62,
  anatomy: 54,
  skills: { 'Resisting Spells': 77.6 },
  armor: 56,
  resists: {
    physical: [25, 30],
    fire: [20, 25],
    cold: [49, 55],
    poison: [10, 20],
    energy: [10, 20],
  },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  ranged: { range: 10, effect: 0x0f42 },
  carves: { hides: 8 },
  sound: 437,
  loot: [...lootPack('rich', 2), { item: 'arrow', amount: [50, 70] }],
});
