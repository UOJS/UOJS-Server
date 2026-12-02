import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { UoClient } from '@uojs/client';
import { decodePictures, remoteAssets, renderGump } from '@uojs/protocol/gump-render';
import { defaultConfig } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { fixtureArt, fixtureAssets, writeFixtureFolder } from './support/gump-art.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

/**
 * The client's art for the panel (admin/art-requests.ts): what the folder
 * has, and its pictures, item art, hues, letters and words, sent signed in
 * as staff, and a window drawn in the panel's way (fetched as it needs them,
 * `remoteAssets`) as it is drawn from the files themselves. The art is the
 * tests' made-up art (support/gump-art.ts), in the client folder beside the
 * tests' map.
 */
describe("the client's art for the panel", () => {
  let uoDataDir: string;
  let dataDir: string;
  let server: UoServer;
  let base = '';
  const cookies: Record<string, string> = {};
  const clients: UoClient[] = [];

  const get = (path: string, as = 'boss'): Promise<Response> =>
    fetch(base + path, { headers: { Cookie: cookies[as] ?? 'none=1' } });

  before(async () => {
    uoDataDir = await writeClientData();
    // The map's tiledata stays the tests' own.
    writeFixtureFolder(uoDataDir, { tiledata: false });
    dataDir = await mkdtemp(join(tmpdir(), 'uojs-art-'));
    server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
      adminPort: 0,
      staffAccounts: { boss: 'admin', helper: 'gm' },
    });
    await server.listen();
    base = `http://127.0.0.1:${server.admin?.port ?? 0}`;
    for (const account of ['boss', 'helper']) {
      // Accounts are made by logging in to the game once.
      const client = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
      clients.push(client);
      await client.login(account, 'secret');
      client.disconnect();
      const signedIn = await fetch(`${base}/api/login`, {
        method: 'POST',
        headers: { Origin: base, 'Content-Type': 'application/json' },
        body: JSON.stringify({ account, password: 'secret' }),
      });
      cookies[account] = (signedIn.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    }
  });
  after(async () => {
    for (const client of clients) client.disconnect();
    await server.stop();
    await rm(uoDataDir, { recursive: true, force: true });
    await rm(dataDir, { recursive: true, force: true });
  });

  test('what the client folder has', async () => {
    const response = await get('/api/art');
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      folder: true,
      gumps: 'mul',
      items: 'mul',
      hues: 3000,
      fonts: [0, 1, 2],
      cliloc: true,
      tiledata: true,
    });
  });

  test('pictures and item art by number, gzipped and kept by the browser; one the client lacks has no size', async () => {
    const response = await get('/api/art/gumps?ids=3000,9001,12345');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'application/octet-stream');
    assert.match(response.headers.get('cache-control') ?? '', /max-age=3600/);
    const pictures = decodePictures(await response.arrayBuffer());
    const art = fixtureArt();
    assert.deepEqual(pictures.get(3000), { ...art.gumps.get(3000), partialHue: false });
    assert.deepEqual(pictures.get(9001)?.pixels, fixtureAssets().gump(9001)?.pixels);
    assert.ok(pictures.has(12345) && pictures.get(12345) === undefined);
    const items = decodePictures(await (await get('/api/art/items?ids=3821')).arrayBuffer());
    assert.deepEqual(items.get(3821)?.pixels, art.items.get(3821)?.pixels);
    // Asked again in another order, the same answer.
    assert.equal((await get('/api/art/gumps?ids=12345,3000,9001,3000')).status, 200);
  });

  test('hues, letters and words', async () => {
    const hues = await get('/api/art/hues');
    assert.equal(hues.status, 200);
    assert.equal(new DataView(await hues.arrayBuffer()).getUint32(0, true), 3000);
    assert.equal((await get('/api/art/font?font=1&block=0')).status, 200);
    assert.equal((await get('/api/art/font?font=5&block=0')).status, 404);
    const words = await get('/api/art/clilocs?ids=1011036,1011012,5');
    assert.equal(words.headers.get('content-type'), 'application/json; charset=utf-8');
    assert.deepEqual(await words.json(), { 1011036: 'OKAY', 1011012: 'CANCEL' });
  });

  test('which pictures and item art the folder has, as runs of numbers, with the items’ names', async () => {
    const response = await get('/api/art/index');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'application/json; charset=utf-8');
    const index = (await response.json()) as {
      gumps: [number, number][];
      items: [number, number][];
      sizes: [number, number][] | null;
      names: string[];
    };
    const expand = (runs: [number, number][]): number[] =>
      runs.flatMap(([first, last]) =>
        Array.from({ length: last - first + 1 }, (_, i) => first + i),
      );
    const gumps = expand(index.gumps);
    const art = fixtureArt();
    assert.deepEqual(
      gumps,
      [...art.gumps.keys()].sort((a, b) => a - b),
    );
    // The frames' nine pieces are one run each; 9001 is gump.def's stand-in, not the folder's own.
    assert.ok(index.gumps.some(([first, last]) => first === 5054 && last >= 5062));
    assert.ok(!gumps.includes(9001));
    const items = expand(index.items);
    assert.deepEqual(
      items,
      [...art.items.keys()].sort((a, b) => a - b),
    );
    assert.equal(index.names.length, items.length);
    // Each picture's size, from gumpidx.mul's index at once.
    assert.deepEqual(
      index.sizes,
      gumps.map((id) => [art.gumps.get(id)?.width, art.gumps.get(id)?.height]),
    );
    assert.equal((await get('/api/art/index', 'helper')).status, 404);
    assert.equal((await get('/api/art/index', 'nobody')).status, 401);
  });

  test('what is asked wrongly is refused, and nothing is sent to anyone not signed in, or to a game master (it is the panel’s own)', async () => {
    for (const bad of [
      '/api/art/gumps',
      '/api/art/gumps?ids=a',
      '/api/art/gumps?ids=70000',
      `/api/art/gumps?ids=${Array.from({ length: 101 }, (_, i) => i).join(',')}`,
      '/api/art/font?font=1',
      '/api/art/font?font=13&block=0',
      '/api/art/font?font=1&block=256',
    ])
      assert.equal((await get(bad)).status, 400, bad);
    assert.equal((await get('/api/art/nothing')).status, 404);
    assert.equal((await get('/api/art/gumps?ids=3000', 'nobody')).status, 401);
    assert.equal((await get('/api/art', 'nobody')).status, 401);
    assert.equal((await get('/api/art/gumps?ids=3000', 'helper')).status, 404);
    assert.equal((await get('/api/art', 'helper')).status, 404);
  });

  test("the renderer is served to the panel as a module; a window drawn in the panel's way is drawn as from the files", async () => {
    const script = await fetch(`${base}/gump-render.js`);
    assert.equal(script.status, 200);
    assert.equal(script.headers.get('content-type'), 'text/javascript; charset=utf-8');
    assert.match(await script.text(), /export function renderGump/);
    const asked: string[] = [];
    const remote = remoteAssets({
      binary: async (path) => {
        asked.push(path);
        const response = await get(path);
        return response.status === 200 ? response.arrayBuffer() : undefined;
      },
      json: async (path) => {
        asked.push(path);
        const response = await get(path);
        return response.status === 200
          ? ((await response.json()) as Record<string, unknown>)
          : undefined;
      },
    });
    const layout =
      '{ resizepic 0 0 5054 200 120 }{ text 12 10 52 0 }{ tilepichue 12 30 3821 10 }{ htmlgump 40 30 150 40 1 1 1 }{ xmfhtmlgumpcolor 40 80 100 20 1011036 0 0 32767 }{ button 150 80 4005 4007 1 0 1 }';
    const lines = ['Title', 'Some <b>markup</b> words'];
    await remote.prepare(layout, lines);
    const fetched = asked.length;
    assert.deepEqual(
      renderGump(layout, lines, remote).data,
      renderGump(layout, lines, fixtureAssets()).data,
    );
    // A second time, nothing more is fetched.
    await remote.prepare(layout, lines);
    assert.equal(asked.length, fetched);
    // What was fetched came gzipped, as the browser is sent it.
    const hues = await get('/api/art/hues');
    assert.equal(hues.headers.get('content-encoding'), 'gzip');
    assert.ok((await hues.arrayBuffer()).byteLength > 3000 * 64);
  });
});
