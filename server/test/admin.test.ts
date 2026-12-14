import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { LoginRejectedError, UoClient } from '@uojs/client';
import { defaultConfig } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';
import { hide } from '../src/world/hiding.ts';
import { lapseConfirmation } from './support/panel-session.ts';

/** The web admin panel: who may use it, what it refuses, and what each action does. */
describe('admin panel', () => {
  let uoDataDir: string;
  let dataDir: string;
  let server: UoServer;
  let base: string;
  let configPath: string;
  let shutdowns = 0;
  let cookie = '';
  const clients: UoClient[] = [];

  interface Call {
    method?: string;
    body?: unknown;
    cookie?: string;
    origin?: string | null;
    contentType?: string;
  }
  /** A request as the panel's own page would send it, unless told otherwise. */
  const call = (path: string, options: Call = {}): Promise<Response> => {
    const headers: Record<string, string> = {};
    const method = options.method ?? (options.body === undefined ? 'GET' : 'POST');
    if (method !== 'GET') {
      if (options.origin !== null) headers['Origin'] = options.origin ?? base;
      headers['Content-Type'] = options.contentType ?? 'application/json';
    }
    const sent = options.cookie ?? cookie;
    if (sent) headers['Cookie'] = sent;
    return fetch(base + path, {
      method,
      headers,
      ...(method === 'GET' ? {} : { body: JSON.stringify(options.body ?? {}) }),
    });
  };
  const signIn = (account: string, password: string, options: Call = {}): Promise<Response> =>
    call('/api/login', { ...options, body: { account, password }, cookie: 'none=1' });
  /** Boss in a session of their own: a password given lately in another holds only there. */
  const freshSession = async (): Promise<void> => {
    const made = await signIn('boss', 'secret');
    cookie = (made.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    lapseConfirmation(server.admin, cookie);
  };
  const json = async (response: Response): Promise<Record<string, unknown>> =>
    (await response.json()) as Record<string, unknown>;

  const join_ = async (account: string): Promise<UoClient> => {
    const client = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
    clients.push(client);
    await client.login(account, 'secret');
    if (client.characters[0]) await client.playCharacter(0);
    else
      await client.createCharacter({
        name: account[0]?.toUpperCase() + account.slice(1),
        cityIndex: 1,
      });
    return client;
  };

  before(async () => {
    uoDataDir = await writeClientData();
    dataDir = await mkdtemp(join(tmpdir(), 'uojs-admin-'));
    configPath = join(dataDir, 'uojs.config.json');
    server = await UoServer.create(
      {
        ...defaultConfig,
        port: 0,
        dataDir,
        logLevel: 'silent',
        uoDataDir,
        maps: TEST_MAPS,
        startCities: TEST_CITIES,
        adminPort: 0,
        staffAccounts: { boss: 'admin', helper: 'gm' },
      },
      { configPath, onShutdown: () => void shutdowns++ },
    );
    // Characters leave the world the moment their connection closes here; lingering is tested in logout.test.ts.
    server.ctx.scripts.setSetting('system:logout', 'lingerMinutes', 0);
    await server.listen();
    base = `http://127.0.0.1:${server.admin?.port ?? 0}`;
    // Accounts are made by logging in to the game once.
    for (const account of ['boss', 'helper', 'pat']) (await join_(account)).disconnect();
  });

  after(async () => {
    for (const client of clients) client.disconnect();
    await server.stop();
    await rm(uoDataDir, { recursive: true, force: true });
    await rm(dataDir, { recursive: true, force: true });
  });

  test('serves its own three files, with headers that keep other content out', async () => {
    const page = await call('/');
    assert.equal(page.status, 200);
    assert.match(await page.text(), /<title>Shard admin<\/title>/);
    assert.match(
      page.headers.get('content-security-policy') ?? '',
      /default-src 'self'; frame-ancestors 'none'/,
    );
    assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
    assert.equal((await call('/app.js')).status, 200);
    assert.equal((await call('/app.css')).headers.get('content-type'), 'text/css; charset=utf-8');
    for (const path of [
      '/secret.txt',
      '/../package.json',
      '/app.js/../../src/config.ts',
      '/index.html',
    ]) {
      assert.equal((await call(path)).status, 404, path);
    }
  });

  test("a page's own address is the panel, and nothing else is", async () => {
    for (const path of ['/world', '/character/1234', '/aos/in-game', '/login-service/']) {
      const page = await call(path);
      assert.equal(page.status, 200, path);
      assert.match(await page.text(), /<title>Shard admin<\/title>/, path);
      assert.match(page.headers.get('content-security-policy') ?? '', /default-src 'self'/, path);
    }
    for (const path of ['/world/app.js', '/aos/config.json', '/world/../package.json'])
      assert.equal((await call(path)).status, 404, path);
  });

  test('nothing can be read or done without signing in', async () => {
    for (const path of [
      '/api/status',
      '/api/accounts',
      '/api/players',
      '/api/world',
      '/api/log',
      '/api/map',
      '/api/session',
    ]) {
      assert.equal((await call(path, { cookie: 'none=1' })).status, 401, path);
    }
    assert.equal((await call('/api/save', { body: {}, cookie: 'none=1' })).status, 401);
    assert.equal(
      (await call('/api/save', { body: {}, cookie: 'uojs_admin=' + 'a'.repeat(64) })).status,
      401,
    );
  });

  test('a game master signs in to their own areas and nothing more, and a click in the game comes back', async () => {
    const response = await signIn('helper', 'secret');
    assert.equal(response.status, 200);
    const gm = (response.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    const as = (path: string, body?: unknown): Promise<Response> =>
      call(path, { cookie: gm, ...(body === undefined ? {} : { body }) });

    const session = await json(await as('/api/session'));
    assert.deepEqual([session['account'], session['role']], ['helper', 'gm']);
    assert.ok(
      (session['areas'] as string[]).includes('items') &&
        !(session['areas'] as string[]).includes('accounts'),
    );
    // Their areas answer; the rest is not there at all, to read or to do.
    for (const path of ['/api/players', '/api/world', '/api/status', '/api/creatures?q='])
      assert.equal((await as(path)).status, 200, path);
    for (const path of [
      '/api/accounts',
      '/api/settings',
      '/api/log',
      '/api/audit',
      '/api/keys',
      '/api/backups',
    ])
      assert.equal((await as(path)).status, 404, path);
    assert.equal((await as('/api/save', {})).status, 404);
    assert.equal((await as('/api/accounts/ban', { account: 'pat', banned: true })).status, 404);
    assert.equal(server.ctx.accounts.get('pat')?.banned ?? false, false);
    // What asks an admin for their password is refused outright, even in an area they have.
    const pat =
      ((await (await as('/api/characters?q=pat')).json()) as { serial: number }[])[0]?.serial ?? 0;
    assert.equal(
      (await as('/api/characters/delete', { serial: pat, confirmPassword: 'secret' })).status,
      403,
    );
    assert.ok(server.ctx.world.characters.has(pat));
    assert.equal((await as('/api/characters/heal', { serial: pat })).status < 500, true);

    // Out of the game there is nowhere to click; in it, the cursor goes to their own character.
    assert.deepEqual(await json(await as('/api/staff/you')), { online: false });
    assert.equal((await as('/api/staff/target', {})).status, 409);
    const helper = await join_('helper');
    const you = await json(await as('/api/staff/you'));
    assert.deepEqual([you['online'], you['name']], [true, 'Helper']);
    const asked = as('/api/staff/target', {});
    await helper.until(() => helper.targetCursor !== undefined, 'the cursor to reach the game');
    helper.targetLocation(51, 31, 0);
    const picked = (await json(await asked))['picked'] as Record<string, unknown>;
    assert.deepEqual([picked['kind'], picked['x'], picked['y']], ['ground', 51, 31]);
    helper.disconnect();
    assert.equal((await as('/api/logout', {})).status, 200);
  });

  test('only a staff account with its game password can sign in, and every refusal reads the same', async () => {
    const refusals = await Promise.all([
      signIn('boss', 'wrong'),
      signIn('pat', 'secret'), // a real account, but a player
      signIn('helper', 'wrong'), // staff, with the wrong password
      signIn('nobody', 'secret'),
    ]);
    const messages = await Promise.all(
      refusals.map(async (r) => [r.status, (await json(r))['error']]),
    );
    assert.equal(
      new Set(messages.map((m) => JSON.stringify(m))).size,
      1,
      'refusals differ, which would leak which accounts exist',
    );
    assert.equal(messages[0]?.[0], 401);
    assert.equal(
      server.ctx.accounts.get('nobody'),
      undefined,
      'signing in must never create an account',
    );

    const ok = await signIn('boss', 'secret');
    assert.equal(ok.status, 200);
    const set = ok.headers.get('set-cookie') ?? '';
    assert.match(set, /^uojs_admin=[0-9a-f]{64}; HttpOnly; SameSite=Strict; Path=\//);
    cookie = set.split(';')[0] ?? '';
    assert.deepEqual(await json(await call('/api/session')), {
      account: 'boss',
      serverName: 'UOJS',
      role: 'admin',
      level: { key: 'admin', name: 'Admin', rank: 4 },
      permissions: null,
      areas: null,
    });
  });

  test('a request to change something is refused unless it comes from the panel itself', async () => {
    assert.equal(
      (await call('/api/save', { body: {}, origin: 'http://evil.example' })).status,
      403,
    );
    assert.equal((await call('/api/save', { body: {}, origin: null })).status, 403);
    assert.equal(
      (await call('/api/save', { body: {}, contentType: 'application/x-www-form-urlencoded' }))
        .status,
      415,
    );
    assert.equal((await call('/api/save', { method: 'PUT', body: {} })).status, 405);
    assert.equal(
      (await call('/api/broadcast', { body: { text: 'x'.repeat(20_000) } })).status,
      413,
    );
    assert.equal((await call('/api/nonsense', { body: {} })).status, 404);
    assert.equal((await call('/api/save', { body: {} })).status, 200);
  });

  test('shows the live state of the shard', async () => {
    const pat = await join_('pat');
    const status = await json(await call('/api/status'));
    assert.equal(status['players'], 1);
    assert.equal(status['accounts'], 3);
    assert.deepEqual(status['map'], { name: 'Test', width: 64, height: 64, drawable: true });

    const players = (await (await call('/api/players')).json()) as Record<string, unknown>[];
    assert.deepEqual(
      [players[0]?.['name'], players[0]?.['account'], players[0]?.['x'], players[0]?.['staff']],
      ['Pat', 'pat', 50, false],
    );

    const accounts = (await (await call('/api/accounts')).json()) as Record<string, unknown>[];
    const byName = new Map(accounts.map((a) => [a['username'], a]));
    assert.deepEqual(
      [
        byName.get('boss')?.['staff'],
        byName.get('helper')?.['staff'],
        byName.get('pat')?.['staff'],
      ],
      ['admin', 'gm', ''],
    );
    assert.deepEqual(
      [
        byName.get('pat')?.['online'],
        (byName.get('pat')?.['characters'] as { name: string }[]).map((c) => c.name),
      ],
      [true, ['Pat']],
    );
    assert.equal(
      JSON.stringify(accounts).includes('hash'),
      false,
      'password hashes left the server',
    );
    assert.equal(JSON.stringify(accounts).includes('salt'), false);

    const log = await json(await call('/api/log'));
    assert.ok((log['lines'] as string[]).some((line) => /admin panel: boss signed in/.test(line)));

    // The map is one pixel per 8x8 tiles, four bytes a pixel.
    const map = await call('/api/map');
    assert.equal(map.status, 200);
    assert.equal((await map.arrayBuffer()).byteLength, (64 / 8) * (64 / 8) * 4);
    // Zoomed in, it is asked for a square at a time, a pixel a tile; what lies beyond the map's edge is left clear.
    const square = await call('/api/map/detail?cx=0&cy=0');
    assert.equal(square.status, 200);
    const pixels = new Uint8Array(await square.arrayBuffer());
    assert.equal(pixels.length, 256 * 256 * 4);
    const alpha = (x: number, y: number): number | undefined => pixels[(y * 256 + x) * 4 + 3];
    assert.deepEqual(
      [alpha(10, 10), alpha(63, 63), alpha(64, 10), alpha(200, 200)],
      [255, 255, 0, 0],
    );
    // Water and grass are not the same colour.
    assert.notDeepEqual(
      [...pixels.subarray((10 * 256 + 20) * 4, (10 * 256 + 20) * 4 + 3)],
      [...pixels.subarray((10 * 256 + 21) * 4, (10 * 256 + 21) * 4 + 3)],
    );
    for (const bad of ['cx=1&cy=0', 'cx=-1&cy=0', 'cx=0.5&cy=0', 'cx=0'])
      assert.equal((await call(`/api/map/detail?${bad}`)).status, bad === 'cx=0' ? 200 : 400, bad);
    pat.disconnect();
  });

  test('broadcast reaches players, disconnect removes one, and a ban keeps them out until lifted', async () => {
    const pat = await join_('pat');
    const sent = await json(
      await call('/api/broadcast', { body: { text: 'Restart in five minutes\u0007' } }),
    );
    assert.equal(sent['message'], 'Sent to 1 player.');
    await pat.until(() => pat.systemMessages.includes('Restart in five minutes'), 'the broadcast');
    assert.equal((await call('/api/broadcast', { body: { text: '   ' } })).status, 400);

    assert.equal(
      (await call('/api/players/kick', { body: { serial: pat.player?.serial } })).status,
      200,
    );
    await pat.untilClosed();
    assert.equal(
      (await call('/api/players/kick', { body: { serial: pat.player?.serial } })).status,
      404,
    );

    const again = await join_('pat');
    assert.equal(
      (await call('/api/accounts/ban', { body: { account: 'pat', banned: true } })).status,
      200,
    );
    await again.untilClosed();
    await assert.rejects(
      new UoClient({ port: server.ctx.listenPort }).login('pat', 'secret'),
      (error: unknown) => {
        assert.ok(error instanceof LoginRejectedError);
        assert.equal(error.reason, 2);
        return true;
      },
    );
    assert.equal(
      (
        await call('/api/accounts/ban', {
          body: { account: 'boss', banned: true, confirmPassword: 'secret' },
        })
      ).status,
      400,
      'an admin banned themselves',
    );
    assert.equal(
      (await call('/api/accounts/ban', { body: { account: 'ghost', banned: true } })).status,
      404,
    );

    assert.equal(
      (await call('/api/accounts/ban', { body: { account: 'pat', banned: false } })).status,
      200,
    );
    (await join_('pat')).disconnect();
  });

  test('spawners and houses can be listed and removed', async () => {
    const boss = await join_('boss');
    boss.say('[go 50 30');
    await boss.until(() => boss.position.y === 30, 'the teleport');
    boss.say('[spawner rabbit 2 3 60');
    boss.say('[house 0x64 Panel House');
    await boss.until(() => boss.houses.size === 1, 'the house');

    let world = (await (await call('/api/world')).json()) as {
      spawners: { id: number; kind: string }[];
      houses: { serial: number; name: string; owner: string }[];
      creatures: number[];
    };
    assert.deepEqual(
      world.spawners.map((s) => [s.id, s.kind]),
      [[1, 'rabbit']],
    );
    assert.deepEqual(
      world.houses.map((h) => [h.name, h.owner]),
      [['Panel House', 'Boss']],
    );
    // The overview counts as the World page lists: a ship is kept with the houses, but is not one.
    const counts = async (): Promise<unknown[]> => {
      const status = await json(await call('/api/status'));
      return [status['houses'], status['ships']];
    };
    assert.deepEqual(await counts(), [1, 0]);
    const { services } = server.ctx.world;
    const boats = services.get('boats')!;
    services.set('boats', { ...boats, find: (serial: number) => serial });
    try {
      assert.deepEqual(await counts(), [0, 1]);
    } finally {
      services.set('boats', boats);
    }

    assert.equal(
      (await call('/api/houses/demolish', { body: { serial: world.houses[0]?.serial } })).status,
      200,
    );
    assert.equal((await call('/api/spawners/delete', { body: { id: 1 } })).status, 200);
    assert.equal((await call('/api/spawners/delete', { body: { id: 1 } })).status, 404);
    await boss.until(() => boss.houses.size === 0, 'the house to go');
    world = (await (await call('/api/world')).json()) as typeof world;
    assert.deepEqual(
      [world.spawners.length, world.houses.length, world.creatures.length],
      [0, 0, 0],
    );
    boss.disconnect();
  });

  test('settings are checked, saved to the config file, and applied now or held for a restart', async () => {
    const before = await json(await call('/api/settings'));
    assert.equal((before['values'] as Record<string, unknown>)['serverName'], 'UOJS');
    assert.equal(before['configFile'], configPath);

    const saved = await json(
      await call('/api/settings/update', {
        body: { changes: { serverName: 'Moonglow', tickMs: 100, saveIntervalMs: 2000 } },
      }),
    );
    assert.match(
      String(saved['message']),
      /Changed now: Shard name, Write changes every \(ms\)\. Saved for the next restart: Game tick \(ms\)\./,
    );
    assert.equal(server.ctx.config.serverName, 'Moonglow');
    assert.equal(
      server.ctx.config.tickMs,
      50,
      'a setting that needs a restart changed the running server',
    );
    assert.deepEqual(JSON.parse(await readFile(configPath, 'utf8')), {
      serverName: 'Moonglow',
      tickMs: 100,
      saveIntervalMs: 2000,
    });
    assert.equal((await json(await call('/api/status')))['pendingRestart'], 1);
    assert.equal(
      ((await json(await call('/api/settings')))['values'] as Record<string, unknown>)['tickMs'],
      100,
    );

    // One bad value refuses the whole change.
    for (const changes of [
      { serverName: 'Fine', tickMs: 5 },
      { serverName: '' },
      { publicAddress: 'not-an-address' },
      { dataDir: 'elsewhere' },
      { staffAccounts: {} },
    ]) {
      assert.equal(
        // The address given to clients asks for the password, as the other network settings do.
        (await call('/api/settings/update', { body: { changes, confirmPassword: 'secret' } }))
          .status,
        400,
        JSON.stringify(changes),
      );
    }
    assert.equal(server.ctx.config.serverName, 'Moonglow');

    // Where the server listens decides who can reach it, so that asks for the password again.
    await freshSession();
    const asked = await call('/api/settings/update', { body: { changes: { port: 2600 } } });
    assert.deepEqual([asked.status, (await json(asked))['needsPassword']], [403, true]);
    assert.equal(
      (
        await call('/api/settings/update', {
          body: { changes: { port: 2600 }, confirmPassword: 'wrong' },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await call('/api/settings/update', {
          body: { changes: { port: 2600 }, confirmPassword: 'secret' },
        })
      ).status,
      200,
    );
    assert.equal((JSON.parse(await readFile(configPath, 'utf8')) as { port: number }).port, 2600);
    await call('/api/settings/update', { body: { changes: { serverName: 'UOJS' } } });
  });

  test('accounts can be created, given a password and a role, and deleted', async () => {
    assert.equal(
      (await call('/api/accounts/create', { body: { account: 'newbie', password: 'hunter2pw' } }))
        .status,
      200,
    );
    assert.equal(
      (await call('/api/accounts/create', { body: { account: 'newbie', password: 'other' } }))
        .status,
      400,
    );
    assert.equal(
      (await call('/api/accounts/create', { body: { account: 'bad name!', password: 'x' } }))
        .status,
      400,
    );
    assert.equal(
      (await call('/api/accounts/create', { body: { account: 'empty', password: '' } })).status,
      400,
    );

    assert.equal(
      (await call('/api/accounts/password', { body: { account: 'newbie', password: 'second-pw' } }))
        .status,
      200,
    );
    await assert.rejects(
      new UoClient({ port: server.ctx.listenPort }).login('newbie', 'hunter2pw'),
      LoginRejectedError,
    );
    const newbie = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
    clients.push(newbie);
    await newbie.login('newbie', 'second-pw');
    await newbie.createCharacter({ name: 'Newbie', cityIndex: 1 });
    const serial = newbie.player?.serial ?? 0;
    // Another admin's password is not changed on the strength of an open session alone.
    await freshSession();
    assert.equal(
      (
        await call('/api/accounts/password', {
          body: { account: 'helper', password: 'taken-over' },
        })
      ).status,
      403,
    );

    // Roles decide who controls the server: password again, never your own, and it applies at once.
    assert.equal(
      (await call('/api/accounts/role', { body: { account: 'newbie', role: 'admin' } })).status,
      403,
    );
    assert.equal(
      (
        await call('/api/accounts/role', {
          body: { account: 'boss', role: '', confirmPassword: 'secret' },
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await call('/api/accounts/role', {
          body: { account: 'newbie', role: 'king', confirmPassword: 'secret' },
        })
      ).status,
      400,
    );
    // Only a level below your own: an Admin gives Seer and those under it, and Admin is the Owner's to give.
    const admin = await call('/api/accounts/role', {
      body: { account: 'newbie', role: 'admin', confirmPassword: 'secret' },
    });
    assert.equal(admin.status, 403);
    assert.match(String((await json(admin))['error']), /Only those above Admin may give it/);
    assert.equal(
      (
        await call('/api/accounts/role', {
          body: { account: 'newbie', role: 'seer', confirmPassword: 'secret' },
        })
      ).status,
      200,
    );
    // Kept with the world, not written to the config file.
    assert.equal(server.ctx.roles.roleOf('newbie'), 'seer');
    assert.equal(
      'staffAccounts' in (JSON.parse(await readFile(configPath, 'utf8')) as object),
      false,
    );
    assert.equal(
      server.ctx.world.mobiles.get(serial)?.accessLevel,
      3,
      'the level did not reach the character already in the game',
    );
    const theirs =
      (await signIn('newbie', 'second-pw')).headers.get('set-cookie')?.split(';')[0] ?? '';
    assert.equal((await call('/api/status', { cookie: theirs })).status, 200);
    assert.equal(
      (
        await call('/api/accounts/role', {
          body: { account: 'newbie', role: '', confirmPassword: 'secret' },
        })
      ).status,
      200,
    );
    assert.equal(
      (await call('/api/status', { cookie: theirs })).status,
      401,
      'a removed seer kept their session',
    );

    await freshSession();
    assert.equal((await call('/api/accounts/delete', { body: { account: 'newbie' } })).status, 403);
    assert.equal(
      (await call('/api/accounts/delete', { body: { account: 'boss', confirmPassword: 'secret' } }))
        .status,
      400,
    );
    assert.equal(
      (
        await call('/api/accounts/delete', {
          body: { account: 'newbie', confirmPassword: 'secret' },
        })
      ).status,
      200,
    );
    await newbie.untilClosed();
    assert.equal(server.ctx.accounts.get('newbie'), undefined);
    assert.equal(server.ctx.world.characters.has(serial), false);
    await server.ctx.save();
    const saved = new DatabaseSync(join(dataDir, 'world.db'), { readOnly: true });
    try {
      assert.equal(
        saved.prepare('SELECT key FROM accounts WHERE key = ?').get('newbie'),
        undefined,
      );
    } finally {
      saved.close();
    }
  });

  test('what ails or protects a character is shown, and can be mended: heal, cure, reveal, and the three stats', async () => {
    const accounts = (await (await call('/api/accounts')).json()) as {
      username: string;
      characters: { serial: number }[];
    }[];
    const serial = accounts.find((a) => a.username === 'pat')?.characters[0]?.serial ?? 0;
    type State = {
      hidden: boolean;
      casting: boolean;
      paralyzed: boolean;
      poison: { level: number; name: string } | null;
      statChanges: { str: number };
      fighting: unknown;
      disguise: string | null;
    };
    type Sheet = {
      hits: number | null;
      hitsMax: number;
      str: number;
      armour: number;
      weapon: { itemId: number; skill: string; damage: number[] } | null;
      state: State;
      pets: { name: string; kind: string; summoned: boolean; mood: string | null }[];
      standing: {
        fame: number;
        karma: number;
        title: string | null;
        tithing: number | null;
        form: string | null;
      };
    };
    const read = async (): Promise<Sheet> =>
      (await (await call(`/api/character?serial=${serial}`)).json()) as Sheet;
    const post = async (path: string, body: object = {}): Promise<number> =>
      (await call(path, { body: { serial, ...body } })).status;
    const { world, afflictions, combat } = server.ctx;

    // Offline nothing ails anyone, and only what is saved can be changed.
    let sheet = await read();
    assert.deepEqual(
      [sheet.state.hidden, sheet.state.poison, sheet.weapon, sheet.armour],
      [false, null, null, 0],
    );
    assert.deepEqual([sheet.state.disguise, sheet.pets], [null, []]);
    assert.equal(await post('/api/characters/cure'), 400);
    assert.equal(await post('/api/characters/reveal'), 400);

    const pat = await join_('pat');
    const mobile = world.mobiles.get(serial);
    assert.ok(mobile);
    const lastEvent = world.events.lastId;
    world.items.create(0x0f52, { kind: 'equipped', parent: serial, layer: 1 });
    world.items.create(0x1b73, { kind: 'equipped', parent: serial, layer: 2 });
    hide(world, mobile);
    assert.equal(afflictions.poison(mobile, 2, undefined), true);
    afflictions.paralyze(mobile, 600_000);
    afflictions.curse(mobile, ['str'], 5, 600_000);
    combat.setHits(mobile, 10);

    // A pet, something summoned, and another shape: each a script's doing, and each on the sheet.
    const { npcs, scripts } = server.ctx;
    const [horse, vortex] = [
      npcs.spawn('horse', { map: mobile.map, x: mobile.x + 1, y: mobile.y, z: mobile.z }),
      npcs.spawn('energyvortex', { map: mobile.map, x: mobile.x, y: mobile.y + 1, z: mobile.z }),
    ];
    assert.ok(horse && vortex);
    const pets = world.services.get('pets') as unknown as {
      adopt(pet: unknown, master: unknown): void;
    };
    pets.adopt(scripts.being(horse), scripts.being(mobile));
    scripts.being(vortex).setSummoned(true);
    scripts.being(vortex).setMaster(scripts.being(mobile));
    (
      world.services.get('disguises') as unknown as {
        polymorph(who: unknown, body: number, seconds: number): void;
      }
    ).polymorph(scripts.being(mobile), 0xd9, 600);

    sheet = await read();
    assert.deepEqual(
      sheet.pets.map((pet) => [pet.name, pet.kind, pet.summoned, pet.mood]),
      [
        ['a horse', 'horse', false, 'wonderfully happy'],
        ['an energy vortex', 'energyvortex', true, null],
      ],
    );
    assert.equal(sheet.state.disguise, 'polymorph');

    // Staff can part a master and a pet, give one away, and end a disguise.
    assert.equal(await post('/api/characters/undisguise'), 200);
    assert.equal(await post('/api/characters/undisguise'), 400);
    assert.equal(mobile.body, mobile.record.body);
    const creature = async (path: string, which: number, body: object = {}): Promise<number> =>
      (await call(path, { body: { creature: which, ...body } })).status;
    assert.equal(await creature('/api/pets/release', horse.serial), 200);
    assert.deepEqual(
      [horse.npc?.master, await creature('/api/pets/release', horse.serial)],
      [undefined, 400],
    );
    assert.equal(await creature('/api/pets/give', horse.serial, { serial }), 200);
    assert.deepEqual(
      [horse.npc?.master, await creature('/api/pets/give', horse.serial, { serial })],
      [serial, 400],
    );
    assert.equal(
      await creature('/api/pets/give', vortex.serial, { serial }),
      400,
      'what was summoned is not given away',
    );
    assert.equal(await creature('/api/pets/release', vortex.serial), 200);
    assert.equal(world.mobiles.has(vortex.serial), false);
    assert.equal(await creature('/api/pets/release', 0x7fff0000), 404);
    // Let go first: a pet is saved, and one taken out of the world behind its script's back would be put back when the scripts are next read.
    assert.equal(await creature('/api/pets/release', horse.serial), 200);
    npcs.remove(horse);

    // A chest takes a lock and a trap; arms that are worn are mended; and what is on a thing is in its notes.
    type Item = { notes: string[] };
    const item = async (which: number): Promise<Item> =>
      (await (await call(`/api/item?serial=${which}`)).json()) as Item;
    const thing = async (path: string, which: number, body: object = {}): Promise<number> =>
      (await call(path, { body: { serial: which, ...body } })).status;
    const chest = world.items.create(0x0e42, {
      kind: 'world',
      map: mobile.map,
      x: mobile.x,
      y: mobile.y,
      z: mobile.z,
    });
    const dagger = world.items.equippedOn(serial, 1);
    assert.ok(dagger);
    assert.deepEqual((await item(chest.serial)).notes, []);
    assert.equal(await thing('/api/items/lock', chest.serial), 200);
    assert.equal(await thing('/api/items/trap', chest.serial, { harm: 40 }), 200);
    assert.deepEqual((await item(chest.serial)).notes, ['locked by magic', 'trapped (40 harm)']);
    assert.equal(await thing('/api/items/lock', chest.serial, { strength: 70 }), 200);
    assert.equal(await thing('/api/items/trap', chest.serial, { harm: 0 }), 200);
    assert.deepEqual((await item(chest.serial)).notes, ['locked (strength 70)']);
    assert.equal(await thing('/api/items/lock', chest.serial, { locked: false }), 200);
    assert.deepEqual((await item(chest.serial)).notes, []);
    assert.equal(await thing('/api/items/lock', dagger.serial), 400, 'a dagger is no chest');
    assert.equal(await thing('/api/items/trap', chest.serial, { harm: 500 }), 400);
    // Turned as a house's interior decorator turns it: a wooden chest's two ways.
    assert.equal(await thing('/api/items/decorate', chest.serial, { action: 'turn' }), 200);
    assert.equal(chest.itemId, 0x0e43);
    assert.equal(await thing('/api/items/decorate', chest.serial, { action: 'spin' }), 400);
    world.items.delete(chest);

    assert.equal(
      await thing('/api/items/mend', dagger.serial),
      400,
      'a thing that has never seen a fight needs no mending',
    );
    world.items.setData(dagger, {
      props: { hits: 4, maxHits: 30, quality: 'exceptional', maker: 'Wat' },
    });
    assert.deepEqual((await item(dagger.serial)).notes, [
      'exceptional, made by Wat',
      'condition 4 of 30',
    ]);
    assert.equal(await thing('/api/items/mend', dagger.serial), 200);
    assert.deepEqual(
      [dagger.data?.props?.['hits'], await thing('/api/items/mend', dagger.serial)],
      [30, 400],
    );
    world.items.setData(dagger, {});
    assert.equal(
      await thing('/api/items/mend', world.items.equippedOn(serial, 21)?.serial ?? 0),
      400,
    );
    // Item properties came with Age of Shadows: before it, nothing offers them.
    assert.equal((await call('/api/item-properties')).status, 409);
    assert.equal(
      await thing('/api/items/properties', dagger.serial, { properties: { hitChance: 10 } }),
      409,
    );
    assert.deepEqual(sheet.state.poison, { level: 2, name: 'greater' });
    assert.deepEqual(
      [
        sheet.state.hidden,
        sheet.state.paralyzed,
        sheet.state.statChanges.str,
        sheet.state.fighting,
        sheet.state.casting,
      ],
      [true, true, -5, null, false],
    );
    assert.ok(sheet.hits !== null && sheet.hits <= 10);
    // A dagger in hand, and a buckler that is worth one point to the unskilled.
    assert.deepEqual(
      [sheet.weapon?.itemId, sheet.weapon?.skill, sheet.weapon?.damage, sheet.armour],
      [0x0f52, 'Fencing', [3, 15], 1],
    );

    assert.equal(await post('/api/characters/heal'), 200);
    assert.equal(mobile.hits, mobile.hitsMax);
    assert.equal(await post('/api/characters/cure'), 200);
    assert.deepEqual(
      [mobile.poison, mobile.paralyzed, mobile.str],
      [undefined, false, mobile.record.str],
    );
    assert.equal(await post('/api/characters/cure'), 400, 'cured of nothing');
    assert.equal(await post('/api/characters/reveal'), 200);
    assert.equal(mobile.hidden, false);
    assert.equal(await post('/api/characters/reveal'), 400);

    assert.equal(await post('/api/characters/stats', { str: 80, dex: 40, int: 30 }), 200);
    assert.deepEqual(
      [mobile.str, mobile.dex, mobile.int, mobile.hitsMax, mobile.stamMax],
      [80, 40, 30, 90, 40],
    );
    assert.equal(await post('/api/characters/stats', { str: 5, dex: 40, int: 30 }), 400);
    assert.equal(await post('/api/characters/stats', {}), 400, 'nothing named to set');
    assert.equal(await post('/api/characters/stats', { dex: 41 }), 200, 'only what is named');
    assert.deepEqual([mobile.str, mobile.dex, mobile.int], [80, 41, 30]);
    assert.equal(await post('/api/characters/stats', { dex: 40 }), 200);
    // Fame and karma in every era; tithing points only from Age of Shadows on.
    assert.equal(await post('/api/characters/standing', { fame: 12000, karma: -12000 }), 200);
    assert.deepEqual(
      [mobile.record.props?.['fame'], mobile.record.props?.['karma']],
      [12000, -12000],
    );
    assert.equal(await post('/api/characters/standing', { tithing: 100 }), 409);
    assert.equal(await post('/api/characters/standing', { karma: 40000 }), 400);
    assert.equal(await post('/api/characters/standing', {}), 400);
    const standing = (await read()).standing;
    assert.deepEqual(
      [standing.fame, standing.karma, standing.tithing, standing.form],
      [12000, -12000, null, null],
    );
    assert.match(standing.title ?? '', /^The Dread /);
    await pat.until(
      () => pat.player?.hitsMax === 90,
      'the player to be told of their new strength',
    );

    // Each of those is an event an outside program can follow.
    const seen = world.events.since(lastEvent).map((event) => event.type);
    for (const type of ['player.hidden', 'player.poisoned', 'player.cured', 'player.revealed'])
      assert.ok(seen.includes(type), `no ${type} event`);

    combat.setHits(mobile, 10);
    pat.disconnect();
    for (let i = 0; i < 100 && world.mobiles.has(serial); i++)
      await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(await post('/api/characters/heal'), 200);
    assert.equal(await post('/api/characters/stats', { str: 50, dex: 50, int: 25 }), 200);
    sheet = await read();
    assert.deepEqual([sheet.hits, sheet.str, sheet.hitsMax], [null, 50, 75]);
  });

  test('items are found by name, places by name, and a character can be hidden', async () => {
    type Found = { itemId: number; name: string; kind: string; stackable: boolean };
    const search = async (q: string): Promise<Found[]> =>
      (await json(await call(`/api/items/search?q=${encodeURIComponent(q)}`)))['items'] as Found[];
    // The test client's data names a handful of things; a real client names thousands.
    assert.deepEqual(await search('g'), [], 'one letter is too little to go on');
    const gold = await search('gold');
    assert.deepEqual(
      gold.slice(0, 1).map((item) => [item.itemId, item.name, item.kind, item.stackable]),
      [[0x0eed, 'gold coin', 'stacks', true]],
    );
    // And the plain items the game names (items/catalogue), where the client's data does not name their graphics.
    assert.ok(gold.some((item) => item.itemId === 0x108a && item.name === 'gold ring'));
    // The name itself, then names that begin with it, then the rest; and the file's underscores and capitals are plain words.
    assert.deepEqual(
      (await search('back')).map((item) => item.name),
      ['backpack', 'pack on the back'],
    );
    assert.deepEqual(
      (await search('DAGGER')).map((item) => [item.itemId, item.kind]),
      [[0x0f52, 'weapon']],
    );
    assert.deepEqual(await search('nothing-is-called-this'), []);

    const places = (await json(await call('/api/places')))['places'] as {
      name: string;
      kind: string;
      x: number;
      y: number;
    }[];
    assert.deepEqual(
      places.map((p) => [p.name, p.kind, p.x, p.y]),
      [
        ['Far, Field', 'start', 50, 50],
        ['Near, Field', 'start', 10, 10],
      ],
    );

    const accounts = (await (await call('/api/accounts')).json()) as {
      username: string;
      characters: { serial: number }[];
    }[];
    const serial = accounts.find((a) => a.username === 'helper')?.characters[0]?.serial ?? 0;
    assert.equal(
      (await call('/api/characters/hide', { body: { serial } })).status,
      400,
      'someone who is not in the game',
    );
    const helper = await join_('helper');
    assert.equal((await call('/api/characters/hide', { body: { serial } })).status, 200);
    assert.equal(server.ctx.world.mobiles.get(serial)?.hidden, true);
    await helper.until(() => helper.hidden, 'the player to be told they are hidden');
    assert.equal(
      (await call('/api/characters/hide', { body: { serial } })).status,
      400,
      'already hidden',
    );
    assert.equal((await call('/api/characters/reveal', { body: { serial } })).status, 200);
    helper.disconnect();
    for (let i = 0; i < 100 && server.ctx.world.mobiles.has(serial); i++)
      await new Promise((resolve) => setTimeout(resolve, 20));
  });

  test('weapons, armour and the fuller facts about creatures can be looked up', async () => {
    type Weapon = {
      itemId: number;
      skill: string;
      damage: number[];
      strength: number;
      swingSeconds: number;
      ranged: { range: number; ammo: number } | null;
    };
    const weapons = (await json(await call('/api/weapons')))['weapons'] as Weapon[];
    // Every plain weapon, as its item script has it (game/items/catalogue).
    assert.ok(weapons.length > 50);
    const bow = ((await json(await call('/api/weapons?q=0x13b2')))['weapons'] as Weapon[])[0];
    assert.deepEqual(
      [bow?.skill, bow?.damage, bow?.strength, bow?.ranged],
      ['Archery', [9, 41], 20, { range: 10, ammo: 0x0f3f, ammoName: '', thrown: false }],
    );
    // A thrown weapon uses nothing up; its range is its best reach (from Stygian Abyss, whose weapon it is: here none).
    const boomerang = ((await json(await call('/api/weapons?q=0x8ff')))['weapons'] as Weapon[])[0];
    assert.equal(boomerang, undefined, 'not a weapon before its era');
    // 15000 / (200 x 20) seconds at 100 stamina.
    assert.equal(bow?.swingSeconds, 3.75);
    assert.deepEqual(
      (await json(await call('/api/weapons?q=nothing-is-called-this')))['weapons'],
      [],
    );

    // A script's settings are read, changed and put back from the panel, by admins.
    type Managed = {
      key: string;
      script: string;
      ref: string;
      settings: {
        key: string;
        label: string;
        value: unknown;
        default: unknown;
        changed: boolean;
      }[];
    };
    const scripts = async (): Promise<{ systems: Managed[]; off: { ref: string }[] }> =>
      (await json(await call('/api/scripts'))) as never;
    const pets = async (): Promise<Managed | undefined> =>
      (await scripts()).systems.find((sys) => sys.key === 'pets');
    assert.deepEqual(
      (await pets())?.settings.find((st) => st.key === 'hands'),
      {
        key: 'hands',
        label: 'Hands a master has',
        help: 'How many pets and summoned creatures one master may have at a time. Most take one hand; the great ones take more.',
        type: 'number',
        default: 5,
        min: 1,
        max: 50,
        value: 5,
        changed: false,
      },
    );
    const setting = async (body: object): Promise<{ status: number; said: string }> => {
      const answer = await call('/api/scripts/setting', { body });
      const data = await json(answer);
      return { status: answer.status, said: String(data['message'] ?? data['error']) };
    };
    assert.deepEqual(await setting({ script: 'system:pets', key: 'hands', value: 8 }), {
      status: 200,
      said: 'Hands a master has is now 8.',
    });
    assert.deepEqual(
      [
        (await pets())?.settings.find((st) => st.key === 'hands')?.value,
        (await pets())?.settings.find((st) => st.key === 'hands')?.changed,
      ],
      [8, true],
    );
    assert.deepEqual(
      await setting({ script: 'system:pets', key: 'hungerOnlyOnline', value: false }),
      { status: 200, said: 'Pets grow hungry only while their master is in the game is now off.' },
    );
    assert.deepEqual(await setting({ script: 'system:pets', key: 'hands', value: 500 }), {
      status: 400,
      said: 'Hands a master has: it cannot be more than 50.',
    });
    assert.deepEqual(await setting({ script: 'system:pets', key: 'paws', value: 1 }), {
      status: 400,
      said: 'There is no setting "paws" on system pets.',
    });
    assert.deepEqual(await setting({ script: 'system:pets', key: 'hands' }), {
      status: 200,
      said: 'Hands a master has is back as the script has it: 5.',
    });
    await setting({ script: 'system:pets', key: 'hungerOnlyOnline' });

    // Every creature has its numbers as settings: listed by how many, had one creature at a time, and changed like any other.
    type Counted = { key: string; settings: unknown[]; settingCount: number; changedCount: number };
    const listedOrc = async (): Promise<Counted | undefined> =>
      ((await json(await call('/api/scripts')))['creatures'] as Counted[]).find(
        (c) => c.key === 'orc',
      );
    const orcSetting = async (
      key: string,
    ): Promise<{ value: unknown; default: unknown; changed: boolean } | undefined> =>
      (
        (await json(await call('/api/scripts/settings?script=creature:orc')))['settings'] as {
          key: string;
          value: unknown;
          default: unknown;
          changed: boolean;
        }[]
      ).find((st) => st.key === key);
    assert.deepEqual(
      [
        (await listedOrc())?.settings,
        (await listedOrc())?.changedCount,
        ((await listedOrc())?.settingCount ?? 0) > 15,
      ],
      [[], 0, true],
    );
    assert.deepEqual(
      [
        (await orcSetting('hitsMax'))?.value,
        (await orcSetting('str'))?.value,
        await orcSetting('taming'),
      ],
      [72, 108, undefined],
    );
    assert.deepEqual(await setting({ script: 'creature:orc', key: 'hitsMax', value: 500 }), {
      status: 200,
      said: 'Hit points, at most is now 500.',
    });
    assert.deepEqual(
      [
        await orcSetting('hitsMax'),
        (await listedOrc())?.changedCount,
        server.ctx.world.content.creatures['orc']?.hits,
      ],
      [
        {
          key: 'hitsMax',
          type: 'number',
          label: 'Hit points, at most',
          default: 72,
          min: 1,
          max: 60000,
          value: 500,
          changed: true,
        },
        1,
        [58, 500],
      ],
    );
    assert.deepEqual(await setting({ script: 'creature:orc', key: 'hitsMax' }), {
      status: 200,
      said: 'Hit points, at most is back as the script has it: 72.',
    });
    assert.deepEqual(server.ctx.world.content.creatures['orc']?.hits, [58, 72]);
    assert.equal((await call('/api/scripts/settings?script=creature:nothing')).status, 404);

    // And a script is switched off and on.
    const guards = (await scripts()).systems.find((sys) => sys.key === 'guards')?.ref ?? '';
    assert.equal(guards, 'game/law/guards.ts#system:guards');
    assert.equal(
      (await call('/api/scripts/switch', { body: { ref: guards, on: false } })).status,
      200,
    );
    assert.deepEqual(
      [
        (await scripts()).systems.some((sys) => sys.key === 'guards'),
        (await scripts()).off.map((script) => script.ref),
      ],
      [false, [guards]],
    );
    assert.equal(
      (await call('/api/scripts/switch', { body: { ref: guards, on: true } })).status,
      200,
    );
    assert.deepEqual(
      [(await scripts()).systems.some((sys) => sys.key === 'guards'), (await scripts()).off],
      [true, []],
    );
    assert.equal(
      (await call('/api/scripts/switch', { body: { ref: 'nothing#system:nothing', on: false } }))
        .status,
      404,
    );
    assert.equal((await call('/api/scripts/switch', { body: { ref: guards } })).status, 400);

    // What the trades make: with no content folder, the few the server has of its own.
    type Crafts = {
      total: number;
      recipes: {
        itemId: number;
        trade: string;
        skill: string;
        group: string;
        least: number;
        most: number;
        needs: { name: string; amount: number }[];
      }[];
      trades: { name: string; skill: string; chanceAtMin: number; recipes: number }[];
      harvest: Record<string, { land: number; fixtures: number }>;
    };
    const crafts = (await json(await call('/api/crafts'))) as unknown as Crafts;
    assert.deepEqual(
      crafts.trades.map((trade) => [trade.name, trade.skill, trade.chanceAtMin, trade.recipes]),
      [
        ['BowFletching', 'Bowcraft and Fletching', 0.5, 4],
        ['Blacksmithy', 'Blacksmithy', 0, 2],
        ['Tinkering', 'Tinkering', 0, 5],
      ],
    );
    assert.equal(crafts.total, 11);
    const madeBow = ((await json(await call('/api/crafts?q=0x13b2'))) as unknown as Crafts).recipes;
    assert.deepEqual(
      madeBow.map((r) => [r.trade, r.group, r.least, r.most, r.needs]),
      [['BowFletching', 'Weapons', 30, 70, [{ name: 'boards', amount: 7 }]]],
    );
    assert.ok(
      (crafts.harvest['ore']?.land ?? 0) > 0 && (crafts.harvest['wood']?.fixtures ?? 0) > 0,
    );
    assert.equal(
      ((await json(await call('/api/status')))['content'] as { recipes: number }).recipes,
      11,
    );

    const armour = (await json(await call('/api/armour?q=7027')))['armour'] as {
      itemId: number;
      rating: number;
      hindersMeditation: number;
    }[];
    assert.deepEqual(
      armour.map((a) => [a.itemId, a.rating, a.hindersMeditation]),
      [[0x1b73, 7, 1]],
    );

    type Creature = {
      key: string;
      tactics: number;
      swingSeconds: number;
      sells: number;
      healer: boolean;
      invulnerable: boolean;
    };
    const kinds = [
      ...((await json(await call('/api/creatures?q=bowyer')))['creatures'] as Creature[]),
      ...((await json(await call('/api/creatures?q=healer')))['creatures'] as Creature[]),
    ];
    const kind = (key: string): Creature | undefined => kinds.find((c) => c.key === key);
    // An orc is one of the game's monsters, by its script; with hundreds of creatures a list is by what is asked for.
    const orc = ((await json(await call('/api/creatures?q=orc')))['creatures'] as Creature[]).find(
      (c) => c.key === 'orc',
    );
    assert.deepEqual([orc?.tactics, orc?.swingSeconds, orc?.sells], [68, 2, 0]);
    assert.deepEqual(
      [
        kind('bowyer')?.sells,
        kind('bowyer')?.invulnerable,
        kind('healer')?.healer,
        kind('healer')?.sells,
      ],
      // A bowyer's ten lines (two of them from Age of Shadows), and the five of Samurai Empire's bowyer it sells on Tokuno.
      [15, true, true, 5],
    );
  });

  test('a character can be read, moved and trained offline or online, messaged, and deleted', async () => {
    const accounts = (await (await call('/api/accounts')).json()) as {
      username: string;
      characters: { serial: number; name: string }[];
    }[];
    const serial = accounts.find((a) => a.username === 'pat')?.characters[0]?.serial ?? 0;

    let sheet = await json(await call(`/api/character?serial=${serial}`));
    assert.deepEqual([sheet['name'], sheet['account'], sheet['online']], ['Pat', 'pat', false]);
    assert.equal((sheet['skills'] as unknown[]).length, 58);
    assert.equal((await call('/api/character?serial=999999')).status, 404);

    assert.equal(
      (await call('/api/characters/skill', { body: { serial, skill: 25, points: 55.5 } })).status,
      200,
    );
    assert.equal(
      (await call('/api/characters/skill', { body: { serial, skill: 99, points: 10 } })).status,
      400,
    );
    assert.equal(
      (await call('/api/characters/skill', { body: { serial, skill: 25, points: 101 } })).status,
      400,
    );
    assert.equal(
      (await call('/api/characters/move', { body: { serial, x: 50, y: 30 } })).status,
      200,
    );
    assert.equal(
      (await call('/api/characters/move', { body: { serial, x: 5000, y: 30 } })).status,
      400,
    );
    assert.equal(
      (await call('/api/characters/resurrect', { body: { serial } })).status,
      400,
      'the living were resurrected',
    );

    const pat = await join_('pat');
    const mobile = server.ctx.world.mobiles.get(serial);
    assert.deepEqual([mobile?.x, mobile?.y, mobile?.skills[25]], [50, 30, 555]);
    assert.equal(
      (await call('/api/characters/skill', { body: { serial, skill: 27, points: 40 } })).status,
      200,
    );
    assert.equal(mobile?.skills[27], 400);
    assert.equal(
      (await call('/api/characters/move', { body: { serial, x: 50, y: 50 } })).status,
      200,
    );
    assert.equal(mobile?.y, 50);
    // A height picks the floor where someone has room to stand; one in mid-air is not used (the
    // ground is), and one that is not a whole height is refused.
    const ground = mobile?.z ?? 0;
    assert.equal(
      (await call('/api/characters/move', { body: { serial, x: 51, y: 50, z: ground } })).status,
      200,
    );
    assert.deepEqual([mobile?.x, mobile?.z], [51, ground]);
    assert.equal(
      (await call('/api/characters/move', { body: { serial, x: 52, y: 50, z: ground + 60 } }))
        .status,
      200,
    );
    assert.deepEqual([mobile?.x, mobile?.z], [52, ground]);
    assert.equal(
      (await call('/api/characters/move', { body: { serial, x: 53, y: 50, z: 'up' } })).status,
      400,
    );
    assert.equal(mobile?.x, 52);
    sheet = await json(await call(`/api/character?serial=${serial}`));
    assert.deepEqual([sheet['online'], sheet['y']], [true, 50]);

    assert.equal(
      (await call('/api/players/message', { body: { serial, text: 'A word, please' } })).status,
      200,
    );
    await pat.until(() => pat.systemMessages.includes('A word, please'), 'the private message');

    await freshSession();
    assert.equal((await call('/api/characters/delete', { body: { serial } })).status, 403);
    assert.equal(
      (await call('/api/characters/delete', { body: { serial, confirmPassword: 'secret' } }))
        .status,
      200,
    );
    await pat.untilClosed();
    assert.equal(server.ctx.world.characters.has(serial), false);
    assert.deepEqual(
      server.ctx.accounts.get('pat')?.characters.filter((c) => c !== null),
      [],
    );
  });

  test('creatures and spawners can be placed from the panel, and an area cleared', async () => {
    const found = (await json(await call('/api/creatures?q=rab')))['creatures'] as {
      key: string;
    }[];
    assert.ok(found.some((c) => c.key === 'rabbit'));
    assert.ok(
      ((await json(await call('/api/creatures/names')))['names'] as string[]).includes('orc'),
    );

    assert.equal(
      (await call('/api/creatures/spawn', { body: { kind: 'dragonfly', x: 50, y: 30, count: 1 } }))
        .status,
      400,
    );
    assert.equal(
      (await call('/api/creatures/spawn', { body: { kind: 'rabbit', x: 50, y: 30, count: 500 } }))
        .status,
      400,
    );
    const spawned = await call('/api/creatures/spawn', {
      body: { kind: 'rabbit', x: 50, y: 30, count: 3 },
    });
    assert.equal(spawned.status, 200);
    // The answer names the creatures made, so they can be taken away again and nothing else.
    const rabbits = (await json(spawned))['serials'] as number[];
    assert.equal(rabbits.length, 3);
    let world = (await (await call('/api/world')).json()) as {
      spawners: { id: number; kind: string; count: number }[];
      creatures: number[];
    };
    assert.equal(world.creatures.length, 6);
    assert.equal(
      (await call('/api/world/clear', { body: { x: 50, y: 30, range: 30, serials: ['x'] } }))
        .status,
      400,
    );
    const one = await json(
      await call('/api/world/clear', { body: { x: 50, y: 30, range: 30, serials: [rabbits[0]] } }),
    );
    assert.match(String(one['message']), /^Removed 1 creatures/);
    const cleared = await json(
      await call('/api/world/clear', { body: { x: 50, y: 30, range: 30 } }),
    );
    assert.match(String(cleared['message']), /^Removed 2 creatures/);

    assert.equal(
      (
        await call('/api/spawners/create', {
          body: { kind: 'nothing', x: 50, y: 30, count: 2, range: 3, respawnSeconds: 60 },
        })
      ).status,
      400,
    );
    const placed = await call('/api/spawners/create', {
      body: { kind: 'Rabbit', x: 50, y: 30, count: 2, range: 3, respawnSeconds: 60 },
    });
    assert.equal(placed.status, 200);
    // The answer names the spawner, so it can be taken away again without looking it up.
    assert.equal(typeof (await json(placed))['id'], 'number');
    world = (await (await call('/api/world')).json()) as typeof world;
    assert.deepEqual(
      world.spawners.map((s) => [s.kind, s.count]),
      [['rabbit', 2]],
    );
    assert.equal(
      (await call('/api/spawners/delete', { body: { id: world.spawners[0]?.id } })).status,
      200,
    );
    assert.equal((await call('/api/content/reload', { body: {} })).status, 200);

    // The town criers' news: set, listed, and taken away.
    assert.equal(
      (await call('/api/world/news', { body: { lines: [], minutes: 60 } })).status,
      400,
      'news needs a line',
    );
    const set = await json(
      await call('/api/world/news', {
        body: { lines: ['Hear ye!', 'The fair is on.'], minutes: 90 },
      }),
    );
    assert.match(String(set['message']), /^Set news #\d+ for every town crier, for 90 minutes\./);
    const news = (
      (await (await call('/api/world')).json()) as {
        news: { id: number; lines: string[]; town: string | null }[];
      }
    ).news;
    assert.deepEqual(
      news.map((one) => [one.lines, one.town]),
      [[['Hear ye!', 'The fair is on.'], null]],
    );
    assert.equal((await call('/api/world/news', { body: { remove: news[0]?.id } })).status, 200);
    assert.equal(
      (await call('/api/world/news', { body: { remove: news[0]?.id } })).status,
      404,
      'gone already',
    );
  });

  test('everything done is recorded without passwords, and history and backups can be read', async () => {
    const audit = (await json(await call('/api/audit')))['entries'] as {
      admin: string;
      action: string;
      ok: boolean;
      detail: Record<string, unknown>;
      outcome: string;
    }[];
    const created = audit.find((e) => e.action === 'accounts/create' && e.ok);
    assert.deepEqual(
      [created?.admin, created?.detail['account'], created?.detail['password']],
      ['boss', 'newbie', '(hidden)'],
    );
    assert.ok(
      audit.some((e) => e.action === 'sign-in' && !e.ok),
      'refused sign-ins are not recorded',
    );
    assert.ok(
      audit.some(
        (e) =>
          e.action === 'settings/update' &&
          !e.ok &&
          e.outcome === 'wrong password when asked to confirm',
      ),
    );

    const everything = JSON.stringify(audit) + JSON.stringify(await json(await call('/api/log')));
    for (const secret of ['hunter2pw', 'second-pw', 'taken-over', '"secret"'])
      assert.equal(everything.includes(secret), false, `${secret} was recorded`);
    await new Promise((resolve) => setTimeout(resolve, 200));
    const onDisk = await readFile(join(dataDir, 'logs', 'admin-activity.log'), 'utf8');
    assert.ok(onDisk.split('\n').length > 10);
    assert.equal(onDisk.includes('hunter2pw'), false);

    const metrics = await json(await call('/api/metrics'));
    assert.deepEqual(Object.keys((metrics['samples'] as object[])[0] ?? {}), [
      't',
      'players',
      'creatures',
      'tickMs',
      'memoryMb',
    ]);

    assert.equal((await call('/api/backup', { body: {} })).status, 200);
    const backups = await json(await call('/api/backups'));
    assert.equal((backups['backups'] as unknown[]).length, 1);
  });

  test('shutting down asks for the password and then calls whoever started the server', async () => {
    await freshSession();
    assert.equal((await call('/api/server/shutdown', { body: {} })).status, 403);
    assert.equal(shutdowns, 0);
    assert.equal(
      (await call('/api/server/shutdown', { body: { confirmPassword: 'secret' } })).status,
      200,
    );
    await new Promise((resolve) => setTimeout(resolve, 500));
    assert.equal(shutdowns, 1);
  });

  test('a password given again holds for its session a quarter of an hour, not in another, nor past a wrong one', async () => {
    const signedIn = await signIn('boss', 'secret');
    cookie = (signedIn.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    assert.equal(
      (await call('/api/accounts/role', { body: { account: 'pat', role: '' } })).status,
      200,
      'signing in gave the password: not asked straight after',
    );
    await freshSession();
    const role = (to: string, extra: object = {}): Promise<Response> =>
      call('/api/accounts/role', { body: { account: 'pat', role: to, ...extra } });
    assert.equal((await role('gm')).status, 403);
    assert.equal((await role('gm', { confirmPassword: 'secret' })).status, 200);
    assert.equal(server.ctx.roles.roleOf('pat'), 'gm');
    assert.equal((await role('')).status, 200, 'not asked again in the same session');
    assert.equal(server.ctx.roles.roleOf('pat'), '');
    const first = cookie;
    await freshSession();
    assert.equal((await role('gm')).status, 403, 'another session is asked');
    cookie = first;
    assert.equal((await role('gm', { confirmPassword: 'wrong' })).status, 403);
    assert.equal((await role('gm')).status, 403, 'a wrong password undoes what the right one gave');
    assert.equal(server.ctx.roles.roleOf('pat'), '');
  });

  test('signing out ends the session, and repeated wrong passwords are slowed down', async () => {
    assert.equal((await call('/api/logout', { body: {} })).status, 200);
    assert.equal((await call('/api/status')).status, 401);

    const statuses: number[] = [];
    for (let i = 0; i < 7; i++) statuses.push((await signIn('boss', 'guess' + i)).status);
    assert.deepEqual(statuses, [401, 401, 401, 401, 401, 429, 429]);
    // Even the right password waits once the limit is hit.
    assert.equal((await signIn('boss', 'secret')).status, 429);
  });
});
