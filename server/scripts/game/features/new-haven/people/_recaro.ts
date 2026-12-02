import { look } from '../../../people/_giver.ts';

/**
 * Recaro The Fencer Instructor, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Recaro',
  title: 'The Fencer Instructor',
  female: false,
  stands: true,
  wears: [
    [0x170f, 3, 0x455], // shoes
    [0x1405, 2, 0x0], // war fork
    [0x13da, 4, 0x455], // studded legs
    [0x13d5, 7, 0x455], // studded gloves
    [0x13d6, 10, 0x455], // studded gorget
    [0x13db, 13, 0x455], // studded chest
    [0x13dc, 19, 0x455], // studded arms
  ],
});
