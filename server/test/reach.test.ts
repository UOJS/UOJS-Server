import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { defaultConfig, type Config } from '../src/config.ts';
import { defaultLoginConfig } from '../src/login/config.ts';
import { LoginService } from '../src/login/login-service.ts';
import {
  ReachChecker,
  privateAddress,
  reachCheck,
  reachWords,
  readReachAnswer,
  type ReachCheck,
  type ReachMachine,
  type ReachSetup,
} from '../src/reach.ts';
import { UoServer } from '../src/server.ts';

const folders: string[] = [];
const folder = (): string => {
  const made = mkdtempSync(join(tmpdir(), 'uojs-reach-'));
  folders.push(made);
  return made;
};

/** uojs.dev as the tests have it: what it was asked, and what it answers. */
interface Asked {
  method: string;
  url: string;
  contentType: string | undefined;
  body: string;
}
let fake: Server;
let fakeUrl = '';
const asked: Asked[] = [];
let answer: (port: number) => { status: number; json: unknown } = (port) => ({
  status: 200,
  json: {
    ok: true,
    address: '203.0.113.5',
    family: 'ipv4',
    port,
    reachable: true,
    result: 'open',
    ms: 31,
  },
});

before(async () => {
  fake = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8');
      asked.push({
        method: req.method ?? '',
        url: req.url ?? '',
        contentType: req.headers['content-type'],
        body,
      });
      let port = 0;
      try {
        port = (JSON.parse(body) as { port: number }).port;
      } catch {
        // Answered as it is.
      }
      const { status, json } = answer(port);
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(typeof json === 'string' ? json : JSON.stringify(json));
    });
  });
  await new Promise<void>((resolve) => fake.listen(0, '127.0.0.1', resolve));
  fakeUrl = `http://127.0.0.1:${(fake.address() as AddressInfo).port}/reach-check/`;
});

after(async () => {
  await new Promise<void>((resolve) => fake.close(() => resolve()));
  for (const made of folders) rmSync(made, { recursive: true, force: true });
});

const windows: ReachMachine = {
  platform: 'win32',
  docker: false,
  localAddresses: ['192.168.1.20'],
};
const shardSetup: ReachSetup = {
  of: 'shard',
  port: 2593,
  listensOn: '0.0.0.0',
  sentTo: '203.0.113.5',
};

/** A check of 2593 where uojs.dev answers as given. */
async function checkWith(
  said: { status: number; json: unknown },
  setup: Partial<ReachSetup> = {},
  machine: ReachMachine = windows,
): Promise<ReachCheck> {
  answer = () => said;
  return reachCheck(new ReachChecker({ url: fakeUrl }), { ...shardSetup, ...setup }, machine);
}

const notOpen = (result: string, problem = 'It did not work.') => ({
  status: 200,
  json: {
    ok: true,
    address: '203.0.113.5',
    family: 'ipv4',
    port: 2593,
    reachable: false,
    result,
    ms: 5000,
    problem,
  },
});
const refusal = (status: number, error: string, extra: Record<string, unknown> = {}) => ({
  status,
  json: { ok: false, error, problem: `uojs.dev says ${error}.`, ...extra },
});

