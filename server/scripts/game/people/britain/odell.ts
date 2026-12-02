import { creature } from '@uojs/server/scripting';
import { look } from '../_giver.ts';

/**
 * Odell the necromancer, who keeps the Oil and Oubliette section of the Britain Library: one of the
 * twelve Community Collections (game/features/collections/index.ts), from Mondain's
 * Legacy on, for the library's friends only. Double-clicked, he opens the
 * section's window. Stands where the world's spawns put him.
 */
export default creature(
  'oil and oubliette',
  look({
    name: 'Odell',
    title: 'the necromancer',
    hue: 0x83f3,
    hair: [0x203c, 'hair'],
    beard: [0x2040, 'hair'],
    stands: true,
    wears: [
      [0x0df0, 2, 0], // a black staff
      [0x170d, 3, 0x485], // sandals
      [0x1718, 6, 0x901], // a wizard's hat
      [0x1f03, 22, 0x455], // a robe
    ],
  }),
);
