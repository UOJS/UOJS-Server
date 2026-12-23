import type { Being } from '@uojs/server/scripting';

/**
 * What the fight (combat.ts) and the network ask of a wrestler's two moves
 * before Age of Shadows, stun punch and disarm: the "wrestling-moves" system
 * (wrestling-moves.ts), from Renaissance until Age of Shadows. In any other era
 * there is no such system, and a fight goes on without it.
 */
export interface WrestlingMoves {
  /** The client's StunPunch or Disarm macro: they make ready for the move, or leave off if they were ready for it. */
  request(who: Being, move: 'stun' | 'disarm'): void;
  /** The move someone is ready for, if any. */
  ready(who: Being): 'stun' | 'disarm' | undefined;
  /** A swing was made, its blow landed (`hit`) or not. */
  swung(attacker: Being, target: Being, hit: boolean): void;
  /** What someone holds has changed: with hands no longer free they are ready for nothing. */
  handsChanged(who: Being): void;
}
