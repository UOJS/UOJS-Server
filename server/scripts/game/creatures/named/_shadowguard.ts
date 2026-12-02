import type { Being, Creature, Thing } from '@uojs/server/scripting';

/**
 * What Shadowguard's creatures ask of its system (game/features/shadowguard/index.ts),
 * and what Minax's lieutenants share.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export interface ShadowguardCreatures {
  died(self: Being, corpse: Thing | undefined): void;
  summonFor(boss: Creature, by: Being): void;
  isLast(boss: Being): boolean;
  anonStruck(anon: Being, by: Being): void;
  anonThinks(anon: Being): void;
}
export const shadowguard = (self: Being): ShadowguardCreatures | undefined =>
  self.engine.service<ShadowguardCreatures>('shadowguard');

/** A lieutenant struck by a player's blow or harmed by their spell may call up help. */
export function lieutenantOrder(self: Creature, what: string, about: Being | undefined): void {
  if ((what === 'got melee attack' || what === 'damaged by spell') && about)
    shadowguard(self)?.summonFor(self, about);
}

/** A lieutenant has fallen: what it leaves is the system's to say. */
export function lieutenantDied(self: Creature, corpse: Thing | undefined): void {
  shadowguard(self)?.died(self, corpse);
}

/** The direction from one spot to another, as the client numbers them (0 north, round by the east to 7). */
export function directionTo(from: { x: number; y: number }, to: { x: number; y: number }): number {
  const dx = Math.sign(to.x - from.x);
  const dy = Math.sign(to.y - from.y);
  return [
    [7, 0, 1],
    [6, 0, 2],
    [5, 4, 3],
  ][dy + 1]![dx + 1]!;
}

/** Pushes someone so many tiles on in a direction, as far as they can be pushed: where they end up. */
export function push(who: Being, direction: number, tiles: number): void {
  let spot: { map: number; x: number; y: number; z: number } = {
    map: who.map,
    x: who.x,
    y: who.y,
    z: who.z,
  };
  for (let i = 0; i < tiles; i++) {
    const next = who.engine.stepFrom(spot, direction);
    if (!next) break;
    spot = { map: spot.map, x: next.x, y: next.y, z: next.z ?? spot.z };
  }
  if (spot.x !== who.x || spot.y !== who.y) who.engine.teleport(who, spot);
}
