import type { Creature } from '@uojs/server/scripting';

/**
 * A wild beetle's quickening: a harmful spell sets it moving at a tenth of a
 * second a step, until its fight is over. Not one that has a master. What a
 * giant beetle and a fire beetle share.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */
const QUICKENED_SECONDS = 0.1;

/** For a creature's onOrder: a spell's harm has reached it ("damaged by spell", from game/creatures/creature-reactions.ts). */
export function quickenOnSpell(self: Creature, what: string): void {
  if (what !== 'damaged by spell' || self.masterSerial !== undefined) return;
  self.data['stepSeconds'] = QUICKENED_SECONDS;
}

/** For a creature's onThink: out of the fight, it goes at its own pace again. */
export function slowWhenCalm(self: Creature): void {
  if (self.data['stepSeconds'] === undefined) return;
  if (!self.target || self.masterSerial !== undefined) delete self.data['stepSeconds'];
}
