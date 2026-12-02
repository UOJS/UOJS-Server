import { createLogger } from '../../src/log.ts';
import { ScriptSystem } from '../../src/scripting/runtime.ts';
import type { GameLoop } from '../../src/world/game-loop.ts';
import type { World } from '../../src/world/world.ts';
import { AfflictionSystem, type CombatSystem, type NpcSystem } from './engines.ts';
import { withGame } from './game.ts';

/**
 * Gives a world assembled by hand the game itself: the fight, magic, the law
 * and the rest are scripts, and a world without them is one where nothing is
 * hurt and nothing mends. For a test that builds only the parts it is about.
 */
export function playable(
  world: World,
  loop: GameLoop,
  npcs: NpcSystem,
  combat: CombatSystem,
): ScriptSystem {
  const scripts = new ScriptSystem({
    world,
    loop,
    npcs,
    combat,
    afflictions: new AfflictionSystem(world, loop, combat),
    log: createLogger('silent'),
    teleport: (mobile, to) => world.relocate(mobile, to),
  });
  npcs.scripts = scripts;
  withGame(scripts);
  void scripts.load(null);
  return scripts;
}
