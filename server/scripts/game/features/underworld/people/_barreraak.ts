import { look } from '../../../people/_giver.ts';

/**
 * Barreraak, a giver of Stygian Abyss's quests (game/features/underworld/quests.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Barreraak',
  body: 334,
  beard: [0x204b, 0x481],
  since: 'sa',
  wears: [
    [0x170b, 3, 0x0], // boots
    [0x1539, 4, 0x6c7], // long pants
    [0x1efd, 5, 0x6bb], // fancy shirt
    [0x1515, 20, 0x59], // cloak
  ],
});
