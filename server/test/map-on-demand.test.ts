import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { deflateSync } from 'node:zlib';
import {
  TileMatrix,
  fileBytes,
  heldBytes,
  piecedBytes,
  type MapBytes,
} from '../src/world/tile-matrix.ts';
import { legacyMulPieces, loadLegacyMulUop, uopHash } from '../src/world/uop.ts';

/** A map of 128 by 128 blocks: 16,384 of them, twice what a map keeps at hand, each with land of its own. */
const BLOCKS = 128;
const SIZE = BLOCKS * 8;

function bigMap(): { land: Buffer; staticIndex: Buffer; statics: Buffer } {
  const land = Buffer.alloc(BLOCKS * BLOCKS * 196);
  const staticIndex = Buffer.alloc(BLOCKS * BLOCKS * 12);
  const entries: Buffer[] = [];
  let offset = 0;
  for (let block = 0; block < BLOCKS * BLOCKS; block++) {
    for (let cell = 0; cell < 64; cell++) {
      land.writeUInt16LE((block * 7 + cell) & 0x3fff, block * 196 + 4 + cell * 3);
      land.writeInt8((block % 100) - 50, block * 196 + 4 + cell * 3 + 2);
    }
    // Two blocks in three have no statics; the third has one to three.
    const count = block % 3 === 0 ? 1 + (block % 3) + ((block / 3) % 3) : 0;
    staticIndex.writeInt32LE(count ? offset : -1, block * 12);
    staticIndex.writeInt32LE(count * 7, block * 12 + 4);
    for (let i = 0; i < count; i++) {
      const entry = Buffer.alloc(7);
      entry.writeUInt16LE((block + i * 11) & 0xffff, 0);
      entry.writeUInt8((block + i) & 7, 2);
      entry.writeUInt8((block >> 3) & 7, 3);
      entry.writeInt8((block % 60) - 30, 4);
      entries.push(entry);
    }
    offset += count * 7;
  }
  return { land, staticIndex, statics: Buffer.concat(entries) };
}

/** The same every run: tiles all over the map, and now and then one 512 tiles from the last, which is kept in the same places. */
function* tilesToAsk(count: number): Generator<[number, number]> {
  let seed = 12345;
  const next = (): number => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 8; // its low bits soon repeat
  let last: [number, number] = [0, 0];
  for (let i = 0; i < count; i++) {
    if (i % 5 === 4) last = [(last[0] + 512) % SIZE, (last[1] + 512) % SIZE];
    else if (i % 5 === 3) last = [Math.min(SIZE - 1, last[0] + 1), last[1]];
    else last = [next() % SIZE, next() % SIZE];
    yield last;
  }
}

const answers = (tiles: TileMatrix, x: number, y: number): unknown => [
  tiles.landId(x, y),
  tiles.landZ(x, y),
  tiles.staticsAt(x, y),
];

/** A UOP container of these files, as the client's are laid out: one table of entries, then each file after a small header. */
function uop(files: { name: string; data: Buffer; packed?: boolean }[]): Buffer {
  const HEADER = 28;
  const table = Buffer.alloc(12 + files.length * 34);
  table.writeUInt32LE(files.length, 0);
  const parts: Buffer[] = [];
  let at = HEADER + table.length;
  files.forEach(({ name, data, packed }, i) => {
    const stored = packed ? deflateSync(data) : data;
    const own = Buffer.alloc(8); // a header of the file's own, which the entry says the length of
    const e = 12 + i * 34;
    table.writeBigInt64LE(BigInt(at), e);
    table.writeUInt32LE(own.length, e + 8);
    table.writeUInt32LE(stored.length, e + 12);
    table.writeUInt32LE(data.length, e + 16);
    table.writeBigUInt64LE(uopHash(name), e + 20);
    table.writeUInt16LE(packed ? 1 : 0, e + 32);
    parts.push(own, stored);
    at += own.length + stored.length;
  });
  const header = Buffer.alloc(HEADER);
  header.writeUInt32LE(0x0050594d, 0);
  header.writeBigInt64LE(BigInt(HEADER), 12);
  return Buffer.concat([header, table, ...parts]);
}

