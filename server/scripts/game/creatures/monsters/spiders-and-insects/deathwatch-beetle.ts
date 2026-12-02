import { creature } from '@uojs/server/scripting';
import { DEATHWATCH_BEETLE } from './_deathwatch.ts';

/**
 * A deathwatch beetle, of Tokuno, from Samurai Empire until Mondain's
 * Legacy, when it waits to be attacked instead (deathwatch-beetle-ml.ts).
 * Goes for people on sight. It can be tamed, by a tamer of 41.1 or better.
 * Its body yields 8 hides, and half carry a piece of leather armour; its
 * numbers are in _deathwatch.ts.
 * It makes Crushing Blows of its own (game/creatures/_creature-moves.ts).
 * It spits poison at whoever strikes it (game/creatures/_monster-abilities.ts).
 * Left out: the bonsai seed half carry, which this server's plants do not
 * have.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('deathwatch beetle', {
  ...DEATHWATCH_BEETLE,
  aggroRange: 10,
  sounds: { idle: 0x4f2, anger: 0x4f3, attack: 0x4f1, hurt: 0x4f4, death: 0x4f0 },
  since: 'se',
  until: 'ml',
});
