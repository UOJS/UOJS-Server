import { creature } from '@uojs/server/scripting';
import { look } from '../_giver.ts';

/**
 * Xanthe the musician, who keeps the Songs of Note section of the Britain Library: one of the
 * twelve Community Collections (game/features/collections/index.ts), from Mondain's
 * Legacy on, for the library's friends only. Double-clicked, she opens the
 * section's window. Stands where the world's spawns put her.
 */
export default creature(
  'songs of note',
  look({
    name: 'Xanthe',
    title: 'the musician',
    female: true,
    hue: 0x83f4,
    hair: [0x2049, 0x460],
    stands: true,
    wears: [
      [0x170f, 3, 0x74d], // shoes
      [0x152e, 4, 0x57b], // short pants
      [0x1efd, 5, 0x725], // a fancy shirt
    ],
  }),
);
