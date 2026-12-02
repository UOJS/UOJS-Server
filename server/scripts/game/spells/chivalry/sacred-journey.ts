import { spell } from '@uojs/server/scripting';

/** Takes the paladin where a marked rune leads, as Recall does a mage, and no more than Recall out of a fight (said in its own words). A paladin's spell, from Age of Shadows on. */
export default spell('Sacred Journey', {
  book: 210,
  circle: 1,
  words: 'Sanctum Viatas',
  skill: 15,
  mana: 10,
  tithing: 15,
  castSeconds: 1.5,
  target: 'item',
  walking: true,
  since: 'aos',
  prompt: 'Select Marked item.',
  canCast(_caster, magic) {
    const why = magic.travelProblem(true);
    return why === 'Wouldst thou flee during the heat of battle??'
      ? 'You cannot use the Sacred Journey ability to flee from combat.' // 1061282
      : why;
  },
  canTarget: (_caster, { thing }, magic) =>
    thing ? magic.runeProblem(thing, 'travel') : undefined,
  cast(_caster, { thing }, magic) {
    if (thing) magic.recall(thing);
  },
});
