import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { HouseSystem } from '../src/world/houses.ts';
import { MultiData } from '../src/world/multis.ts';
import { scene } from './support/scene.ts';
import { DOOR_CLOSED, TEST_HOUSE, buildMultiFiles } from './support/terrain.ts';

describe('moving multis', () => {
  test('a building moved carries its fittings and whoever and whatever is on it; turned, they turn with it', async () => {
    const s = scene();
    const { index, data } = buildMultiFiles();
    s.world.multis = MultiData.parse(index, data);
    const houses = new HouseSystem(s.world, s.loop);
    await s.scripts.load(null);
    const owner = s.person(1, 'Owner', 40, 40);
    const house = houses.raise(owner, TEST_HOUSE, { map: 0, x: 40, y: 40, z: 0 }, 'Ark');
    assert.ok(house);
    const crate = s.world.items.create(0x0e3c, { kind: 'world', map: 0, x: 41, y: 40, z: 0 });
    const outside = s.person(2, 'Outside', 50, 50);
    assert.equal(houses.move(house, { dx: 0, dy: -3 }), true);
    assert.deepEqual([house.x, house.y], [40, 37]);
    assert.deepEqual([owner.x, owner.y], [40, 37], 'the one aboard moves with it');
    const moved = s.world.items.get(crate.serial)!.place;
    assert.deepEqual(
      moved.kind === 'world' ? [moved.x, moved.y] : [],
      [41, 37],
      'so does the crate',
    );
    const door = [...s.world.items.all()].find((item) => item.itemId === DOOR_CLOSED)!;
    assert.deepEqual(
      door.place.kind === 'world' ? [door.place.x, door.place.y] : [],
      [40, 39],
      'and its door',
    );
    assert.deepEqual([outside.x, outside.y], [50, 50], 'not who is elsewhere');
    // A quarter turn clockwise: what was east of the middle is south of it.
    houses.move(house, { dx: 0, dy: 0, turns: 1 });
    const turned = s.world.items.get(crate.serial)!.place;
    assert.deepEqual(turned.kind === 'world' ? [turned.x, turned.y] : [], [40, 38]);
  });
});
