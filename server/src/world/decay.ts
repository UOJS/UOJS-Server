import type { GameLoop } from './game-loop.ts';
import type { World } from './world.ts';

/**
 * How long each thing has lain on the ground.
 *
 * The world stamps an item when it is put down. This gives it the game's
 * clock to stamp with, which runs on across restarts, and the stamps the
 * save kept for what was already lying about (a thing from a save that kept
 * none starts afresh). What is then done about things that have lain too
 * long is a script: server/scripts/game/world/decay.ts.
 */
export function trackGroundTime(world: World, loop: GameLoop): void {
  world.items.now = () => loop.now();
  const now = loop.now();
  for (const serial of world.items.groundSince.keys())
    world.items.groundSince.set(serial, Math.min(now, world.savedGroundSince.get(serial) ?? now));
  world.savedGroundSince.clear();
}
