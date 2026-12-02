import { look } from '../_giver.ts';

/**
 * Kia the student, a giver of Mondain's Legacy's quests (game/quests/malas.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Kia',
  title: 'the student',
  female: true,
  hue: 0x8418,
  hair: [0x2046, 0x466],
  stats: [100, 100, 25],
  wears: [
    [0x170f, 3, 0x743], // shoes
    [0x1f03, 22, 0x485], // robe
  ],
});
