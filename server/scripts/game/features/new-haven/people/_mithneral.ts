import { look } from '../../../people/_giver.ts';

/**
 * Mithneral The Evaluating Intelligence Instructor, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Mithneral',
  title: 'The Evaluating Intelligence Instructor',
  female: false,
  stands: true,
  wears: [
    [0x2684, 22, 0x51c], // hooded shroud of shadows
    [0x170d, 3, 0x0], // sandals
  ],
});
