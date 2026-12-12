import { creature } from '@uojs/server/scripting';

/**
 * A cow. Fights only when it is attacked.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('summoned cow', {
  name: 'a cow',
  bodies: [216, 231],
  hits: [18, 18],
  damage: [1, 4],
  str: 30,
  dex: 15,
  int: 5,
  stepSeconds: 0.2,
  wrestling: 6,
  tactics: 6,
  skills: { 'Resisting Spells': 5.5 },
  resists: { physical: [5, 15] },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  sound: 120,
  since: 'ml',
});
