import { look } from '../../../people/_giver.ts';

/**
 * Churchill The Mace Fighting Instructor, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts): how
 * this giver looks and that it stands where it is.
 * Not read from the original: InitBody: Direction = Direction.South.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Churchill',
  title: 'The Mace Fighting Instructor',
  female: false,
  stands: true,
  wears: [
    [0x1bc4, 2, 0x0], // order shield
    [0x1407, 1, 0x0], // war mace
    [0x1411, 4, 0x966], // plate legs
    [0x1414, 7, 0x966], // plate gloves
    [0x1413, 10, 0x966], // plate gorget
    [0x1415, 13, 0x966], // plate chest
    [0x1410, 19, 0x966], // plate arms
  ],
});
