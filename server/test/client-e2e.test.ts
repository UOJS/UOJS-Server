import assert from 'node:assert/strict';
import { rm } from 'node:fs/promises';
import { after, before, describe, test } from 'node:test';
import { LoginRejectedError, UoClient } from '@uojs/client';
import { startTestServer, type TestServer } from './support/client.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

const E = 2,
  S = 4;

/** The headless client against a real server on the test map (see support/terrain.ts). */
describe('headless client against the server', () => {
  let ts: TestServer;
  let uoDataDir: string;
  const clients: UoClient[] = [];

  const connect = (): UoClient => {
    const client = new UoClient({ port: ts.port });
    clients.push(client);
    return client;
  };
  const join = async (account: string, name: string): Promise<UoClient> => {
    const client = connect();
    await client.login(account, 'secret');
    await client.createCharacter({ name });
    return client;
  };

  before(async () => {
    uoDataDir = await writeClientData();
    ts = await startTestServer({ uoDataDir, maps: TEST_MAPS, startCities: TEST_CITIES });
  });

  after(async () => {
    for (const client of clients) client.disconnect();
    await ts.stop();
    await rm(uoDataDir, { recursive: true, force: true });
  });

  test('logs in, creates a character and enters the world', async () => {
    const client = connect();
    await client.login('carol', 'secret');
    assert.deepEqual(client.shards, [{ index: 0, name: 'UOJS' }]);
    assert.deepEqual(client.characters, [null, null, null, null, null]);
    assert.deepEqual(
      client.cities.map((c) => c.city),
      ['Near', 'Far'],
    );

    await client.createCharacter({ name: 'Carol', female: true });
    assert.equal(client.inWorld, true);
    assert.equal(client.player?.name, 'Carol');
    assert.equal(client.player?.body, 401);
    assert.deepEqual(client.position, { x: 10, y: 10, z: 0, direction: S });
    assert.deepEqual(client.journal, ['Welcome to UOJS, Carol.']);
    assert.ok((await client.ping()) >= 0);
  });

  test('a wrong password is reported as a rejected login', async () => {
    await assert.rejects(connect().login('carol', 'wrong'), (error: unknown) => {
      assert.ok(error instanceof LoginRejectedError);
      assert.equal(error.reason, 3);
      return true;
    });
  });

  test('walks until blocked, is put back, and can carry on', async () => {
    const client = await join('dave', 'Dave');
    // (11,10) is open and (12,10) is a wall, so the second step east is denied.
    assert.equal(await client.walk([E, E]), 1);
    assert.deepEqual(client.position, { x: 11, y: 10, z: 0, direction: E });
    assert.equal(client.walker.stats.denied, 1);

    assert.equal(await client.walk([S, S]), 2);
    assert.deepEqual(client.walker.confirmed, { x: 11, y: 12, z: 0 });
    assert.equal(client.walker.stats.resyncs, 0);
  });

  test('running at full speed is never denied or resynced, and takes the legal time', async () => {
    const client = await join('erin', 'Erin');
    const started = Date.now();
    assert.equal(await client.walk([S, S, S, S, S, S, S, S], true), 8);
    const elapsed = Date.now() - started;

    assert.deepEqual(client.walker.confirmed, { x: 10, y: 18, z: 0 });
    assert.deepEqual([client.walker.stats.denied, client.walker.stats.resyncs], [0, 0]);
    // Eight running steps cannot be confirmed faster than seven step delays, less the server's slack.
    assert.ok(elapsed >= 7 * 200 - 150, `8 steps confirmed in ${elapsed} ms`);
  });

  test('players see each other arrive, move and leave', async () => {
    const watcher = await join('fred', 'Fred');
    const mover = await join('gina', 'Gina');
    const moverSerial = mover.player?.serial ?? -1;
    const watcherSerial = watcher.player?.serial ?? -1;

    await watcher.until(() => watcher.mobiles.has(moverSerial), 'the other player to appear');
    assert.ok(mover.mobiles.has(watcherSerial));

    assert.equal(await mover.walk([E]), 1);
    await watcher.until(
      () => watcher.mobiles.get(moverSerial)?.x === 11,
      'the other player to move',
    );
    assert.equal(watcher.mobiles.get(moverSerial)?.direction, E);

    mover.disconnect();
    await watcher.until(() => !watcher.mobiles.has(moverSerial), 'the other player to leave');
  });

  test('a character is where it was left on the next login', async () => {
    const first = await join('hana', 'Hana');
    assert.equal(await first.walk([S, S]), 2);
    first.disconnect();

    const second = connect();
    await second.login('hana', 'secret');
    assert.deepEqual(second.characters, ['Hana', null, null, null, null]);
    await second.playCharacter(0);
    assert.deepEqual(second.position, { x: 10, y: 12, z: 2, direction: S });
  });

  test('the resync request returns the server position', async () => {
    const client = await join('ivan', 'Ivan');
    await client.walk([E]);
    await client.resync();
    assert.deepEqual(client.position, { x: 11, y: 10, z: 0, direction: E });
    assert.equal(await client.walk([S]), 1);
  });
});
