import { look } from '../../../people/_giver.ts';

/**
 * Tyl Ariadne The Parrying Instructor, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Tyl Ariadne',
  title: 'The Parrying Instructor',
  female: false,
  race: 'elf',
  stands: true,
  wears: [
    [0x2fc4, 3, 0x96d], // elven boots
    [0x13da, 4, 0x96d], // studded legs
    [0x13d5, 7, 0x96d], // studded gloves
    [0x13d6, 10, 0x96d], // studded gorget
    [0x13db, 13, 0x96d], // studded chest
    [0x13dc, 19, 0x96d], // studded arms
    [0x2d24, 1, 0x96d], // diamond mace
  ],
});
