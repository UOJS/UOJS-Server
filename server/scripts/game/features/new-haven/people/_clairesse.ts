import { look } from '../../../people/_giver.ts';

/**
 * Clairesse the servant, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Clairesse',
  title: 'the servant',
  female: true,
  hue: 0x840b,
  hair: [0x203d, 0x458],
  stats: [100, 100, 25],
  stands: true,
  wears: [
    [0x1f01, 22, 0x3c9], // plain dress
    [0x170f, 3, 0x740], // shoes
  ],
});
