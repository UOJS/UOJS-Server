import { spell } from '@uojs/server/scripting';
import { field } from '../_makers.ts';

/** A line across the spot that holds fast whoever steps into it. A spell of the sixth circle. */
export default spell('Paralyze Field', {
  book: 47,
  circle: 6,
  words: 'In Ex Grav',
  reagents: ['black pearl', 'ginseng', "spiders' silk"],
  gesture: 230,
  target: 'spot',
  notInTown: true,
  cast: field('paralyze'),
});
