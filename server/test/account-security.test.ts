import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import type { AccountRecord } from '../src/accounts/account-store.ts';
import {
  AccountSecurity,
  worldFirewall,
  addressMatches,
  throttleMs,
  validPattern,
} from '../src/accounts/security.ts';
import { join } from 'node:path';
import { SqliteStore } from '../src/storage/sqlite-store.ts';
import { World } from '../src/world/world.ts';
import {
  TestClient,
  accountLogin,
  loginForKey,
  seedPacket,
  startTestServer,
  type TestServer,
} from './support/client.ts';
import { TEST_MAPS } from './support/terrain.ts';

const settings = (more: Partial<ReturnType<typeof base>> = {}) => ({ ...base(), ...more });
const base = () => ({
  accountsPerAddress: 1,
  connectionsPerAddress: 10,
  throttleFailedLogins: true,
  addressLimitExempt: [] as string[],
});
const account = (username: string, first?: string): AccountRecord => ({
  username,
  salt: '',
  hash: '',
  banned: false,
  created: '',
  characters: [],
  ...(first ? { loginAddresses: [first] } : {}),
});

describe("ServUO's address patterns", () => {
  test('an exact address, a CIDR block, and wildcards, ranges and digits', () => {
    assert.ok(addressMatches('10.1.2.3', '10.1.2.3'));
    assert.ok(addressMatches('10.1.2.3', '::ffff:10.1.2.3'), 'as a socket may write it');
    assert.ok(!addressMatches('10.1.2.3', '10.1.2.4'));
    assert.ok(addressMatches('10.0.0.0/8', '10.200.3.4'));
    assert.ok(!addressMatches('10.0.0.0/8', '11.0.0.1'));
    assert.ok(addressMatches('192.168.*', '192.168.7.9'), 'the parts not given match anything');
    assert.ok(addressMatches('10.0.1-5.*', '10.0.3.200'));
    assert.ok(!addressMatches('10.0.1-5.*', '10.0.6.1'));
    assert.ok(addressMatches('1.2.3.?', '1.2.3.7'));
    assert.ok(!addressMatches('1.2.3.?', '1.2.3.17'));
    assert.ok(validPattern('192.168.*') && validPattern('10.0.0.0/8') && validPattern('1.2.3.4'));
    assert.ok(!validPattern('hello') && !validPattern('10.0.0.0/40') && !validPattern(''));
  });

  test("failed logins slow the next by ServUO's steps, forgotten after an hour", () => {
    assert.deepEqual(
      [0, 1, 2, 3, 5, 10, 15].map(throttleMs),
      [0, 2000, 2000, 10_000, 20_000, 60_000, 300_000],
    );
    let now = 1_000_000;
    const security = new AccountSecurity(
      worldFirewall(new World(TEST_MAPS)),
      () => settings(),
      () => now,
    );
    assert.equal(security.waitMs('10.0.0.1'), 0);
    for (let i = 0; i < 3; i++) security.failed('10.0.0.1');
    assert.equal(security.waitMs('10.0.0.1'), 10_000);
    assert.equal(security.waitMs('10.0.0.2'), 0, 'only that address');
    now += 4000;
    assert.equal(security.waitMs('10.0.0.1'), 6000);
    assert.equal(security.throttled()[0]?.failures, 3);
    now += 60 * 60_000;
    assert.equal(security.waitMs('10.0.0.1'), 0);
    // Switched off, nothing is counted.
    const off = new AccountSecurity(
      worldFirewall(new World(TEST_MAPS)),
      () => settings({ throttleFailedLogins: false }),
      () => now,
    );
    off.failed('10.0.0.1');
    assert.equal(off.waitMs('10.0.0.1'), 0);
  });

  test('logins from one address, right or wrong, wait once there are twenty in a minute', () => {
    let now = 1_000_000;
    const security = new AccountSecurity(
      worldFirewall(new World(TEST_MAPS)),
      () => settings({}),
      () => now,
    );
    for (let i = 0; i < 20; i++) assert.equal(security.loginWaitMs('10.0.0.1'), 0);
    assert.equal(security.loginWaitMs('10.0.0.1'), 60_000, 'the 21st waits for the first to age');
    assert.equal(security.loginWaitMs('10.0.0.2'), 0, 'another address does not');
    for (let i = 0; i < 40; i++)
      assert.equal(security.loginWaitMs('127.0.0.1'), 0, 'nor this machine');
    now += 60_000;
    assert.equal(security.loginWaitMs('10.0.0.1'), 0, 'a minute on, the first have aged');
  });

  test('one address connecting over and over is turned away for a while, though each closes', () => {
    let now = 1_000_000;
    const security = new AccountSecurity(
      worldFirewall(new World(TEST_MAPS)),
      () => settings({}),
      () => now,
    );
    // Ten at once (the default), so thirty in ten seconds: each closed before the next.
    for (let i = 0; i < 30; i++) assert.equal(security.refuseConnection('10.0.0.1', 0), undefined);
    assert.equal(security.refuseConnection('10.0.0.1', 0), 'limit');
    assert.equal(security.refuseConnection('10.0.0.2', 0), undefined, 'another address is not');
    assert.equal(security.refuseConnection('127.0.0.1', 0), undefined, 'nor this machine');
    now += 10_000;
    assert.equal(
      security.refuseConnection('10.0.0.1', 0),
      undefined,
      'ten seconds on, it may again',
    );
  });

  test('accounts and connections to an address are limited, except for this machine and the exempt', () => {
    const security = new AccountSecurity(worldFirewall(new World(TEST_MAPS)), () =>
      settings({ addressLimitExempt: ['10.9.*'] }),
    );
    const all = [account('a', '10.0.0.1'), account('b', '10.0.0.2')];
    assert.equal(security.mayCreateAccount('10.0.0.1', all), false, 'one account to an address');
    assert.equal(security.mayCreateAccount('10.0.0.3', all), true);
    assert.equal(
      security.mayCreateAccount('127.0.0.1', [account('c', '127.0.0.1')]),
      true,
      'this machine is under no limit',
    );
    assert.equal(
      security.mayCreateAccount('10.9.0.1', [account('d', '10.9.0.1')]),
      true,
      'nor is an exempt address',
    );
    assert.equal(security.refuseConnection('10.0.0.1', 9), undefined);
    assert.equal(security.refuseConnection('10.0.0.1', 10), 'limit');
    assert.equal(security.refuseConnection('127.0.0.1', 50), undefined);
    // The addresses an account has logged in from are written down, the first the one it was made from; this machine's are not.
    const kept = account('e');
    assert.equal(security.logAccess(kept, '10.0.0.5'), true);
    assert.equal(security.logAccess(kept, '10.0.0.5'), false);
    security.logAccess(kept, '10.0.0.6');
    security.logAccess(kept, '127.0.0.1');
    assert.deepEqual(kept.loginAddresses, ['10.0.0.5', '10.0.0.6']);
    // Restricted to some addresses.
    kept.addressRestrictions = ['10.0.0.*'];
    assert.ok(security.allowedFrom(kept, '10.0.0.200'));
    assert.ok(!security.allowedFrom(kept, '10.1.0.1'));
  });
});

