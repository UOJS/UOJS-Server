import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { REAGENTS } from '../../_tokuno-creatures.ts';

/**
 * An orcish mage. Goes for people on sight, casts spells.
 * Its body yields 1 meat. It rummages through corpses.
 * It carries six of a reagent, and one in twenty an orcish kin mask.
 * From High Seas one in two carries yeast.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('orcish mage', {
  name: 'an orcish mage',
  bodies: [140],
  hits: [70, 90],
  damage: [4, 14],
  str: 133,
  dex: 103,
  int: 173,
  stepSeconds: 0.4,
  wrestling: 45,
  tactics: 58,
  skills: { 'Evaluating Intelligence': 66.3, Magery: 66.3, 'Resisting Spells': 67.6 },
  armor: 30,
  resists: {
    physical: [25, 35],
    fire: [30, 40],
    cold: [20, 30],
    poison: [30, 40],
    energy: [30, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 1 },
  sound: 1114,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('average'),
    ...lootPack('low scrolls'),
    { item: REAGENTS, amount: 6 },
    { item: 'orcish kin mask', chance: 0.05 },
    { item: 'yeast', chance: 0.5, since: 'hs' },
  ],
});
