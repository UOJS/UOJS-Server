import type { Being } from '@uojs/server/scripting';

/**
 * What the fight (game/combat/combat.ts) asks of the Honor virtue, from Samurai Empire
 * on: the "honor" service, provided by the virtues system (virtues.ts).
 * Before that era, or without the service, a fight goes on without it.
 *
 * What a blow asks of it: the damage bonus of a player's blow (25 per cent
 * while Embrace Honor is active and the target is within a tile, and the
 * Perfection bonus while honouring that target), and the honoured target
 * being hit or missed, which make Perfection grow or end.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */
export interface Honor {
  /** The per cent a blow of `attacker`'s at `target` adds to its harm for Honor: Embrace Honor's and Perfection's. */
  damageBonus(attacker: Being, target: Being): number;
  /** A blow landed on someone: if they are being honoured, Perfection grows for the one who honours them. */
  targetHit(target: Being, attacker: Being): void;
  /** A blow at someone missed: if they are being honoured, Perfection is lost. */
  targetMissed(target: Being, attacker: Being): void;
}
