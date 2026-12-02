import { spell } from '@uojs/server/scripting';

/** Almost always resisted, and ruinous when not: takes up to a hundred mana. A spell of the fourth circle. */
export default spell('Mana Drain', {
  book: 31,
  circle: 4,
  words: 'Ort Rel',
  reagents: ['black pearl', 'mandrake root', "spiders' silk"],
  gesture: 215,
  target: 'harmful',
  cast: (_caster, { being }, magic) => being && magic.drain(being, 0.99, false),
});
