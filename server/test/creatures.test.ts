import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { ManualClock } from '@uojs/protocol';
import { ChangeLog } from '../src/storage/change-log.ts';
import { CombatSystem } from './support/engines.ts';
import { GameLoop } from '../src/world/game-loop.ts';
import { ItemIndex, TRANSIENT_MOBILE_BASE } from '../src/world/item.ts';
import { Mobile, type CharacterRecord } from '../src/world/mobile.ts';
import { NpcSystem } from './support/engines.ts';
import { playable } from './support/playable.ts';
import { findPath } from '../src/world/pathfinding.ts';
import { World } from '../src/world/world.ts';
import { TEST_MAPS, testTerrain } from './support/terrain.ts';

const GOLD = 0x0eed,
  PACK = 0x0e75,
  CORPSE = 0x2006;

function terrainWorld(): World {
  const world = new World(TEST_MAPS);
  const terrain = testTerrain();
  world.tileData = terrain.data;
  world.map(0).tiles = terrain.tiles;
  return world;
}

describe('items that are not saved', () => {
  const setup = (): { changes: ChangeLog; items: ItemIndex } => {
    const changes = new ChangeLog();
    return { changes, items: new ItemIndex(changes) };
  };

  test('a corpse and what is in it are never marked for saving', () => {
    const { changes, items } = setup();
    const corpse = items.create(CORPSE, { kind: 'world', map: 0, x: 5, y: 5, z: 0 }, 205, 0, true);
    const loot = items.create(GOLD, { kind: 'container', parent: corpse.serial, x: 1, y: 1 }, 20);
    items.setAmount(loot, 25);
    assert.equal(loot.transient, true);
    assert.equal(changes.size, 0);
    items.delete(corpse);
    assert.equal(changes.size, 0);
    assert.equal(items.size, 0);
  });

  test('what a creature wears is not saved, and what a player wears is', () => {
    const { changes, items } = setup();
    const robe = items.create(0x1f03, {
      kind: 'equipped',
      parent: TRANSIENT_MOBILE_BASE + 7,
      layer: 22,
    });
    assert.equal(robe.transient, true);
    assert.equal(changes.size, 0);
    const shirt = items.create(0x1517, { kind: 'equipped', parent: 3, layer: 5 });
    assert.equal(shirt.transient, undefined);
    assert.deepEqual([...changes.items], [shirt]);
  });

  test('loot becomes a saved item when it reaches a pack, by way of the cursor', () => {
    const { changes, items } = setup();
    const pack = items.create(PACK, { kind: 'equipped', parent: 3, layer: 21 });
    const corpse = items.create(CORPSE, { kind: 'world', map: 0, x: 5, y: 5, z: 0 }, 205, 0, true);
    const loot = items.create(GOLD, { kind: 'container', parent: corpse.serial, x: 1, y: 1 }, 20);
    changes.clear();

    items.move(loot, { kind: 'held', by: 3 });
    assert.equal(loot.transient, true, 'still unsaved on the cursor');
    assert.equal(changes.size, 0);

    items.move(loot, { kind: 'container', parent: pack.serial, x: 5, y: 5 });
    assert.equal(loot.transient, undefined);
    assert.deepEqual([...changes.items], [loot]);
  });

  test('a saved item put into a corpse is taken out of the save, with its contents', () => {
    const { changes, items } = setup();
    const corpse = items.create(CORPSE, { kind: 'world', map: 0, x: 5, y: 5, z: 0 }, 205, 0, true);
    const bag = items.create(PACK, { kind: 'world', map: 0, x: 5, y: 6, z: 0 });
    const coin = items.create(GOLD, { kind: 'container', parent: bag.serial, x: 1, y: 1 }, 3);
    changes.clear();

    items.move(bag, { kind: 'container', parent: corpse.serial, x: 2, y: 2 });
    assert.deepEqual([bag.transient, coin.transient], [true, true]);
    assert.equal(changes.items.size, 0);
    assert.deepEqual([...changes.deletedItems].sort(), [bag.serial, coin.serial].sort());

    // And dropping it on the ground makes it, and what it holds, saved again.
    items.move(bag, { kind: 'world', map: 0, x: 5, y: 6, z: 0 });
    assert.deepEqual(new Set(changes.items), new Set([bag, coin]));
  });
});

