import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import type { HttpError } from '../src/admin/admin-api.ts';
import { renderChunk, renderMap } from '../src/admin/map-image.ts';
import type { PictureAnswer } from '../src/admin/pictures.ts';
import { pictureOf } from '../src/admin/pictures-thread.ts';
import {
  TileMatrix,
  fileBytes,
  openTiles,
  piecedBytes,
  type MapPatchFiles,
} from '../src/world/tile-matrix.ts';

/**
 * The panel's pictures, drawn on a thread of their own (admin/pictures-thread.ts): the same
 * pictures as the game's own thread would draw, from a map held in memory, left in its files or in
 * pieces of one, and patched; and what becomes of one that cannot be drawn.
 */
const SIDE = 256;
const BLOCKS = (SIDE / 8) ** 2;

/** A map of 256 by 256 tiles with land and statics of every sort, the same each time. */
function terrain(): { land: Buffer; index: Buffer; statics: Buffer } {
  let seed = 5;
  const random = (n: number): number => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    return (seed >>> 8) % n;
  };
  const land = Buffer.alloc(BLOCKS * 196);
  for (let block = 0; block < BLOCKS; block++)
    for (let cell = 0; cell < 64; cell++) {
      land.writeUInt16LE(random(0x4000), block * 196 + 4 + cell * 3);
      land.writeInt8(random(40) - 20, block * 196 + 6 + cell * 3);
    }
  const index = Buffer.alloc(BLOCKS * 12, 0xff);
  const statics = Buffer.alloc(BLOCKS * 7);
  for (let block = 0; block < BLOCKS; block++) {
    index.writeInt32LE(block * 7, block * 12);
    index.writeInt32LE(7, block * 12 + 4);
    statics.writeUInt16LE(random(0x3fff), block * 7);
    statics.writeInt8(random(60) - 20, block * 7 + 4);
  }
  return { land, index, statics };
}

const radarColors = Uint16Array.from({ length: 0x8000 }, (_, i) => (i * 7919) & 0x7fff);
const pixels = (answer: PictureAnswer): Buffer => {
  assert.ok('data' in answer);
  return gunzipSync(answer.data);
};
const drawn = async (tiles: TileMatrix): Promise<[Buffer, Buffer]> => {
  const from = { tiles: tiles.sources(), radarColors };
  const [map, square] = await Promise.all([
    pictureOf({ kind: 'map', ...from, width: SIDE, height: SIDE }),
    pictureOf({ kind: 'square', ...from, cx: 0, cy: 0 }),
  ]);
  return [pixels(map), pixels(square)];
};
const here = (tiles: TileMatrix): [Buffer, Buffer] => [
  renderMap(tiles, radarColors, SIDE, SIDE),
  renderChunk(tiles, radarColors, 0, 0),
];

describe("the panel's pictures, drawn on a thread of their own", () => {
  test('a map is drawn as it is here: held in memory, in its files, in pieces of one, and patched', async () => {
    const { land, index, statics } = terrain();
    const folder = await mkdtemp(join(tmpdir(), 'uojs-pictures-'));
    const file = (name: string): string => join(folder, name);
    const open: TileMatrix[] = [];
    try {
      await writeFile(file('land'), land);
      await writeFile(file('index'), index);
      await writeFile(file('statics'), statics);
      // The land in two pieces, the second first, with something between.
      const half = land.length / 2;
      await writeFile(
        file('pieces'),
        Buffer.concat([land.subarray(half), Buffer.alloc(100), land.subarray(0, half)]),
      );
      const number = (n: number): Buffer => {
        const four = Buffer.alloc(4);
        four.writeInt32LE(n);
        return four;
      };
      const patch: MapPatchFiles = {
        land: { list: number(0), data: land.subarray(196 * 3, 196 * 4) },
        statics: {
          list: number(1),
          index: Buffer.concat([number(0), number(7), number(0)]),
          data: statics.subarray(7 * 9, 7 * 10),
        },
      };
      const held = new TileMatrix(SIDE, land, index, statics);
      const inFiles = new TileMatrix(
        SIDE,
        fileBytes(file('land')),
        fileBytes(file('index')),
        fileBytes(file('statics')),
      );
      const inPieces = new TileMatrix(
        SIDE,
        piecedBytes(file('pieces'), [
          { offset: half + 100, length: half },
          { offset: 0, length: half },
        ]),
        index,
        statics,
      );
      const patched = new TileMatrix(SIDE, land, index, statics, patch);
      open.push(held, inFiles, inPieces, patched);
      const plain = here(held);
      for (const tiles of [held, inFiles, inPieces]) assert.deepEqual(await drawn(tiles), plain);
      assert.notDeepEqual(here(patched)[1], plain[1]);
      assert.deepEqual(await drawn(patched), here(patched));
      // Opened again here, it is another's to close: the first goes on being read.
      openTiles(inFiles.sources()).close();
      assert.deepEqual(here(inFiles), plain);
    } finally {
      for (const tiles of open) tiles.close();
      // The thread has let go of the files it opened: nothing keeps the folder from going.
      await rm(folder, { recursive: true });
    }
  });

  test('one that cannot be drawn fails alone; those asked with it and after it are drawn', async () => {
    const { land, index, statics } = terrain();
    const tiles = new TileMatrix(SIDE, land, index, statics);
    const ask = { kind: 'square', tiles: tiles.sources(), radarColors, cx: 0, cy: 0 } as const;
    const gone = { ...ask, tiles: { ...ask.tiles, land: { path: join(tmpdir(), 'no-such-map') } } };
    const [first, second, third] = await Promise.allSettled([
      pictureOf(ask),
      pictureOf(gone),
      pictureOf(ask),
    ]);
    assert.equal(first.status, 'fulfilled');
    assert.equal(second.status, 'rejected');
    assert.match(String(second.reason), /could not be drawn.*no-such-map/s);
    assert.equal(third.status, 'fulfilled');
    assert.deepEqual(pixels(await pictureOf(ask)), here(tiles)[1]);
  });

  test('so many may wait to be drawn, and one more is told to ask again', async () => {
    const { land, index, statics } = terrain();
    const tiles = new TileMatrix(SIDE, land, index, statics).sources();
    const ask = { kind: 'square', tiles, radarColors, cx: 0, cy: 0 } as const;
    const all = await Promise.allSettled(Array.from({ length: 101 }, () => pictureOf(ask)));
    assert.equal(all.filter((one) => one.status === 'fulfilled').length, 100);
    const last = all[100];
    assert.ok(last?.status === 'rejected' && (last.reason as HttpError).status === 503);
    assert.ok('data' in (await pictureOf(ask)));
  });

  test('the game goes on while a picture is drawn', async () => {
    const { land, index, statics } = terrain();
    const tiles = new TileMatrix(SIDE, land, index, statics);
    const ask = {
      kind: 'map',
      tiles: tiles.sources(),
      radarColors,
      width: 24_000,
      height: 24_000,
    } as const;
    let turns = 0;
    const timer = setInterval(() => turns++, 5);
    try {
      await pictureOf(ask);
    } finally {
      clearInterval(timer);
    }
    assert.ok(turns >= 3, `${turns} turns while it was drawn`);
  });
});
