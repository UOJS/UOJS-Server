import { creature } from '@uojs/server/scripting';

/**
 * A black bear. Fights only when it is attacked, hunts with its pack (bear), runs when badly hurt.
 * It can be tamed, by a tamer of 35.1 or better. Its body yields 1 meat, 12 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('black bear', {
  name: 'a black bear',
  bodies: [211],
  hits: [46, 60],
  damage: [4, 10],
  str: 88,
  dex: 66,
  int: 13,
  stepSeconds: 0.4,
  wrestling: 50,
  tactics: 50,
  skills: { 'Resisting Spells': 30.1 },
  armor: 24,
  resists: { physical: [20, 25], cold: [10, 15], poison: [5, 10] },
  aggroRange: 0,
  taming: 35.1,
  eats: ['meat', 'fruits and vegetables', 'fish'],
  flees: 0.2,
  carves: { meat: 1, hides: 12 },
  sound: 163,
  pack: 'bear',
});
