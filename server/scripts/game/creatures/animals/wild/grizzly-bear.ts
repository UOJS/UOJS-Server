import { creature } from '@uojs/server/scripting';

/**
 * A grizzly bear. Fights only when it is attacked, hunts with its pack (bear), runs when badly hurt.
 * It can be tamed, by a tamer of 59.1 or better. Its body yields 2 meat, 16 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('grizzly bear', {
  name: 'a grizzly bear',
  bodies: [212],
  hits: [76, 93],
  damage: [8, 13],
  str: 141,
  dex: 93,
  int: 28,
  stepSeconds: 0.4,
  wrestling: 58,
  tactics: 85,
  skills: { 'Resisting Spells': 32.6 },
  armor: 24,
  resists: { physical: [25, 35], cold: [15, 25], poison: [5, 10], energy: [5, 10] },
  aggroRange: 0,
  taming: 59.1,
  eats: ['meat', 'fruits and vegetables', 'fish'],
  flees: 0.2,
  carves: { meat: 2, hides: 16 },
  sound: 163,
  pack: 'bear',
});
