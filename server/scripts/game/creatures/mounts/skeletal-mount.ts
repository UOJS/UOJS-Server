import { creature } from '@uojs/server/scripting';

/**
 * A skeletal steed. Fights only when it is attacked, runs when badly hurt.
 * No poison up to lethal harms it.
 * Its master may ride it.
 * It came with Age of Shadows, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('skeletal mount', {
  name: 'a skeletal steed',
  since: 'aos',
  bodies: [793],
  hits: [41, 50],
  damage: [5, 12],
  str: 96,
  dex: 51,
  int: 53,
  stepSeconds: 0.4,
  wrestling: 75,
  tactics: 50,
  skills: { 'Resisting Spells': 97.6 },
  resists: { physical: [50, 60], cold: [90, 95], poison: [100, 100], energy: [10, 15] },
  damageTypes: { physical: 50, cold: 50 },
  aggroRange: 0,
  bleedImmune: true,
  poisonImmune: 4,
  flees: 0.2,
  ridable: true,
});
