import { look } from '../../../people/_giver.ts';

/**
 * Nibbet the tinker, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Nibbet',
  title: 'the tinker',
  female: false,
  hue: 0x840c,
  hair: [0x2044, 0x1],
  stats: [100, 100, 25],
  stands: true,
  wears: [
    [0x170b, 3, 0x591], // boots
    [0x152e, 4, 0xf8], // short pants
    [0x1517, 5, 0x2d], // shirt
    [0x153d, 17, 0x288], // full apron
    [0x1414, 7, 0x21e], // plate gloves
  ],
});
