import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { PacketWriter, clientVersion } from '@uojs/protocol';
import {
  GameCipher,
  LoginCipher,
  clientKeys,
  detectClient,
  type ClientCrypt,
} from '../src/network/crypto/client-crypt.ts';
import {
  TestClient,
  accountLogin,
  bareSeed,
  gameLogin,
  seedPacket,
  startTestServer,
  type TestServer,
} from './support/client.ts';

/** The seed seedPacket() sends: 127.0.0.1, as a client gives its own address. */
const SEED = 0x7f000001;

describe("the official client's encryption", () => {
  test('which kind a client version has, and its keys', () => {
    const kinds: [number, number, number, number, ClientCrypt][] = [
      [1, 25, 30, 0, 'old'],
      [1, 25, 36, 0, '1.25.36'],
      [1, 26, 4, 0, 'blowfish'],
      [2, 0, 0, 0, 'blowfish'],
      [2, 0, 2, 0, '2.0.3'],
      [2, 0, 3, 0, '2.0.3'],
      [2, 0, 3, 1, 'twofish'],
      [4, 0, 11, 3, 'twofish'],
      [7, 0, 112, 75, 'twofish'],
    ];
    for (const [a, b, c, d, kind] of kinds)
      assert.equal(clientKeys(clientVersion(a, b, c, d)).crypt, kind, `${a}.${b}.${c}.${d}`);
    // 2.0.0x has keys of its own.
    assert.deepEqual(
      clientKeys(clientVersion(2, 0, 0, 0x78)).keys,
      [0x2d13a5fc, 0x2d13a5fd, 0xa39d527f],
    );
    // The first key is always the second less one; the keys differ from version to version.
    const k = clientKeys(clientVersion(7, 0, 15, 1)).keys;
    assert.equal(k[0], (k[1] - 1) >>> 0);
    assert.notDeepEqual(k, clientKeys(clientVersion(7, 0, 16, 1)).keys);
  });

  test("a login encrypted by any version's keys is told, and taken off, with or without the version said", () => {
    const login = accountLogin('rowan', 'oak-and-ash');
    for (const [a, b, c] of [
      [1, 25, 30],
      [1, 25, 36],
      [1, 26, 4],
      [2, 0, 2],
      [4, 0, 11],
      [7, 0, 112],
    ] as const) {
      const version = clientVersion(a, b, c, 0);
      const sent = new LoginCipher(SEED, clientKeys(version)).clientEncrypt(login);
      assert.notDeepEqual(sent, login);
      for (const said of [version, undefined]) {
        const found = detectClient(SEED, said, sent);
        assert.ok(found && found.encrypted, `${a}.${b}.${c}, ${said ? 'said' : 'not said'}`);
        assert.deepEqual(found.cipher.decrypt(sent), login, `${a}.${b}.${c}`);
      }
    }
    // Plain, it is plain; garbage is nothing a client sends; too little waits.
    assert.deepEqual(detectClient(SEED, undefined, login), { encrypted: false });
    assert.equal(detectClient(SEED, undefined, Buffer.alloc(62, 0x33)), null);
    assert.equal(detectClient(SEED, undefined, login.subarray(0, 20)), undefined);
  });

  test("bytes made to pass the stream's first byte are still nothing, and cheaply so", () => {
    // The first byte of every version's stream is the seed's alone: anyone may make it 0x80.
    const first = new LoginCipher(SEED, clientKeys(clientVersion(4, 0, 11, 0))).clientEncrypt(
      Buffer.from([0x80]),
    )[0]!;
    detectClient(SEED, undefined, Buffer.alloc(62, 0x44)); // the versions' keys, worked out once
    const started = performance.now();
    for (let fill = 0; fill < 20; fill++) {
      const junk = Buffer.alloc(62, fill * 13);
      junk[0] = first;
      assert.equal(detectClient(SEED, undefined, junk), null);
    }
    // Each version is dropped at the first byte of a name it cannot be: tens of ms a try before, about one now.
    assert.ok(performance.now() - started < 400, `${performance.now() - started} ms for 20`);
  });

  test("a game login encrypted with the seed is told by each game cipher, and the stream holds across Blowfish's table changes", () => {
    const key = 0x1234abcd;
    const login = gameLogin(key, 'rowan', 'oak-and-ash');
    for (const crypt of ['twofish', 'blowfish', '2.0.3'] as const) {
      const client = new GameCipher(key, crypt);
      const sent = client.clientEncrypt(login);
      const found = detectClient(key, undefined, sent);
      assert.ok(found && found.encrypted, crypt);
      assert.equal(found.crypt, crypt);
      assert.deepEqual(found.cipher.decrypt(sent), login, crypt);
      // Far past 21036 bytes, where the Blowfish stream moves to its next key: the server keeps up with the client.
      const long = Buffer.alloc(70_000, 0).map((_, i) => (i * 7) & 0xff);
      assert.deepEqual(
        found.cipher.decrypt(client.clientEncrypt(Buffer.from(long))),
        Buffer.from(long),
      );
    }
    // The replies of a 2.0.4 client and later are encrypted, and taken off by the client.
    const server = new GameCipher(key, 'twofish');
    const client = new GameCipher(key, 'twofish');
    const reply = Buffer.from('a reply of the server');
    const sent = server.encrypt(reply);
    assert.notDeepEqual(sent, reply);
    assert.deepEqual(client.clientDecrypt(sent), reply);
    // Before, they are plain.
    assert.deepEqual(new GameCipher(key, 'blowfish').encrypt(reply), reply);
  });
});

