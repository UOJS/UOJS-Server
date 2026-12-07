import { createServer, type AddressInfo, type Server, type Socket } from 'node:net';
import { PacketReader, formatVersion, type ClientVersion } from '@uojs/protocol';
import { LoginRejectReason } from '../accounts/account-store.ts';
import { plainAddress } from '../accounts/security.ts';
import type { Logger } from '../log.ts';
import { ProtocolError, framePacket, readSeed } from '../network/framing.ts';
import { incomingPacketLength } from '../network/packet-lengths.ts';
import type { Cipher } from '../network/cipher.ts';
import { settleEncryption } from '../network/crypto/client-crypt.ts';
import { connectToGameServer, loginRejected, serverList } from '../network/outgoing/login.ts';
import type { LoginDirectory } from './directory.ts';
import type { Forwarder } from './forwarding.ts';
import type { ShardListing } from './protocol.ts';

const IDLE_MS = 60_000;
const MOST_BUFFERED = 0x10000;

/**
 * Where players' clients log in when there is a login service: the account
 * login (0x80), the shard list (0xA8) of the shards running, and the shard
 * picked (0xA0), which sends the client on to that shard with a key (0x8C).
 * Nothing after that is the service's.
 */
export class LoginListener {
  private readonly server: Server;
  private readonly open = new Set<LoginConnection>();
  /** Connections passed on to a shard and still open, by the player's address: counted as theirs still. */
  private readonly forwarded = new Map<string, number>();
  readonly directory: LoginDirectory;
  readonly log: Logger;
  /** Where game logins come back to the login port are passed to their shard. */
  readonly forwarder: Forwarder;

  constructor(directory: LoginDirectory, log: Logger, forwarder: Forwarder) {
    this.directory = directory;
    this.log = log;
    this.forwarder = forwarder;
    this.server = createServer((socket) => this.accept(socket));
  }

  /** A connection from `address` passed on to a shard: counted against it until it closes. */
  countForwarded(address: string, socket: Socket): void {
    const plain = plainAddress(address);
    this.forwarded.set(plain, (this.forwarded.get(plain) ?? 0) + 1);
    socket.once('close', () => {
      const left = (this.forwarded.get(plain) ?? 1) - 1;
      if (left > 0) this.forwarded.set(plain, left);
      else this.forwarded.delete(plain);
    });
  }

  listen(host: string, port: number): Promise<number> {
    return new Promise((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(port, host, () => {
        this.server.off('error', reject);
        // From now on an error (out of file handles, say, as a connection is taken) is said and lived with:
        // with nothing listening for it, it would end the whole process, and every player with it.
        this.server.on('error', (error) => this.log.warn(`login port: ${error.message}`));
        resolve((this.server.address() as AddressInfo).port);
      });
    });
  }

  /**
   * Stops listening, and closes the logins under way. The port is free at once; what is not waited for is the
   * players forwarded to their shards, whose connections it accepted and the forwarder keeps (login/forwarding.ts).
   */
  stop(): Promise<void> {
    for (const conn of [...this.open]) conn.close();
    this.server.close();
    return Promise.resolve();
  }

  private accept(socket: Socket): void {
    const address = socket.remoteAddress ?? 'unknown';
    const fromThere =
      [...this.open].filter((one) => plainAddress(one.address) === plainAddress(address)).length +
      (this.forwarded.get(plainAddress(address)) ?? 0);
    const refused = this.directory.security.refuseConnection(address, fromThere);
    if (refused) {
      this.log.info(
        `${address}: ${refused === 'firewall' ? 'firewall blocked connection attempt' : 'past the limit of connections from one address'}`,
      );
      socket.destroy();
      return;
    }
    const conn = new LoginConnection(socket, this, () => this.open.delete(conn));
    this.open.add(conn);
  }
}

class LoginConnection {
  readonly address: string;
  private readonly socket: Socket;
  private readonly listener: LoginListener;
  private readonly onClosed: () => void;
  private state: 'seed' | 'preauth' | 'login' | 'selected' = 'seed';
  private version: ClientVersion | undefined;
  private seed = 0;
  /** The client's encryption, once its first packet has told it. */
  private cipher: Cipher | undefined;
  private input: Buffer = Buffer.alloc(0);
  /** Everything the client has sent, as it came, until its first packet is known: passed on as it is, if it is a game login. */
  private raw: Buffer | undefined = Buffer.alloc(0);
  private pumping = false;
  private closed = false;
  private username = '';
  private shards: ShardListing[] = [];

  constructor(socket: Socket, listener: LoginListener, onClosed: () => void) {
    this.socket = socket;
    this.listener = listener;
    this.onClosed = onClosed;
    this.address = socket.remoteAddress ?? 'unknown';
    socket.setNoDelay(true);
    socket.setTimeout(IDLE_MS, () => this.close());
    socket.on('data', (chunk: Buffer) => this.receive(chunk));
    socket.on('error', (err) => listener.log.debug(`${this} socket error: ${err.message}`));
    socket.on('close', () => this.close());
  }

  toString(): string {
    return `[${this.address}${this.username ? ` ${this.username}` : ''}]`;
  }

  close(): void {
    if (!this.closed) {
      this.closed = true;
      this.onClosed();
    }
    if (!this.socket.destroyed) this.socket.destroy();
  }

  private send(packet: Buffer): void {
    if (!this.closed) this.socket.write(packet);
  }

