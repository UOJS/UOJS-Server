import { spell } from '@uojs/server/scripting';
import { bolt } from '../_makers.ts';

/** Twelve to twenty, from the sky and at once. A spell of the fourth circle. */
export default spell('Lightning', {
  book: 30,
  circle: 4,
  words: 'Por Ort Grav',
  reagents: ['mandrake root', 'sulfurous ash'],
  gesture: 239,
  target: 'harmful',
  cast: bolt(
    [12, 9],
    { effect: 0, sound: 0x29, lightning: true },
    {},
    { damage: [24, 4], kinds: { energy: 100 } },
  ),
});
