import { spell, type Being } from '@uojs/server/scripting';
import { toggleProtection } from '../_makers.ts';

/**
 * Arch Protection from Age of Shadows on: Protection for the caster and for
 * those of the caster's party, whoever of them stands within two paces of
 * the spot. It puts Protection on and never takes it off.
 */
export default spell('Arch Protection', {
  book: 26,
  circle: 4,
  words: 'Vas Uus Sanct',
  reagents: ['garlic', 'ginseng', 'mandrake root', 'sulfurous ash'],
  gesture: 215,
  target: 'spot',
  since: 'aos',
  cast: (caster, { spot }, magic) => {
    if (!spot) return;
    magic.soundAt(spot, 0x299);
    const parties = caster.engine.service<{ together(who: Being, other: number): boolean }>(
      'parties',
    );
    for (const one of magic.near(spot, 2)) {
      if (one.is(caster)) toggleProtection(caster, caster, magic, true);
      else if (
        one.isPlayer &&
        parties?.together(caster, one.serial) &&
        caster.engine.forbidden('help', caster, one) === undefined
      )
        toggleProtection(caster, one, magic, true);
    }
  },
});
