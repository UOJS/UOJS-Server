import { look } from '../_giver.ts';

/**
 * Evan the beggar, a giver of Mondain's Legacy's quests (game/quests/britannia.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Evan',
  title: 'the beggar',
  female: false,
  hue: 0x841b,
  hair: [0x204a, 0x451],
  beard: [0x203f, 0x451],
  stats: [100, 100, 25],
  wears: [
    [0x170f, 3, 0x737], // shoes
    [0x152e, 4, 0x74c], // short pants
    [0x1efd, 5, 0x535], // fancy shirt
  ],
});
