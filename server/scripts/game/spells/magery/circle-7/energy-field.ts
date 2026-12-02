import { spell } from '@uojs/server/scripting';
import { field } from '../_makers.ts';

/** A wall of energy across the spot, which nothing passes. A spell of the seventh circle. */
export default spell('Energy Field', {
  book: 50,
  circle: 7,
  words: 'In Sanct Grav',
  reagents: ['black pearl', 'mandrake root', "spiders' silk", 'sulfurous ash'],
  gesture: 221,
  target: 'spot',
  notInTown: true,
  cast: field('energy'),
});
