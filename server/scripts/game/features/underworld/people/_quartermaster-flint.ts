import { look } from '../../../people/_giver.ts';

/**
 * Quartermaster Flint, a giver of Stygian Abyss's quests (game/features/underworld/quests.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Quartermaster Flint',
  female: false,
  hue: 0x8418,
  hair: [0x2046, 0x466],
  stats: [100, 100, 25],
  since: 'sa',
  wears: [
    [0x170f, 3, 0x743], // shoes
    [0x1539, 4, 0x0], // long pants
    [0x1efd, 5, 0x0], // fancy shirt
  ],
});
