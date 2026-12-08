import assert from 'node:assert/strict';
import { rm } from 'node:fs/promises';
import { after, before, describe, test } from 'node:test';
import type { CharacterRecord } from '../src/world/mobile.ts';
import { Mobile } from '../src/world/mobile.ts';
import { checkMovement } from '../src/world/movement.ts';
import { moveMobile } from '../src/world/presence.ts';
import { uopHash } from '../src/world/uop.ts';
import { World } from '../src/world/world.ts';
import { joinWorld, moveRequest, startTestServer, type TestServer } from './support/client.ts';
import { TEST_CITIES, TEST_MAPS, testTerrain, writeClientData } from './support/terrain.ts';

const N = 0,
  NE = 1,
  E = 2,
  S = 4,
  NW = 7;

describe('terrain checks', () => {
  const terrain = testTerrain();
  const step = (x: number, y: number, direction: number, z = 0): number | undefined =>
    checkMovement(terrain, { x, y, z }, direction);

  test('open ground is walkable at its own height', () => {
    assert.equal(step(10, 10, E), 0);
    assert.equal(step(10, 10, NE), 0);
  });

  test('walls, water, cliffs and the map edge block', () => {
    assert.equal(step(11, 10, E), undefined, 'wall');
    assert.equal(step(19, 10, E), undefined, 'water');
    assert.equal(step(29, 10, E), undefined, 'cliff');
    assert.equal(step(0, 0, N), undefined, 'map edge');
  });

  test('stairs and slopes change height', () => {
    assert.equal(step(10, 11, S), 2, 'stair step stands at half its height');
    assert.equal(step(39, 10, E), 2, 'slope stands at the middle of the tile');
    assert.equal(step(10, 12, S, 2), 0, 'stepping back down off the stair');
  });

  test('diagonal steps cannot cut a blocked corner', () => {
    assert.equal(step(12, 11, NW), undefined);
  });
});

describe('doors', () => {
  // A shut door on open ground east of (10, 10): flagged a door, solid as a wall.
  const DOOR = 0x675;
  const base = testTerrain();
  base.data.itemFlags[DOOR] = 0x40 | 0x20000000;
  base.data.itemHeights[DOOR] = 20;
  const terrain = {
    data: base.data,
    tiles: Object.assign(Object.create(base.tiles) as typeof base.tiles, {
      staticsAt: (x: number, y: number) => [
        ...base.tiles.staticsAt(x, y),
        ...(x === 11 && y === 10 ? [{ id: DOOR, z: 0 }] : []),
      ],
    }),
  };

  test('a shut door stops the living; ghosts and the staff grey body walk through it', () => {
    assert.equal(checkMovement(terrain, { x: 10, y: 10, z: 0 }, E), undefined, 'the living');
    assert.equal(checkMovement(terrain, { x: 10, y: 10, z: 0 }, E, { passesDoors: true }), 0);
    const world = new World(TEST_MAPS);
    assert.equal(world.gaitOf({ dead: true }).passesDoors, true, 'a ghost');
    assert.equal(world.gaitOf({ body: 0x3db }).passesDoors, true, 'the grey body');
    assert.equal(world.gaitOf({ body: 400 }).passesDoors, undefined, 'a living person');
    // A wall is still a wall to them.
    assert.equal(
      checkMovement(terrain, { x: 11, y: 10, z: 0 }, E, { passesDoors: true }),
      undefined,
    );
  });
});

describe('UOP name hash', () => {
  test('matches the hash stored in the client map files', () => {
    // Confirmed against map0LegacyMUL.uop from a 7.0.x client.
    assert.equal(uopHash('build/map0legacymul/00000000.dat'), 0xdbb7afa433a3764bn);
  });
});

