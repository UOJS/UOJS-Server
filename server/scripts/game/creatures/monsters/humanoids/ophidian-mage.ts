import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { REAGENTS } from '../../_tokuno-creatures.ts';
import { namedFrom } from './_tribal-names.ts';

/**
 * An ophidian mage. Goes for people on sight, casts spells.
 * Its body yields 1 meat.
 * It carries ten of a reagent.
 * Each is called 'an ophidian apprentice mage' or 'an ophidian shaman', as the game names them.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ophidian mage', {
  name: 'an ophidian mage',
  bodies: [85],
  hits: [109, 123],
  damage: [5, 10],
  str: 193,
  dex: 203,
  int: 108,
  stepSeconds: 0.4,
  wrestling: 40,
  tactics: 76,
  skills: { 'Evaluating Intelligence': 92.6, Magery: 92.6, 'Resisting Spells': 86.3 },
  armor: 30,
  resists: {
    physical: [25, 35],
    fire: [30, 40],
    cold: [35, 45],
    poison: [40, 50],
    energy: [35, 45],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sound: 639,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('average'),
    ...lootPack('low scrolls'),
    ...lootPack('medium scrolls'),
    ...lootPack('potions'),
    { item: REAGENTS, amount: 10 },
  ],
  onSpawn: namedFrom(['an ophidian apprentice mage', 'an ophidian shaman']),
});