describe('asking uojs.dev', () => {
  test('the question is a POST of the port alone, as JSON', async () => {
    asked.length = 0;
    answer = (port) => ({
      status: 200,
      json: {
        ok: true,
        address: '203.0.113.5',
        family: 'ipv4',
        port,
        reachable: true,
        result: 'open',
        ms: 12,
      },
    });
    const found = await new ReachChecker({ url: fakeUrl }).ask(2593);
    assert.equal(asked.length, 1);
    assert.equal(asked[0]!.method, 'POST');
    assert.equal(asked[0]!.url, '/reach-check/');
    assert.equal(asked[0]!.contentType, 'application/json');
    assert.equal(asked[0]!.body, '{"port":2593}');
    assert.equal(found.result, 'open');
    assert.equal(found.reachable, true);
    assert.equal(found.address, '203.0.113.5');
    assert.equal(found.ms, 12);
  });

  test('asked twice at once, it asks once', async () => {
    asked.length = 0;
    const checker = new ReachChecker({ url: fakeUrl });
    const [one, two] = await Promise.all([checker.ask(2600), checker.ask(2600)]);
    assert.deepEqual(one, two);
    assert.equal(asked.length, 1);
  });

  test('uojs.dev out of reach, or an answer that cannot be read, is unavailable', async () => {
    const closed = createServer();
    await new Promise<void>((resolve) => closed.listen(0, '127.0.0.1', resolve));
    const port = (closed.address() as AddressInfo).port;
    await new Promise<void>((resolve) => closed.close(() => resolve()));
    const gone = await new ReachChecker({ url: `http://127.0.0.1:${port}/` }).ask(2593);
    assert.equal(gone.error, 'unavailable');
    assert.match(gone.problem ?? '', /uojs\.dev could not be reached/);

    answer = () => ({ status: 502, json: '<html>Bad gateway</html>' });
    const garbled = await new ReachChecker({ url: fakeUrl }).ask(2593);
    assert.equal(garbled.error, 'unavailable');
    assert.match(garbled.problem ?? '', /502/);
  });

  test('every answer uojs.dev gives is read', () => {
    assert.equal(readReachAnswer(200, JSON.stringify(notOpen('refused').json)).result, 'refused');
    assert.equal(readReachAnswer(200, '{"ok":true,"result":"sideways"}').error, 'unavailable');
    const many = readReachAnswer(
      429,
      JSON.stringify({ ok: false, error: 'too_many', problem: 'Slow down.', retry_after: 59.2 }),
    );
    assert.equal(many.error, 'too_many');
    assert.equal(many.retryAfter, 60);
    assert.equal(many.problem, 'Slow down.');
    assert.equal(readReachAnswer(200, '[]').error, 'unavailable');
  });

  test('which addresses are private', () => {
    for (const address of ['10.1.2.3', '127.0.0.1', '172.20.0.1', '192.168.1.20', '100.64.0.1'])
      assert.equal(privateAddress(address), true, address);
    for (const address of ['203.0.113.5', '172.32.0.1', '8.8.8.8'])
      assert.equal(privateAddress(address), false, address);
  });
});

