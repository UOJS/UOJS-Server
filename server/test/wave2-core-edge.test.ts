import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, before, describe, test } from 'node:test';
import { UoClient, type StaffAnswer } from '@uojs/client';
import { clientVersion } from '@uojs/protocol';
import { characterSlots } from '../src/accounts/account-store.ts';
import { LoginServiceClient } from '../src/accounts/login-service-client.ts';
import { AccountSecurity, type FirewallEntry } from '../src/accounts/security.ts';
import { addressOnly, withoutSecrets } from '../src/admin/history.ts';
import type { PanelAnswer } from '../src/admin/panel-requests.ts';
import { ConfigStore } from '../src/admin/settings.ts';
import { ApiAccess, AccessError, privateAddress, privateHost } from '../src/api/access.ts';
import { WebhookSender } from '../src/api/webhooks.ts';
import { defaultConfig } from '../src/config.ts';
import { EventBus } from '../src/events.ts';
import { packetBudget } from '../src/network/connection.ts';
import { characterDeletion } from '../src/network/handlers/character.ts';
import { refusal } from '../src/network/outgoing/items.ts';
import { UoServer } from '../src/server.ts';
import { SqliteStore } from '../src/storage/sqlite-store.ts';
import { World } from '../src/world/world.ts';
import { lapseConfirmation } from './support/panel-session.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

const quiet = {
  info() {},
  debug() {},
  warn() {},
  error() {},
  recent: () => [],
  setLevel() {},
  onProblem() {},
};

describe('addresses a webhook may not be sent to, where the machine is not the admin’s own', () => {
  test('this machine, link-local and the private ranges are told from the internet', () => {
    for (const inside of [
      '127.0.0.1',
      '127.8.9.10',
      '10.1.2.3',
      '172.16.0.1',
      '172.31.255.255',
      '192.168.1.1',
      '169.254.169.254',
      '100.64.0.1',
      '0.0.0.0',
      '255.255.255.255',
      '::1',
      '::',
      'fe80::1',
      'fd12:3456::1',
      '::ffff:127.0.0.1',
      '::ffff:7f00:1',
      '[::1]',
    ])
      assert.equal(privateAddress(inside), true, inside);
    for (const outside of ['8.8.8.8', '172.32.0.1', '192.169.0.1', '100.128.0.1', '2001:4860::1'])
      assert.equal(privateAddress(outside), false, outside);
    assert.equal(privateHost('localhost'), true);
    assert.equal(privateHost('bot.LOCALHOST.'), true);
    assert.equal(privateHost('example.com'), false);
  });

  test('one is refused when the webhook is made, and at delivery; a self-run shard may use them', async () => {
    const access = new ApiAccess(undefined);
    for (const url of [
      'http://127.0.0.1:2600/',
      'http://localhost/hook',
      'http://169.254.169.254/latest/meta-data',
      'http://10.0.0.5/',
      'http://[::1]:8080/',
      'http://2130706433/',
    ])
      assert.throws(() => access.createWebhook(url, ['*'], 'boss', false), AccessError, url);
    assert.equal(
      access.createWebhook('https://example.com/hook', ['*'], 'boss', false).url,
      'https://example.com/hook',
    );
    // The shard's owner on their own machine: a receiver beside the server is a real use.
    const local = access.createWebhook('http://127.0.0.1:9/hook', ['*'], 'boss');
    assert.equal(local.url, 'http://127.0.0.1:9/hook');
    // One made before the shard was a host's is not delivered to either.
    const sender = new WebhookSender(access, new EventBus(), quiet as never, () => false);
    assert.match(await sender.test(local), /own machine or network/);
  });

  test('an address is recorded, and listed for anyone but a panel admin, as where it leads and no more', () => {
    assert.equal(
      addressOnly('https://chat.example/api/webhooks/123/SECRET'),
      'https://chat.example/...',
    );
    assert.equal(addressOnly('https://example.com/'), 'https://example.com');
    assert.equal(addressOnly('not an address'), 'not an address');
    assert.deepEqual(
      withoutSecrets({ url: 'https://chat.example/api/webhooks/123/SECRET?x=1', types: ['*'] }),
      { url: 'https://chat.example/...', types: ['*'] },
    );
  });
});

