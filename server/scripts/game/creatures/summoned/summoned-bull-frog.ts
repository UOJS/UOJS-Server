import { creature } from '@uojs/server/scripting';

/**
 * A bull frog. Fights only when it is attacked.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('summoned bull frog', {
  name: 'a bull frog',
  bodies: [81],
  hits: [28, 42],
  damage: [1, 2],
  str: 58,
  dex: 16,
  int: 16,
  stepSeconds: 0.2,
  wrestling: 50,
  tactics: 50,
  skills: { 'Resisting Spells': 32.6 },
  resists: { physical: [5, 10] },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  sound: 614,
  since: 'ml',
});
