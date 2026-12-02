import { look } from '../_giver.ts';

/**
 * Master Gnosos the necromancer, a giver of Mondain's Legacy's quests (game/quests/malas.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Master Gnosos',
  title: 'the necromancer',
  female: false,
  hue: 0x83e8,
  hair: [0x203b, 'hair'],
  beard: [0x2040, 'hair'],
  stats: [100, 100, 25],
  wears: [
    [0x170f, 3, 0x485], // shoes
    [0x1f03, 22, 0x497], // robe
  ],
});
