import { look } from '../../../people/_giver.ts';

/**
 * Andric the archer trainer, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Andric',
  title: 'the archer trainer',
  female: false,
  hue: 0x8407,
  hair: [0x2049, 0x6ce],
  stats: [100, 100, 25],
  stands: true,
  wears: [
    [0x170b, 3, 0x1bb], // boots
    [0x13cb, 4, 0x6c8], // leather legs
    [0x13c6, 7, 0x1bb], // leather gloves
    [0x13cc, 13, 0x1bb], // leather chest
    [0x13cd, 19, 0x4c7], // leather arms
    [0x26c2, 2, 0x5dd], // composite bow
  ],
});
