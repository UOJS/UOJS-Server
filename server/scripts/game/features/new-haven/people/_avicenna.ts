import { look } from '../../../people/_giver.ts';

/**
 * Avicenna The Healing Instructor, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Avicenna',
  title: 'The Healing Instructor',
  female: true,
  stands: true,
  wears: [
    [0x1f03, 22, 0x66d], // robe
    [0x170b, 3, 0x0], // boots
    [0x13f8, 2, 0x0], // gnarled staff
  ],
});
