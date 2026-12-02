import { look } from '../_giver.ts';

/**
 * Elder Acob the wise, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Elder Acob',
  title: 'the wise',
  female: false,
  race: 'elf',
  hue: 0x8389,
  hair: [0x2fcf, 0x389],
  stats: [100, 100, 25],
  wears: [
    [0x2fc4, 3, 0x73d], // elven boots
    [0x2b78, 4, 0x0], // hide pants
    [0x3175, 5, 0x71], // elven shirt
  ],
});