describe('an encrypted client logging in and playing', () => {
  let ts: TestServer;

  before(async () => {
    ts = await startTestServer();
  });
  after(() => ts.stop());

  /** Logs in at the login port as an official client of a version, its encryption on, and goes to the game. */
  async function play(version: ReturnType<typeof clientVersion> | undefined): Promise<TestClient> {
    const keys = clientKeys(version ?? clientVersion(4, 0, 11, 0));
    const loginCrypt = new LoginCipher(SEED, keys);
    const login = await TestClient.open(ts.port, false, {
      send: (data) => loginCrypt.clientEncrypt(data),
      receive: (data) => data,
    });
    // A client from 6.0.5 says its version with its seed; one before sends a bare seed.
    login.send(version ? seedPacket() : bareSeed(SEED));
    login.sendEncrypted(accountLogin('rowan', 'oak-and-ash'));
    await login.expect(0xa8);
    login.sendEncrypted(new PacketWriter(0xa0, 3).u16(0).finish());
    const relay = (await login.expect(0x8c)).reader;
    relay.skip(6);
    const key = relay.u32();
    login.close();

    const gameCrypt = new GameCipher(key, keys.crypt === 'twofish' ? 'twofish' : 'blowfish');
    const game = await TestClient.open(ts.port, true, {
      send: (data) => gameCrypt.clientEncrypt(data),
      receive: (data) => gameCrypt.clientDecrypt(data),
    });
    game.send(bareSeed(key));
    game.sendEncrypted(gameLogin(key, 'rowan', 'oak-and-ash'));
    return game;
  }

  test('an error at the game port once listening (no file handles left, say) is lived with', async () => {
    // With nothing listening for it, an 'error' event ends the whole process.
    (ts.server as unknown as { server: import('node:net').Server }).server.emit(
      'error',
      Object.assign(new Error('accept EMFILE'), { code: 'EMFILE' }),
    );
    const game = await play(clientVersion(7, 0, 95, 0));
    await game.expect(0xb9);
    game.close();
  });

  test('a client that says its version (from 6.0.5) logs in and is shown its characters', async () => {
    // seedPacket says 7.0.95.0.
    const game = await play(clientVersion(7, 0, 95, 0));
    await game.expect(0xb9);
    await game.expect(0xa9);
    game.close();
  });

  test('a client of before 6.0.5, which says no version, is found by its keys, and taken to be that version', async () => {
    const game = await play(undefined);
    // Found to be 4.0.11 by its keys: sent the features in the three bytes of its time.
    game.lengths[0xb9] = 3;
    await game.expect(0xb9);
    await game.expect(0xa9);
    game.close();
  });

  test('a shard that requires encryption turns away a client without it, as a problem of communication', async () => {
    ts.server.ctx.config.requireClientEncryption = true;
    try {
      const plain = await TestClient.open(ts.port, false);
      plain.send(seedPacket());
      plain.send(accountLogin('rowan', 'oak-and-ash'));
      assert.equal((await plain.expect(0x82)).reader.u8(), 4);
      plain.close();
      // An encrypted one still comes in.
      const game = await play(clientVersion(7, 0, 95, 0));
      await game.expect(0xb9);
      game.close();
    } finally {
      ts.server.ctx.config.requireClientEncryption = false;
    }
  });
});
