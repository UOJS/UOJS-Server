import type { Moderation } from '../accounts/moderation.ts';
import type { Journal } from '../storage/journal.ts';
import type { CpuRecorder } from '../cpu-profile.ts';
import type { Profiler } from '../profiler.ts';
import type { Socket } from 'node:net';
import type { AccountRecord, AccountStore } from '../accounts/account-store.ts';
import type { LoginServiceClient } from '../accounts/login-service-client.ts';
import type { StaffRoles } from '../accounts/staff-roles.ts';
import type { PanelRequests } from '../admin/panel-requests.ts';
import type { ShardListing } from '../login/protocol.ts';
import type { AccountSecurity } from '../accounts/security.ts';
import type { Config } from '../config.ts';
import type { Logger } from '../log.ts';
import type { Mobile } from '../world/mobile.ts';
import { clientGone } from '../world/departure.ts';
import type { FlushStats } from '../storage/sqlite-store.ts';
import type { AfflictionSystem } from '../../scripts/game/engines/afflictions.ts';
import type { CombatSystem } from '../../scripts/game/engines/combat.ts';
import type { GameLoop } from '../world/game-loop.ts';
import type { HouseSystem } from '../world/houses.ts';
import type { MagicSystem } from '../../scripts/game/engines/magic.ts';
import type { CorpseSystem } from '../../scripts/game/engines/corpses.ts';
import type { NpcSystem } from '../../scripts/game/engines/npcs.ts';
import type { SkillUseSystem } from '../world/skill-use.ts';
import type { StaffChannel } from '../admin/staff-channel.ts';
import type { ScriptSystem } from '../scripting/runtime.ts';
import type { TradeSystem } from '../../scripts/game/engines/trade.ts';
import type { World } from '../world/world.ts';
import type { EraKey } from '../world/eras.ts';
import { noCipher, type Cipher } from './cipher.ts';
import type { SharedPackets } from './shared-packets.ts';
import { formatVersion, type ClientVersion } from '@uojs/protocol';
import { ProtocolError, framePacket, readSeed } from './framing.ts';
import { readForwardHeader } from '../login/forwarding.ts';
import { EncryptionRequired, settleEncryption, type ClientCrypt } from './crypto/client-crypt.ts';
import { loginRejected } from './outgoing/login.ts';
import { LoginRejectReason } from '../accounts/account-store.ts';
import { compress } from '@uojs/protocol';
import { incomingPacketLength } from './packet-lengths.ts';
import { PacketReader } from '@uojs/protocol';
import { performance } from 'node:perf_hooks';
import type { StartCity } from '../world/definitions.ts';

/**
 * seed       - waiting for the connection seed
 * preauth    - seed read; waiting for account login (0x80) or game login (0x91)
 * login      - account authenticated on the login server; choosing a shard
 * charselect - authenticated on the game server; choosing a character
 * ingame     - a character is in the world
 */
export type ConnectionState = 'seed' | 'preauth' | 'login' | 'charselect' | 'ingame';

export type PacketHandler = (conn: Connection, reader: PacketReader) => void | Promise<void>;

export interface HandlerEntry {
  states: readonly ConnectionState[];
  handle: PacketHandler;
}

export interface PendingLogin {
  username: string;
  version: ClientVersion | undefined;
  expires: number;
}

