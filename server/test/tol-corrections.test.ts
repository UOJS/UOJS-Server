import assert from 'node:assert/strict';
import { copyFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createLogger } from '../src/log.ts';
import { checkClientFolder, staticGraphicsInBlock } from '../src/world/client-folder.ts';
import { loadContent } from '../src/world/content.ts';
import { DEFAULT_MAPS, type MapDefinition } from '../src/world/definitions.ts';
import { TEST_MAPS, nameWindowFiles, writeClientData } from './support/terrain.ts';

/**
 * Time of Legends' part 0: what the client's files must hold for the era,
 * and the things dated wrongly before, put in their own eras.
 */

const TER_MUR = 5;

/**
 * Ter Mur's statics files with one static at a spot: a staidx5.mul whose
 * entry for the spot's block points at a statics5.mul of that one static.
 */
async function terMurStatics(dir: string, x: number, y: number, graphic: number): Promise<void> {
  const height = DEFAULT_MAPS[TER_MUR]!.height;
  const block = (x >> 3) * (height >> 3) + (y >> 3);
  const index = Buffer.alloc((block + 1) * 12);
  for (let i = 0; i < block; i++) index.writeInt32LE(-1, i * 12);
  index.writeInt32LE(0, block * 12);
  index.writeInt32LE(7, block * 12 + 4);
  const statics = Buffer.alloc(7);
  statics.writeUInt16LE(graphic, 0);
  statics.writeUInt8(x & 7, 2);
  statics.writeUInt8(y & 7, 3);
  statics.writeInt8(0, 4);
  await writeFile(join(dir, 'staidx5.mul'), index);
  await writeFile(join(dir, 'statics5.mul'), statics);
}

