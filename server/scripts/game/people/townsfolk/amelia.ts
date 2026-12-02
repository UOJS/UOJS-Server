import { creature } from '@uojs/server/scripting';
import giver from '../../features/new-haven/people/_amelia.ts';
import { TINKER_WARES, TINKERS_OWN } from '../shopkeepers/_tinker-wares.ts';

/**
 * Amelia Youngstone: sells a tinker's whole list and buys it back, as the
 * tinkers do, with the tools the tinkers here sell besides
 * (shopkeepers/_tinker-wares.ts).
 *
 * A skill trainer of New Haven, from Mondain's Legacy: dressed as its look in
 * game/features/new-haven/people/ has it, and a giver of its apprentice
 * quest (game/features/new-haven/quests.ts).
 */
export default creature('amelia', {
  ...giver,
  sells: [...TINKER_WARES, ...TINKERS_OWN],
});
