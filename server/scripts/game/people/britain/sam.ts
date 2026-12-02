import { creature } from '@uojs/server/scripting';
import { look } from '../_giver.ts';

/**
 * Sam the fisher, who keeps the Britannia's Waters section of the Britain Library: one of the
 * twelve Community Collections (game/features/collections/index.ts), from Mondain's
 * Legacy on, for the library's friends only. Double-clicked, he opens the
 * section's window. The world's spawns leave Sam out: staff place him with
 * the collections (POST /api/world/collections, `[collections place`).
 */
export default creature(
  'britannia waters',
  look({
    name: 'Sam',
    title: 'the fisher',
    hue: 0x8402,
    hair: [0x2044, 0x46b],
    beard: [0x203f, 0x46b],
    stands: true,
    wears: [
      [0x0dc0, 1, 0], // a fishing pole
      [0x170f, 3, 0x71f], // shoes
      [0x1f7b, 17, 0x52e], // a doublet
      [0x1539, 4, 0x656], // long pants
    ],
  }),
);
