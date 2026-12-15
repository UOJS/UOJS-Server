import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { ConfigStore, HOST_SETTINGS, SETTINGS } from '../src/admin/settings.ts';
import { defaultConfig } from '../src/config.ts';
import { createLogger } from '../src/log.ts';
import { defaultLoginConfig } from '../src/login/config.ts';
import { loadHosted, validateHosted, type HostedStatus } from '../src/login/hosted.ts';
import { LoginService } from '../src/login/login-service.ts';
import { ShardManager, folderOf } from '../src/login/shard-manager.ts';

const SECRET = 'the-shards-secret-phrase';
const HOST_KEY = 'the-hosts-own-key-0123456789';

async function until(what: string, test: () => boolean, ms = 60_000): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (test()) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.fail(`timed out waiting: ${what}`);
}

/** Ports nothing listens on, for the shards a test makes. */
async function freePorts(count: number): Promise<number[]> {
  const probes = await Promise.all(
    Array.from(
      { length: count },
      () =>
        new Promise<ReturnType<typeof createServer>>((resolve) => {
          const probe = createServer();
          probe.listen(0, '127.0.0.1', () => resolve(probe));
        }),
    ),
  );
  const ports = probes.map((probe) => (probe.address() as { port: number }).port);
  await Promise.all(probes.map((probe) => new Promise((resolve) => probe.close(resolve))));
  return ports;
}

describe("the host's file", () => {
  test('is checked: an address, a count, ports and a key long enough', () => {
    const good = {
      publicAddress: '203.0.113.9',
      maxShards: 2,
      shardPorts: [2603, 2602, 2602],
      hostKey: HOST_KEY,
    };
    assert.deepEqual(validateHosted(good), {
      publicAddress: '203.0.113.9',
      maxShards: 2,
      shardPorts: [2602, 2603],
      hostKey: HOST_KEY,
      clientDir: null,
      scriptsDir: null,
      shardClientsDir: null,
    });
    assert.throws(() => validateHosted({ ...good, scriptsDir: 7 }), /scriptsDir/);
    assert.throws(() => validateHosted({ ...good, publicAddress: 'example.com' }), /IPv4/);
    assert.throws(() => validateHosted({ ...good, maxShards: -1 }), /maxShards/);
    assert.throws(() => validateHosted({ ...good, shardPorts: [0] }), /shardPorts/);
    assert.throws(() => validateHosted({ ...good, hostKey: 'short' }), /hostKey/);
    assert.throws(() => validateHosted([]), /JSON object/);
  });

  test('missing, the service does not start', () => {
    assert.throws(
      () => loadHosted(join(tmpdir(), 'no-such-hosted-file.json')),
      /could not be read/,
    );
  });
});

describe("a hosted shard's settings", () => {
  test("refuse what the host decides, and a shard that is its owner's takes them all", () => {
    const hosted = new ConfigStore({ ...defaultConfig, hosted: true }, undefined);
    assert.equal(hosted.hosted, true);
    assert.equal(
      hosted.offered().some((spec) => HOST_SETTINGS.has(spec.key)),
      false,
    );
    assert.throws(() => hosted.update({ port: 2600 }), /Game port is not changed here: your host/);
    assert.throws(() => hosted.update({ loginServiceSecret: '' }), /your host decides it/);
    assert.equal(hosted.live.port, defaultConfig.port);
    assert.deepEqual(hosted.update({ serverName: 'Mine' }).now, ['Shard name']);

    const own = new ConfigStore({ ...defaultConfig }, undefined);
    assert.equal(own.hosted, false);
    assert.equal(own.offered(), SETTINGS);
    assert.deepEqual(
      Object.keys(own.shown().values),
      SETTINGS.map((spec) => spec.key),
    );
    assert.deepEqual(own.update({ port: 2600 }).afterRestart, ['Game port']);
  });
});

