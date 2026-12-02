import { spell } from '@uojs/server/scripting';
import { canSummon, loosed } from '../_summons.ts';

/** Looses a whirl of blades at a spot. It serves nobody, and goes for whatever is nearest: its summoner too. A spell of the fifth circle. */
export default spell('Blade Spirits', {
  book: 33,
  circle: 5,
  words: 'In Jux Hur Ylem',
  reagents: ['black pearl', 'mandrake root', 'nightshade'],
  gesture: 266,
  target: 'spot',
  standable: 'Nothing could be summoned there.',
  canCast: canSummon('blade spirits'),
  cast: loosed('blade spirits'),
});
