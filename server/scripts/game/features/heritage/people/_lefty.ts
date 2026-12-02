import { look } from '../../../people/_giver.ts';

/**
 * Lefty the ticket seller, a giver of Mondain's Legacy's quests (game/features/heritage/quests.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Lefty',
  title: 'the ticket seller',
  female: false,
  hue: 0x83f4,
  hair: [0x203b, 0x470],
  stats: [100, 100, 25],
  stands: true,
  wears: [
    [0x1711, 3, 0x901], // thigh boots
    [0x1539, 4, 0x70d], // long pants
    [0x1fa1, 17, 0x30], // tunic
    [0x1515, 20, 0x30], // cloak
  ],
});
