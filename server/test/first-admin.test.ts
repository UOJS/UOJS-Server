import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { defaultConfig, type Config } from '../src/config.ts';
import { UoServer } from '../src/server.ts';

/** Staff roles kept with the world, and a shard with no admin making its first on the panel. */
describe('staff roles and the first admin', () => {
  const made: string[] = [];
  const running: UoServer[] = [];
  const folder = async (): Promise<string> => {
    const dir = await mkdtemp(join(tmpdir(), 'uojs-first-admin-'));
    made.push(dir);
    return dir;
  };
  const start = async (
    dataDir: string,
    extra: Partial<Config> = {},
    configPath?: string,
  ): Promise<UoServer> => {
    const server = await UoServer.create(
      { ...defaultConfig, port: 0, adminPort: 0, dataDir, logLevel: 'silent', ...extra },
      configPath ? { configPath } : {},
    );
    await server.listen();
    running.push(server);
    return server;
  };
  const stop = async (server: UoServer): Promise<void> => {
    running.splice(running.indexOf(server), 1);
    await server.stop();
  };

  after(async () => {
    for (const server of running) await server.stop();
    for (const dir of made) await rm(dir, { recursive: true, force: true });
  });

  /** A request as the panel's own page would send it. */
  const call = (server: UoServer, path: string, body?: unknown, cookie = '') => {
    const base = `http://127.0.0.1:${server.admin?.port ?? 0}`;
    return fetch(base + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        ...(body === undefined ? {} : { Origin: base, 'Content-Type': 'application/json' }),
        ...(cookie ? { Cookie: cookie } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  };

  test('the roles a config file gave are moved into the world once, and taken out of the file', async () => {
    const dataDir = await folder();
    const configPath = join(dataDir, 'uojs.config.json');
    await writeFile(
      configPath,
      JSON.stringify({ serverName: 'Kept', staffAccounts: { Boss: 'admin', helper: 'gm' } }),
    );
    const roles = { staffAccounts: { Boss: 'admin', helper: 'gm' } } as const;
    let server = await start(dataDir, roles, configPath);
    assert.equal(server.ctx.roles.roleOf('boss'), 'admin');
    assert.equal(server.ctx.roles.roleOf('helper'), 'gm');
    const file = JSON.parse(await readFile(configPath, 'utf8')) as Record<string, unknown>;
    assert.equal('staffAccounts' in file, false, 'out of the file');
    assert.equal(file['serverName'], 'Kept', 'the rest of it as it was');
    await stop(server);

    // Written into a config file again, it is not read: the world has the roles.
    server = await start(dataDir, { staffAccounts: { mallory: 'admin' } }, configPath);
    assert.equal(server.ctx.roles.roleOf('mallory'), '');
    assert.equal(server.ctx.roles.roleOf('boss'), 'admin', 'kept with the world');
    await stop(server);
  });

  test('a shard with no admin makes its first on the panel, given the code from its log', async () => {
    const server = await start(await folder());
    assert.deepEqual(await (await call(server, '/api/setup')).json(), {
      needed: true,
      sharesAccounts: false,
      kind: 'shard',
    });
    // Nobody signs in to a shard with no admin.
    assert.equal(
      (await call(server, '/api/login', { account: 'nobody', password: 'secret1' })).status,
      401,
    );

    const wrong = await call(server, '/api/setup', {
      code: 'AAAA-AAAA-AAAA',
      account: 'owner',
      password: 'a good password',
    });
    assert.equal(wrong.status, 403);
    assert.equal(server.ctx.accounts.get('owner'), undefined, 'nothing made on a wrong code');

    // The code is the one in the log; a test asks for it afresh, which replaces it.
    const code = server.ctx.roles.newCode()!;
    const made = await call(server, '/api/setup', {
      code: code.toLowerCase(),
      account: 'owner',
      password: 'a good password',
    });
    assert.equal(made.status, 200, await made.clone().text());
    const cookie = (made.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    assert.equal(server.ctx.roles.roleOf('owner'), 'owner');
    assert.ok(server.ctx.accounts.get('owner'), 'a new account');
    assert.equal((await call(server, '/api/session', undefined, cookie)).status, 200, 'signed in');

    // Once there is an admin, there is nothing more to make.
    assert.equal(
      ((await (await call(server, '/api/setup')).json()) as { needed: boolean }).needed,
      false,
    );
    assert.equal(server.ctx.roles.newCode(), undefined);
    assert.equal(
      (await call(server, '/api/setup', { code, account: 'thief', password: 'a good password' }))
        .status,
      409,
    );
  });

  test('an account that exists already is made the first admin only with its password', async () => {
    const server = await start(await folder());
    await server.ctx.accounts.authenticate('player', 'their-password', true);
    const code = server.ctx.roles.newCode()!;
    assert.equal(
      (await call(server, '/api/setup', { code, account: 'player', password: 'not theirs' }))
        .status,
      401,
    );
    assert.equal(server.ctx.roles.roleOf('player'), '');
    assert.equal(
      (await call(server, '/api/setup', { code, account: 'player', password: 'their-password' }))
        .status,
      200,
    );
    assert.equal(server.ctx.roles.roleOf('player'), 'owner');
  });

  test('staff panel sign-in uses the remote socket for account address restrictions', async () => {
    const server = await start(await folder());
    const { accounts, roles } = server.ctx;
    await accounts.createAccount('staff', 'their-password');
    const staff = accounts.get('staff')!;
    roles.set('staff', 'admin');
    await accounts.update(staff, { addressRestrictions: ['192.0.2.0/24'] });
    const login = () =>
      call(server, '/api/login', { account: 'staff', password: 'their-password' });
    assert.equal((await login()).status, 401);
    await accounts.update(staff, { addressRestrictions: ['127.0.0.0/8'] });
    assert.equal((await login()).status, 200);
  });

  test('too many wrong codes change the code', async () => {
    const server = await start(await folder());
    const code = server.ctx.roles.newCode()!;
    let last = 0;
    for (let i = 0; i < 10; i++) {
      const tried = await fetch(`http://127.0.0.1:${server.admin?.port ?? 0}/api/setup`, {
        method: 'POST',
        headers: {
          Origin: `http://127.0.0.1:${server.admin?.port ?? 0}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          code: 'WRONG-CODE-0000',
          account: 'x',
          password: 'a good password',
        }),
      });
      last = tried.status;
      if (last === 429) break;
    }
    // Five a minute from one address: the panel's limit on sign-ins comes first.
    assert.equal(last, 429);
    // The roles count wrong codes themselves too, whoever is asking: ten, and the code must change.
    const fresh = server.ctx.roles.newCode()!;
    assert.notEqual(fresh, code);
    for (let i = 0; i < 9; i++) assert.equal(server.ctx.roles.checkCode('nope').exhausted, false);
    assert.equal(server.ctx.roles.checkCode('nope').exhausted, true);
    assert.equal(server.ctx.roles.checkCode(code).ok, false, 'the old code is no good');
  });
});
