import { spell } from '@uojs/server/scripting';

/** Ends a field, or shuts a moongate. A spell of the fifth circle. */
export default spell('Dispel Field', {
  book: 34,
  circle: 5,
  words: 'An Grav',
  reagents: ['black pearl', "spiders' silk", 'sulfurous ash', 'garlic'],
  gesture: 206,
  target: 'item',
  canTarget: (_caster, { thing }, magic) =>
    thing && magic.conjured(thing) ? undefined : 'That cannot be dispelled.',
  cast: (_caster, { thing }, magic) => {
    const at = thing?.spot;
    if (thing && at && magic.dispel(thing)) magic.sparkleAt(at, 0x376a, 0x201);
  },
});
