import { creature } from '@uojs/server/scripting';

/**
 * A timber wolf. Fights only when it is attacked, hunts with its pack (canine), runs when badly hurt.
 * It can be tamed, by a tamer of 23.1 or better. Its body yields 1 meat, 5 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('timber wolf', {
  name: 'a timber wolf',
  bodies: [225],
  hits: [34, 48],
  damage: [5, 9],
  str: 68,
  dex: 66,
  int: 18,
  stepSeconds: 0.4,
  wrestling: 50,
  tactics: 40,
  skills: { 'Resisting Spells': 36.3 },
  armor: 16,
  resists: { physical: [15, 20], fire: [5, 10], cold: [10, 15], poison: [5, 10], energy: [5, 10] },
  aggroRange: 0,
  taming: 23.1,
  eats: ['meat'],
  flees: 0.2,
  carves: { meat: 1, hides: 5 },
  sound: 229,
  pack: 'canine',
});
