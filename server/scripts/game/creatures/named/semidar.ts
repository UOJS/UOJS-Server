import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { lifeDrain } from '../_monster-abilities.ts';

/**
 * Semidar. Goes for people on sight, casts spells, drains the life of those about it.
 * No poison up to lethal harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('semidar', {
  // A champion, of the champion spawns of Lord Blackthorn's Revenge (Publish 16, July 2002).
  since: 'lbr',
  name: 'Semidar',
  bodies: [174],
  hits: [10000, 10000],
  damage: [29, 35],
  str: 551,
  dex: 151,
  int: 676,
  stepSeconds: 0.2,
  wrestling: 98,
  tactics: 98,
  skills: {
    'Evaluating Intelligence': 97.6,
    Magery: 97.6,
    Meditation: 97.6,
    'Resisting Spells': 130.1,
  },
  armor: 20,
  resists: {
    physical: [75, 90],
    fire: [65, 75],
    cold: [60, 70],
    poison: [65, 75],
    energy: [65, 75],
  },
  damageTypes: { physical: 75, fire: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sound: 1200,
  abilities: [castsSpells(), lifeDrain({ doubleOnMen: true })],
  loot: [...lootPack('ultra rich', 4), ...lootPack('filthy rich')],
});
