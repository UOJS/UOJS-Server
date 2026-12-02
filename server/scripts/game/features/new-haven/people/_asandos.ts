import { look } from '../../../people/_giver.ts';

/**
 * Asandos the chef, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Asandos',
  title: 'the chef',
  female: false,
  hue: 0x83ff,
  hair: [0x2044, 0x1],
  stats: [100, 100, 25],
  stands: true,
  wears: [
    [0x170b, 3, 0x901], // boots
    [0x152e, 4, 0x0], // short pants
    [0x1517, 5, 0x0], // shirt
    [0x1715, 6, 0x0], // cap
    [0x153b, 12, 0x28], // half apron
  ],
});
