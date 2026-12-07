import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { PacketWriter, clientVersion } from '@uojs/protocol';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  AccountClashError,
  LoginServiceClient,
  OLDER_SERVICE,
} from '../src/accounts/login-service-client.ts';
import { LoginCipher, clientKeys } from '../src/network/crypto/client-crypt.ts';
import { defaultConfig, type Config } from '../src/config.ts';
import { defaultLoginConfig } from '../src/login/config.ts';
import { LoginService } from '../src/login/login-service.ts';
import { UoServer } from '../src/server.ts';
import {
  TestClient,
  accountLogin,
  bareSeed,
  createCharacter,
  gameLogin,
  seedPacket,
} from './support/client.ts';

const SECRET = 'the-shards-secret-phrase';

/** Waits for something to come true, as what the service says reaches the shards a moment later. */
async function until(what: string, test: () => boolean): Promise<void> {
  for (let i = 0; i < 600; i++) {
    if (test()) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.fail(`timed out waiting: ${what}`);
}

/** A panel action on a shard, by an admin. */
async function act(
  server: UoServer,
  path: string,
  body: Record<string, unknown>,
): Promise<unknown> {
  return server.actions.actions[path]!.run(body, 'boss');
}

/** Logs in at a port and reads the shard list: the names, and the client to pick one with. */
async function shardList(
  port: number,
  user: string,
  password: string,
): Promise<{ names: string[]; login: TestClient }> {
  const login = await TestClient.open(port, false);
  login.send(seedPacket());
  login.send(accountLogin(user, password));
  const list = (await login.expect(0xa8)).reader;
  list.u8();
  const names: string[] = [];
  for (let i = list.u16(); i > 0; i--) {
    list.u16();
    names.push(list.ascii(32));
    list.skip(6);
  }
  return { names, login };
}

/** Picks a shard from the list and goes to it with the key: the character list it shows. */
async function goTo(
  login: TestClient,
  index: number,
  user: string,
  password: string,
): Promise<{ port: number; game: TestClient }> {
  login.send(new PacketWriter(0xa0, 3).u16(index).finish());
  const relay = (await login.expect(0x8c)).reader;
  relay.skip(4);
  const port = relay.u16();
  const key = relay.u32();
  login.close();
  const game = await TestClient.open(port, true);
  game.send(bareSeed(key));
  game.send(gameLogin(key, user, password));
  await game.expect(0xb9);
  return { port, game };
}

describe('several shards, one login service', () => {
  const folders: string[] = [];
  let service: LoginService;
  let alpha: UoServer;
  let beta: UoServer;
  let servicePort: number;
  let loginPort: number;

  const folder = async (): Promise<string> => {
    const made = await mkdtemp(join(tmpdir(), 'uojs-shards-'));
    folders.push(made);
    return made;
  };
  const shard = async (name: string, dataDir: string, extra: Partial<Config> = {}) => {
    const server = await UoServer.create({
      ...defaultConfig,
      serverName: name,
      port: 0,
      dataDir,
      logLevel: 'silent',
      throttleFailedLogins: false,
      loginService: `http://127.0.0.1:${servicePort}`,
      loginServiceSecret: SECRET,
      ...extra,
    });
    server.ctx.scripts.setSetting('system:logout', 'lingerMinutes', 0);
    await server.listen();
    return server;
  };

  before(async () => {
    // Alpha has a player already, from before it had a login service.
    const alphaData = await folder();
    const alone = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir: alphaData,
      logLevel: 'silent',
    });
    await alone.ctx.accounts.authenticate('olive', 'olives', true);
    await alone.ctx.accounts.update(alone.ctx.accounts.get('olive')!, {
      tags: [{ name: 'met', value: 'at the bank' }],
    });
    await alone.stop();

    service = new LoginService({
      ...defaultLoginConfig,
      // These players all share loopback. Login throttling has its own account-security tests.
      throttleFailedLogins: false,
      port: 0,
      servicePort: 0,
      secret: SECRET,
      dataDir: await folder(),
      logLevel: 'silent',
      backupIntervalMinutes: 0,
    });
    ({ login: loginPort, service: servicePort } = await service.listen());
    alpha = await shard('Alpha', alphaData);
    beta = await shard('Beta', await folder());
    await until('both shards listed', () => service.directory.shardList().length === 2);
  });

  after(async () => {
    await alpha?.stop();
    await beta?.stop();
    await service?.stop();
    for (const made of folders) await rm(made, { recursive: true, force: true });
  });

  test("a shard's accounts are brought to the service as it first joins, and every shard has them", async () => {
    const olive = service.directory.accounts.get('olive');
    assert.ok(olive, 'the service has it');
    assert.deepEqual(olive.tags, [{ name: 'met', value: 'at the bank' }]);
    await until('Beta has it', () => beta.ctx.accounts.get('olive') !== undefined);
    // Its password is the one it had.
    const { names, login } = await shardList(loginPort, 'olive', 'olives');
    login.close();
    assert.deepEqual(names, ['Alpha', 'Beta']);
  });

  test('the panel and the API say which login service, whether it is connected, and the shards on it', () => {
    const read = alpha.actions.reads['/api/login-service']!('boss', new URLSearchParams()) as {
      connected: boolean;
      shards: { name: string; here: boolean; era: string }[];
    };
    assert.equal(read.connected, true);
    assert.deepEqual(
      read.shards.map((s) => [s.name, s.here, s.era]),
      [
        ['Alpha', true, 'lbr'],
        ['Beta', false, 'lbr'],
      ],
    );
    assert.ok(alpha.ctx.world.events.since(0).some((e) => e.type === 'login-service.connected'));
    // The secret is never shown, only whether it is set.
    const shown = alpha.settings.shown();
    assert.equal(shown.values['loginServiceSecret'], null);
    assert.deepEqual(shown.secretsSet, ['loginServiceSecret']);
  });

  test('a player logs in to the service, sees every shard, and plays on the one they pick', async () => {
    const { names, login } = await shardList(loginPort, 'wren', 'secret');
    assert.deepEqual(names, ['Alpha', 'Beta']);
    const { port, game } = await goTo(login, 1, 'wren', 'secret');
    assert.equal(port, beta.ctx.listenPort, 'sent to Beta');
    await game.expect(0xa9);
    game.send(createCharacter('Wren', 0));
    await game.expect(0x1b);
    game.close();
    await until('the character is on Beta', () =>
      (beta.ctx.accounts.get('wren')?.characters ?? []).some((slot) => slot !== null),
    );
    // One account, its characters each shard's own: Alpha knows the account, with none.
    await until('Alpha has the account', () => alpha.ctx.accounts.get('wren') !== undefined);
    assert.deepEqual(
      alpha.ctx.accounts.get('wren')?.characters.filter((slot) => slot !== null),
      [],
    );
  });

  test('an official client, its encryption on, logs in at the service and is sent on to a shard', async () => {
    const keys = clientKeys(clientVersion(7, 0, 95, 0));
    const crypt = new LoginCipher(0x7f000001, keys);
    const login = await TestClient.open(loginPort, false, {
      send: (data) => crypt.clientEncrypt(data),
      receive: (data) => data,
    });
    login.send(seedPacket());
    login.sendEncrypted(accountLogin('wren', 'secret'));
    await login.expect(0xa8);
    login.sendEncrypted(new PacketWriter(0xa0, 3).u16(1).finish());
    const relay = (await login.expect(0x8c)).reader;
    relay.skip(4);
    assert.equal(relay.u16(), beta.ctx.listenPort);
    login.close();
  });

  test("a client pointed at a shard's own port is shown the same list", async () => {
    const { names, login } = await shardList(alpha.ctx.listenPort, 'wren', 'secret');
    assert.deepEqual(names, ['Alpha', 'Beta']);
    const { port, game } = await goTo(login, 0, 'wren', 'secret');
    assert.equal(port, alpha.ctx.listenPort);
    const list = (await game.expect(0xa9)).reader;
    list.u8();
    assert.equal(list.ascii(30), '', 'no character on Alpha');
    game.close();
  });

  test('a ban, a comment and the firewall made on one shard are on every shard', async () => {
    await service.directory.login('fern', 'secret', '127.0.0.1');
    await until('Alpha has fern', () => alpha.ctx.accounts.get('fern') !== undefined);
    const { login } = await shardList(loginPort, 'fern', 'secret');
    const { game } = await goTo(login, 1, 'fern', 'secret');
    await game.expect(0xa9);
    assert.ok(beta.ctx.sessions.has('fern'));
    await act(alpha, '/api/accounts/ban', { account: 'fern', banned: true });
    await until('the remote game session closes', () => !beta.ctx.sessions.has('fern'));
    game.close();
    assert.equal(alpha.ctx.accounts.get('fern')?.banned, true);
    await until('the ban reaches Beta', () => beta.ctx.accounts.get('fern')?.banned === true);
    const refused = await TestClient.open(loginPort, false);
    refused.send(seedPacket());
    refused.send(accountLogin('fern', 'secret'));
    assert.equal((await refused.expect(0x82)).reader.u8(), 2, 'blocked');
    refused.close();

    await act(beta, '/api/accounts/comment', { account: 'fern', text: 'cheating' });
    await until('the comment reaches Alpha', () =>
      (alpha.ctx.accounts.get('fern')?.comments ?? []).some((c) => c.text === 'cheating'),
    );

    await act(beta, '/api/firewall/add', { entry: '10.9.8.7', note: 'trouble' });
    await until(
      'the firewall reaches Alpha',
      () => alpha.ctx.security.blockedBy('10.9.8.7') !== undefined,
    );
    assert.ok(service.directory.security.blockedBy('10.9.8.7'), 'and the service');
    assert.ok(
      alpha.ctx.world.events
        .since(0)
        .some((e) => e.type === 'firewall.added' && e.data['entry'] === '10.9.8.7'),
      "told on Alpha's events",
    );
    await act(alpha, '/api/firewall/remove', { entry: '10.9.8.7' });
    await until('out everywhere', () => beta.ctx.security.blockedBy('10.9.8.7') === undefined);
  });

  test("a shard's panel shows and forgives the failed logins the service is slowing down", async () => {
    // Most logins are checked at the service, whose counts these are. Its throttling is off here.
    const failures = (
      service.directory.security as unknown as {
        failures: Map<string, { count: number; last: number }>;
      }
    ).failures;
    failures.set('10.4.4.4', { count: 3, last: Date.now() });
    // An address that failed at the shard's own port too is one line, with both counts.
    (alpha.ctx.security as unknown as { failures: typeof failures }).failures.set('10.4.4.4', {
      count: 2,
      last: Date.now(),
    });
    const read = async () =>
      (
        (await alpha.actions.reads['/api/security']!('boss', new URLSearchParams())) as {
          throttled: { address: string; failures: number; waitMs: number }[];
        }
      ).throttled;
    const listed = await read();
    assert.deepEqual(
      listed.map((t) => [t.address, t.failures]),
      [['10.4.4.4', 5]],
    );
    assert.ok(listed[0]!.waitMs > 0);
    await act(alpha, '/api/security/forgive', { address: '10.4.4.4' });
    assert.equal(failures.has('10.4.4.4'), false, 'forgiven at the service');
    assert.deepEqual(await read(), [], 'and at the shard');
  });

  test('a login service older than the shard is said to be, not taken for no one slowed down', async () => {
    // A service started before it could be asked for its slowed addresses: every such request is a 404.
    const older = createServer((_req, res) => {
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'There is nothing there.' }));
    });
    await new Promise<void>((resolve) => older.listen(0, '127.0.0.1', resolve));
    const { port } = older.address() as AddressInfo;
    const kept = alpha.ctx.security.upstream;
    alpha.ctx.security.upstream = new LoginServiceClient(
      `http://127.0.0.1:${port}`,
      SECRET,
      {} as never,
    );
    try {
      const read = (await alpha.actions.reads['/api/security']!('boss', new URLSearchParams())) as {
        throttled: unknown[];
        throttledMissing: string | null;
      };
      assert.deepEqual(read.throttled, []);
      assert.equal(read.throttledMissing, OLDER_SERVICE);
      await assert.rejects(act(alpha, '/api/security/forgive', { address: '127.0.0.1' }), {
        status: 503,
        message: OLDER_SERVICE,
      });
    } finally {
      alpha.ctx.security.upstream = kept;
      older.close();
    }
    const read = (await alpha.actions.reads['/api/security']!('boss', new URLSearchParams())) as {
      throttledMissing: string | null;
    };
    assert.equal(read.throttledMissing, null, 'a service that answers leaves nothing missing');
  });

  test('an account deleted on one shard is deleted everywhere, with its characters', async () => {
    const { login } = await shardList(loginPort, 'moss', 'secret');
    const { game } = await goTo(login, 1, 'moss', 'secret');
    await game.expect(0xa9);
    game.send(createCharacter('Moss', 0));
    const serial = (await game.expect(0x1b)).reader.u32();
    game.close();
    await until('Alpha has moss', () => alpha.ctx.accounts.get('moss') !== undefined);
    await until('moss is out of the game', () => beta.ctx.sessions.get('moss') === undefined);
    await act(alpha, '/api/accounts/delete', { account: 'moss' });
    assert.equal(service.directory.accounts.get('moss'), undefined);
    await until('gone from Beta', () => beta.ctx.accounts.get('moss') === undefined);
    assert.equal(beta.ctx.world.characters.get(serial), undefined, 'its character too');
  });

  test('a shard down while an account is deleted deletes it when it joins again', async () => {
    await service.directory.login('reed', 'secret', '127.0.0.1');
    await until('Beta has reed', () => beta.ctx.accounts.get('reed') !== undefined);
    const betaData = beta.ctx.config.dataDir;
    await beta.stop();
    await until('Beta is out of the list', () => service.directory.shardList().length === 1);
    assert.equal(
      service.directory.protectedAccount('reed'),
      true,
      'Beta cannot confirm current roles',
    );
    await act(alpha, '/api/accounts/delete', { account: 'reed' });
    beta = await shard('Beta', betaData);
    assert.equal(beta.ctx.accounts.get('reed'), undefined);
    await until('Beta is back in the list', () => service.directory.shardList().length === 2);
  });

  test('a new registration starts clean on a returning shard and keeps its own state on later joins', async () => {
    await service.directory.login('alder', 'secret', '127.0.0.1');
    await until('alder reaches Beta', () => !!beta.ctx.accounts.get('alder'));
    const old = beta.ctx.accounts.get('alder')!;
    beta.ctx.accounts.setGold(old, 75);
    old.characters[0] = 0x731;
    beta.ctx.accounts.touch(old);
    beta.ctx.roles.set('alder', 'gm');
    service.directory.admins.set('alder', 'admin');
    const data = beta.ctx.config.dataDir;
    await beta.stop();
    await act(alpha, '/api/accounts/delete', { account: 'alder' });
    await service.directory.login('Alder', 'fresh password', '127.0.0.1');
    assert.equal(service.directory.admins.roleOf('alder'), '');
    beta = await shard('Beta', data);
    const replacement = beta.ctx.accounts.get('alder')!;
    assert.ok(replacement.accountId && replacement.accountId !== old.accountId);
    assert.equal(replacement.gold, undefined);
    assert.ok(replacement.characters.every((slot) => slot === null));
    assert.equal(beta.ctx.roles.roleOf('alder'), '');
    assert.equal(service.directory.roleOn('Beta', 'alder'), '');
    beta.ctx.accounts.setGold(replacement, 31);
    await beta.stop();
    beta = await shard('Beta', data);
    assert.equal(beta.ctx.accounts.get('alder')?.gold, 31);
    await until('Beta is back', () => beta.ctx.loginService?.connected === true);
  });

  test('independently salted accounts with the same password require manual reconciliation', async () => {
    const data = await folder();
    const alone = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir: data,
      logLevel: 'silent',
    });
    await alone.ctx.accounts.authenticate('wren', 'secret', true);
    assert.notEqual(
      alone.ctx.accounts.get('wren')?.salt,
      service.directory.accounts.get('wren')?.salt,
    );
    await alone.ctx.accounts.authenticate('newcomer', 'secret', true);
    await alone.stop();
    await assert.rejects(shard('Gamma', data), (error: unknown) => {
      assert.ok(error instanceof AccountClashError);
      assert.deepEqual(error.clashes, ['wren']);
      assert.match(error.message, /different stored credentials even with the same password/);
      return true;
    });
    assert.equal(service.directory.accounts.get('newcomer'), undefined, 'nothing is brought in');
  });

  test("a clash is settled by renaming the shard's account, or keeping it to the service's password", async () => {
    // Two shards with a "wren" of their own: one is someone else, renamed; the other is the same player.
    const settle = async (password: string, ...command: string[]) => {
      const data = await folder();
      const alone = await UoServer.create({
        ...defaultConfig,
        port: 0,
        dataDir: data,
        logLevel: 'silent',
      });
      await alone.ctx.accounts.authenticate('wren', password, true);
      const wren = alone.ctx.accounts.get('wren')!;
      wren.characters[0] = 0x777;
      alone.ctx.accounts.touch(wren);
      await alone.stop();
      const config = join(data, 'shard.config.json');
      await writeFile(config, JSON.stringify({ dataDir: data, port: 0 }));
      const ran = spawnSync(
        process.execPath,
        [
          join(import.meta.dirname, '..', 'src', 'accounts', 'cli.ts'),
          '--config',
          config,
          ...command,
        ],
        { encoding: 'utf8' },
      );
      assert.equal(ran.status, 0, ran.stderr);
      return { data, said: ran.stdout };
    };

    const renamed = await settle('someone-else', 'rename', 'wren', 'wren2');
    assert.match(renamed.said, /wren is now wren2/);
    const gamma = await shard('Gamma', renamed.data);
    assert.deepEqual(gamma.ctx.accounts.get('wren2')?.characters[0], 0x777, 'its characters kept');
    assert.ok(service.directory.accounts.get('wren2'), 'brought to the service');
    const theirs = await service.directory.login('wren2', 'someone-else', '127.0.0.1', false);
    assert.equal(theirs.ok, true, 'with its own password');
    await gamma.stop();

    const kept = await settle('an-old-one', 'keep-service', 'wren');
    assert.match(kept.said, /take the login service's password/);
    const delta = await shard('Delta', kept.data);
    const wren = delta.ctx.accounts.get('wren');
    assert.deepEqual(wren?.characters[0], 0x777, 'its characters kept');
    assert.equal(
      wren?.hash,
      service.directory.accounts.get('wren')?.hash,
      "the service's password",
    );
    await delta.stop();
  });

  test('while the service is down, players in the game play on and the panel says why accounts cannot change', async () => {
    await service.stop();
    await until('Alpha has lost it', () => alpha.ctx.loginService?.connected === false);
    await assert.rejects(
      act(alpha, '/api/accounts/ban', { account: 'wren', banned: true }),
      /login service cannot be reached/,
    );
    const refused = await TestClient.open(alpha.ctx.listenPort, false);
    refused.send(seedPacket());
    refused.send(accountLogin('wren', 'secret'));
    assert.equal((await refused.expect(0x82)).reader.u8(), 4, 'a problem of communication');
    refused.close();
    // Back up on the same ports: the shards join again by themselves.
    service = new LoginService({
      ...service.config,
      port: loginPort,
      servicePort,
    });
    await service.listen();
    await until('both back', () => service.directory.shardList().length === 2);
    await until('each has joined again', () =>
      [alpha, beta].every((shard) => shard.ctx.loginService?.connected === true),
    );
  });
});
