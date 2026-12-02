import { spell } from '@uojs/server/scripting';
import { mysticism } from './_mystic.ts';

/** Calls up a colossus of stone to serve the caster, grown by their skill, for a time. A mystic's spell of the eighth circle, from Stygian Abyss on. */
export default spell('Rising Colossus', {
  book: 693,
  circle: 8,
  words: 'Kal Vas Xen Corp Ylem',
  reagents: ['daemon bone', 'dragon blood', 'fertile dirt', 'nightshade'],
  target: 'spot',
  notInTown: true,
  since: 'sa',
  canTarget: (caster, { spot }) =>
    spot ? mysticism(caster)?.summonProblem(caster, spot, 5) : undefined,
  cast: (caster, { spot }) => {
    if (spot) mysticism(caster)?.risingColossus(caster, spot);
  },
});
