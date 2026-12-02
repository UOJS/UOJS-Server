import { spell } from '@uojs/server/scripting';

/** Tries to cure a poison: the stronger it is, the likelier the cure fails. A spell of the second circle. */
export default spell('Cure', {
  book: 11,
  circle: 2,
  words: 'An Nox',
  reagents: ['garlic', 'ginseng'],
  gesture: 212,
  target: 'helpful',
  cast: (_caster, { being }, magic) => being && magic.cure([being], 0),
});
