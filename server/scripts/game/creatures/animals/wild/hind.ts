import { creature } from '@uojs/server/scripting';

/**
 * A hind. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of 23.1 or better. Its body yields 5 meat, 8 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('hind', {
  name: 'a hind',
  bodies: [237],
  hits: [15, 29],
  damage: [4, 4],
  str: 36,
  dex: 62,
  int: 32,
  stepSeconds: 0.4,
  wrestling: 26,
  tactics: 19,
  skills: { 'Resisting Spells': 15 },
  armor: 8,
  resists: { physical: [5, 15], cold: [5, 5] },
  aggroRange: 0,
  taming: 23.1,
  eats: ['fruits and vegetables', 'grains and hay'],
  flees: 0.1,
  carves: { meat: 5, hides: 8 },
  sounds: { attack: 0x82, hurt: 0x83, death: 0x84 },
});
