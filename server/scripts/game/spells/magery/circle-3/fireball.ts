import { spell } from '@uojs/server/scripting';
import { bolt } from '../_makers.ts';

/** Ten to sixteen, seen to fly. A spell of the third circle. */
export default spell('Fireball', {
  book: 18,
  circle: 3,
  words: 'Vas Flam',
  reagents: ['black pearl'],
  gesture: 203,
  target: 'harmful',
  cast: bolt(
    [10, 7],
    { effect: 0x36d4, sound: 0x44b },
    { delayed: true },
    { damage: [20, 5], kinds: { fire: 100 } },
  ),
});
