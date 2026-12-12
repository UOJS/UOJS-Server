import { creature } from '@uojs/server/scripting';

/**
 * A sheep. Fights only when it is attacked.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('summoned sheep', {
  name: 'a sheep',
  bodies: [207],
  hits: [12, 12],
  damage: [1, 2],
  str: 19,
  dex: 25,
  int: 5,
  stepSeconds: 0.2,
  wrestling: 5,
  tactics: 6,
  skills: { 'Resisting Spells': 5 },
  resists: { physical: [5, 10] },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  sound: 214,
  since: 'ml',
});
