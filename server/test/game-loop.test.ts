import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { ManualClock } from '@uojs/protocol';
import type { CharacterRecord } from '../src/world/mobile.ts';
import { GameLoop } from '../src/world/game-loop.ts';
import { Mobile } from '../src/world/mobile.ts';
import { CombatSystem, NpcSystem } from './support/engines.ts';
import { playable } from './support/playable.ts';
import { World } from '../src/world/world.ts';
import { TEST_MAPS, testTerrain } from './support/terrain.ts';

describe('game loop', () => {
  const setup = (): { clock: ManualClock; loop: GameLoop; errors: unknown[] } => {
    const clock = new ManualClock();
    const errors: unknown[] = [];
    const loop = new GameLoop(clock, 50, (error) => errors.push(error));
    loop.start();
    return { clock, loop, errors };
  };

  test('timers fire on the first tick at or after they are due, in due order', () => {
    const { clock, loop } = setup();
    const fired: [string, number][] = [];
    loop.after(120, () => fired.push(['late', clock.time]));
    loop.after(10, () => fired.push(['early', clock.time]));
    loop.after(10, () => fired.push(['early again', clock.time]));
    clock.advance(200);
    assert.deepEqual(fired, [
      ['early', 50],
      ['early again', 50],
      ['late', 150],
    ]);
  });

  test('what can wait is put off from a long tick to the next, and has its share once it has waited', () => {
    // A clock on which the work done takes its time.
    let time = 0;
    const loop = new GameLoop(
      { now: () => time, setTimer: () => 1, clearTimer: () => undefined },
      50,
    );
    const tick = (): void => (loop as unknown as { runTick(): void }).runTick();
    const ran: string[] = [];
    const work = (name: string, ms: number) => (): void => {
      ran.push(name);
      time += ms;
    };
    loop.after(0, work('fight', 30));
    loop.after(0, work('grazing', 5), undefined, true);
    loop.after(0, work('another fight', 1));
    loop.after(0, work('cancelled', 1), undefined, true).cancelled = true;
    tick();
    assert.deepEqual(ran.splice(0), ['fight', 'another fight']);
    // Put off, it comes before what was due after it.
    loop.after(0, work('later', 1), undefined, true);
    tick();
    assert.deepEqual(ran.splice(0), ['grazing', 'later']);
    // With more than there is time for, each tick does its share, and never all that is left at once.
    for (let i = 0; i < 100; i++) loop.after(0, work('grazing', 5), undefined, true);
    const shares: number[] = [];
    while (ran.length < 100 && shares.length < 100) {
      const before = ran.length;
      tick();
      shares.push(ran.length - before);
    }
    assert.deepEqual([...new Set(shares.slice(0, -1))], [3]);
    ran.length = 0;
    // And however long every tick is with other work, what has waited long enough is got through.
    loop.after(0, work('fight', 100));
    for (let i = 0; i < 6; i++) loop.after(10, work('grazing', 5), undefined, true);
    time += 10;
    const grazed: number[] = [];
    for (let i = 0; i < 6; i++) {
      const at = ran.length;
      tick();
      grazed.push(ran.slice(at).filter((one) => one === 'grazing').length);
      // Due before all that waits, so that each tick is long before its turn comes.
      loop.after(0, work('fight', 100));
      const fight = (loop as unknown as { heap: { due: number }[] }).heap;
      fight.find((one) => one.due === time)!.due = -1;
      fight.sort((a, b) => a.due - b.due);
    }
    assert.deepEqual(grazed, [0, 0, 3, 3, 0, 0]);
  });

  test('work done over and over is begun at moments of its own, where the loop spreads it', () => {
    const { loop } = setup();
    assert.equal(loop.phase(1000), 0);
    loop.spreads = true;
    const phases = Array.from({ length: 40 }, () => loop.phase(1000));
    assert.ok(phases.every((ms) => ms >= 0 && ms < 1000));
    // No tick of the twenty in a second has more than its share.
    const ticks = new Array<number>(20).fill(0);
    for (const ms of phases) ticks[Math.floor(ms / 50)]!++;
    assert.ok(Math.max(...ticks) <= 4);
    assert.ok(loop.phase(60_000) < 10_000);
  });

  test('what waits at the start is run before the loop goes round', () => {
    const loop = new GameLoop(new ManualClock(), 50);
    const ran: string[] = [];
    loop.after(0, () => {
      ran.push('set up');
      loop.after(0, () => ran.push('after it'));
    });
    loop.after(100, () => ran.push('later'));
    loop.runWaiting();
    assert.deepEqual(ran, ['set up']);
  });

  test('a cancelled timer does not fire', () => {
    const { clock, loop } = setup();
    let fired = false;
    loop.cancel(loop.after(30, () => (fired = true)));
    clock.advance(500);
    assert.equal(fired, false);
  });

  test('a timer set during a tick waits for the next one, even with no delay', () => {
    const { clock, loop } = setup();
    const ticks: number[] = [];
    const again = (): void => {
      ticks.push(loop.tick);
      if (ticks.length < 3) loop.after(0, again);
    };
    loop.after(0, again);
    clock.advance(1000);
    assert.deepEqual(ticks, [1, 2, 3]);
  });

  test('systems run every tick, and one failure does not stop the others', () => {
    const { clock, loop, errors } = setup();
    let ran = 0;
    loop.onTick(() => {
      throw new Error('broken system');
    });
    loop.onTick(() => ran++);
    loop.after(0, () => {
      throw new Error('broken timer');
    });
    clock.advance(500);
    assert.equal(ran, 10);
    assert.equal(loop.tick, 10);
    assert.equal(errors.length, 11);
  });

  test('stopping the loop stops everything', () => {
    const { clock, loop } = setup();
    let ran = 0;
    loop.onTick(() => ran++);
    clock.advance(100);
    loop.stop();
    clock.advance(1000);
    assert.equal(ran, 2);
  });
});

