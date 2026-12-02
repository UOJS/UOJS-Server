import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateSync } from 'node:zlib';
import { ManualClock } from '../src/clock.ts';
import { readGump } from '../src/gump-packet.ts';
import { PacketReader } from '../src/packet-reader.ts';
import { PacketWriter } from '../src/packet-writer.ts';

test('fixed-length packets are zero-padded and bounded', () => {
  const packet = new PacketWriter(0x82, 2).u8(3).finish();
  assert.deepEqual(packet, Buffer.from([0x82, 0x03]));
  assert.equal(new PacketWriter(0x1b, 37).u32(1).finish().length, 37);
  assert.throws(() => new PacketWriter(0x82, 2).u16(1), RangeError);
});

test('variable-length packets carry their length and grow as needed', () => {
  const packet = new PacketWriter(0xa8).ascii('x'.repeat(200), 200).finish();
  assert.equal(packet.length, 203);
  assert.equal(packet.readUInt16BE(1), 203);

  const filled = new PacketWriter(0xa9).fill(300).u8(7).finish();
  assert.equal(filled.length, 304);
  assert.equal(filled.readUInt8(303), 7);
});

test('strings stop at their NUL or their field, and never read past the packet', () => {
  const packet = Buffer.from([
    0x41, 0x42, 0x00, 0x43, 0x44, 0x45, 0x00, 0x46, 0x00, 0x00, 0x00, 0x47, 0xff,
  ]);
  const reader = new PacketReader(packet);
  // The field is five bytes whatever its NUL; the next has none within it, though one follows.
  assert.equal(reader.ascii(5), 'AB');
  assert.equal(reader.ascii(1), 'E');
  // UTF-16 to its NUL, then again to the end, where an odd byte is left unread.
  assert.equal(reader.unicodeNull(), 'F');
  assert.equal(reader.unicodeNull(), 'G');
  assert.equal(reader.remaining, 1);

  const short = new PacketReader(Buffer.from([0x00, 0x48, 0x49]));
  assert.equal(short.unicodeNull(), 'H');
  assert.equal(short.remaining, 1);
  assert.throws(() => short.ascii(2), RangeError);
  assert.throws(() => short.skip(-1), RangeError);
  assert.equal(short.utf8Null(), 'I');
  assert.equal(short.bytes().length, 0);
});

test('a manual clock is not moved by a timer that was cancelled', () => {
  const clock = new ManualClock();
  const fired: number[] = [];
  clock.setTimer(() => fired.push(clock.now()), 10);
  clock.clearTimer(clock.setTimer(() => fired.push(-1), 50));
  clock.clearTimer(undefined);
  clock.run();
  assert.deepEqual(fired, [10]);
  assert.equal(clock.now(), 10);
  clock.advance(100);
  assert.equal(clock.now(), 110);
});

test('a compressed gump block is not inflated beyond what it says it holds', () => {
  const block = (data: Buffer, said: number): Buffer => {
    const packed = deflateSync(data);
    return new PacketWriter(0xdd)
      .u32(1)
      .u32(2)
      .u32(3)
      .u32(4)
      .u32(packed.length + 4)
      .u32(said)
      .bytes(packed)
      .u32(0)
      .finish();
  };
  const layout = Buffer.from('{ page 0 }\0', 'latin1');
  assert.equal(readGump(block(layout, layout.length)).layout, '{ page 0 }');
  assert.throws(() => readGump(block(Buffer.alloc(1 << 20), 16)), RangeError);
  assert.throws(() => readGump(block(layout, layout.length + 1)), RangeError);
  assert.throws(() => readGump(block(layout, (1 << 20) + 1)), /decoded size limit/);
});

test('values round-trip in big-endian order', () => {
  const packet = new PacketWriter(0xbf)
    .u8(0xab)
    .i8(-2)
    .u16(0xbeef)
    .i16(-300)
    .u32(0xdeadbeef)
    .i32(-1)
    .ascii('Britain', 12)
    .asciiNull('hi')
    .finish();
  assert.deepEqual(packet.subarray(5, 7), Buffer.from([0xbe, 0xef]));

  const reader = new PacketReader(packet, 3);
  assert.equal(reader.u8(), 0xab);
  assert.equal(reader.i8(), -2);
  assert.equal(reader.u16(), 0xbeef);
  assert.equal(reader.i16(), -300);
  assert.equal(reader.u32(), 0xdeadbeef);
  assert.equal(reader.i32(), -1);
  assert.equal(reader.ascii(12), 'Britain');
  assert.equal(reader.remaining, 3);
  assert.throws(() => reader.u32(), RangeError);
});
