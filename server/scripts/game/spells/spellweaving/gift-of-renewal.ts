import { spell } from '@uojs/server/scripting';
import { spellweaving } from './_arcanist.ts';

/** Heals someone so much every two seconds for half a minute and more, or cures their poison. One at a time from a caster, and a minute's wait after. An arcanist's spell, from Mondain's Legacy on. */
export default spell('Gift of Renewal', {
  book: 602,
  circle: 1,
  words: 'Olorisstra',
  skill: 0,
  mana: 24,
  castSeconds: 3,
  since: 'ml',
  target: 'helpful',
  canTarget: (caster, { being }) =>
    being ? spellweaving(caster)?.renewalProblem(caster, being) : undefined,
  cast(caster, { being }, magic) {
    if (being) spellweaving(caster)?.giftOfRenewal(caster, being, magic.focus);
  },
});
