import { creature } from '@uojs/server/scripting';

/**
 * A vorpal bunny. Fights only when it is attacked.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('summoned vorpal bunny', {
  name: 'a vorpal bunny',
  bodies: [205],
  hue: 0x480,
  hits: [2000, 2000],
  damage: [1, 1],
  str: 15,
  dex: 2000,
  int: 1000,
  stepSeconds: 0.2,
  wrestling: 5,
  tactics: 5,
  skills: { 'Resisting Spells': 200 },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  since: 'ml',
});
