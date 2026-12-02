import { spell } from '@uojs/server/scripting';
import { mysticism } from './_mystic.ts';

/** Takes one ward at random off its target, unless they resist. A mystic's spell of the second circle, from Stygian Abyss on. */
export default spell('Purge Magic', {
  book: 680,
  circle: 2,
  words: 'An Ort Sanct',
  reagents: ['fertile dirt', 'garlic', 'mandrake root', 'sulfurous ash'],
  target: 'harmful',
  since: 'sa',
  canTarget: (caster, { being }) =>
    being ? mysticism(caster)?.purgeProblem(caster, being) : undefined,
  cast: (caster, { being }, magic) => {
    if (being) mysticism(caster)?.purgeMagic(caster, being, magic.resisted(being));
  },
});
