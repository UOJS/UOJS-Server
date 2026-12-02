import { spell } from '@uojs/server/scripting';
import { aos, dice } from '../_makers.ts';

/** Half the gap between the target's strongest and weakest stat, up to forty-five. A spell of the fifth circle. */
export default spell('Mind Blast', {
  book: 37,
  circle: 5,
  words: 'Por Corp Wis',
  reagents: ['black pearl', 'mandrake root', 'nightshade', 'sulfurous ash'],
  gesture: 218,
  target: 'harmful',
  cast: (caster, { being }, magic) => {
    if (!being) return;
    // It turns a mind's unevenness against it: the further apart the strongest and weakest stat, the worse.
    const stats = [being.str, being.dex, being.int].map((value) => Math.min(150, value));
    magic.glow(caster, 0x374a, 10, 15, 0x213);
    magic.glow(being, 0x374a, 10, 15, 0x213);
    if (aos(caster)) {
      // From Age of Shadows on it is the caster's own mind that tells: a fifth of Magery and intelligence (up to two hundred), and a little more; cold, and held to sixty.
      const force = Math.min(
        60,
        Math.floor((magic.magery + Math.min(200, caster.int)) / 5) + dice(2, 5),
      );
      magic.strike(being, dice(force, 5), { delayed: true, kinds: { cold: 100 }, scaled: false });
      return;
    }
    magic.strike(being, (Math.max(...stats) - Math.min(...stats)) / 2, {
      delayed: true,
      resisted: 0.5,
      cap: 45,
    });
  },
});
