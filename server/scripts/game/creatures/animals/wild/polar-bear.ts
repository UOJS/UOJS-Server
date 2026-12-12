import { creature } from '@uojs/server/scripting';

/**
 * A polar bear. Fights only when it is attacked, hunts with its pack (bear), runs when badly hurt.
 * It can be tamed, by a tamer of 35.1 or better. Its body yields 2 meat, 16 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('polar bear', {
  name: 'a polar bear',
  bodies: [213],
  hits: [70, 84],
  damage: [7, 12],
  str: 128,
  dex: 93,
  int: 38,
  stepSeconds: 0.4,
  wrestling: 58,
  tactics: 75,
  skills: { 'Resisting Spells': 52.6 },
  armor: 18,
  resists: { physical: [25, 35], cold: [60, 80], poison: [15, 25], energy: [10, 15] },
  aggroRange: 0,
  taming: 35.1,
  eats: ['meat', 'fruits and vegetables', 'fish'],
  flees: 0.1,
  carves: { meat: 2, hides: 16 },
  sound: 163,
  pack: 'bear',
});
