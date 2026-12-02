import { look } from '../../../people/_giver.ts';

/**
 * Jacob Waltzt The Miner Instructor, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Jacob Waltzt',
  title: 'The Miner Instructor',
  female: false,
  stands: true,
  wears: [
    [0xe86, 2, 0x0], // pickaxe
    [0x170b, 3, 0x0], // boots
    [0x152e, 4, 0x370], // short pants
    [0x1517, 5, 0x966], // shirt
    [0x1714, 6, 0x966], // wide brim hat
    [0x153b, 12, 0x1bb], // half apron
  ],
});
