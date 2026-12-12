import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Clan Ribbon Supplicant, from Stygian Abyss on, of the Cavern of the Discarded: of a clan's first wave, it fights only when attacked (UOGuide's account of the Cavern: "First level creatures are neutral").
 * Its body yields 8 hides. It rummages through corpses.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('clan rs', {
  name: 'Clan Ribbon Supplicant',
  since: 'sa',
  bodies: [42],
  hue: 0xb88,
  hits: [127, 127],
  damage: [7, 14],
  str: 173,
  dex: 117,
  int: 207,
  stepSeconds: 0.4,
  wrestling: 58,
  tactics: 64,
  skills: { 'Resisting Spells': 79.3 },
  armor: 48,
  resists: {
    physical: [55, 60],
    fire: [30, 35],
    cold: [80, 85],
    poison: [45, 50],
    energy: [25, 30],
  },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { hides: 8 },
  sound: 437,
  loot: [...lootPack('rich', 3)],
});
