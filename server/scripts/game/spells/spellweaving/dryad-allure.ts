import { spell } from '@uojs/server/scripting';
import { spellweaving } from './_arcanist.ts';

/** Charms a humanoid into the caster's service, or enrages it. An arcanist's spell, from Mondain's Legacy on. */
export default spell('Dryad Allure', {
  book: 612,
  circle: 1,
  words: 'Rathril',
  skill: 52,
  mana: 40,
  castSeconds: 3,
  since: 'ml',
  target: 'being',
  reach: () => 12,
  canTarget: (caster, { being }) =>
    being ? spellweaving(caster)?.allureProblem(caster, being) : undefined,
  cast(caster, { being }) {
    if (being) spellweaving(caster)?.dryadAllure(caster, being);
  },
});
