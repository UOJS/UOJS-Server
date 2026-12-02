import { spell } from '@uojs/server/scripting';
import { mysticism } from './_mystic.ts';

/**
 * The caster becomes a statue: hardier against everything, untouched by
 * poison, likely to shrug off curses, slower to cast and swing, and only
 * walking. Cast again, it is undone. A mystic's spell of the fourth circle,
 * from Stygian Abyss on.
 */
export default spell('Stone Form', {
  book: 685,
  circle: 4,
  words: 'In Rel Ylem',
  reagents: ['bloodmoss', 'fertile dirt', 'garlic'],
  castSeconds: 2,
  since: 'sa',
  canCast: (caster) => mysticism(caster)?.stoneProblem(caster),
  cast: (caster) => mysticism(caster)?.stoneForm(caster),
});
