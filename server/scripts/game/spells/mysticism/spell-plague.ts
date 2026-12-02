import { spell } from '@uojs/server/scripting';
import { mysticism } from './_mystic.ts';

/** For eight seconds each spell that harms the target may set off a burst of chaos on them; one bursts at once. A mystic's spell of the seventh circle, from Stygian Abyss on. */
export default spell('Spell Plague', {
  book: 690,
  circle: 7,
  words: 'Vas Rel Jux Ort',
  reagents: ['daemon bone', 'dragon blood', 'nightshade', 'sulfurous ash'],
  target: 'harmful',
  since: 'sa',
  cast: (caster, { being }, magic) => {
    if (being) mysticism(caster)?.spellPlague(caster, being, magic.resisted(being));
  },
});
