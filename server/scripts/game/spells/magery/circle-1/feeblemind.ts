import { spell } from '@uojs/server/scripting';
import { curse } from '../_makers.ts';

/** Lowers Intelligence for a time. A spell of the first circle. */
export default spell('Feeblemind', {
  book: 3,
  circle: 1,
  words: 'Rel Wis',
  reagents: ['ginseng', 'nightshade'],
  gesture: 212,
  target: 'harmful',
  cast: curse(['int'], 0x3779, 0x1df),
});
