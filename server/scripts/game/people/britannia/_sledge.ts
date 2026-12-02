import { look } from '../_giver.ts';

/**
 * Sledge The Versatile, a giver of Mondain's Legacy's quests (game/quests/britannia.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Sledge',
  title: 'The Versatile',
  female: false,
  wears: [
    [0x2fc4, 3, 0x736], // elven boots
    [0x1539, 4, 0x521], // long pants
    [0x1fa1, 17, 0x71e], // tunic
    [0x1515, 20, 0x59], // cloak
  ],
});
