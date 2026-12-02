import { spell } from '@uojs/server/scripting';

/** Opens a pair of moongates, here and where a rune was marked, for half a minute. A spell of the seventh circle. */
export default spell('Gate Travel', {
  book: 52,
  circle: 7,
  words: 'Vas Rel Por',
  reagents: ['black pearl', 'mandrake root', 'sulfurous ash'],
  gesture: 263,
  target: 'item',
  prompt: 'Select Marked item.',
  // Twelve tiles still, from Mondain's Legacy on, when most spells reach ten.
  reach: (caster) => (caster.engine.era.atLeast('ml') ? 12 : undefined),
  // Not for escaping justice or a fight.
  canCast: (_caster, magic) => magic.travelProblem(false),
  canTarget: (_caster, { thing }, magic) => (thing ? magic.runeProblem(thing, 'gate') : undefined),
  cast: (_caster, { thing }, magic) => thing && magic.gate(thing),
});
