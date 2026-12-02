import { look } from '../../../people/_giver.ts';

/**
 * Hamato The Bushido Instructor, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts)
 * who keeps a shop too (game/people/townsfolk/hamato.ts): how this
 * giver looks and that it stands where it is.
 */
export default look({
  name: 'Hamato',
  title: 'The Bushido Instructor',
  female: false,
  stands: true,
  wears: [
    [0x27a2, 2, 0x0], // no dachi
    [0x2797, 3, 0x0], // ninja tabi
    [0x2788, 4, 0x0], // plate suneate
    [0x2781, 6, 0x0], // light plate jingasa
    [0x27c6, 13, 0x0], // leather do
    [0x277e, 19, 0x0], // leather hiro sode
  ],
});
