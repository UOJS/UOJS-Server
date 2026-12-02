import type { GameLoop } from './game-loop.ts';
import type { World } from './world.ts';

/**
 * How long each thing has lain on the ground.
 *
 * The world stamps an item when it is put down. This gives it the game's
 * clock to stamp with, and a fresh stamp for whatever was already lying
 * about before the clock existed. What is then done about things that have
 * lain too long is a script: server/scripts/game/world/decay.ts.
 *
 * The clock is kept in memory, so a restart gives everything on the ground
 * a fresh start. ServUO saves the time each item last moved; that costs a
 * column and a write per drop for a difference nobody would notice.
 */
export function trackGroundTime(world: World, loop: GameLoop): void {
  world.items.now = () => loop.now();
  for (const serial of world.items.groundSince.keys())
    world.items.groundSince.set(serial, loop.now());
}
