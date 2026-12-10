import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { connect, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defaultConfig, type Config } from '../../src/config.ts';
import { HuffmanDecoder } from '@uojs/protocol';
import { PacketReader } from '@uojs/protocol';
import { PacketWriter } from '@uojs/protocol';
import { UoServer } from '../../src/server.ts';

/** Server-to-client packet lengths used in the tests; 0 is variable. */
/** Packets the server may send at any moment of its own accord, passed over by `expect` when another is awaited. */
const BACKGROUND = new Set([0x4f]);

const SERVER_LENGTHS: Record<number, number> = {
  0x11: 0,
  0x1b: 37,
  0x1c: 0,
  0x1d: 5,
  0x20: 19,
  0x21: 8,
  0x22: 3,
  0x3a: 0,
  0x4e: 6,
  0x4f: 2,
  0x55: 1,
  0x5b: 4,
  0x65: 4,
  0x72: 5,
  0x73: 2,
  0x77: 17,
  0x78: 0,
  0x82: 2,
  0x86: 0,
  0x8c: 11,
  0xa8: 0,
  0xa9: 0,
  0xb0: 0,
  0xb9: 5,
  0xbc: 3,
  0xbf: 0,
  0xc8: 2,
  0xd1: 2,
  0xdd: 0,
};

/** A scripted stand-in for the game client. */
export class TestClient {
  private buffer: Buffer = Buffer.alloc(0);
  private wake: (() => void) | undefined;
  private ended = false;

  private readonly socket: Socket;
  private readonly decoder: HuffmanDecoder | undefined;
  /** Lengths of packets as an older client is sent them, over those of a current one. */
  lengths: Record<number, number> = {};
  /** What the client does to what it sends and is sent: the official client's encryption, for the tests of it. */
  private readonly crypt: { send(data: Buffer): Buffer; receive(data: Buffer): Buffer } | undefined;

  private constructor(
    socket: Socket,
    decoder: HuffmanDecoder | undefined,
    crypt?: { send(data: Buffer): Buffer; receive(data: Buffer): Buffer },
  ) {
    this.socket = socket;
    this.decoder = decoder;
    this.crypt = crypt;
    socket.on('data', (raw: Buffer) => {
      const chunk = this.crypt ? this.crypt.receive(raw) : raw;
      this.buffer = Buffer.concat([this.buffer, this.decoder ? this.decoder.decode(chunk) : chunk]);
      this.wake?.();
    });
    socket.on('close', () => {
      this.ended = true;
      this.wake?.();
    });
    socket.on('error', () => undefined);
  }

  static open(
    port: number,
    compressed: boolean,
    crypt?: { send(data: Buffer): Buffer; receive(data: Buffer): Buffer },
  ): Promise<TestClient> {
    return new Promise((resolve, reject) => {
      const socket = connect(port, '127.0.0.1');
      socket.once('error', reject);
      socket.once('connect', () =>
        resolve(new TestClient(socket, compressed ? new HuffmanDecoder() : undefined, crypt)),
      );
    });
  }

  send(data: Buffer): void {
    this.socket.write(data);
  }

  /** Sends as the official client does with its encryption on: through it. */
  sendEncrypted(data: Buffer): void {
    this.socket.write(this.crypt ? this.crypt.send(data) : data);
  }

  close(): void {
    this.socket.destroy();
  }

  private framed(): Buffer | undefined {
    if (this.buffer.length === 0) return undefined;
    const id = this.buffer.readUInt8(0);
    let length = this.lengths[id] ?? SERVER_LENGTHS[id];
    assert.notEqual(length, undefined, `unexpected packet 0x${id.toString(16)}`);
    if (length === 0) {
      if (this.buffer.length < 3) return undefined;
      length = this.buffer.readUInt16BE(1);
    }
    if (length === undefined || this.buffer.length < length) return undefined;
    const packet = this.buffer.subarray(0, length);
    this.buffer = this.buffer.subarray(length);
    return packet;
  }

  private wait(): Promise<void> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timed out waiting for the server')), 3000);
      this.wake = () => {
        clearTimeout(timer);
        this.wake = undefined;
        resolve();
      };
    });
  }

  /**
   * Next packet, which must have this id. The reader starts after the id (and length, if variable).
   * A change of the world's light (0x4F) is passed over when something else is awaited: the day's
   * cycle runs on the real clock, and sends it whenever the hour turns, mid-test or not.
   */
  async expect(id: number): Promise<{ packet: Buffer; reader: PacketReader }> {
    for (;;) {
      const packet = this.framed();
      if (packet) {
        const got = packet.readUInt8(0);
        if (got !== id && BACKGROUND.has(got)) continue;
        assert.equal(got, id, `expected 0x${id.toString(16)}, got 0x${got.toString(16)}`);
        return {
          packet,
          reader: new PacketReader(packet, (this.lengths[id] ?? SERVER_LENGTHS[id]) === 0 ? 3 : 1),
        };
      }
      assert.equal(this.ended, false, `connection closed while waiting for 0x${id.toString(16)}`);
      await this.wait();
    }
  }

  async expectClosed(): Promise<void> {
    while (!this.ended) await this.wait();
  }
}

