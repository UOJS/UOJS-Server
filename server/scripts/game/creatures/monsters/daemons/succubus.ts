import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { lifeDrain } from '../../_monster-abilities.ts';

/**
 * A succubus. Goes for people on sight, casts spells, drains the life of those about it.
 * Its body yields 1 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('succubus', {
  name: 'a succubus',
  bodies: [149],
  hits: [312, 353],
  damage: [18, 28],
  str: 554,
  dex: 146,
  int: 578,
  stepSeconds: 0.4,
  wrestling: 85,
  tactics: 85,
  skills: {
    'Evaluating Intelligence': 95.1,
    Magery: 99.6,
    Meditation: 95.1,
    'Resisting Spells': 125.3,
  },
  armor: 80,
  resists: {
    physical: [80, 90],
    fire: [70, 80],
    cold: [40, 50],
    poison: [50, 60],
    energy: [50, 60],
  },
  damageTypes: { physical: 75, energy: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sound: 1200,
  abilities: [castsSpells(), lifeDrain({ sparesWomen: true })],
  loot: [...lootPack('filthy rich', 2), ...lootPack('medium scrolls', 2)],
});
