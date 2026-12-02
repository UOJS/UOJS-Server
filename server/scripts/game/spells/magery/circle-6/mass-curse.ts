import { spell } from '@uojs/server/scripting';
import { ALL_STATS } from '../_makers.ts';

/** Curses everyone around a spot. A spell of the sixth circle. */
export default spell('Mass Curse', {
  book: 46,
  circle: 6,
  words: 'Vas Des Sanct',
  reagents: ['garlic', 'nightshade', 'mandrake root', 'sulfurous ash'],
  gesture: 218,
  target: 'spot',
  notInTown: true,
  cast: (_caster, { spot }, magic) => {
    if (!spot) return;
    for (const one of magic.around(spot, 2))
      magic.curse(one, ALL_STATS, { effect: 0x374a, sound: 0x1e1 });
  },
});
