import { look } from '../../../people/_giver.ts';

/**
 * Aelorn The Chivalry Instructor, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts)
 * who keeps a shop too (game/people/townsfolk/aelorn.ts): how this
 * giver looks and that it stands where it is.
 */
export default look({
  name: 'Aelorn',
  title: 'The Chivalry Instructor',
  female: false,
  stands: true,
  wears: [
    [0x13b9, 1, 0x0], // viking sword
    [0x1415, 13, 0x0], // plate chest
    [0x1411, 4, 0x0], // plate legs
    [0x1414, 7, 0x0], // plate gloves
    [0x1410, 19, 0x0], // plate arms
    [0x1413, 10, 0x0], // plate gorget
    [0x1bc4, 2, 0x0], // order shield
  ],
});
