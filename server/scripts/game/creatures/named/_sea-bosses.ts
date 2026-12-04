import type { Being, Creature } from '@uojs/server/scripting';
import type { SeaBosses } from '../sea-bosses.ts';

/**
 * What High Seas' sea bosses share (Osiredon, Charybdis and Corgul): the
 * sea-bosses system, harm to the ship their foe sails, and knocking a
 * rider off. Not a script itself: a file whose name begins with an
 * underscore is a helper for the scripts beside it.
 */

export const seaBosses = (self: Being): SeaBosses | undefined =>
  self.engine.service<SeaBosses>('sea-bosses');

interface Boats {
  shipOf(who: Being): number | undefined;
  damage(ship: number, amount: number, by?: Being): void;
  aboardOf?(ship: number): Being[];
  pushShip?(ship: number, heading: number): boolean;
}
const boats = (self: Being): Boats | undefined => self.engine.service<Boats>('boats');

/** The ship someone stands on, if any. */
export const shipOf = (self: Being, who: Being): number | undefined => boats(self)?.shipOf(who);
/** Everyone aboard a ship. */
export const aboard = (self: Being, ship: number): Being[] => boats(self)?.aboardOf?.(ship) ?? [];

/**
 * Harms the ship its foe sails, if the foe is within so many tiles: so many
 * of its hit points, between two numbers. Whether it did.
 */
export function damageShip(
  self: Being,
  foe: Being,
  range: number,
  [low, high]: readonly [number, number],
): boolean {
  const ship = shipOf(self, foe);
  if (ship === undefined || foe.isStaff || self.distanceTo(foe) > range) return false;
  boats(self)?.damage(ship, low + Math.floor(Math.random() * (high - low + 1)), self);
  return true;
}

/** The way from one spot to another as the game reckons it on its slanted grid: 0 north, round by the east to 7. */
function wayTo(from: { x: number; y: number }, to: { x: number; y: number }): number {
  const rx = (to.x - from.x - (to.y - from.y)) * 44;
  const ry = (to.x - from.x + (to.y - from.y)) * 44;
  const ax = Math.abs(rx);
  const ay = Math.abs(ry);
  if ((ay >> 1) - ax >= 0) return ry > 0 ? 3 : 7;
  if ((ax >> 1) - ay >= 0) return rx > 0 ? 1 : 5;
  if (rx >= 0 && ry >= 0) return 2;
  if (rx >= 0 && ry < 0) return 0;
  if (rx < 0 && ry < 0) return 6;
  return 4;
}

/**
 * Harms the ship its foe sails, as damageShip does, and carries it one step on the way from the
 * boss to the foe, as a wave would: stopped where it sailed. Whether it was struck.
 */
export function waveShip(
  self: Being,
  foe: Being,
  range: number,
  harm: readonly [number, number],
): boolean {
  const ship = shipOf(self, foe);
  if (ship === undefined || !damageShip(self, foe, range, harm)) return false;
  boats(self)?.pushShip?.(ship, wayTo(self, foe));
  return true;
}

/** Knocks someone off their mount, or out of the air, and keeps them off for so long. */
export function unseat(who: Being, seconds: number): void {
  const mounts = who.engine.service<{
    unseatable(who: Being): boolean;
    dismount(rider: Being, options?: { dazedSeconds?: number }): Creature | undefined;
  }>('mounts');
  if (mounts?.unseatable(who)) mounts.dismount(who, { dazedSeconds: seconds });
}
