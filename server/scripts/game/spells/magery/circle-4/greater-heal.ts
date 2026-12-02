import { spell } from '@uojs/server/scripting';
import { heal, notWhilePoisoned } from '../_makers.ts';

/** Mends four tenths of a point for each point of Magery, and one to ten more. A spell of the fourth circle. */
export default spell('Greater Heal', {
  book: 29,
  circle: 4,
  words: 'In Vas Mani',
  reagents: ['garlic', 'ginseng', 'mandrake root', "spiders' silk"],
  gesture: 204,
  target: 'helpful',
  canTarget: notWhilePoisoned,
  cast: heal(0.4, 10, 0x202),
});
