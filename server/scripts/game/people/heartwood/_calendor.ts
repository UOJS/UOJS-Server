import { look } from '../_giver.ts';

/**
 * Lorekeeper Calendor the keeper of tradition, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Lorekeeper Calendor',
  title: 'the keeper of tradition',
  female: true,
  race: 'elf',
  hue: 0x847e,
  hair: [0x2fd0, 0x1f2],
  stats: [100, 100, 25],
  wears: [
    [0x2fc4, 3, 0x65a], // elven boots
    [0x3175, 5, 0x728], // elven shirt
    [0x1537, 24, 0x1bb], // kilt
    [0x2b6f, 6, 0x0], // royal circlet
  ],
});
