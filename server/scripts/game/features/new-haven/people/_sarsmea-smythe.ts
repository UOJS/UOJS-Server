import { look } from '../../../people/_giver.ts';

/**
 * Sarsmea Smythe The Focus Instructor, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Sarsmea Smythe',
  title: 'The Focus Instructor',
  female: true,
  stands: true,
  wears: [
    [0x13cb, 4, 0x0], // leather legs
    [0x1711, 3, 0x0], // thigh boots
    [0x1c06, 13, 0x0], // female leather chest
    [0x13d5, 7, 0x0], // studded gloves
    [0x2790, 12, 0x0], // leather ninja belt
    [0x13d6, 10, 0x0], // studded gorget
    [0x2781, 6, 0x0], // light plate jingasa
  ],
});
