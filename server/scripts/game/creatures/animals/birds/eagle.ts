import { creature } from '@uojs/server/scripting';

/**
 * An eagle. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of 17.1 or better. Its body yields 1 meat, 36 feathers.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('eagle', {
  name: 'an eagle',
  bodies: [5],
  hits: [20, 27],
  damage: [5, 10],
  str: 39,
  dex: 48,
  int: 14,
  stepSeconds: 0.4,
  wrestling: 25,
  tactics: 28,
  skills: { 'Resisting Spells': 22.7 },
  armor: 22,
  resists: { physical: [20, 25], fire: [10, 15], cold: [20, 25], poison: [5, 10], energy: [5, 10] },
  aggroRange: 0,
  taming: 17.1,
  eats: ['meat', 'fish'],
  flees: 0.1,
  carves: { meat: 1, feathers: 36, meatKind: 'bird' },
  sound: 750,
});
