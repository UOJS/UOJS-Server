import { spell } from '@uojs/server/scripting';
import { aos, dice } from '../_makers.ts';

/** Twenty-three to forty-four, two and a half seconds after it is cast. A spell of the sixth circle. */
export default spell('Explosion', {
  book: 43,
  circle: 6,
  words: 'Vas Ort Flam',
  reagents: ['bloodmoss', 'mandrake root'],
  gesture: 230,
  target: 'harmful',
  cast: (caster, { being }, magic) => {
    if (!being) return;
    magic.blame(being);
    const later = aos(caster);
    // It gathers for a moment before it bursts: two and a half seconds, or three from Age of Shadows on, when it is fire.
    magic.after(later ? 3 : 2.5, () => {
      if (being.dead) return;
      magic.glow(being, 0x36bd, 20, 10, 0x307);
      if (later) magic.strike(being, dice(41, 5), { kinds: { fire: 100 } });
      else magic.strike(being, dice(23, 22));
    });
  },
});