describe('settings that decide where players are sent', () => {
  test('the address given to clients asks for the password again', () => {
    const settings = new ConfigStore({ ...defaultConfig }, undefined);
    assert.equal(settings.touchesSensitive({ publicAddress: '203.0.113.5' }), true);
    assert.equal(settings.touchesSensitive({ serverName: 'Another' }), false);
  });
});

describe('accounts to an address', () => {
  test('first logins at once from one address are counted before their accounts are written', () => {
    let firewall: readonly FirewallEntry[] = [];
    let now = 1_000_000;
    const security = new AccountSecurity(
      { entries: () => firewall, set: (entries) => void (firewall = entries) },
      () => ({
        accountsPerAddress: 2,
        connectionsPerAddress: 0,
        throttleFailedLogins: false,
        addressLimitExempt: [],
      }),
      () => now,
    );
    const from = '203.0.113.7';
    // Three at once, none of them written down yet: the third is one too many.
    assert.equal(security.mayCreateAccount(from, []), true);
    assert.equal(security.mayCreateAccount(from, []), true);
    assert.equal(security.mayCreateAccount(from, []), false);
    assert.equal(security.mayCreateAccount('203.0.113.8', []), true);
    // The first is made and its address written: it is counted as an account from now on, not twice.
    const made = {
      username: 'one',
      salt: '',
      hash: '',
      banned: false,
      created: '',
      characters: [],
    };
    assert.equal(security.logAccess(made, from), true);
    assert.equal(security.mayCreateAccount(from, [made]), false);
    // The other never came to anything (a wrong name, a closed connection): it stops counting after a few seconds.
    now += 11_000;
    assert.equal(security.mayCreateAccount(from, [made]), true);
  });
});

describe('the login service’s answers', () => {
  let service: Server;
  let url: string;
  before(async () => {
    service = createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end('<html>a proxy’s page</html>');
    });
    await new Promise<void>((resolve) => service.listen(0, '127.0.0.1', resolve));
    url = `http://127.0.0.1:${(service.address() as AddressInfo).port}`;
  });
  after(() => new Promise<void>((resolve) => void service.close(() => resolve())));

  test('a "yes" that is not JSON is the service out of reach, not an empty answer', async () => {
    const client = new LoginServiceClient(url, 'secret', { log: quiet } as never);
    await assert.rejects(client.login('pat', 'secret', '203.0.113.7'), /login service/i);
    await assert.rejects(client.key('pat', 'Shard', undefined), /login service/i);
    assert.match(client.problem ?? '', /could not be read/);
  });
});

