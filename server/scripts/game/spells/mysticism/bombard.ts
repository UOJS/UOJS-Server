import { spell } from '@uojs/server/scripting';
import { boostOf, dice } from './_mystic.ts';
import { necromancy } from '../necromancy/_necro.ts';

/**
 * Forty-one to forty-five of physical harm, a boulder seen to fly; then,
 * unless they resist, the target is held a tenth of the caster's Focus or
 * Imbuing, less a tenth of their Resisting Spells, in seconds. A mystic's
 * spell of the sixth circle, from Stygian Abyss on.
 */
export default spell('Bombard', {
  book: 689,
  circle: 6,
  words: 'Corp Por Ylem',
  reagents: ['bloodmoss', 'garlic', 'sulfurous ash', 'dragon blood'],
  target: 'harmful',
  since: 'sa',
  cast: (caster, { being, reflectedBy }, magic) => {
    if (!being) return;
    magic.fly(reflectedBy ?? caster, being, 0x1363, 12, 0x64b);
    magic.strike(being, dice(41, 5), { delayed: true, kinds: { physical: 100 } });
    magic.after(1.2, () => {
      if (being.dead || being.gone || magic.resisted(being)) return;
      const seconds = Math.trunc(
        boostOf(caster) / 10 -
          (being.skill('Resisting Spells') - (necromancy(being)?.resistMalus(being) ?? 0)) / 10,
      );
      if (seconds > 0) being.paralyze(seconds);
    });
  },
});
