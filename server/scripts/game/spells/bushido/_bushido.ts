import type { Being } from '@uojs/server/scripting';

/**
 * What a samurai's abilities that are cast ask of the "moves" system
 * (game/combat/moves.ts), which keeps the stances they take. Each is cast
 * along the casting path (magic.ts): no words, no reagents, on the move, by
 * Bushido.
 *
 * A "problem" is why one cannot be begun, in the client's own words.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */
export interface Bushido {
  confidence(caster: Being): void;
  evasionProblem(caster: Being): string | undefined;
  evasion(caster: Being): void;
  counterProblem(caster: Being): string | undefined;
  counterAttack(caster: Being): void;
}

export const bushido = (caster: Being): Bushido | undefined =>
  caster.engine.service<Bushido>('moves');
