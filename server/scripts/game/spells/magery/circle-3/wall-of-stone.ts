import { spell } from '@uojs/server/scripting';
import { field } from '../_makers.ts';

/** A wall across the spot, for a while. A spell of the third circle. */
export default spell('Wall of Stone', {
  book: 24,
  circle: 3,
  words: 'In Sanct Ylem',
  reagents: ['bloodmoss', 'garlic'],
  gesture: 227,
  target: 'spot',
  notInTown: true,
  cast: field('wall'),
});
