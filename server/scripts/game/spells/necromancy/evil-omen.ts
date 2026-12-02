import { spell } from '@uojs/server/scripting';
import { necromancy } from './_necro.ts';

/** The next harm done the target lands a quarter harder, or the next poison a level stronger; meanwhile their Resisting Spells counts for less. A necromancer's spell, from Age of Shadows on. */
export default spell('Evil Omen', {
  book: 105,
  circle: 1,
  words: 'Pas Tym An Sanct',
  reagents: ['bat wing', 'nox crystal'],
  skill: 20,
  mana: 11,
  castSeconds: 1,
  target: 'harmful',
  since: 'aos',
  // On one already omened it comes to nothing, at no cost.
  canTarget: (caster, { being }) =>
    being && necromancy(caster)?.omened(being) ? 'This spell is already in effect.' : undefined,
  cast(caster, { being }, magic) {
    if (!being) return;
    magic.blame(being);
    if (!necromancy(caster)?.evilOmen(caster, being))
      caster.tell('This spell is already in effect.');
  },
});
