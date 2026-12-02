import { creature } from '@uojs/server/scripting';
import { look } from '../_giver.ts';

/**
 * Arabella the samurai, who keeps the Folded Steel section of the Britain Library: one of the
 * twelve Community Collections (game/features/collections/index.ts), from Mondain's
 * Legacy on, for the library's friends only. Double-clicked, she opens the
 * section's window. Stands where the world's spawns put her.
 */
export default creature(
  'folded steel',
  look({
    name: 'Arabella',
    title: 'the samurai',
    female: true,
    hue: 0x83ea,
    hair: [0x2048, 0x476],
    stands: true,
    wears: [
      [0x27a2, 2, 0], // a no-dachi
      [0x2796, 3, 0x589], // samurai tabi
      [0x2786, 4, 0], // leather suneate
      [0x2776, 6, 0], // a leather jingasa
      [0x27c6, 13, 0], // a leather do
      [0x277e, 19, 0], // leather hiro sode
    ],
  }),
);
