/**
 * Big-endian packet builder.
 *
 * Fixed-length packets pass their total length and are zero-padded to it.
 * Variable-length packets omit it; the 16-bit length at offset 1 is filled in by finish().
 */
export class PacketWriter {
  private buf: Buffer;
  private pos = 0;

  private readonly fixedLength: number | undefined;

  constructor(id: number, fixedLength?: number) {
    this.fixedLength = fixedLength;
    this.buf = Buffer.alloc(fixedLength ?? 64);
    this.u8(id);
    if (fixedLength === undefined) this.pos = 3;
  }

  private reserve(count: number): number {
    const end = this.pos + count;
    if (this.fixedLength !== undefined) {
      if (end > this.fixedLength) throw new RangeError('write past end of fixed-length packet');
    } else if (end > this.buf.length) {
      const grown = Buffer.alloc(Math.max(end, this.buf.length * 2));
      this.buf.copy(grown, 0, 0, this.pos);
      this.buf = grown;
    }
    const at = this.pos;
    this.pos = end;
    return at;
  }

  u8(value: number): this {
    const at = this.reserve(1);
    this.buf.writeUInt8(value & 0xff, at);
    return this;
  }

  i8(value: number): this {
    const at = this.reserve(1);
    this.buf.writeInt8(value, at);
    return this;
  }

  u16(value: number): this {
    const at = this.reserve(2);
    this.buf.writeUInt16BE(value & 0xffff, at);
    return this;
  }

  i16(value: number): this {
    const at = this.reserve(2);
    this.buf.writeInt16BE(value, at);
    return this;
  }

  u32(value: number): this {
    const at = this.reserve(4);
    this.buf.writeUInt32BE(value >>> 0, at);
    return this;
  }

  i32(value: number): this {
    const at = this.reserve(4);
    this.buf.writeInt32BE(value, at);
    return this;
  }

  /** Raw bytes as they are. */
  bytes(data: Uint8Array): this {
    const at = this.reserve(data.length);
    this.buf.set(data, at);
    return this;
  }

  /** Zero bytes. */
  fill(count: number): this {
    // reserve() may swap in a larger buffer, so it has to run before this.buf is read.
    const at = this.reserve(count);
    this.buf.fill(0, at, at + count);
    return this;
  }

  /** Fixed-width single-byte string, truncated or zero-padded to `length`. */
  ascii(text: string, length: number): this {
    const at = this.reserve(length);
    this.buf.fill(0, at, at + length);
    this.buf.write(text, at, length, 'latin1');
    return this;
  }

  /** Single-byte string followed by a NUL terminator. */
  asciiNull(text: string): this {
    const bytes = Buffer.from(text, 'latin1');
    const at = this.reserve(bytes.length + 1);
    bytes.copy(this.buf, at);
    this.buf.writeUInt8(0, at + bytes.length);
    return this;
  }

  /** UTF-16 big-endian string followed by a NUL terminator. */
  unicodeNull(text: string): this {
    const at = this.reserve(text.length * 2 + 2);
    for (let i = 0; i < text.length; i++) this.buf.writeUInt16BE(text.charCodeAt(i), at + i * 2);
    this.buf.writeUInt16BE(0, at + text.length * 2);
    return this;
  }

  finish(): Buffer {
    if (this.fixedLength !== undefined) return this.buf;
    if (this.pos > 0xffff) throw new RangeError('packet too long');
    this.buf.writeUInt16BE(this.pos, 1);
    return this.buf.subarray(0, this.pos);
  }
}
