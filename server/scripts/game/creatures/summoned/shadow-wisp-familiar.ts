import { creature } from '@uojs/server/scripting';

/**
 * A shadow wisp. Goes for people on sight.
 * No poison up to lethal harms it.
 * It came with Age of Shadows, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('shadow wisp familiar', {
  name: 'a shadow wisp',
  since: 'aos',
  bodies: [165],
  hue: 0x901,
  hits: [50, 50],
  damage: [5, 10],
  str: 50,
  dex: 60,
  int: 100,
  stepSeconds: 0.2,
  wrestling: 40,
  tactics: 40,
  resists: {
    physical: [10, 15],
    fire: [10, 15],
    cold: [10, 15],
    poison: [10, 15],
    energy: [99, 99],
  },
  damageTypes: { energy: 100 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sound: 466,
});
