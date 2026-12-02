import { spell } from '@uojs/server/scripting';
import { aos, dice, notWhilePoisoned } from '../_makers.ts';

/**
 * Mends a tenth of a point for each point of Magery, and one to five more;
 * from Age of Shadows on, a twelfth and one to four, and from Samurai Empire
 * on half as much again on anyone but the caster. A spell
 * of the first circle.
 */
export default spell('Heal', {
  book: 4,
  circle: 1,
  words: 'In Mani',
  reagents: ['garlic', 'ginseng', "spiders' silk"],
  gesture: 224,
  target: 'helpful',
  canTarget: notWhilePoisoned,
  cast(caster, { being }, magic) {
    if (!being) return;
    if (!aos(caster)) return magic.heal(being, Math.floor(magic.magery * 0.1) + dice(1, 5), 0x1f2);
    let amount = Math.floor(magic.magery / 12) + dice(1, 4);
    if (caster.engine.era.atLeast('se') && !being.is(caster)) amount = Math.trunc(amount * 1.5);
    magic.heal(being, amount, 0x1f2);
  },
});
