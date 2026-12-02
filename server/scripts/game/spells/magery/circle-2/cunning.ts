import { spell } from '@uojs/server/scripting';
import { bless } from '../_makers.ts';

/** Raises Intelligence for a time. A spell of the second circle. */
export default spell('Cunning', {
  book: 10,
  circle: 2,
  words: 'Uus Wis',
  reagents: ['mandrake root', 'nightshade'],
  gesture: 212,
  target: 'helpful',
  cast: bless(['int'], 0x375a, 0x1eb),
});
