import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { NECRO_REAGENTS } from '../../_tokuno-creatures.ts';

/**
 * A terathan matriarch. Goes for people on sight, casts spells.
 * It carries five spiders' silk and, from Age of Shadows, four to ten of a necromancer's reagent.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('terathan matriarch', {
  name: 'a terathan matriarch',
  bodies: [72],
  hits: [190, 243],
  damage: [11, 14],
  str: 361,
  dex: 106,
  int: 411,
  stepSeconds: 0.4,
  wrestling: 70,
  tactics: 60,
  skills: { 'Evaluating Intelligence': 95.1, Magery: 95.1, 'Resisting Spells': 95.1 },
  resists: {
    physical: [45, 55],
    fire: [30, 40],
    cold: [35, 45],
    poison: [40, 50],
    energy: [35, 45],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 599,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('rich'),
    ...lootPack('average', 2),
    ...lootPack('medium scrolls', 2),
    ...lootPack('potions'),
    { item: "spiders' silk", amount: 5 },
    { item: NECRO_REAGENTS, amount: [4, 10], since: 'aos' },
  ],
});
