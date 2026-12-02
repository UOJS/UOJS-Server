import { creature } from '@uojs/server/scripting';
import giver from '../../features/new-haven/people/_robyn.ts';
import { RANGER_WARES } from './ranger.ts';

/**
 * Robyn: sells a ranger's wares, bandages and the animals a ranger keeps.
 *
 * A skill trainer of New Haven, from Mondain's Legacy: dressed as its look in
 * game/features/new-haven/people/ has it, and a giver of its apprentice
 * quest (game/features/new-haven/quests.ts).
 */
export default creature('robyn', {
  ...giver,
  sells: RANGER_WARES,
});
