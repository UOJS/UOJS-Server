import { creature } from '@uojs/server/scripting';
import { look } from '../_giver.ts';

/**
 * Bonnie the master of trades, who keeps the Trades section of the Britain Library: one of the
 * twelve Community Collections (game/features/collections/index.ts), from Mondain's
 * Legacy on, for the library's friends only. Double-clicked, she opens the
 * section's window. Stands where the world's spawns put her.
 */
export default creature(
  'trades',
  look({
    name: 'Bonnie',
    title: 'the master of trades',
    female: true,
    hue: 0x83ed,
    hair: [0x203b, 0x479],
    stands: true,
    wears: [
      [0x170b, 3, 0], // boots
      [0x153b, 12, 0x65f], // a half apron
      [0x1f7b, 17, 0x3b3], // a doublet
      [0x1537, 24, 0x724], // a kilt
      [0x27c6, 13, 0], // a leather do
      [0x277e, 19, 0], // leather hiro sode
    ],
  }),
);
