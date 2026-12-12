import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * Gargoyle Enforcer. Goes for people on sight, casts spells.
 * Its body yields 1 meat.
 * One in five carries a gargoyle's pickaxe.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('gargoyle enforcer', {
  name: 'Gargoyle Enforcer',
  bodies: [754],
  hits: [482, 485],
  damage: [7, 14],
  str: 805,
  dex: 126,
  int: 176,
  stepSeconds: 0.4,
  wrestling: 85,
  tactics: 75,
  anatomy: 75,
  skills: {
    'Resisting Spells': 125.1,
    Swordsmanship: 85.1,
    Magery: 85.1,
    'Evaluating Intelligence': 85.2,
    Meditation: 85.2,
  },
  armor: 50,
  resists: {
    physical: [40, 60],
    fire: [50, 60],
    cold: [20, 30],
    poison: [25, 35],
    energy: [15, 25],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sound: 372,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('rich'),
    ...lootPack('medium scrolls'),
    { item: "gargoyle's pickaxe", chance: 0.2 },
  ],
  since: 'td',
});