describe('the world database clears what belongs to nothing', () => {
  let folder: string;
  before(async () => {
    folder = await mkdtemp(join(tmpdir(), 'uojs-wave2-edge-db-'));
  });
  after(() => rm(folder, { recursive: true, force: true }));

  test('things in a container that is gone, and a corpse’s record with no corpse, go at the next start', () => {
    const path = join(folder, 'world.db');
    const ground = { kind: 'world', map: 0, x: 10, y: 10, z: 0 } as const;
    let store = SqliteStore.open(path);
    let world = new World(TEST_MAPS);
    const chest = world.items.create(0x0e42, ground);
    const bag = world.items.create(0x0e76, { kind: 'container', parent: chest.serial, x: 1, y: 1 });
    const gem = world.items.create(0x0f10, { kind: 'container', parent: bag.serial, x: 1, y: 1 });
    const kept = world.items.create(0x0f11, ground);
    store.flush(world);
    store.close();

    // The chest's row is lost, and a corpse's record is left without its corpse.
    const db = new DatabaseSync(path);
    db.prepare('DELETE FROM items WHERE serial = ?').run(chest.serial);
    db.prepare('INSERT INTO corpses (serial, data) VALUES (?, ?)').run(
      0x4fffff00,
      JSON.stringify({ serial: 0x4fffff00 }),
    );
    db.close();

    store = SqliteStore.open(path);
    world = new World(TEST_MAPS);
    store.load(world);
    assert.deepEqual(store.swept, { items: 2, corpses: 1 });
    assert.equal(world.items.get(bag.serial), undefined);
    assert.equal(world.items.get(gem.serial), undefined);
    assert.ok(world.items.get(kept.serial));
    store.flush(world);
    store.close();

    // And they are out of the database: the next start finds nothing to clear.
    store = SqliteStore.open(path);
    world = new World(TEST_MAPS);
    store.load(world);
    assert.deepEqual(store.swept, { items: 0, corpses: 0 });
    assert.deepEqual(
      [...world.items.all()].map((item) => item.serial),
      [kept.serial],
    );
    store.close();
  });
});

describe('a refusal in the client’s own words', () => {
  test('a rule’s answer by number is sent as the client’s line, with what fills it; "#" alone sends nothing', () => {
    const plain = refusal('You may not.');
    assert.equal(plain?.readUInt8(0), 0x1c);
    const numbered = refusal('#1010631');
    assert.equal(numbered?.readUInt8(0), 0xc1);
    assert.equal(numbered?.readUInt32BE(14), 1010631);
    const filled = refusal('#1042971\tno 5');
    assert.equal(filled?.readUInt32BE(14), 1042971);
    // The arguments follow the speaker's name, two bytes a letter, low byte first.
    assert.equal(filled?.subarray(48, filled.length - 2).toString('utf16le'), 'no 5');
    assert.equal(refusal('#'), undefined);
  });
});