describe('range tracking', () => {
  const record = (serial: number, x: number, y: number): CharacterRecord => ({
    serial,
    name: `M${serial}`,
    female: false,
    body: 400,
    hue: 0x83ea,
    map: 0,
    x,
    y,
    z: 0,
    direction: 0,
    str: 10,
    dex: 10,
    int: 10,
  });
  const spawn = (
    world: World,
    serial: number,
    x: number,
    y: number,
  ): { mobile: Mobile; seen: number[] } => {
    const mobile = new Mobile(record(serial, x, y));
    const seen: number[] = [];
    mobile.client = { version: undefined, send: (packet) => void seen.push(packet.readUInt8(0)) };
    world.add(mobile);
    return { mobile, seen };
  };

  test('range is a square of 18 tiles and spans sectors', () => {
    const world = new World(TEST_MAPS);
    const a = spawn(world, 1, 20, 20).mobile;
    const edge = spawn(world, 2, 38, 2).mobile;
    spawn(world, 3, 39, 20);
    assert.deepEqual(new Set(world.mobilesInRange(0, 20, 20)), new Set([a, edge]));
  });

  test('walking into and out of range shows and removes both mobiles', () => {
    const world = new World(TEST_MAPS);
    const walker = spawn(world, 1, 10, 10);
    const stander = spawn(world, 2, 29, 10);

    moveMobile(world, walker.mobile, { x: 11, y: 10, z: 0 }, E);
    assert.deepEqual(walker.seen, [0x78]);
    assert.deepEqual(stander.seen, [0x78]);

    moveMobile(world, walker.mobile, { x: 12, y: 10, z: 0 }, E);
    assert.deepEqual(stander.seen, [0x78, 0x77]);

    moveMobile(world, walker.mobile, { x: 10, y: 10, z: 0 }, E);
    assert.deepEqual(walker.seen, [0x78, 0x1d]);
    assert.deepEqual(stander.seen, [0x78, 0x77, 0x1d]);
  });
});

describe('movement on a server with terrain', () => {
  let ts: TestServer;
  let uoDataDir: string;

  before(async () => {
    uoDataDir = await writeClientData();
    ts = await startTestServer({ uoDataDir, maps: TEST_MAPS, startCities: TEST_CITIES });
  });

  after(async () => {
    await ts.stop();
    await rm(uoDataDir, { recursive: true, force: true });
  });

  test('two players see each other move; blocked steps are refused and early ones are paced', async () => {
    const a = await joinWorld(ts.port, 'anna', 0);
    const b = await joinWorld(ts.port, 'bert', 0);

    // Each is told about the other when the second one arrives.
    assert.equal((await a.game.expect(0x78)).reader.u32(), b.serial);
    assert.equal((await b.game.expect(0x78)).reader.u32(), a.serial);

    const seenByB = async (): Promise<{ x: number; y: number; direction: number }> => {
      const reader = (await b.game.expect(0x77)).reader;
      assert.equal(reader.u32(), a.serial);
      reader.skip(2);
      const x = reader.u16();
      const y = reader.u16();
      reader.skip(1);
      return { x, y, direction: reader.u8() };
    };
    const rejected = async (): Promise<{ x: number; y: number }> => {
      const reader = (await a.game.expect(0x21)).reader;
      reader.skip(1);
      return { x: reader.u16(), y: reader.u16() };
    };

    // Turn east, then step east to (11,10).
    a.game.send(moveRequest(E, 0));
    await a.game.expect(0x22);
    assert.deepEqual(await seenByB(), { x: 10, y: 10, direction: E });
    a.game.send(moveRequest(E, 1));
    await a.game.expect(0x22);
    assert.deepEqual(await seenByB(), { x: 11, y: 10, direction: E });

    // The wall at (12,10) blocks the next step. A request already in flight behind it is
    // stale and gets no reply; the client restarts its sequence at 0.
    a.game.send(moveRequest(E, 2));
    assert.deepEqual(await rejected(), { x: 11, y: 10 });
    a.game.send(moveRequest(S, 3));
    a.game.send(moveRequest(S, 0));
    assert.equal((await a.game.expect(0x22)).reader.u8(), 0);
    assert.deepEqual(await seenByB(), { x: 11, y: 10, direction: S });

    // A request with the wrong sequence number is refused.
    a.game.send(moveRequest(S, 9));
    assert.deepEqual(await rejected(), { x: 11, y: 10 });

    // Two walking steps sent together: the second is held until the first has had time to finish.
    const started = Date.now();
    a.game.send(moveRequest(S, 0));
    a.game.send(moveRequest(S, 1));
    await a.game.expect(0x22);
    assert.deepEqual(await seenByB(), { x: 11, y: 11, direction: S });
    await a.game.expect(0x22);
    assert.deepEqual(await seenByB(), { x: 11, y: 12, direction: S });
    assert.ok(Date.now() - started >= 250, 'second step was not paced');

    // Leaving the game removes the player from the other's screen.
    a.game.close();
    assert.equal((await b.game.expect(0x1d)).reader.u32(), a.serial);
    b.game.close();
  });
});
