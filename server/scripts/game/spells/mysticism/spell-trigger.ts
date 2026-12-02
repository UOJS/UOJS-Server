import { spell } from '@uojs/server/scripting';
import { mysticism } from './_mystic.ts';

/**
 * A spell stone in the caster's pack, holding the spell they choose once it
 * is cast (of eleven, as far as their skill reaches), which casts it at
 * once. A mystic's spell of the fifth circle, from Stygian Abyss on.
 */
export default spell('Spell Trigger', {
  book: 686,
  circle: 5,
  words: 'In Vas Ort Ex',
  reagents: ['garlic', 'mandrake root', "spiders' silk", 'dragon blood'],
  since: 'sa',
  choose: (caster, then) => mysticism(caster)?.chooseTrigger(caster, then),
  chooseAfterCasting: true,
  cast: (caster, _target, magic) => mysticism(caster)?.spellTrigger(caster, magic.chosen),
});
