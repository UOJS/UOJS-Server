import assert from 'node:assert/strict';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { UoClient } from '@uojs/client';
import { defaultConfig, type Config } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

/**
 * The panel's live map on every map the world has open: its picture and
 * detail squares, what stands on it, its places, and what is done at a spot,
 * each of the map asked for (`map`), Felucca's when none is.
 */
describe('the live map, by map', () => {
  let uoDataDir: string;
  let dataDir: string;
  let server: UoServer;
  let base = '';
  let cookie = '';
  const clients: UoClient[] = [];

  const call = async (
    path: string,
    body?: unknown,
  ): Promise<{ status: number; data: Record<string, unknown> }> => {
    const response = await fetch(base + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        Cookie: cookie,
        ...(body === undefined ? {} : { Origin: base, 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const type = response.headers.get('content-type') ?? '';
    return {
      status: response.status,
      data: type.includes('json') ? ((await response.json()) as Record<string, unknown>) : {},
    };
  };

  before(async () => {
    uoDataDir = await writeClientData();
    // Ter Mur's files: the test's land again, as map 5.
    for (const [from, to] of [
      ['map0.mul', 'map5.mul'],
      ['staidx0.mul', 'staidx5.mul'],
      ['statics0.mul', 'statics5.mul'],
    ] as const)
      await copyFile(join(uoDataDir, from), join(uoDataDir, to));
    dataDir = await mkdtemp(join(tmpdir(), 'uojs-panel-maps-'));
    const config: Config = {
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: [
        ...TEST_MAPS,
        { id: 3, name: 'Malas', fileIndex: 3, width: 64, height: 64, since: 'aos' },
        {
          id: 5,
          name: 'Ter Mur',
          fileIndex: 5,
          width: 64,
          height: 64,
          trammelRules: true,
          since: 'sa',
        },
      ],
      startCities: [
        ...TEST_CITIES,
        { city: 'Royal City', building: 'Inn', description: 0, map: 5, x: 20, y: 40, z: 0 },
      ],
      adminPort: 0,
      staffAccounts: { boss: 'admin' },
    };
    server = await UoServer.create(config);
    await server.listen();
    await server.ctx.changeEra('sa', 'a test');
    base = `http://127.0.0.1:${server.admin?.port ?? 0}`;
    const client = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
    clients.push(client);
    await client.login('boss', 'secret');
    await client.createCharacter({ name: 'Boss', cityIndex: 0 });
    const signedIn = await fetch(`${base}/api/login`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ account: 'boss', password: 'secret' }),
    });
    cookie = (signedIn.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
  });
  after(async () => {
    for (const client of clients) client.disconnect();
    await server.stop();
    await rm(uoDataDir, { recursive: true, force: true });
    await rm(dataDir, { recursive: true, force: true });
  });

  test("the status lists the maps open, each drawable where its files are; Malas, whose files are not there, is not among them; Felucca's stays the status's own map", async () => {
    const { data } = await call('/api/status');
    assert.deepEqual(
      (data['maps'] as { id: number; name: string; drawable: boolean }[]).map((one) => [
        one.id,
        one.name,
        one.drawable,
      ]),
      [
        [0, 'Test', true],
        [5, 'Ter Mur', true],
      ],
    );
    assert.equal((data['map'] as { name: string }).name, 'Test');
  });

  test("each map's picture and detail squares; none of a map not open; Felucca's when none is said", async () => {
    assert.equal((await call('/api/map')).status, 200);
    assert.equal((await call('/api/map?map=0')).status, 200);
    assert.equal((await call('/api/map?map=5')).status, 200);
    assert.equal((await call('/api/map/detail?map=5&cx=0&cy=0')).status, 200);
    for (const bad of ['3', '7', 'x'])
      assert.equal((await call(`/api/map?map=${bad}`)).status, 400, bad);
    assert.equal((await call('/api/map/detail?map=3&cx=0&cy=0')).status, 400);
  });

  test('creatures, spawners and towns of the map asked for; places on it; what is done at a spot done on it', async () => {
    const spawned = await call('/api/creatures/spawn', {
      kind: 'skeleton',
      map: 5,
      x: 30,
      y: 30,
      count: 2,
    });
    assert.equal(spawned.status, 200);
    const creaturesOn = async (map?: number): Promise<number> =>
      (
        (await call(`/api/world${map === undefined ? '' : `?map=${map}`}`)).data[
          'creatures'
        ] as number[]
      ).length / 2;
    assert.equal(await creaturesOn(5), 2);
    assert.equal(await creaturesOn(), 0, "Felucca's, where none is said");
    assert.equal((await call('/api/world?map=9')).status, 400);
    // The map alone, without the systems' reports that take the longest; the map's tools' figures with it.
    const light = (await call('/api/world?map=5&systems=0')).data;
    assert.equal((light['creatures'] as number[]).length / 2, 2);
    assert.ok('champions' in light && 'news' in light && 'spawners' in light);
    assert.ok(!('factions' in light) && !('accountVaults' in light));
    assert.ok('factions' in (await call('/api/world?map=5')).data);

    const made = await call('/api/spawners/create', {
      kind: 'skeleton',
      map: 5,
      x: 40,
      y: 40,
      count: 1,
      range: 2,
      respawnSeconds: 60,
    });
    assert.equal(made.status, 200);
    const spawners = (await call('/api/world')).data['spawners'] as { id: number; map: number }[];
    assert.equal(spawners.find((one) => one.id === made.data['id'])?.map, 5);

    // Changed where it is, keeping its number: only what is given changes, on its own map.
    const id = made.data['id'] as number;
    assert.equal(
      (await call('/api/spawners/update', { id, kind: 'zombie', count: 3, x: 41, y: 40 })).status,
      200,
    );
    const now = (
      (await call('/api/world?map=5')).data['spawners'] as Record<string, unknown>[]
    ).find((one) => one['id'] === id)!;
    assert.deepEqual(
      [
        now['kind'],
        now['count'],
        now['map'],
        now['x'],
        now['y'],
        now['range'],
        now['respawnSeconds'],
      ],
      ['zombie', 3, 5, 41, 40, 2, 60],
    );
    assert.equal((await call('/api/spawners/update', { id: 99_999, count: 2 })).status, 404);
    assert.equal((await call('/api/spawners/update', { id, kind: 'no such thing' })).status, 400);
    // The most a spawner keeps is 200 (SPAWNER_LIMITS).
    assert.equal((await call('/api/spawners/update', { id, count: 201 })).status, 400);
    assert.equal((await call('/api/spawners/update', { id: 'crops:a:b', count: 2 })).status, 400);

    const places = async (map?: number): Promise<string[]> =>
      (
        (await call(`/api/places${map === undefined ? '' : `?map=${map}`}`)).data['places'] as {
          name: string;
        }[]
      ).map((one) => one.name);
    assert.deepEqual(await places(5), ['Royal City, Inn']);
    assert.ok((await places()).includes('Near, Field'));

    // The admin's character, moved to Ter Mur, is a player of it.
    const boss = server.ctx.world.mobiles.get(clients[0]!.player!.serial)!;
    assert.equal(
      (await call('/api/characters/move', { serial: boss.serial, map: 5, x: 12, y: 12 })).status,
      200,
    );
    assert.equal(boss.map, 5);
    const players = (await call('/api/players')).data as unknown as { name: string; map: number }[];
    assert.equal(players.find((one) => one.name === 'Boss')?.map, 5);

    // Clearing an area of Ter Mur takes its creatures, and nothing of Felucca's.
    await call('/api/creatures/spawn', { kind: 'skeleton', x: 30, y: 30, count: 1 });
    const cleared = await call('/api/world/clear', { map: 5, x: 30, y: 30, range: 3 });
    assert.match(String(cleared.data['message']), /^Removed 2 creatures/);
    assert.equal(await creaturesOn(0), 1);

    // An item placed on Ter Mur's ground, and laid there in a row.
    const item = await call('/api/items/create', { itemId: 0xeed, map: 5, x: 50, y: 50 });
    assert.equal(item.status, 200);
    const near = async (map: number): Promise<number> =>
      ((await call(`/api/items/near?map=${map}&x=50&y=50&range=2`)).data['total'] as number) ?? 0;
    assert.deepEqual([await near(5), await near(0)], [1, 0]);
    await call('/api/items/fill', { itemId: 0x0519, map: 5, x: 52, y: 50, x2: 52, y2: 51 });
    assert.equal(await near(5), 3);
  });
});
