import { creature } from '@uojs/server/scripting';

/**
 * A chicken. Fights only when it is attacked.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('summoned chicken', {
  name: 'a chicken',
  bodies: [208],
  hits: [3, 3],
  damage: [1, 1],
  str: 5,
  dex: 15,
  int: 5,
  stepSeconds: 0.2,
  wrestling: 5,
  tactics: 5,
  skills: { 'Resisting Spells': 4 },
  resists: { physical: [1, 5] },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  sound: 110,
  since: 'ml',
});
