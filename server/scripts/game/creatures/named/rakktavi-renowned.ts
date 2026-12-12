import { creature, lootPack } from '@uojs/server/scripting';
import { renowned } from './_renowned.ts';

/**
 * Rakktavi, from Stygian Abyss on. Goes for people on sight, fights from a distance.
 * Its body yields 8 hides. It rummages through corpses.
 *
 * It sees eighteen tiles about it, and as it dies an artifact may go to one who fought it
 * (game/creatures/named/_renowned.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('rakktavi renowned', {
  name: 'Rakktavi',
  since: 'sa',
  bodies: [142],
  hits: [50000, 50000],
  damage: [8, 10],
  str: 119,
  dex: 279,
  int: 327,
  stepSeconds: 0.2,
  wrestling: 86,
  tactics: 68,
  anatomy: 0,
  skills: { Archery: 85.1, 'Resisting Spells': 66 },
  armor: 56,
  resists: {
    physical: [20, 30],
    fire: [10, 25],
    cold: [30, 40],
    poison: [10, 20],
    energy: [10, 20],
  },
  aggroRange: 18,
  flees: 0.2,
  fleesByChance: true,
  // Its artifacts: its own, and those it shares with others.
  ...renowned([], ['cavalrys folly', 'torc of the guardians']),
  rummages: true,
  ranged: { range: 3, effect: 0x0f42 },
  carves: { hides: 8 },
  sound: 437,
  loot: [...lootPack('ultra rich', 3)],
});
