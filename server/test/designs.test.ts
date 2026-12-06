import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import { scene } from './support/scene.ts';
import { WALL, testTerrain } from './support/terrain.ts';
import { testRoles } from './support/roles.ts';

/**
 * Designs: what lies in a rectangle captured (things lying there and the map's statics, within
 * heights), the cap on its size, a stamp laid whole or not at all, any stamp of the last hundred
 * taken back, renaming and deleting, and the staff's [capture, [stamp, [designs and [unstamp.
 */

const BARREL = 0x0e77,
  LAMP = 0x0b22,
  CRATE = 0x0e3c;

function setUp() {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const api = buildApi({
    ctx: {
      world: s.world,
      scripts: s.scripts,
      npcs: s.npcs,
      combat: s.combat,
      houses: { houseAt: () => undefined },
      accounts: { all: () => [], get: () => undefined },
      sessions: new Map(),
      roles: testRoles({}, undefined, 'admin'),
    } as never,
    store: undefined as never,
    settings: undefined as never,
    metrics: undefined as never,
    audit: undefined as never,
    access: undefined as never,
    webhooks: undefined as never,
    startedAt: Date.now(),
    endSessionsOf: () => undefined,
    shutdown: undefined,
  });
  const read = async (path: string, query: Record<string, string> = {}) =>
    (await api.reads[path]!('boss', new URLSearchParams(query))) as Record<string, unknown>;
  const act = async (path: string, body: Record<string, unknown>, by = 'boss') => {
    const said = await api.actions[path]!.run(body, by);
    return (typeof said === 'string' ? { message: said, data: {} } : said) as {
      message: string;
      data: Record<string, unknown>;
    };
  };
  const lay = (itemId: number, x: number, y: number, z: number, hue = 0, fixed = false) => {
    const item = s.world.items.create(itemId, { kind: 'world', map: 0, x, y, z }, 1, hue);
    if (fixed) s.world.items.setFixed(item, true);
    return item;
  };
  const onGround = () => [...s.world.items.all()].filter((item) => item.place.kind === 'world');
  return { s, api, read, act, lay, onGround };
}

describe('capturing a design', () => {
  test('things lying there and the map statics, within the heights asked', async () => {
    const { read, act, lay, s } = setUp();
    lay(BARREL, 5, 5, 0, 33, true);
    lay(LAMP, 6, 5, 10);
    lay(CRATE, 7, 7, 40); // above the heights asked
    const preview = await act('/api/designs/capture', {
      map: 0,
      x: 5,
      y: 5,
      x2: 12,
      y2: 10,
      high: 20,
      statics: true,
      preview: true,
    });
    assert.equal(preview.data['pieces'], 3);
    assert.equal(preview.data['items'], 2);
    assert.equal(preview.data['statics'], 1);
    assert.deepEqual(preview.data['skipped'], { scripted: 0, houses: 0, outside: 1 });
    assert.equal(preview.data['fits'], true);
    // A preview saves nothing.
    assert.deepEqual((await read('/api/designs'))['designs'], []);

    const saved = await act('/api/designs/capture', {
      name: 'Camp',
      map: 0,
      x: 5,
      y: 5,
      x2: 12,
      y2: 10,
      high: 20,
      statics: true,
    });
    assert.equal(saved.data['pieces'], 3);
    const design = (await read('/api/design', { name: 'camp' })) as {
      name: string;
      width: number;
      height: number;
      pieces: { dx: number; dy: number; dz: number; itemId: number; hue: number; fixed: boolean }[];
    };
    assert.equal(design.name, 'Camp');
    assert.deepEqual([design.width, design.height], [8, 6]);
    assert.deepEqual(
      design.pieces.map((p) => [p.dx, p.dy, p.dz, p.itemId, p.hue, p.fixed]),
      [
        [0, 0, 0, BARREL, 33, true],
        [1, 0, 10, LAMP, 0, false],
        // The wall of the map at 12, 10 becomes scenery.
        [7, 5, 0, WALL, 0, true],
      ],
    );
    // Without statics, and moving rather than copying: the things taken go.
    const moved = await act('/api/designs/capture', {
      name: 'Lamp',
      map: 0,
      x: 6,
      y: 5,
      x2: 6,
      y2: 5,
      remove: true,
    });
    assert.equal(moved.data['removed'], 1);
    assert.equal(s.world.items.at(0, 6, 5).length, 0);
  });

  test('a capture is refused past its size, and a name taken is not replaced unasked', async () => {
    const { act, lay } = setUp();
    await assert.rejects(act('/api/designs/capture', { name: 'Big', x: 0, y: 0, x2: 200, y2: 3 }), {
      status: 400,
    });
    // 45 by 45 things: more pieces than a design may have.
    for (let x = 0; x < 45; x++) for (let y = 0; y < 45; y++) lay(CRATE, x, y, 0);
    const preview = await act('/api/designs/capture', {
      x: 0,
      y: 0,
      x2: 44,
      y2: 44,
      preview: true,
    });
    assert.equal(preview.data['pieces'], 2025);
    assert.equal(preview.data['fits'], false);
    await assert.rejects(
      act('/api/designs/capture', { name: 'Big', x: 0, y: 0, x2: 44, y2: 44 }),
      (error: Error) => /at most 2000/.test(error.message),
    );
    await act('/api/designs/capture', { name: 'Small', x: 0, y: 0, x2: 1, y2: 1 });
    await assert.rejects(act('/api/designs/capture', { name: 'small', x: 0, y: 0, x2: 1, y2: 1 }), {
      status: 409,
    });
    await act('/api/designs/capture', { name: 'small', x: 0, y: 0, x2: 2, y2: 2, replace: true });
  });
});

