import { look } from '../_giver.ts';

/**
 * Aurvidlem the Artificer, a giver of Stygian Abyss's quests (game/quests/royal-city.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Aurvidlem',
  title: 'the Artificer',
  race: 'gargoyle',
  hue: 0x86de,
  hair: [0x4259, 0x0],
  stats: [100, 100, 25],
  stands: true,
  since: 'sa',
  wears: [
    [0x906, 2, 0x0], // serpent stone staff
    [0x406, 13, 0x51b], // gargish cloth chest
    [0x404, 19, 0x532], // gargish cloth arms
    [0x408, 24, 0x51b], // gargish cloth kilt
  ],
});
