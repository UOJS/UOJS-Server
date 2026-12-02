import { look } from '../../../people/_giver.ts';

/**
 * Mugg the miner, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Mugg',
  title: 'the miner',
  female: false,
  hue: 0x840a,
  hair: [0x2047, 0x0],
  stats: [100, 100, 25],
  stands: true,
  wears: [
    [0xe86, 2, 0x0], // pickaxe
    [0x170b, 3, 0x901], // boots
    [0x152e, 4, 0x3b2], // short pants
    [0x1517, 5, 0x22b], // shirt
    [0x1544, 6, 0x177], // skull cap
    [0x153b, 12, 0x5f1], // half apron
    [0x1414, 7, 0x21e], // plate gloves
  ],
});
