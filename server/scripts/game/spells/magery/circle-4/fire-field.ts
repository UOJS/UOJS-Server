import { spell } from '@uojs/server/scripting';
import { field } from '../_makers.ts';

/** A line of fire across the spot, burning whoever stands in it. A spell of the fourth circle. */
export default spell('Fire Field', {
  book: 28,
  circle: 4,
  words: 'In Flam Grav',
  reagents: ['black pearl', "spiders' silk", 'sulfurous ash'],
  gesture: 215,
  target: 'spot',
  notInTown: true,
  cast: field('fire'),
});
