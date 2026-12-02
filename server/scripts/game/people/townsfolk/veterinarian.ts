import { creature } from '@uojs/server/scripting';
import { townsperson, ware } from '../_townsperson.ts';

/**
 * The vet: sells bandages, by their graphic, and a pack horse, a pack llama,
 * a dog and a cat, each made beside the buyer as their pet and shown in the
 * shop by its figurine. From Stygian Abyss on raises the ghosts of bonded
 * pets for a fee (game/creatures/veterinarians.ts).
 */
export default creature(
  'veterinarian',
  townsperson('the vet', 0, {
    sells: [
      { item: 0x0e21, price: 6, stock: 20, buys: 1 }, // bandage
      { ...ware('pack horse', 616, undefined, 10), shows: 0x2126 },
      { ...ware('pack llama', 523, undefined, 10), shows: 0x2127 },
      { ...ware('dog', 158, undefined, 10), shows: 0x2588 },
      { ...ware('cat', 131, undefined, 10), shows: 0x211b },
    ],
  }),
);