/** Shared server state handed to every connection and handler. */
export interface ServerContext {
  config: Config;
  log: Logger;
  accounts: AccountStore;
  /** The firewall, the limits of accounts and connections to an address, and failed logins slowed down (accounts/security.ts). */
  security: AccountSecurity;
  /** Who is staff on this shard, kept with its world (accounts/staff-roles.ts). */
  roles: StaffRoles;
  world: World;
  handlers: ReadonlyMap<number, HandlerEntry>;
  /** Keys issued by the login server, redeemed by the game login packet. */
  pendingLogins: Map<number, PendingLogin>;
  /** The connection currently playing each account, by account key. */
  sessions: Map<string, Connection>;
  /** Timed bans and each account's history of what staff have done to it (accounts/moderation.ts). */
  moderation?: Moderation;
  loop: GameLoop;
  npcs: NpcSystem;
  combat: CombatSystem;
  magic: MagicSystem;
  corpses: CorpseSystem;
  houses: HouseSystem;
  trade: TradeSystem;
  afflictions: AfflictionSystem;
  skills: SkillUseSystem;
  scripts: ScriptSystem;
  /** Answers staff tools that ask over the game connection. Set once the admin functions exist. */
  staff?: StaffChannel;
  /** Timing of writes to the world database. */
  saveStats: FlushStats;
  /** What is taking the server's time, by label, and the slow work seen (profiler.ts). */
  profiler?: Profiler;
  /** Records the process's own CPU profile on demand (cpu-profile.ts). */
  cpu?: CpuRecorder;
  /** Writes whatever has changed to disk now, without waiting for the next scheduled flush. */
  save(): Promise<void>;
  /**
   * Moves the world to another era: forward only, unless nobody has played in
   * it. The world is saved and a backup kept first, which is the way back;
   * then the scripts are read again for the new era. Throws an EraChangeError
   * saying why, if it cannot.
   */
  changeEra(to: EraKey, by: string): Promise<{ from: EraKey; to: EraKey; backup: string }>;
  /** The backup this run of the server was started from (and the moment, if taken back to one), if it was asked to. */
  restoredFrom: { restored: string; kept: string | null; moment?: string } | undefined;
  /** The world's change journal, unless config.journalHours turns it off. */
  journal?: Journal;
  /** Closes the journal's open batch now (journal.ts), so its newest moment is this minute. */
  closeBatch?(): Promise<void>;
  /** Port actually bound, which differs from config.port when that is 0. */
  listenPort: number;
  /** The login service, on a shard that shares its accounts with others (config.loginService). */
  loginService?: LoginServiceClient;
  /** Puts an account deleted on the login service out of this shard: its player, its panel sessions, its staff role. */
  accountGone?: (username: string) => void;
  /** Where panel and API requests are run, whoever passes them on. Set once the admin functions exist. */
  panel?: PanelRequests;
}

export { ProtocolError };

const MAX_BUFFERED_INPUT = 0x10000;
const PRE_GAME_IDLE_MS = 60_000;
const IN_GAME_IDLE_MS = 5 * 60_000;
/** How long a connection closed from this side waits, once all it was sent has gone, for the client to close its own. */
const CLOSE_GRACE_MS = 5_000;
/** How long what is left to send to a closing connection may take to go. */
const CLOSE_DRAIN_MS = 30_000;
const PRE_AUTH_PACKETS: readonly number[] = [0x80, 0x91, 0xcf];
/**
 * The most a client may leave unread of what it has been sent: one that takes nothing in (a dead
 * line, or a client that will not read) is let go once this much waits for it, so that it cannot
 * fill the server's memory.
 */
const MAX_UNSENT_OUTPUT = 0x200000;

/**
 * How fast a client may send. Each connection has an allowance of packets that fills at `perSecond`
 * up to `burst`, and each packet it sends takes one: a client that has spent it all is sending
 * faster than anyone plays, and is let go. A real client at its busiest (running on a mount, with
 * every name in view asked for at once) sends some tens of packets a second, so the figures are
 * far above it; a load test that drives its clients harder than players play raises them.
 */
export const packetBudget = { perSecond: 300, burst: 1500 };

/** A message for the log with nothing in it that would break its line: what a client sent may be in it. */
const oneLine = (text: string): string => text.replace(/[\u0000-\u001f\u007f-\u009f]/g, '?');

let nextConnectionId = 1;

