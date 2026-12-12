import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { checkHostedClient, shardClientDir } from '../src/login/client-check.ts';
import { ERAS } from '../src/world/eras.ts';

/** A file of the size a real client's is, empty inside: the check looks at names and sizes. */
async function sized(dir: string, name: string, bytes: number): Promise<void> {
  await writeFile(join(dir, name), '');
  await truncate(join(dir, name), bytes);
}

/** An older client's pictures and fonts, which windows are laid out by. */
const WINDOW_FILES = [
  ...['art.mul', 'artidx.mul', 'gumpart.mul', 'gumpidx.mul'],
  ...['fonts.mul', 'unifont.mul', 'unifont1.mul', 'unifont2.mul'],
];

describe("a hosted service's client files, looked at", () => {
  let dir = '';

  before(async () => {
    dir = await mkdtemp(join(tmpdir(), 'uojs-client-check-'));
    // Felucca's files alone, as The Second Age asks: no later lands.
    await sized(dir, 'tiledata.mul', 1_500_000);
    await sized(dir, 'radarcol.mul', 65_536);
    await sized(dir, 'map0.mul', 77_070_336);
    await sized(dir, 'staidx0.mul', 1_200_000);
    await sized(dir, 'statics0.mul', 1_200_000);
    for (const name of WINDOW_FILES) await sized(dir, name, 1);
  });

  after(() => rm(dir, { recursive: true, force: true }));

  test('say for each era, and each running shard by its era, what the files lack', () => {
    const shards = [{ name: 'Sosaria', folder: 'sosaria', era: 'sa', eraName: 'Stygian Abyss' }];
    const check = checkHostedClient(dir, shards);
    assert.equal(check.valid, true, check.problems.join(' '));
    assert.deepEqual(
      check.eras.map((era) => era.key),
      ERAS.map((era) => era.key),
    );
    assert.deepEqual(check.eras[0]?.problems, [], 'the earliest era has all it needs');
    const sa = check.eras.find((era) => era.key === 'sa');
    assert.match(sa?.problems.join(' ') ?? '', /Ter Mur/, 'Stygian Abyss wants Ter Mur');
    assert.equal(check.shards.length, 1);
    assert.equal(check.shards[0]?.name, 'Sosaria');
    assert.deepEqual(check.shards[0]?.problems, sa?.problems, 'a shard is held to its own era');
  });

  test('without pictures and fonts a shard is let run, but every era and shard is told which to put there', async () => {
    const gone = ['artidx.mul', 'unifont1.mul'];
    // One not there, and one sent there empty.
    await rm(join(dir, gone[0]!));
    await sized(dir, gone[1]!, 0);
    try {
      const check = checkHostedClient(dir, [
        { name: 'Sosaria', folder: 'sosaria', era: 't2a', eraName: 'The Second Age' },
      ]);
      assert.equal(check.valid, true);
      const told = [
        'It lacks pictures or fonts that windows are laid out by, so their buttons and words are out of place: artLegacyMUL.uop (or art.mul and artidx.mul) and unifont1.mul.',
      ];
      assert.deepEqual(check.eras[0]?.problems, told);
      assert.deepEqual(check.shards[0]?.problems, told);
      assert.ok(check.eras.every((era) => era.problems.includes(told[0]!)));
    } finally {
      for (const name of gone) await sized(dir, name, 1);
    }
  });

  test("a folder without Felucca's files is told which of them to put there", async () => {
    const part = await mkdtemp(join(tmpdir(), 'uojs-client-part-'));
    try {
      await sized(part, 'tiledata.mul', 1_500_000);
      await sized(part, 'radarcol.mul', 65_536);
      await sized(part, 'staidx0.mul', 1_200_000);
      const check = checkHostedClient(part);
      assert.equal(check.valid, false);
      assert.deepEqual(check.problems, [
        'It lacks the files of Felucca, which every shard needs: map0LegacyMUL.uop (or map0.mul) and statics0.mul.',
      ]);
    } finally {
      await rm(part, { recursive: true, force: true });
    }
  });

  test("a later client's Trammel is whole: what an older era would place differently is that era's to say", async () => {
    // Trammel's own files, with nothing of the old Haven in them: as every client since 6.0.0.0 has.
    await sized(dir, 'map1.mul', 77_070_336);
    await sized(dir, 'staidx1.mul', 1_200_000);
    await sized(dir, 'statics1.mul', 1_200_000);
    const check = checkHostedClient(dir);
    assert.equal(check.valid, true, check.problems.join(' '));
    assert.match(check.eras[0]?.problems.join(' ') ?? '', /New Haven/);
  });

  test("each shard's own folder is said, and a running shard is held to the files it reads", async () => {
    const own = join(dir, 'clients');
    await mkdir(join(own, 'sosaria'), { recursive: true });
    await mkdir(join(own, 'britain'), { recursive: true });
    // Sosaria's own: a whole client, Ter Mur's files and all. Britain's: an upload cut short.
    for (const [name, bytes] of [
      ['tiledata.mul', 1_500_000],
      ['radarcol.mul', 65_536],
      ['map0.mul', 77_070_336],
      ['staidx0.mul', 1_200_000],
      ['statics0.mul', 1_200_000],
    ] as const)
      await sized(join(own, 'sosaria'), name, bytes);
    await sized(join(own, 'britain'), 'tiledata.mul', 10);
    const check = checkHostedClient(
      dir,
      [
        { name: 'Sosaria', folder: 'sosaria', era: 't2a', eraName: 'The Second Age' },
        { name: 'Britain', folder: 'britain', era: 't2a', eraName: 'The Second Age' },
      ],
      own,
    );
    assert.deepEqual(
      check.own.map((folder) => [folder.folder, folder.valid]),
      [
        ['britain', false],
        ['sosaria', true],
      ],
    );
    assert.match(check.own[0]?.problems.join(' ') ?? '', /tiledata.mul is too small/);
    assert.deepEqual(
      check.shards.map((shard) => [shard.name, shard.own]),
      [
        ['Sosaria', true],
        ['Britain', false],
      ],
      "Britain's own will not do: it reads the service's",
    );
    assert.deepEqual(shardClientDir(dir, own, 'sosaria'), {
      dir: join(own, 'sosaria'),
      own: true,
      fellBack: null,
    });
    const britain = shardClientDir(dir, own, 'britain');
    assert.equal(britain.dir, dir);
    assert.match(britain.fellBack?.join(' ') ?? '', /too small/);
    assert.deepEqual(shardClientDir(dir, own, 'trinsic'), { dir, own: false, fellBack: null });
    await rm(own, { recursive: true });
  });

  test('files cut short fail every era alike', async () => {
    await sized(dir, 'tiledata.mul', 10);
    const check = checkHostedClient(dir, [
      { name: 'Sosaria', folder: 'sosaria', era: 'sa', eraName: 'Stygian Abyss' },
    ]);
    assert.equal(check.valid, false);
    assert.match(check.problems.join(' '), /tiledata\.mul is too small/);
    for (const era of check.eras) assert.deepEqual(era.problems, check.problems);
    assert.deepEqual(check.shards[0]?.problems, check.problems);
  });
});
