import { creature } from '@uojs/server/scripting';

/**
 * A cougar. Fights only when it is attacked, hunts with its pack (feline), runs when badly hurt.
 * It can be tamed, by a tamer of 41.1 or better. Its body yields 1 meat, 10 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('cougar', {
  name: 'a cougar',
  bodies: [63],
  hits: [34, 48],
  damage: [4, 10],
  str: 68,
  dex: 76,
  int: 38,
  stepSeconds: 0.4,
  wrestling: 53,
  tactics: 53,
  skills: { 'Resisting Spells': 22.6 },
  armor: 16,
  resists: { physical: [20, 25], fire: [5, 10], cold: [10, 15], poison: [5, 10] },
  aggroRange: 0,
  taming: 41.1,
  eats: ['meat', 'fish'],
  flees: 0.1,
  carves: { meat: 1, hides: 10 },
  sound: 115,
  pack: 'feline',
});
