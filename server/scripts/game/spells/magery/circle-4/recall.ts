import { spell } from '@uojs/server/scripting';

/** Takes the caster to where a rune was marked. A spell of the fourth circle. */
export default spell('Recall', {
  book: 32,
  circle: 4,
  words: 'Kal Ort Por',
  reagents: ['black pearl', 'bloodmoss', 'mandrake root'],
  gesture: 239,
  target: 'item',
  prompt: 'Select Marked item.',
  // Not for escaping justice or a fight, and not for the overloaded.
  canCast: (_caster, magic) => magic.travelProblem(true),
  canTarget: (_caster, { thing }, magic) =>
    thing ? magic.runeProblem(thing, 'recall') : undefined,
  cast: (_caster, { thing }, magic) => thing && magic.recall(thing),
});
