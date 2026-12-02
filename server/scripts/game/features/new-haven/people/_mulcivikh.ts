import { look } from '../../../people/_giver.ts';

/**
 * Mulcivikh The Necromancy Instructor, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts)
 * who keeps a shop too (game/people/townsfolk/mulcivikh.ts): how this
 * giver looks and that it stands where it is.
 */
export default look({
  name: 'Mulcivikh',
  title: 'The Necromancy Instructor',
  female: false,
  stands: true,
  wears: [
    [0x170d, 3, 0x8fd], // sandals
    [0x1451, 6, 0x0], // bone helm
    [0x13cb, 4, 0x2c3], // leather legs
    [0x13c6, 7, 0x2c3], // leather gloves
    [0x13c7, 10, 0x2c3], // leather gorget
    [0x13cc, 13, 0x2c3], // leather chest
    [0x13cd, 19, 0x2c3], // leather arms
  ],
});
