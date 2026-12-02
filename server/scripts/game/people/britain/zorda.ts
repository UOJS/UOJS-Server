import { creature } from '@uojs/server/scripting';
import { look } from '../_giver.ts';

/**
 * Zorda the artist, who keeps the Arts section of the Britain Library: one of the
 * twelve Community Collections (game/features/collections/index.ts), from Mondain's
 * Legacy on, for the library's friends only. Double-clicked, she opens the
 * section's window. Stands where the world's spawns put her.
 */
export default creature(
  'arts section',
  look({
    name: 'Zorda',
    title: 'the artist',
    female: true,
    hue: 0x8405,
    hair: [0x2045, 0x44e],
    stands: true,
    wears: [
      [0x170d, 3, 0x72b], // sandals
      [0x1517, 5, 0x6bb], // a shirt
      [0x153b, 12, 0x8fd], // a half apron
      [0x1516, 24, 0x38b], // a skirt
    ],
  }),
);
