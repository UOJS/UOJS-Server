import { spell } from '@uojs/server/scripting';
import { curse } from '../_makers.ts';

/** Lowers Dexterity for a time. A spell of the first circle. */
export default spell('Clumsy', {
  book: 1,
  circle: 1,
  words: 'Uus Jux',
  reagents: ['bloodmoss', 'nightshade'],
  gesture: 212,
  target: 'harmful',
  cast: curse(['dex'], 0x3779, 0x1df),
});
