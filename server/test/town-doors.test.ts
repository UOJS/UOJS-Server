import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  EAST_FRAMES,
  FACING,
  NORTH_FRAMES,
  SOUTH_FRAMES,
  WEST_FRAMES,
  darkWoodDoor,
  findDoorways,
  type Area,
  type EachStatic,
} from '../scripts/game/world/_door-frames.ts';
import { HouseSystem } from './support/engines.ts';
import { scene } from './support/scene.ts';

/**
 * The towns' doors (game/world/_door-frames.ts, hung by game/world/decoration.ts):
 * found between the map's own door frames, single and double, and hung with
 * the decoration; a double door's two halves swing together.
 */

// Frames that are only the one side they are named for.
const only = (set: Set<number>, ...others: Set<number>[]): number =>
  [...set].find((graphic) => others.every((other) => !other.has(graphic)))!;
const WEST = only(WEST_FRAMES, EAST_FRAMES, NORTH_FRAMES, SOUTH_FRAMES);
const EAST = only(EAST_FRAMES, WEST_FRAMES, NORTH_FRAMES, SOUTH_FRAMES);
const NORTH = only(NORTH_FRAMES, SOUTH_FRAMES, WEST_FRAMES, EAST_FRAMES);
const SOUTH = only(SOUTH_FRAMES, NORTH_FRAMES, WEST_FRAMES, EAST_FRAMES);

type Static = readonly [x: number, y: number, graphic: number, z: number];
const statics =
  (list: readonly Static[]): EachStatic =>
  ([x0, y0, x1, y1], each) => {
    for (const [x, y, graphic, z] of list)
      if (x >= x0 && y >= y0 && x < x1 && y < y1) each(x, y, graphic, z);
  };

describe("the towns' doorways", () => {
  const AREA: Area = [100, 100, 200, 200];

  test('a door between frames two apart, a double door between frames three apart, each way', () => {
    const found = findDoorways(
      AREA,
      statics([
        [110, 110, WEST, 0],
        [112, 110, EAST, 0],
        [120, 110, WEST, 5],
        [123, 110, EAST, 5],
        [130, 110, NORTH, 0],
        [130, 112, SOUTH, 0],
        [140, 110, NORTH, 0],
        [140, 113, SOUTH, 0],
      ]),
    );
    assert.deepEqual(
      found.map((one) => one.doors),
      [
        [{ x: 111, y: 110, z: 0, facing: FACING.westCW }],
        [
          { x: 121, y: 110, z: 5, facing: FACING.westCW },
          { x: 122, y: 110, z: 5, facing: FACING.eastCCW },
        ],
        [{ x: 130, y: 111, z: 0, facing: FACING.southCW }],
        [
          { x: 140, y: 111, z: 0, facing: FACING.northCCW },
          { x: 140, y: 112, z: 0, facing: FACING.southCW },
        ],
      ],
    );
  });

  test('no doorway between frames at other heights, too far apart, or of the wrong side', () => {
    const found = findDoorways(
      AREA,
      statics([
        [110, 110, WEST, 0],
        [112, 110, EAST, 10],
        [120, 110, WEST, 0],
        [124, 110, EAST, 0],
        [130, 110, WEST, 0],
        [132, 110, WEST, 0],
        [140, 110, SOUTH, 0],
        [140, 112, NORTH, 0],
      ]),
    );
    assert.deepEqual(found, []);
  });

  test('a doorway begun at the edge of an area may end past it; one begun past it is not its', () => {
    const found = findDoorways(
      AREA,
      statics([
        [199, 150, WEST, 0],
        [201, 150, EAST, 0],
        [200, 160, WEST, 0],
        [202, 160, EAST, 0],
      ]),
    );
    assert.deepEqual(
      found.map((one) => one.doors[0]),
      [{ x: 200, y: 150, z: 0, facing: FACING.westCW }],
    );
  });

  test('where a door would not fit, or one of a double door would not, none is hung; and the doorways always left open', () => {
    const fits = (x: number): boolean => x !== 111 && x !== 122;
    assert.deepEqual(
      findDoorways(
        AREA,
        statics([
          [110, 110, WEST, 0],
          [112, 110, EAST, 0],
          [120, 110, WEST, 0],
          [123, 110, EAST, 0],
        ]),
        fits,
      ),
      [],
    );
    assert.deepEqual(
      findDoorways(
        [1300, 1700, 1400, 1800],
        statics([
          [1342, 1743, WEST, 0],
          [1344, 1743, EAST, 0],
        ]),
      ),
      [],
      'a doorway of Britain the world leaves open',
    );
  });
});

