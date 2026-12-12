import { creature } from '@uojs/server/scripting';

/**
 * Bravehorn's mate. Fights only when it is attacked, runs when badly hurt.
 * Its body yields 5 meat, 8 hides.
 * It came with Mondain's Legacy, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('bravehorns mate', {
  name: "bravehorn's mate",
  since: 'ml',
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
  flees: 0.1,
  carves: { meat: 5, hides: 8 },
  sounds: { attack: 0x82, hurt: 0x83, death: 0x84 },
});
