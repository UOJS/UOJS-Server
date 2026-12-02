import { look } from '../../../people/_giver.ts';

/**
 * Vernix, a giver of Stygian Abyss's quests (game/features/underworld/quests.ts): how
 * this giver looks and that it stands where it is.
 * Not read from the original: InitBody: Direction = Direction.East.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Vernix',
  female: false,
  body: 723,
  stats: [100, 100, 25],
  stands: true,
  since: 'sa',
});
