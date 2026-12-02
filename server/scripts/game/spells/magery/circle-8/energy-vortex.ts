import { spell } from '@uojs/server/scripting';
import { canSummon, loosed } from '../_summons.ts';

/** Looses a vortex of energy at a spot. It serves nobody, and goes for whatever is nearest: its summoner too. A spell of the eighth circle. */
export default spell('Energy Vortex', {
  book: 58,
  circle: 8,
  words: 'Vas Corp Por',
  reagents: ['bloodmoss', 'black pearl', 'mandrake root', 'nightshade'],
  gesture: 260,
  target: 'spot',
  standable: 'Nothing could be summoned there.',
  canCast: canSummon('energy vortex'),
  cast: loosed('energy vortex'),
});
