import { look } from '../_giver.ts';

/**
 * Naxatillor The Seer, a giver of Stygian Abyss's quests (game/quests/holy-city.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Naxatillor',
  title: 'The Seer',
  female: false,
  body: 666,
  hair: [0x425b, 0x709],
  stats: [100, 100, 25],
  stands: true,
  since: 'sa',
  wears: [
    [0x406, 13, 'neutral'], // gargish cloth chest
    [0x408, 24, 'neutral'], // gargish cloth kilt
    [0x40a, 4, 'neutral'], // gargish cloth legs
  ],
});
