import { connect, type Socket } from 'node:net';
import { HuffmanDecoder, ProtocolChange, supports, type ClientVersion } from '@uojs/protocol';

/**
 * Lengths of the server-to-client packets this client understands; 0 means
 * variable. A packet that is not listed stops the client with an error, so a
 * new server packet shows up here first.
 */
const LENGTHS: Readonly<Record<number, number>> = {
  0x54: 12,
  0x6c: 19,
  0x70: 28,
  0xb0: 0,
  0xdd: 0,
  0xc0: 36,
  0x0b: 7,
  0x2c: 2,
  0x2f: 10,
  0x3a: 0,
  0x6e: 14,
  0xa1: 9,
  0xa2: 9,
  0xa3: 9,
  0xaa: 5,
  0xaf: 13,
  0x1a: 0,
  0x24: 9,
  0x25: 21,
  0x27: 2,
  0x29: 1,
  0x2e: 15,
  0x3c: 0,
  0x88: 66,
  0xae: 0,
  0xc1: 0,
  0xf3: 26,
  0x3b: 0,
  0x74: 0,
  0x9e: 0,
  0x89: 0,
  0x17: 0,
  0x11: 0,
  0x1b: 37,
  0x1c: 0,
  0x1d: 5,
  0x20: 19,
  0x21: 8,
  0x22: 3,
  0x4e: 6,
  0x4f: 2,
  // One of the client's own popup messages: another character of the account still in the world.
  0x53: 2,
  0x55: 1,
  0x5b: 4,
  // The weather where the player is: it comes with rain or snow, so a client that did not know it stopped only in bad weather.
  0x65: 4,
  0x72: 5,
  0x73: 2,
  0x77: 17,
  0x78: 0,
  0x82: 2,
  0x85: 2,
  0x86: 0,
  0x8c: 11,
  0xa8: 0,
  0xa9: 0,
  0xb9: 5,
  0xbc: 3,
  0xbf: 0,
  0xc8: 2,
  0xd1: 2,
  0xd6: 0,
  0xdc: 9,
  0xdf: 0,
  // Stygian Abyss's movement by its kind.
  0xe2: 10,
  // A map item's pins, and the map itself: 0x90, or 0xF5 where the client is told its facet.
  0x56: 11,
  0x90: 19,
  0xf5: 21,
  // Books and bulletin boards.
  0x66: 0,
  0x71: 0,
  0xd4: 0,
  // Music, a secure trade, the hue picker, a house's outline on the cursor (26 bytes before High Seas).
  0x6d: 3,
  0x6f: 0,
  0x95: 9,
  0x99: 30,
  // A page for the web browser, the chat window, a profile.
  0xa5: 0,
  0xb2: 0,
  0xb8: 0,
  // The arrow that points at a quarry (6 bytes before High Seas).
  0xba: 10,
  // A prompt for a line of words, and the client's own words with something before or after them.
  0xc2: 0,
  0xcc: 0,
  // A house built to its owner's design, and a ship's step with all aboard.
  0xd8: 0,
  0xf6: 0,
  // A party member's or pet's health, mana and stamina, and the mahjong table's own packet.
  0x2d: 17,
  0xda: 0,
};

/** The length of a server packet for a client of a version: 0 if it carries its own, nothing if this client does not know it. */
export function packetLength(id: number, version: ClientVersion): number | undefined {
  if (id === 0xb9 && !supports(version, ProtocolChange.extendedFeatures)) return 3;
  if (id === 0x25 && !supports(version, ProtocolChange.dropGridIndex)) return 20;
  if (id === 0x24 && !supports(version, ProtocolChange.highSeas)) return 7;
  if (id === 0xf3 && !supports(version, ProtocolChange.highSeas)) return 24;
  if (id === 0x99 && !supports(version, ProtocolChange.highSeas)) return 26;
  if (id === 0xba && !supports(version, ProtocolChange.highSeas)) return 6;
  return LENGTHS[id];
}

export interface PacketStreamEvents {
  /** One whole packet. `headerSize` is 1, or 3 when the packet carries its length. */
  packet(id: number, packet: Buffer, headerSize: number): void;
  closed(error: Error | undefined): void;
}

/** One TCP connection to the server, split into packets. */
export class PacketStream {
  private buffer: Buffer = Buffer.alloc(0);
  private readonly decoder: HuffmanDecoder | undefined;
  private finished = false;

  private readonly socket: Socket;
  private readonly version: ClientVersion;
  private readonly events: PacketStreamEvents;

  private constructor(
    socket: Socket,
    version: ClientVersion,
    compressed: boolean,
    events: PacketStreamEvents,
  ) {
    this.socket = socket;
    this.version = version;
    this.events = events;
    this.decoder = compressed ? new HuffmanDecoder() : undefined;
    socket.setNoDelay(true);
    socket.on('data', (chunk: Buffer) => this.receive(chunk));
    socket.on('error', (error) => this.finish(error));
    socket.on('close', () => this.finish(undefined));
  }

  /**
   * `compressed` is true for the game server connection, whose traffic is Huffman-coded.
   * A server that does not take the connection within `timeoutMs` fails it.
   */
  static open(
    host: string,
    port: number,
    version: ClientVersion,
    compressed: boolean,
    events: PacketStreamEvents,
    timeoutMs?: number,
    /** The address of this machine to connect from; the system's choice when left out. */
    localAddress?: string,
  ): Promise<PacketStream> {
    return new Promise((resolve, reject) => {
      const socket =
        localAddress === undefined ? connect(port, host) : connect({ port, host, localAddress });
      const timer =
        timeoutMs === undefined
          ? undefined
          : setTimeout(() => {
              socket.destroy();
              reject(new Error(`timed out connecting to ${host}:${port}`));
            }, timeoutMs);
      const failed = (error: Error): void => {
        clearTimeout(timer);
        reject(error);
      };
      socket.once('error', failed);
      socket.once('connect', () => {
        clearTimeout(timer);
        socket.off('error', failed);
        resolve(new PacketStream(socket, version, compressed, events));
      });
    });
  }

  send(data: Buffer): void {
    if (!this.finished) this.socket.write(data);
  }

  close(): void {
    this.socket.destroy();
  }

  private finish(error: Error | undefined): void {
    if (this.finished) return;
    this.finished = true;
    if (!this.socket.destroyed) this.socket.destroy();
    this.events.closed(error);
  }

  private receive(chunk: Buffer): void {
    try {
      const data = this.decoder ? this.decoder.decode(chunk) : chunk;
      this.buffer = this.buffer.length === 0 ? data : Buffer.concat([this.buffer, data]);
      while (!this.finished && this.buffer.length > 0) {
        const id = this.buffer.readUInt8(0);
        let length = packetLength(id, this.version);
        if (length === undefined)
          throw new Error(`server sent unknown packet 0x${id.toString(16)}`);
        let headerSize = 1;
        if (length === 0) {
          if (this.buffer.length < 3) return;
          length = this.buffer.readUInt16BE(1);
          headerSize = 3;
          if (length < 3) throw new Error(`packet 0x${id.toString(16)} has bad length ${length}`);
        }
        if (this.buffer.length < length) return;
        const packet = this.buffer.subarray(0, length);
        this.buffer = this.buffer.subarray(length);
        this.events.packet(id, packet, headerSize);
      }
    } catch (error) {
      this.finish(error instanceof Error ? error : new Error(String(error)));
    }
  }
}