describe('pathfinding on the test map', () => {
  const world = terrainWorld();

  /** Walks a path with the real step check and returns where it ends. */
  const follow = (
    from: { x: number; y: number; z: number },
    path: number[],
  ): { x: number; y: number } => {
    let at = { map: 0, ...from };
    for (const direction of path) {
      const step = world.tryStep(at, direction);
      assert.ok(step, `path step ${direction} from ${at.x},${at.y} is blocked`);
      at = { map: 0, ...step };
    }
    return at;
  };

  test('finds a way round a wall that blocks the straight line', () => {
    // The wall runs from (20,30) to (20,38); start and goal are level with its middle.
    const start = { map: 0, x: 18, y: 34, z: 0 };
    assert.equal(
      world.tryStep({ ...start, x: 19 }, 2),
      undefined,
      'the wall should block going east',
    );
    const path = findPath(world, start, { x: 23, y: 34 });
    assert.ok(path);
    assert.ok(path.length >= 7 && path.length <= 12, `path of ${path.length} steps`);
    const end = follow(start, path);
    assert.ok(Math.abs(end.x - 23) <= 1 && Math.abs(end.y - 34) <= 1, `ended at ${end.x},${end.y}`);
  });

  test('is empty when already beside the goal, and gives up on unreachable or distant goals', () => {
    assert.deepEqual(findPath(world, { map: 0, x: 18, y: 34, z: 0 }, { x: 19, y: 35 }), []);
    assert.equal(
      findPath(world, { map: 0, x: 2, y: 2, z: 0 }, { x: 60, y: 60 }),
      undefined,
      'too far',
    );
    // The top of the cliff at (30,10) cannot be stood beside from above, but tiles next to it can be reached.
    assert.ok(findPath(world, { map: 0, x: 26, y: 10, z: 0 }, { x: 30, y: 10 }));
    assert.equal(
      findPath(world, { map: 0, x: 18, y: 34, z: 0 }, { x: 23, y: 34 }, 5),
      undefined,
      'search limit',
    );
  });
});

describe('a hostile creature in simulated time', () => {
  const record = (x: number, y: number): CharacterRecord => ({
    serial: 1,
    name: 'Prey',
    female: false,
    body: 400,
    hue: 0,
    map: 0,
    x,
    y,
    z: 0,
    direction: 0,
    str: 100,
    dex: 10,
    int: 10,
  });

  test('does not notice a player through a wall; once roused it walks round, attacks, and leaves gold on its corpse when killed', () => {
    const clock = new ManualClock();
    const world = terrainWorld();
    const loop = new GameLoop(clock, 50, (error) => {
      throw error;
    });
    const npcs = new NpcSystem(world, loop);
    const combat = new CombatSystem(world, loop, npcs);
    playable(world, loop, npcs, combat);
    npcs.combat = combat;
    loop.start();

    const player = new Mobile(record(23, 34));
    const seen: number[] = [];
    player.client = { version: undefined, send: (packet) => void seen.push(packet.readUInt8(0)) };
    world.add(player);

    // Near enough to the player (5 tiles) but on the other side of the wall, where it cannot see them.
    const orc = npcs.spawn('orc', { map: 0, x: 18, y: 34, z: 0 }, 2);
    assert.ok(orc);
    clock.advance(15_000);
    assert.equal(orc.combatant, undefined, 'it saw through the wall');
    // Roused, as by an arrow from somewhere, it knows where to go.
    combat.attack(orc, player);
    clock.advance(15_000);
    assert.equal(orc.combatant, player);
    assert.ok(
      Math.abs(orc.x - player.x) <= 1 && Math.abs(orc.y - player.y) <= 1,
      `orc stuck at ${orc.x},${orc.y}`,
    );
    assert.ok(player.hits < player.hitsMax, 'the orc never landed a blow');
    assert.ok(seen.includes(0x0b), 'no damage was shown');

    combat.kill(orc);
    assert.equal(npcs.npcs.size, 0);
    const corpse = world.items.inRange(0, orc.x, orc.y, 0).find((i) => i.itemId === CORPSE);
    // A creature's body and its loot are saved, to lie on over a restart until their time is up.
    assert.ok(corpse && !corpse.transient, 'a corpse');
    const [gold] = world.items.childrenOf(corpse.serial);
    assert.ok(gold && gold.itemId === GOLD && gold.amount >= 30 && gold.amount <= 70);
    assert.ok(world.changes.items.has(corpse), 'the corpse was not marked for saving');
    assert.ok(world.changes.items.has(gold), 'its loot was not marked for saving');

    // Seven minutes, as the game has it.
    clock.advance(419_000);
    assert.ok(world.items.size > 0, 'the corpse decayed early');
    clock.advance(2000);
    assert.equal(world.items.size, 0, 'the corpse did not decay');
  });
});

