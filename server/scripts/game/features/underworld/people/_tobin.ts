import { look } from '../../../people/_giver.ts';

/**
 * Fiddling Tobin the Tinkerer, a giver of Stygian Abyss's quests (game/features/underworld/quests.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Fiddling Tobin',
  title: 'the Tinkerer',
  female: false,
  hue: 0x8418,
  hair: [0x2046, 0x466],
  stats: [100, 100, 25],
  since: 'sa',
  wears: [
    [0x170f, 3, 0x743], // shoes
    [0x1517, 5, 0x743], // shirt
    [0x152e, 4, 0x485], // short pants
  ],
});
