import { creature } from '@uojs/server/scripting';
import { look } from '../_giver.ts';

/**
 * Corey the paladin, who keeps the Light and Might section of the Britain Library: one of the
 * twelve Community Collections (game/features/collections/index.ts), from Mondain's
 * Legacy on, for the library's friends only. Double-clicked, he opens the
 * section's window. Stands where the world's spawns put him.
 */
export default creature(
  'light and might',
  look({
    name: 'Corey',
    title: 'the paladin',
    hue: 0x8405,
    stands: true,
    wears: [
      [0x143e, 2, 0], // a halberd
      [0x1515, 20, 0x4e6], // a cloak
      [0x1411, 4, 0x8a6], // plate legs
      [0x1410, 19, 0x8a6], // plate arms
      [0x1415, 13, 0x8a6], // a plate chest
      [0x1414, 7, 0x8a6], // plate gloves
      [0x1412, 6, 0x8a6], // a plate helm
      [0x1413, 10, 0x8a6], // a plate gorget
    ],
  }),
);
