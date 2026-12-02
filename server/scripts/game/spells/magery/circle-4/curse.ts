import { spell } from '@uojs/server/scripting';
import { ALL_STATS, curse } from '../_makers.ts';

/** Lowers Strength, Dexterity and Intelligence for a time. A spell of the fourth circle. */
export default spell('Curse', {
  book: 27,
  circle: 4,
  words: 'Des Sanct',
  reagents: ['nightshade', 'garlic', 'sulfurous ash'],
  gesture: 227,
  target: 'harmful',
  cast: curse(ALL_STATS, 0x374a, 0x1e1),
});
