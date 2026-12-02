import { spell } from '@uojs/server/scripting';
import { bolt } from '../_makers.ts';

/** One to fifteen at arm's length, and less from further off. A spell of the second circle. */
export default spell('Harm', {
  book: 12,
  circle: 2,
  words: 'An Mani',
  reagents: ['nightshade', "spiders' silk"],
  gesture: 212,
  target: 'harmful',
  cast: bolt(
    [1, 15],
    { effect: 0x374a, sound: 0x1f1, onTarget: true },
    {
      // It weakens with distance: half at two paces, a quarter beyond.
      scale: (caster, target) =>
        caster.distanceTo(target) > 2 ? 0.25 : caster.distanceTo(target) === 2 ? 0.5 : 1,
    },
    { damage: [18, 5], kinds: { cold: 100 } },
  ),
});
