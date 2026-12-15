import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { UoClient } from '@uojs/client';
import { CATALOG } from '../src/api/catalog.ts';
import { defaultConfig } from '../src/config.ts';
import { EVENT_TYPES, type GameEvent } from '../src/events.ts';
import { UoServer } from '../src/server.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';
import { lapseConfirmation } from './support/panel-session.ts';

/** The API for outside applications: keys and scopes, the event stream, webhooks. */
describe('api', () => {
  let uoDataDir: string;
  let dataDir: string;
  let server: UoServer;
  let base: string;
  const clients: UoClient[] = [];
  const stops: (() => void)[] = [];

  const key = (name: string, ...scopes: string[]): string =>
    server.access.createKey(name, scopes, 'test').secret;
  const call = (
    path: string,
    secret: string | undefined,
    body?: unknown,
    headers: Record<string, string> = {},
  ): Promise<Response> =>
    fetch(base + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        ...(secret ? { Authorization: `Bearer ${secret}` } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...headers,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const json = async (response: Response): Promise<Record<string, unknown>> =>
    (await response.json()) as Record<string, unknown>;
  const until = async (what: string, done: () => boolean): Promise<void> => {
    for (let i = 0; i < 200; i++) {
      if (done()) return;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    assert.fail(`timed out waiting for ${what}`);
  };

  /** Opens the event stream and collects what arrives. */
  const listen = async (
    path: string,
    secret: string,
    headers: Record<string, string> = {},
  ): Promise<GameEvent[]> => {
    const abort = new AbortController();
    stops.push(() => abort.abort());
    const response = await fetch(base + path, {
      headers: { Authorization: `Bearer ${secret}`, ...headers },
      signal: abort.signal,
    });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') ?? '', /^text\/event-stream/);
    const events: GameEvent[] = [];
    const reader = response.body?.getReader();
    const decoder = new TextDecoder();
    void (async () => {
      let buffered = '';
      for (;;) {
        const chunk = await reader?.read();
        if (!chunk || chunk.done) return;
        buffered += decoder.decode(chunk.value, { stream: true });
        for (let end = buffered.indexOf('\n\n'); end >= 0; end = buffered.indexOf('\n\n')) {
          const data = buffered
            .slice(0, end)
            .split('\n')
            .find((line) => line.startsWith('data: '));
          buffered = buffered.slice(end + 2);
          if (data) events.push(JSON.parse(data.slice('data: '.length)) as GameEvent);
        }
      }
    })().catch(() => undefined);
    return events;
  };

  before(async () => {
    uoDataDir = await writeClientData();
    dataDir = await mkdtemp(join(tmpdir(), 'uojs-api-'));
    server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
      adminPort: 0,
      apiPort: 0,
      staffAccounts: { boss: 'admin' },
    });
    // Characters leave the world the moment their connection closes here; lingering is tested in logout.test.ts.
    server.ctx.scripts.setSetting('system:logout', 'lingerMinutes', 0);
    server.webhooks.retryDelaysMs = [];
    await server.listen();
    base = `http://127.0.0.1:${server.api?.port ?? 0}`;
  });

  after(async () => {
    for (const stop of stops) stop();
    for (const client of clients) client.disconnect();
    await server.stop();
    await rm(uoDataDir, { recursive: true, force: true });
    await rm(dataDir, { recursive: true, force: true });
  });

  test('every read and action has a catalog entry, so nothing reaches the API by accident', () => {
    const offered = [
      ...Object.keys(server.actions.reads),
      ...Object.keys(server.actions.actions),
    ].sort();
    assert.deepEqual(offered, Object.keys(CATALOG).sort());
  });

  test('a request needs a key, and the key is never stored', async () => {
    assert.equal((await call('/v1/status', undefined)).status, 401);
    assert.equal((await call('/v1/status', 'uojs_' + '0'.repeat(48))).status, 401);
    assert.equal((await call('/status', undefined)).status, 404);

    const secret = key('reader', '*:read');
    assert.match(secret, /^uojs_[0-9a-f]{48}$/);
    const status = await call('/v1/status', secret);
    assert.equal(status.status, 200);
    assert.equal(status.headers.get('access-control-allow-origin'), '*');
    assert.equal((await json(status))['serverName'], 'UOJS');

    server.access.flush();
    const onDisk = await readFile(join(dataDir, 'api.json'), 'utf8');
    assert.equal(onDisk.includes(secret), false, 'the key itself was written to disk');
    assert.match(onDisk, /"hash": "[0-9a-f]{64}"/);

    const preflight = await fetch(base + '/v1/broadcast', { method: 'OPTIONS' });
    assert.deepEqual(
      [preflight.status, preflight.headers.get('access-control-allow-headers')],
      [204, 'Authorization, Content-Type, Last-Event-ID'],
    );
  });

  test('scopes decide what a key may read and change', async () => {
    const reader = key('read-only', '*:read');
    const herald = key('herald', 'players:write');
    const worldly = key('worldly', 'world:*');

    assert.equal((await call('/v1/broadcast', reader, { text: 'hello' })).status, 403);
    assert.equal((await call('/v1/broadcast', herald, { text: 'hello' })).status, 200);
    const refused = await call('/v1/players', herald);
    assert.deepEqual(
      [refused.status, (await json(refused))['error']],
      [403, 'This key lacks the scope "players:read".'],
    );
    assert.equal((await call('/v1/world', worldly)).status, 200);
    assert.equal(
      (
        await call('/v1/spawners/create', worldly, {
          kind: 'rabbit',
          x: 50,
          y: 30,
          count: 1,
          range: 2,
          respawnSeconds: 60,
        })
      ).status,
      200,
    );
    assert.equal((await call('/v1/accounts', worldly)).status, 403);
    assert.equal(
      (await call('/v1/broadcast', herald, { text: 'x' }, { 'Content-Type': 'text/plain' })).status,
      415,
    );
    assert.equal(
      (await call('/v1/status', reader, undefined, { 'X-HTTP-Method-Override': 'DELETE' })).status,
      200,
    );

    // Sending every backup to another folder is as good as making backups: it needs that scope too.
    const settler = key('settler', 'settings:write', 'protected');
    const copyTo = { changes: { backupCopyDir: join(dataDir, '..', 'api-test-copies') } };
    const short = await call('/v1/settings/update', settler, copyTo);
    assert.deepEqual(
      [short.status, (await json(short))['error']],
      [403, 'This key lacks the scope "backups:write".'],
    );
    const backer = key('backer', 'settings:write', 'backups:write');
    assert.equal((await call('/v1/settings/update', backer, copyTo)).status, 403);
    const both = key('both', 'settings:write', 'backups:write', 'protected');
    assert.equal((await call('/v1/settings/update', both, copyTo)).status, 200);
    assert.equal(
      (await call('/v1/settings/update', both, { changes: { backupCopyDir: '' } })).status,
      200,
    );

    assert.throws(() => server.access.createKey('bad', ['everything'], 'test'), /is not a scope/);
    assert.throws(() => server.access.createKey('read-only', ['*:read'], 'test'), /already a key/);
    assert.throws(() => server.access.createKey('none', [], 'test'), /at least one scope/);
  });

  test('what the panel asks a password for needs the protected scope, and keys cannot manage keys', async () => {
    const everything = key('everything', '*');
    const trusted = key('trusted', '*', 'protected');
    assert.equal(
      (await call('/v1/accounts/create', everything, { account: 'pat', password: 'secret-pw' }))
        .status,
      200,
    );

    for (const [path, body] of [
      ['/v1/accounts/role', { account: 'pat', role: 'gm' }],
      ['/v1/accounts/delete', { account: 'pat' }],
      ['/v1/settings/update', { changes: { port: 2600 } }],
      ['/v1/server/shutdown', {}],
      ['/v1/webhooks/create', { url: 'http://127.0.0.1:9/', types: ['*'] }],
    ] as const) {
      const refused = await call(path, everything, body);
      assert.deepEqual(
        [refused.status, (await json(refused))['error']],
        [403, 'This needs a key with the "protected" scope.'],
        path,
      );
    }
    assert.equal(
      (await call('/v1/settings/update', everything, { changes: { serverName: 'Yew' } })).status,
      200,
    );
    assert.equal(
      (await call('/v1/accounts/role', trusted, { account: 'pat', role: 'gm' })).status,
      200,
    );
    assert.equal(server.ctx.roles.roleOf('pat'), 'gm');

    for (const path of ['/v1/keys', '/v1/session'])
      assert.equal((await call(path, trusted)).status, 404, path);
    for (const path of ['/v1/keys/create', '/v1/keys/revoke'])
      assert.equal((await call(path, trusted, { name: 'x', scopes: ['*'] })).status, 404, path);
  });

  test('the API describes itself to the key that asks', async () => {
    const index = await json(await call('/v1', key('curious', 'players:read', 'events:read')));
    const endpoints = index['endpoints'] as {
      method: string;
      path: string;
      scope: string;
      protected: boolean | string;
      allowed: boolean;
    }[];
    const at = (path: string) => endpoints.find((e) => e.path === path);
    assert.deepEqual(
      [at('/v1/players')?.method, at('/v1/players')?.allowed, at('/v1/accounts')?.allowed],
      ['GET', true, false],
    );
    assert.deepEqual(
      [
        at('/v1/accounts/role')?.scope,
        at('/v1/accounts/role')?.protected,
        at('/v1/settings/update')?.protected,
      ],
      ['accounts:write', true, 'sometimes'],
    );
    assert.equal(at('/v1/events')?.allowed, true);
    assert.equal(at('/v1/keys/create'), undefined);
    // The built-in events, and those the scripts' own api() adds.
    assert.deepEqual(index['events'], { ...EVENT_TYPES, ...server.ctx.scripts.apiEvents() });
    assert.deepEqual(index['key'], { name: 'curious', scopes: ['players:read', 'events:read'] });
  });

  test('the event stream carries what happens in the game, live, filtered, and replayed after a drop', async () => {
    const secret = key('listener', 'events:read');
    assert.equal((await call('/v1/events', key('deaf', 'players:read'))).status, 403);
    const all = await listen('/v1/events', secret);
    const speechOnly = await listen('/v1/events?types=player.speech,spawner.*', secret);

    const sam = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
    clients.push(sam);
    await sam.login('sam', 'secret');
    await sam.createCharacter({ name: 'Sam', cityIndex: 1 });
    sam.say('Hail and well met');
    await until('the speech event', () => all.some((e) => e.type === 'player.speech'));
    sam.disconnect();
    await until('the leave event', () => all.some((e) => e.type === 'player.leave'));

    const types = all.map((e) => e.type);
    for (const expected of [
      'account.created',
      'account.login',
      'character.created',
      'player.enter',
      'player.speech',
      'player.leave',
    ]) {
      assert.ok(types.includes(expected), `${expected} was not announced; got ${types.join(', ')}`);
    }
    const speech = all.find((e) => e.type === 'player.speech');
    assert.deepEqual(
      [speech?.data['name'], speech?.data['account'], speech?.data['text'], speech?.data['player']],
      ['Sam', 'sam', 'Hail and well met', true],
    );
    assert.deepEqual(
      all.map((e) => e.id),
      [...all.map((e) => e.id)].sort((a, b) => a - b),
      'events arrived out of order',
    );
    assert.deepEqual(
      speechOnly.map((e) => e.type),
      ['player.speech'],
    );
    assert.ok(
      Object.keys(EVENT_TYPES).includes('player.speech') && types.every((t) => t in EVENT_TYPES),
      'an event is not in the published list',
    );

    // A listener that was away asks for what it missed.
    const enter = all.find((e) => e.type === 'player.enter');
    const replayed = await listen('/v1/events?types=player.*', secret, {
      'Last-Event-ID': String(enter?.id),
    });
    await until('the replay', () => replayed.length >= 2);
    assert.deepEqual(
      replayed.map((e) => e.type),
      ['player.speech', 'player.leave'],
    );

    const recent = await json(await call(`/v1/events/recent?types=character.*`, secret));
    assert.deepEqual(
      (recent['events'] as GameEvent[]).map((e) => [e.type, e.data['name']]),
      [['character.created', 'Sam']],
    );
  });

  test('items can be listed, made and deleted, wherever they are', async () => {
    const GOLD = 0x0eed,
      DAGGER = 0x0f52,
      PACK = 0x0e75;
    const secret = key('quartermaster', 'items:*', 'characters:read');
    assert.equal(
      (await call('/v1/items/near?x=50&y=30&range=5', key('no-items', 'world:*'))).status,
      403,
    );
    const sam =
      (
        (await (await call('/v1/characters?q=sam', secret)).json()) as {
          serial: number;
          name: string;
        }[]
      )[0]?.serial ?? 0;
    type Listed = {
      serial: number;
      itemId: number;
      amount: number;
      depth: number;
      parent: number;
      container: boolean;
    };
    const owned = async (): Promise<{
      worn: (Listed & { layer: number })[];
      pack: Listed[];
      bank: Listed[];
    }> => (await (await call(`/v1/character/items?serial=${sam}`, secret)).json()) as never;
    const create = (body: Record<string, unknown>): Promise<Response> =>
      call('/v1/items/create', secret, body);
    // The catalogue says all it takes, and where a character is: its map too.
    assert.ok(CATALOG['/api/items/create']?.params?.['kind']);
    const where = (await (await call(`/v1/character?serial=${sam}`, secret)).json()) as {
      map: number;
      x: number;
    };
    assert.equal(where.map, 0);
    assert.equal(typeof where.x, 'number');

    const before = await owned();
    assert.deepEqual(
      before.pack.map((i) => [i.itemId, i.amount]).sort(),
      [
        [DAGGER, 1],
        [GOLD, 1000],
        // A new character's book to write in, and a candle.
        [0x0ff1, 1],
        [0x0a28, 1],
      ].sort(),
    );
    assert.deepEqual(before.bank, []);
    assert.ok(before.worn.some((i) => i.itemId === PACK && i.layer === 21));

    // Into the pack, the bank, a container inside the pack, and onto the ground.
    const gold = await json(await create({ itemId: GOLD, amount: 500, character: sam }));
    // Gold given to someone who has gold joins their pile.
    assert.deepEqual(gold['serials'], [before.pack.find((i) => i.itemId === GOLD)?.serial]);
    assert.equal(
      (await create({ itemId: GOLD, amount: 250, character: sam, bank: true })).status,
      200,
    );
    const bag =
      ((await json(await create({ itemId: PACK, character: sam })))['serials'] as number[])[0] ?? 0;
    const daggers = (await json(await create({ itemId: DAGGER, amount: 3, container: bag })))[
      'serials'
    ] as number[];
    assert.equal(daggers.length, 3, 'things that do not stack should arrive one by one');
    const scenery =
      (
        (await json(await create({ itemId: DAGGER, x: 50, y: 30, fixed: true })))[
          'serials'
        ] as number[]
      )[0] ?? 0;

    const after = await owned();
    assert.deepEqual(
      after.pack.filter((i) => i.itemId === GOLD).map((i) => i.amount),
      [1500],
    );
    assert.deepEqual(
      after.pack.filter((i) => i.parent === bag).map((i) => [i.itemId, i.depth]),
      [
        [DAGGER, 1],
        [DAGGER, 1],
        [DAGGER, 1],
      ],
    );
    assert.deepEqual(
      after.bank.map((i) => [i.itemId, i.amount]),
      [[GOLD, 250]],
    );

    const one = await json(await call(`/v1/item?serial=${bag}`, secret));
    assert.deepEqual(
      [
        one['owner'],
        one['container'],
        (one['contents'] as unknown[]).length,
        (one['place'] as { kind: string }).kind,
      ],
      ['Sam', true, 3, 'container'],
    );
    const near = (await json(await call('/v1/items/near?x=50&y=30&range=2', secret)))['items'] as {
      serial: number;
      fixed: boolean;
      x: number;
    }[];
    assert.deepEqual(
      near.filter((i) => i.serial === scenery).map((i) => [i.fixed, i.x]),
      [[true, 50]],
    );
    assert.equal(server.ctx.world.items.get(scenery)?.fixed, true);

    // What is refused, and why.
    for (const [bad, status] of [
      [{ itemId: GOLD, amount: 5 }, 400], // nowhere to go
      [{ itemId: GOLD, character: sam, x: 50, y: 30 }, 400], // two places
      [{ itemId: 0, character: sam }, 400],
      [{ itemId: GOLD, amount: 70_000, character: sam }, 400],
      [{ itemId: DAGGER, amount: 21, character: sam }, 400], // too many separate items
      [{ itemId: GOLD, character: 999_999 }, 404],
      [{ itemId: GOLD, container: daggers[0] }, 400], // a dagger holds nothing
      [{ itemId: GOLD, character: sam, fixed: true }, 400], // scenery is on the ground
      [{ itemId: GOLD, x: 5000, y: 30 }, 400],
    ] as const) {
      assert.equal((await create(bad)).status, status, JSON.stringify(bad));
    }

    const remove = (serial: number): Promise<Response> =>
      call('/v1/items/delete', secret, { serial });
    const pack = after.worn.find((i) => i.layer === 21)?.serial ?? 0;
    assert.equal((await remove(pack)).status, 400, 'a character lost their pack');
    assert.equal(
      (await remove(server.ctx.world.items.equippedOn(sam, 0x1d)?.serial ?? 0)).status,
      400,
      'a character lost their bank box',
    );
    const gone = await json(await remove(bag));
    assert.match(String(gone['message']), /and the 3 things in it/);
    assert.equal((await remove(bag)).status, 404);
    assert.equal(
      (await remove(daggers[0] ?? 0)).status,
      404,
      'what was in a deleted container outlived it',
    );
    assert.equal((await remove(scenery)).status, 200);
    // The book and candle a new character starts with, besides.
    assert.equal((await owned()).pack.length, 4);
  });

  test('what lies on the ground can be moved, changed, copied and laid by the area', async () => {
    const WALL = 0x0080,
      GRASS = 0x0177;
    const secret = key('decorator', 'items:*', 'characters:read');
    const act = async (
      path: string,
      body: Record<string, unknown>,
    ): Promise<Record<string, unknown> & { status: number }> => {
      const response = await call(`/v1/items/${path}`, secret, body);
      return { ...(await json(response)), status: response.status };
    };
    const placed = await act('create', { itemId: WALL, x: 52, y: 32, z: 20, fixed: true });
    const wall = (placed['serials'] as number[])[0] ?? 0;
    const at = (): number[] => {
      const place = server.ctx.world.items.get(wall)?.place as { x: number; y: number; z: number };
      return [place.x, place.y, place.z];
    };
    assert.deepEqual(at(), [52, 32, 20], 'a height given was not kept');

    // Nudged, then put somewhere outright.
    assert.equal((await act('move', { serial: wall, dx: 1, dz: -5 })).status, 200);
    assert.deepEqual(at(), [53, 32, 15]);
    assert.equal((await act('move', { serial: wall, x: 50, y: 31 })).status, 200);
    assert.deepEqual(at(), [50, 31, 15]);
    assert.equal(
      (await act('move', { serial: wall })).status,
      400,
      'a move to nowhere was accepted',
    );
    assert.equal((await act('move', { serial: wall, dx: 99 })).status, 400);

    // Its hue, its graphic, and whether it is scenery.
    assert.equal(
      (await act('change', { serial: wall, hue: 33, itemId: GRASS, fixed: false })).status,
      200,
    );
    const now = server.ctx.world.items.get(wall);
    assert.deepEqual([now?.hue, now?.itemId, now?.fixed], [33, GRASS, undefined]);
    assert.equal((await act('change', { serial: wall })).status, 400);

    // A copy beside it is another item just like it.
    const copy = await act('copy', { serial: wall, dx: 1 });
    const twin = server.ctx.world.items.get(copy['serial'] as number);
    assert.deepEqual([twin?.itemId, twin?.hue, (twin?.place as { x: number }).x], [GRASS, 33, 51]);

    // A floor laid level over a rectangle, and taken up again in one go.
    const floor = await act('fill', {
      itemId: GRASS,
      x: 50,
      y: 30,
      x2: 52,
      y2: 31,
      z: 0,
      fixed: true,
    });
    const laid = floor['serials'] as number[];
    assert.equal(laid.length, 6);
    assert.equal(
      (await act('fill', { itemId: GRASS, x: 0, y: 0, x2: 30, y2: 30, z: 0 })).status,
      400,
      'a fill of 961 tiles was accepted',
    );
    const lifted = await act('delete', { serials: [...laid, 999_999_999] });
    assert.match(String(lifted['message']), /^Deleted 6 items/);
    assert.equal(laid.filter((serial) => server.ctx.world.items.get(serial)).length, 0);

    // Only what lies on the ground: not something in a pack.
    const sam =
      ((await (await call('/v1/characters?q=sam', secret)).json()) as { serial: number }[])[0]
        ?.serial ?? 0;
    const pack = server.ctx.world.items.equippedOn(sam, 21)?.serial ?? 0;
    assert.equal((await act('move', { serial: pack, dx: 1 })).status, 400);
    for (const serial of [wall, twin?.serial ?? 0])
      assert.equal((await act('delete', { serial })).status, 200);
  });

  test('webhooks are sent signed, can be tested, and a dead one does not stop the others', async () => {
    const received: { body: string; signature: string; type: string }[] = [];
    const receiver: Server = createServer((req, res) => {
      let body = '';
      req.on('data', (chunk: Buffer) => (body += chunk.toString()));
      req.on('end', () => {
        received.push({
          body,
          signature: String(req.headers['x-uojs-signature']),
          type: String(req.headers['x-uojs-event']),
        });
        res.end('ok');
      });
    });
    await new Promise<void>((resolve) => receiver.listen(0, '127.0.0.1', resolve));
    stops.push(() => receiver.close());
    const url = `http://127.0.0.1:${(receiver.address() as AddressInfo).port}/hook`;

    const admin = key('hooks', 'events:*', 'world:write', 'protected');
    for (const bad of [
      { url: 'ftp://example.com/', types: ['*'] },
      { url, types: [] },
      { url, types: ['Not A Type'] },
      { url: 'http://user:pw@example.com/', types: ['*'] },
    ]) {
      assert.equal(
        (await call('/v1/webhooks/create', admin, bad)).status,
        400,
        JSON.stringify(bad),
      );
    }
    const dead = await json(
      await call('/v1/webhooks/create', admin, { url: 'http://127.0.0.1:9/', types: ['*'] }),
    );
    const made = await json(
      await call('/v1/webhooks/create', admin, { url, types: ['spawner.*'] }),
    );
    const hookSecret = String(made['secret']);
    assert.match(hookSecret, /^[0-9a-f]{48}$/);

    assert.equal(
      (
        await call('/v1/spawners/create', admin, {
          kind: 'rabbit',
          x: 50,
          y: 30,
          count: 1,
          range: 2,
          respawnSeconds: 60,
        })
      ).status,
      200,
    );
    await until('the delivery', () => received.length === 1);
    const delivery = received[0];
    const event = JSON.parse(delivery?.body ?? '{}') as GameEvent;
    assert.deepEqual(
      [delivery?.type, event.type, event.data['kind']],
      ['spawner.added', 'spawner.added', 'rabbit'],
    );
    assert.equal(
      delivery?.signature,
      `sha256=${createHmac('sha256', hookSecret)
        .update(delivery?.body ?? '')
        .digest('hex')}`,
    );

    const tested = await json(await call('/v1/webhooks/test', admin, { id: made['id'] }));
    assert.equal(tested['message'], `Test delivery to ${new URL(url).host}: it answered 200.`);
    assert.equal(received[1]?.type, 'webhook.test');

    const listed = (await json(await call('/v1/webhooks', admin)))['webhooks'] as {
      id: string;
      failures: number;
      lastResult: string;
      secret?: string;
    }[];
    assert.equal(
      JSON.stringify(listed).includes(hookSecret),
      false,
      'a signing secret was shown after creation',
    );
    await until(
      'the dead webhook to be noticed',
      () => (server.access.webhooks.find((h) => h.id === dead['id'])?.failures ?? 0) > 0,
    );
    assert.equal(
      server.access.webhooks.find((h) => h.id === dead['id'])?.lastResult,
      'could not be reached',
    );

    assert.equal((await call('/v1/webhooks/delete', admin, { id: dead['id'] })).status, 200);
    assert.equal((await call('/v1/webhooks/delete', admin, { id: made['id'] })).status, 200);
    assert.equal((await call('/v1/webhooks/delete', admin, { id: made['id'] })).status, 404);
  });

  test('what a key does is recorded under its name, and its secret appears nowhere', async () => {
    const secret = key('auditor', 'logs:read', 'players:write');
    await call('/v1/broadcast', secret, { text: 'Recorded' });
    const audit = (await json(await call('/v1/audit', secret)))['entries'] as {
      admin: string;
      action: string;
      ok: boolean;
    }[];
    assert.deepEqual(
      [audit[0]?.admin, audit[0]?.action, audit[0]?.ok],
      ['key:auditor', 'broadcast', true],
    );
    assert.ok(
      audit.some((e) => e.admin === 'key:everything' && e.action === 'accounts/role' && !e.ok),
      'a refusal was not recorded',
    );
    const everything =
      JSON.stringify(audit) + JSON.stringify(await json(await call('/v1/log', secret)));
    assert.equal(everything.includes(secret), false);
    assert.equal(
      everything.includes('secret-pw'),
      false,
      'a password sent through the API was recorded',
    );
  });

  test('a key made in the panel is shown once, works, and stops working when revoked', async () => {
    const panel = `http://127.0.0.1:${server.admin?.port ?? 0}`;
    const boss = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
    clients.push(boss);
    await boss.login('boss', 'secret');
    boss.disconnect();
    const post = (path: string, body: unknown, cookie: string): Promise<Response> =>
      fetch(panel + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: panel, Cookie: cookie },
        body: JSON.stringify(body),
      });
    const cookie =
      (await post('/api/login', { account: 'boss', password: 'secret' }, '')).headers
        .get('set-cookie')
        ?.split(';')[0] ?? '';
    // Signing in counts as the password for a while: this wants it asked.
    lapseConfirmation(server.admin, cookie);

    assert.equal(
      (await post('/api/keys/create', { name: 'site', scopes: ['server:read'] }, cookie)).status,
      403,
      'a key was made without the password',
    );
    const made = await json(
      await post(
        '/api/keys/create',
        { name: 'site', scopes: ['server:read'], confirmPassword: 'secret' },
        cookie,
      ),
    );
    const secret = String(made['key']);
    assert.equal((await call('/v1/status', secret)).status, 200);

    const shown = await (await fetch(panel + '/api/keys', { headers: { Cookie: cookie } })).text();
    assert.equal(
      shown.includes(secret) || shown.includes('"hash"'),
      false,
      'the panel showed a key or its hash after it was made',
    );
    assert.match(shown, /"name":"site","prefix":"uojs_[0-9a-f]{5}","scopes":\["server:read"\]/);
    const audit = await (await fetch(panel + '/api/audit', { headers: { Cookie: cookie } })).text();
    assert.equal(audit.includes(secret), false, 'the new key was written to the activity log');

    assert.equal((await post('/api/keys/revoke', { id: made['id'] }, cookie)).status, 200);
    assert.equal((await call('/v1/status', secret)).status, 401);
  });

  test('each key is limited in how fast it may ask, and wrong keys are slowed down', async () => {
    const eager = key('eager', 'server:read');
    const statuses: number[] = [];
    for (let batch = 0; batch < 13; batch++) {
      statuses.push(
        ...(await Promise.all(
          Array.from({ length: 50 }, async () => (await call('/v1/metrics', eager)).status),
        )),
      );
    }
    assert.deepEqual(
      [statuses.filter((s) => s === 200).length, statuses.filter((s) => s === 429).length],
      [600, 50],
    );
    assert.equal(
      (await call('/v1/metrics', key('patient', 'server:read'))).status,
      200,
      "one key used up another key's allowance",
    );

    const wrong: number[] = [];
    for (let i = 0; i < 25; i++)
      wrong.push((await call('/v1/status', `uojs_${String(i).padStart(48, '0')}`)).status);
    // Earlier tests in this file sent a few wrong keys from this address in the same minute.
    const refused = wrong.filter((s) => s === 401).length;
    assert.ok(
      refused >= 15 && refused <= 20,
      `${refused} wrong keys were answered before the limit`,
    );
    assert.deepEqual(wrong.slice(refused), new Array(25 - refused).fill(429));
    // Wrong keys from the address, past the limit, shut out only wrong keys: a good one still answers,
    // as it must behind a proxy, where everyone's requests come from the one address.
    assert.equal((await call('/v1/status', key('steady', 'server:read'))).status, 200);
  });
});
