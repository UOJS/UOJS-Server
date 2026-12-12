import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A wisp. Fights only when it is attacked, casts spells.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('wisp', {
  name: 'a wisp',
  bodies: [58],
  hits: [118, 135],
  damage: [17, 18],
  str: 211,
  dex: 211,
  int: 211,
  stepSeconds: 0.4,
  wrestling: 80,
  tactics: 80,
  skills: { 'Evaluating Intelligence': 80, Magery: 80, 'Resisting Spells': 80 },
  armor: 40,
  resists: {
    physical: [35, 45],
    fire: [20, 40],
    cold: [10, 30],
    poison: [5, 10],
    energy: [50, 70],
  },
  damageTypes: { physical: 50, energy: 50 },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  sound: 466,
  abilities: [castsSpells()],
  loot: [...lootPack('rich'), ...lootPack('average')],
});
