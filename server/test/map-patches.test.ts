import assert from 'node:assert/strict';
import { readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createLogger } from '../src/log.ts';
import { mapPatches } from '../src/network/outgoing/world.ts';
import { checkClientFolder } from '../src/world/client-folder.ts';
import type { MapDefinition } from '../src/world/definitions.ts';
import { loadClientData } from '../src/world/map-loader.ts';
import { TileMatrix, type MapPatchFiles } from '../src/world/tile-matrix.ts';
import { World } from '../src/world/world.ts';
import { buildTerrain, GRASS, SIZE, WALL, WATER, writeClientData } from './support/terrain.ts';

const BLOCKS = SIZE >> 3;
const blockAt = (x: number, y: number): number => (x >> 3) * BLOCKS + (y >> 3);
const list = (...blocks: number[]): Buffer => {
  const out = Buffer.alloc(blocks.length * 4);
  blocks.forEach((block, i) => out.writeInt32LE(block, i * 4));
  return out;
};
/** A whole land block of one tile at one height, as mapdif holds them. */
const landBlock = (id: number, z: number): Buffer => {
  const out = Buffer.alloc(196);
  for (let cell = 0; cell < 64; cell++) {
    out.writeUInt16LE(id, 4 + cell * 3);
    out.writeInt8(z, 4 + cell * 3 + 2);
  }
  return out;
};
/** stadifi and stadif for the blocks listed, each with the statics given (none: an empty block). */
const staticPatch = (
  ...blocks: { id: number; x: number; y: number; z: number }[][]
): { index: Buffer; data: Buffer } => {
  const index = Buffer.alloc(blocks.length * 12);
  const entries: Buffer[] = [];
  let offset = 0;
  blocks.forEach((statics, i) => {
    index.writeInt32LE(statics.length ? offset : -1, i * 12);
    index.writeInt32LE(statics.length * 7, i * 12 + 4);
    for (const one of statics) {
      const entry = Buffer.alloc(7);
      entry.writeUInt16LE(one.id, 0);
      entry.writeUInt8(one.x & 7, 2);
      entry.writeUInt8(one.y & 7, 3);
      entry.writeInt8(one.z, 4);
      entries.push(entry);
    }
    offset += statics.length * 7;
  });
  return { index, data: Buffer.concat(entries) };
};

/**
 * The patches the tests lay over the test map: the block at 48,48 turned to
 * water five high; a tower put at 50,50; the wall at 12,10 patched away; and
 * a block far outside the map, which is listed and counted but changes nothing.
 */
function patches(): MapPatchFiles {
  return {
    land: {
      list: list(blockAt(48, 48), 99_999),
      data: Buffer.concat([landBlock(WATER, 5), landBlock(WATER, 9)]),
    },
    statics: {
      list: list(blockAt(50, 50), blockAt(12, 10), 99_999),
      ...staticPatch([{ id: 0x444, x: 50, y: 50, z: 7 }], [], [{ id: 0x555, x: 0, y: 0, z: 0 }]),
    },
  };
}

