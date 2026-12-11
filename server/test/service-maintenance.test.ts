import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { readdirSync } from 'node:fs';
import { mkdtemp, mkdir, readdir, rm, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { AuditLog } from '../src/admin/history.ts';
import { ApiAccess } from '../src/api/access.ts';
import { WebhookSender } from '../src/api/webhooks.ts';
import { EventBus } from '../src/events.ts';
import { createLogger } from '../src/log.ts';
import { defaultLoginConfig, loadLoginConfig } from '../src/login/config.ts';
import { LoginDatabase } from '../src/login/login-db.ts';
import { LoginService } from '../src/login/login-service.ts';
import { firstShardPort } from '../src/login/panel-side.ts';
import { ShardManager } from '../src/login/shard-manager.ts';
import { askRestore, backupsDir, pendingRestore } from '../src/storage/backups.ts';
import { scheduleMaintenance } from '../src/storage/maintenance.ts';
import { SqliteStore } from '../src/storage/sqlite-store.ts';

async function folder(t: TestContext): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'uojs-maintenance-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test('a TLS-proxied panel uses Secure cookies and checks the browser origin', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'uojs-maintenance-'));
  const service = new LoginService({
    ...defaultLoginConfig,
    port: 0,
    servicePort: 0,
    panelPort: 0,
    panelSecureCookies: true,
    secret: 'a sufficiently long secret',
    dataDir: dir,
    logLevel: 'silent',
    backupIntervalMinutes: 0,
  });
  t.after(async () => {
    await service.stop();
    await rm(dir, { recursive: true, force: true });
  });
  await service.listen();
  const address = `127.0.0.1:${service.ports.panel}`;
  const post = (path: string, body: object, protocol: string, cookie = '') =>
    fetch(`http://${address}${path}`, {
      method: 'POST',
      headers: {
        Origin: `${protocol}://${address}`,
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify(body),
    });

  const setup = {
    code: service.directory.admins.newCode(),
    account: 'owner',
    password: 'a good password',
  };
  assert.equal((await post('/api/setup', setup, 'http')).status, 403);
  const signedIn = await post('/api/setup', setup, 'https');
  assert.equal(signedIn.status, 200, await signedIn.clone().text());
  const cookie = signedIn.headers.get('set-cookie')!;
  assert.match(cookie, /; Secure(?:;|$)/);
  const loggedOut = await post('/api/logout', {}, 'https', cookie.split(';')[0]!);
  assert.equal(loggedOut.status, 200);
  assert.match(loggedOut.headers.get('set-cookie')!, /Max-Age=0; Secure/);
});

test('a failed settings save leaves the live config and restart flags unchanged', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'uojs-maintenance-'));
  const file = join(dir, 'missing', 'login.config.json');
  const service = new LoginService(
    {
      ...defaultLoginConfig,
      port: 0,
      servicePort: 0,
      panelPort: 0,
      secret: 'a sufficiently long secret',
      dataDir: dir,
      logLevel: 'silent',
      backupIntervalMinutes: 0,
    },
    { configPath: file },
  );
  t.after(async () => {
    await service.stop();
    await rm(dir, { recursive: true, force: true });
  });
  await service.listen();
  const base = `http://127.0.0.1:${service.ports.panel}`;
  let cookie = '';
  const post = (path: string, body: object) =>
    fetch(base + path, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify(body),
    });
  const setup = await post('/api/setup', {
    code: service.directory.admins.newCode(),
    account: 'owner',
    password: 'a good password',
  });
  assert.equal(setup.status, 200);
  cookie = setup.headers.get('set-cookie')!.split(';')[0]!;
  const change = {
    changes: { host: '0.0.0.0', autoCreateAccounts: false },
    confirmPassword: 'a good password',
  };
  const settings = async () =>
    (await (await fetch(base + '/api/service', { headers: { Cookie: cookie } })).json()) as {
      pendingRestart: string[];
    };
  assert.equal((await post('/api/service/settings', change)).status, 500);
  assert.equal(service.config.autoCreateAccounts, true);
  assert.deepEqual((await settings()).pendingRestart, []);

  await mkdir(join(dir, 'missing'));
  assert.equal((await post('/api/service/settings', change)).status, 200);
  assert.equal(service.config.autoCreateAccounts, false);
  assert.deepEqual((await settings()).pendingRestart, ['host']);
  if (process.platform !== 'win32') assert.equal((await stat(file)).mode & 0o777, 0o600);
});

