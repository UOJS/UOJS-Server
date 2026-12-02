import { creature } from '@uojs/server/scripting';
import { townsperson } from '../_townsperson.ts';
import { STYGIAN_WARES } from './_stygian-wares.ts';
import { TINKER_WARES, TINKERS_OWN } from './_tinker-wares.ts';

/**
 * Sells the tools of every trade, having made them, and a tinker's clocks,
 * sextants, parts, keys and lockpicks, boards and iron, and instruments;
 * buys them back, and logs. From Stygian Abyss on the clippers of staining
 * too. On Ter Mur, from Stygian Abyss on, the aud-char and the book of
 * basket weaving too.
 *
 * The game's list and prices (_tinker-wares.ts); the fletcher's tools,
 * scribe's pen and hatchet are this server's own.
 */
export default creature(
  'tinker',
  townsperson('the tinker', 0, {
    sells: [
      ...TINKER_WARES,
      ...TINKERS_OWN,
      // On Ter Mur, from Stygian Abyss on.
      ...STYGIAN_WARES.tinker,
    ],
    alsoBuys: { log: 1 },
  }),
);