describe('account security on a running server', () => {
  let ts: TestServer;
  let api: ReturnType<typeof buildApi>;
  const run = async (
    path: string,
    body: Record<string, unknown>,
    admin = 'boss',
  ): Promise<string> => {
    const answer = await api.actions[path]!.run(body, admin);
    return typeof answer === 'string' ? answer : answer.message;
  };

  before(async () => {
    ts = await startTestServer({ throttleFailedLogins: true });
    api = buildApi({
      ctx: ts.server.ctx,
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
  });
  after(() => ts.stop());

  test('a wrong password makes the next login from that address wait its turn', async () => {
    await loginForKey(ts.port, 'slow', 'right');
    // The clock the server keeps failed logins by is held from here: on a busy machine the next login may come
    // seconds after the wrong password, when its turn would long have come.
    const security = ts.server.ctx.security as unknown as { now: () => number };
    const clock = security.now;
    let held = Date.now();
    security.now = () => held;
    const throttles = () =>
      ts.server.ctx.world.events.since(0).filter((e) => e.type === 'account.login.throttled');
    try {
      const login = await TestClient.open(ts.port, false);
      login.send(seedPacket());
      login.send(accountLogin('slow', 'wrong'));
      assert.equal((await login.expect(0x82)).reader.u8(), 3);
      // All but a tenth of a second of its two seconds gone by: the whole wait would leave a busy machine too
      // little of the time a test's client gives the server to answer. Told by the server's own record of it,
      // not a stopwatch.
      held += 1900;
      await loginForKey(ts.port, 'slow', 'right');
    } finally {
      security.now = clock;
    }
    assert.equal(throttles().length, 1, 'the next login waited its turn');
    // What was left of its turn when it came: the last tenth of the first throttle's two seconds.
    assert.equal(Number(throttles()[0]?.data['waitMs']), 100);
    const throttled = (
      (await api.reads['/api/security']!('boss', new URLSearchParams())) as {
        throttled: { address: string }[];
      }
    ).throttled;
    assert.equal(throttled.length, 1);
    await run('/api/security/forgive', { address: throttled[0]!.address });
    await loginForKey(ts.port, 'slow', 'right');
    assert.equal(throttles().length, 1, 'forgiven, the next login waits no more');
  });

  test('the firewall turns an address away as it connects, and is kept with the world', async () => {
    assert.match(
      await run('/api/firewall/add', { entry: '127.0.0.*', note: 'testing' }),
      /is in the firewall/,
    );
    await assert.rejects(run('/api/firewall/add', { entry: 'nonsense' }), /not an address/);
    const blocked = await TestClient.open(ts.port, false);
    await blocked.expectClosed();
    assert.ok(
      ts.server.ctx.world.events
        .since(0)
        .some((e) => e.type === 'connection.refused' && e.data['why'] === 'firewall'),
    );
    assert.equal(
      ts.server.ctx.world.scriptData.get('~security')?.get('firewall') !== undefined,
      true,
      'saved with the world',
    );
    const listed = (await api.reads['/api/security']!('boss', new URLSearchParams())) as {
      firewall: { entry: string; by: string; note: string }[];
    };
    assert.deepEqual(
      listed.firewall.map((f) => [f.entry, f.by, f.note]),
      [['127.0.0.*', 'boss', 'testing']],
    );
    await run('/api/firewall/remove', { entry: '127.0.0.*' });
    await loginForKey(ts.port, 'free', 'secret');
  });

  test('staff write comments and tags on an account and keep it to some addresses', async () => {
    await loginForKey(ts.port, 'noted', 'secret');
    await run('/api/accounts/comment', { account: 'noted', text: 'Warned for spamming.' });
    await run('/api/accounts/comment', { account: 'noted', text: 'Second warning.' }, 'helper');
    await run('/api/accounts/comment', { account: 'noted', index: 0, text: '' });
    await run('/api/accounts/tag', { account: 'noted', name: 'Donor', value: 'gold' });
    await run('/api/accounts/tag', { account: 'noted', name: 'donor', value: 'silver' });
    const read = (
      api.reads['/api/accounts']!('boss', new URLSearchParams()) as {
        username: string;
        comments: { by: string; text: string }[];
        tags: { name: string; value: string }[];
        restrictions: string[];
      }[]
    ).find((a) => a.username === 'noted')!;
    assert.deepEqual(
      read.comments.map((c) => [c.by, c.text]),
      [['helper', 'Second warning.']],
    );
    assert.deepEqual(read.tags, [{ name: 'donor', value: 'silver' }]);
    // Kept to some addresses (refused from others as a wrong password, as above); this machine is exempt, as in ServUO.
    await run('/api/accounts/restrict', { account: 'noted', addresses: ['10.0.0.*'] });
    await assert.rejects(
      run('/api/accounts/restrict', { account: 'noted', addresses: ['nowhere'] }),
      /not an address/,
    );
    assert.deepEqual(ts.server.ctx.accounts.get('noted')?.addressRestrictions, ['10.0.0.*']);
    await loginForKey(ts.port, 'noted', 'secret');
    await run('/api/accounts/restrict', { account: 'noted', addresses: [] });
    assert.equal(ts.server.ctx.accounts.get('noted')?.addressRestrictions, undefined);
    // What staff keep on an account is saved with it.
    await ts.server.ctx.save();
    const store = SqliteStore.open(join(ts.server.ctx.config.dataDir, 'world.db'));
    const saved = store.load(new World(TEST_MAPS)).find((a) => a.username === 'noted');
    store.close();
    assert.deepEqual(
      [saved?.comments?.map((c) => c.text), saved?.tags],
      [['Second warning.'], [{ name: 'donor', value: 'silver' }]],
    );
  });
});
