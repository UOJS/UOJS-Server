import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, test } from 'node:test';
import { createLogger } from '../src/log.ts';
import { defaultLoginConfig } from '../src/login/config.ts';
import { LoginService } from '../src/login/login-service.ts';
import { ShardManager, folderOf, signedExitCode } from '../src/login/shard-manager.ts';
import { lapseConfirmation } from './support/panel-session.ts';

/** The server folder, which a shard's folders are given from. */
const SERVER_FOLDER = fileURLToPath(new URL('../', import.meta.url));

const SECRET = 'the-shards-secret-phrase';

async function until(what: string, test: () => boolean, ms = 60_000): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (test()) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.fail(`timed out waiting: ${what}`);
}

test('an exit code is told as the process gave it, not as Windows reports a negative one', () => {
  assert.equal(signedExitCode(4294967295), -1);
  assert.equal(signedExitCode(3221225786), -1073741510);
  assert.equal(signedExitCode(75), 75);
  assert.equal(signedExitCode(0), 0);
  assert.equal(signedExitCode(null), null);
});

test('a shard folder put back, or taken away, by hand is found without a restart', async () => {
  const root = await mkdtemp(join(tmpdir(), 'uojs-managed-scan-'));
  try {
    const shards = new ShardManager(join(root, 'shards'), createLogger('silent'));
    assert.deepEqual(shards.list(), []);
    // Put back from shards/deleted, as the guide says.
    await mkdir(join(root, 'shards', 'deleted', 'malas-old'), { recursive: true });
    await writeFile(
      join(root, 'shards', 'deleted', 'malas-old', 'config.json'),
      JSON.stringify({ serverName: 'Malas', port: 2700 }),
    );
    assert.deepEqual(shards.list(), []);
    await rename(join(root, 'shards', 'deleted', 'malas-old'), join(root, 'shards', 'malas'));
    assert.deepEqual(
      shards.list().map((shard) => [shard.folder, shard.name, shard.port, shard.state]),
      [['malas', 'Malas', 2700, 'stopped']],
    );
    // Moved away again while stopped: gone from the list.
    await rename(join(root, 'shards', 'malas'), join(root, 'shards', 'deleted', 'malas-again'));
    assert.deepEqual(shards.list(), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

/** The shards a login service makes and runs, each a process of its own. */
describe('the login service makes and runs shards', () => {
  const folders: string[] = [];
  let service: LoginService;
  let shards: ShardManager;
  let panel: string;
  let cookie = '';

  const call = (path: string, body?: unknown) =>
    fetch(panel + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        ...(body === undefined ? {} : { Origin: panel, 'Content-Type': 'application/json' }),
        Cookie: cookie,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

  before(async () => {
    const root = await mkdtemp(join(tmpdir(), 'uojs-managed-'));
    folders.push(root);
    shards = new ShardManager(join(root, 'shards'), createLogger('silent'));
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
      { shards },
    );
    await service.listen();
    panel = `http://127.0.0.1:${service.ports.panel}`;
    const code = service.directory.admins.newCode()!;
    const made = await call('/api/setup', { code, account: 'owner', password: 'a good password' });
    cookie = (made.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    // Making the account counts as the password for a while: these tests want it asked.
    lapseConfirmation(service.admin, cookie);
  });

  after(async () => {
    await shards.stopAll();
    await service.stop();
    for (const dir of folders) await rm(dir, { recursive: true, force: true });
  });

  test('the port suggested for a new shard is one nothing on the machine listens on', async () => {
    const first = ((await (await call('/api/service/shards')).json()) as { port: number }).port;
    const other = createServer();
    await new Promise<void>((done) => other.listen(first, '0.0.0.0', done));
    try {
      const next = ((await (await call('/api/service/shards')).json()) as { port: number }).port;
      assert.notEqual(next, first, 'a port something else listens on is passed over');
      assert.ok(next > first);
    } finally {
      await new Promise((done) => other.close(done));
    }
  });

  test('a shard is made from the panel, in a folder of its own, and joins the service', async () => {
    const listed = (await (await call('/api/service/shards')).json()) as {
      available: boolean;
      port: number;
    };
    assert.equal(listed.available, true);
    // Asks for the admin's password: it is something new running on the machine.
    assert.equal(
      (await call('/api/service/shards/create', { name: 'Tokuno', port: listed.port })).status,
      403,
    );
    const made = await call('/api/service/shards/create', {
      name: 'Tokuno',
      port: listed.port,
      confirmPassword: 'a good password',
    });
    assert.equal(made.status, 200, await made.clone().text());
    const folder = folderOf('Tokuno');
    // Read again as the panel does while it starts: still the record its process tells how it stands.
    shards.list();
    const config = JSON.parse(readFileSync(join(shards.root, folder, 'config.json'), 'utf8')) as {
      serverName: string;
      port: number;
      loginServiceSecret: string;
      contentDir?: string;
    };
    assert.equal(config.serverName, 'Tokuno');
    // With the content extracted on this machine, where there is some: without it the world has nothing to place.
    assert.equal(
      config.contentDir,
      existsSync(join(SERVER_FOLDER, 'content', 'creatures.json')) ? 'content' : undefined,
    );
    assert.equal(config.port, listed.port);
    assert.equal(config.loginServiceSecret, SECRET);
    // Its process starts, and the shard joins.
    await until('it joins', () =>
      service.directory.shardList().some((shard) => shard.name === 'Tokuno'),
    );
    await until('running', () => shards.get(folder)?.state === 'running');
    // Its world is in its folder.
    assert.ok(existsSync(join(shards.root, folder, 'data', 'world.db')));

    // The same name again, or a port that is taken, is refused.
    const again = await call('/api/service/shards/create', {
      name: 'Tokuno',
      port: listed.port + 50,
      confirmPassword: 'a good password',
    });
    assert.equal(again.status, 400);
    const taken = await call('/api/service/shards/create', {
      name: 'Other',
      port: listed.port,
      confirmPassword: 'a good password',
    });
    assert.match(String(((await taken.json()) as { error: string }).error), /taken/);
  });

  test('it is stopped by asking it, and leaves the list; started again, it comes back', async () => {
    const folder = folderOf('Tokuno');
    const stopped = await call('/api/service/shards/stop', { folder });
    assert.equal(stopped.status, 200, await stopped.clone().text());
    assert.equal(shards.get(folder)?.state, 'stopped');
    // It saved as it stopped: its own log says it shut down, not that it was ended.
    assert.ok(shards.get(folder)?.output.some((line) => line.includes('shutting down')));
    await until('it leaves the list', () => service.directory.shardList().length === 0);
    await call('/api/service/shards/start', { folder });
    await until('it joins again', () => service.directory.shardList().length === 1);
  });

  test('one that stops unasked is started again', async () => {
    const folder = folderOf('Tokuno');
    const pid = shards.get(folder)?.pid;
    assert.ok(pid);
    process.kill(pid, 'SIGKILL');
    await until('started again', () => {
      const shard = shards.get(folder);
      return shard?.state === 'running' && shard.pid !== pid;
    });
    assert.equal(shards.get(folder)?.crashes, 1);
  });

  test('taken away, its folder is kept aside, not erased', async () => {
    const folder = folderOf('Tokuno');
    const removed = await call('/api/service/shards/delete', {
      folder,
      confirmPassword: 'a good password',
    });
    assert.equal(removed.status, 200, await removed.clone().text());
    assert.equal(shards.get(folder), undefined);
    assert.equal(existsSync(join(shards.root, folder)), false);
    assert.ok(existsSync(join(shards.root, 'deleted')));
  });
});
