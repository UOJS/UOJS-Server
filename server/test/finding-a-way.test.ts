import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { ItemRecord } from '../src/world/item.ts';
import { findPath } from '../src/world/pathfinding.ts';
import { World } from '../src/world/world.ts';
import { DOOR_CLOSED, FLOOR, SIZE, STAIR, TEST_MAPS, testTerrain } from './support/terrain.ts';

/** The same every run. */
function chance(seed: number): (below: number) => number {
  return (below) => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    return Math.floor(((seed >>> 8) / 0x800000) * below);
  };
}

function worldWithTerrain(): World {
  const world = new World(TEST_MAPS);
  const { tiles, data } = testTerrain();
  world.tileData = data;
  world.map(0).tiles = tiles;
  return world;
}

const ground = (x: number, y: number, z = 0) => ({ kind: 'world' as const, map: 0, x, y, z });

describe('finding a way', () => {
  /** How many steps the shortest way takes to stand beside a goal, by trying every step from every tile in turn. */
  function shortest(
    world: World,
    from: { map: number; x: number; y: number; z: number },
    goal: { x: number; y: number },
  ): number | undefined {
    const gait = world.gaitOf(from);
    const seen = new Set<number>([from.x * SIZE + from.y]);
    let edge = [{ map: 0, x: from.x, y: from.y, z: from.z }];
    for (let steps = 0; edge.length > 0; steps++) {
      if (edge.some((at) => Math.max(Math.abs(at.x - goal.x), Math.abs(at.y - goal.y)) <= 1))
        return steps;
      const next: typeof edge = [];
      for (const at of edge)
        for (let direction = 0; direction < 8; direction++) {
          const to = world.tryStep(at, direction, gait);
          if (!to || Math.abs(to.x - from.x) > 20 || Math.abs(to.y - from.y) > 20) continue;
          if (seen.has(to.x * SIZE + to.y)) continue;
          seen.add(to.x * SIZE + to.y);
          next.push({ map: 0, ...to });
        }
      edge = next;
    }
    return undefined;
  }

  test('every step of a way is one that may be taken, and no way is shorter, among doors, floors and stairs', () => {
    const R = chance(3);
    let [found, none] = [0, 0];
    for (let round = 0; round < 50; round++) {
      const world = worldWithTerrain();
      const [cx, cy] = [5 + R(SIZE - 10), 5 + R(SIZE - 10)];
      const near = (): [number, number] => [
        Math.max(0, Math.min(SIZE - 1, cx + R(17) - 8)),
        Math.max(0, Math.min(SIZE - 1, cy + R(17) - 8)),
      ];
      // One round in four the goal is shut in by a ring of doors, with some asking from within it.
      const shut = round % 4 === 0;
      if (shut)
        for (let i = -3; i <= 3; i++)
          for (const [dx, dy] of [
            [i, -3],
            [i, 3],
            [-3, i],
            [3, i],
          ] as const)
            world.items.create(DOOR_CLOSED, ground(cx + dx, cy + dy));
      for (let i = 0; i < 60 + R(100); i++) {
        const id = [DOOR_CLOSED, DOOR_CLOSED, DOOR_CLOSED, STAIR, FLOOR][R(5)] as number;
        world.items.create(id, ground(...near(), id === FLOOR ? R(4) : 0));
      }
      for (let i = 0; i < 25; i++) {
        const [x, y] = near();
        const [goalX, goalY] = shut ? [cx, cy] : near();
        const z = world.standableZ(0, x, y);
        if (z === undefined) continue;
        // A person, who needs both corners of a diagonal clear; a creature, which needs one; a ghost, through doors.
        const from = { map: 0, x, y, z, ...[{}, { npc: {} }, { dead: true }][i % 3] };
        // Enough tiles looked at that it is never for want of them that no way is found.
        const way = findPath(world, from, { x: goalX, y: goalY }, 5000);
        assert.equal(way?.length, shortest(world, from, { x: goalX, y: goalY }));
        if (!way) {
          none++;
          continue;
        }
        if (way.length > 1) found++;
        const gait = world.gaitOf(from);
        let at = { map: 0, x, y, z };
        for (const direction of way) {
          const to = world.tryStep(at, direction, gait);
          assert.ok(to, `a step ${direction} from ${at.x},${at.y} that cannot be taken`);
          at = { map: 0, ...to };
        }
        assert.ok(Math.max(Math.abs(at.x - goalX), Math.abs(at.y - goalY)) <= 1);
      }
    }
    assert.ok(found > 200 && none > 50, `ways ${found}, none ${none}`);
  });

  test('a door shut since the last way was found is gone round', () => {
    const world = worldWithTerrain();
    const from = { map: 0, x: 50, y: 50, z: 0, npc: {} };
    assert.deepEqual(findPath(world, from, { x: 50, y: 45 }), [0, 0, 0, 0]);
    const doors = [48, 49, 50, 51, 52].map((x) => world.items.create(DOOR_CLOSED, ground(x, 48)));
    const round = findPath(world, from, { x: 50, y: 45 });
    assert.ok(round && round.length > 4);
    world.items.setItemId(doors[2] as ItemRecord, DOOR_CLOSED + 1);
    assert.deepEqual(findPath(world, from, { x: 50, y: 45 }), [0, 0, 0, 0], 'through it, open');
  });

  test('the edge of the map ends it, with terrain and without', () => {
    for (const world of [worldWithTerrain(), new World(TEST_MAPS)]) {
      const way = findPath(world, { map: 0, x: 0, y: 0, z: 0 }, { x: 5, y: 0 });
      assert.equal(way?.length, 4);
      assert.equal(
        findPath(world, { map: 0, x: SIZE - 1, y: 60, z: 0 }, { x: 55, y: 60 })?.length,
        7,
      );
    }
  });
});

