import { look } from '../../../people/_giver.ts';

/**
 * Andreas Vesalius The Anatomy Instructor, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Andreas Vesalius',
  title: 'The Anatomy Instructor',
  female: false,
  stands: true,
  wears: [
    [0xdf0, 2, 0x0], // black staff
    [0x170b, 3, 0x0], // boots
    [0x1539, 4, 0x0], // long pants
    [0x1fa1, 17, 0x66d], // tunic
  ],
});
