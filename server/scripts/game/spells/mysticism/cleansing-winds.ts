import { spell } from '@uojs/server/scripting';
import { mysticism } from './_mystic.ts';

/** Heals its target and up to three of the caster's party about them, curing poison and lifting curses. A mystic's spell of the sixth circle, from Stygian Abyss on. */
export default spell('Cleansing Winds', {
  book: 688,
  circle: 6,
  words: 'In Vas Mani Hur',
  reagents: ['garlic', 'ginseng', 'mandrake root', 'dragon blood'],
  target: 'helpful',
  since: 'sa',
  cast: (caster, { being }) => {
    if (being) mysticism(caster)?.cleansingWinds(caster, being);
  },
});
