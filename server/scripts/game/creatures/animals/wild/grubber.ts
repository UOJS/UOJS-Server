import { creature } from '@uojs/server/scripting';

/**
 * A grubber. Fights only when it is attacked, runs when badly hurt.
 * Its body yields 1 meat, 1 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('grubber', {
  name: 'a grubber',
  bodies: [270],
  hits: [200, 200],
  damage: [1, 1],
  str: 15,
  dex: 2000,
  int: 1000,
  stepSeconds: 0.2,
  wrestling: 5,
  tactics: 5,
  skills: { 'Resisting Spells': 200 },
  armor: 4,
  aggroRange: 0,
  flees: 0.2,
  carves: { meat: 1, hides: 1 },
  sounds: { attack: 0xc9, hurt: 0xca, death: 0xcb },
  since: 'ej',
});
