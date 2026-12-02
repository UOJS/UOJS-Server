import { look } from '../../../people/_giver.ts';

/**
 * Fabrizio the master weaponsmith, a giver of Mondain's Legacy's quests (game/features/heritage/quests.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Fabrizio',
  title: 'the master weaponsmith',
  female: false,
  hue: 0x840e,
  hair: [0x203d, 0x1],
  beard: [0x203f, 0x1],
  stats: [100, 100, 25],
  wears: [
    [0x170f, 3, 0x753], // shoes
    [0x1539, 4, 0x59c], // long pants
    [0x153b, 12, 0x8fd], // half apron
    [0x1fa1, 17, 0x58f], // tunic
  ],
});
