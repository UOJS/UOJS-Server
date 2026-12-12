import { creature } from '@uojs/server/scripting';

/**
 * A dire wolf. Goes for people on sight, hunts with its pack (canine).
 * It can be tamed, by a tamer of 83.1 or better. Its body yields 1 meat, 7 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('dire wolf', {
  name: 'a dire wolf',
  bodies: [23],
  hits: [58, 72],
  damage: [11, 17],
  str: 108,
  dex: 93,
  int: 48,
  stepSeconds: 0.4,
  wrestling: 70,
  tactics: 60,
  skills: { 'Resisting Spells': 66.3 },
  armor: 22,
  resists: { physical: [20, 25], fire: [10, 20], cold: [5, 10], poison: [5, 10], energy: [10, 15] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 83.1,
  eats: ['meat'],
  carves: { meat: 1, hides: 7 },
  sound: 229,
  pack: 'canine',
});