/**
 * The connections with packets waiting to be written. What a connection is sent during one turn of
 * the server's work (a tick of the game, or the packets that had come in from the players) goes to
 * its socket in one write when that turn is done, where each packet was once a write of its own:
 * with some hundreds of players those writes were a fifth of all the server did.
 */
const waiting: Connection[] = [];

function writeWaiting(): void {
  for (const conn of waiting.splice(0)) {
    // One connection's trouble is its own: the others waiting are still written.
    try {
      conn.writeNow();
    } catch (err) {
      conn.failedWrite(err);
    }
  }
}

/**
 * How long other people's movement may wait in a crowd to be written with what follows it
 * (`Connection.share`). With hundreds in one place someone steps every millisecond or so, and a
 * write to every client for each step was a third of all the server did. It is a fraction of the
 * quickest step (a tenth of a second), so their walking looks no different.
 */
const GATHER_MS = 25;
/** The connections with nothing to write but what may wait so: written together when the time is up. */
const gathering: Connection[] = [];

function writeGathered(): void {
  for (const conn of gathering.splice(0)) conn.gathered();
}

export class Connection {
  readonly id = nextConnectionId++;
  /** The player's address: the socket's, or for a login forwarded by the login service, the one it vouches for. */
  remoteAddress: string;
  /** Whether a forwarding header has been looked for at the start of the connection (login/forwarding.ts). */
  private forwardingRead = false;
  state: ConnectionState = 'seed';
  seed = 0;
  version: ClientVersion | undefined;
  account: AccountRecord | undefined;
  /** The shards a login was shown, where the login service lists them: the one picked is by its place here. */
  shardChoices: ShardListing[] | undefined;
  /** The start cities the character list offered: the one a new character is made in is by its place here. */
  startCities: StartCity[] | undefined;
  mobile: Mobile | undefined;
  /** Huffman-compress outgoing packets. Turned on by the game login packet. */
  compression = false;
  cipher: Cipher = noCipher;
  /** The client's encryption, once its first packet has told it: none, or which (crypto/client-crypt.ts). */
  encryption: ClientCrypt | 'none' | undefined;

  private input: Buffer = Buffer.alloc(0);
  /** What has been sent and not yet written to the socket, as it will go: compressed and enciphered. */
  private outgoing: Buffer[] = [];
  /** Whether it is among those to be written when this turn of the server's work is done (`waiting`), or a little later (`gathering`). */
  private isWaiting = false;
  private isGathering = false;
  /** Plain packets held back while a character is entering the world so they go out after LoginComplete (0x55). */
  private deferred: Buffer[] | undefined;
  private pumping = false;
  private closed = false;
  /** When the client last sent anything, and how long it may say nothing before it is let go. */
  private lastReceived = performance.now();
  private idleMs = PRE_GAME_IDLE_MS;
  /** The packets it may still send before it is sending too fast (`packetBudget`), and when that was last counted. */
  private allowance = packetBudget.burst;
  private allowanceAt = performance.now();

  private readonly socket: Socket;
  readonly ctx: ServerContext;
  private readonly onClosed: (conn: Connection) => void;

  constructor(socket: Socket, ctx: ServerContext, onClosed: (conn: Connection) => void) {
    this.socket = socket;
    this.ctx = ctx;
    this.onClosed = onClosed;
    this.remoteAddress = socket.remoteAddress ?? 'unknown';
    socket.setNoDelay(true);
    socket.setTimeout(PRE_GAME_IDLE_MS, () => {
      this.ctx.log.info(`${this} timed out`);
      this.close();
    });
    socket.on('data', (chunk: Buffer) => this.receive(chunk));
    socket.on('error', (err) => this.ctx.log.debug(`${this} socket error: ${err.message}`));
    socket.on('close', () => this.close());
  }

  toString(): string {
    const who = this.account ? ` ${this.account.username}` : '';
    return `[#${this.id} ${this.remoteAddress}${who}]`;
  }

  get isClosed(): boolean {
    return this.closed;
  }

