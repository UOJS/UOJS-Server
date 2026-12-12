import { creature } from '@uojs/server/scripting';

/**
 * A dog. Fights only when it is attacked, hunts with its pack (canine), runs when badly hurt.
 * It can be tamed, by a tamer of -21.3 or better. Its body yields 1 meat.
 * It came with Mondain's Legacy, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('travesty dog', {
  name: 'a dog',
  since: 'ml',
  bodies: [217],
  hue: 0x8fd,
  hits: [17, 22],
  damage: [4, 7],
  str: 32,
  dex: 36,
  int: 33,
  stepSeconds: 0.4,
  wrestling: 25,
  tactics: 25,
  skills: { 'Resisting Spells': 34.6 },
  armor: 12,
  resists: { physical: [10, 15] },
  aggroRange: 0,
  taming: -21.3,
  eats: ['meat'],
  flees: 0.1,
  carves: { meat: 1 },
  sound: 133,
  pack: 'canine',
});