describe('stamping', () => {
  test('every piece or none: refused at the map edge, laid whole elsewhere', async () => {
    const { act, lay, onGround, s } = setUp();
    lay(BARREL, 5, 5, 0);
    lay(LAMP, 12, 10, 5, 0, true);
    await act('/api/designs/capture', { name: 'Camp', x: 5, y: 5, x2: 12, y2: 10 });
    const before = onGround().length;
    await assert.rejects(act('/api/designs/stamp', { name: 'Camp', x: 60, y: 60 }), {
      status: 409,
    });
    await assert.rejects(act('/api/designs/stamp', { name: 'Camp', x: 30, y: 30, z: 125 }), {
      status: 409,
    });
    assert.equal(onGround().length, before, 'nothing was laid');
    const stamp = await act('/api/designs/stamp', { name: 'camp', x: 30, y: 30, z: 2 });
    const serials = stamp.data['serials'] as number[];
    assert.equal(serials.length, 2);
    const lamp = s.world.items.get(serials.find((n) => s.world.items.get(n)!.itemId === LAMP)!)!;
    assert.deepEqual(lamp.place, { kind: 'world', map: 0, x: 37, y: 35, z: 7 });
    assert.equal(lamp.fixed, true);
    assert.ok(s.events.some((e) => e.type === 'design.stamped' && e.data['design'] === 'Camp'));
  });

  test('a stamp that is not the last is taken back, and the others stay', async () => {
    const { act, read, lay, s } = setUp();
    lay(BARREL, 5, 5, 0);
    await act('/api/designs/capture', { name: 'Barrel', x: 5, y: 5, x2: 5, y2: 5 });
    const first = await act('/api/designs/stamp', { name: 'Barrel', x: 20, y: 20 });
    const second = await act('/api/designs/stamp', { name: 'Barrel', x: 22, y: 20 });
    const stamps = (await read('/api/stamps'))['stamps'] as { id: number; standing: number }[];
    assert.deepEqual(
      stamps.map((one) => one.id),
      [second.data['id'], first.data['id']],
    );
    const undone = await act('/api/designs/unstamp', { id: first.data['id'] });
    assert.equal(undone.data['removed'], 1);
    assert.equal(s.world.items.get((first.data['serials'] as number[])[0]!), undefined);
    assert.ok(s.world.items.get((second.data['serials'] as number[])[0]!));
    // Without an id, your own last.
    await assert.rejects(act('/api/designs/unstamp', {}, 'someone else'), { status: 404 });
    await act('/api/designs/unstamp', {});
    assert.equal(s.world.items.get((second.data['serials'] as number[])[0]!), undefined);
    assert.deepEqual((await read('/api/stamps'))['stamps'], []);
  });

  test('renamed, made from pieces sent, and deleted', async () => {
    const { act, read } = setUp();
    await act('/api/designs/save', {
      name: 'Post',
      pieces: [{ dx: 0, dy: 0, dz: 0, itemId: LAMP, fixed: true }],
    });
    await assert.rejects(act('/api/designs/save', { name: 'Bad', pieces: [{ dx: 0 }] }), {
      status: 422,
    });
    await act('/api/designs/save', { name: 'Lamp post', renamedFrom: 'post' });
    const names = ((await read('/api/designs'))['designs'] as { name: string }[]).map(
      (d) => d.name,
    );
    assert.deepEqual(names, ['Lamp post']);
    await act('/api/designs/delete', { name: 'lamp post' });
    assert.deepEqual((await read('/api/designs'))['designs'], []);
  });
});

describe("staff's commands", () => {
  test('[capture between two clicks, [designs, [stamp until Escape, [unstamp', () => {
    const { s, lay, onGround } = setUp();
    const gm = s.person(1, 'Gm', 10, 20);
    gm.accessLevel = 1;
    lay(BARREL, 2, 2, 0);
    lay(LAMP, 3, 2, 0);
    s.scripts.command(gm, '[capture Pair of things');
    s.pick(gm, { x: 2, y: 2 });
    s.pick(gm, { x: 3, y: 3 });
    assert.ok(s.told(gm).some((line) => /Saved the design "Pair of things": 2 pieces/.test(line)));
    s.scripts.command(gm, '[designs');
    assert.ok(s.told(gm).some((line) => /^Pair of things: 2 pieces, 2 by 1 tiles/.test(line)));
    const before = onGround().length;
    s.scripts.command(gm, '[stamp pair of things');
    s.pick(gm, { x: 40, y: 40 });
    s.pick(gm, { x: 44, y: 40 });
    assert.equal(onGround().length, before + 4);
    // The cursor is handed again after each; at the map's edge it is refused, whole.
    s.pick(gm, { x: 63, y: 40 });
    assert.ok(s.told(gm).some((line) => /would be off the map/.test(line)));
    assert.equal(onGround().length, before + 4);
    s.scripts.command(gm, '[unstamp');
    assert.equal(onGround().length, before + 2);
    assert.ok(
      s.told(gm).some((line) => /Took back stamp \d+ of "Pair of things": 2 pieces/.test(line)),
    );
    // Not for players.
    const player = s.person(2, 'Player', 12, 20);
    s.scripts.command(player, '[designs');
    assert.ok(!s.told(player).some((line) => /design/.test(line)));
  });
});