  /**
   * Holds plain packets sent while a character is entering the world so they are compressed,
   * enciphered and sent only after LoginComplete (0x55), once the client has loaded its game scene.
   */
  deferOutgoing(into: Buffer[] | undefined): void {
    this.deferred = into;
  }

  send(packet: Buffer): void {
    if (this.closed) return;
    if (this.deferred) {
      this.deferred.push(Buffer.from(packet));
      return;
    }
    const body = this.compression ? compress(packet) : packet;
    const bytes = this.cipher.encrypt(body);
    this.writeSoon();
    // A packet that goes as it was made is copied: whoever made it may send it to others, or change it, before it is written.
    this.outgoing.push(bytes === packet ? Buffer.from(bytes) : bytes);
  }

  /** Sends packets that others are sent alike, compressed once for them all. */
  share(shared: SharedPackets, soon = false): void {
    if (this.closed) return;
    // Held back, not compressed, or watched packet by packet (admin/staff-buttons.ts): each goes as any other does.
    if (this.deferred || !this.compression || this.send !== Connection.prototype.send) {
      for (const packet of shared.packets) this.send(packet);
      return;
    }
    const bytes = this.cipher.encrypt(shared.compressed());
    if (!soon) this.writeSoon();
    else if (!this.isWaiting && !this.isGathering) {
      if (gathering.length === 0) setTimeout(writeGathered, GATHER_MS);
      gathering.push(this);
      this.isGathering = true;
    }
    this.outgoing.push(bytes);
  }

  /** Has what is sent written when this turn of the server's work is done: the first to wait arranges it. */
  private writeSoon(): void {
    if (this.isWaiting) return;
    this.isWaiting = true;
    if (waiting.length === 0) setImmediate(writeWaiting);
    waiting.push(this);
  }

  /** The time is up for what could wait: it is written, unless something sent since has taken it along. */
  gathered(): void {
    this.isGathering = false;
    if (this.outgoing.length > 0 && !this.closed) this.writeSoon();
  }

  /** Writes what has been sent and is waiting, in the order it was sent, as one write. */
  writeNow(): void {
    this.isWaiting = false;
    const sent = this.outgoing;
    if (sent.length === 0) return;
    this.outgoing = [];
    if (this.socket.destroyed) return;
    if (this.socket.writableLength > MAX_UNSENT_OUTPUT) {
      this.ctx.log.info(`${this} is not reading what it is sent`);
      this.close();
      return;
    }
    // The socket's own idle time is ended by what is written to it as much as by what comes from it, and in the game
    // something is always being written: a client that has itself said nothing for so long is gone.
    if (performance.now() - this.lastReceived > this.idleMs) {
      this.ctx.log.info(`${this} timed out`);
      this.close();
      return;
    }
    this.socket.write(sent.length === 1 ? (sent[0] as Buffer) : Buffer.concat(sent));
  }

  /** A write that threw: the connection is let go, as nothing more can be sent it in order. */
  failedWrite(err: unknown): void {
    this.outgoing = [];
    this.ctx.log.warn(
      `${this} could not be written to: ${oneLine(err instanceof Error ? err.message : String(err))}`,
    );
    this.close();
  }

  enterGame(): void {
    this.state = 'ingame';
    this.idleMs = IN_GAME_IDLE_MS;
    this.socket.setTimeout(IN_GAME_IDLE_MS);
  }

  /** Closes once everything already sent has been flushed. */
  closeAfterSend(): void {
    if (this.closed) return;
    this.cleanup();
    this.writeNow();
    const letGo = (): void => {
      if (!this.socket.destroyed) this.socket.destroy();
    };
    // A client that stops reading is let go of before all it was sent has gone.
    let waiting: NodeJS.Timeout | undefined = setTimeout(letGo, CLOSE_DRAIN_MS).unref();
    this.socket.once('close', () => clearTimeout(waiting));
    this.socket.end(() => {
      // All of it has gone: a client that never closes its side is let go of after a while.
      clearTimeout(waiting);
      waiting = this.socket.destroyed ? undefined : setTimeout(letGo, CLOSE_GRACE_MS).unref();
    });
  }

