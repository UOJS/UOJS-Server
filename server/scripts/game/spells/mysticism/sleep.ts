import { spell } from '@uojs/server/scripting';
import { mysticism } from './_mystic.ts';

/** Puts its target to sleep: slower at everything, walking only, until harm wakes them. A mystic's spell of the third circle, from Stygian Abyss on. */
export default spell('Sleep', {
  book: 682,
  circle: 3,
  words: 'In Zu',
  reagents: ['nightshade', "spiders' silk", 'black pearl'],
  target: 'harmful',
  since: 'sa',
  canTarget: (caster, { being }) =>
    being ? mysticism(caster)?.sleepProblem(caster, being) : undefined,
  cast: (caster, { being }) => {
    if (being) mysticism(caster)?.sleep(caster, being);
  },
});
