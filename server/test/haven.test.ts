import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { SETTINGS, ConfigStore, SettingsError } from '../src/admin/settings.ts';
import { clientDataDir, defaultConfig, parseEraDataDirs, validateConfig } from '../src/config.ts';
import { createLogger } from '../src/log.ts';
import { UoServer } from '../src/server.ts';
import { loadContent } from '../src/world/content.ts';
import type { MapDefinition } from '../src/world/definitions.ts';
import { havenOf, havenProblem } from '../src/world/haven.ts';
import { TileMatrix } from '../src/world/tile-matrix.ts';
import { World } from '../src/world/world.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

const HEIGHT = 4096;
const BLOCKS_HIGH = HEIGHT >> 3;
/** A Trammel wide enough to hold the mansion, bare but for a fixture on each tile given. */
function trammel(fixtures: readonly (readonly [number, number])[], width = 3616): TileMatrix {
  const blocks = (width >> 3) * BLOCKS_HIGH;
  const index = Buffer.alloc(blocks * 12, 0xff);
  const entries: Buffer[] = [];
  fixtures.forEach(([x, y], i) => {
    const entry = Buffer.alloc(7);
    entry.writeUInt16LE(0x4fd, 0);
    entry.writeUInt8(x & 7, 2);
    entry.writeUInt8(y & 7, 3);
    entries.push(entry);
    const block = (x >> 3) * BLOCKS_HIGH + (y >> 3);
    index.writeInt32LE(i * 7, block * 12);
    index.writeInt32LE(7, block * 12 + 4);
  });
  return new TileMatrix(HEIGHT, Buffer.alloc(blocks * 196), index, Buffer.concat(entries));
}
const MANSION = [
  [3594, 2585],
  [3600, 2575],
  [3590, 2600],
] as const;
const MAPS: readonly MapDefinition[] = [
  { id: 0, name: 'Felucca', fileIndex: 0, width: 3616, height: HEIGHT },
  { id: 1, name: 'Trammel', fileIndex: 1, width: 3616, height: HEIGHT, trammelRules: true },
];