  close(): void {
    if (!this.closed) this.cleanup();
    // What it was sent before this goes to its socket first, as it did when each packet was written as it was sent.
    this.writeNow();
    if (!this.socket.destroyed) this.socket.destroy();
  }

  private cleanup(): void {
    this.closed = true;
    this.deferred = undefined;
    const { ctx, mobile, account } = this;
    if (mobile) {
      this.mobile = undefined;
      ctx.log.info(`${this} ${mobile.name}'s connection closed`);
      // The character leaves the world now, or lingers a while if the shard's rule says (world/departure.ts).
      clientGone(ctx, mobile, account?.username ?? '');
      // When the account was last in the game here: what an idle account's lapse is counted from.
      if (account) ctx.accounts.seen(account);
    }
    if (account) {
      const key = account.username.toLowerCase();
      if (ctx.sessions.get(key) === this) ctx.sessions.delete(key);
    }
    this.onClosed(this);
  }

  private receive(chunk: Buffer): void {
    if (this.closed) return;
    this.lastReceived = performance.now();
    // Until the client's encryption is known, what comes is kept as it came, to be taken off once it is.
    const data = this.encryption === undefined ? chunk : this.cipher.decrypt(chunk);
    this.input = this.input.length === 0 ? data : Buffer.concat([this.input, data]);
    if (this.input.length > MAX_BUFFERED_INPUT) {
      this.ctx.log.warn(`${this} sent too much unprocessed data`);
      this.close();
      return;
    }
    void this.pump();
  }

  /**
   * Handles buffered packets strictly in order. A handler may be async (password
   * hashing, saves); later packets from this client wait until it finishes.
   */
  private async pump(): Promise<void> {
    if (this.pumping) return;
    this.pumping = true;
    try {
      while (!this.closed) {
        const framed = this.nextPacket();
        if (!framed) break;
        if (this.tooFast()) {
          this.ctx.log.warn(`${this} sent packets faster than a client does, and was disconnected`);
          this.close();
          break;
        }
        await this.dispatch(framed.packet, framed.headerSize);
      }
    } catch (err) {
      if (err instanceof ProtocolError || err instanceof RangeError) {
        this.ctx.log.warn(`${this} protocol error: ${oneLine(err.message)}`);
      } else {
        this.ctx.log.error(
          `${this} handler failed: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`,
        );
      }
      this.close();
    } finally {
      this.pumping = false;
    }
  }

  /** Takes one packet from the connection's allowance: true when there was none left to take. */
  private tooFast(): boolean {
    const now = performance.now();
    this.allowance = Math.min(
      packetBudget.burst,
      this.allowance + ((now - this.allowanceAt) / 1000) * packetBudget.perSecond,
    );
    this.allowanceAt = now;
    return --this.allowance < 0;
  }

  private nextPacket(): { packet: Buffer; headerSize: number } | undefined {
    if (this.state === 'seed' && !this.forwardingRead && !this.readForwarding()) return undefined;
    if (this.state === 'seed' && !this.readSeed()) return undefined;
    if (this.encryption === undefined && !this.settleEncryption()) return undefined;
    const buf = this.input;
    if (buf.length === 0) return undefined;

    const id = buf.readUInt8(0);
    if (this.state === 'preauth' && !PRE_AUTH_PACKETS.includes(id)) {
      throw new ProtocolError(`expected a login packet but got 0x${id.toString(16)}`);
    }

    // A packet the server does not know may be one a shard's script has said it will take.
    const framed = framePacket(
      buf,
      (one) =>
        incomingPacketLength(one, this.version) ??
        (this.mobile ? this.ctx.scripts?.packetLength(one) : undefined),
    );
    if (!framed) return undefined;
    this.input = framed.rest;
    return framed;
  }

