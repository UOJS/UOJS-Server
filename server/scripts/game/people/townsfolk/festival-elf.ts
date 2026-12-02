import { creature } from '@uojs/server/scripting';
import { townsperson } from '../_townsperson.ts';

/**
 * The elf of the Artisan Festival, from Time of Legends' Publish 95: who
 * stands by the city's holiday tree while the festival is there, takes the
 * bulk order deeds players finish for it, and minds Santa's Gift Bag after
 * (game/features/artisan-festival/index.ts places one by the tree and takes it away
 * again). An elf, dressed for the season: a red fancy shirt and floppy hat,
 * green long pants and body sash, boots and gloves, a lantern in hand.
 */
export default creature(
  'festival elf',
  townsperson('the elf', 0, {
    bodies: [605, 606],
    since: 'tol',
    wears: [
      [0x1efd, 5, 0x26], // a fancy shirt
      [0x1539, 4, 0x48], // long pants
      [0x1541, 17, 0x48], // a body sash
      [0x0a25, 2, 0x48], // a lantern
      [0x170b, 3, 0], // boots
      [0x1713, 6, 0x26], // a floppy hat
      [0x13c6, 7, 0x47e], // leather gloves
    ],
  }),
);
