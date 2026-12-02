import { creature } from '@uojs/server/scripting';
import { look } from '../_giver.ts';

/**
 * Talbart the warrior, who keeps the Mace and Blade section of the Britain Library: one of the
 * twelve Community Collections (game/features/collections/index.ts), from Mondain's
 * Legacy on, for the library's friends only. Double-clicked, he opens the
 * section's window. Stands where the world's spawns put him.
 */
export default creature(
  'mace and blade',
  look({
    name: 'Talbart',
    title: 'the warrior',
    hue: 0x83ed,
    stands: true,
    wears: [
      [0x0f4b, 2, 0], // a double axe
      [0x1411, 4, 0], // plate legs
      [0x1408, 6, 0], // a close helm
      [0x1414, 7, 0], // plate gloves
      [0x13d6, 10, 0], // a studded gorget
      [0x1415, 13, 0], // a plate chest
      [0x1410, 19, 0], // plate arms
      [0x1541, 17, 0x75d], // a body sash
    ],
  }),
);