describe("Time of Legends' client data", () => {
  test("a Time of Legends world asks Ter Mur's map for the Valley of Eodon; an older Ter Mur will not do, and earlier eras do not ask", async () => {
    const dir = await writeClientData();
    try {
      await nameWindowFiles(dir);
      const maps: MapDefinition[] = [{ ...TEST_MAPS[0]! }, DEFAULT_MAPS[TER_MUR]!];
      await copyFile(join(dir, 'map0.mul'), join(dir, 'map5.mul'));
      // Stygian Abyss's Ter Mur: a static of its own art where the Shadowguard's lobby would be.
      await terMurStatics(dir, 501, 2192, 0x3fff);
      assert.deepEqual(
        staticGraphicsInBlock(join(dir, 'staidx5.mul'), join(dir, 'statics5.mul'), 4096, 501, 2192),
        [0x3fff],
      );
      assert.deepEqual(
        staticGraphicsInBlock(join(dir, 'staidx5.mul'), join(dir, 'statics5.mul'), 4096, 700, 2300),
        [],
        'beyond the index',
      );
      const sa = checkClientFolder(dir, maps, 'sa');
      assert.deepEqual([sa.eodon, sa.problems], [undefined, []]);
      // (The test's multis are older than High Seas: that is a problem of its own, asked of every era from it.)
      const valley = (problems: string[]) =>
        problems.filter((one) => !one.startsWith('Its multi files'));
      const old = checkClientFolder(dir, maps, 'tol');
      assert.equal(old.eodon, false);
      assert.deepEqual(valley(old.problems), [
        "Its Ter Mur map is older than Time of Legends: it lacks the Valley of Eodon, which the era has. A Time of Legends client's files (from 7.0.45.65) have it.",
      ]);
      // Time of Legends' Ter Mur: the Shadowguard's statics (0x9B80).
      await terMurStatics(dir, 501, 2192, 0x9b80);
      for (const era of ['tol', 'ej'] as const) {
        const now = checkClientFolder(dir, maps, era);
        assert.deepEqual([now.eodon, valley(now.problems)], [true, []], era);
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('things dated wrongly before, in their own eras', () => {
  const sinceOf = async (path: string): Promise<string | undefined> =>
    ((await import(path)) as { default: { script: { since?: string } } }).default.script.since;

  test("Endless Journey's creatures (Krampus, Publish 103; the Treasures of Khaldun, Publish 101), High Seas' salvage-hook creatures, and the Kotl automatons of Time of Legends; the later tameables", async () => {
    const at = '../scripts/game/creatures/';
    const eras = Object.fromEntries(
      await Promise.all(
        [
          'named/krampus',
          'monsters/humanoids/krampus-minion',
          'named/khal-ankur',
          'named/khaldun-blood',
          'monsters/undead/skelemental-knight',
          'monsters/undead/skelemental-mage',
          'monsters/daemons/shadow-fiend',
          'monsters/sea/hpkraken',
          'monsters/sea/hpsea-serpent',
          'monsters/sea/hpdeep-sea-serpent',
          'monsters/elementals/hpwater-elemental',
          'monsters/constructs/kotl-automaton',
          'monsters/constructs/blackrock-automaton',
          // Ihara Soko is the Treasures of Tokuno's person, kept with the feature.
          '../features/treasures-of-tokuno/people',
          'monsters/sea/triton',
          'animals/wild/eowmu',
          'monsters/undead/skeletal-cat',
          'animals/wild/coconut-crab',
          'animals/wild/hungry-coconut-crab',
          'animals/wild/grubber',
          'animals/wild/lasher',
          'mounts/windrunner',
        ].map(
          async (name) =>
            [
              name.endsWith('treasures-of-tokuno/people') ? 'ihara-soko' : name.split('/').pop(),
              await sinceOf(`${at}${name}.ts`),
            ] as const,
        ),
      ),
    );
    assert.deepEqual(eras, {
      krampus: 'ej',
      'krampus-minion': 'ej',
      'khal-ankur': 'ej',
      'khaldun-blood': 'ej',
      'skelemental-knight': 'ej',
      'skelemental-mage': 'ej',
      'shadow-fiend': 'ej',
      hpkraken: 'hs',
      'hpsea-serpent': 'hs',
      'hpdeep-sea-serpent': 'hs',
      'hpwater-elemental': 'hs',
      'kotl-automaton': 'tol',
      'blackrock-automaton': 'tol',
      'ihara-soko': 'se',
      // Tameables ServUO keeps among the older creatures: Endless Journey's by their words (and the grubber, Publish 105),
      // Time of Legends' the lasher (its words) and the windrunner (its art).
      triton: 'ej',
      eowmu: 'ej',
      'skeletal-cat': 'ej',
      'coconut-crab': 'ej',
      'hungry-coconut-crab': 'ej',
      grubber: 'ej',
      lasher: 'tol',
      windrunner: 'tol',
    });
  });

  test("the catalogue: Endless Journey's cowls, belts, collar, skull weapons, octopus necklace and the rest; Vice vs Virtue's epaulettes High Seas'; the Valley's sets Time of Legends'", async () => {
    const all = (
      await Promise.all(
        ['armour', 'clothing', 'jewellery', 'resources', 'weapons'].map(
          async (file) =>
            (
              (await import(`../scripts/game/items/catalogue/${file}.ts`)) as {
                default: { key: string; script: { since?: string } }[];
              }
            ).default,
        ),
      )
    ).flat();
    const since = (key: string) => all.find((one) => one.key === key)?.script.since ?? 'none';
    const eras = (keys: string[]) => Object.fromEntries(keys.map((key) => [key, since(key)]));
    const ej = [
      'krampus minion earrings',
      'assassins cowl',
      'mages hood',
      'elegant collar',
      'mace belt',
      'sword belt',
      'dagger belt',
      'octopus necklace',
      'skull longsword',
      'skull gnarled staff',
      'gargish skull longsword',
      'gargish skull gnarled staff',
      'jack o lantern helm',
      'ethereal sand',
      'live rock',
      'ocean sapphire',
    ];
    assert.deepEqual(eras(ej), Object.fromEntries(ej.map((key) => [key, 'ej'])));
    assert.deepEqual(eras(['epaulette', 'gargish epaulette']), {
      epaulette: 'hs',
      'gargish epaulette': 'hs',
    });
    assert.deepEqual(
      eras([
        'tiger pelt chest',
        'dragon turtle hide helm',
        'jester shoes',
        'blood of the dark father',
      ]),
      {
        'tiger pelt chest': 'tol',
        'dragon turtle hide helm': 'tol',
        'jester shoes': 'tol',
        'blood of the dark father': 'tol',
      },
    );
  });
});

describe("Time of Legends' house pieces and the Valley's spawns, as the server reads them", () => {
  test('a house piece is named by its piece and drawn as shown; a spawn entry keeps its tribe', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'uojs-tol-content-'));
    try {
      await writeFile(
        join(dir, 'crafts.json'),
        JSON.stringify({
          Tinkering: {
            skill: 'Tinkering',
            recipes: [
              {
                item: 'CraftableMetalHouseDoor',
                itemIds: [1653],
                nameCliloc: 1156080,
                groupCliloc: 1044050,
                since: 'tol',
                skill: [85, 135],
                needs: [{ item: 'IronIngot', itemIds: [0x1bf2], amount: 50 }],
                piece: 'LeftMetalDoor_S_In',
              },
            ],
          },
        }),
      );
      await writeFile(
        join(dir, 'spawns.json'),
        JSON.stringify([
          {
            id: 'eodon:1',
            map: 5,
            x: 700,
            y: 1800,
            z: 0,
            range: 10,
            max: 3,
            minDelay: 300,
            maxDelay: 600,
            entries: [{ kind: 'tribewarrior', max: 3, args: ['Kurak'] }],
            since: 'tol',
          },
        ]),
      );
      const content = loadContent(dir, createLogger('silent'));
      const door = content.crafts['Tinkering']?.recipes.find((r) => r.graphic === 1653);
      assert.deepEqual([door?.label, door?.since], ['left metal door s in', 'tol']);
      assert.deepEqual(content.spawns?.[0]?.entries[0]?.args, ['Kurak']);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
