import { creature } from '@uojs/server/scripting';

/**
 * A jack rabbit. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of -18.9 or better. Its body yields 1 meat, 1 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('jack rabbit', {
  name: 'a jack rabbit',
  bodies: [205],
  hue: 0x1bb,
  hits: [9, 9],
  damage: [1, 2],
  str: 15,
  dex: 25,
  int: 5,
  stepSeconds: 0.4,
  wrestling: 5,
  tactics: 5,
  skills: { 'Resisting Spells': 5 },
  armor: 4,
  resists: { physical: [2, 5] },
  aggroRange: 0,
  taming: -18.9,
  eats: ['fruits and vegetables'],
  flees: 0.2,
  carves: { meat: 1, hides: 1 },
  sounds: { attack: 0xc9, hurt: 0xca, death: 0xcb },
});
