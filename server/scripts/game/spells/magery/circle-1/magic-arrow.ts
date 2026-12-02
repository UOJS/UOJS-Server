import { spell } from '@uojs/server/scripting';
import { bolt } from '../_makers.ts';

/** Four to seven, seen to fly. A spell of the first circle. */
export default spell('Magic Arrow', {
  book: 5,
  circle: 1,
  words: 'In Por Ylem',
  reagents: ['sulfurous ash'],
  gesture: 212,
  target: 'harmful',
  cast: bolt(
    [4, 4],
    { effect: 0x36e4, speed: 5, sound: 0x1e5 },
    { delayed: true },
    { damage: [11, 4], kinds: { fire: 100 } },
  ),
});
