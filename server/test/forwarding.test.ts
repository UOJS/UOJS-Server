import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { connect, createServer, type AddressInfo } from 'node:net';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { PacketWriter, clientVersion } from '@uojs/protocol';
import { defaultConfig } from '../src/config.ts';
import { createLogger } from '../src/log.ts';
import { defaultLoginConfig } from '../src/login/config.ts';
import { Forwarder, forwardHeader, readForwardHeader } from '../src/login/forwarding.ts';
import { LoginService } from '../src/login/login-service.ts';
import { GameCipher, LoginCipher, clientKeys } from '../src/network/crypto/client-crypt.ts';
import { UoServer } from '../src/server.ts';
import { TestClient, accountLogin, bareSeed, gameLogin, seedPacket } from './support/client.ts';

const SECRET = 'the-shards-secret-phrase';

async function until(what: string, test: () => boolean): Promise<void> {
  for (let i = 0; i < 600; i++) {
    if (test()) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.fail(`timed out waiting: ${what}`);
}

describe("the forwarding header: the player's address, signed", () => {
  test('is read back with the secret, and refused without it, altered or stale', () => {
    const header = forwardHeader('203.0.113.9', SECRET);
    const after = Buffer.concat([header, Buffer.from([1, 2, 3, 4])]);
    const read = readForwardHeader(after, SECRET);
    assert.ok(typeof read === 'object' && 'address' in read);
    assert.equal(read.address, '203.0.113.9');
    assert.deepEqual([...read.rest], [1, 2, 3, 4]);
    assert.deepEqual(readForwardHeader(after, 'another-secret-entirely'), {
      refused: 'a forwarded login not signed with the secret',
    });
    const altered = Buffer.from(after);
    altered.writeUInt8(altered.readUInt8(12) ^ 0x01, 12);
    assert.ok('refused' in (readForwardHeader(altered, SECRET) as object));
    const stale = forwardHeader('203.0.113.9', SECRET, Date.now() - 5 * 60_000);
    assert.ok('refused' in (readForwardHeader(stale, SECRET) as object));
    // A seed is not a header; part of a header waits for the rest.
    assert.equal(readForwardHeader(bareSeed(0x12345678), SECRET), 'none');
    assert.equal(readForwardHeader(header.subarray(0, 5), SECRET), undefined);
  });
});

describe('a game login come back to the login port is passed to its shard', () => {
  const folders: string[] = [];
  let service: LoginService;
  let shard: UoServer;
  let forwarder: Forwarder;
  let loginPort: number;
  let serviceStopped = false;

  const login = async (name: string, encrypted = false): Promise<number> => {
    const crypt = encrypted
      ? new LoginCipher(0x7f000001, clientKeys(clientVersion(7, 0, 95, 0)))
      : undefined;
    const client = await TestClient.open(
      loginPort,
      false,
      crypt && { send: (d) => crypt.clientEncrypt(d), receive: (d) => d },
    );
    client.send(seedPacket());
    client.sendEncrypted(accountLogin(name, 'secret'));
    await client.expect(0xa8);
    client.sendEncrypted(new PacketWriter(0xa0, 3).u16(0).finish());
    const relay = (await client.expect(0x8c)).reader;
    relay.skip(6);
    const key = relay.u32();
    client.close();
    return key;
  };

  before(async () => {
    const make = async () => {
      const dir = await mkdtemp(join(tmpdir(), 'uojs-forwarding-'));
      folders.push(dir);
      return dir;
    };
    // The forwarder kept outside the service, as login/main.ts keeps it, so it outlives a restart.
    forwarder = new Forwarder(createLogger('silent'));
    service = new LoginService(
      {
        ...defaultLoginConfig,
        port: 0,
        servicePort: 0,
        secret: SECRET,
        dataDir: await make(),
        logLevel: 'silent',
        backupIntervalMinutes: 0,
      },
      { forwarder },
    );
    ({ login: loginPort } = await service.listen());
    shard = await UoServer.create({
      ...defaultConfig,
      serverName: 'Haven',
      port: 0,
      dataDir: await make(),
      logLevel: 'silent',
      throttleFailedLogins: false,
      loginService: `http://127.0.0.1:${service.ports.service}`,
      loginServiceSecret: SECRET,
    });
    shard.ctx.scripts.setSetting('system:logout', 'lingerMinutes', 0);
    await shard.listen();
    await until('the shard joins', () => service.directory.shardList().length === 1);
  });

  after(async () => {
    forwarder.closeAll();
    await shard?.stop();
    if (!serviceStopped) await service?.stop();
    for (const dir of folders) await rm(dir, { recursive: true, force: true });
  });

  test('plain: the client comes back to the login port and plays on the shard', async () => {
    const key = await login('fennel');
    const game = await TestClient.open(loginPort, true);
    game.send(bareSeed(key));
    game.send(gameLogin(key, 'fennel', 'secret'));
    await game.expect(0xb9);
    await game.expect(0xa9);
    assert.equal(forwarder.count, 1);
    game.close();
    await until('the pipe closes with the client', () => forwarder.count === 0);
  });

  test('a key is passed on once: a second connection with it is turned away, not forwarded', async () => {
    const key = await login('yarrow');
    const first = await TestClient.open(loginPort, true);
    first.send(bareSeed(key));
    first.send(gameLogin(key, 'yarrow', 'secret'));
    await first.expect(0xb9);
    // Turned away by the login port itself, whose answers are not compressed as a shard's are.
    const again = await TestClient.open(loginPort, false);
    again.send(bareSeed(key));
    again.send(gameLogin(key, 'yarrow', 'secret'));
    await again.expect(0x82);
    assert.equal(forwarder.count, 1, 'only the first is a pipe to the shard');
    again.close();
    first.close();
    await until('the pipe closes with the client', () => forwarder.count === 0);
  });

  test('encrypted: passed on as it came, and decrypted by the shard', async () => {
    const key = await login('sorrel', true);
    const crypt = new GameCipher(key, 'twofish');
    const game = await TestClient.open(loginPort, true, {
      send: (d) => crypt.clientEncrypt(d),
      receive: (d) => crypt.clientDecrypt(d),
    });
    game.send(bareSeed(key));
    game.sendEncrypted(gameLogin(key, 'sorrel', 'secret'));
    await game.expect(0xb9);
    await game.expect(0xa9);
    game.close();
  });

  test("the shard takes the player's address from the header, and refuses one not signed with its secret", async () => {
    const key = await login('yarrow');
    // As the service sends it, from a player elsewhere.
    const game = await TestClient.open(shard.ctx.listenPort, true);
    game.send(Buffer.concat([forwardHeader('198.51.100.20', SECRET), bareSeed(key)]));
    game.send(gameLogin(key, 'yarrow', 'secret'));
    await game.expect(0xb9);
    assert.equal(shard.ctx.sessions.get('yarrow')?.remoteAddress, '198.51.100.20');
    game.close();

    const forged = await TestClient.open(shard.ctx.listenPort, true);
    forged.send(
      Buffer.concat([forwardHeader('198.51.100.20', 'not-the-secret-at-all'), bareSeed(1)]),
    );
    await forged.expectClosed();
  });

  test('a player passing through plays on while the service restarts', async () => {
    const key = await login('tansy');
    const game = await TestClient.open(loginPort, true);
    game.send(bareSeed(key));
    game.send(gameLogin(key, 'tansy', 'secret'));
    await game.expect(0xb9);
    await game.expect(0xa9);
    // The service stops, as it does restarting in its process; the forwarder, kept outside it, does not.
    await service.stop();
    serviceStopped = true;
    assert.equal(forwarder.count, 1);
    // Still through to the shard: a ping comes back.
    game.send(new PacketWriter(0x73, 2).u8(7).finish());
    assert.equal((await game.expect(0x73)).reader.u8(), 7);
    game.close();
  });
});

describe('a shard that ends a forwarded connection', () => {
  test('has what it sent last reach the player, though it was still waiting to go', async (t) => {
    const total = 8 * 1024;
    // A shard that sends a little and ends the connection at once, as a kick does.
    const shard = createServer((socket) => {
      socket.on('error', () => undefined);
      socket.end(Buffer.alloc(total, 7));
    });
    const forwarder = new Forwarder(createLogger('silent'));
    const front = createServer((socket) => {
      socket.on('error', () => undefined);
      // What is written to the player is held back, so it is still waiting when the shard goes.
      socket.cork();
      forwarder.forward(
        socket,
        Buffer.alloc(0),
        { name: 'test', address: '127.0.0.1', port: (shard.address() as AddressInfo).port },
        '127.0.0.1',
        SECRET,
      );
    });
    t.after(() => {
      forwarder.closeAll();
      front.close();
      shard.close();
    });
    await Promise.all(
      [shard, front].map(
        (one) => new Promise<void>((resolve) => one.listen(0, '127.0.0.1', resolve)),
      ),
    );
    const player = connect((front.address() as AddressInfo).port, '127.0.0.1');
    t.after(() => player.destroy());
    let got = 0;
    player.on('data', (chunk: Buffer) => void (got += chunk.length));
    await new Promise<void>((resolve, reject) => {
      player.on('error', reject);
      player.on('close', () => resolve());
    });
    assert.equal(got, total, 'every byte the shard sent arrived');
  });

  test('is let go of once the player closes, though they sent more after the shard went', async (t) => {
    // A shard that ends the connection a moment after the player arrives.
    const shard = createServer((socket) => {
      socket.on('error', () => undefined);
      setTimeout(() => socket.end(), 50);
    });
    const forwarder = new Forwarder(createLogger('silent'));
    const front = createServer((socket) => {
      socket.on('error', () => undefined);
      forwarder.forward(
        socket,
        Buffer.alloc(0),
        { name: 'test', address: '127.0.0.1', port: (shard.address() as AddressInfo).port },
        '127.0.0.1',
        SECRET,
      );
    });
    t.after(() => {
      forwarder.closeAll();
      front.close();
      shard.close();
    });
    await Promise.all(
      [shard, front].map(
        (one) => new Promise<void>((resolve) => one.listen(0, '127.0.0.1', resolve)),
      ),
    );
    const player = connect({
      port: (front.address() as AddressInfo).port,
      host: '127.0.0.1',
      allowHalfOpen: true,
    });
    player.on('error', () => undefined);
    // The forwarder ends the player's side once the shard has ended theirs.
    const ended = new Promise<void>((resolve) => player.once('end', () => resolve()));
    player.resume();
    t.after(() => player.destroy());
    await until('the player is passed through', () => forwarder.count === 1);
    await ended;
    // A last packet, then the player closes their side.
    player.end(Buffer.from([0x73, 1, 2, 3]));
    const closedAt = performance.now();
    await until('the forwarder lets the player go', () => forwarder.count === 0);
    assert.ok(performance.now() - closedAt < 5_000, 'at once, not after the drain limit');
  });

  test('lets go of a player who stops taking what the shard sends', async (t) => {
    // A shard that keeps sending and never ends the connection itself.
    const shard = createServer((socket) => {
      socket.on('error', () => undefined);
      const more = (): void => {
        while (socket.write(Buffer.alloc(64 * 1024, 7)));
      };
      socket.on('drain', more);
      more();
    });
    const forwarder = new Forwarder(createLogger('silent'), { stallMs: 300 });
    const front = createServer((socket) => {
      socket.on('error', () => undefined);
      forwarder.forward(
        socket,
        Buffer.alloc(0),
        { name: 'test', address: '127.0.0.1', port: (shard.address() as AddressInfo).port },
        '127.0.0.1',
        SECRET,
      );
    });
    t.after(() => {
      forwarder.closeAll();
      front.close();
      shard.close();
    });
    await Promise.all(
      [shard, front].map(
        (one) => new Promise<void>((resolve) => one.listen(0, '127.0.0.1', resolve)),
      ),
    );
    const player = connect((front.address() as AddressInfo).port, '127.0.0.1');
    player.on('error', () => undefined);
    t.after(() => player.destroy());
    // The player reads nothing at all.
    player.pause();
    await until('the player is passed through', () => forwarder.count === 1);
    await until('the forwarder lets the player go', () => forwarder.count === 0);
  });
});