  private refuse(reason: number): void {
    this.send(loginRejected(reason));
    this.closed = true;
    this.onClosed();
    this.socket.end();
  }

  private receive(chunk: Buffer): void {
    if (this.closed) return;
    if (this.raw) this.raw = Buffer.concat([this.raw, chunk]);
    // Until the client's encryption is known, what comes is kept as it came, to be taken off once it is.
    const data = this.cipher ? this.cipher.decrypt(chunk) : chunk;
    this.input = this.input.length === 0 ? data : Buffer.concat([this.input, data]);
    if (this.input.length > MOST_BUFFERED) {
      this.close();
      return;
    }
    void this.pump();
  }

  private async pump(): Promise<void> {
    if (this.pumping) return;
    this.pumping = true;
    try {
      while (!this.closed) {
        if (this.state === 'seed') {
          const seed = readSeed(this.input);
          if (!seed) break;
          this.input = seed.rest;
          this.version = seed.version;
          this.seed = seed.seed;
          this.state = 'preauth';
          if (seed.version)
            this.listener.log.debug(`${this} client version ${formatVersion(seed.version)}`);
          continue;
        }
        if (!this.cipher) {
          const settled = settleEncryption(this.seed, this.version, this.input, false);
          if (!settled) break;
          // A game login come back to the login port (a client that does not follow 0x8C): passed to its shard.
          if (settled.input[0] === 0x91) return this.forward();
          if (settled.encryption === 'none' && this.listener.directory.requiresEncryption()) {
            this.listener.log.info(`${this} refused: the login service requires client encryption`);
            return this.refuse(LoginRejectReason.badComm);
          }
          this.raw = undefined;
          this.cipher = settled.cipher;
          this.input = settled.input;
          // A client of before 6.0.5 says no version; its keys are its version's, which it is taken to be.
          this.version ??= settled.version;
          if (settled.encryption !== 'none')
            this.listener.log.debug(`${this} client encryption: ${settled.encryption}`);
        }
        const id = this.input[0];
        if (id !== undefined && this.state === 'preauth' && id !== 0x80 && id !== 0xcf)
          throw new ProtocolError(`expected a login packet but got 0x${id.toString(16)}`);
        const framed = framePacket(this.input, (one) => incomingPacketLength(one, this.version));
        if (!framed) break;
        this.input = framed.rest;
        await this.dispatch(new PacketReader(framed.packet, framed.headerSize), framed.packet[0]!);
      }
    } catch (err) {
      if (err instanceof ProtocolError || err instanceof RangeError)
        this.listener.log.warn(`${this} protocol error: ${err.message}`);
      else
        this.listener.log.error(
          `${this} login failed: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`,
        );
      this.close();
    } finally {
      this.pumping = false;
    }
  }

  /**
   * Passes this connection, as it came, to the shard its key is for, with a
   * header saying the player's address (login/forwarding.ts). The key is the
   * seed: the shard checks it, and everything else, as for any game login.
   */
  private forward(): void {
    const { directory, log } = this.listener;
    const to = directory.shardForKey(this.seed);
    if (!to) {
      log.warn(`${this} a game login with a key that is no shard's, or no longer good`);
      return this.refuse(LoginRejectReason.invalid);
    }
    const sent = this.raw ?? Buffer.alloc(0);
    this.raw = undefined;
    // From here the connection is the forwarder's: this one lets it go without closing it.
    this.closed = true;
    this.onClosed();
    this.socket.removeAllListeners('data');
    this.socket.removeAllListeners('close');
    this.socket.removeAllListeners('error');
    this.listener.countForwarded(this.address, this.socket);
    this.listener.forwarder.forward(
      this.socket,
      sent,
      to,
      plainAddress(this.address),
      directory.secret,
    );
  }

  private async dispatch(reader: PacketReader, id: number): Promise<void> {
    const { directory, log } = this.listener;
    if (id === 0x80 && this.state === 'preauth') {
      const username = reader.ascii(30);
      const password = reader.ascii(30);
      // A login from an address that has lately got passwords wrong, or tried many, waits its turn.
      const wait = directory.security.loginWaitMs(this.address);
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait).unref());
      if (this.closed) return;
      const result = await directory.login(username, password, this.address);
      if (!result.ok) {
        log.info(`${this} login refused for "${username}" (reason ${result.reason})`);
        return this.refuse(result.reason);
      }
      this.username = result.account.username;
      this.shards = directory.shardList();
      if (this.shards.length === 0) {
        log.info(`${this} logged in, but no shard is running`);
        return this.refuse(LoginRejectReason.badComm);
      }
      this.state = 'login';
      log.info(`${this} logged in`);
      this.send(serverList(this.shards));
      return;
    }
    if (id === 0xa0 && this.state === 'login') {
      const chosen = this.shards[reader.u16()];
      const key = chosen && directory.issueKey(this.username, chosen.name, this.version ?? null);
      if (!key) return this.refuse(LoginRejectReason.invalid);
      this.state = 'selected';
      log.info(`${this} goes to ${chosen.name}`);
      this.send(connectToGameServer(key.address, key.port, key.key));
      return;
    }
    if (this.state === 'selected') return;
    // Anything else a client says before it goes (its hardware, say) is not the service's to answer.
    log.debug(`${this} ignored packet 0x${id.toString(16)}`);
  }
}
