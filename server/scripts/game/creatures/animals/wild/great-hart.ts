import { creature } from '@uojs/server/scripting';

/**
 * A great hart. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of 59.1 or better. Its body yields 6 meat, 15 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('great hart', {
  name: 'a great hart',
  bodies: [234],
  hits: [27, 41],
  damage: [5, 9],
  str: 56,
  dex: 62,
  int: 42,
  stepSeconds: 0.4,
  wrestling: 39,
  tactics: 39,
  skills: { 'Resisting Spells': 35.7 },
  armor: 24,
  resists: { physical: [20, 25], cold: [5, 10] },
  aggroRange: 0,
  taming: 59.1,
  eats: ['fruits and vegetables', 'grains and hay'],
  flees: 0.1,
  carves: { meat: 6, hides: 15 },
  sounds: { attack: 0x82, hurt: 0x83, death: 0x84 },
});
