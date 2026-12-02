import { inflateSync } from 'node:zlib';
import { PacketReader } from './packet-reader.ts';

const MAX_GUMP_BLOCK_BYTES = 1024 * 1024;

/** A gump as the client reads it, whichever of the two packets carried it. */
export interface GumpPacket {
  /** 0xB0 (plain) or 0xDD (compressed). */
  readonly id: 0xb0 | 0xdd;
  readonly serial: number;
  readonly typeId: number;
  readonly x: number;
  readonly y: number;
  /** The commands in the client's gump language, without the compressed packet's closing NUL. */
  readonly layout: string;
  readonly lines: readonly string[];
}

/** Lines as both packets write them: each a 16-bit count of letters, then the letters in UTF-16 big-endian. */
function readLines(reader: PacketReader, count: number): string[] {
  const lines: string[] = [];
  for (let i = 0; i < count; i++) {
    let line = '';
    for (let length = reader.u16(); length > 0; length--) line += String.fromCharCode(reader.u16());
    lines.push(line);
  }
  return lines;
}

/**
 * One block of the compressed packet: a 32-bit length that counts itself
 * with the deflated bytes after the next field, the length once inflated,
 * then the bytes deflated with zlib. An empty block is a single 0.
 */
function readBlock(reader: PacketReader): Buffer {
  const packed = reader.u32();
  if (packed === 0) return Buffer.alloc(0);
  if (packed < 4) throw new RangeError('compressed gump block shorter than its own length');
  const length = reader.u32();
  if (length > MAX_GUMP_BLOCK_BYTES)
    throw new RangeError('compressed gump block exceeds the decoded size limit');
  const deflated = reader.bytes(packed - 4);
  let data: Buffer;
  try {
    // No more is inflated than the block says it holds: a few bytes cannot be made to fill memory.
    data = inflateSync(deflated, { maxOutputLength: Math.max(1, length) });
  } catch (error) {
    throw new RangeError(
      `compressed gump block does not inflate to ${length} bytes: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (data.length !== length)
    throw new RangeError(`compressed gump block inflated to ${data.length} bytes, not ${length}`);
  return data;
}

/**
 * Reads a gump packet, plain (0xB0) or compressed (0xDD), whole with its id
 * and length, as the client does: the layout of 0xB0 one byte a letter, of
 * 0xDD in UTF-8 as ClassicUO reads it, each up to its first NUL.
 */
export function readGump(packet: Uint8Array): GumpPacket {
  const buf = Buffer.from(packet.buffer, packet.byteOffset, packet.byteLength);
  return readGumpBody(buf[0] ?? 0, new PacketReader(buf, 3));
}

/** As readGump, for a packet whose id is known and whose reader stands past its length. */
export function readGumpBody(id: number, reader: PacketReader): GumpPacket {
  if (id !== 0xb0 && id !== 0xdd) throw new RangeError(`0x${id.toString(16)} is not a gump packet`);
  const serial = reader.u32();
  const typeId = reader.u32();
  const x = reader.u32();
  const y = reader.u32();
  if (id === 0xb0) {
    const layout = reader.ascii(reader.u16());
    return { id, serial, typeId, x, y, layout, lines: readLines(reader, reader.u16()) };
  }
  const text = readBlock(reader);
  const end = text.indexOf(0);
  const layout = text.toString('utf8', 0, end === -1 ? text.length : end);
  const count = reader.u32();
  const lines = count === 0 ? [] : readLines(new PacketReader(readBlock(reader)), count);
  return { id, serial, typeId, x, y, layout, lines };
}
