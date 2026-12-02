import { look } from '../_giver.ts';

/**
 * Percolem the Hunter, a giver of Stygian Abyss's quests (game/quests/royal-city.ts): how
 * this giver looks and that it stands where it is. A human among the gargoyles, in boots, a
 * shirt and short pants of one green, with a composite bow in hand.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Percolem',
  title: 'the Hunter',
  female: false,
  hue: 0x840c,
  hair: [0x203c, 0x3b3],
  stats: [100, 100, 25],
  stands: true,
  since: 'sa',
  wears: [
    [0x170b, 3, 0x0], // boots
    [0x1517, 5, 0x59c], // shirt
    [0x152e, 4, 0x59c], // short pants
    [0x26c2, 2, 0x0], // composite bow
  ],
});
