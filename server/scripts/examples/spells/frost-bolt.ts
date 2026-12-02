import { spell } from '@uojs/server/scripting';

/**
 * A spell the book never had. Because it replaces none of the book's spells,
 * nobody can cast it from a spellbook: a script hands it out. Here that is
 * the wand of frost (items/wand-of-frost.ts); it could as well be a command,
 * a quest reward, or a creature.
 *
 * Everything a casting involves is the server's and works as for any spell:
 * the words, the wait, the mana, the chance of fizzling, being interrupted
 * by a blow, and the target having to be in sight and in range.
 */
export default spell('frost bolt', {
  words: 'Des Flam Por',
  circle: 3,
  reagents: ['black pearl', 'nightshade'],
  target: 'harmful',
  cast(caster, { being }, casting) {
    if (!being) return;
    being.effect(0x376a, { speed: 9, duration: 20 });
    being.sound(0x1e5);
    // Whoever shrugs it off is hurt less (strike sees to that) and is not chilled.
    const shrugged = casting.resisted(being);
    casting.strike(being, 10 + Math.floor(Math.random() * 8));
    if (!shrugged && !being.is(caster)) {
      being.paralyze(1.5);
      being.tell('The cold grips you.');
    }
  },
});
