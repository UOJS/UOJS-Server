import { look } from '../../../people/_giver.ts';

/**
 * Gervis the blacksmith trainer, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Gervis',
  title: 'the blacksmith trainer',
  female: false,
  hue: 0x83f5,
  hair: [0x203b, 0x5ec],
  stats: [100, 100, 25],
  stands: true,
  wears: [
    [0x13e3, 1, 0x0], // smith hammer
    [0x170b, 3, 0x3b2], // boots
    [0x152e, 4, 0x1bb], // short pants
    [0x1517, 5, 0x71f], // shirt
    [0x153d, 17, 0x3b2], // full apron
    [0x13c6, 7, 0x3b2], // leather gloves
  ],
});
