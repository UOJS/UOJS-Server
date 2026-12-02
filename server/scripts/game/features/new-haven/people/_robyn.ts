import { look } from '../../../people/_giver.ts';

/**
 * Robyn The Archer Instructor, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts)
 * who keeps a shop too (game/people/townsfolk/robyn.ts): how this
 * giver looks and that it stands where it is.
 */
export default look({
  name: 'Robyn',
  title: 'The Archer Instructor',
  female: true,
  stands: true,
  wears: [
    [0x170b, 3, 0x592], // boots
    [0x1515, 20, 0x592], // cloak
    [0x1540, 6, 0x592], // bandana
    [0x26c2, 2, 0x0], // composite bow
    [0x13da, 4, 0x592], // studded legs
    [0x13d5, 7, 0x592], // studded gloves
    [0x13d6, 10, 0x592], // studded gorget
    [0x13db, 13, 0x592], // studded chest
    [0x13dc, 19, 0x592], // studded arms
  ],
});
