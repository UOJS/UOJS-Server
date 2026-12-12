import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A wisp. Goes for people on sight, casts spells.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('dark wisp', {
  name: 'a wisp',
  bodies: [165],
  hits: [118, 135],
  damage: [17, 18],
  str: 211,
  dex: 211,
  int: 211,
  stepSeconds: 0.4,
  wrestling: 80,
  tactics: 80,
  skills: {
    Necromancy: 80,
    'Spirit Speak': 80,
    'Evaluating Intelligence': 80,
    Magery: 80,
    'Resisting Spells': 80,
  },
  armor: 40,
  resists: {
    physical: [35, 45],
    fire: [20, 40],
    cold: [10, 30],
    poison: [5, 10],
    energy: [50, 70],
  },
  damageTypes: { physical: 50, energy: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 466,
  abilities: [castsSpells()],
  loot: [...lootPack('rich'), ...lootPack('average')],
});
