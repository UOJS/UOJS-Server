import { createHmac, timingSafeEqual } from 'node:crypto';
import { connect, type Socket } from 'node:net';
import type { Logger } from '../log.ts';

/**
 * Game logins forwarded by the login service to their shard.
 *
 * A client told where its shard is (0x8C) goes there itself, as a rule. One
 * that comes back to the login port instead (ClassicUO with
 * ignore_relay_ip, or anything behind a proxy that has the one port) is
 * passed through: the service opens a connection to the shard its key is for
 * and pipes the two together, its bytes as they are, encryption and all.
 *
 * The shard would see such a player as coming from the service. So before
 * the client's bytes the service sends a header saying the player's own
 * address, signed with the secret the service and its shards share, which
 * the shard checks and then takes the address from (network/connection.ts).
 *
 * The forwarder outlives the service restarting in its process, as its
 * shards do (login/main.ts), so a restart does not cut the players passing
 * through it.
 */

/** The header's first bytes: no seed a client sends begins so, but for one in 2^40. */
export const FORWARD_MAGIC = Buffer.from([0xff, 0x55, 0x4f, 0x4a, 0x53, 0x46]); // 0xFF "UOJSF"
/** How long a header is good for, against one being played again. */
const HEADER_FRESH_MS = 60_000;

/** The header: the magic, the length of what it says (2 bytes), what it says (JSON), and its HMAC-SHA256 (32 bytes). */
export function forwardHeader(address: string, secret: string, now = Date.now()): Buffer {
  const said = Buffer.from(JSON.stringify({ address, at: now }), 'utf8');
  const length = Buffer.alloc(2);
  length.writeUInt16BE(said.length);
  const signature = createHmac('sha256', secret).update(said).digest();
  return Buffer.concat([FORWARD_MAGIC, length, said, signature]);
}

/**
 * Reads a forwarding header from the start of what a connection has sent.
 * 'none' when it does not begin with one; undefined while too little has come
 * to tell; otherwise the player's address, or why the header is refused.
 */
export function readForwardHeader(
  input: Buffer,
  secret: string | null,
  now = Date.now(),
): 'none' | undefined | { address: string; rest: Buffer } | { refused: string } {
  const head = Math.min(input.length, FORWARD_MAGIC.length);
  if (!input.subarray(0, head).equals(FORWARD_MAGIC.subarray(0, head))) return 'none';
  if (input.length < FORWARD_MAGIC.length + 2) return undefined;
  const length = input.readUInt16BE(FORWARD_MAGIC.length);
  const end = FORWARD_MAGIC.length + 2 + length + 32;
  if (input.length < end) return undefined;
  if (!secret) return { refused: 'a forwarded login, to a shard with no login service' };
  const said = input.subarray(FORWARD_MAGIC.length + 2, FORWARD_MAGIC.length + 2 + length);
  const signature = input.subarray(end - 32, end);
  const expected = createHmac('sha256', secret).update(said).digest();
  if (!timingSafeEqual(signature, expected))
    return { refused: 'a forwarded login not signed with the secret' };
  let parsed: { address?: unknown; at?: unknown };
  try {
    parsed = JSON.parse(said.toString('utf8')) as { address?: unknown; at?: unknown };
  } catch {
    return { refused: 'a forwarded login whose header is not JSON' };
  }
  if (typeof parsed.address !== 'string' || typeof parsed.at !== 'number')
    return { refused: 'a forwarded login whose header says no address' };
  if (Math.abs(now - parsed.at) > HEADER_FRESH_MS)
    return { refused: 'a forwarded login whose header is stale' };
  return { address: parsed.address, rest: input.subarray(end) };
}

/** How long what a shard sent last may take to reach a player whose connection it ended. */
const DRAIN_MS = 30_000;
/** How long a player may go without taking what their shard sends before their connection is let go of. */
const STALL_MS = 60_000;

export class Forwarder {
  private log: Logger;
  private readonly pipes = new Set<{ client: Socket; shard: Socket }>();
  private readonly stallMs: number;

  constructor(log: Logger, options: { stallMs?: number } = {}) {
    this.log = log;
    this.stallMs = options.stallMs ?? STALL_MS;
  }

  /** The service restarted in its process has a log of its own. */
  useLog(log: Logger): void {
    this.log = log;
  }

  /** How many players are passing through. */
  get count(): number {
    return this.pipes.size;
  }

  /**
   * Passes a client's connection to its shard: the header, then what it has
   * sent so far as it came, then everything both ways until either side goes.
   */
  forward(
    client: Socket,
    sent: Buffer,
    to: { name: string; address: string; port: number },
    player: string,
    secret: string,
  ): void {
    const shard = connect(to.port, to.address);
    const pipe = { client, shard };
    this.pipes.add(pipe);
    client.pause();
    let stalled: NodeJS.Timeout | undefined;
    let draining: NodeJS.Timeout | undefined;
    const end = (): void => {
      clearTimeout(stalled);
      clearTimeout(draining);
      if (!this.pipes.delete(pipe)) return;
      client.destroy();
      shard.destroy();
    };
    // The shard's side is paused while the player is not taking what it sends. A player who
    // stays that way is let go of: until then nothing more is read from the shard, so not even
    // its closing the connection would be noticed.
    shard.on('pause', () => {
      stalled ??= setTimeout(() => {
        this.log.info(`${player} stopped taking what ${to.name} sent: let go of`);
        end();
      }, this.stallMs).unref();
    });
    shard.on('resume', () => {
      clearTimeout(stalled);
      stalled = undefined;
    });
    shard.on('connect', () => {
      shard.setNoDelay(true);
      shard.write(Buffer.concat([forwardHeader(player, secret), sent]));
      client.pipe(shard);
      shard.pipe(client);
      client.resume();
    });
    shard.on('error', (error) => {
      this.log.warn(`forwarding ${player} to ${to.name}: ${error.message}`);
      end();
    });
    client.on('error', () => end());
    shard.on('close', (hadError) => {
      if (hadError || client.destroyed) return end();
      // The shard ended the connection (a kick, a bedroll): what it sent last still reaches the
      // player, and their connection ends once it has, or after a while if they stop reading.
      client.end();
      // What the player still sends has nowhere to go: it is read and let fall, so their
      // closing their side is noticed.
      client.unpipe(shard);
      client.resume();
      draining = setTimeout(end, DRAIN_MS).unref();
    });
    client.on('close', end);
    // A forwarded player plays for as long as they like: the login's idle limit is not theirs.
    client.setTimeout(0);
    this.log.info(`${player} forwarded to ${to.name} (${to.address}:${to.port})`);
  }

  /** Closes every forwarded connection, as the service stops for good. */
  closeAll(): void {
    for (const pipe of [...this.pipes]) {
      pipe.client.destroy();
      pipe.shard.destroy();
    }
    this.pipes.clear();
  }
}
