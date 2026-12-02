import { spell } from '@uojs/server/scripting';

/** Poisons someone, as strongly as Magery and Poisoning allow, unless they resist. A spell of the third circle. */
export default spell('Poison', {
  book: 20,
  circle: 3,
  words: 'In Nox',
  reagents: ['nightshade'],
  gesture: 203,
  target: 'harmful',
  cast: (_caster, { being }, magic) => being && magic.poison(being),
});
