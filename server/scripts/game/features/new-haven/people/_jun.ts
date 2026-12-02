import { look } from '../../../people/_giver.ts';

/**
 * Jun The Stealth Instructor, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Jun',
  title: 'The Stealth Instructor',
  female: false,
  stands: true,
  wears: [
    [0x2796, 3, 0x0], // samurai tabi
    [0x2791, 4, 0x0], // leather ninja pants
    [0x278e, 6, 0x0], // leather ninja hood
    [0x2790, 12, 0x0], // leather ninja belt
    [0x2792, 7, 0x0], // leather ninja mitts
    [0x2793, 13, 0x0], // leather ninja jacket
  ],
});
