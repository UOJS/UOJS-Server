import { spell } from '@uojs/server/scripting';
import { pets } from '../_summons.ts';

/** Tries to send back everything summoned within eight paces of a spot. A spell of the seventh circle. */
export default spell('Mass Dispel', {
  book: 54,
  circle: 7,
  words: 'Vas An Ort',
  reagents: ['garlic', 'mandrake root', 'black pearl', 'sulfurous ash'],
  gesture: 263,
  target: 'spot',
  cast(caster, { spot }, magic) {
    if (!spot) return;
    magic.soundAt(spot, 0x209);
    for (const being of magic.near(spot, 8)) {
      const chance = pets(caster)?.dispelChance(caster, being);
      if (chance === undefined) continue;
      magic.blame(being);
      if (chance > Math.random()) pets(caster)?.dismiss(being);
      else magic.glow(being, 0x3779, 10, 20, 0);
    }
  },
});