describe('which Haven the world has', () => {
  test('the map tells: floored where the mansion stands, bare in New Haven\u2019s time, and neither where it is not clear', () => {
    assert.equal(havenOf(trammel(MANSION)), 'old haven');
    assert.equal(havenOf(trammel([])), 'new haven');
    assert.equal(havenOf(trammel(MANSION.slice(0, 2))), undefined);
    // No map files, or a map that does not reach the island.
    assert.equal(havenOf(undefined), undefined);
    assert.equal(havenOf(trammel([], 64)), undefined);
  });

  test('a world has the Haven of its map, and of its era where the map does not tell', () => {
    const world = new World(MAPS);
    assert.deepEqual(
      [world.havenOnMap, world.haven],
      [undefined, 'old haven'],
      'pre-AOS, no map files',
    );
    world.map(1).tiles = trammel([]);
    assert.deepEqual([world.havenOnMap, world.haven], ['new haven', 'new haven']);
    world.map(1).tiles = trammel(MANSION);
    assert.deepEqual([world.havenOnMap, world.haven], ['old haven', 'old haven']);
    // Felucca's files say nothing of it.
    const felucca = new World([MAPS[0] as MapDefinition]);
    felucca.map(0).tiles = trammel(MANSION);
    assert.equal(felucca.havenOnMap, undefined);
  });

  test('a map whose Haven is not the era\u2019s is told of; one that is, or does not tell, is not', () => {
    assert.match(
      havenProblem('new haven', 'aos') ?? '',
      /New Haven, which came after Age of Shadows.*before client 6\.0\.0\.0/,
    );
    assert.match(havenProblem('new haven', 'lbr') ?? '', /came after Lord Blackthorn's Revenge/);
    assert.match(
      havenProblem('old haven', 'ml') ?? '',
      /Mondain's Legacy has New Haven.*from client 6\.0\.0\.0 on/,
    );
    assert.deepEqual(
      [
        havenProblem('old haven', 'aos'),
        havenProblem('old haven', 'uor'),
        havenProblem('new haven', 'ml'),
        havenProblem('new haven', 'ej'),
        havenProblem(undefined, 'aos'),
        havenProblem(undefined, 'ml'),
      ],
      [undefined, undefined, undefined, undefined, undefined, undefined],
    );
  });

  test('of what is placed for one Haven alone, the content keeps what is for the world\u2019s', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'uojs-haven-content-'));
    try {
      const spot = (x: number, y: number) => ({ x, y, z: 0, map: 1 });
      const point = (id: string, place?: string) => ({
        id,
        name: id,
        map: 1,
        x: 3500,
        y: 2570,
        z: 0,
        range: 5,
        max: 1,
        minDelay: 1,
        maxDelay: 2,
        entries: [{ kind: 'banker', max: 1 }],
        ...(place ? { place } : {}),
      });
      const list = (file: string, place?: string) => ({
        file,
        maps: [1],
        type: 'Static',
        graphic: 1,
        spots: [[1, 2, 3]],
        ...(place ? { place } : {}),
      });
      await writeFile(
        join(dir, 'regions.json'),
        JSON.stringify([
          {
            name: 'New Haven',
            map: 1,
            kind: 'town',
            guarded: true,
            rects: [[3423, 2480, 111, 143]],
            place: 'new haven',
          },
          { name: 'Britain', map: 1, kind: 'town', guarded: true, rects: [[1, 1, 5, 5]] },
        ]),
      );
      await writeFile(
        join(dir, 'spawns.json'),
        JSON.stringify([point('new', 'new haven'), point('old', 'old haven'), point('both')]),
      );
      await writeFile(
        join(dir, 'teleporters.json'),
        JSON.stringify([
          { from: spot(3508, 2777), to: spot(5912, 355), place: 'new haven' },
          { from: spot(5260, 1841), to: spot(3613, 2592), place: 'old haven' },
          { from: spot(1, 1), to: spot(2, 2) },
        ]),
      );
      await writeFile(
        join(dir, 'decoration.json'),
        JSON.stringify({
          lists: [
            list('Trammel/haven.cfg', 'old haven'),
            list('Trammel/NewHaven.cfg', 'new haven'),
            list('Trammel/OldHaven.cfg'),
          ],
          books: {},
          classes: {},
        }),
      );
      const log = createLogger('silent');
      const read = (haven?: 'old haven' | 'new haven') => {
        const content = loadContent(dir, log, haven);
        return [
          content.regions.map((r) => r.name),
          content.spawns?.map((p) => p.id),
          content.teleporters?.map((t) => t.from.x),
          content.decoration?.lists.map((l) => l.file),
        ];
      };
      assert.deepEqual(read('old haven'), [
        ['Britain'],
        ['old', 'both'],
        [5260, 1],
        ['Trammel/haven.cfg', 'Trammel/OldHaven.cfg'],
      ]);
      assert.deepEqual(read('new haven'), [
        ['New Haven', 'Britain'],
        ['new', 'both'],
        [3508, 1],
        ['Trammel/NewHaven.cfg', 'Trammel/OldHaven.cfg'],
      ]);
      // Read without saying which, as a tool might: everything.
      assert.deepEqual(read()[1], ['new', 'old', 'both']);
      const said = log.recent().map((entry) => entry.message);
      assert.ok(
        said.some((line) =>
          /^4 regions, teleporters, spawn points and lists of decoration left out: they are for New Haven, and this world's map has Haven as it was before it$/.test(
            line,
          ),
        ),
        said.join('\n'),
      );
      assert.ok(
        said.some((line) =>
          /^3 regions.* left out: they are for Haven as it was before New Haven, and this world's map has New Haven$/.test(
            line,
          ),
        ),
        said.join('\n'),
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('client data folders by era', () => {
  test('era=folder pairs, joined by semicolons; what is not that is refused, and says why', () => {
    assert.deepEqual(
      [...parseEraDataDirs(' aos = D:\\UO\\Age of Shadows ;ML=/srv/uo/ml; ')],
      [
        ['aos', 'D:\\UO\\Age of Shadows'],
        ['ml', '/srv/uo/ml'],
      ],
    );
    assert.deepEqual([...parseEraDataDirs(null)], []);
    assert.deepEqual([...parseEraDataDirs('  ')], []);
    assert.throws(
      () => parseEraDataDirs('kr=D:\\UO'),
      /"kr" is not an era: the eras are t2a, uor, td, lbr, aos, se, ml, sa, hs, tol, ej/,
    );
    assert.throws(() => parseEraDataDirs('D:\\UO'), /is not an era/);
    assert.throws(() => parseEraDataDirs('aos='), /no folder is given for aos/);
    assert.throws(() => parseEraDataDirs('aos=a; aos=b'), /aos is given a folder twice/);
    assert.throws(
      () => validateConfig({ ...defaultConfig, eraDataDirs: 'nope=x' }),
      /^Error: eraDataDirs: "nope" is not an era/,
    );
  });

  test('a world is read from its era\u2019s folder, or the latest before it that has one, or the client data folder', () => {
    const config = { uoDataDir: 'main', eraDataDirs: 'uor=old; aos=aos; ml=ml' };
    assert.deepEqual(clientDataDir(config, 't2a'), { dir: 'main' });
    assert.deepEqual(clientDataDir(config, 'uor'), { dir: 'old', era: 'uor' });
    assert.deepEqual(clientDataDir(config, 'lbr'), { dir: 'old', era: 'uor' });
    assert.deepEqual(clientDataDir(config, 'aos'), { dir: 'aos', era: 'aos' });
    assert.deepEqual(clientDataDir(config, 'se'), { dir: 'aos', era: 'aos' });
    assert.deepEqual(clientDataDir(config, 'ej'), { dir: 'ml', era: 'ml' });
    assert.deepEqual(clientDataDir({ uoDataDir: null, eraDataDirs: null }, 'aos'), { dir: null });
    assert.deepEqual(clientDataDir({ uoDataDir: null, eraDataDirs: 'ml=ml' }, 'aos'), {
      dir: null,
    });
  });

  test('it is a setting like the others: checked when changed, and read at the next start', () => {
    const spec = SETTINGS.find((one) => one.key === 'eraDataDirs');
    assert.deepEqual(
      [spec?.section, spec?.type, spec?.applies, spec?.optional],
      ['Game data', 'text', 'restart', true],
    );
    const settings = new ConfigStore({ ...defaultConfig }, undefined);
    assert.throws(
      () => settings.update({ eraDataDirs: 'kr=D:\\UO' }),
      (error: unknown) =>
        error instanceof SettingsError &&
        /Client data folders by era: "kr" is not an era/.test(error.message),
    );
    assert.deepEqual(settings.update({ eraDataDirs: 'aos=D:\\UO\\AOS' }), {
      now: [],
      afterRestart: ['Client data folders by era'],
    });
    assert.equal(settings.values()['eraDataDirs'], 'aos=D:\\UO\\AOS');
    // Longer than a single path may be, and emptied again.
    const long = ['uor', 'aos', 'ml'].map((era) => `${era}=D:\\${'x'.repeat(200)}`).join('; ');
    settings.update({ eraDataDirs: long });
    assert.equal(settings.values()['eraDataDirs'], long);
    settings.update({ eraDataDirs: '' });
    assert.equal(settings.values()['eraDataDirs'], null);
  });

  test('the server reads the maps from the folder of the world\u2019s era, and says so', async () => {
    const [uoDataDir, dataDir] = [
      await writeClientData(),
      await mkdtemp(join(tmpdir(), 'uojs-era-data-')),
    ];
    const base = {
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent' as const,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
    };
    try {
      // A new world is pre-AOS (Lord Blackthorn's Revenge): Renaissance's folder serves it, Age of Shadows' does not.
      const served = await UoServer.create({
        ...base,
        eraDataDirs: `uor=${uoDataDir}; aos=${join(uoDataDir, 'nowhere')}`,
      });
      assert.ok(served.ctx.world.map(0).tiles, 'the maps were read');
      assert.ok(
        served.ctx.log
          .recent()
          .some(
            (entry) =>
              entry.message ===
              `client data read from ${uoDataDir}, the folder given for Renaissance`,
          ),
      );
      await served.stop();
      const unserved = await UoServer.create({ ...base, eraDataDirs: `aos=${uoDataDir}` });
      assert.equal(unserved.ctx.world.map(0).tiles, undefined);
      assert.ok(
        unserved.ctx.log
          .recent()
          .some((entry) => entry.level === 'warn' && /uoDataDir is not set/.test(entry.message)),
      );
      await unserved.stop();
    } finally {
      await rm(uoDataDir, { recursive: true, force: true });
      await rm(dataDir, { recursive: true, force: true });
    }
  });
});
