/** Sequential big-endian reader over one framed packet. Reading past the end throws. */
export class PacketReader {
  private pos: number;

  private readonly buf: Buffer;

  constructor(buf: Buffer, start = 0) {
    this.buf = buf;
    this.pos = start;
  }

  get remaining(): number {
    return this.buf.length - this.pos;
  }

  private take(count: number): number {
    if (count < 0 || this.pos + count > this.buf.length) {
      throw new RangeError('read past end of packet');
    }
    const at = this.pos;
    this.pos += count;
    return at;
  }

  skip(count: number): void {
    this.take(count);
  }

  /** The next `count` bytes as they are, or all that is left. They share memory with the packet. */
  bytes(count = this.remaining): Buffer {
    const at = this.take(count);
    return this.buf.subarray(at, at + count);
  }

  u8(): number {
    return this.buf.readUInt8(this.take(1));
  }

  i8(): number {
    return this.buf.readInt8(this.take(1));
  }

  u16(): number {
    return this.buf.readUInt16BE(this.take(2));
  }

  i16(): number {
    return this.buf.readInt16BE(this.take(2));
  }

  u32(): number {
    return this.buf.readUInt32BE(this.take(4));
  }

  i32(): number {
    return this.buf.readInt32BE(this.take(4));
  }

  /** UTF-16 big-endian string up to a NUL terminator or the end of the packet. */
  unicodeNull(): string {
    let text = '';
    while (this.remaining >= 2) {
      const code = this.u16();
      if (code === 0) break;
      text += String.fromCharCode(code);
    }
    return text;
  }

  /** UTF-8 string up to a NUL terminator or the end of the packet. */
  utf8Null(): string {
    const at = this.take(this.remaining);
    let end = this.buf.indexOf(0, at);
    if (end === -1) end = this.buf.length;
    return this.buf.toString('utf8', at, end);
  }

  /** Fixed-width single-byte string, cut at the first NUL. */
  ascii(length: number): string {
    const at = this.take(length);
    let end = this.buf.indexOf(0, at);
    if (end === -1 || end > at + length) end = at + length;
    return this.buf.toString('latin1', at, end);
  }
}
