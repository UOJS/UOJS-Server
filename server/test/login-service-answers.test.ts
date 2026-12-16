import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { LoginServiceClient, type ShardSide } from '../src/accounts/login-service-client.ts';
import { createLogger } from '../src/log.ts';
import { defaultLoginConfig } from '../src/login/config.ts';
import { LoginDirectory } from '../src/login/directory.ts';
import { LoginDatabase } from '../src/login/login-db.ts';

/**
 * A shard's answer to a panel request its login service passed on. The thing asked for has been
 * done by then, so an answer that misses its first try is tried again: lost, the panel says the
 * shard "did not answer in time" for work that was finished.
 */

interface Sent {
  path: string;
  body: Record<string, unknown>;
}

/** A client whose shard answers every call with "done", and the login service as `respond` makes it: what each request got. */
function shard(
  t: { mock: { method: (...args: never[]) => unknown } },
  respond: (sent: Sent, nth: number) => Response,
) {
  const warned: string[] = [];
  const sent: Sent[] = [];
  const side = {
    log: { info() {}, debug() {}, error() {}, warn: (line: string) => void warned.push(line) },
    address: () => ({ name: 'Full' }),
    call: async () => ({ status: 200, json: { message: 'done' } }),
  } as unknown as ShardSide;
  const client = new LoginServiceClient('http://service.test', 'secret', side);
  (t.mock.method as (...args: unknown[]) => unknown)(
    globalThis,
    'fetch',
    async (url: string, init: { body: string }) => {
      const one = {
        path: new URL(url).pathname,
        body: JSON.parse(init.body) as Record<string, unknown>,
      };
      sent.push(one);
      return respond(one, sent.length);
    },
  );
  const answer = (id: number): Promise<void> =>
    (client as unknown as { answerCall(call: unknown): Promise<void> }).answerCall({
      id,
      actor: 'boss',
      address: '127.0.0.1',
      method: 'POST',
      path: '/api/world/spawns',
      query: '',
    });
  return { answer, sent, warned };
}

const ok = (): Response => Response.json({});
const unreachable = (): never => {
  throw new TypeError('fetch failed');
};

describe("a shard's answers to its login service", () => {
  test('an answer that does not get there is given again, the same, until it does', async (t) => {
    const { answer, sent, warned } = shard(t as never, (_sent, nth) =>
      nth < 3 ? unreachable() : ok(),
    );
    await answer(7);
    assert.deepEqual(
      sent.map((one) => [one.path, one.body['id'], one.body['shard'], one.body['status']]),
      [
        ['/answer', 7, 'Full', 200],
        ['/answer', 7, 'Full', 200],
        ['/answer', 7, 'Full', 200],
      ],
    );
    assert.deepEqual(sent[2]?.body['json'], { message: 'done' });
    assert.deepEqual(warned, [], 'nothing to say of an answer that got there');
  });

  test('one that gets there at once is given once', async (t) => {
    const { answer, sent } = shard(t as never, ok);
    await answer(8);
    assert.equal(sent.length, 1);
  });

  test('one the service refuses is not pressed on it, and the shard says so', async (t) => {
    const { answer, sent, warned } = shard(t as never, () =>
      Response.json({ error: 'No such shard.' }, { status: 404 }),
    );
    await answer(9);
    assert.equal(sent.length, 1);
    assert.match(
      warned[0] ?? '',
      /the answer to POST \/api\/world\/spawns did not reach the login service: No such shard\./,
    );
  });
});

test('the login service allows script reloads to answer past the normal request deadline', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const db = LoginDatabase.open(':memory:');
  t.after(() => db.close());
  const directory = new LoginDirectory(db, defaultLoginConfig, createLogger('silent'));
  const calls: { id: number; path: string }[] = [];
  directory.arrive(
    { name: 'Full', address: '127.0.0.1', port: 2593, era: 'ej', eraName: 'Endless Journey' },
    (event) => {
      if (event.type === 'call') calls.push(event.call);
    },
  );
  const request = {
    actor: 'boss',
    address: '127.0.0.1',
    method: 'POST',
    query: new URLSearchParams(),
  };
  const reload = directory.call('Full', { ...request, path: '/api/scripts/reload' });
  const other = directory.call('Full', { ...request, path: '/api/content/reload' });
  t.mock.timers.tick(30_000);
  assert.equal((await other).status, 504);
  const call = calls.find((entry) => entry.path === '/api/scripts/reload')!;
  directory.answer({
    shard: 'Full',
    id: call.id,
    status: 200,
    json: { message: 'Scripts read again.' },
  });
  assert.deepEqual(await reload, { status: 200, json: { message: 'Scripts read again.' } });

  const unanswered = directory.call('Full', { ...request, path: '/api/scripts/reload' });
  t.mock.timers.tick(5 * 60_000);
  assert.equal((await unanswered).status, 504);
});

test('a call to a shard that is not connected says no shard of that name is running', async (t) => {
  const db = LoginDatabase.open(':memory:');
  t.after(() => db.close());
  const directory = new LoginDirectory(db, defaultLoginConfig, createLogger('silent'));
  const answer = await directory.call('EJ', {
    actor: 'boss',
    address: '127.0.0.1',
    method: 'GET',
    path: '/api/status',
    query: new URLSearchParams(),
  });
  assert.deepEqual(answer, { status: 503, json: { error: 'No shard named EJ is running.' } });
});

test("the login service's list of shards follows a shard's change of era", () => {
  const db = LoginDatabase.open(':memory:');
  const directory = new LoginDirectory(db, defaultLoginConfig, createLogger('silent'));
  try {
    const sent: unknown[] = [];
    directory.arrive(
      { name: 'Felucca', address: '127.0.0.1', port: 2593, era: 'lbr', eraName: 'Lord Blackthorn' },
      (event) => {
        if (event.type === 'shards') sent.push(event.shards);
      },
    );
    sent.length = 0;
    directory.status('Felucca', 3);
    assert.equal(sent.length, 0);
    directory.status('Felucca', 3, { era: 'uor', eraName: 'Renaissance' });
    const listed = directory.shardList().find((one) => one.name === 'Felucca')!;
    assert.deepEqual([listed.era, listed.eraName, listed.players], ['uor', 'Renaissance', 3]);
    assert.equal(sent.length, 1);
    directory.status('Felucca', 4, { era: 'uor', eraName: 'Renaissance' });
    assert.equal(sent.length, 1);
  } finally {
    db.close();
  }
});
