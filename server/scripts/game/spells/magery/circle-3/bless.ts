import { spell } from '@uojs/server/scripting';
import { ALL_STATS, bless } from '../_makers.ts';

/** Raises Strength, Dexterity and Intelligence for a time. A spell of the third circle. */
export default spell('Bless', {
  book: 17,
  circle: 3,
  words: 'Rel Sanct',
  reagents: ['garlic', 'mandrake root'],
  gesture: 203,
  target: 'helpful',
  cast: bless(ALL_STATS, 0x373a, 0x1ea),
});