describe('creatures on the test map, in simulated time', () => {
  const record = (serial: number, x: number, y: number): CharacterRecord => ({
    serial,
    name: 'Watcher',
    female: false,
    body: 400,
    hue: 0,
    map: 0,
    x,
    y,
    z: 0,
    direction: 0,
    str: 10,
    dex: 10,
    int: 10,
  });

  const setup = (): {
    clock: ManualClock;
    world: World;
    npcs: NpcSystem;
    seen: number[];
    watcher: Mobile;
  } => {
    const clock = new ManualClock();
    const world = new World(TEST_MAPS);
    const terrain = testTerrain();
    world.tileData = terrain.data;
    world.map(0).tiles = terrain.tiles;
    const loop = new GameLoop(clock, 50, (error) => {
      throw error;
    });
    loop.start();
    const npcs = new NpcSystem(world, loop);
    playable(world, loop, npcs, new CombatSystem(world, loop, npcs));
    const seen: number[] = [];
    const watcher = new Mobile(record(1, 10, 10));
    watcher.client = { version: undefined, send: (packet) => void seen.push(packet.readUInt8(0)) };
    return { clock, world, npcs, seen, watcher };
  };

  /** The wall at (12,10) and the water at (20,10) are never stood on; the stair at (10,12) raises you by 2. */
  const assertStandable = (mobile: Mobile): void => {
    assert.notDeepEqual([mobile.x, mobile.y], [12, 10], 'standing in the wall');
    assert.equal(
      mobile.z,
      mobile.x === 10 && mobile.y === 12 ? 2 : 0,
      `wrong height at ${mobile.x},${mobile.y}`,
    );
  };

  test('creatures wander near home, obey the terrain, and are shown moving', () => {
    const { clock, world, npcs, seen, watcher } = setup();
    world.add(watcher);
    const rabbits = Array.from({ length: 8 }, () =>
      npcs.spawn('rabbit', { map: 0, x: 11, y: 11, z: 0 }, 3),
    );
    assert.equal(
      seen.filter((id) => id === 0x78).length,
      8,
      'each new creature is shown to the player',
    );

    const visited = new Set<string>();
    for (let second = 0; second < 300; second++) {
      clock.advance(1000);
      for (const rabbit of rabbits) {
        assert.ok(rabbit);
        assertStandable(rabbit);
        // One step past the range is possible before it turns for home.
        assert.ok(
          Math.abs(rabbit.x - 11) <= 4 && Math.abs(rabbit.y - 11) <= 4,
          `strayed to ${rabbit.x},${rabbit.y}`,
        );
        visited.add(`${rabbit.x},${rabbit.y}`);
      }
    }
    assert.ok(visited.size > 20, `only visited ${visited.size} tiles in five minutes`);
    assert.ok(visited.has('10,12'), 'nobody ever climbed the stair');
    assert.ok(seen.filter((id) => id === 0x77).length > 100, 'movement was not broadcast');
  });

  test('a creature placed by hand has no home to keep to: it wanders off, keeps so through a save, and keeps to a home once given one', () => {
    const { clock, world, npcs, watcher } = setup();
    world.add(watcher);
    const placed = Array.from({ length: 8 }, () =>
      npcs.spawn('rabbit', { map: 0, x: 30, y: 30, z: 0 }, 3, undefined, { roams: true }),
    );
    let farthest = 0;
    for (let second = 0; second < 600; second++) {
      clock.advance(1000);
      for (const one of placed) {
        assert.ok(one);
        farthest = Math.max(farthest, Math.abs(one.x - 30), Math.abs(one.y - 30));
      }
    }
    // A home range of three would keep them within four tiles.
    assert.ok(farthest > 6, `the farthest any went was ${farthest} tiles`);

    // Saved and made again, it still roams; a spawner's or a script's creature never did.
    const one = placed[0]!;
    assert.equal(npcs.saveOf(one).roams, true);
    const kept = npcs.saveOf(npcs.spawn('rabbit', { map: 0, x: 30, y: 30, z: 0 }, 3)!);
    assert.equal(kept.roams, undefined);
    const again = npcs.restore({ ...npcs.saveOf(one), serial: one.serial + 100_000 });
    assert.equal(again?.npc?.roams, true);
  });

  test('creatures nobody can see stand still', () => {
    const { clock, npcs } = setup();
    const rabbit = npcs.spawn('rabbit', { map: 0, x: 11, y: 11, z: 0 }, 3);
    assert.ok(rabbit);
    const facing = rabbit.direction;
    clock.advance(120_000);
    assert.deepEqual([rabbit.x, rabbit.y, rabbit.direction], [11, 11, facing]);
  });

  test('a spawner fills up, refills after its respawn time, and never places a creature in a wall', () => {
    const { clock, world, npcs, watcher } = setup();
    world.add(watcher);
    const spawner = world.addSpawner({
      kind: 'chicken',
      count: 5,
      map: 0,
      x: 11,
      y: 10,
      z: 0,
      range: 2,
      respawnSeconds: 30,
    });
    clock.advance(10_000);
    assert.equal(npcs.npcs.size, 5);
    for (const chicken of npcs.npcs) assertStandable(chicken);

    const [victim] = npcs.npcs;
    assert.ok(victim);
    npcs.remove(victim);
    clock.advance(20_000);
    assert.equal(npcs.npcs.size, 4, 'respawned before its time');
    clock.advance(15_000);
    assert.equal(npcs.npcs.size, 5);

    world.deleteSpawner(spawner.id);
    clock.advance(2000);
    assert.equal(npcs.npcs.size, 0, 'creatures outlived their spawner');
  });

  test('a spawner changed where it is: fewer takes the extra away, more fills at once, a new creature makes them again', () => {
    const { clock, world, npcs, watcher } = setup();
    world.add(watcher);
    const spawner = world.addSpawner({
      kind: 'chicken',
      count: 4,
      map: 0,
      x: 11,
      y: 10,
      z: 0,
      range: 2,
      respawnSeconds: 600,
    });
    clock.advance(10_000);
    assert.equal(npcs.npcs.size, 4);
    world.changeSpawner(spawner.id, { count: 2 });
    clock.advance(10);
    assert.equal(npcs.npcs.size, 2, 'the extra stayed');
    // More fills without waiting for the respawn time.
    world.changeSpawner(spawner.id, { count: 3 });
    clock.advance(5000);
    assert.equal(npcs.npcs.size, 3);
    world.changeSpawner(spawner.id, { kind: 'rabbit' });
    clock.advance(5000);
    assert.deepEqual(
      [...npcs.npcs].map((one) => one.npc?.kind),
      ['rabbit', 'rabbit', 'rabbit'],
    );
    assert.equal(world.spawners.get(spawner.id)?.kind, 'rabbit');
  });

  test('spawners with many creatures to make between them make a hundred a tick, so that the server is not held', () => {
    const { clock, world, npcs } = setup();
    const spawners = Array.from({ length: 250 }, () =>
      world.addSpawner({
        kind: 'chicken',
        count: 1,
        map: 0,
        x: 11,
        y: 10,
        z: 0,
        range: 2,
        respawnSeconds: 30,
      }),
    );
    // The spawners are looked at each second: the first hundred on that tick, the next on the tick after.
    clock.advance(1000);
    assert.equal(npcs.npcs.size, 100);
    clock.advance(50);
    assert.equal(npcs.npcs.size, 200);
    // One taken away before its turn in the round makes nothing.
    world.deleteSpawner(spawners.at(-1)!.id);
    clock.advance(50);
    assert.equal(npcs.npcs.size, 249);
    // And the round ends there: each has its one, and none makes another.
    clock.advance(5000);
    assert.equal(npcs.npcs.size, 249);
  });

  test('an unknown creature is not spawned', () => {
    const { npcs } = setup();
    assert.equal(npcs.spawn('dragonfly', { map: 0, x: 11, y: 11, z: 0 }), undefined);
  });
});
