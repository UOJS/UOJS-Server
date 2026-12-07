import { look } from '../../../people/_giver.ts';

/**
 * Walker The Tracking Instructor, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts): how
 * this giver looks and that it stands where it is.
 *
 * Generated from the game's quest data as a starting point: once here it is
 * the game's own, and generating the quests again leaves it as it is.
 */
export default look({
  name: 'Walker',
  title: 'The Tracking Instructor',
  female: false,
  stats: [100, 100, 25],
  stands: true,
  wears: [
    [0x170b, 3, 0x455], // boots
    [0x1539, 4, 0x455], // long pants
    [0x1efd, 5, 0x47d], // fancy shirt
    [0x1713, 6, 0x455], // floppy hat
  ],
});
