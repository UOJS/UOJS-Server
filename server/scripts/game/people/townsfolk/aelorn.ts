import { creature } from '@uojs/server/scripting';
import giver from '../../features/new-haven/people/_aelorn.ts';

/**
 * Aelorn: sells and buys a keeper of chivalry's wares, each ware by its
 * graphic.
 *
 * A skill trainer of New Haven, from Mondain's Legacy: dressed as its look in
 * game/features/new-haven/people/ has it, and a giver of its apprentice
 * quest (game/features/new-haven/quests.ts).
 */
export default creature('aelorn', {
  ...giver,
  sells: [
    { item: 0x2252, price: 140, stock: 20 }, // book of chivalry
  ],
});
