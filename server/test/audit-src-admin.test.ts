import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { UoClient, type StaffAnswer } from '@uojs/client';
import { withoutSecrets } from '../src/admin/history.ts';
import { ConfigStore } from '../src/admin/settings.ts';
import { defaultConfig } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

describe('what is recorded of a request', () => {
  test('passwords and secrets are hidden however deep they are sent', () => {
    assert.deepEqual(
      withoutSecrets({
        account: 'pat',
        password: 'hunter2',
        confirmPassword: 'mine',
        changes: { serverName: 'Here', loginServiceSecret: 'shared', port: 2593 },
        list: [{ secret: 'x', name: 'kept' }, 'plain'],
      }),
      {
        account: 'pat',
        password: '(hidden)',
        confirmPassword: '(hidden)',
        changes: { serverName: 'Here', loginServiceSecret: '(hidden)', port: 2593 },
        list: [{ secret: '(hidden)', name: 'kept' }, 'plain'],
      },
    );
  });
});

describe('settings that decide who controls the server', () => {
  test('the folders scripts are read from ask for the password again, as the network does', () => {
    const settings = new ConfigStore({ ...defaultConfig }, undefined);
    assert.equal(settings.touchesSensitive({ scriptsDir: 'elsewhere' }), true);
    assert.equal(settings.touchesSensitive({ gameScriptsDir: 'elsewhere' }), true);
    assert.equal(settings.touchesSensitive({ adminHost: '0.0.0.0' }), true);
    assert.equal(settings.touchesSensitive({ serverName: 'Another' }), false);
  });
});

