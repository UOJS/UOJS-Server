import { spell } from '@uojs/server/scripting';
import { spellweaving } from './_arcanist.ts';

/** For some minutes, death offers the caster (or their bonded pet) life again, with so much of their health. An arcanist's spell, from Mondain's Legacy on. */
export default spell('Gift of Life', {
  book: 615,
  circle: 1,
  words: 'Illorae',
  skill: 38,
  mana: 70,
  castSeconds: 4,
  since: 'ml',
  target: 'helpful',
  ghosts: true,
  canTarget: (caster, { being }) =>
    being ? spellweaving(caster)?.lifeProblem(caster, being) : undefined,
  cast(caster, { being }, magic) {
    if (being) spellweaving(caster)?.giftOfLife(caster, being, magic.focus);
  },
});
