import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { lifeDrain } from '../_monster-abilities.ts';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Szavetra, from Mondain's Legacy on. Goes for people on sight, casts spells, drains the life of those about it.
 * Its body yields 1 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('szavetra', {
  name: 'Szavetra',
  since: 'ml',
  bodies: [149],
  hits: [312, 415],
  damage: [20, 30],
  str: 641,
  dex: 179,
  int: 581,
  stepSeconds: 0.4,
  wrestling: 83,
  tactics: 92,
  skills: {
    'Evaluating Intelligence': 95.1,
    Magery: 100.4,
    Meditation: 100.1,
    'Resisting Spells': 119.7,
  },
  armor: 80,
  resists: {
    physical: [83, 90],
    fire: [72, 80],
    cold: [40, 49],
    poison: [51, 60],
    energy: [50, 60],
  },
  damageTypes: { physical: 75, energy: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sound: 1200,
  abilities: [castsSpells(), lifeDrain()],
  loot: [arcanistScrolls(0, 1), ...lootPack('filthy rich', 2), ...lootPack('medium scrolls', 2)],
});
