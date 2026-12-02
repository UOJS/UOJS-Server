import { creature } from '@uojs/server/scripting';
import { look } from '../_giver.ts';

/**
 * Filbert the mage, who keeps the Wizard's Compendium section of the Britain Library: one of the
 * twelve Community Collections (game/features/collections/index.ts), from Mondain's
 * Legacy on, for the library's friends only. Double-clicked, he opens the
 * section's window. Stands where the world's spawns put him.
 */
export default creature(
  'wizards compendium',
  look({
    name: 'Filbert',
    title: 'the mage',
    hue: 0x83f3,
    hair: [0x203c, 0x386],
    beard: [0x203f, 0x386],
    stands: true,
    wears: [
      [0x170f, 3, 0x455], // shoes
      [0x1f03, 22, 0x485], // a robe
    ],
  }),
);
