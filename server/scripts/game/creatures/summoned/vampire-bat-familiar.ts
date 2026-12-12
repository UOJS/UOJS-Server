import { creature } from '@uojs/server/scripting';

/**
 * A vampire bat. Goes for people on sight.
 * No poison up to lethal harms it.
 * It came with Age of Shadows, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('vampire bat familiar', {
  name: 'a vampire bat',
  since: 'aos',
  bodies: [317],
  hits: [90, 90],
  damage: [5, 10],
  str: 120,
  dex: 120,
  int: 100,
  stepSeconds: 0.2,
  wrestling: 98,
  tactics: 50,
  resists: {
    physical: [10, 15],
    fire: [10, 15],
    cold: [10, 15],
    poison: [10, 15],
    energy: [10, 15],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sound: 624,
});
