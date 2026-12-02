import { look } from '../_giver.ts';

/**
 * Leon the alchemist, a giver of Mondain's Legacy's quests (game/quests/britannia.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Leon',
  title: 'the alchemist',
  female: false,
  hue: 0x83eb,
  hair: [0x203c, 0x454],
  beard: [0x204c, 0x454],
  stats: [100, 100, 25],
  wears: [
    [0x170f, 3, 0x901], // shoes
    [0x1f03, 22, 0x657], // robe
  ],
});
