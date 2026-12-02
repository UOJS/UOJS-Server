import { look } from '../../../people/_giver.ts';

/**
 * Jillian The Inscription Instructor, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Jillian',
  title: 'The Inscription Instructor',
  female: true,
  stands: true,
  wears: [
    [0x1f03, 22, 0x479], // robe
    [0x170d, 3, 0x0], // sandals
  ],
});
