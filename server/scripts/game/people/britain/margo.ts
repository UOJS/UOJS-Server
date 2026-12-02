import { creature } from '@uojs/server/scripting';
import { look } from '../_giver.ts';

/**
 * Margo the animal trainer, who keeps the Understanding Animals section of the Britain Library: one of the
 * twelve Community Collections (game/features/collections/index.ts), from Mondain's
 * Legacy on, for the library's friends only. Double-clicked, she opens the
 * section's window. Stands where the world's spawns put her.
 */
export default creature(
  'understanding animals',
  look({
    name: 'Margo',
    title: 'the animal trainer',
    female: true,
    hue: 0x8411,
    hair: [0x2045, 0x453],
    stands: true,
    wears: [
      [0x0e89, 2, 0], // a quarter staff
      [0x170b, 3, 0], // boots
      [0x1f7b, 17, 0x651], // a doublet
      [0x1516, 24, 0x4b2], // a skirt
    ],
  }),
);
