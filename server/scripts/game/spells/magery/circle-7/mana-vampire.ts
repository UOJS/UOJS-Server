import { spell } from '@uojs/server/scripting';

/** Almost always resisted; when not, takes mana from the target and gives it to the caster. A spell of the seventh circle. */
export default spell('Mana Vampire', {
  book: 53,
  circle: 7,
  words: 'Ort Sanct',
  reagents: ['black pearl', 'bloodmoss', 'mandrake root', "spiders' silk"],
  gesture: 221,
  target: 'harmful',
  cast: (_caster, { being }, magic) => being && magic.drain(being, 0.98, true),
});
