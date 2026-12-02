import { spell } from '@uojs/server/scripting';
import { bolt } from '../_makers.ts';

/** Twenty-four to forty-one, seen to fly. A spell of the sixth circle. */
export default spell('Energy Bolt', {
  book: 42,
  circle: 6,
  words: 'Corp Por',
  reagents: ['black pearl', 'nightshade'],
  gesture: 230,
  target: 'harmful',
  cast: bolt(
    [24, 18],
    { effect: 0x379f, sound: 0x20a },
    { delayed: true },
    { damage: [41, 5], kinds: { energy: 100 } },
  ),
});
