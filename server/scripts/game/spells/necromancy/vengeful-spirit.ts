import { spell } from '@uojs/server/scripting';
import type { Being } from '@uojs/server/scripting';
import { necromancy } from './_necro.ts';

/** Sends a revenant after the target alone, as long as the caster's Spirit Speak allows: it follows them anywhere and is gone when they die. A necromancer's spell, from Age of Shadows on. */
export default spell('Vengeful Spirit', {
  book: 114,
  circle: 1,
  words: 'Kal Xen Bal Beh',
  reagents: ['bat wing', 'grave dust', 'pig iron'],
  skill: 80,
  mana: 41,
  castSeconds: 2.25,
  target: 'harmful',
  since: 'aos',
  canCast: (caster) =>
    caster.engine
      .service<{ summonProblem(caster: Being, kind: string): string | undefined }>('pets')
      ?.summonProblem(caster, 'revenant'),
  cast(caster, { being }, magic) {
    if (!being) return;
    magic.blame(being);
    const problem = necromancy(caster)?.vengefulSpirit(caster, being);
    if (problem) caster.tell(problem);
  },
});
