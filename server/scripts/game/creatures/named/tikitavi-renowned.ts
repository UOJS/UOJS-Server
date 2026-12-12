import { creature, lootPack } from '@uojs/server/scripting';
import { renowned } from './_renowned.ts';

/**
 * Tikitavi, from Stygian Abyss on. Goes for people on sight.
 * Its body yields 8 hides. It rummages through corpses.
 *
 * It sees eighteen tiles about it, and as it dies an artifact may go to one who fought it
 * (game/creatures/named/_renowned.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('tikitavi renowned', {
  name: 'Tikitavi',
  since: 'sa',
  bodies: [42],
  hits: [50000, 50000],
  damage: [7, 9],
  str: 335,
  dex: 158,
  int: 266,
  stepSeconds: 0.2,
  wrestling: 67,
  tactics: 74,
  skills: { 'Resisting Spells': 40.4 },
  armor: 28,
  resists: {
    physical: [26, 28],
    fire: [22, 25],
    cold: [30, 38],
    poison: [14, 17],
    energy: [15, 18],
  },
  aggroRange: 18,
  flees: 0.2,
  fleesByChance: true,
  // Its artifacts: its own, and those it shares with others.
  ...renowned(['basilisk hide breastplate'], ['legacy of despair', 'mystics garb']),
  rummages: true,
  carves: { hides: 8 },
  sound: 437,
  loot: [...lootPack('filthy rich', 3)],
});
