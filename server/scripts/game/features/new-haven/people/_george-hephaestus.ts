import { look } from '../../../people/_giver.ts';

/**
 * George Hephaestus The Blacksmith Instructor, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts)
 * who keeps a shop too (game/people/townsfolk/george-hephaestus.ts): how this
 * giver looks and that it stands where it is.
 */
export default look({
  name: 'George Hephaestus',
  title: 'The Blacksmith Instructor',
  female: false,
  stands: true,
  wears: [
    [0x170b, 3, 0x973], // boots
    [0x1539, 4, 0x0], // long pants
    [0x140c, 6, 0x0], // bascinet
    [0x153d, 17, 0x8ab], // full apron
    [0x13e3, 1, 0x8ab], // smith hammer
  ],
});