describe('the game port, the character list and the panel', () => {
  let uoDataDir: string;
  let dataDir: string;
  let server: UoServer;
  let base: string;
  const clients: UoClient[] = [];
  let boss: UoClient;
  let helper: UoClient;
  let pat: UoClient;
  const deleteAfter = characterDeletion.youngerThanMs;

  const connect = async (account: string, version?: ReturnType<typeof clientVersion>) => {
    const client = new UoClient({
      port: server.ctx.listenPort,
      timeoutMs: 20_000,
      ...(version ? { version } : {}),
    });
    clients.push(client);
    await client.login(account, 'secret');
    return client;
  };
  const join_ = async (account: string): Promise<UoClient> => {
    const client = await connect(account);
    await client.createCharacter({
      name: account[0]?.toUpperCase() + account.slice(1),
      cityIndex: 1,
    });
    return client;
  };
  /** A request as a panel session of this account makes it, past sign-in. */
  const panel = (actor: string, path: string, body?: Record<string, unknown>) =>
    server.requests.run({
      actor,
      address: 'test',
      method: body ? 'POST' : 'GET',
      path,
      query: new URLSearchParams(),
      ...(body ? { body } : {}),
    }) as Promise<Extract<PanelAnswer, { json: unknown }>>;
  const status = (answer: StaffAnswer): number => (answer.ok ? 200 : answer.status);
  const signIn = async (account: string, password: string): Promise<string> => {
    const answer = await fetch(`${base}/api/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: base },
      body: JSON.stringify({ account, password }),
    });
    assert.equal(answer.status, 200);
    const cookie = (answer.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    // Signing in counts as the password for a while: these tests want it asked.
    lapseConfirmation(server.admin, cookie);
    return cookie;
  };
  const post = (cookie: string, path: string, body: Record<string, unknown>) =>
    fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: base, cookie },
      body: JSON.stringify(body),
    });
  const get = (cookie: string, path: string) => fetch(`${base}${path}`, { headers: { cookie } });

  before(async () => {
    uoDataDir = await writeClientData();
    dataDir = await mkdtemp(join(tmpdir(), 'uojs-wave2-edge-'));
    server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      adminPort: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
      staffAccounts: { boss: 'admin', chief: 'admin', helper: 'gm' },
    });
    server.ctx.scripts.setSetting('system:logout', 'lingerMinutes', 0);
    await server.listen();
    base = `http://127.0.0.1:${server.admin?.port ?? 0}`;
    boss = await join_('boss');
    helper = await join_('helper');
    pat = await join_('pat');
    (await join_('chief')).disconnect();
  });

  after(async () => {
    characterDeletion.youngerThanMs = deleteAfter;
    for (const client of clients) client.disconnect();
    await server.stop();
    await rm(uoDataDir, { recursive: true, force: true });
    await rm(dataDir, { recursive: true, force: true });
  });

  test('a game master does not act on an admin, their pack or their house; on a player, and an admin on anyone, as before', async () => {
    const { world } = server.ctx;
    const [bossSerial, patSerial] = [boss.player?.serial ?? 0, pat.player?.serial ?? 0];
    const pack = world.items.equippedOn(bossSerial, 21);
    assert.ok(pack);
    const gem = world.items.create(0x0f10, { kind: 'container', parent: pack.serial, x: 1, y: 1 });

    // Through the panel.
    for (const [path, body] of [
      ['/api/players/kick', { serial: bossSerial }],
      ['/api/characters/kill', { serial: bossSerial }],
      ['/api/items/delete', { serial: gem.serial }],
      ['/api/items/delete', { serials: [gem.serial] }],
    ] as const) {
      const refused = await panel('helper', path, body);
      assert.equal(refused.status, 403, path);
      assert.match(JSON.stringify(refused.json), /not below you/);
    }
    // And from the game.
    assert.equal(
      status(
        await helper.staff({ op: 'act', path: '/api/players/kick', body: { serial: bossSerial } }),
      ),
      403,
    );
    assert.equal(
      status(
        await helper.staff({ op: 'act', path: '/api/items/delete', body: { serial: gem.serial } }),
      ),
      403,
    );
    assert.ok(world.items.get(gem.serial), 'the admin still has their gem');
    assert.ok(world.mobiles.get(bossSerial)?.client, 'the admin is still in the game');

    // A house of the admin's is theirs too.
    world.restoreHouse({
      serial: 0x40ffff00,
      multiId: 0x64,
      owner: bossSerial,
      name: 'The Keep',
      map: 0,
      x: 60,
      y: 60,
      z: 0,
      fittings: [],
    });
    assert.equal(
      (await panel('helper', '/api/houses/owner', { serial: 0x40ffff00, owner: patSerial })).status,
      403,
    );

    // A player is a game master's to deal with; an admin deals with an admin; a key is as an admin.
    assert.equal(
      (await panel('helper', '/api/characters/heal', { serial: patSerial })).status,
      200,
    );
    assert.equal(
      (await panel('chief', '/api/characters/heal', { serial: bossSerial })).status,
      200,
    );
    assert.equal(
      (await panel('boss', '/api/items/delete', { serial: gem.serial })).status,
      200,
      JSON.stringify((await panel('boss', '/api/status')).status),
    );
  });

  test('a house is given by its new owner’s serial; a name two characters share is not enough', async () => {
    const { world } = server.ctx;
    const patSerial = pat.player?.serial ?? 0;
    const twin = await connect('twin');
    await twin.createCharacter({ name: 'Pat', cityIndex: 1 });
    const shared = await panel('boss', '/api/houses/owner', {
      serial: 0x40ffff00,
      character: 'pat',
    });
    assert.equal(shared.status, 409);
    assert.match(JSON.stringify(shared.json), /say which by its serial/);
    assert.equal(
      (await panel('boss', '/api/houses/owner', { serial: 0x40ffff00, owner: patSerial })).status,
      200,
    );
    assert.equal(world.houses.get(0x40ffff00)?.owner, patSerial);
    // A name that is one character's alone still does.
    assert.equal(
      (await panel('boss', '/api/houses/owner', { serial: 0x40ffff00, character: 'Helper' }))
        .status,
      200,
    );
    assert.equal(world.houses.get(0x40ffff00)?.owner, helper.player?.serial);
    assert.equal(
      (await panel('boss', '/api/houses/owner', { serial: 0x40ffff00, owner: 0x7ffffff0 })).status,
      404,
    );
    (world.houses as unknown as Map<number, unknown>).delete(0x40ffff00);
  });

  test('reading the scripts or the content again is an admin’s, as switching a script is', async () => {
    for (const path of ['/api/scripts/reload', '/api/content/reload']) {
      const refused = await panel('helper', path, {});
      assert.equal(refused.status, 403, path);
      assert.deepEqual(refused.json, {
        error:
          path === '/api/content/reload'
            ? 'Your access level may not do that: it needs “Manage content and definitions”.'
            : 'Your access level may not do that: it needs “Manage scripts”.',
      });
      assert.equal(status(await helper.staff({ op: 'act', path, body: {} })), 403, path);
    }
    assert.equal((await panel('boss', '/api/content/reload', {})).status, 200);
  });

  test('banning staff, or keeping them to an address, asks for the password; a player’s account does not', async () => {
    for (const [path, body] of [
      ['/api/accounts/ban', { account: 'helper', banned: true }],
      ['/api/accounts/restrict', { account: 'chief', addresses: ['10.0.0.1'] }],
    ] as const) {
      const asked = await panel('boss', path, body);
      assert.equal(asked.status, 403, path);
      assert.equal((asked.json as { needsPassword?: boolean }).needsPassword, true, path);
    }
    assert.equal(server.ctx.accounts.get('helper')?.banned, false);
    assert.equal(server.ctx.accounts.get('chief')?.addressRestrictions, undefined);
    assert.equal(
      (await panel('boss', '/api/accounts/restrict', { account: 'twin', addresses: ['10.0.0.1'] }))
        .status,
      200,
    );
    assert.equal(
      (await panel('boss', '/api/accounts/restrict', { account: 'twin', addresses: [] })).status,
      200,
    );
    // Another Admin's account, though the password is given, is for those above them to change.
    const peer = await panel('boss', '/api/accounts/restrict', {
      account: 'chief',
      addresses: [],
      confirmPassword: 'secret',
    });
    assert.equal(peer.status, 403);
    assert.match(String((peer.json as { error?: string }).error), /chief is not below you/);
    // A Game master's, below them, is theirs to.
    assert.equal(
      (
        await panel('boss', '/api/accounts/restrict', {
          account: 'helper',
          addresses: [],
          confirmPassword: 'secret',
        })
      ).status,
      200,
    );
  });

  test('webhooks are listed whole only to an admin signed in to the panel', async () => {
    const hook = server.access.createWebhook('https://chat.example/hooks/123/KEY', ['*'], 'boss');
    const listed = (actor: string): string =>
      (
        server.actions.reads['/api/webhooks']?.(actor, new URLSearchParams()) as {
          webhooks: { id: string; url: string }[];
        }
      ).webhooks.find((one) => one.id === hook.id)?.url ?? '';
    assert.equal(listed('boss'), 'https://chat.example/hooks/123/KEY');
    assert.equal(listed('key:reader'), 'https://chat.example/...');
    assert.equal(listed('game:boss'), 'https://chat.example/...');
    server.access.deleteWebhook(hook.id);
  });

  test('an admin who changes their own password keeps the session they did it from, and no other', async () => {
    const [here, elsewhere] = [await signIn('chief', 'secret'), await signIn('chief', 'secret')];
    assert.equal((await get(elsewhere, '/api/session')).status, 200);
    const changed = await post(here, '/api/accounts/password', {
      account: 'chief',
      password: 'another',
      confirmPassword: 'secret',
    });
    assert.equal(changed.status, 200);
    assert.equal((await get(here, '/api/session')).status, 200);
    assert.equal((await get(elsewhere, '/api/session')).status, 401);
  });

  test('a session may not try passwords without end when asked to confirm', async () => {
    const cookie = await signIn('chief', 'another');
    const tryOne = (confirmPassword: string) =>
      post(cookie, '/api/settings/update', { changes: { port: 2601 }, confirmPassword });
    // Asking with no password is only the panel finding out that it must ask.
    assert.equal(
      (await post(cookie, '/api/settings/update', { changes: { port: 2601 } })).status,
      403,
    );
    for (let i = 0; i < 4; i++) assert.equal((await tryOne(`wrong${i}`)).status, 403);
    assert.equal((await get(cookie, '/api/session')).status, 200);
    // The fifth wrong one ends the account's sessions, and it waits before it may try again.
    assert.equal((await tryOne('wrong4')).status, 403);
    assert.equal((await get(cookie, '/api/session')).status, 401);
    const again = await signIn('chief', 'another');
    const waiting = await post(again, '/api/settings/update', {
      changes: { port: 2601 },
      confirmPassword: 'another',
    });
    assert.equal(waiting.status, 429);
    // Another admin is not held up by it.
    assert.equal(
      (await panel('boss', '/api/settings/update', { changes: { port: 2601 } })).status,
      403,
    );
  });

  test('an account has the slots of the world’s era: five, six from Age of Shadows, seven from Stygian Abyss', async () => {
    assert.deepEqual(
      (['t2a', 'lbr', 'aos', 'ml', 'sa', 'ej'] as const).map(characterSlots),
      [5, 5, 6, 6, 7, 7],
    );
    assert.equal(pat.characters.length, characterSlots(server.ctx.world.era));
    // An account from before the later slots is given them when one is filled.
    const old = server.ctx.accounts.get('pat');
    assert.ok(old);
    old.characters.length = 5;
    server.ctx.accounts.openSlots(old, 'sa');
    assert.equal(old.characters.length, 7);
    assert.equal(old.characters[6], null);
  });

  test('a new character has all its points and no more: 90 among the stats and 120 among four skills, or 80 and 100 from a client of three', async () => {
    const made = async (
      account: string,
      character: Parameters<UoClient['createCharacter']>[0],
      version?: ReturnType<typeof clientVersion>,
    ) => {
      const client = await connect(account, version);
      await client.createCharacter({ cityIndex: 1, ...character });
      const mobile = server.ctx.world.mobiles.get(client.player?.serial ?? 0);
      assert.ok(mobile);
      return {
        stats: [mobile.str, mobile.dex, mobile.int],
        skills: Object.entries(mobile.skills ?? {})
          .filter(([, value]) => (value ?? 0) > 0)
          .map(([id, value]) => [Number(id), value]),
      };
    };
    const [MAGERY, MEDITATION, EVAL, WRESTLING] = [25, 46, 16, 43];
    const four = [
      [MAGERY, 50],
      [MEDITATION, 50],
      [EVAL, 10],
      [WRESTLING, 10],
    ] as const;
    // A client of today: what it sends unasked is a real client's own.
    assert.deepEqual((await made('four', { name: 'Four', skills: four })).stats, [45, 35, 10]);
    const whole = await made('whole', { name: 'Whole', str: 60, dex: 20, int: 10, skills: four });
    assert.deepEqual(whole.stats, [60, 20, 10]);
    assert.deepEqual(whole.skills, [
      [EVAL, 100],
      [MAGERY, 500],
      [WRESTLING, 100],
      [MEDITATION, 500],
    ]);
    // Too few points among the stats, or too many, is ten of each; skills that do not come to 120 are none.
    const short = await made('short', {
      name: 'Short',
      str: 40,
      dex: 30,
      int: 10,
      skills: [
        [MAGERY, 50],
        [MEDITATION, 50],
      ],
    });
    assert.deepEqual(short, { stats: [10, 10, 10], skills: [] });
    assert.deepEqual(
      (await made('greedy', { name: 'Greedy', str: 60, dex: 60, int: 10 })).stats,
      [10, 10, 10],
    );
    assert.deepEqual(
      (
        await made('lopsided', {
          name: 'Lopsided',
          skills: [
            [MAGERY, 60],
            [MEDITATION, 50],
            [EVAL, 10],
          ],
        })
      ).skills,
      [],
    );
    // A client that chooses three skills has 80 and 100.
    const old = clientVersion(6, 0, 14, 2);
    const three = await made(
      'three',
      {
        name: 'Three',
        skills: [
          [MAGERY, 50],
          [MEDITATION, 30],
          [EVAL, 20],
        ],
      },
      old,
    );
    assert.deepEqual(three.stats, [45, 25, 10]);
    assert.equal(three.skills.length, 3);
    assert.deepEqual(
      (await made('ninety', { name: 'Ninety', str: 45, dex: 35, int: 10 }, old)).stats,
      [10, 10, 10],
    );
  });

  test('a character is not deleted while it is too young, nor from an empty slot; the client is told why', async () => {
    const young = await connect('young');
    await young.createCharacter({ name: 'Young', cityIndex: 1 });
    young.disconnect();
    const back = await connect('young');
    assert.deepEqual(back.characters.slice(0, 2), ['Young', null]);
    await assert.rejects(back.deleteCharacter(0), /reason 3/);
    assert.equal(back.characters[0], 'Young');
    await assert.rejects(back.deleteCharacter(3), /reason 1/);
    await assert.rejects(back.deleteCharacter(200), /reason 1/);
    assert.equal(
      server.ctx.world.characters.has(server.ctx.accounts.get('young')?.characters[0] ?? 0),
      true,
    );
    // Seven days on (or on a shard that has no such rule), it goes.
    const record = server.ctx.world.characters.get(
      server.ctx.accounts.get('young')?.characters[0] ?? 0,
    );
    assert.ok(record);
    record.createdAt = Date.now() - 8 * 24 * 60 * 60 * 1000;
    await back.deleteCharacter(0);
    assert.equal(back.characters[0], null);
  });

  test('a client is let go once it sends packets faster than anyone plays; one that plays hard is not', async () => {
    assert.ok(packetBudget.perSecond >= 100 && packetBudget.burst >= 1000);
    const ping = (n: number): Buffer => Buffer.from([0x73, n & 0xff]);
    // A burst of a thousand packets at once, far past what a client sends, is inside the allowance.
    const busy = await join_('busy');
    busy.send(Buffer.concat(Array.from({ length: 1000 }, (_, n) => ping(n))));
    await busy.ping();
    await busy.ping();
    // A flood is not: the connection is closed.
    const flood = await join_('flood');
    for (let burst = 0; burst < 8; burst++)
      flood.send(Buffer.concat(Array.from({ length: 1000 }, (_, n) => ping(n))));
    await flood.untilClosed();
    assert.equal(server.ctx.sessions.has('flood'), false);
    assert.ok(server.ctx.sessions.has('busy'));
  });

  test('a rule of the shard’s that refuses by number is told in the client’s words, for speech as for a step', async () => {
    const { world } = server.ctx;
    const rules = world.forbidden;
    world.forbidden = (what, by, about) =>
      what === 'speak' && about === 'forbidden words' ? '#1010631\tx' : rules?.(what, by, about);
    try {
      const before_ = pat.clilocs.length;
      pat.say('forbidden words');
      await pat.ping();
      assert.deepEqual(pat.clilocs.slice(before_), [1010631]);
    } finally {
      world.forbidden = rules;
    }
  });
});