describe("the towns' doors, hung with the decoration", () => {
  async function decorated() {
    const s = scene();
    for (const map of [
      { id: 0, name: 'Felucca', width: 7168, height: 4096 },
      { id: 1, name: 'Trammel', width: 7168, height: 4096, trammelRules: true },
    ])
      s.world.maps.set(map.id, { ...map, fileIndex: map.id, tiles: undefined });
    // Britain's frames, on both maps: a door, and a double door.
    const frames: Static[] = [
      [1450, 1600, WEST, 0],
      [1452, 1600, EAST, 0],
      [1460, 1600, NORTH, 0],
      [1460, 1603, SOUTH, 0],
    ];
    s.world.eachStatic = (_map, area, each) => statics(frames)(area, each);
    s.world.content = { ...s.world.content, decoration: { lists: [], books: {}, classes: {} } };
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    const deco = s.world.services.get('decoration') as unknown as {
      generate(): { placed: number; doors: number };
      remove(): number;
      status(): { doors: number };
    };
    return { s, deco };
  }

  test('a door in every doorway of each map, the halves of a double door linked, and not twice', async () => {
    const { s, deco } = await decorated();
    const made = deco.generate();
    assert.equal(made.doors, 6, 'three doors on each of the two maps');
    assert.equal(made.placed, 6);
    const door = (map: number, x: number, y: number) => s.world.items.at(map, x, y)[0];
    for (const map of [0, 1]) {
      assert.equal(door(map, 1451, 1600)?.itemId, darkWoodDoor(FACING.westCW));
      const north = door(map, 1460, 1601)!;
      const south = door(map, 1460, 1602)!;
      assert.equal(north.itemId, darkWoodDoor(FACING.northCCW));
      assert.equal(south.itemId, darkWoodDoor(FACING.southCW));
      assert.equal(s.scripts.thing(north).data['link'], south.serial);
      assert.equal(s.scripts.thing(south).data['link'], north.serial);
      assert.equal(s.scripts.thing(north).kind, 'door');
      assert.equal(s.scripts.thing(north).movable, false);
    }
    assert.equal(deco.generate().doors, 0, 'a doorway with its door is left');
    assert.equal(deco.status().doors, 6);

    // Opening one half of the double door opens the other.
    const m = s.person(0x100, 'Opener', 1461, 1601);
    const north = door(0, 1460, 1601)!;
    const south = door(0, 1460, 1602)!;
    s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
    const engine = s.scripts.engine;
    s.scripts.use(m, north);
    assert.equal(engine.doorIsOpen(s.scripts.thing(north)), true);
    assert.equal(engine.doorIsOpen(s.scripts.thing(south)), true, 'its other half swings with it');
    s.scripts.use(m, south);
    assert.equal(engine.doorIsOpen(s.scripts.thing(north)), false, 'and shuts with it');
    assert.equal(engine.doorIsOpen(s.scripts.thing(south)), false);

    assert.equal(deco.remove(), 6);
    assert.equal(door(0, 1451, 1600), undefined, 'taken away with the decoration');
  });

  test('half a double door taken away is hung again beside the other, linked; a doorway blocked at first gets its door once clear', async () => {
    const { s, deco } = await decorated();
    const engine = s.scripts.engine;
    const fits = engine.canFit.bind(engine);
    // Something in Britain's single doorway, on Felucca, as the decoration is first placed.
    engine.canFit = (at, height) =>
      !(at.map === 0 && at.x === 1451 && at.y === 1600) && fits(at, height);
    assert.equal(deco.generate().doors, 5, 'not where a door does not fit');
    assert.equal(s.world.items.at(0, 1451, 1600).length, 0);
    engine.canFit = fits;
    assert.equal(deco.generate().doors, 1, 'once it is clear, it has its door');

    const north = s.world.items.at(0, 1460, 1601)[0]!;
    const south = s.world.items.at(0, 1460, 1602)[0]!;
    s.scripts.thing(south).remove();
    assert.equal(deco.generate().doors, 1, 'the half taken away is hung again');
    const again = s.world.items.at(0, 1460, 1602)[0]!;
    assert.equal(again.itemId, darkWoodDoor(FACING.southCW));
    assert.equal(s.scripts.thing(north).data['link'], again.serial, 'the two linked anew');
    assert.equal(s.scripts.thing(again).data['link'], north.serial);
    assert.equal(s.world.items.at(0, 1460, 1601).length, 1, 'the half that stood is not doubled');
    assert.equal(deco.status().doors, 6);
  });
});
