import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Clan Ribbon Courtier, from Stygian Abyss on, of the Cavern of the Discarded. Goes for people on sight.
 * Its body yields 8 hides. It rummages through corpses.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('clan rc', {
  name: 'Clan Ribbon Courtier',
  since: 'sa',
  bodies: [42],
  hue: 0x89f,
  hits: [2054, 2100],
  damage: [7, 14],
  str: 231,
  dex: 252,
  int: 125,
  stepSeconds: 0.4,
  wrestling: 53,
  tactics: 68,
  skills: { 'Resisting Spells': 114.3 },
  armor: 48,
  resists: {
    physical: [40, 40],
    fire: [10, 12],
    cold: [15, 20],
    poison: [10, 12],
    energy: [10, 12],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { hides: 8 },
  sound: 437,
  loot: [...lootPack('rich'), ...lootPack('average')],
});
