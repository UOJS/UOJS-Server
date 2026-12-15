import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { defaultConfig, type Config } from '../src/config.ts';
import { defaultLoginConfig } from '../src/login/config.ts';
import { LoginService } from '../src/login/login-service.ts';
import { UoServer } from '../src/server.ts';
import { lapseConfirmation } from './support/panel-session.ts';

const SECRET = 'the-shards-secret-phrase';

async function until(what: string, test: () => boolean): Promise<void> {
  for (let i = 0; i < 600; i++) {
    if (test()) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.fail(`timed out waiting: ${what}`);
}

/** One panel and one API on the login service, for every shard. */
describe("the login service's panel and API cover every shard", () => {
  const folders: string[] = [];
  let service: LoginService;
  let alpha: UoServer;
  let beta: UoServer;
  let panel: string;
  let cookie = '';

  const folder = async (): Promise<string> => {
    const made = await mkdtemp(join(tmpdir(), 'uojs-service-panel-'));
    folders.push(made);
    return made;
  };
  const shard = async (name: string, extra: Partial<Config> = {}) => {
    const server = await UoServer.create({
      ...defaultConfig,
      serverName: name,
      port: 0,
      dataDir: await folder(),
      logLevel: 'silent',
      throttleFailedLogins: false,
      loginService: `http://127.0.0.1:${service.ports.service}`,
      loginServiceSecret: SECRET,
      ...extra,
    });
    await server.listen();
    return server;
  };
  /** A request as the panel's page sends it, to a shard if one is named. */
  const call = (path: string, options: { body?: unknown; shard?: string; as?: string } = {}) =>
    fetch(panel + path, {
      method: options.body === undefined ? 'GET' : 'POST',
      headers: {
        ...(options.body === undefined
          ? {}
          : { Origin: panel, 'Content-Type': 'application/json' }),
        ...(options.shard ? { 'X-Shard': options.shard } : {}),
        Cookie: options.as ?? cookie,
      },
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
    });
  const json = async (response: Response) => (await response.json()) as Record<string, unknown>;
  const signIn = async (account: string, password: string): Promise<string> => {
    const response = await call('/api/login', { body: { account, password }, as: '' });
    assert.equal(response.status, 200, await response.clone().text());
    return (response.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
  };

  /** The owner in a session of their own: a password given lately in another holds only there. */
  const freshSession = async (): Promise<void> => {
    cookie = await signIn('owner', 'a good password');
    lapseConfirmation(service.admin, cookie);
  };

  before(async () => {
    service = new LoginService({
      ...defaultLoginConfig,
      port: 0,
      servicePort: 0,
      panelPort: 0,
      apiPort: 0,
      secret: SECRET,
      dataDir: await folder(),
      logLevel: 'silent',
      backupIntervalMinutes: 0,
    });
    await service.listen();
    panel = `http://127.0.0.1:${service.ports.panel}`;
    // A shard's own panel and API are off on a service, whatever its config says.
    alpha = await shard('Alpha', { adminPort: 0, apiPort: 0 });
    beta = await shard('Beta', {});
    await until('both shards listed', () => service.directory.shardList().length === 2);
    await service.directory.login('helper', 'secret', '127.0.0.1');
    await service.directory.login('player', 'secret', '127.0.0.1');
    await until('helper has reached Beta', () => !!beta.ctx.accounts.get('helper'));
    beta.ctx.roles.set('helper', 'gm');
    await until('helper has the role', () => service.directory.roleOn('Beta', 'helper') === 'gm');
  });

  after(async () => {
    await alpha?.stop();
    await beta?.stop();
    await service?.stop();
    for (const made of folders) await rm(made, { recursive: true, force: true });
  });

  test('a shard on a service has no panel or API of its own, and makes no first admin', () => {
    assert.equal(alpha.admin, undefined);
    assert.equal(alpha.api, undefined);
  });

  test('the first admin of the service is made on its panel, and is an admin on every shard', async () => {
    assert.equal(
      ((await json(await call('/api/setup', { as: '' }))) as { needed: boolean }).needed,
      true,
    );
    const code = service.directory.admins.newCode()!;
    const made = await call('/api/setup', {
      body: { code, account: 'owner', password: 'a good password' },
      as: '',
    });
    assert.equal(made.status, 200, await made.clone().text());
    cookie = (made.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    const session = await json(await call('/api/session'));
    assert.deepEqual(
      (session['service'] as { shards: { name: string; role: string }[] }).shards.map((s) => [
        s.name,
        s.role,
      ]),
      [
        ['Alpha', 'admin'],
        ['Beta', 'admin'],
      ],
    );
  });

  test("each shard's pages are its own, chosen with the switcher", async () => {
    await until(
      'the account reached the shards',
      () => alpha.ctx.accounts.get('owner') !== undefined,
    );
    const a = await json(await call('/api/status', { shard: 'Alpha' }));
    const b = await json(await call('/api/status', { shard: 'Beta' }));
    assert.equal(a['serverName'], 'Alpha');
    assert.equal(b['serverName'], 'Beta');
    const session = await json(await call('/api/session', { shard: 'Beta' }));
    assert.equal(session['serverName'], 'Beta');
    assert.equal(session['role'], 'admin');
    // An action on one shard, recorded there with who did it.
    const saved = await call('/api/broadcast', { body: { text: 'Hello Beta' }, shard: 'Beta' });
    assert.equal(saved.status, 200, await saved.clone().text());
    assert.ok(
      beta.ctx.world.events
        .since(0)
        .some((e) => e.type === 'admin.action' && e.data['admin'] === 'owner'),
    );
    // The map comes through as it is.
    const map = await call('/api/map', { shard: 'Alpha' });
    assert.equal(map.status, 404, 'no client data here, as a shard of its own would say');
    assert.equal((await call('/api/status')).status, 409, 'no shard chosen');
  });

  test("the service's admin, staff on no shard in the game, may take a role on one but never lower it", async () => {
    await until(
      'the account reached the shards',
      () => alpha.ctx.accounts.get('owner') !== undefined,
    );
    assert.equal(
      alpha.ctx.roles.roleOf('owner'),
      '',
      'an admin of the service only, not in the game',
    );
    const raised = await call('/api/accounts/role', {
      body: { account: 'owner', role: 'admin', confirmPassword: 'a good password' },
      shard: 'Alpha',
    });
    assert.equal(raised.status, 200, await raised.clone().text());
    assert.equal(alpha.ctx.roles.roleOf('owner'), 'admin');
    const lowered = await call('/api/accounts/role', {
      body: { account: 'owner', role: 'gm', confirmPassword: 'a good password' },
      shard: 'Alpha',
    });
    assert.equal(lowered.status, 400);
    assert.match(String((await json(lowered))['error']), /cannot lower your own level/);
    assert.equal(alpha.ctx.roles.roleOf('owner'), 'admin');
  });

  test('a game master on one shard sees that shard alone, and only their areas', async () => {
    assert.equal(service.directory.protectedAccount('helper'), true, 'staff on Beta');
    assert.equal(service.directory.protectedAccount('owner'), true, 'service administrator');
    assert.equal(service.directory.protectedAccount('player'), false, 'all shards confirmed');
    const gm = await signIn('helper', 'secret');
    const session = await json(await call('/api/session', { as: gm }));
    const shards = session['service'] as { admin: boolean; shards: { name: string }[] };
    assert.equal(shards.admin, false);
    assert.deepEqual(
      shards.shards.map((s) => s.name),
      ['Beta'],
    );
    assert.equal((await call('/api/players', { shard: 'Beta', as: gm })).status, 200);
    assert.equal((await call('/api/players', { shard: 'Alpha', as: gm })).status, 403);
    assert.equal(
      (await call('/api/settings', { shard: 'Beta', as: gm })).status,
      404,
      'not a gm area',
    );
    assert.equal((await call('/api/service', { as: gm })).status, 404, "not the service's admin");
    // A player who is staff nowhere does not sign in at all.
    const refused = await call('/api/login', {
      body: { account: 'player', password: 'secret' },
      as: '',
    });
    assert.equal(refused.status, 401);
  });

  test("what every shard shares is for the service's admins: a shard's own admin may not ban", async () => {
    // Give helper admin on Beta: still not the service's admin.
    beta.ctx.roles.set('helper', 'admin');
    await until('the service knows', () => service.directory.roleOn('Beta', 'helper') === 'admin');
    const shardAdmin = await signIn('helper', 'secret');
    const refused = await call('/api/accounts/ban', {
      body: { account: 'player', banned: true },
      shard: 'Beta',
      as: shardAdmin,
    });
    assert.equal(refused.status, 403);
    assert.match(String((await json(refused))['error']), /login service's admins/);
    // The service's admin may, from either shard.
    const banned = await call('/api/accounts/ban', {
      body: { account: 'player', banned: true },
      shard: 'Alpha',
    });
    assert.equal(banned.status, 200, await banned.clone().text());
    await until('banned everywhere', () => beta.ctx.accounts.get('player')?.banned === true);
  });

  test("the service's first setup: who logs in, the shards' config with the secret, its admins", async () => {
    const setup = await json(await call('/api/service/onboarding'));
    assert.equal((setup['state'] as { done: boolean }).done, false);
    assert.deepEqual(setup['steps'], ['connect', 'shards', 'admins']);
    // The ports a new shard should not take: the service's own and the shards'.
    const taken = setup['taken'] as number[];
    assert.ok(taken.includes(service.ports.service));
    assert.ok(taken.includes(service.ports.login));
    assert.ok(taken.includes(alpha.ctx.listenPort));
    // The secret is shown only with the password.
    await freshSession();
    assert.equal((await call('/api/service/secret', { body: {} })).status, 403);
    const shown = await call('/api/service/secret', {
      body: { confirmPassword: 'a good password' },
    });
    assert.equal((await json(shown))['secret'], SECRET);
    // Where players log in waits for a restart: saved, not taken up now.
    const host = await call('/api/service/settings', {
      body: { changes: { host: '0.0.0.0' }, confirmPassword: 'a good password' },
    });
    assert.equal(host.status, 200, await host.clone().text());
    assert.equal(service.config.host, '127.0.0.1');
    assert.deepEqual((await json(await call('/api/service/onboarding')))['pendingRestart'], [
      'host',
    ]);
    // Pages done, and the setup.
    await call('/api/service/onboarding/step', { body: { step: 'connect' } });
    await call('/api/service/onboarding/step', { body: { done: true } });
    const after = (await json(await call('/api/service/onboarding')))['state'] as {
      done: boolean;
      steps: Record<string, string>;
    };
    assert.equal(after.done, true);
    assert.ok(after.steps['connect']);
  });

  test("the service's page: its shards, admins and settings, changed with a password", async () => {
    const overview = await json(await call('/api/service'));
    assert.deepEqual(
      (overview['shards'] as { name: string }[]).map((s) => s.name),
      ['Alpha', 'Beta'],
    );
    assert.deepEqual(overview['admins'], ['owner']);
    await freshSession();
    const asked = await call('/api/service/settings', {
      body: { changes: { accountsPerAddress: 3 } },
    });
    assert.equal(asked.status, 403, 'asks for the password again');
    const changed = await call('/api/service/settings', {
      body: { changes: { accountsPerAddress: 3 }, confirmPassword: 'a good password' },
    });
    assert.equal(changed.status, 200, await changed.clone().text());
    assert.equal(service.config.accountsPerAddress, 3);
    const admin = await call('/api/service/admins', {
      body: { account: 'helper', admin: true, confirmPassword: 'a good password' },
    });
    assert.equal(admin.status, 200);
    assert.equal(service.directory.admins.roleOf('helper'), 'admin');

    // Given once, the password holds for this session a while: on the service, and on its shards alike.
    const again = await call('/api/service/settings', {
      body: { changes: { accountsPerAddress: 4 } },
    });
    assert.equal(again.status, 200, 'not asked again on the service');
    await until('player reached Beta', () => !!beta.ctx.accounts.get('player'));
    const onShard = await call('/api/accounts/role', {
      body: { account: 'player', role: 'gm' },
      shard: 'Beta',
    });
    assert.equal(onShard.status, 200, await onShard.clone().text());
    assert.equal(beta.ctx.roles.roleOf('player'), 'gm');
    const back = await call('/api/accounts/role', {
      body: { account: 'player', role: '' },
      shard: 'Beta',
    });
    assert.equal(back.status, 200, await back.clone().text());
    // Another session is asked.
    const other = await signIn('owner', 'a good password');
    lapseConfirmation(service.admin, other);
    const refused = await call('/api/service/settings', {
      body: { changes: { accountsPerAddress: 3 } },
      as: other,
    });
    assert.equal(refused.status, 403);
    assert.equal(
      (await call('/api/service/settings', { body: { changes: { accountsPerAddress: 3 } } }))
        .status,
      200,
    );
  });

  test("the service's drive: its room, what its data folder holds, and a warning below the limit", async () => {
    const storage = await json(await call('/api/service/storage'));
    const disk = storage['disk'] as {
      freeMb: number;
      low: boolean;
      path: string;
      parts: { name: string }[];
    };
    assert.ok(disk.freeMb >= 0);
    assert.ok(disk.parts.some((part) => part.name === 'accounts.db'));
    const after = service.directory.events.lastId;
    // A limit no drive is under: the warning is given at once, and told once on the events.
    const changed = await call('/api/service/settings', {
      body: { changes: { diskSpaceWarnMb: 10_000_000 }, confirmPassword: 'a good password' },
    });
    assert.equal(changed.status, 200, await changed.clone().text());
    const low = (await json(await call('/api/service/storage')))['disk'] as {
      low: boolean;
      why: string;
    };
    assert.deepEqual([low.low, low.why], [true, 'limit']);
    const told = service.directory.events
      .since(after)
      .filter((event) => event.type === 'server.disk-low');
    assert.equal(told.length, 1);
    assert.equal(told[0]?.data['service'], true);
    assert.equal(
      ((await json(await call('/api/service')))['disk'] as { low: boolean; path: unknown }).low,
      true,
    );
    const back = await call('/api/service/settings', {
      body: { changes: { diskSpaceWarnMb: 2048 }, confirmPassword: 'a good password' },
    });
    assert.equal(back.status, 200);
  });

  test("the service's ports and addresses are set on its page, and a shard's own panel's are not offered", async () => {
    const change = (changes: Record<string, unknown>) =>
      call('/api/service/settings', { body: { changes, confirmPassword: 'a good password' } });
    const keys = ((await json(await call('/api/service')))['settings'] as { key: string }[]).map(
      (spec) => spec.key,
    );
    for (const key of ['port', 'panelHost', 'panelPort', 'apiHost', 'apiPort'])
      assert.ok(keys.includes(key), key);

    // A port something on this machine listens on (here a shard), or another of the service's, is turned away.
    const alphaPort = service.directory.shardList().find((one) => one.name === 'Alpha')!.port;
    const onShard = await change({ panelPort: alphaPort });
    assert.equal(onShard.status, 400);
    assert.match(await onShard.text(), /something else on this machine listens on it/);
    assert.equal((await change({ panelPort: 4100, apiPort: 4100 })).status, 400);
    assert.equal((await change({ panelPort: 70000 })).status, 400);
    assert.equal((await change({ panelHost: 'somewhere' })).status, 400);
    // An address this machine does not have would stop the service at its restart.
    const elsewhere = await change({ apiHost: '203.0.113.9' });
    assert.equal(elsewhere.status, 400);
    assert.match(await elsewhere.text(), /no such address/);

    // Saved for the restart, and shown as saved; the API left empty is off.
    const moved = await change({ panelPort: 4100, apiPort: '' });
    assert.equal(moved.status, 200, await moved.clone().text());
    assert.notEqual(service.config.panelPort, 4100, 'still where it runs');
    const overview = await json(await call('/api/service'));
    assert.deepEqual([...(overview['pendingRestart'] as string[])].sort(), [
      'apiPort',
      'host',
      'panelPort',
    ]);
    const values = overview['values'] as Record<string, unknown>;
    assert.equal(values['panelPort'], 4100);
    assert.equal(values['apiPort'], null);
    // Two saves at once cannot both take a port.
    const both = await Promise.all([change({ port: 4101 }), change({ apiPort: 4101 })]);
    assert.deepEqual(both.map((one) => one.status).sort(), [200, 400]);
    const turnedAway = both.find((one) => one.status === 400)!;
    assert.match(await turnedAway.text(), /4101/);
    // The next change is checked against what was saved.
    assert.equal((await change({ port: 4100 })).status, 400);

    // A shard on the service neither offers nor takes its own panel's and API's.
    const shardSettings = await json(await call('/api/settings', { shard: 'Beta' }));
    const offered = (shardSettings['settings'] as { key: string }[]).map((spec) => spec.key);
    for (const key of ['adminHost', 'adminPort', 'webProxy', 'apiHost', 'apiPort'])
      assert.ok(!offered.includes(key), key);
    assert.ok(offered.includes('port'));
    const refused = await call('/api/settings/update', {
      body: { changes: { adminPort: 4200 }, confirmPassword: 'a good password' },
      shard: 'Beta',
    });
    assert.equal(refused.status, 400);
  });

  test('service sessions end on shared password changes and bans', async () => {
    const first = await signIn('helper', 'secret');
    await alpha.ctx.accounts.setPassword(alpha.ctx.accounts.get('helper')!, 'new password');
    assert.equal((await call('/api/session', { as: first })).status, 401);
    const second = await signIn('helper', 'new password');
    await alpha.ctx.accounts.update(alpha.ctx.accounts.get('helper')!, { banned: true });
    await alpha.ctx.accounts.update(alpha.ctx.accounts.get('helper')!, { banned: false });
    assert.equal((await call('/api/session', { as: second })).status, 401);
  });

  test("one API for every shard: one set of keys, a shard named, and every shard's events", async () => {
    const made = await call('/api/keys/create', {
      body: { name: 'bot', scopes: ['*'], confirmPassword: 'a good password' },
    });
    assert.equal(made.status, 200, await made.clone().text());
    const key = String((await json(made))['key']);
    const api = `http://127.0.0.1:${service.ports.api}`;
    const get = (path: string) =>
      fetch(api + path, { headers: { Authorization: `Bearer ${key}` } });
    const reset = await fetch(api + '/v1/accounts/password?shard=Alpha', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ account: 'player', password: 'player password' }),
    });
    assert.equal(reset.status, 200, await reset.text());
    const described = await json(await get('/v1'));
    assert.deepEqual(
      (described['shards'] as { name: string }[]).map((s) => s.name),
      ['Alpha', 'Beta'],
    );
    assert.equal((await get('/v1/status')).status, 400, 'which shard?');
    const status = await json(await get('/v1/status?shard=Beta'));
    assert.equal(status['serverName'], 'Beta');
    // What happens on a shard reaches the service's events, with the shard named.
    beta.ctx.world.events.emit('test.happened', { what: 'something' });
    await until('passed on', () =>
      service.directory.events
        .since(0)
        .some((e) => e.type === 'test.happened' && e.data['shard'] === 'Beta'),
    );
  });
});
