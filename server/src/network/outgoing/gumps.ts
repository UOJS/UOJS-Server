import { deflateSync } from 'node:zlib';
import {
  PacketWriter,
  ProtocolChange,
  formatVersion,
  supports,
  type ClientVersion,
} from '@uojs/protocol';
import { gump } from './effects.ts';

/**
 * Gumps go to the client in one of two packets: 0xB0, plain, which every
 * client reads, and 0xDD, the same layout and lines deflated with zlib, which
 * clients from 5.0.0a read (ClassicUO among them). Both carry a 16-bit total
 * length, so a packet is at most 65 535 bytes; deflated, a window holds about
 * ten times what the plain packet can.
 */

/** The most bytes either gump packet may be, by its 16-bit length. */
export const MOST_GUMP_BYTES = 0xffff;

/** How big a window may be for the packet a client is sent. */
export interface GumpLimits {
  /** The packet that carries it. */
  readonly packet: 0xb0 | 0xdd;
  /** A canvas's parts. */
  readonly parts: number;
  /** Boxes to type in. */
  readonly entries: number;
  /** In pixels. */
  readonly width: number;
  readonly height: number;
}

/**
 * For the plain packet: only its own length, as the client asks no more of it.
 * The counts once held here (400 parts, 32 boxes, 1000 by 700) were
 * the server's own margins, not the client's, and they refused windows an old
 * client draws well; a window too long for the packet is still refused whole.
 */
export const PLAIN_GUMP_LIMITS: GumpLimits = {
  packet: 0xb0,
  parts: Infinity,
  entries: Infinity,
  width: 0x7fff,
  height: 0x7fff,
};

/**
 * For the compressed packet: no count of parts or boxes but the
 * packet's own length, and no size but the largest a signed 16-bit number
 * holds (bigger is a mistake, not a window).
 */
export const COMPRESSED_GUMP_LIMITS: GumpLimits = {
  packet: 0xdd,
  parts: Infinity,
  entries: Infinity,
  width: 0x7fff,
  height: 0x7fff,
};

/** The limits for a client: a client that has not said its version gets the plain packet's. */
export function gumpLimits(version: ClientVersion | undefined): GumpLimits {
  return supports(version, ProtocolChange.compressedGumps)
    ? COMPRESSED_GUMP_LIMITS
    : PLAIN_GUMP_LIMITS;
}

/** A window too big to be sent to the client it is for. Nothing has been sent. */
export class WindowTooLarge extends Error {
  override readonly name = 'WindowTooLarge';
}

/** Says which client a window was too big for, and what a bigger one is allowed. */
export function tooLarge(
  version: ClientVersion | undefined,
  what: string,
  most: number,
): WindowTooLarge {
  const plain = !supports(version, ProtocolChange.compressedGumps);
  const client = version
    ? `client ${formatVersion(version)}`
    : 'client that has not said its version';
  return new WindowTooLarge(
    `a window ${what} cannot be sent to a ${client}: at most ${most}` +
      (plain
        ? ' in the plain gump packet (0xB0); clients from 5.0.0a are sent 0xDD, which holds more'
        : ' in the compressed gump packet (0xDD)'),
  );
}

/** One block of 0xDD, deflated with zlib at its default level, as RunUO's DisplayGumpPacked packs it. */
function deflated(data: Buffer): Buffer | undefined {
  return data.length === 0 ? undefined : deflateSync(data);
}

/**
 * A block's bytes in the packet: a 32-bit length counting itself and the
 * deflated bytes, the length once inflated, then the deflated bytes; nothing
 * to pack is a single 0.
 */
function block(w: PacketWriter, data: Buffer, packed: Buffer | undefined): void {
  if (!packed) w.u32(0);
  else
    w.u32(packed.length + 4)
      .u32(data.length)
      .bytes(packed);
}

/**
 * 0xDD: a gump compressed. The layout in UTF-8 with a closing NUL (RunUO's
 * note: the client wants it), then the count of lines as 32 bits and the
 * lines, each as 0xB0 writes them, packed together. One longer than a packet
 * holds throws WindowTooLarge.
 */
export function compressedGump(
  serial: number,
  typeId: number,
  x: number,
  y: number,
  layout: string,
  lines: readonly string[],
): Buffer {
  const longest = Math.max(0, ...lines.map((line) => line.length));
  if (longest > 0xffff)
    throw new WindowTooLarge(
      `a window with a line of ${longest} letters cannot be sent: at most 65535 in either gump packet`,
    );
  const commands = Buffer.from(layout + '\0', 'utf8');
  const text = Buffer.alloc(lines.reduce((sum, line) => sum + 2 + line.length * 2, 0));
  let at = 0;
  for (const line of lines) {
    at = text.writeUInt16BE(line.length, at);
    for (let i = 0; i < line.length; i++) at = text.writeUInt16BE(line.charCodeAt(i), at);
  }
  const packedCommands = deflated(commands);
  const packedText = deflated(text);
  const size = (packed: Buffer | undefined): number => (packed ? 8 + packed.length : 4);
  const length = 3 + 16 + size(packedCommands) + 4 + size(packedText);
  if (length > MOST_GUMP_BYTES)
    throw new WindowTooLarge(
      `a window of ${length} bytes compressed cannot be sent: at most ${MOST_GUMP_BYTES} in the compressed gump packet (0xDD)`,
    );
  const w = new PacketWriter(0xdd);
  w.u32(serial).u32(typeId).u32(x).u32(y);
  block(w, commands, packedCommands);
  w.u32(lines.length);
  block(w, text, packedText);
  return w.finish();
}

/** How long 0xDD is for a layout and lines, deflated as `compressedGump` deflates them. */
export function compressedGumpLength(layout: string, lines: readonly string[]): number {
  const commands = Buffer.from(layout + '\0', 'utf8');
  const text = Buffer.alloc(lines.reduce((sum, line) => sum + 2 + line.length * 2, 0));
  let at = 0;
  for (const line of lines) {
    at = text.writeUInt16BE(line.length, at);
    for (let i = 0; i < line.length; i++) at = text.writeUInt16BE(line.charCodeAt(i), at);
  }
  const size = (data: Buffer): number => {
    const packed = deflated(data);
    return packed ? 8 + packed.length : 4;
  };
  return 3 + 16 + size(commands) + 4 + size(text);
}

/** How long 0xB0 is for a layout and lines. */
export function plainGumpLength(layout: string, lines: readonly string[]): number {
  return 3 + 16 + 2 + layout.length + 2 + lines.reduce((sum, line) => sum + 2 + line.length * 2, 0);
}

/**
 * A gump in the packet the client reads best: 0xDD from 5.0.0a, 0xB0 before
 * and for a client that has not said its version. A window that does not fit
 * the packet throws WindowTooLarge; nothing is cut short.
 */
export function gumpPacket(
  version: ClientVersion | undefined,
  serial: number,
  typeId: number,
  x: number,
  y: number,
  layout: string,
  lines: readonly string[],
): Buffer {
  if (supports(version, ProtocolChange.compressedGumps))
    return compressedGump(serial, typeId, x, y, layout, lines);
  const length = plainGumpLength(layout, lines);
  if (length > MOST_GUMP_BYTES) throw tooLarge(version, `of ${length} bytes`, MOST_GUMP_BYTES);
  return gump(serial, typeId, x, y, layout, lines);
}
