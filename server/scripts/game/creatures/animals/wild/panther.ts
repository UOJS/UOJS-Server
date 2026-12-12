import { creature } from '@uojs/server/scripting';

/**
 * A panther. Fights only when it is attacked, hunts with its pack (feline), runs when badly hurt.
 * It can be tamed, by a tamer of 53.1 or better. Its body yields 1 meat, 10 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('panther', {
  name: 'a panther',
  bodies: [214],
  hue: 0x901,
  hits: [37, 51],
  damage: [4, 12],
  str: 73,
  dex: 96,
  int: 38,
  stepSeconds: 0.4,
  wrestling: 58,
  tactics: 58,
  skills: { 'Resisting Spells': 22.6 },
  armor: 16,
  resists: { physical: [20, 25], fire: [5, 10], cold: [10, 15], poison: [5, 10] },
  aggroRange: 0,
  taming: 53.1,
  eats: ['meat', 'fish'],
  flees: 0.1,
  carves: { meat: 1, hides: 10 },
  sound: 1122,
  pack: 'feline',
});
