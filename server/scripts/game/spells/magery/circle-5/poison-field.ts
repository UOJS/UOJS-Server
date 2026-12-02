import { spell } from '@uojs/server/scripting';
import { field } from '../_makers.ts';

/** A line of poison across the spot. A spell of the fifth circle. */
export default spell('Poison Field', {
  book: 39,
  circle: 5,
  words: 'In Nox Grav',
  reagents: ['black pearl', 'nightshade', "spiders' silk"],
  gesture: 230,
  target: 'spot',
  notInTown: true,
  cast: field('poison'),
});
