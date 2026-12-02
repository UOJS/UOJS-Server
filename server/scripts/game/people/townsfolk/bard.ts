import { creature } from '@uojs/server/scripting';
import { townsperson } from '../_townsperson.ts';

/**
 * The bard: sells and buys a bard's instruments, each by its graphic: drums,
 * a tambourine, a lap harp and a lute, ten of each; and buys a standing harp.
 */
export default creature(
  'bard',
  townsperson('the bard', 0, {
    sells: [
      { item: 0x0e9c, price: 21, stock: 10, buys: 10 }, // drums
      { item: 0x0e9d, price: 21, stock: 10, buys: 10 }, // tambourine
      { item: 0x0eb2, price: 21, stock: 10, buys: 10 }, // lap harp
      { item: 0x0eb3, price: 21, stock: 10, buys: 10 }, // lute
    ],
    alsoBuysGraphics: [
      { graphic: 0x0eb1, price: 10 }, // standing harp
    ],
  }),
);
