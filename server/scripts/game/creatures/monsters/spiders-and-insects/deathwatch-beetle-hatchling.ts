import { creature } from '@uojs/server/scripting';
import { DEATHWATCH_BEETLE_HATCHLING } from './_deathwatch.ts';

/**
 * A deathwatch beetle hatchling, of Tokuno, from Samurai Empire until
 * Mondain's Legacy, when it waits to be attacked instead
 * (deathwatch-beetle-hatchling-ml.ts). Goes for people on sight. Its body
 * yields 8 hides; half carry three of one reagent, and half a piece of
 * leather armour. Its numbers are in _deathwatch.ts.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('deathwatch beetle hatchling', {
  ...DEATHWATCH_BEETLE_HATCHLING,
  aggroRange: 10,
  sounds: { idle: 0x4f2, anger: 0x4f3, attack: 0x4f1, hurt: 0x4f4, death: 0x4f0 },
  since: 'se',
  until: 'ml',
});
