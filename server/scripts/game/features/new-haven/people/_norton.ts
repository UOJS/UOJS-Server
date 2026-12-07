import { look } from '../../../people/_giver.ts';

/**
 * Norton the fisher, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts): how
 * this giver looks and that it stands where it is.
 *
 * Generated from the game's quest data as a starting point: once here it is
 * the game's own, and generating the quests again leaves it as it is.
 */
export default look({
  name: 'Norton',
  title: 'the fisher',
  female: false,
  hue: 0x83f8,
  hair: [0x203b, 0x472],
  stats: [100, 100, 25],
  stands: true,
  wears: [
    [0x1711, 3, 0x0], // thigh boots
    [0x1517, 5, 0x11d], // shirt
    [0x1539, 4, 0x6c2], // long pants
  ],
});
