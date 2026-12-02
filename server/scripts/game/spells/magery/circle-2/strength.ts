import { spell } from '@uojs/server/scripting';
import { bless } from '../_makers.ts';

/** Raises Strength for a time. A spell of the second circle. */
export default spell('Strength', {
  book: 16,
  circle: 2,
  words: 'Uus Mani',
  reagents: ['mandrake root', 'nightshade'],
  gesture: 212,
  target: 'helpful',
  cast: bless(['str'], 0x375a, 0x1ee),
});
