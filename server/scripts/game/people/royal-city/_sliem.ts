import { look } from '../_giver.ts';

/**
 * Sliem the Fence, a giver of Stygian Abyss's quests (game/quests/royal-city.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Sliem',
  title: 'the Fence',
  female: false,
  race: 'gargoyle',
  body: 666,
  hair: [0x425b, 0x709],
  stats: [100, 100, 25],
  since: 'sa',
  wears: [
    [0x406, 13, 'neutral'], // gargish cloth chest
    [0x408, 24, 'neutral'], // gargish cloth kilt
    [0x40a, 4, 'neutral'], // gargish cloth legs
  ],
});