describe('a creature with no player near', () => {
  const record = (serial: number, x: number, y: number): CharacterRecord => ({
    serial,
    name: `Walker ${serial}`,
    female: false,
    body: 400,
    hue: 0,
    map: 0,
    x,
    y,
    z: 0,
    direction: 0,
    str: 100,
    dex: 10,
    int: 10,
  });
  const scene = () => {
    const clock = new ManualClock();
    const world = terrainWorld();
    const loop = new GameLoop(clock, 50, (error) => {
      throw error;
    });
    const npcs = new NpcSystem(world, loop);
    const combat = new CombatSystem(world, loop, npcs);
    playable(world, loop, npcs, combat);
    npcs.combat = combat;
    loop.start();
    return { clock, world, loop, npcs };
  };

  test('sleeps without a timer of its own, and is woken on the next tick by a player who arrives, however they come', () => {
    const { clock, world, loop, npcs } = scene();
    const cow = npcs.spawn('cow', { map: 0, x: 10, y: 10, z: 0 }, 4);
    assert.ok(cow);
    const waiting = (): number => (loop as unknown as { heap: unknown[] }).heap.length;
    // Past what the scripts do once soon after they start, which has timers of its own.
    clock.advance(60_000);
    const asleep = waiting();
    const where = { x: cow.x, y: cow.y, direction: cow.direction };
    clock.advance(120_000);
    assert.deepEqual(
      { x: cow.x, y: cow.y, direction: cow.direction },
      where,
      'it moved in its sleep',
    );
    assert.equal(waiting(), asleep, 'a sleeper kept a timer of its own');

    // A player comes into the world within its 24 tiles: it has a thought within a tick, not seconds later.
    const player = new Mobile(record(1, 14, 10));
    world.add(player);
    clock.advance(60);
    assert.equal(
      waiting(),
      asleep + 1,
      'it was not woken at once by a player coming into the world',
    );

    // The player goes far off: at its next thought it sleeps again.
    world.relocate(player, { x: 60, y: 60, z: 0 });
    clock.advance(20_000);
    assert.equal(waiting(), asleep, 'it stayed awake with nobody near');

    // And comes back by a step, as by any other way of being put somewhere.
    world.relocate(player, { x: 30, y: 10, z: 0 });
    clock.advance(60);
    assert.equal(waiting(), asleep + 1, 'it was not woken by a player stepping within reach');
  });

  test('is found by the slow round even if nothing told of the two coming together', () => {
    const { clock, world, loop, npcs } = scene();
    const player = new Mobile(record(1, 60, 60));
    world.add(player);
    const cow = npcs.spawn('cow', { map: 0, x: 10, y: 10, z: 0 }, 4);
    assert.ok(cow);
    const waiting = (): number => (loop as unknown as { heap: unknown[] }).heap.length;
    // Past what the scripts do once soon after they start, which has timers of its own.
    clock.advance(60_000);
    const asleep = waiting();
    // The creature is carried to where the player stands: no player has come anywhere.
    world.relocate(cow, { x: 58, y: 60, z: 0 });
    // With one sleeper the round comes to it within a second or two (with many, to each about twice a minute).
    clock.advance(2_500);
    assert.equal(waiting(), asleep + 1, 'the round did not find it beside a player');
  });
});

