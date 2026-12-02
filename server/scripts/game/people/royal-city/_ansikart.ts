import { look } from '../_giver.ts';

/**
 * Ansikart the Artificer, a giver of Stygian Abyss's quests (game/quests/royal-city.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Ansikart',
  title: 'the Artificer',
  race: 'gargoyle',
  hue: 0x86df,
  hair: [0x425d, 0x321],
  stats: [100, 100, 25],
  stands: true,
  since: 'sa',
  wears: [
    [0x906, 2, 0x0], // serpent stone staff
    [0x406, 13, 0x594], // gargish cloth chest
    [0x404, 19, 0x5a5], // gargish cloth arms
    [0x408, 24, 0x5a3], // gargish cloth kilt
  ],
});
