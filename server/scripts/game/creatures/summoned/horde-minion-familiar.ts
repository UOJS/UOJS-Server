import { creature } from '@uojs/server/scripting';

/**
 * A horde minion. Goes for people on sight.
 * No poison up to lethal harms it.
 * Its master has a pack on it to fill.
 * It came with Age of Shadows, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('horde minion familiar', {
  name: 'a horde minion',
  since: 'aos',
  bodies: [776],
  hits: [70, 70],
  damage: [5, 10],
  str: 100,
  dex: 110,
  int: 100,
  stepSeconds: 0.2,
  wrestling: 73,
  tactics: 50,
  resists: { physical: [50, 60], fire: [50, 55], poison: [25, 30], energy: [25, 30] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sound: 925,
  packAnimal: true,
});
