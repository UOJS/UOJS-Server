import { look } from '../_giver.ts';

/**
 * Ben the apprentice necromancer, a giver of Mondain's Legacy's quests (game/quests/britannia.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Ben',
  title: 'the apprentice necromancer',
  female: false,
  hue: 0x83fd,
  hair: [0x2048, 0x463],
  beard: [0x204c, 0x463],
  stats: [100, 100, 25],
  wears: [
    [0x170f, 3, 0x901], // shoes
    [0x1539, 4, 0x1bb], // long pants
    [0x1efd, 5, 0x756], // fancy shirt
  ],
});
