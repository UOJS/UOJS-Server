import { spell } from '@uojs/server/scripting';
import { bolt } from '../_makers.ts';

/** Twenty-seven to forty-eight, in a pillar of flame. A spell of the seventh circle. */
export default spell('Flame Strike', {
  book: 51,
  circle: 7,
  words: 'Kal Vas Flam',
  reagents: ["spiders' silk", 'sulfurous ash'],
  gesture: 245,
  target: 'harmful',
  cast: bolt(
    [27, 22],
    { effect: 0x3709, sound: 0x208, onTarget: true },
    { delayed: true, resisted: 0.6 },
    { damage: [49, 5], kinds: { fire: 100 } },
  ),
});
