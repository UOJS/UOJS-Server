import { look } from '../_giver.ts';

/**
 * Emilio the tortured artist, a giver of Mondain's Legacy's quests (game/quests/britannia.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Emilio',
  title: 'the tortured artist',
  female: false,
  hue: 0x83eb,
  hair: [0x2048, 0x470],
  beard: [0x204c, 0x470],
  stats: [100, 100, 25],
  wears: [
    [0x170d, 3, 0x721], // sandals
    [0x1539, 4, 0x51b], // long pants
    [0x1efd, 5, 0x517], // fancy shirt
    [0x1713, 6, 0x584], // floppy hat
    [0x1541, 17, 0x13], // body sash
  ],
});
