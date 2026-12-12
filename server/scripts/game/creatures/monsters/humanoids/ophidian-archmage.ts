import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { NECRO_REAGENTS, REAGENTS } from '../../_tokuno-creatures.ts';
import { namedFrom } from './_tribal-names.ts';

/**
 * An ophidian archmage. Goes for people on sight, casts spells.
 * Its body yields 1 meat.
 * It carries five to fifteen of a reagent and, from Age of Shadows, of a necromancer's.
 * Each is called 'an ophidian justicar' or 'an ophidian zealot', as the game names them.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ophidian archmage', {
  name: 'an ophidian archmage',
  bodies: [85],
  hits: [169, 183],
  damage: [5, 10],
  str: 293,
  dex: 203,
  int: 238,
  stepSeconds: 0.4,
  wrestling: 40,
  tactics: 76,
  skills: { 'Evaluating Intelligence': 97.6, Magery: 97.6, 'Resisting Spells': 86.3 },
  armor: 44,
  resists: {
    physical: [40, 45],
    fire: [20, 30],
    cold: [25, 35],
    poison: [35, 40],
    energy: [25, 35],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sound: 639,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('rich'),
    ...lootPack('medium scrolls', 2),
    { item: REAGENTS, amount: [5, 15] },
    { item: NECRO_REAGENTS, amount: [5, 15], since: 'aos' },
  ],
  onSpawn: namedFrom(['an ophidian justicar', 'an ophidian zealot']),
});
