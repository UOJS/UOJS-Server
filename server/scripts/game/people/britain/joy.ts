import { creature } from '@uojs/server/scripting';
import { look } from '../_giver.ts';

/**
 * Joy the treasure hunter, who keeps the Past Treasures section of the Britain Library: one of the
 * twelve Community Collections (game/features/collections/index.ts), from Mondain's
 * Legacy on, for the library's friends only. Double-clicked, he opens the
 * section's window. Stands where the world's spawns put him.
 */
export default creature(
  'past treasures',
  look({
    name: 'Joy',
    title: 'the treasure hunter',
    hue: 0x83f9,
    hair: [0x2049, 0x45b],
    beard: [0x2041, 0x45b],
    stands: true,
    wears: [
      [0x0f61, 1, 0], // a longsword
      [0x1711, 3, 0], // thigh boots
      [0x1efd, 5, 0x584], // a fancy shirt
      [0x1539, 4, 0x73b], // long pants
      [0x1541, 17, 0x5e6], // a body sash
      [0x1515, 20, 0x597], // a cloak
    ],
  }),
);
