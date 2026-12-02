import { creature } from '@uojs/server/scripting';
import { look } from '../_giver.ts';

/**
 * Enrico the thief, who keeps the Skeleton Key section of the Britain Library: one of the
 * twelve Community Collections (game/features/collections/index.ts), from Mondain's
 * Legacy on, for the library's friends only. Double-clicked, he opens the
 * section's window. Stands where the world's spawns put him.
 */
export default creature(
  'skeleton key',
  look({
    name: 'Enrico',
    title: 'the thief',
    hue: 0x83fa,
    hair: [0x2045, 0x46c],
    beard: [0x204c, 0x46c],
    stands: true,
    wears: [
      [0x0f52, 1, 0], // a dagger
      [0x170d, 3, 0], // sandals
      [0x1efd, 5, 0x6cc], // a fancy shirt
      [0x1539, 4, 0x5e8], // long pants
    ],
  }),
);
