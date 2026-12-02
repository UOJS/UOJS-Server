import { look } from '../../../people/_giver.ts';

/**
 * Jockles The Swordsmanship Instructor, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Jockles',
  title: 'The Swordsmanship Instructor',
  female: false,
  stands: true,
  wears: [
    [0xf5e, 1, 0x0], // broadsword
    [0x1415, 13, 0x0], // plate chest
    [0x1411, 4, 0x0], // plate legs
    [0x1414, 7, 0x0], // plate gloves
    [0x1410, 19, 0x0], // plate arms
    [0x1413, 10, 0x0], // plate gorget
    [0x1bc4, 2, 0x0], // order shield
  ],
});
