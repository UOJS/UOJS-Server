import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { renowned } from './_renowned.ts';

/**
 * Pixie, from Stygian Abyss on. Goes for people on sight, casts spells.
 * Its body yields 1 meat, 5 hides.
 *
 * It sees eighteen tiles about it, and as it dies an artifact may go to one who fought it
 * (game/creatures/named/_renowned.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('pixie renowned', {
  name: 'Pixie',
  since: 'sa',
  bodies: [128],
  hits: [9100, 9200],
  damage: [9, 15],
  str: 15,
  dex: 525,
  int: 4600,
  stepSeconds: 0.2,
  wrestling: 110,
  tactics: 110,
  skills: {
    'Evaluating Intelligence': 100,
    Magery: 100.1,
    Meditation: 100,
    'Resisting Spells': 130.3,
  },
  armor: 100,
  resists: {
    physical: [70, 90],
    fire: [60, 70],
    cold: [70, 80],
    poison: [60, 70],
    energy: [60, 70],
  },
  aggroRange: 18,
  flees: 0.2,
  fleesByChance: true,
  // Blue, and yet fought freely with no crime in it.
  notoriety: 'innocent',
  initialInnocent: true,
  // Its artifacts: its own, and those it shares with others.
  ...renowned(
    ['demon hunters standard', 'dragon jade earrings'],
    ['pillar of strength', 'sword of shattered hopes'],
  ),
  carves: { meat: 1, hides: 5 },
  sound: 1127,
  abilities: [castsSpells()],
  loot: [...lootPack('ultra rich', 2)],
});
