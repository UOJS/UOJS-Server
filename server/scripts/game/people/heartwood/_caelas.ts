import { look } from '../_giver.ts';

/**
 * Elder Caelas the wise, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Elder Caelas',
  title: 'the wise',
  female: false,
  race: 'elf',
  hue: 0x8381,
  hair: [0x2fc0, 0x2c8],
  stats: [100, 100, 25],
  wears: [
    [0x2fc4, 3, 0x1bb], // elven boots
    [0x1515, 20, 0x71b], // cloak
    [0x2b6f, 6, 0x0], // royal circlet
  ],
});
