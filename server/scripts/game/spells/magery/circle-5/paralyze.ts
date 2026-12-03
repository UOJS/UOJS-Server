import { spell, type Being } from '@uojs/server/scripting';
import { aos } from '../_makers.ts';
import { necromancy } from '../../necromancy/_necro.ts';

/** Resisting Spells as the spell meets it: less what an Evil Omen takes off it. */
const resistSkill = (who: Being): number =>
  who.skill('Resisting Spells') - (necromancy(who)?.resistMalus(who) ?? 0);

/** Holds someone fast until it wears off or a blow frees them. A spell of the fifth circle. */
export default spell('Paralyze', {
  book: 38,
  circle: 5,
  words: 'An Ex Por',
  reagents: ['garlic', 'mandrake root', "spiders' silk"],
  gesture: 218,
  target: 'harmful',
  // From Age of Shadows on, someone already held, or casting, cannot be held again.
  canTarget: (caster, { being }) =>
    being && aos(caster) && (being.paralyzed || being.casting)
      ? 'The target is already frozen.'
      : undefined,
  cast: (caster, { being }, magic) => {
    if (!being) return;
    magic.blame(being);
    // Seven seconds and a fifth for each point of Magery; three quarters of that if they resist. From Age of Shadows on, a tenth of what
    // Evaluating Intelligence wins over Resisting Spells, and two more (none more from Samurai Empire on); three times as long for a creature.
    // A plague beast lord's flesh hardens for its dissection, and it is held two minutes whatever the caster's skill.
    const lord = caster.engine
      .service<{ paralyzed(lord: Being, caster: Being): boolean }>('plague-beast-dissection')
      ?.paralyzed(being, caster);
    const seconds = lord
      ? 120
      : aos(caster)
        ? Math.max(
            0,
            (Math.trunc(caster.skill('Evaluating Intelligence') / 10 - resistSkill(being) / 10) +
              (caster.engine.era.atLeast('se') ? 0 : 2)) *
              (being.isPlayer ? 1 : 3),
          )
        : (7 + magic.magery * 0.2) * (magic.resisted(being) ? 0.75 : 1);
    magic.glow(being, 0x376a, 6, 1, 0x204);
    being.paralyze(seconds);
  },
});
