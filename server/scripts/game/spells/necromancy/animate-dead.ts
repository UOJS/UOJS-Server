import { spell, type Being, type Thing } from '@uojs/server/scripting';
import { necromancy } from './_necro.ts';

/** The coffin of Maabus, in Dark Tides (game/features/dark-tides/index.ts): what it does when Animate Dead is cast on it. */
const COFFIN = 'maabus coffin component';
const darkTides = (
  caster: Being,
): { animateCoffin(caster: Being, piece: Thing): void } | undefined =>
  caster.engine.service('dark-tides');

/** Raises a creature's body as one of the undead, to serve the caster: what it becomes goes by what it was and how famed, against the caster's Necromancy and Spirit Speak. Three at most; they waste away. Cast on the coffin of Maabus, it wakes him for a necromancer on Dark Tides (AnimateDeadSpell.Target). A necromancer's spell, from Age of Shadows on. */
export default spell('Animate Dead', {
  book: 101,
  circle: 1,
  words: 'Uus Corp',
  reagents: ['grave dust', 'daemon blood'],
  skill: 40,
  mana: 23,
  castSeconds: 1.75,
  target: 'item',
  since: 'aos',
  prompt: 'Animate what corpse?',
  canTarget: (_caster, { thing }) =>
    thing?.graphic === 0x2006 || thing?.kind === COFFIN ? undefined : 'You cannot animate that.',
  cast(caster, { thing }) {
    if (!thing) return;
    if (thing.kind === COFFIN) return void darkTides(caster)?.animateCoffin(caster, thing);
    const problem = necromancy(caster)?.animate(caster, thing);
    if (problem) caster.tell(problem);
  },
});
