import { creature } from '@uojs/server/scripting';

/**
 * A parrot of the wild, as Third Dawn drew it. It fights only when
 * attacked, and anyone may tame it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('parrot', {
  name: 'a parrot',
  bodies: [831],
  hits: [10, 10],
  damage: [1, 2],
  str: 10,
  dex: 32,
  int: 10,
  stepSeconds: 0.4,
  wrestling: 0,
  armor: 3,
  aggroRange: 0,
  flees: 0.1,
  fame: 600,
  karma: -300,
  taming: 0,
  eats: ['meat'],
  sounds: { idle: 0x1c, anger: 0x1b, attack: 0x1d, hurt: 0x1e, death: 0x1f },
});
