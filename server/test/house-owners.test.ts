import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { HouseRecord } from '../src/world/houses.ts';
import { World } from '../src/world/world.ts';
import { TEST_MAPS } from './support/terrain.ts';

/** The houses each character owns are kept as they come, go and change hands, never looked for among them all. */

const house = (serial: number, owner: number): HouseRecord => ({
  serial,
  multiId: 0x64,
  owner,
  name: `House ${serial}`,
  map: 0,
  x: 10,
  y: 10,
  z: 0,
  fittings: [],
});
const owned = (world: World, owner: number): number[] =>
  [...world.housesOwnedBy(owner)].map((one) => one.serial);

test('a character’s houses follow what is placed, restored, handed over and pulled down', () => {
  const world = new World(TEST_MAPS);
  world.restoreHouse(house(100, 1));
  world.addHouse(house(101, 1));
  world.addHouse(house(102, 2));
  assert.deepEqual(owned(world, 1), [100, 101]);
  assert.deepEqual(owned(world, 2), [102]);

  world.changeHouse(100, { owner: 2 });
  assert.deepEqual(owned(world, 1), [101]);
  assert.deepEqual(owned(world, 2), [102, 100]);
  // A new name, or the same owner again, changes nobody's houses.
  world.changeHouse(100, { name: 'The Anvil', owner: 2 });
  assert.deepEqual(owned(world, 2), [102, 100]);

  world.deleteHouse(102);
  world.deleteHouse(100);
  assert.deepEqual(owned(world, 2), []);

  // A record put back under the same serial takes the first one's place.
  world.restoreHouse(house(101, 3));
  assert.deepEqual(owned(world, 1), []);
  assert.deepEqual(owned(world, 3), [101]);
});
