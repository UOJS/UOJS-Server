import type { Mobile } from './mobile.ts';

/**
 * The one clock a player's actions share: using something (a double-click, a paperdoll asked
 * for), lifting something, bandaging someone in one go and, from Stygian Abyss on, going in or
 * out of war mode each make the next of them wait half a second. One asked for too soon is
 * refused with "You must wait to perform another action." (500119), said at most once in an
 * eighth of a second. Staff are never held up. By the game's clock; not saved, as a timer is not.
 */
export const ACTION_DELAY_MS = 500;
const MESSAGE_DELAY_MS = 125;
/** "You must wait to perform another action." */
export const WAIT_TO_ACT = 500119;

const clocks = new WeakMap<Mobile, { nextAt: number; nextMessageAt: number }>();

/** Whether someone may act now; one who may not is told so, now and then (`tell`, with the line's number). */
export function readyToAct(mobile: Mobile, now: number, tell?: (cliloc: number) => void): boolean {
  if (mobile.accessLevel > 0) return true;
  const clock = clocks.get(mobile);
  if (!clock || now >= clock.nextAt) return true;
  if (tell && now >= clock.nextMessageAt) {
    clock.nextMessageAt = now + MESSAGE_DELAY_MS;
    tell(WAIT_TO_ACT);
  }
  return false;
}

/** When someone may next act, by the game's clock in milliseconds: 0 for one who has not acted, or is staff. */
export function actionReadyAt(mobile: Mobile): number {
  return mobile.accessLevel > 0 ? 0 : (clocks.get(mobile)?.nextAt ?? 0);
}

/** Someone has acted: their next action waits half a second from now. */
export function acted(mobile: Mobile, now: number): void {
  const clock = clocks.get(mobile);
  if (clock) clock.nextAt = now + ACTION_DELAY_MS;
  else clocks.set(mobile, { nextAt: now + ACTION_DELAY_MS, nextMessageAt: 0 });
}

/** Checks and, if they may, takes an action: true when it goes ahead (and the clock is set), false when it must wait. */
export function takeAction(mobile: Mobile, now: number, tell?: (cliloc: number) => void): boolean {
  if (!readyToAct(mobile, now, tell)) return false;
  acted(mobile, now);
  return true;
}
