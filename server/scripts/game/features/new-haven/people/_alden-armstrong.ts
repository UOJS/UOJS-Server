import { look } from '../../../people/_giver.ts';

/**
 * Alden Armstrong The Tactics Instructor, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Alden Armstrong',
  title: 'The Tactics Instructor',
  female: false,
  stands: true,
  wears: [
    [0x170f, 3, 0x0], // shoes
    [0x13da, 4, 0x0], // studded legs
    [0x13d5, 7, 0x0], // studded gloves
    [0x13d6, 10, 0x0], // studded gorget
    [0x13db, 13, 0x0], // studded chest
    [0x13dc, 19, 0x0], // studded arms
    [0x13ff, 1, 0x0], // katana
  ],
});
