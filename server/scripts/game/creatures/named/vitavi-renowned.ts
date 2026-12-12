import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { renowned } from './_renowned.ts';

/**
 * Vitavi, from Stygian Abyss on. Goes for people on sight, casts spells.
 * Its body yields 1 meat, 8 hides. It rummages through corpses.
 *
 * It sees eighteen tiles about it, and as it dies an artifact may go to one who fought it
 * (game/creatures/named/_renowned.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('vitavi renowned', {
  name: 'Vitavi',
  since: 'sa',
  bodies: [143],
  hits: [45000, 50000],
  damage: [7, 14],
  str: 325,
  dex: 275,
  int: 325,
  stepSeconds: 0.2,
  wrestling: 63,
  tactics: 73,
  skills: { 'Evaluating Intelligence': 75.1, Magery: 75.1, 'Resisting Spells': 87.6 },
  armor: 44,
  resists: {
    physical: [50, 60],
    fire: [30, 50],
    cold: [60, 80],
    poison: [20, 30],
    energy: [30, 40],
  },
  aggroRange: 18,
  flees: 0.2,
  fleesByChance: true,
  // Its artifacts: its own, and those it shares with others.
  ...renowned([], ['axe of abandon', 'demon bridle ring', 'void infused kilt']),
  rummages: true,
  carves: { meat: 1, hides: 8 },
  sound: 437,
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich', 3)],
});