export const seedPacket = (): Buffer =>
  new PacketWriter(0xef, 21).u32(0x7f000001).u32(7).u32(0).u32(95).u32(0).finish();

export const accountLogin = (user: string, password: string): Buffer =>
  new PacketWriter(0x80, 62).ascii(user, 30).ascii(password, 30).finish();

export const gameLogin = (key: number, user: string, password: string): Buffer =>
  new PacketWriter(0x91, 65).u32(key).ascii(user, 30).ascii(password, 30).finish();

export const bareSeed = (key: number): Buffer => {
  const seed = Buffer.alloc(4);
  seed.writeUInt32BE(key);
  return seed;
};

export function createCharacter(name: string, cityIndex: number): Buffer {
  const w = new PacketWriter(0xf8, 106);
  w.u32(0xedededed)
    .u32(0xffffffff)
    .u8(0)
    .ascii(name, 30)
    .fill(2 + 4 + 8 + 1 + 15);
  w.u8(3); // human female
  w.u8(45).u8(35).u8(10).fill(8).u16(0x83ea).fill(9).u8(cityIndex);
  return w.finish();
}

export const playCharacter = (slot: number): Buffer =>
  new PacketWriter(0x5d, 73)
    .u32(0xedededed)
    .fill(30 + 2 + 4 + 4 + 4 + 16)
    .u32(slot)
    .finish();

export const moveRequest = (direction: number, sequence: number): Buffer =>
  new PacketWriter(0x02, 7).u8(direction).u8(sequence).finish();

export interface TestServer {
  server: UoServer;
  port: number;
  stop(): Promise<void>;
}

/**
 * Starts a server on a free port with a world of its own. Characters leave the
 * world the moment their connection closes, as the tests of other things
 * expect, unless `linger` keeps the game's own rule (game/world/logout.ts).
 */
export async function startTestServer(
  overrides: Partial<Config> = {},
  options: { linger?: boolean } = {},
): Promise<TestServer> {
  const dataDir = await mkdtemp(join(tmpdir(), 'uojs-test-'));
  const logLevel = process.env['UOJS_TEST_LOG'] === 'debug' ? 'debug' : 'silent';
  // Failed logins are not slowed down unless a test asks: every test client comes from the one address.
  const server = await UoServer.create({
    ...defaultConfig,
    port: 0,
    dataDir,
    logLevel,
    throttleFailedLogins: false,
    ...overrides,
  });
  if (!options.linger) server.ctx.scripts.setSetting('system:logout', 'lingerMinutes', 0);
  const port = await server.listen();
  return {
    server,
    port,
    stop: async () => {
      await server.stop();
      await rm(dataDir, { recursive: true, force: true });
    },
  };
}

/** Runs the login server half and returns the key for the game server. */
export async function loginForKey(port: number, user: string, password: string): Promise<number> {
  const login = await TestClient.open(port, false);
  login.send(seedPacket());
  login.send(accountLogin(user, password));
  await login.expect(0xa8);
  login.send(new PacketWriter(0xa0, 3).u16(0).finish());
  const relay = (await login.expect(0x8c)).reader;
  relay.skip(6);
  const key = relay.u32();
  login.close();
  return key;
}

/** Logs in through to the character list, which is left unread for the caller. */
export async function openGame(port: number, user: string, password: string): Promise<TestClient> {
  const key = await loginForKey(port, user, password);
  const game = await TestClient.open(port, true);
  game.send(bareSeed(key));
  game.send(gameLogin(key, user, password));
  await game.expect(0xb9);
  return game;
}

/** Reads the packets sent on entering the world and returns the player's serial. */
export async function readWorldEntry(game: TestClient): Promise<number> {
  const serial = (await game.expect(0x1b)).reader.u32();
  for (const id of [
    0xbf, 0xbf, 0xbc, 0xb9, 0x20, 0x4f, 0x4e, 0x78, 0x11, 0x72, 0x55, 0x5b, 0xbf, 0x3a, 0x1c,
  ])
    await game.expect(id);
  return serial;
}

/** Creates an account with one character and enters the world with it. */
export async function joinWorld(
  port: number,
  user: string,
  cityIndex: number,
): Promise<{ game: TestClient; serial: number }> {
  const game = await openGame(port, user, 'secret');
  await game.expect(0xa9);
  game.send(createCharacter(`${user[0]?.toUpperCase() ?? 'X'}${user.slice(1)}`, cityIndex));
  return { game, serial: await readWorldEntry(game) };
}
