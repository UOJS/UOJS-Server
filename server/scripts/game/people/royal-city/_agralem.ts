import { look } from '../_giver.ts';

/**
 * Agralem the Bladeweaver, a giver of Stygian Abyss's quests (game/quests/royal-city.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Agralem',
  title: 'the Bladeweaver',
  race: 'gargoyle',
  hue: 0x86e8,
  hair: [0x425d, 0x31d],
  stats: [100, 100, 25],
  stands: true,
  since: 'sa',
  wears: [
    [0x901, 1, 0x0], // cyclone
    [0x311, 24, 0x901], // gargish leather kilt
    [0x304, 13, 0x901], // gargish leather chest
    [0x302, 19, 0x901], // gargish leather arms
  ],
});
