import { performance } from 'node:perf_hooks';
import { ManualClock } from '@uojs/protocol';
import { GameLoop } from '../../src/world/game-loop.ts';
import { Mobile } from '../../src/world/mobile.ts';
import { World } from '../../src/world/world.ts';
import { CombatSystem, NpcSystem } from './engines.ts';
import { playable } from './playable.ts';
import { TEST_MAPS } from './terrain.ts';

/**
 * How long a tick of the game takes with a crowd of creatures awake: not a
 * test, a measurement. The fight, how creatures think and the colour of
 * every name are scripts asked through handles, and this is what that costs.
 *
 *     npm run bench
 *
 * Each case is a minute of the game, a tick at a time, with players standing
 * in the middle of the crowd so that every creature is awake and every step
 * is sent to someone. A tick has 50 ms to spend.
 */
const TICK_MS = 50;

function run(name: string, kind: string, creatures: number, players: number): void {
  const clock = new ManualClock();
  const world = new World(TEST_MAPS);
  const loop = new GameLoop(clock, TICK_MS, (error) => {
    throw error;
  });
  const npcs = new NpcSystem(world, loop);
  const combat = new CombatSystem(world, loop, npcs);
  npcs.combat = combat;
  const scripts = playable(world, loop, npcs, combat);
  loop.start();

  let packets = 0;
  const watchers: Mobile[] = [];
  for (let i = 0; i < players; i++) {
    const record = {
      serial: i + 1,
      name: `P${i + 1}`,
      female: false,
      body: 400,
      hue: 0,
      map: 0,
      x: 60 + (i % 3) * 2,
      y: 60 + Math.floor(i / 3) * 2,
      z: 0,
      direction: 0,
      str: 100,
      dex: 100,
      int: 100,
    };
    world.addCharacter(record);
    const mobile = new Mobile(record);
    mobile.client = { version: undefined, send: () => void packets++ };
    world.add(mobile);
    watchers.push(mobile);
  }
  // A crowd about the players: within sight of them, and for the hostile within reach of a charge.
  const side = Math.ceil(Math.sqrt(creatures));
  for (let i = 0; i < creatures; i++)
    npcs.spawn(
      kind,
      {
        map: 0,
        x: 60 - Math.floor(side / 2) + (i % side),
        y: 60 - Math.floor(side / 2) + Math.floor(i / side),
        z: 0,
      },
      8,
    );

  const ticks = (60 * 1000) / TICK_MS;
  const took: number[] = [];
  for (let tick = 0; tick < ticks; tick++) {
    // Nobody dies of it: what is measured is the fight going on, not its end.
    for (const watcher of watchers) watcher.hits = watcher.hitsMax;
    const before = performance.now();
    clock.advance(TICK_MS);
    took.push(performance.now() - before);
  }
  took.sort((a, b) => a - b);
  const total = took.reduce((sum, ms) => sum + ms, 0);
  const at = (share: number): string =>
    (took[Math.min(took.length - 1, Math.floor(took.length * share))] ?? 0).toFixed(2);
  const fighting = [...npcs.npcs].filter((mobile) => mobile.combatant).length;
  console.log(
    `${name.padEnd(34)} mean ${(total / ticks).toFixed(2).padStart(6)} ms  median ${at(0.5).padStart(6)}  99th ${at(0.99).padStart(6)}  worst ${at(1).padStart(6)}  ` +
      `${String(Math.round(packets / 60)).padStart(6)} packets/s  ${fighting} fighting  ${scripts.errors.length} script errors`,
  );
}

console.log(`A minute of the game, ${TICK_MS} ms to the tick:`);
run('nothing at all', 'cow', 0, 1);
run('300 cows grazing, 1 player', 'cow', 300, 1);
run('300 cows grazing, 6 players', 'cow', 300, 6);
run('100 orcs on 1 player', 'orc', 100, 1);
run('300 orcs on 1 player', 'orc', 300, 1);
run('300 orcs on 6 players', 'orc', 300, 6);
run('600 orcs on 6 players', 'orc', 600, 6);
