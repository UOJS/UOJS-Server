import { look } from '../../../people/_giver.ts';

/**
 * Kaelynna The Magery Instructor, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts)
 * who keeps a shop too (game/people/townsfolk/kaelynna.ts): how this
 * giver looks and that it stands where it is.
 */
export default look({
  name: 'Kaelynna',
  title: 'The Magery Instructor',
  female: true,
  stands: true,
  wears: [
    [0x1f03, 22, 0x592], // robe
    [0x170d, 3, 0x0], // sandals
  ],
});
