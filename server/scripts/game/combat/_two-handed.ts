import type { Being } from '@uojs/server/scripting';

/**
 * What the fight (combat.ts) asks of two-handed weapons' special blows before
 * Age of Shadows: the "two-handed-blows" system (two-handed-blows.ts), from
 * Renaissance until Age of Shadows. In any other era there is no such system,
 * and a fight goes on without it.
 */
export interface TwoHandedBlows {
  /** A blow is about to be weighed: how much harder it falls, in per cent, if it is a crushing one; 0 if not. */
  crush(attacker: Being): number;
  /** A blow has landed, its harm done: it may give a concussion, or hold its victim fast. */
  landed(attacker: Being, target: Being): void;
}
