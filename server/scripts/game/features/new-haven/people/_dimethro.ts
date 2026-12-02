import { look } from '../../../people/_giver.ts';

/**
 * Dimethro The Wrestling Instructor, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Dimethro',
  title: 'The Wrestling Instructor',
  female: false,
  stands: true,
  wears: [
    [0x1539, 4, 0x455], // long pants
    [0x170d, 3, 0x455], // sandals
    [0x1541, 17, 0x455], // body sash
  ],
});
