import { spell } from '@uojs/server/scripting';
import { curse } from '../_makers.ts';

/** Lowers Strength for a time. A spell of the first circle. */
export default spell('Weaken', {
  book: 8,
  circle: 1,
  words: 'Des Mani',
  reagents: ['garlic', 'nightshade'],
  gesture: 212,
  target: 'harmful',
  cast: curse(['str'], 0x3779, 0x1df),
});
