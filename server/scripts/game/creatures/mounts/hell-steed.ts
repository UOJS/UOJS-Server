import { creature, fireBreath } from '@uojs/server/scripting';

/**
 * A hellsteed. Fights only when it is attacked, breathes fire, runs when badly hurt.
 * No poison up to lethal harms it.
 * Its master may ride it.
 * It came with Age of Shadows, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('hell steed', {
  name: 'a hellsteed',
  since: 'aos',
  bodies: [793],
  hits: [201, 220],
  damage: [20, 24],
  str: 206,
  dex: 106,
  int: 108,
  stepSeconds: 0.4,
  wrestling: 100,
  tactics: 50,
  skills: { 'Resisting Spells': 100.1 },
  resists: { physical: [60, 70], fire: [90, 90], poison: [100, 100] },
  damageTypes: { physical: 25, fire: 75 },
  aggroRange: 0,
  poisonImmune: 4,
  flees: 0.2,
  abilities: [fireBreath()],
  ridable: true,
});
