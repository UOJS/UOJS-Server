import { spell } from '@uojs/server/scripting';

/** Lets someone see in the dark for a while. A spell of the first circle. */
export default spell('Night Sight', {
  book: 6,
  circle: 1,
  words: 'In Lor',
  reagents: ['sulfurous ash', "spiders' silk"],
  gesture: 236,
  target: 'helpful',
  // Twelve tiles still, from Mondain's Legacy on, when most spells reach ten.
  reach: (caster) => (caster.engine.era.atLeast('ml') ? 12 : undefined),
  cast: (_caster, { being }, magic) => being && magic.nightSight(being),
});
