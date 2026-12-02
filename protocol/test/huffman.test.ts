import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { HUFFMAN_TABLE, HuffmanDecoder, compress } from '../src/huffman.ts';

test('table matches the one the game server and its client share', () => {
  // SHA-256 of the 514 values joined with commas: the fixed table every client decodes the server's stream by.
  const digest = createHash('sha256').update(HUFFMAN_TABLE.join(',')).digest('hex');
  assert.equal(digest, '71a14df901147cb4d56551226c4de2a000e3c001c81f52103b815ec51aa81f67');
});

test('table is a complete prefix code', () => {
  let space = 0;
  for (let symbol = 0; symbol <= 256; symbol++)
    space += 2 ** (11 - (HUFFMAN_TABLE[symbol * 2] ?? 0));
  assert.equal(space, 2 ** 11);
  // Building the decode tree throws if any code is a prefix of another.
  assert.doesNotThrow(() => new HuffmanDecoder().decode(compress(Buffer.from([0]))));
});

test('compress then decode returns the input', () => {
  const allBytes = Buffer.from(Array.from({ length: 256 }, (_, i) => i));
  for (const input of [Buffer.alloc(0), Buffer.from([0x55]), allBytes, randomBytes(4096)]) {
    assert.deepEqual(new HuffmanDecoder().decode(compress(input)), input);
  }
});

test('nothing compresses to the code that ends a block alone, padded to a byte', () => {
  // The ending code is 1101, four bits.
  assert.deepEqual(compress(Buffer.alloc(0)), Buffer.from([0xd0]));
  const decoder = new HuffmanDecoder();
  assert.deepEqual(decoder.decode(Buffer.from([0xd0, 0xd0])), Buffer.alloc(0));
  assert.deepEqual(decoder.decode(Buffer.alloc(0)), Buffer.alloc(0));
});

test('a chunk that ends in the middle of a code gives the byte with the next chunk', () => {
  // 0xFF is seven bits (1100010), so the second begins in the first byte and ends in the next.
  const block = compress(Buffer.from([0xff, 0xff]));
  for (let cut = 1; cut < block.length; cut++) {
    const decoder = new HuffmanDecoder();
    const first = decoder.decode(block.subarray(0, cut));
    const second = decoder.decode(block.subarray(cut));
    assert.deepEqual(Buffer.concat([first, second]), Buffer.from([0xff, 0xff]), `cut at ${cut}`);
  }
  // What follows a block's end in its last byte is padding, whatever its bits.
  const padded = Buffer.from(compress(Buffer.from([0x01])));
  padded[padded.length - 1] = (padded[padded.length - 1] ?? 0) | 0x01;
  assert.deepEqual(new HuffmanDecoder().decode(padded), Buffer.from([0x01]));
});

test('decoder handles blocks split across arbitrary chunks', () => {
  const blocks = [randomBytes(37), randomBytes(1), randomBytes(500)];
  const stream = Buffer.concat(blocks.map(compress));
  const decoder = new HuffmanDecoder();
  const parts: Buffer[] = [];
  for (let i = 0; i < stream.length; i += 7) parts.push(decoder.decode(stream.subarray(i, i + 7)));
  assert.deepEqual(Buffer.concat(parts), Buffer.concat(blocks));
});
