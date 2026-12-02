import { look } from '../_giver.ts';

/**
 * Lorekeeper Broolol the keeper of tradition, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Lorekeeper Broolol',
  title: 'the keeper of tradition',
  female: false,
  race: 'elf',
  hue: 0x851d,
  hair: [0x2fcf, 0x323],
  stats: [100, 100, 25],
  wears: [
    [0x2fc4, 3, 0x71b], // elven boots
    [0x2fb9, 22, 0x1c], // male elven robe
    [0x2d25, 2, 0x0], // wild staff
  ],
});
