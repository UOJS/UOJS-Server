import type { Being } from '@uojs/server/scripting';

/**
 * Being stunned, before Age of Shadows: by a wrestler's stun punch
 * (wrestling-moves.ts) or by a two-handed spear's paralyzing blow
 * (two-handed-blows.ts), which Publish 5 made one and the same. The stunned
 * are held fast four seconds and nothing frees them sooner, neither harm nor a
 * cure. They cannot walk, cast or strike back (combat-rules-pre-aos.ts), but
 * can drink and bandage, and they cannot be stunned again until it passes.
 */
const STUN_SECONDS = 4;
/** Where a being's script data keeps until when, by the game's clock, they are stunned. */
const STUNNED = 'stunnedUntil';

/** Whether someone is stunned now. Staff letting them go ends it. */
export const isStunned = (who: Being): boolean =>
  who.frozen && Number(who.data[STUNNED] ?? 0) > who.engine.now();

/** Whether a stun would do anything to someone: not to one stunned, or held where they stand by staff or a script, already. */
export const canStun = (who: Being): boolean => !who.dead && !isStunned(who) && !who.frozen;

/** Stuns someone, if they can be. */
export function stun(who: Being): void {
  if (!canStun(who)) return;
  const until = who.engine.now() + STUN_SECONDS;
  who.data[STUNNED] = until;
  who.setFrozen(true, 'stun');
  who.engine.later(STUN_SECONDS, () => {
    if (who.data[STUNNED] === until) endStun(who);
  });
}

/** Ends a stun: as it passes, or as they die. */
export function endStun(who: Being): void {
  if (who.data[STUNNED] === undefined) return;
  delete who.data[STUNNED];
  if (!who.gone) who.setFrozen(false, 'stun');
}