test('generated login and shard configs use private modes and the archive name is reserved', async (t) => {
  const dir = await folder(t);
  const file = join(dir, 'login.config.json');
  const { config } = loadLoginConfig(file);
  const shards = new ShardManager(join(dir, 'shards'), createLogger('silent'));
  const options = { port: 2593, loginService: 'http://localhost:2600', secret: config.secret };
  assert.throws(() => shards.create({ ...options, name: 'Deleted' }), /reserved/);
  const created = shards.create({ ...options, name: 'Felucca' });
  if (process.platform !== 'win32') {
    assert.equal((await stat(file)).mode & 0o777, 0o600);
    const shardConfig = join(shards.root, created.folder, 'config.json');
    assert.equal((await stat(shardConfig)).mode & 0o777, 0o600);
  }
});

test('an unresponsive managed shard is force-stopped after its grace period', async (t) => {
  const dir = await folder(t);
  const manager = new ShardManager(dir, createLogger('silent'));
  const { folder: name } = manager.create({
    name: 'Felucca',
    port: 2593,
    loginService: 'http://localhost:2600',
    secret: 'a sufficiently long secret',
  });
  const signals: string[] = [];
  const child = Object.assign(new EventEmitter(), {
    connected: true,
    send: () => true,
    kill: (signal: string) => {
      signals.push(signal);
      return true;
    },
  });
  Reflect.set(manager, 'running', new Map([[name, { child, asked: false }]]));
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const settled = assert.rejects(manager.stop(name), /did not exit after SIGKILL/);
  assert.deepEqual(signals, []);
  t.mock.timers.tick(30_000);
  assert.deepEqual(signals, ['SIGKILL']);
  t.mock.timers.tick(5_000);
  await settled;
});

test('live event listeners see nested events in replay order', () => {
  const events = new EventBus();
  const observed: number[] = [];
  const late: number[] = [];
  events.subscribe((event) => {
    if (event.type !== 'first') return;
    events.emit('second');
    events.subscribe((added) => late.push(added.id));
    events.emit('third');
  });
  events.subscribe((event) => observed.push(event.id));
  events.emit('first');
  assert.deepEqual(observed, [1, 2, 3]);
  assert.deepEqual(late, [3]);
  assert.deepEqual(
    observed,
    events.since(0).map((event) => event.id),
  );
});

test('deleting a webhook cancels queued events and a retry already waiting', async (t) => {
  let requests = 0;
  const receiver = createServer((_req, res) => {
    requests++;
    res.writeHead(503);
    res.end();
  });
  receiver.listen(0, '127.0.0.1');
  await once(receiver, 'listening');
  t.after(() => {
    receiver.close();
    receiver.closeAllConnections();
  });
  const access = new ApiAccess(undefined);
  const events = new EventBus();
  const sender = new WebhookSender(access, events, createLogger('silent'));
  t.after(() => sender.stop());
  const waiting = new EventEmitter();
  const retrying = once(waiting, 'retry');
  const retries = [50];
  retries[Symbol.iterator] = () => {
    waiting.emit('retry');
    return retries.values();
  };
  sender.retryDelaysMs = retries;
  sender.start();

  const { port } = receiver.address() as AddressInfo;
  const hook = access.createWebhook(
    `http://127.0.0.1:${port}`,
    ['server.slow-call', 'jolly-roger.*'],
    'owner',
  );
  events.emit('server.slow-call');
  events.emit('jolly-roger.placed');
  await retrying;
  assert.ok(access.deleteWebhook(hook.id));
  await delay(100);
  assert.equal(requests, 1);
});

