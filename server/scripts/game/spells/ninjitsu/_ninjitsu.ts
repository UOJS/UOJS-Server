import type { Being, Spot } from '@uojs/server/scripting';

/**
 * What a ninja's abilities that are cast ask of the "moves" system
 * (game/combat/moves.ts), which keeps the forms and the mirror images. Each
 * is cast along the casting path (magic.ts): no words, no reagents, on the
 * move, unseen and broken by nothing, by Ninjitsu.
 *
 * A "problem" is why one cannot be begun, or a spot will not do, in the
 * client's own words.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */
export interface Ninjitsu {
  animalFormProblem(caster: Being): string | undefined;
  animalForm(caster: Being): void;
  mirrorImageProblem(caster: Being): string | undefined;
  mirrorImage(caster: Being): void;
  shadowjumpProblem(caster: Being): string | undefined;
  jumpProblem(caster: Being, to: Spot): string | undefined;
  shadowjump(caster: Being, to: Spot): void;
}

export const ninjitsu = (caster: Being): Ninjitsu | undefined =>
  caster.engine.service<Ninjitsu>('moves');
