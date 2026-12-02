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

/** Knocks someone off their mount, or out of the air, and keeps them off for so long. */
export function unseat(who: Being, seconds: number): void {
  const mounts = who.engine.service<{
    unseatable(who: Being): boolean;
    dismount(rider: Being, options?: { dazedSeconds?: number }): Creature | undefined;
  }>('mounts');
  if (mounts?.unseatable(who)) mounts.dismount(who, { dazedSeconds: seconds });
}