/** A login service a host runs for a customer: under the host's limits, and answering the host. */
describe('a hosted login service', () => {
  const folders: string[] = [];
  let service: LoginService;
  let shards: ShardManager;
  let panel: string;
  let host: string;
  let cookie = '';
  let ports: number[] = [];
  let firstCode = '';

  const call = (path: string, body?: unknown, shard?: string) =>
    fetch(panel + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        ...(body === undefined
          ? {}
          : { Origin: panel.replace('http:', 'https:'), 'Content-Type': 'application/json' }),
        ...(shard === undefined ? {} : { 'X-Shard': encodeURIComponent(shard) }),
        Cookie: cookie,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

  /** Asked of the shard chosen in the panel's switcher, which the service passes it to. */
  const onShard = (path: string, body?: unknown) => call(path, body, 'Tokuno');

  const asHost = (path: string, body?: unknown, key = HOST_KEY) =>
    fetch(host + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

  const make = (name: string, port: number) =>
    call('/api/service/shards/create', { name, port, confirmPassword: 'a good password' });

  const hosted = () => ({
    publicAddress: '203.0.113.9',
    maxShards: 1,
    shardPorts: ports,
    hostKey: HOST_KEY,
    clientDir: null,
    scriptsDir: null,
    shardClientsDir: null,
  });

  before(async () => {
    const root = await mkdtemp(join(tmpdir(), 'uojs-hosted-'));
    folders.push(root);
    ports = (await freePorts(2)).sort((a, b) => a - b);
    shards = new ShardManager(join(root, 'shards'), createLogger('silent'), hosted());
    service = new LoginService(
      {
        ...defaultLoginConfig,
        port: 0,
        servicePort: 0,
        panelPort: 0,
        secret: SECRET,
        dataDir: join(root, 'login'),
        logLevel: 'silent',
        backupIntervalMinutes: 0,
      },
      { shards, hosted: hosted() },
    );
    await service.listen();
    panel = `http://127.0.0.1:${service.ports.panel}`;
    host = `http://127.0.0.1:${service.ports.service}`;
  });

  after(async () => {
    await shards.stopAll();
    await service.stop();
    for (const dir of folders) await rm(dir, { recursive: true, force: true });
  });

  test('tells its host how it stands, and the code for its first admin, under the host key only', async () => {
    assert.equal((await asHost('/host/status', undefined, SECRET)).status, 401);
    assert.equal(
      (await asHost('/host/status', undefined, 'x'.repeat(HOST_KEY.length))).status,
      401,
    );
    // The host's key opens nothing of the shards'.
    assert.equal((await asHost('/shards')).status, 401);
    const answer = await asHost('/host/status');
    assert.equal(answer.status, 200, await answer.clone().text());
    const status = (await answer.json()) as HostedStatus;
    assert.equal(status.needsAdmin, true);
    // The page that makes the first admin is told a host runs it: the code is asked for as the host's, not the log's.
    assert.deepEqual(await (await fetch(`${panel}/api/setup`)).json(), {
      needed: true,
      sharesAccounts: true,
      kind: 'service',
      hosted: true,
    });
    assert.match(status.adminCode ?? '', /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    assert.equal(status.maxShards, 1);
    assert.deepEqual(status.shardPorts, ports);
    assert.deepEqual(status.shards, []);
    firstCode = status.adminCode!;
    // Asked to look at its client files, it says what it finds: here, that it was given no folder for them.
    const looked = await asHost('/host/client/check', {});
    assert.equal(looked.status, 200);
    assert.deepEqual(await looked.json(), {
      valid: false,
      problems: ['This service has no folder for client files.'],
      maps: [],
      files: 0,
      eras: [],
      shards: [],
      own: [],
    });
    // Asking again does not change the code.
    assert.equal(
      ((await (await asHost('/host/status')).json()) as HostedStatus).adminCode,
      firstCode,
    );
  });

  test('once its admin is made with that code, the host is told no code', async () => {
    const made = await call('/api/setup', {
      code: firstCode,
      account: 'owner',
      password: 'a good password',
    });
    assert.equal(made.status, 200, await made.clone().text());
    cookie = (made.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    const status = (await (await asHost('/host/status')).json()) as HostedStatus;
    assert.equal(status.needsAdmin, false);
    assert.equal(status.adminCode, null);
  });

  test("its setup says where players log in, and asks nothing that is the host's", async () => {
    const setup = (await (await call('/api/service/onboarding')).json()) as {
      hosted: boolean;
      steps: string[];
      connect: Record<string, unknown>;
      service: unknown;
      managed: { folder: string | null };
    };
    assert.equal(setup.hosted, true);
    assert.deepEqual(setup.steps, ['connect', 'shards', 'admins']);
    // The host's address and the login port, and the two choices about new accounts: no interface, no addresses of the machine.
    assert.deepEqual(setup.connect, {
      publicAddress: '203.0.113.9',
      port: service.ports.login,
      autoCreateAccounts: true,
      accountsPerAddress: 1,
    });
    // Nothing for a shard run by hand: no address for shards, no folder, no secret.
    assert.equal(setup.service, null);
    assert.equal(setup.managed.folder, null);
    const secret = await call('/api/service/secret', { confirmPassword: 'a good password' });
    assert.equal(secret.status, 400);
    assert.equal(JSON.stringify(await secret.json()).includes(SECRET), false);
  });

  test('where players log in is not among its settings, and a change to it is refused', async () => {
    const overview = (await (await call('/api/service')).json()) as {
      hosted: { publicAddress: string; port: number } | null;
      settings: { key: string }[];
      values: Record<string, unknown>;
      configFile: string | null;
    };
    assert.deepEqual(overview.hosted, { publicAddress: '203.0.113.9', port: service.ports.login });
    assert.equal(
      overview.settings.some((spec) => spec.key === 'host'),
      false,
    );
    assert.equal('host' in overview.values, false);
    assert.ok(overview.settings.some((spec) => spec.key === 'autoCreateAccounts'));
    assert.equal(overview.configFile, null);

    const refused = await call('/api/service/settings', {
      changes: { host: '127.0.0.1', accountsPerAddress: 3 },
      confirmPassword: 'a good password',
    });
    assert.equal(refused.status, 400);
    assert.match(((await refused.json()) as { error: string }).error, /your host decides it/);
    // Nothing sent with it was changed either, and nothing waits for a restart.
    const after = (await (await call('/api/service/onboarding')).json()) as {
      connect: { accountsPerAddress: number };
      pendingRestart: string[];
    };
    assert.equal(after.connect.accountsPerAddress, 1);
    assert.deepEqual(after.pendingRestart, []);
    // The rest are changed as on any service.
    const changed = await call('/api/service/settings', {
      changes: { accountsPerAddress: 2 },
      confirmPassword: 'a good password',
    });
    assert.equal(changed.status, 200, await changed.clone().text());
    const now = (await (await call('/api/service/onboarding')).json()) as {
      connect: { accountsPerAddress: number };
    };
    assert.equal(now.connect.accountsPerAddress, 2);
  });

  test("its webhooks reach no address of the host's own network, as a hosted shard's do not", async () => {
    for (const url of [
      'http://127.0.0.1:8080/hook',
      'http://10.0.0.5/hook',
      'http://169.254.169.254/',
    ]) {
      const refused = await call('/api/webhooks/create', {
        url,
        types: ['*'],
        confirmPassword: 'a good password',
      });
      assert.equal(refused.status, 400, url);
    }
  });

  test('its panel offers the ports the host allows, and makes a shard on one only', async () => {
    const listed = (await (await call('/api/service/shards')).json()) as {
      port: number;
      hosted: { maxShards: number; ports: number[]; freePorts: number[]; publicAddress: string };
    };
    assert.equal(listed.port, ports[0]);
    assert.deepEqual(listed.hosted, {
      maxShards: 1,
      ports,
      freePorts: ports,
      publicAddress: '203.0.113.9',
    });
    const [outside] = await freePorts(1);
    const refused = await make('Tokuno', outside!);
    assert.equal(refused.status, 400);
    assert.match(((await refused.json()) as { error: string }).error, /not one players can reach/);

    const made = await make('Tokuno', ports[0]!);
    assert.equal(made.status, 200, await made.clone().text());
    const folder = folderOf('Tokuno');
    const config = JSON.parse(readFileSync(join(shards.root, folder, 'config.json'), 'utf8')) as {
      hosted: boolean;
      host: string;
      publicAddress: string;
      scriptsDir: string;
    };
    // It is told a host runs it, listens where the host lets players in, sends them to the host's address, and has scripts of its own.
    assert.equal(config.hosted, true);
    assert.equal(config.host, '0.0.0.0');
    assert.equal(config.publicAddress, '203.0.113.9');
    assert.match(config.scriptsDir, /tokuno\/scripts$/);
    await until('it joins', () => service.directory.shardList().some((s) => s.name === 'Tokuno'));
    assert.equal(service.directory.shardList()[0]?.address, '203.0.113.9');
    const after = (await (await call('/api/service/shards')).json()) as {
      port: number;
      hosted: { freePorts: number[] };
    };
    assert.deepEqual(after.hosted.freePorts, [ports[1]]);
  });

  test("a hosted shard's settings neither list nor take what its host decides", async () => {
    const listed = (await (await onShard('/api/settings')).json()) as {
      hosted: boolean;
      settings: { key: string }[];
      values: Record<string, unknown>;
      secretsSet: string[];
    };
    assert.equal(listed.hosted, true);
    const keys = listed.settings.map((spec) => spec.key);
    for (const key of HOST_SETTINGS) {
      assert.equal(keys.includes(key), false, `${key} is offered`);
      assert.equal(key in listed.values, false, `${key} has a value shown`);
    }
    // The login service's secret is not so much as said to be set.
    assert.deepEqual(listed.secretsSet, []);
    assert.equal(JSON.stringify(listed).includes(SECRET), false);
    assert.ok(keys.includes('serverName'));
    assert.ok(keys.includes('backupsToKeep'));
    assert.equal(keys.length, SETTINGS.length - HOST_SETTINGS.size);

    const tried: Record<string, unknown> = {
      host: '127.0.0.1',
      port: ports[1],
      publicAddress: '10.9.9.9',
      adminHost: '0.0.0.0',
      adminPort: 2599,
      webProxy: '0.0.0.0/0',
      apiHost: '0.0.0.0',
      apiPort: 2598,
      loginService: 'http://127.0.0.1:1',
      loginServiceSecret: 'another-secret-of-some-length',
      uoDataDir: 'elsewhere',
      eraDataDirs: 'aos=elsewhere',
      gameScriptsDir: 'elsewhere',
      scriptsDir: 'elsewhere',
      contentDir: 'elsewhere',
      lookForUpdates: false,
      allowPanelUpdate: true,
      backupCopyDir: 'elsewhere',
      diskSpaceWarnMb: 1,
    };
    assert.deepEqual(Object.keys(tried).sort(), [...HOST_SETTINGS].sort());
    const path = join(shards.root, folderOf('Tokuno'), 'config.json');
    const before = readFileSync(path, 'utf8');
    for (const [key, value] of Object.entries(tried)) {
      const refused = await onShard('/api/settings/update', {
        // Something allowed sent with it is not changed either.
        changes: { backupsToKeep: 9, [key]: value },
        confirmPassword: 'a good password',
      });
      assert.equal(refused.status, 400, `${key}: ${await refused.clone().text()}`);
      assert.match(
        ((await refused.json()) as { error: string }).error,
        /is not changed here: your host decides it/,
        key,
      );
    }
    assert.equal(readFileSync(path, 'utf8'), before);

    // What is the shard's own is changed as on any shard.
    const changed = await onShard('/api/settings/update', { changes: { backupsToKeep: 9 } });
    assert.equal(changed.status, 200, await changed.clone().text());
    assert.equal(
      (JSON.parse(readFileSync(path, 'utf8')) as { backupsToKeep: number }).backupsToKeep,
      9,
    );
  });

  test("a hosted shard's first setup has no page for who can connect, and asks for no folder", async () => {
    const setup = (await (await onShard('/api/onboarding')).json()) as {
      hosted: boolean;
      steps: string[];
      connect: unknown;
      shard: { candidates: unknown[] };
    };
    assert.equal(setup.hosted, true);
    assert.deepEqual(setup.steps, ['shard', 'world', 'staff']);
    assert.equal(setup.connect, null);
    assert.deepEqual(setup.shard.candidates, []);
    const step = await onShard('/api/onboarding/step', { step: 'connect' });
    assert.equal(step.status, 400);
    assert.equal((await onShard('/api/onboarding/step', { step: 'shard' })).status, 200);
    const folder = await onShard('/api/onboarding/client', { folder: 'anywhere' });
    assert.equal(folder.status, 400);
    assert.match(
      ((await folder.json()) as { error: string }).error,
      /reads its service's client files/,
    );
  });

  test('a shard past the count the host allows is refused', async () => {
    const refused = await make('Malas', ports[1]!);
    assert.equal(refused.status, 400);
    assert.match(((await refused.json()) as { error: string }).error, /may have one shard/);
  });

  test('the host stops and starts its shards, and is told of each', async () => {
    const folder = folderOf('Tokuno');
    await until('running', () => shards.get(folder)?.state === 'running');
    let status = (await (await asHost('/host/status')).json()) as HostedStatus;
    assert.equal(status.shards.length, 1);
    // The era it is of, by its name.
    assert.match(status.shards[0]?.era ?? '', /\w/);
    assert.deepEqual(
      { ...status.shards[0], startedAt: null, era: null },
      {
        folder,
        name: 'Tokuno',
        era: null,
        port: ports[0],
        state: 'running',
        enabled: true,
        connected: true,
        players: 0,
        startedAt: null,
        crashes: 0,
      },
    );
    assert.equal((await asHost('/host/shards/stop', { folder: 'no-such' })).status, 404);
    const stopped = await asHost('/host/shards/stop', { folder });
    assert.equal(stopped.status, 200, await stopped.clone().text());
    status = (await stopped.json()) as HostedStatus;
    assert.equal(status.shards[0]?.state, 'stopped');
    const started = await asHost('/host/shards/start', { folder });
    assert.equal(started.status, 200);
    await until('it joins again', () => service.directory.shardList().length === 1);
    // The host's word reaches the players of every shard running; nothing to say is refused.
    const told = await asHost('/host/announce', {
      text: 'This shard restarts for an update in 5 minutes.',
    });
    assert.equal(told.status, 200, await told.clone().text());
    assert.deepEqual(await told.json(), { shards: 1 });
    assert.equal((await asHost('/host/announce', { text: '  ' })).status, 400);
    assert.equal((await asHost('/host/announce', { text: 'x' }, SECRET)).status, 401);
  });

  test("a shard whose settings were changed is held to the host's when it starts", async () => {
    const folder = folderOf('Tokuno');
    await shards.stop(folder);
    const path = join(shards.root, folder, 'config.json');
    const config = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
    writeFileSync(
      path,
      JSON.stringify({ ...config, publicAddress: '10.9.9.9', host: '127.0.0.1', hosted: false }),
    );
    shards.start(folder);
    const held = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
    assert.equal(held['publicAddress'], '203.0.113.9');
    assert.equal(held['host'], '0.0.0.0');
    // And is told again that a host runs it, so its panel keeps to what is its own.
    assert.equal(held['hosted'], true);
    await shards.stop(folder);

    // A shard from before shards were told, with no word of it in its config, is told too.
    const untold = { ...held };
    delete untold['hosted'];
    writeFileSync(path, JSON.stringify(untold));
    shards.start(folder);
    assert.equal(
      (JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>)['hosted'],
      true,
    );
    await shards.stop(folder);

    // The client files the host provides are the shard's again, whatever its config says.
    shards.setHosted({ ...hosted(), clientDir: 'the-hosts-client' });
    writeFileSync(path, JSON.stringify({ ...held, uoDataDir: 'elsewhere' }));
    shards.start(folder);
    assert.equal(
      (JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>)['uoDataDir'],
      'the-hosts-client',
    );
    await shards.stop(folder);

    // A shard's own client files, where it has them and they are whole, are its own to read.
    const own = join(shards.root, '..', 'clients');
    mkdirSync(join(own, folder), { recursive: true });
    writeFileSync(join(own, folder, 'tiledata.mul'), 'cut short');
    shards.setHosted({ ...hosted(), clientDir: 'the-service-client', shardClientsDir: own });
    const reads = () => {
      shards.start(folder);
      return (JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>)['uoDataDir'];
    };
    assert.equal(reads(), 'the-service-client', 'not whole: it reads the service files');
    await shards.stop(folder);
    for (const [name, bytes] of [
      ['tiledata.mul', 1_500_000],
      ['radarcol.mul', 65_536],
      ['map0.mul', 77_070_336],
      ['staidx0.mul', 1_200_000],
      ['statics0.mul', 1_200_000],
    ] as const) {
      writeFileSync(join(own, folder, name), '');
      truncateSync(join(own, folder, name), bytes);
    }
    assert.equal(reads(), join(own, folder), 'whole: its own');
    await shards.stop(folder);
    rmSync(join(own, folder), { recursive: true });
    assert.equal(reads(), 'the-service-client', 'taken away: the service files again');
    await shards.stop(folder);
    rmSync(own, { recursive: true, force: true });
    shards.setHosted(hosted());

    // On a port the host does not let players reach, it is not started, and the host is told why.
    const [outside] = await freePorts(1);
    writeFileSync(path, JSON.stringify({ ...held, port: outside }));
    const refused = await asHost('/host/shards/start', { folder });
    assert.equal(refused.status, 409);
    assert.match(((await refused.json()) as { error: string }).error, /players cannot reach/);
    writeFileSync(path, JSON.stringify(held));
  });

  test('with fewer shards allowed, those past the count are left stopped', async () => {
    const folder = folderOf('Tokuno');
    shards.setHosted({ ...hosted(), maxShards: 0 });
    const refused = await asHost('/host/shards/start', { folder });
    assert.equal(refused.status, 409);
    assert.match(((await refused.json()) as { error: string }).error, /may run no shards/);
    // Starting them all, as the service does when it starts, leaves it stopped without failing.
    shards.startAll();
    assert.equal(shards.get(folder)?.state, 'stopped');
    shards.setHosted(hosted());
  });
});
