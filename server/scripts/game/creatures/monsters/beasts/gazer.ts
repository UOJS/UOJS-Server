import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A gazer. Goes for people on sight, casts spells.
 * Its body yields 1 meat.
 * It carries four nightshade.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('gazer', {
  name: 'a gazer',
  bodies: [22],
  hits: [58, 75],
  damage: [5, 10],
  str: 111,
  dex: 96,
  int: 153,
  stepSeconds: 0.4,
  wrestling: 60,
  tactics: 60,
  skills: { 'Evaluating Intelligence': 57.6, Magery: 57.6, 'Resisting Spells': 67.6 },
  armor: 36,
  resists: {
    physical: [35, 40],
    fire: [40, 50],
    cold: [20, 30],
    poison: [10, 20],
    energy: [20, 30],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sound: 377,
  abilities: [castsSpells()],
  loot: [...lootPack('average'), ...lootPack('potions'), { item: 0x0f88, amount: 4 }],
});
