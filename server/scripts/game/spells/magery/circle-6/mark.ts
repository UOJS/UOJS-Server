import { spell } from '@uojs/server/scripting';

/** Marks a rune for where the caster stands. A spell of the sixth circle. */
export default spell('Mark', {
  book: 45,
  circle: 6,
  words: 'Kal Por Ylem',
  reagents: ['black pearl', 'bloodmoss', 'mandrake root'],
  gesture: 218,
  target: 'item',
  prompt: 'Select Marked item.',
  canTarget: (_caster, { thing }, magic) => (thing ? magic.runeProblem(thing, 'mark') : undefined),
  cast: (_caster, { thing }, magic) => thing && magic.mark(thing),
});
