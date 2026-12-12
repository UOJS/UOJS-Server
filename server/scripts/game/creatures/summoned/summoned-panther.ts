import { creature } from '@uojs/server/scripting';

/**
 * A panther. Fights only when it is attacked.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('summoned panther', {
  name: 'a panther',
  bodies: [214],
  hue: 0x901,
  hits: [37, 51],
  damage: [4, 12],
  str: 73,
  dex: 96,
  int: 38,
  stepSeconds: 0.2,
  wrestling: 58,
  tactics: 58,
  skills: { 'Resisting Spells': 22.6 },
  resists: { physical: [20, 25], fire: [5, 10], cold: [10, 15], poison: [5, 10] },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  sound: 1122,
  since: 'ml',
});
