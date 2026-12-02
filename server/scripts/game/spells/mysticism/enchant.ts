import { spell } from '@uojs/server/scripting';
import { mysticism } from './_mystic.ts';

/**
 * Gives the weapon in hand the hit spell its wielder chooses, for a while,
 * and from eighty in both of the mystic's skills lets them cast through it.
 * The choice is asked before it is begun. A mystic's spell of the second
 * circle, from Stygian Abyss on.
 */
export default spell('Enchant', {
  book: 681,
  circle: 2,
  words: 'In Ort Ylem',
  reagents: ["spiders' silk", 'mandrake root', 'sulfurous ash'],
  since: 'sa',
  canCast: (caster) => mysticism(caster)?.enchantProblem(caster),
  choose: (caster, then) => mysticism(caster)?.chooseEnchantment(caster, then),
  cast: (caster, _target, magic) => mysticism(caster)?.enchant(caster, magic.chosen),
});
