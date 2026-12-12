import { creature } from '@uojs/server/scripting';

/**
 * A dark wolf. Goes for people on sight.
 * No poison up to lethal harms it.
 * It came with Age of Shadows, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('dark wolf familiar', {
  name: 'a dark wolf',
  since: 'aos',
  bodies: [99],
  hue: 0x901,
  hits: [60, 60],
  damage: [5, 10],
  str: 100,
  dex: 90,
  int: 90,
  stepSeconds: 0.2,
  wrestling: 88,
  tactics: 50,
  resists: {
    physical: [40, 50],
    fire: [25, 40],
    cold: [25, 40],
    poison: [25, 40],
    energy: [25, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sound: 229,
});
