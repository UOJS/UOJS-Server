import { look } from '../../../people/_giver.ts';

/**
 * Hargrove the lumberjack, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Hargrove',
  title: 'the lumberjack',
  female: false,
  hue: 0x83ff,
  hair: [0x203c, 0x0],
  stats: [100, 100, 25],
  stands: true,
  wears: [
    [0xf47, 2, 0x0], // battle axe
    [0x170b, 3, 0x901], // boots
    [0x13da, 4, 0x0], // studded legs
    [0x1517, 5, 0x288], // shirt
    [0x1540, 6, 0x20], // bandana
    [0x1414, 7, 0x21e], // plate gloves
  ],
});
