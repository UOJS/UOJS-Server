import { creature } from '@uojs/server/scripting';

/**
 * A great hart. Fights only when it is attacked.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('summoned great hart', {
  name: 'a great hart',
  bodies: [234],
  hits: [27, 41],
  damage: [5, 9],
  str: 56,
  dex: 62,
  int: 42,
  stepSeconds: 0.2,
  wrestling: 39,
  tactics: 39,
  skills: { 'Resisting Spells': 35.7 },
  resists: { physical: [20, 25], cold: [5, 10] },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  since: 'ml',
});