describe('who is near, asked of the players alone', () => {
  const record = (serial: number, x: number, y: number): CharacterRecord => ({
    serial,
    name: `Walker ${serial}`,
    female: false,
    body: 400,
    hue: 0,
    map: 0,
    x,
    y,
    z: 0,
    direction: 0,
    str: 100,
    dex: 10,
    int: 10,
  });

  test('a player within the square counts, on that map only, and no longer once gone or moved away', () => {
    const world = terrainWorld();
    assert.equal(world.playerNear(0, 20, 20, 24), false);
    const player = new Mobile(record(1, 44, 20));
    world.add(player);
    assert.equal(world.playerNear(0, 20, 20, 24), true, 'at 24 tiles');
    assert.equal(world.playerNear(0, 19, 20, 24), false, 'at 25 tiles');
    assert.equal(world.playerNear(1, 20, 20, 24), false, 'on another map');
    world.relocate(player, { x: 60, y: 60, z: 0 });
    assert.equal(world.playerNear(0, 20, 20, 24), false, 'after moving away');
    assert.equal(world.playerNear(0, 60, 60, 0), true, 'where they went');
    world.remove(player);
    assert.equal(world.playerNear(0, 60, 60, 24), false, 'after leaving the world');
    assert.equal(world.players.size, 0);
  });

  test('every way a player comes to be somewhere is told, and a creature is not', () => {
    const world = terrainWorld();
    const told: number[] = [];
    world.placed = (mobile) => void told.push(mobile.serial);
    const player = new Mobile(record(1, 10, 10));
    world.add(player);
    world.relocate(player, { x: 11, y: 10, z: 0 });
    const creature = new Mobile(record(2, 12, 10));
    creature.npc = { kind: 'cow' } as Mobile['npc'];
    world.add(creature);
    world.relocate(creature, { x: 13, y: 10, z: 0 });
    assert.deepEqual(told, [1, 1]);
  });

  test('who is told what happens at a spot: the players being played who have it in sight', () => {
    const world = terrainWorld();
    const client = { version: undefined, send: () => undefined };
    const near = new Mobile(record(1, 38, 20));
    near.client = client;
    const far = new Mobile(record(2, 39, 20));
    far.client = client;
    // One lingering after leaving has no client to be told; nor has a creature.
    const lingering = new Mobile(record(3, 21, 20));
    const creature = new Mobile(record(4, 20, 21));
    creature.npc = { kind: 'cow' } as Mobile['npc'];
    for (const mobile of [near, far, lingering, creature]) world.add(mobile);
    const told = (map: number, x: number, y: number): number[] =>
      world
        .watchersOf(map, x, y)
        .map((mobile) => mobile.serial)
        .sort();
    assert.deepEqual(told(0, 20, 20), [1], 'at 18 tiles, and not at 19');
    assert.deepEqual(told(0, 38, 20), [1, 2], 'a player is among those told of their own spot');
    assert.deepEqual(told(1, 20, 20), [], 'on another map');
    world.relocate(far, { x: 20, y: 38, z: 0 });
    assert.deepEqual(told(0, 20, 20), [1, 2], 'after coming near');
    world.remove(near);
    assert.deepEqual(told(0, 20, 20), [2], 'after one has left the world');
  });
});

describe('the handle scripts know a being by', () => {
  test('holds only its mobile: what it can do is shared by every handle, and says so when taken off one', () => {
    const clock = new ManualClock();
    const world = terrainWorld();
    const loop = new GameLoop(clock, 50, (error) => {
      throw error;
    });
    const npcs = new NpcSystem(world, loop);
    const combat = new CombatSystem(world, loop, npcs);
    playable(world, loop, npcs, combat);
    npcs.combat = combat;
    const cow = npcs.spawn('cow', { map: 0, x: 10, y: 10, z: 0 }, 4);
    const orc = npcs.spawn('orc', { map: 0, x: 40, y: 40, z: 0 }, 4);
    assert.ok(cow && orc && world.handleOf);
    type Handle = { serial: number; x: number; kind: string; skill(name: string): number };
    const a = world.handleOf(cow) as Handle;
    const b = world.handleOf(orc) as Handle;
    assert.equal(world.handleOf(cow), a, 'a mobile has one handle');
    assert.deepEqual([a.serial, b.serial], [cow.serial, orc.serial]);
    assert.deepEqual([a.kind, b.kind], ['cow', 'orc']);
    // Of its own it shows only where it stands, so that a being spread into an object gives its place; the same functions are behind both.
    assert.deepEqual({ ...a }, { map: 0, x: 10, y: 10, z: 0 });
    assert.equal(a.skill, b.skill);
    assert.equal(Object.getPrototypeOf(a), Object.getPrototypeOf(b));
    // It follows its mobile.
    world.relocate(cow, { x: 12, y: 10, z: 0 });
    assert.equal(a.x, 12);
    // A copy made over it with one member replaced still acts for the same creature (a pet's ability is handed one).
    const masked = Object.create(a) as Handle;
    masked.skill = () => 77;
    assert.equal(masked.skill('Wrestling'), 77);
    assert.equal(masked.serial, cow.serial);
    assert.equal(Object.hasOwn(a, 'skill'), false, 'the copy changed the handle it was made over');
    // Taken off its handle and called alone, a member says what is wrong.
    const { skill } = a;
    assert.throws(() => skill('Wrestling'), /called apart from the being/);
  });
});
