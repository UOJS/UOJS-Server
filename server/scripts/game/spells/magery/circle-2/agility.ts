import { spell } from '@uojs/server/scripting';
import { bless } from '../_makers.ts';

/** Raises Dexterity for a time. A spell of the second circle. */
export default spell('Agility', {
  book: 9,
  circle: 2,
  words: 'Ex Uus',
  reagents: ['bloodmoss', 'mandrake root'],
  gesture: 212,
  target: 'helpful',
  cast: bless(['dex'], 0x375a, 0x1e7),
});
