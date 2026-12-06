import type { Being } from '@uojs/server/scripting';

/**
 * Squelched: what staff's [squelch (and the panel's Squelch) puts on a player, saved with them.
 * A squelched player talks to nobody: not aloud (nor to their guild or alliance, which is speech
 * too), not to their party, not in the chat window, and posts on no bulletin board. Each of those
 * asks here before it carries their words.
 */

/** Where it is saved on the character. */
export const SQUELCHED = 'squelched';

/** What a squelched player is told as their words go nowhere. */
export const SQUELCHED_WORDS = 'You can not say anything, you have been muted.';

/** Whether a player is squelched. */
export function isSquelched(who: Being): boolean {
  return who.isPlayer && who.saved[SQUELCHED] === true;
}

/** Tells a squelched player their words went nowhere: true if they are squelched, and nothing is to be carried. */
export function heldQuiet(who: Being): boolean {
  if (!isSquelched(who)) return false;
  who.tell(SQUELCHED_WORDS);
  return true;
}
