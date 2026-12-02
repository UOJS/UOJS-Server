import { spell } from '@uojs/server/scripting';
import { mysticism } from './_mystic.ts';

/** Calls up an animated weapon to serve the caster, as strong as they are, for a time. A mystic's spell of the fourth circle, from Stygian Abyss on. */
export default spell('Animated Weapon', {
  book: 684,
  circle: 4,
  words: 'In Jux Por Ylem',
  reagents: ['black pearl', 'mandrake root', 'nightshade', 'bone'],
  target: 'spot',
  notInTown: true,
  since: 'sa',
  canTarget: (caster, { spot }) =>
    spot ? mysticism(caster)?.summonProblem(caster, spot, 4) : undefined,
  cast: (caster, { spot }) => {
    if (spot) mysticism(caster)?.animatedWeapon(caster, spot);
  },
});
