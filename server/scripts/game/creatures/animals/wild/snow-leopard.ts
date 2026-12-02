import { creature } from '@uojs/server/scripting';

/**
 * A snow leopard. Fights only when it is attacked, hunts with its pack (feline), runs when badly hurt.
 * It can be tamed, by a tamer of 53.1 or better. Its body yields 1 meat, 8 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('snow leopard', {
  name: 'a snow leopard',
  bodies: [64, 65],
  hits: [34, 48],
  damage: [3, 9],
  str: 68,
  dex: 76,
  int: 38,
  stepSeconds: 0.4,
  wrestling: 45,
  tactics: 53,
  skills: { 'Resisting Spells': 30.1 },
  armor: 24,
  resists: {
    physical: [20, 25],
    fire: [5, 10],
    cold: [30, 40],
    poison: [10, 20],
    energy: [20, 30],
  },
  aggroRange: 0,
  taming: 53.1,
  eats: ['meat', 'fish'],
  flees: 0.2,
  carves: { meat: 1, hides: 8 },
  sound: 115,
  pack: 'feline',
});