describe('what lies on a tile', () => {
  /** The same question asked of everything there is. */
  const all = (world: World, x: number, y: number): number[] =>
    [...world.items.all()]
      .filter((item) => item.place.kind === 'world' && item.place.x === x && item.place.y === y)
      .map((item) => item.serial)
      .sort((a, b) => a - b);
  const at = (world: World, x: number, y: number): number[] =>
    world.items.at(0, x, y).map((item) => item.serial);

  test('is right however things are put down, moved, picked up, set aside and deleted', () => {
    const R = chance(9);
    const world = new World(TEST_MAPS);
    const pack = world.items.create(0xe75, { kind: 'equipped', parent: 1, layer: 21 });
    const things: ItemRecord[] = [];
    let aside: ItemRecord[] = [];
    for (let i = 0; i < 6000; i++) {
      const spot = ground(R(20), R(4), R(3));
      const which = things.length ? R(things.length) : 0;
      const thing = things[which];
      const here = thing !== undefined && world.items.get(thing.serial) === thing;
      const what = R(10);
      if (what < 3 || !thing) things.push(world.items.create(0xeed, spot));
      else if (what < 6 && here) world.items.move(thing, spot);
      else if (what === 6 && here)
        world.items.move(thing, { kind: 'container', parent: pack.serial, x: 0, y: 0 });
      else if (what === 7 && here) {
        world.items.delete(thing);
        things.splice(which, 1);
      } else if (what === 8 && here) aside.push(...world.items.setAside(thing));
      else if (what === 9) {
        world.items.putBack(aside);
        aside = [];
      }
      const { x, y } = spot;
      assert.deepEqual(
        at(world, x, y).sort((a, b) => a - b),
        all(world, x, y),
      );
    }
    for (let x = 0; x < 20; x++)
      for (let y = 0; y < 4; y++)
        assert.deepEqual(
          at(world, x, y).sort((a, b) => a - b),
          all(world, x, y),
        );
  });

  test('is told apart from what lies on another map, however large a map is, and from what is off its edge', () => {
    const world = new World(TEST_MAPS);
    const spots = [0, 1, 2].flatMap((map) =>
      [-2, -1, 0, 1, 7, 8, 50, 8191, 8192, 8193, 16384, 65535].flatMap((x) =>
        [-1, 0, 50, 8191, 8192, 12000, 65535].map((y) => ({ map, x, y })),
      ),
    );
    const items = spots.map((spot) => world.items.create(0xeed, { kind: 'world', ...spot, z: 0 }));
    spots.forEach(({ map, x, y }, i) => assert.deepEqual(world.items.at(map, x, y), [items[i]]));
  });

  test('is told in the order it came, and may be cleared away by whoever goes through it', () => {
    const world = new World(TEST_MAPS);
    const [a, b, c] = [3, 4, 4].map((x) => world.items.create(0xeed, ground(x, 3))) as [
      ItemRecord,
      ItemRecord,
      ItemRecord,
    ];
    world.items.move(a, ground(4, 3));
    assert.deepEqual(world.items.at(0, 4, 3), [b, c, a]);
    // Raised where it lies, it keeps its turn.
    world.items.move(b, ground(4, 3, 5));
    assert.deepEqual(world.items.at(0, 4, 3), [b, c, a]);
    const gone: ItemRecord[] = [];
    for (const item of world.items.at(0, 4, 3)) {
      world.items.delete(item);
      gone.push(item);
    }
    assert.deepEqual(gone, [b, c, a]);
    assert.deepEqual(world.items.at(0, 4, 3), []);
  });
});
