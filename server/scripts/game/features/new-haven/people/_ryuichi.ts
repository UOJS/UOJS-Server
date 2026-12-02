import { look } from '../../../people/_giver.ts';

/**
 * Ryuichi The Ninjitsu Instructor, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts)
 * who keeps a shop too (game/people/townsfolk/ryuichi.ts): how this
 * giver looks and that it stands where it is.
 */
export default look({
  name: 'Ryuichi',
  title: 'The Ninjitsu Instructor',
  female: false,
  stands: true,
  wears: [
    [0x2796, 3, 0x0], // samurai tabi
    [0x2791, 4, 0x0], // leather ninja pants
    [0x278e, 6, 0x0], // leather ninja hood
    [0x2790, 12, 0x0], // leather ninja belt
    [0x2792, 7, 0x0], // leather ninja mitts
    [0x2793, 13, 0x0], // leather ninja jacket
  ],
});
