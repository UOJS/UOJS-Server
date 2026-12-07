import assert from 'node:assert/strict';
import { mkdtemp, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { checkHostedClient } from '../src/login/client-check.ts';
import { ERAS } from '../src/world/eras.ts';

/** A file of the size a real client's is, empty inside: the check looks at names and sizes. */
async function sized(dir: string, name: string, bytes: number): Promise<void> {
  await writeFile(join(dir, name), '');
  await truncate(join(dir, name), bytes);
}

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
  });

  after(() => rm(dir, { recursive: true, force: true }));

  test('say for each era, and each running shard by its era, what the files lack', () => {
    const shards = [{ name: 'Sosaria', era: 'sa', eraName: 'Stygian Abyss' }];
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

  test("a later client's Trammel is whole: what an older era would place differently is that era's to say", async () => {
    // Trammel's own files, with nothing of the old Haven in them: as every client since 6.0.0.0 has.
    await sized(dir, 'map1.mul', 77_070_336);
    await sized(dir, 'staidx1.mul', 1_200_000);
    await sized(dir, 'statics1.mul', 1_200_000);
    const check = checkHostedClient(dir);
    assert.equal(check.valid, true, check.problems.join(' '));
    assert.match(check.eras[0]?.problems.join(' ') ?? '', /New Haven/);
  });

  test('files cut short fail every era alike', async () => {
    await sized(dir, 'tiledata.mul', 10);
    const check = checkHostedClient(dir, [
      { name: 'Sosaria', era: 'sa', eraName: 'Stygian Abyss' },
    ]);
    assert.equal(check.valid, false);
    assert.match(check.problems.join(' '), /tiledata\.mul is too small/);
    for (const era of check.eras) assert.deepEqual(era.problems, check.problems);
    assert.deepEqual(check.shards[0]?.problems, check.problems);
  });
});
