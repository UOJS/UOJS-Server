import { look } from '../_giver.ts';

/**
 * Andros the blacksmith, a giver of Mondain's Legacy's quests (game/quests/britannia.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Andros',
  title: 'the blacksmith',
  female: false,
  hue: 0x8409,
  hair: [0x2049, 0x45e],
  beard: [0x2041, 0x45e],
  stats: [100, 100, 25],
  wears: [
    [0x170b, 3, 0x901], // boots
    [0x1539, 4, 0x1bb], // long pants
    [0x1efd, 5, 0x60b], // fancy shirt
    [0x153d, 17, 0x901], // full apron
    [0x13e3, 1, 0x0], // smith hammer
  ],
});
