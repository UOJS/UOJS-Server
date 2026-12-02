import { creature } from '@uojs/server/scripting';

/**
 * A white wolf. Fights only when it is attacked, hunts with its pack (canine), runs when badly hurt.
 * It can be tamed, by a tamer of 65.1 or better. Its body yields 1 meat, 6 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('white wolf', {
  name: 'a white wolf',
  bodies: [34, 37],
  hits: [34, 48],
  damage: [3, 7],
  str: 68,
  dex: 66,
  int: 43,
  stepSeconds: 0.4,
  wrestling: 53,
  tactics: 53,
  skills: { 'Resisting Spells': 27.6 },
  armor: 16,
  resists: {
    physical: [15, 20],
    fire: [10, 15],
    cold: [20, 25],
    poison: [10, 15],
    energy: [10, 15],
  },
  aggroRange: 0,
  taming: 65.1,
  eats: ['meat'],
  flees: 0.2,
  carves: { meat: 1, hides: 6 },
  sound: 229,
  pack: 'canine',
});