describe('a map read from its files as it is asked about', () => {
  test('answers as one held whole does, for tiles all over a map twice what it keeps at hand', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'uojs-map-'));
    const { land, staticIndex, statics } = bigMap();
    await writeFile(join(dir, 'map0.mul'), land);
    await writeFile(join(dir, 'staidx0.mul'), staticIndex);
    await writeFile(join(dir, 'statics0.mul'), statics);
    const held = new TileMatrix(SIZE, land, staticIndex, statics);
    const read = new TileMatrix(
      SIZE,
      fileBytes(join(dir, 'map0.mul')),
      fileBytes(join(dir, 'staidx0.mul')),
      fileBytes(join(dir, 'statics0.mul')),
    );
    try {
      assert.equal(read.width, SIZE);
      // What a tile's land and statics should be, worked out apart from either.
      const block = (2 * BLOCKS + 5) * 1;
      assert.deepEqual(
        [read.landId(2 * 8 + 3, 5 * 8 + 1), read.landZ(2 * 8 + 3, 5 * 8 + 1)],
        [(block * 7 + (1 * 8 + 3)) & 0x3fff, (block % 100) - 50],
      );
      for (const [x, y] of tilesToAsk(30_000))
        assert.deepEqual(answers(read, x, y), answers(held, x, y), `at ${x},${y}`);
      assert.deepEqual(answers(read, -1, 5), [0, 0, []]);
      assert.deepEqual(answers(read, SIZE, 5), [0, 0, []]);
      // The whole of it in memory, for work that asks about every tile, says the same.
      const whole = read.whole();
      for (const [x, y] of tilesToAsk(3_000))
        assert.deepEqual(answers(whole, x, y), answers(held, x, y), `at ${x},${y}`);
    } finally {
      read.close();
      await rm(dir, { recursive: true, force: true });
    }
    // Let go of, it reads no more: a tile whose block it had not at hand cannot be asked about.
    assert.throws(() => {
      for (const [x, y] of tilesToAsk(200)) read.landId(x, y);
    }, /was closed/);
  });

  test('keeps the blocks of ground far apart that share their places, and puts out the one asked for longest ago', () => {
    const { land, staticIndex, statics } = bigMap();
    let reads = 0;
    let broken = false;
    const counted = (bytes: Buffer): MapBytes => {
      const held = heldBytes(bytes);
      return {
        length: held.length,
        source: held.source,
        copy(into, at, offset, length) {
          if (broken) throw new Error('the disk is gone');
          reads++;
          held.copy(into, at, offset, length);
        },
        close: () => undefined,
      };
    };
    const tiles = new TileMatrix(SIZE, counted(land), staticIndex, statics);
    const held = new TileMatrix(SIZE, land, staticIndex, statics);
    const ask = (x: number, y: number): void =>
      assert.equal(tiles.landId(x, y), held.landId(x, y), `at ${x},${y}`);
    // Blocks 64 columns or 32 rows apart share their places: four of them at a time stay at hand, however often they are asked for in turn.
    const spots = [0, 1, 2, 3, 4].map((row): [number, number] => [40, row >= 4 ? 512 : row * 256]);
    spots[4] = [40 + 512, 0];
    for (let round = 0; round < 50; round++) for (const [x, y] of spots.slice(0, 4)) ask(x, y);
    assert.equal(reads, 4);
    // The fifth puts out the first asked for, which by now is the second spot: the first was asked for again.
    ask(...(spots[0] as [number, number]));
    ask(...(spots[4] as [number, number]));
    assert.equal(reads, 5);
    for (const at of [0, 2, 3, 4]) ask(...(spots[at] as [number, number]));
    assert.equal(reads, 5);
    // A read that fails leaves nothing in its place: what was put out for it is read again, and so is what it was for.
    broken = true;
    assert.throws(() => ask(...(spots[1] as [number, number])), /disk is gone/);
    assert.throws(() => ask(...(spots[1] as [number, number])), /disk is gone/);
    broken = false;
    for (const [x, y] of spots) ask(x, y);
    // A stretch of 28 blocks by 128, asked about over and over, is read once.
    reads = 0;
    for (let round = 0; round < 3; round++)
      for (let x = 100 * 8; x < 128 * 8; x += 8) for (let y = 0; y < SIZE; y += 8) ask(x, y);
    assert.equal(reads, 28 * 128);
  });

  test('reads a map that lies in pieces inside a UOP container where it lies, and a packed one whole', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'uojs-map-'));
    const { land, staticIndex, statics } = bigMap();
    // Three pieces of unequal length, as the last of a real map's is shorter than the rest.
    const cuts = [0, 6000 * 196, 12000 * 196, land.length];
    const name = (i: number): string => `build/map0legacymul/${String(i).padStart(8, '0')}.dat`;
    const pieces = [0, 1, 2].map((i) => ({
      name: name(i),
      data: land.subarray(cuts[i], cuts[i + 1]),
    }));
    await writeFile(join(dir, 'plain.uop'), uop(pieces));
    await writeFile(
      join(dir, 'packed.uop'),
      uop(pieces.map((piece) => ({ ...piece, packed: true }))),
    );
    const held = new TileMatrix(SIZE, land, staticIndex, statics);
    const where = legacyMulPieces(join(dir, 'plain.uop'), name);
    assert.ok(where);
    assert.deepEqual(
      where.map((piece) => piece.length),
      [6000 * 196, 6000 * 196, land.length - 12000 * 196],
    );
    const bytes = piecedBytes(join(dir, 'plain.uop'), where);
    const read = new TileMatrix(SIZE, bytes, staticIndex, statics);
    try {
      assert.equal(bytes.length, land.length);
      for (const [x, y] of tilesToAsk(20_000))
        assert.deepEqual(answers(read, x, y), answers(held, x, y), `at ${x},${y}`);
      // A run of bytes that crosses from one piece into the next is read from both.
      const across = Buffer.alloc(400);
      bytes.copy(across, 0, 6000 * 196 - 200, 400);
      assert.deepEqual(across, land.subarray(6000 * 196 - 200, 6000 * 196 + 200));

      // Packed pieces cannot be read where they lie: the loader is told so, and unpacks the whole.
      assert.equal(legacyMulPieces(join(dir, 'packed.uop'), name), undefined);
      assert.deepEqual(loadLegacyMulUop(join(dir, 'packed.uop'), name), land);
    } finally {
      read.close();
      await rm(dir, { recursive: true, force: true });
    }
  });
});