describe('what a check says to do', () => {
  test('open: players can reach it, and nothing to do', async () => {
    const check = await checkWith({
      status: 200,
      json: {
        ok: true,
        address: '203.0.113.5',
        family: 'ipv4',
        port: 2593,
        reachable: true,
        result: 'open',
        ms: 31,
      },
    });
    assert.equal(check.found, 'Players can reach port 2593 at 203.0.113.5.');
    assert.deepEqual(check.steps, []);
    assert.deepEqual(check.warnings, []);
    assert.equal(check.firewallRule, null);
  });

  test('refused: forward the port to this machine, and allow it in the firewall', async () => {
    const check = await checkWith(notOpen('refused'));
    assert.equal(check.reachable, false);
    assert.match(check.found, /turned the connection away/);
    assert.match(
      check.steps.join(' '),
      /Forward TCP port 2593 on your router to this machine, at 192\.168\.1\.20/,
    );
    assert.equal(
      check.firewallRule,
      'New-NetFirewallRule -DisplayName "UOJS port 2593" -Direction Inbound -Protocol TCP -LocalPort 2593 -Action Allow',
    );
  });

  test('timeout and unreachable: the firewall first, and a shared address last', async () => {
    for (const result of ['timeout', 'unreachable']) {
      const check = await checkWith(
        notOpen(result),
        {},
        {
          platform: 'linux',
          docker: false,
          localAddresses: ['10.0.0.5', '192.168.1.20'],
        },
      );
      assert.match(check.steps[0]!, /firewall/);
      assert.match(check.steps[1]!, /one of 10\.0\.0\.5, 192\.168\.1\.20/);
      assert.match(check.steps.at(-1)!, /internet provider/);
      assert.equal(check.firewallRule, 'sudo ufw allow 2593/tcp');
    }
  });

  test('listening on this computer only comes first', async () => {
    const check = await checkWith(notOpen('refused'), { listensOn: '127.0.0.1' });
    assert.match(
      check.steps[0]!,
      /listens on 127\.0\.0\.1.*Game address to listen on to 0\.0\.0\.0/,
    );
  });

  test('in Docker: publish the port, and no firewall line for the container', async () => {
    const check = await checkWith(
      notOpen('refused'),
      {},
      {
        platform: 'linux',
        docker: true,
        localAddresses: ['172.17.0.2'],
      },
    );
    assert.match(check.steps.join(' '), /-p 2593:2593/);
    assert.deepEqual(check.localAddresses, []);
    assert.equal(check.firewallRule, null);
  });

  test('players sent to a private address are warned of, though the port is open', async () => {
    const check = await checkWith(
      {
        status: 200,
        json: {
          ok: true,
          address: '203.0.113.5',
          family: 'ipv4',
          port: 2593,
          reachable: true,
          result: 'open',
          ms: 9,
        },
      },
      { sentTo: '192.168.1.20', of: 'service' },
    );
    assert.equal(check.warnings.length, 1);
    assert.match(
      check.warnings[0]!,
      /sent to 192\.168\.1\.20, which players outside your network cannot reach: set Address players are sent to to 203\.0\.113\.5 on the Login service page/,
    );
    assert.match(
      reachWords(check),
      /^Players can reach port 2593 .* set Address players are sent to/,
    );
  });

  test('players sent to another public address are warned of too', async () => {
    const check = await checkWith(
      {
        status: 200,
        json: {
          ok: true,
          address: '203.0.113.5',
          family: 'ipv4',
          port: 2593,
          reachable: true,
          result: 'open',
          ms: 9,
        },
      },
      { sentTo: '198.51.100.7' },
    );
    assert.match(check.warnings[0]!, /sees this machine at 203\.0\.113\.5/);
  });

  test('uojs.dev not trying says why, and when to try again', async () => {
    const hidden = await checkWith(
      refusal(422, 'private_address', { address: '10.8.0.2', port: 2593 }),
    );
    assert.match(hidden.found, /private address \(10\.8\.0\.2\), so it can't test it from outside/);
    assert.deepEqual(hidden.steps, []);
    const many = await checkWith(refusal(429, 'too_many', { retry_after: 300 }));
    assert.match(many.found, /asked too often .* try again in 5 minutes/);
    const busy = await checkWith(refusal(429, 'busy', { retry_after: 5 }));
    assert.match(busy.found, /busy: try again in 5 seconds/);
    const odd = await checkWith(refusal(400, 'bad_port'));
    assert.match(odd.found, /turned the check down: uojs\.dev says bad_port/);
  });
});

describe('the check on a shard and on the login service', () => {
  const SECRET = 'the-shards-secret-phrase';
  const shard = async (extra: Partial<Config>, reach: ReachChecker) => {
    const server = await UoServer.create(
      { ...defaultConfig, port: 0, dataDir: folder(), logLevel: 'silent', ...extra },
      { reach },
    );
    await server.listen();
    return server;
  };

  test('a shard asks only when an admin does, for its own port, and keeps the last', async () => {
    asked.length = 0;
    answer = (port) => ({
      status: 200,
      json: {
        ok: true,
        address: '203.0.113.5',
        family: 'ipv4',
        port,
        reachable: true,
        result: 'open',
        ms: 8,
      },
    });
    const server = await shard({ publicAddress: '127.0.0.1' }, new ReachChecker({ url: fakeUrl }));
    try {
      const read = () =>
        server.actions.reads['/api/server/reach']!('admin', new URLSearchParams()) as {
          offered: boolean;
          port: number;
          sentTo: string;
          last: ReachCheck | null;
        };
      assert.equal(read().offered, true);
      assert.equal(read().last, null);
      assert.equal(asked.length, 0, 'nothing is sent until asked');
      const done = (await server.actions.actions['/api/server/reach-check']!.run(
        {},
        'admin',
      )) as unknown as {
        message: string;
        data: ReachCheck;
      };
      assert.equal(asked.length, 1);
      assert.equal(asked[0]!.body, JSON.stringify({ port: server.ctx.listenPort }));
      assert.equal(done.data.result, 'open');
      assert.match(
        done.message,
        /Players can reach port .* 127\.0\.0\.1.*Address given to clients/,
      );
      assert.equal(read().last?.result, 'open');
    } finally {
      await server.stop();
    }
  });

  test('a hosted shard has no check: its host runs the network', async () => {
    asked.length = 0;
    const server = await shard({ hosted: true }, new ReachChecker({ url: fakeUrl }));
    try {
      const view = server.actions.reads['/api/server/reach']!('admin', new URLSearchParams()) as {
        offered: boolean;
      };
      assert.equal(view.offered, false);
      await assert.rejects(
        async () => server.actions.actions['/api/server/reach-check']!.run({}, 'admin'),
        /Your host runs the network/,
      );
      assert.equal(asked.length, 0);
    } finally {
      await server.stop();
    }
  });

  test('the login service checks its login port, and has each running shard check its own', async () => {
    asked.length = 0;
    answer = (port) => ({
      status: 200,
      json: {
        ok: true,
        address: '203.0.113.5',
        family: 'ipv4',
        port,
        reachable: port !== 0,
        result: 'open',
        ms: 8,
      },
    });
    const service = new LoginService(
      {
        ...defaultLoginConfig,
        port: 0,
        servicePort: 0,
        panelPort: 0,
        secret: SECRET,
        dataDir: folder(),
        logLevel: 'silent',
        backupIntervalMinutes: 0,
      },
      { reach: new ReachChecker({ url: fakeUrl }) },
    );
    await service.listen();
    const alpha = await shard(
      {
        serverName: 'Alpha',
        loginService: `http://127.0.0.1:${service.ports.service}`,
        loginServiceSecret: SECRET,
      },
      new ReachChecker({ url: fakeUrl }),
    );
    try {
      for (let i = 0; i < 200 && service.directory.shardList().length === 0; i++)
        await new Promise((resolve) => setTimeout(resolve, 25));
      const panel = `http://127.0.0.1:${service.ports.panel}`;
      const made = await fetch(`${panel}/api/setup`, {
        method: 'POST',
        headers: { Origin: panel, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: service.directory.admins.newCode(),
          account: 'owner',
          password: 'a good password',
        }),
      });
      assert.equal(made.status, 200, await made.clone().text());
      const cookie = (made.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
      const call = async (path: string, body?: unknown) => {
        const response = await fetch(panel + path, {
          method: body === undefined ? 'GET' : 'POST',
          headers: {
            Cookie: cookie,
            ...(body === undefined ? {} : { Origin: panel, 'Content-Type': 'application/json' }),
          },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        });
        return {
          status: response.status,
          json: (await response.json()) as Record<string, unknown>,
        };
      };
      const view = async () =>
        (await call('/api/service/reach')).json as {
          offered: boolean;
          login: { port: number; last: ReachCheck | null };
          shards: { name: string; port: number; last: ReachCheck | null }[];
        };
      const before = await view();
      assert.equal(before.offered, true);
      assert.equal(before.login.last, null);
      assert.deepEqual(
        before.shards.map((one) => [one.name, one.port, one.last]),
        [['Alpha', alpha.ctx.listenPort, null]],
      );
      assert.equal(asked.length, 0, 'nothing is sent until asked');

      const login = await call('/api/service/reach-check', {});
      assert.equal(login.status, 200, JSON.stringify(login.json));
      assert.equal(asked.at(-1)!.body, JSON.stringify({ port: service.ports.login }));
      const own = await call('/api/service/reach-check', { shard: 'alpha' });
      assert.equal(own.status, 200, JSON.stringify(own.json));
      assert.match(String(own.json['message']), /^Alpha: Players can reach port/);
      assert.equal(asked.at(-1)!.body, JSON.stringify({ port: alpha.ctx.listenPort }));
      assert.equal(asked.length, 2);
      const later = await view();
      assert.equal(later.login.last?.port, service.ports.login);
      assert.equal(later.shards[0]!.last?.port, alpha.ctx.listenPort);

      const missing = await call('/api/service/reach-check', { shard: 'Nowhere' });
      assert.equal(missing.status, 404);
      assert.match(String(missing.json['error']), /not running/);
    } finally {
      await alpha.stop();
      await service.stop();
    }
  });
});
