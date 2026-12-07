import { look } from '../../../people/_giver.ts';

/**
 * Amelia Youngstone The Tinkering Instructor, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts): how
 * this giver looks and that it stands where it is.
 *
 * Generated from the game's quest data as a starting point: once here it is
 * the game's own, and generating the quests again leaves it as it is.
 */
export default look({
  name: 'Amelia Youngstone',
  title: 'The Tinkering Instructor',
  female: true,
  stands: true,
  wears: [
    [0x170d, 3, 0x0], // sandals
    [0x152e, 4, 0x0], // short pants
    [0x153b, 12, 0x8ab], // half apron
    [0x1f7b, 17, 0x0], // doublet
  ],
});