test('world rotation pins the requested snapshot until the restore is canceled', async (t) => {
  const dir = await folder(t);
  const store = SqliteStore.open(join(dir, 'world.db'));
  try {
    const backups = backupsDir(dir);
    const first = basename(await store.backup(backups, 1));
    const makingNext = store.backup(backups, 1);
    askRestore(dir, first, 'owner');
    const next = basename(await makingNext);
    assert.equal(pendingRestore(dir)?.backup, first);
    assert.deepEqual((await readdir(backups)).sort(), [first, next].sort());
    askRestore(dir, null, 'owner');
    const newest = basename(await store.backup(backups, 1));
    assert.deepEqual(await readdir(backups), [newest]);
  } finally {
    store.close();
  }
});

test('account backups appear only when complete and zero retention prunes scheduled copies', async (t) => {
  const dir = await folder(t);
  const db = LoginDatabase.open(join(dir, 'accounts.db'));
  const backups = join(dir, 'backups');
  try {
    const making = db.backup(backups, 2);
    assert.ok(readdirSync(backups).every((name) => !name.endsWith('.db')));
    const file = basename(await making);
    assert.deepEqual(await readdir(backups), [file]);
    await db.backup(backups, 0);
    assert.deepEqual(await readdir(backups), []);
  } finally {
    db.close();
  }
});

test('maintenance chunks long waits and continues after a synchronous write error', async (t) => {
  const log = createLogger('silent');
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const period = 30 * 24 * 60 * 60 * 1000;
  let runs = 0;
  const cancel = scheduleMaintenance(
    period,
    () => {
      if (++runs === 1) throw new Error('disk unavailable');
    },
    'saving api keys',
    log,
  );
  t.after(cancel);
  now = 2_147_483_647;
  t.mock.timers.tick(now);
  assert.equal(runs, 0);
  now = period;
  t.mock.timers.tick(period - 2_147_483_647);
  assert.equal(runs, 1);
  assert.match(log.recent()[0]!.message, /saving api keys failed:.*disk unavailable/);
  now += 2_147_483_647;
  t.mock.timers.tick(2_147_483_647);
  now = 2 * period;
  t.mock.timers.tick(period - 2_147_483_647);
  assert.equal(runs, 2);
});

test('audit append failures are logged while the entry remains available in memory', async (t) => {
  const log = createLogger('silent');
  const reported = new Promise<string>((resolve) =>
    log.onProblem((entry) => resolve(entry.message)),
  );
  const logDir = await folder(t);
  const audit = new AuditLog(logDir, log);
  audit.record({
    admin: 'owner',
    address: 'local',
    action: 'change',
    detail: {},
    outcome: 'saved',
    ok: true,
  });
  assert.equal(audit.entries.length, 1);
  assert.match(await reported, /could not write admin audit log/);
});

test("a new shard is not offered the panel's or the API's usual port while they are off", () => {
  const taken = [2593, 2600];
  assert.equal(firstShardPort({ port: 2593, panelPort: null, apiPort: null }, taken), 2596);
  // Turned on at their usual ports, they are taken.
  assert.equal(
    firstShardPort({ port: 2593, panelPort: 2594, apiPort: 2595 }, [...taken, 2594, 2595]),
    2596,
  );
  // Turned on elsewhere, their usual ports are free to offer.
  assert.equal(firstShardPort({ port: 2593, panelPort: 8080, apiPort: 8081 }, taken), 2594);
  // Never past the last port: below the players' instead.
  assert.equal(firstShardPort({ port: 65535, panelPort: 8080, apiPort: 8081 }, [65535]), 1024);
  assert.equal(firstShardPort({ port: 65534, panelPort: 8080, apiPort: 8081 }, [65534]), 65535);
});
