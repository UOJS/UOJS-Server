import { creature } from '@uojs/server/scripting';

/**
 * A bake kitsune. Fights only when it is attacked.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('summoned bake kitsune', {
  name: 'a bake kitsune',
  bodies: [246],
  hits: [301, 350],
  damage: [15, 22],
  str: 196,
  dex: 136,
  int: 401,
  stepSeconds: 0.2,
  wrestling: 53,
  tactics: 80,
  skills: { 'Evaluating Intelligence': 85.1, Magery: 85.1, 'Resisting Spells': 90.1 },
  resists: {
    physical: [40, 60],
    fire: [70, 90],
    cold: [40, 60],
    poison: [40, 60],
    energy: [40, 60],
  },
  damageTypes: { physical: 70, energy: 30 },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  since: 'ml',
});
