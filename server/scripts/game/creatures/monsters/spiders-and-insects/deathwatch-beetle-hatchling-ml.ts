import { creature } from '@uojs/server/scripting';
import { DEATHWATCH_BEETLE_HATCHLING } from './_deathwatch.ts';

/**
 * A deathwatch beetle hatchling from Mondain's Legacy on: as before
 * (deathwatch-beetle-hatchling.ts), but it fights only when it is attacked.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('deathwatch beetle hatchling', {
  ...DEATHWATCH_BEETLE_HATCHLING,
  aggroRange: 0,
  sounds: { idle: 0x4f2, anger: 0x4f3, attack: 0x4f1, hurt: 0x4f4, death: 0x4f0 },
  since: 'ml',
});
