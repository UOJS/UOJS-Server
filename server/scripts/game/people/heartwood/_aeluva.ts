import { look } from '../_giver.ts';

/**
 * Aeluva the arcanist, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Aeluva',
  title: 'the arcanist',
  female: true,
  race: 'elf',
  hue: 0x8835,
  hair: [0x2fd0, 0x387],
  stats: [100, 100, 25],
  wears: [
    [0x2fc4, 3, 0x0], // elven boots
    [0x3175, 5, 0x0], // elven shirt
    [0x1516, 24, 0x0], // skirt
    [0x2b6e, 6, 0x0], // circlet
  ],
});
