import { look } from '../../../people/_giver.ts';

/**
 * Morganna The Spirit Speak Instructor, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts)
 * who keeps a shop too (game/people/townsfolk/morganna.ts): how this
 * giver looks and that it stands where it is.
 */
export default look({
  name: 'Morganna',
  title: 'The Spirit Speak Instructor',
  female: true,
  stands: true,
  wears: [
    [0x1f03, 22, 0x47d], // robe
    [0x1544, 6, 0x455], // skull cap
    [0x170d, 3, 0x0], // sandals
  ],
});
