import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { renowned } from './_renowned.ts';

/**
 * Devourer of Souls, from Stygian Abyss on. Goes for people on sight, casts spells (as a necromage: Necromancy and
 * Magery).
 * No poison up to lethal harms it. Its body yields 3 meat.
 *
 * It sees eighteen tiles about it, and as it dies an artifact may go to one who fought it
 * (game/creatures/named/_renowned.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('devourer renowned', {
  name: 'Devourer of Souls',
  since: 'sa',
  bodies: [303],
  hits: [2000, 2000],
  damage: [22, 26],
  str: 876,
  dex: 151,
  int: 226,
  stepSeconds: 0.2,
  wrestling: 90,
  tactics: 80,
  skills: {
    'Evaluating Intelligence': 95.1,
    Magery: 95.1,
    Meditation: 95.1,
    'Resisting Spells': 97.6,
    Necromancy: 95.1,
    'Spirit Speak': 95.1,
  },
  armor: 44,
  resists: {
    physical: [45, 55],
    fire: [25, 35],
    cold: [15, 25],
    poison: [60, 70],
    energy: [40, 50],
  },
  damageTypes: { physical: 60, cold: 20, energy: 20 },
  aggroRange: 18,
  flees: 0.2,
  fleesByChance: true,
  // Its artifacts: its own, and those it shares with others.
  ...renowned([], ['animated legs of the insane tinker', 'storm caller', 'pillar of strength']),
  poisonImmune: 4,
  carves: { meat: 3 },
  sound: 357,
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich', 2)],
});
