import { look } from '../_giver.ts';

/**
 * Lorekeeper Nillaen the keeper of tradition, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Lorekeeper Nillaen',
  title: 'the keeper of tradition',
  female: true,
  race: 'elf',
  hue: 0x8367,
  hair: [0x2fcf, 0x26b],
  stats: [100, 100, 25],
  wears: [
    [0x170f, 3, 0x1bb], // shoes
    [0x1539, 4, 0x1fb], // long pants
    [0x3175, 5, 0x0], // elven shirt
    [0x2b70, 6, 0x0], // gemmed circlet
    [0x1541, 17, 0x25], // body sash
    [0xdf0, 2, 0x0], // black staff
  ],
});