describe('map patch files', () => {
  test('patched blocks of land and statics replace the map’s own, and nothing else changes', () => {
    const { land, staticIndex, statics } = buildTerrain();
    const before = Buffer.from(land);
    const plain = new TileMatrix(SIZE, land, staticIndex, statics);
    const patched = new TileMatrix(SIZE, land, staticIndex, statics, patches());

    assert.deepEqual(plain.patches, { land: 0, statics: 0 });
    // Every block listed is counted, as ServUO counts them: the client is told that many.
    assert.deepEqual(patched.patches, { land: 2, statics: 3 });

    // Land: the whole block, and only it.
    assert.deepEqual([plain.landId(50, 50), plain.landZ(50, 50)], [GRASS, 0]);
    assert.deepEqual([patched.landId(50, 50), patched.landZ(50, 50)], [WATER, 5]);
    assert.deepEqual(
      [patched.landId(48, 55), patched.landId(47, 50), patched.landId(56, 50)],
      [WATER, GRASS, GRASS],
    );
    assert.deepEqual(
      [patched.landId(20, 10), patched.landZ(30, 10)],
      [WATER, 20],
      'the map’s own land elsewhere',
    );
    // The map file is another map's too: it is left as it was read.
    assert.ok(land.equals(before));
    assert.equal(plain.landId(50, 50), GRASS);

    // Statics: a patched block is the patch's, even where the patch has nothing in it.
    assert.deepEqual(patched.staticsAt(50, 50), [{ id: 0x444, z: 7 }]);
    assert.deepEqual(patched.staticsAt(51, 50), []);
    assert.deepEqual(plain.staticsAt(12, 10), [{ id: WALL, z: 0 }]);
    assert.deepEqual(patched.staticsAt(12, 10), []);
    assert.deepEqual(
      patched.staticsAt(20, 30),
      [{ id: WALL, z: 0 }],
      'the map’s own statics elsewhere',
    );
    assert.equal(patched.width, SIZE);
  });

  test('a block listed twice is as its last listing has it, and a short patch file patches what it holds', () => {
    const { land, staticIndex, statics } = buildTerrain();
    const twice = new TileMatrix(SIZE, land, staticIndex, statics, {
      land: {
        list: list(blockAt(48, 48), blockAt(48, 48)),
        data: Buffer.concat([landBlock(WATER, 5), landBlock(GRASS, 11)]),
      },
      statics: {
        list: list(blockAt(50, 50), blockAt(50, 50)),
        ...staticPatch([{ id: 0x444, x: 50, y: 50, z: 7 }], [{ id: 0x666, x: 50, y: 50, z: 1 }]),
      },
    });
    assert.deepEqual([twice.landId(50, 50), twice.landZ(50, 50)], [GRASS, 11]);
    assert.deepEqual(twice.staticsAt(50, 50), [{ id: 0x666, z: 1 }]);

    // A list longer than its data: the blocks there are data for are patched, the rest left.
    const short = new TileMatrix(SIZE, land, staticIndex, statics, {
      land: {
        list: list(blockAt(48, 48), blockAt(8, 8)),
        data: landBlock(WATER, 5),
      },
      statics: {
        list: list(blockAt(50, 50), blockAt(12, 10)),
        ...staticPatch([{ id: 0x444, x: 50, y: 50, z: 7 }]),
      },
    });
    assert.deepEqual([short.landId(50, 50), short.landId(10, 10)], [WATER, GRASS]);
    assert.deepEqual(
      [short.staticsAt(50, 50), short.staticsAt(12, 10)],
      [[{ id: 0x444, z: 7 }], [{ id: WALL, z: 0 }]],
    );
    // Empty patch files are no patch at all.
    const none = new TileMatrix(SIZE, land, staticIndex, statics, {
      land: { list: Buffer.alloc(0), data: Buffer.alloc(0) },
    });
    assert.deepEqual(none.patches, { land: 0, statics: 0 });
  });

  test('Trammel without files of its own is Felucca’s with Trammel’s patches; Felucca keeps to its own', async () => {
    const dir = await writeClientData();
    try {
      const { land, statics } = patches();
      assert.ok(land && statics);
      // Trammel's patch files, named by the map's number, in the mixed case old installs have.
      await writeFile(join(dir, 'MapDifL1.mul'), land.list);
      await writeFile(join(dir, 'mapdif1.mul'), land.data);
      await writeFile(join(dir, 'stadifl1.mul'), statics.list);
      await writeFile(join(dir, 'stadifi1.mul'), statics.index);
      await writeFile(join(dir, 'StaDif1.mul'), statics.data);
      const maps: MapDefinition[] = [
        { id: 0, name: 'Felucca', fileIndex: 0, width: SIZE, height: SIZE },
        {
          id: 1,
          name: 'Trammel',
          fileIndex: 1,
          width: SIZE,
          height: SIZE,
          trammelRules: true,
        },
        { id: 2, name: 'Ilshenar', fileIndex: 2, width: SIZE, height: SIZE },
      ];
      // The folder check counts such a Trammel as there, as the loader draws it: not missing.
      const checked = checkClientFolder(dir, maps, 'uor');
      assert.deepEqual(
        [checked.patched, checked.maps.find((map) => map.id === 1)?.present],
        [true, true],
      );
      assert.ok(
        !checked.problems.some((problem) => /Trammel/.test(problem)),
        checked.problems.join(' '),
      );
      // Without one of its patch files it is not: the check names the one to put there.
      const short = checkClientFolder(
        dir,
        maps,
        'uor',
        (await readdir(dir)).filter((name) => name.toLowerCase() !== 'stadifi1.mul'),
      );
      assert.deepEqual(
        [short.maps.find((map) => map.id === 1)?.present, short.patched],
        [false, false],
      );
      // Nor without mapdif1.mul: still an old client's folder, told which patch to put there.
      const noLand = checkClientFolder(
        dir,
        maps,
        'uor',
        (await readdir(dir)).filter((name) => name.toLowerCase() !== 'mapdif1.mul'),
      );
      assert.ok(
        noLand.problems.some((problem) =>
          /^It lacks the files of Trammel, which the era has: mapdif1\.mul \(/.test(problem),
        ),
        noLand.problems.join(' '),
      );
      assert.ok(
        short.problems.some((problem) =>
          /^It lacks the files of Trammel, which the era has: stadifi1\.mul \(/.test(problem),
        ),
        short.problems.join(' '),
      );
      const world = new World(maps);
      const log = createLogger('silent');
      loadClientData(world, dir, log);
      const lines = log.recent().map((entry) => entry.message);

      const [felucca, trammel] = [world.map(0).tiles, world.map(1).tiles];
      assert.ok(felucca && trammel);
      assert.deepEqual(
        [felucca.landId(50, 50), felucca.staticsAt(12, 10)],
        [GRASS, [{ id: WALL, z: 0 }]],
      );
      assert.deepEqual(
        [
          trammel.landId(50, 50),
          trammel.landZ(50, 50),
          trammel.staticsAt(50, 50),
          trammel.staticsAt(12, 10),
        ],
        [WATER, 5, [{ id: 0x444, z: 7 }], []],
      );
      // A map with no files and no other to be drawn from is still left out.
      assert.equal(world.maps.has(2), false);
      // What clients are told, by the map's number.
      assert.deepEqual(world.mapPatches, [
        { land: 0, statics: 0 },
        { land: 2, statics: 3 },
      ]);
      assert.ok(
        lines.some((line) => /Trammel: no files of its own .* drawn from Felucca/.test(line)),
        lines.join('\n'),
      );
      assert.ok(
        lines.some((line) =>
          /map Trammel loaded \(64x64, with 2 land and 3 static blocks patched\)/.test(line),
        ),
        lines.join('\n'),
      );
      assert.ok(
        lines.some((line) => /map Felucca loaded \(64x64\)/.test(line)),
        lines.join('\n'),
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('beside a Trammel map of its own, patch files are leftovers and are not read', async () => {
    const dir = await writeClientData();
    try {
      const { land, statics } = patches();
      assert.ok(land && statics);
      const terrain = buildTerrain();
      // As a client from 6.0.0.0 on has it: Trammel's own map, and old patch files still lying there for both facets.
      await writeFile(join(dir, 'map1.mul'), terrain.land);
      await writeFile(join(dir, 'staidx1.mul'), terrain.staticIndex);
      await writeFile(join(dir, 'statics1.mul'), terrain.statics);
      for (const id of [0, 1]) {
        await writeFile(join(dir, `mapdifl${id}.mul`), land.list);
        await writeFile(join(dir, `mapdif${id}.mul`), land.data);
        await writeFile(join(dir, `stadifl${id}.mul`), statics.list);
        await writeFile(join(dir, `stadifi${id}.mul`), statics.index);
        await writeFile(join(dir, `stadif${id}.mul`), statics.data);
      }
      const world = new World([
        { id: 0, name: 'Felucca', fileIndex: 0, width: SIZE, height: SIZE },
        { id: 1, name: 'Trammel', fileIndex: 1, width: SIZE, height: SIZE, trammelRules: true },
      ]);
      const log = createLogger('silent');
      loadClientData(world, dir, log);
      for (const id of [0, 1]) {
        const tiles = world.map(id).tiles;
        assert.ok(tiles);
        assert.deepEqual(
          [tiles.landId(50, 50), tiles.staticsAt(50, 50), tiles.staticsAt(12, 10)],
          [GRASS, [], [{ id: WALL, z: 0 }]],
        );
      }
      // Clients are told of none, and so leave their own leftovers alone too.
      assert.deepEqual(world.mapPatches, [
        { land: 0, statics: 0 },
        { land: 0, statics: 0 },
      ]);
      const lines = log.recent().map((entry) => entry.message);
      assert.ok(
        lines.some((line) =>
          /patch files in .* are not read: Trammel has a map of its own/.test(line),
        ),
        lines.join('\n'),
      );
      assert.ok(
        lines.every((line) => !/patched/.test(line)),
        lines.join('\n'),
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('the client is told how many blocks of each map are patched, statics before land, as ServUO tells it', () => {
    const packet = mapPatches([
      { land: 1, statics: 2 },
      { land: 14359, statics: 14344 },
      undefined,
      { land: 0, statics: 7 },
    ]);
    // 0xBF, its length, sub-command 0x18, four maps, then statics and land for each.
    assert.equal(
      packet.toString('hex'),
      [
        'bf',
        '0029',
        '0018',
        '00000004',
        '00000002',
        '00000001',
        '00003808',
        '00003817',
        '00000000',
        '00000000',
        '00000007',
        '00000000',
      ].join(''),
    );
    assert.equal(packet.length, 41);
    // A world whose maps were never read from files tells of none.
    assert.equal(mapPatches([]).subarray(9).toString('hex'), '00'.repeat(32));
  });
});
