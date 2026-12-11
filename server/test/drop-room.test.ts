import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { drop, lift } from '../src/world/inventory.ts';
import { Mobile } from '../src/world/mobile.ts';
import { roomToLie } from '../src/world/movement.ts';
import { World } from '../src/world/world.ts';
import { DOOR_CLOSED, TEST_MAPS, WALL, testTerrain } from './support/terrain.ts';

const PACK = 0x0e75;
const GOLD = 0x0eed;
const NO_CONTAINER = 0xffffffff;

/** The test map: a wall at (12,10), a stair at (10,12), ground raised to twenty at (30..31, 10..11). */
function terrainWorld(): World {
  const world = new World(TEST_MAPS);
  const terrain = testTerrain();
  world.tileData = terrain.data;
  world.map(0).tiles = terrain.tiles;
  return world;
}

function person(world: World, x: number, y: number, accessLevel = 0, z = 0): Mobile {
  const record = {
    serial: 1,
    name: 'Pat',
    female: false,
    body: 400,
    hue: 0,
    map: 0,
    x,
    y,
    z,
    direction: 0,
    str: 50,
    dex: 50,
    int: 10,
    skills: {},
  };
  world.addCharacter(record);
  const mobile = new Mobile(record);
  mobile.client = { version: undefined, send: () => undefined };
  mobile.accessLevel = accessLevel;
  world.add(mobile);
  world.items.create(PACK, { kind: 'equipped', parent: 1, layer: 21 });
  return mobile;
}

/** Lifts coins lying at their feet and puts them down at (x, y): where they end up. */
function putDown(world: World, mobile: Mobile, x: number, y: number) {
  const coins = world.items.create(
    GOLD,
    { kind: 'world', map: 0, x: mobile.x, y: mobile.y, z: 0 },
    5,
  );
  assert.equal(lift(world, mobile, coins.serial, 5), undefined);
  drop(world, mobile, coins.serial, x, y, 0, NO_CONTAINER);
  return coins.place;
}

describe('what is put down on the ground needs room to lie', () => {
  test('not inside a wall, though the wall can be seen; beside it, yes', () => {
    const world = terrainWorld();
    const pat = person(world, 11, 10);
    assert.deepEqual(
      putDown(world, pat, 12, 10),
      { kind: 'world', map: 0, x: 11, y: 10, z: 0 },
      'it went back where it was',
    );
    assert.deepEqual(putDown(world, pat, 11, 11), { kind: 'world', map: 0, x: 11, y: 11, z: 0 });
  });

  test('on a stair it lies on the step', () => {
    const world = terrainWorld();
    const pat = person(world, 10, 11);
    assert.deepEqual(putDown(world, pat, 10, 12), { kind: 'world', map: 0, x: 10, y: 12, z: 2 });
  });

  test('not into a closed door standing from below what it would lie on', () => {
    const world = terrainWorld();
    world.items.create(DOOR_CLOSED, { kind: 'world', map: 0, x: 10, y: 12, z: 0 });
    const pat = person(world, 10, 11);
    assert.deepEqual(putDown(world, pat, 10, 12), { kind: 'world', map: 0, x: 10, y: 11, z: 0 });
  });

  test('nor onto a closed door as if it were a pile, by one high enough to reach its top', () => {
    const world = terrainWorld();
    world.items.create(DOOR_CLOSED, { kind: 'world', map: 0, x: 15, y: 16, z: 0 });
    const high = person(world, 15, 15, 0, 10);
    assert.deepEqual(putDown(world, high, 15, 16), { kind: 'world', map: 0, x: 15, y: 15, z: 0 });
  });

  test('a pile is not raised into what hangs above it', () => {
    const world = terrainWorld();
    // A beam from three up to twenty-three over (15,15).
    world.houseStatics = (_map, x, y) => (x === 15 && y === 15 ? [{ id: WALL, z: 3 }] : undefined);
    assert.equal(world.roomToLie(0, 15, 15, 0, GOLD), true, 'on the ground, under it');
    assert.equal(world.roomToLie(0, 15, 15, 3, GOLD), false, 'on a pile three high, into it');
  });

  test("not inside a house's wall", () => {
    const world = terrainWorld();
    world.houseStatics = (_map, x, y) => (x === 15 && y === 15 ? [{ id: WALL, z: 0 }] : undefined);
    const pat = person(world, 14, 15);
    assert.deepEqual(putDown(world, pat, 15, 15), { kind: 'world', map: 0, x: 14, y: 15, z: 0 });
    assert.equal(world.roomToLie(0, 15, 16, 0, GOLD), true, 'the next tile is open');
  });

  test('not where the ground rises through it', () => {
    const terrain = testTerrain();
    // (29,10) slopes up to the raised ground: its middle is at ten, its lowest corner at nought.
    assert.equal(roomToLie(terrain, [], 29, 10, 0, 1), false, 'under the slope');
    assert.equal(roomToLie(terrain, [], 29, 10, 10, 1), true, 'on it');
    assert.equal(roomToLie(terrain, [], 25, 10, 0, 1), true, 'on flat ground');
  });

  test('staff put things where they will', () => {
    const world = terrainWorld();
    const boss = person(world, 11, 10, 3);
    assert.deepEqual(putDown(world, boss, 12, 10), { kind: 'world', map: 0, x: 12, y: 10, z: 0 });
  });
});
