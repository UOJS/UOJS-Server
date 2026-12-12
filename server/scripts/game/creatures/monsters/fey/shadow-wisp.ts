import { creature, castsSpells } from '@uojs/server/scripting';

/**
 * A shadow wisp. Fights only when it is attacked, casts spells.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('shadow wisp', {
  name: 'a shadow wisp',
  bodies: [165],
  hits: [10, 24],
  damage: [5, 10],
  str: 28,
  dex: 31,
  int: 18,
  stepSeconds: 0.6,
  wrestling: 33,
  tactics: 8,
  skills: { 'Evaluating Intelligence': 40, Magery: 50, Meditation: 40, 'Resisting Spells': 10 },
  armor: 18,
  resists: { physical: [15, 20], fire: [5, 10], poison: [5, 10], energy: [15, 20] },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  sound: 466,
  abilities: [castsSpells()],
});