describe('the staff channel keeps to the rules of the panel', () => {
  let uoDataDir: string;
  let dataDir: string;
  let server: UoServer;
  const clients: UoClient[] = [];
  let boss: UoClient;
  let helper: UoClient;
  let pat: UoClient;

  const join_ = async (account: string): Promise<UoClient> => {
    const client = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
    clients.push(client);
    await client.login(account, 'secret');
    await client.createCharacter({
      name: account[0]?.toUpperCase() + account.slice(1),
      cityIndex: 1,
    });
    return client;
  };
  const data = (answer: StaffAnswer): Record<string, unknown> => {
    assert.ok(answer.ok, answer.ok ? '' : `refused: ${answer.status} ${answer.message}`);
    return answer.data;
  };
  const refusal = (answer: StaffAnswer): number => (answer.ok ? 200 : answer.status);

  before(async () => {
    uoDataDir = await writeClientData();
    dataDir = await mkdtemp(join(tmpdir(), 'uojs-audit-admin-'));
    server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
      staffAccounts: { boss: 'admin', helper: 'gm' },
    });
    await server.listen();
    boss = await join_('boss');
    helper = await join_('helper');
    pat = await join_('pat');
  });

  after(async () => {
    for (const client of clients) client.disconnect();
    await server.stop();
    await rm(uoDataDir, { recursive: true, force: true });
    await rm(dataDir, { recursive: true, force: true });
  });

  test('a game master is neither offered nor let do what is an admin’s alone', async () => {
    const offered = (
      data(await helper.staff({ op: 'hello' }))['endpoints'] as { path: string }[]
    ).map((e) => e.path);
    assert.ok(offered.includes('/api/scripts'));
    assert.ok(!offered.includes('/api/scripts/reload'));
    assert.ok(!offered.includes('/api/content/reload'));
    assert.ok(!offered.includes('/api/scripts/setting'));
    assert.ok(!offered.includes('/api/scripts/switch'));
    const all = (data(await boss.staff({ op: 'hello' }))['endpoints'] as { path: string }[]).map(
      (e) => e.path,
    );
    assert.ok(all.includes('/api/scripts/setting') && all.includes('/api/scripts/switch'));

    const refused = await helper.staff({
      op: 'act',
      path: '/api/scripts/switch',
      body: { ref: 'game/nothing.ts#system:nothing', on: false },
    });
    assert.deepEqual(refused, {
      ok: false,
      status: 403,
      message: 'Your access level may not do that: it needs “Manage scripts”.',
    });
    assert.equal(
      refusal(
        await helper.staff({
          op: 'act',
          path: '/api/scripts/setting',
          body: { script: 'creature:rabbit', key: 'hitsMax', value: 1 },
        }),
      ),
      403,
    );
    // An admin is past that check: what is refused then is the script not being there.
    assert.equal(
      refusal(
        await boss.staff({
          op: 'act',
          path: '/api/scripts/switch',
          body: { ref: 'game/nothing.ts#system:nothing', on: false },
        }),
      ),
      404,
    );
  });

  test('an admin asking from the game cannot ban the account they play on', async () => {
    const refused = await boss.staff({
      op: 'act',
      path: '/api/accounts/ban',
      body: { account: 'boss', banned: true },
    });
    // Banning staff asks for a password, which is only ever given to the panel: refused before it is looked at further.
    assert.equal(refusal(refused), 403);
    assert.equal(server.ctx.accounts.get('boss')?.banned, false);
  });

  test('on a shard that shares its accounts, they are not changed from the game', async () => {
    const ctx = server.ctx as unknown as { loginService: unknown };
    const was = ctx.loginService;
    ctx.loginService = {};
    try {
      for (const [path, body] of [
        ['/api/accounts/ban', { account: 'pat', banned: true }],
        ['/api/accounts/password', { account: 'pat', password: 'another one' }],
        ['/api/firewall/add', { entry: '10.9.8.7' }],
      ] as const) {
        const refused = await boss.staff({ op: 'act', path, body });
        assert.equal(refusal(refused), 403, path);
        assert.match(refused.ok ? '' : refused.message, /login service/);
      }
      assert.equal(server.ctx.accounts.get('pat')?.banned, false);
      // What is the shard's own is done as before.
      const serial = pat.player?.serial ?? 0;
      assert.ok(
        (await boss.staff({ op: 'act', path: '/api/characters/pardon', body: { serial } })).ok,
      );
    } finally {
      ctx.loginService = was;
    }
  });

  test('property reads and edits use the authenticated staff identity and rank', async () => {
    const serial = pat.player!.serial;
    const bossSerial = boss.player!.serial;
    const own = helper.player!.serial;
    const property = (target: number) =>
      helper.staff({ op: 'read', path: '/api/props', query: { serial: target } });
    const setting = (target: number) =>
      helper.staff({
        op: 'act',
        path: '/api/props/set',
        body: { serial: target, name: 'str', value: '65' },
      });
    assert.equal(data(await property(serial))['mayChange'], true);
    assert.equal(data(await property(own))['mayChange'], true);
    assert.equal(data(await property(bossSerial))['mayChange'], false);
    assert.equal(refusal(await setting(bossSerial)), 403);
    assert.ok((await setting(own)).ok);
    assert.ok((await setting(serial)).ok);
    assert.equal(server.ctx.world.mobiles.get(serial)?.str, 65);

    const pack = server.ctx.world.items.equippedOn(serial, 21)!;
    const item = server.ctx.world.items.create(0x13ff, {
      kind: 'container',
      parent: pack.serial,
      x: 5,
      y: 5,
    });
    const address = '127.0.0.1';
    const query = new URLSearchParams({ serial: String(item.serial) });
    for (const principal of [
      { actor: 'key:property maintenance', key: { protected: false } },
      { actor: 'service-only admin', serviceAdmin: true },
    ]) {
      const read = await server.requests.run({
        ...principal,
        address,
        query,
        method: 'GET',
        path: '/api/props',
      });
      assert.equal(read.status, 200);
      assert.ok('json' in read);
      assert.equal((read.json as { mayChange: boolean }).mayChange, true);
      const write = await server.requests.run({
        ...principal,
        address,
        query,
        method: 'POST',
        path: '/api/props/set',
        body: { serial: item.serial, name: 'questItem', value: 'yes' },
      });
      assert.equal(write.status, 200);
      assert.equal(item.data?.questItem, true);
    }
  });

  test('a creature is spawned by the name of one there is, and nothing else', async () => {
    for (const kind of ['constructor', '__proto__', 'tostring']) {
      const refused = await helper.staff({
        op: 'act',
        path: '/api/creatures/spawn',
        body: { kind, x: 52, y: 52, count: 1 },
      });
      assert.equal(refusal(refused), 400, kind);
      assert.equal(
        refusal(
          await helper.staff({
            op: 'act',
            path: '/api/spawners/create',
            body: { kind, x: 52, y: 52, count: 1, range: 2, respawnSeconds: 60 },
          }),
        ),
        400,
        kind,
      );
    }
  });

  test('what staff make goes on no pile of another kind, nor on an exceptional one', async () => {
    const { world } = server.ctx;
    const gold = async (): Promise<number> =>
      (
        data(
          await helper.staff({
            op: 'act',
            path: '/api/items/create',
            body: { itemId: 0x0eed, amount: 5, character: pat.player?.serial },
          }),
        )['serials'] as number[]
      )[0] ?? 0;
    const pile = world.items.get(await gold());
    assert.ok(pile);
    assert.equal(await gold(), pile.serial, 'the same joins it');
    const { amount, data: plain } = pile;
    for (const other of [{ kind: 'fool’s gold' }, { props: { quality: 'exceptional' } }]) {
      world.items.setData(pile, { ...plain, ...other });
      const made = await gold();
      assert.notEqual(made, pile.serial);
      assert.equal(pile.amount, amount);
      world.items.delete(world.items.get(made)!);
    }
    world.items.setData(pile, { ...plain });
  });
  test('a list of things to delete is deleted whole or not at all', async () => {
    const { world } = server.ctx;
    const made = data(
      await helper.staff({
        op: 'act',
        path: '/api/items/create',
        body: { itemId: 0x0eed, amount: 5, x: 53, y: 53 },
      }),
    )['serials'] as number[];
    const coin = made[0] ?? 0;
    assert.ok(world.items.get(coin));
    const pack = world.items.equippedOn(pat.player?.serial ?? 0, 21);
    assert.ok(pack);

    const refused = await helper.staff({
      op: 'act',
      path: '/api/items/delete',
      body: { serials: [coin, pack.serial] },
    });
    assert.equal(refusal(refused), 400);
    assert.ok(world.items.get(coin), 'nothing went, since the pack may not');
    assert.ok(world.items.get(pack.serial));

    // Named twice, it is one thing gone.
    const done = data(
      await helper.staff({
        op: 'act',
        path: '/api/items/delete',
        body: { serials: [coin, coin] },
      }),
    );
    assert.equal(done['message'], 'Deleted 1 item.');
    assert.equal(world.items.get(coin), undefined);
  });
});
