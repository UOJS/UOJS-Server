import { look } from '../_giver.ts';

/**
 * Lorekeeper Oolua the keeper of tradition, a giver of Mondain's Legacy's quests (game/quests/sanctuary.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Lorekeeper Oolua',
  title: 'the keeper of tradition',
  female: true,
  race: 'elf',
  hue: 0x853f,
  hair: [0x2fcc, 0x388],
  stats: [100, 100, 25],
  stands: true,
  wears: [
    [0x2fc4, 3, 0x70e], // elven boots
    [0x2d25, 2, 0x0], // wild staff
    [0x2b70, 6, 0x0], // gemmed circlet
    [0x1515, 20, 0x1bb], // cloak
    [0x1516, 24, 0x3], // skirt
    [0x1efd, 5, 0x70a], // fancy shirt
  ],
});
