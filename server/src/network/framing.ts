import { clientVersion, type ClientVersion } from '@uojs/protocol';

/** A client sent something the protocol does not allow. */
export class ProtocolError extends Error {}

/**
 * The seed a connection opens with. Clients from 6.0.5.0 open with packet
 * 0xEF carrying the seed and their version. Older clients, and every client on
 * the game server connection, send a bare 4-byte seed. Undefined until all of
 * it has come.
 */
export function readSeed(
  buf: Buffer,
): { seed: number; version: ClientVersion | undefined; rest: Buffer } | undefined {
  if (buf.length === 0) return undefined;
  if (buf.readUInt8(0) === 0xef) {
    if (buf.length < 21) return undefined;
    return {
      seed: buf.readUInt32BE(1),
      version: clientVersion(
        buf.readUInt32BE(5),
        buf.readUInt32BE(9),
        buf.readUInt32BE(13),
        buf.readUInt32BE(17),
      ),
      rest: buf.subarray(21),
    };
  }
  if (buf.length < 4) return undefined;
  return { seed: buf.readUInt32BE(0), version: undefined, rest: buf.subarray(4) };
}

/**
 * The first whole packet in what a client has sent, by the length its id has
 * (0 for one that says its own length). Undefined until all of it has come;
 * throws a ProtocolError for a packet of no known length.
 */
export function framePacket(
  buf: Buffer,
  lengthOf: (id: number) => number | undefined,
): { packet: Buffer; headerSize: number; rest: Buffer } | undefined {
  if (buf.length === 0) return undefined;
  const id = buf.readUInt8(0);
  const fixed = lengthOf(id);
  if (fixed === undefined) throw new ProtocolError(`unknown packet 0x${id.toString(16)}`);
  let length = fixed;
  let headerSize = 1;
  if (fixed === 0) {
    if (buf.length < 3) return undefined;
    length = buf.readUInt16BE(1);
    headerSize = 3;
    if (length < 3) throw new ProtocolError(`packet 0x${id.toString(16)} has bad length ${length}`);
  }
  if (buf.length < length) return undefined;
  return { packet: buf.subarray(0, length), headerSize, rest: buf.subarray(length) };
}