  /**
   * Tells the client's encryption from its first packet after the seed, and
   * takes it off what has come. False while too little has come to tell. A
   * client without encryption where the shard requires it is told so, as a
   * problem of communication, and let go.
   */
  private settleEncryption(): boolean {
    try {
      const settled = settleEncryption(
        this.seed,
        this.version,
        this.input,
        this.ctx.config.requireClientEncryption,
      );
      if (!settled) return false;
      this.cipher = settled.cipher;
      this.input = settled.input;
      this.encryption = settled.encryption;
      // A client of before 6.0.5 says no version; its keys are its version's, which it is taken to be.
      this.version ??= settled.version;
      if (settled.encryption !== 'none')
        this.ctx.log.debug(
          `${this} client encryption: ${settled.encryption}${settled.version ? `, keys of client ${formatVersion(settled.version)}` : ''}`,
        );
      return true;
    } catch (error) {
      if (error instanceof EncryptionRequired) {
        this.ctx.log.info(`${this} refused: the shard requires client encryption`);
        this.send(loginRejected(LoginRejectReason.badComm));
        this.closeAfterSend();
        return false;
      }
      throw error;
    }
  }

  /**
   * Clients from 6.0.5.0 open with packet 0xEF carrying the seed and their
   * version. Older clients, and every client on the game server connection,
   * send a bare 4-byte seed.
   */
  /**
   * A game login the login service passed on begins with a header saying the
   * player's address, signed with the secret the shard shares with it: the
   * address is taken from it, and the firewall asked of it. A header not
   * signed so is refused. False while too little has come to tell.
   */
  private readForwarding(): boolean {
    const read = readForwardHeader(this.input, this.ctx.config.loginServiceSecret);
    if (read === undefined) return false;
    this.forwardingRead = true;
    if (read === 'none') return true;
    if ('refused' in read) throw new ProtocolError(read.refused);
    this.input = read.rest;
    this.remoteAddress = read.address;
    this.ctx.log.debug(`${this} forwarded by the login service`);
    if (this.ctx.security.blockedBy(read.address)) {
      this.ctx.log.info(`${this} firewall blocked a forwarded connection`);
      this.close();
      return false;
    }
    return true;
  }

  private readSeed(): boolean {
    const read = readSeed(this.input);
    if (!read) return false;
    this.seed = read.seed;
    this.input = read.rest;
    if (read.version) {
      this.version = read.version;
      this.ctx.log.debug(`${this} client version ${formatVersion(this.version)}`);
    }
    this.state = 'preauth';
    return true;
  }

  private async dispatch(packet: Buffer, headerSize: number): Promise<void> {
    const id = packet.readUInt8(0);
    const profiler = this.ctx.profiler;
    const label = `packet 0x${id.toString(16).padStart(2, '0')}`;
    // A script that has asked for this packet sees it first, and may take it.
    if (this.mobile && this.state === 'ingame') {
      const mobile = this.mobile;
      const take = (): boolean => this.ctx.scripts?.packet(mobile, id, packet) ?? false;
      if (profiler ? profiler.measure(`${label}, by a script`, take, String(this)) : take()) return;
    }
    const entry = this.ctx.handlers.get(id);
    if (!entry) {
      this.ctx.log.debug(`${this} ignored packet 0x${id.toString(16)} (${packet.length} bytes)`);
      return;
    }
    if (!entry.states.includes(this.state)) {
      throw new ProtocolError(`packet 0x${id.toString(16)} is not allowed in state ${this.state}`);
    }
    const reader = new PacketReader(packet, headerSize);
    // What the handler does before it first waits is measured; what it waits for is not the server's time.
    await (profiler
      ? profiler.measure(label, () => entry.handle(this, reader), String(this))
      : entry.handle(this, reader));
  }
}
