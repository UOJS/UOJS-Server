import { look } from '../../../people/_giver.ts';

/**
 * Lyle the mage, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Lyle',
  title: 'the mage',
  female: false,
  hue: 0x83f7,
  hair: [0x204a, 0x459],
  stats: [100, 100, 25],
  stands: true,
  wears: [
    [0x1711, 3, 0x0], // thigh boots
    [0x1f03, 22, 0x2fd], // robe
  ],
});
