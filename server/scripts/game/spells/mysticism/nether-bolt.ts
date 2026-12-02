import { spell } from '@uojs/server/scripting';
import { chaos, dice } from './_mystic.ts';

/** Eleven to fourteen of chaos, seen to fly. A mystic's spell of the first circle, from Stygian Abyss on. */
export default spell('Nether Bolt', {
  book: 678,
  circle: 1,
  words: 'In Corp Ylem',
  reagents: ['black pearl', 'sulfurous ash'],
  target: 'harmful',
  since: 'sa',
  cast: (caster, { being, reflectedBy }, magic) => {
    if (!being) return;
    magic.fly(reflectedBy ?? caster, being, 0x36d4, 7, 0x211);
    magic.strike(being, dice(11, 4), { delayed: true, kinds: chaos(caster) });
  },
});
