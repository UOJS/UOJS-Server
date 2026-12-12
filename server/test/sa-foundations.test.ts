import assert from 'node:assert/strict';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { UoClient } from '@uojs/client';
import type { Being, Spot } from '../src/scripting/index.ts';
import { defaultConfig, type Config } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import type { Region } from '../src/world/content.ts';
import { checkClientFolder } from '../src/world/client-folder.ts';
import {
  DEFAULT_MAPS,
  DEFAULT_START_CITIES,
  startCitiesNow,
  type MapDefinition,
  type StartCity,
} from '../src/world/definitions.ts';
import { eraChangeProblem, eraOf, type EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { RUNE } from '../src/world/spellbook.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { TEST_CITIES, TEST_MAPS, nameWindowFiles, writeClientData } from './support/terrain.ts';

/**
 * Stygian Abyss's foundations: the era, Ter Mur as the sixth
 * map with its regions, travel rules, moongates and start city, its
 * creatures, and Ilhenir's champion spawn in Bedlam.
 */

const MAGERY = SKILL_NAMES.indexOf('Magery');
const S = { teleport: 22, recall: 32, mark: 45 } as const;
const [FEL, TRAM, MALAS, TER_MUR] = [0, 1, 3, 5];
const at = (map: number, x: number, y: number, z = 0) => ({ map, x, y, z });

/** Ter Mur's regions as the extractor gives them (lib/regions.mjs), a few of them. */
const REGIONS: Region[] = [
  { name: 'Abyss', map: TER_MUR, kind: 'dungeon', guarded: false, rects: [[301, 328, 775, 474]] },
  {
    name: 'Underworld',
    map: TER_MUR,
    kind: 'dungeon',
    guarded: false,
    rects: [[898, 808, 382, 423]],
  },
  {
    name: 'Toxic Desert',
    map: TER_MUR,
    kind: 'area',
    guarded: false,
    rects: [[1010, 2929, 146, 120]],
    type: 'wilds',
  },
  { name: 'Royal City', map: TER_MUR, kind: 'town', guarded: true, rects: [[624, 3296, 303, 287]] },
  {
    name: 'Tomb of Kings',
    map: TER_MUR,
    kind: 'dungeon',
    guarded: false,
    rects: [[0, 14, 182, 246]],
  },
  {
    name: 'KotlCity',
    map: TER_MUR,
    kind: 'dungeon',
    guarded: false,
    rects: [[435, 2270, 240, 220]],
    since: 'tol',
  },
];

/** A world of the era with the game's maps at their own size and no terrain, Ter Mur's regions, and creatures if asked. */
async function world(era: EraKey, kinds: readonly string[] = []) {
  const s = scene();
  for (const map of DEFAULT_MAPS) s.world.maps.set(map.id, { ...map, tiles: undefined });
  s.world.content = { ...s.world.content, regions: REGIONS };
  const wanted = new Set(kinds.map((key) => key.replaceAll(' ', '')));
  if (wanted.size > 0)
    for (const kind of await bestiary()) if (wanted.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const where = (m: Mobile): number[] => [m.map, m.x, m.y];
  const person = (serial: number, spot: Spot) => {
    const m = s.person(serial, `P${serial}`, 10, 10, { [MAGERY]: 100 });
    s.world.relocate(m, { z: 0, map: 0, ...spot });
    return m;
  };
  const rune = (m: Mobile, mark: { map: number; x: number; y: number }) => {
    const pack = s.world.items.equippedOn(m.serial, 21);
    const made = s.world.items.create(RUNE, {
      kind: 'container',
      parent: pack?.serial ?? 0,
      x: 1,
      y: 1,
    });
    s.world.items.setData(made, { mark: { z: 0, ...mark } });
    return made;
  };
  const told = (m: Mobile, spell: number, target?: Parameters<typeof s.cast>[2]): string[] =>
    withLuck(0, () => {
      s.clock.advance(4000);
      return s.cast(m, spell, target);
    });
  return { s, engine, being, where, person, rune, told };
}

describe('Stygian Abyss: the era and Ter Mur', () => {
  test('Stygian Abyss is built: a world may move to it, and is told what it brings; and the eras after it are built too', () => {
    assert.equal(eraOf('sa').state, 'built');
    assert.match(eraOf('sa').about, /^The Stygian Abyss rules:/);
    assert.match(eraOf('sa').about, /Ter Mur/);
    assert.equal(eraChangeProblem('ml', 'sa', true), undefined);
    assert.equal(eraChangeProblem('lbr', 'sa', false), undefined);
    assert.equal(eraChangeProblem('sa', 'hs', true), undefined);
    assert.match(eraOf('hs').about, /^The High Seas rules:/);
    assert.equal(eraChangeProblem('hs', 'tol', true), undefined);
    assert.equal(eraChangeProblem('tol', 'ej', true), undefined);
    assert.match(eraChangeProblem('sa', 'ml', true) ?? '', /forward only/);
  });

  test("Ter Mur is the sixth map: 1280 by 4096 from the client's map5 files, Trammel's rules, open from Stygian Abyss", async () => {
    const terMur = DEFAULT_MAPS.find((map) => map.id === TER_MUR);
    assert.deepEqual(
      [terMur?.name, terMur?.fileIndex, terMur?.width, terMur?.height, terMur?.trammelRules],
      ['Ter Mur', 5, 1280, 4096, true],
    );
    assert.equal(terMur?.since, 'sa');

    const ml = await world('ml');
    const a = ml.person(1, at(TRAM, 30, 30));
    assert.equal(ml.s.world.mapOpen(TER_MUR), false, "not in Mondain's Legacy");
    assert.equal(ml.engine.teleport(ml.being(a), at(TER_MUR, 738, 3486, -19)), false);

    const sa = await world('sa');
    const [b, c] = [sa.person(1, at(TER_MUR, 700, 3400)), sa.person(2, at(TER_MUR, 701, 3400))];
    assert.equal(sa.s.world.mapOpen(TER_MUR), true);
    assert.equal(
      sa.engine.forbidden('harm', sa.being(b), sa.being(c)),
      'You can not perform negative acts on your target.',
      "Trammel's rules",
    );
  });

  test("the client folder: Stygian Abyss asks for Ter Mur's files (the UOP map or map5.mul, statics5 and staidx5); earlier eras do not", async () => {
    const dir = await writeClientData();
    try {
      await nameWindowFiles(dir);
      const maps: MapDefinition[] = [{ ...TEST_MAPS[0]! }, DEFAULT_MAPS[TER_MUR]!];
      const without = checkClientFolder(dir, maps, 'sa');
      assert.deepEqual(
        [without.maps.find((map) => map.id === TER_MUR)?.present, without.problems],
        [
          false,
          [
            'It lacks the files of Ter Mur, which the era has: map5LegacyMUL.uop (or map5.mul), staidx5.mul and statics5.mul.',
          ],
        ],
      );
      // Only what is still missing is named.
      await copyFile(join(dir, 'staidx0.mul'), join(dir, 'staidx5.mul'));
      assert.deepEqual(checkClientFolder(dir, maps, 'sa').problems, [
        'It lacks the files of Ter Mur, which the era has: map5LegacyMUL.uop (or map5.mul) and statics5.mul.',
      ]);
      assert.deepEqual(checkClientFolder(dir, maps, 'ml').problems, []);
      for (const [from, to] of [
        ['map0.mul', 'map5LegacyMUL.uop'],
        ['staidx0.mul', 'staidx5.mul'],
        ['statics0.mul', 'statics5.mul'],
      ] as const)
        await copyFile(join(dir, from), join(dir, to));
      const withIt = checkClientFolder(dir, maps, 'sa');
      assert.deepEqual(
        [withIt.maps.find((map) => map.id === TER_MUR)?.present, withIt.problems],
        [true, []],
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test("Ter Mur's places: the Abyss, the Underworld and the Tomb of Kings dark dungeons; its open land neither dark nor a dungeon; the Royal City guarded; the Valley of Eodon's not yet", async () => {
    const { engine, s } = await world('sa');
    const light = s.world.services.get('light-cycle') as unknown as {
      levelAt(at: Spot): number;
    };
    assert.deepEqual(
      [
        engine.placeAt(at(TER_MUR, 500, 500))?.name,
        engine.placeAt(at(TER_MUR, 1000, 1000))?.kind,
        engine.placeAt(at(TER_MUR, 50, 100))?.name,
        engine.placeAt(at(TER_MUR, 1050, 2950)),
        engine.areasAt(at(TER_MUR, 1050, 2950)).map((area) => [area.name, area.type]),
        engine.placeAt(at(TER_MUR, 738, 3486))?.guarded,
        engine.placeAt(at(TER_MUR, 500, 2300)),
      ],
      [
        'Abyss',
        'dungeon',
        'Tomb of Kings',
        undefined,
        [['Toxic Desert', 'wilds']],
        true,
        undefined,
      ],
    );
    assert.equal(light.levelAt(at(TER_MUR, 500, 500)), 26);
    assert.notEqual(light.levelAt(at(TER_MUR, 1050, 2950)), 26);
  });

  test("travel: out of Ter Mur's dungeons by Recall but never into them; the Tomb of Kings Recall out only; its open land open to all of it", async () => {
    const w = await world('sa');
    const { s, told, where, person, rune } = w;
    const mage = person(1, at(TER_MUR, 1050, 2950));
    const city = rune(mage, at(TER_MUR, 738, 3486));
    const abyss = rune(mage, at(TER_MUR, 500, 500));

    // From the open land, to the Royal City: it goes.
    told(mage, S.recall, city);
    assert.deepEqual(where(mage), [TER_MUR, 738, 3486]);
    // Into the Abyss: never.
    assert.ok(told(mage, S.recall, abyss).includes('You are not allowed to travel there.'));
    assert.deepEqual(where(mage), [TER_MUR, 738, 3486]);

    // In the Abyss: no Mark; teleported about in; recalled out.
    s.world.relocate(mage, at(TER_MUR, 500, 500));
    const fresh = rune(mage, at(TER_MUR, 1, 1));
    assert.ok(told(mage, S.mark, fresh).includes('Thy spell doth not appear to work...'));
    told(mage, S.teleport, { x: 502, y: 500 });
    assert.deepEqual(where(mage), [TER_MUR, 502, 500]);
    told(mage, S.recall, city);
    assert.deepEqual(where(mage), [TER_MUR, 738, 3486]);

    // In the Tomb of Kings: no Teleport, but Recall out.
    s.world.relocate(mage, at(TER_MUR, 50, 100));
    assert.ok(
      told(mage, S.teleport, { x: 52, y: 100 }).includes('Thy spell doth not appear to work...'),
    );
    assert.deepEqual(where(mage), [TER_MUR, 50, 100]);
    told(mage, S.recall, city);
    assert.deepEqual(where(mage), [TER_MUR, 738, 3486]);

    // In the Underworld's Maze of Death: nothing out.
    s.world.relocate(mage, at(TER_MUR, 1060, 1000));
    assert.ok(told(mage, S.recall, city).includes('Thy spell doth not appear to work...'));
    assert.deepEqual(where(mage), [TER_MUR, 1060, 1000]);
  });

  test('public moongates in the Royal City and the Holy City from Stygian Abyss, offered with every other facet', async () => {
    type Gates = { gates(): { map: number; facet: string; towns: { name: string }[] }[] };
    const gates = async (era: EraKey) =>
      ((await world(era)).s.world.services.get('public-moongates') as unknown as Gates).gates();
    assert.equal(
      (await gates('ml')).some((one) => one.map === TER_MUR),
      false,
    );
    const sa = await gates('sa');
    assert.equal(sa.find((one) => one.map === TER_MUR)?.facet, 'Ter Mur');
    assert.deepEqual(
      sa.find((one) => one.map === TER_MUR)?.towns.map((town) => town.name),
      ['Royal City', 'Holy City'],
    );
    assert.deepEqual(
      sa.map((one) => one.map),
      [TRAM, FEL, 2, MALAS, 4, TER_MUR],
    );
  });
});

describe('Stygian Abyss: the Royal City as a start city', () => {
  test("offered from Stygian Abyss where Ter Mur is open, at its inn; not before it, nor where the client folder lacks Ter Mur's files", () => {
    const royal = (cities: StartCity[]) => cities.find((city) => city.city === 'Royal City');
    const all = () => true;
    assert.equal(
      royal(startCitiesNow(DEFAULT_START_CITIES, { era: 'ml', mapOpen: all })),
      undefined,
    );
    const sa = startCitiesNow(DEFAULT_START_CITIES, { era: 'sa', mapOpen: all });
    assert.equal(sa.length, 11);
    assert.deepEqual(
      [sa.at(-1)?.city, sa.at(-1)?.building, sa.at(-1)?.description, sa.at(-1)?.map],
      ['Royal City', 'Royal City Inn', 1150169, TER_MUR],
    );
    assert.deepEqual([sa.at(-1)?.x, sa.at(-1)?.y, sa.at(-1)?.z], [738, 3486, -19]);
    // Without Ter Mur, it is not offered; Trammel's cities go to Felucca as ever.
    const noTerMur = startCitiesNow(DEFAULT_START_CITIES, {
      era: 'sa',
      mapOpen: (id) => id !== TER_MUR && id !== TRAM,
    });
    assert.equal(royal(noTerMur), undefined);
    assert.equal(noTerMur.length, 10);
    assert.ok(noTerMur.every((city) => city.map === FEL));
  });

  describe('a new character', () => {
    let uoDataDir: string;
    let dataDir: string;
    let server: UoServer;
    const clients: UoClient[] = [];
    const CITIES: StartCity[] = [
      ...TEST_CITIES,
      // A stand-in for the Royal City, on the test's own Ter Mur.
      {
        city: 'Royal City',
        building: 'Inn',
        description: 1150169,
        map: 5,
        x: 20,
        y: 40,
        z: 0,
        since: 'sa',
      },
    ];

    const start = async (withTerMur: boolean): Promise<void> => {
      uoDataDir = await writeClientData();
      if (withTerMur)
        for (const [from, to] of [
          ['map0.mul', 'map5.mul'],
          ['staidx0.mul', 'staidx5.mul'],
          ['statics0.mul', 'statics5.mul'],
        ] as const)
          await copyFile(join(uoDataDir, from), join(uoDataDir, to));
      dataDir = await mkdtemp(join(tmpdir(), 'uojs-sa-'));
      const config: Config = {
        ...defaultConfig,
        port: 0,
        dataDir,
        logLevel: 'silent',
        uoDataDir,
        maps: [
          ...TEST_MAPS,
          {
            id: 5,
            name: 'Ter Mur',
            fileIndex: 5,
            width: 64,
            height: 64,
            trammelRules: true,
            since: 'sa',
          },
        ],
        startCities: CITIES,
      };
      server = await UoServer.create(config);
      await server.listen();
      await server.ctx.changeEra('sa', 'a test');
    };
    const stop = async (): Promise<void> => {
      for (const client of clients.splice(0)) client.disconnect();
      await server.stop();
      await rm(uoDataDir, { recursive: true, force: true });
      await rm(dataDir, { recursive: true, force: true });
    };
    const make = async (
      account: string,
      race: 'human' | 'gargoyle',
      cityIndex: number,
    ): Promise<{ client: UoClient; map: number | undefined; x: number | undefined }> => {
      const client = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
      clients.push(client);
      await client.login(account, 'secret');
      await client.createCharacter({ name: `${race} ${account}`.slice(0, 16), race, cityIndex });
      return { client, map: client.player?.map, x: client.position.x };
    };

    describe('with Ter Mur', () => {
      before(() => start(true));
      after(stop);

      test('a gargoyle begins in the Royal City, whichever city it chose; anyone else where they chose', async () => {
        const gargoyle = await make('garg', 'gargoyle', 0);
        assert.deepEqual(
          gargoyle.client.cities.map((city) => city.city),
          ['Near', 'Far', 'Royal City'],
        );
        assert.deepEqual([gargoyle.map, gargoyle.x], [5, 20]);
        const human = await make('human', 'human', 0);
        assert.deepEqual([human.map, human.x], [0, 10]);
        const royal = await make('royal', 'human', 2);
        assert.deepEqual([royal.map, royal.x], [5, 20]);
      });
    });

    describe("without Ter Mur's files", () => {
      before(() => start(false));
      after(stop);

      test('Ter Mur is left out, the Royal City is not offered, and a gargoyle begins where it chose', async () => {
        assert.equal(server.ctx.world.mapOpen(5), false);
        const gargoyle = await make('garg', 'gargoyle', 1);
        assert.deepEqual(
          gargoyle.client.cities.map((city) => city.city),
          ['Near', 'Far'],
        );
        assert.deepEqual([gargoyle.map, gargoyle.x], [0, 50]);
      });
    });
  });
});

describe("Stygian Abyss's creatures", () => {
  const OF_SA = [
    'raptor',
    'high plains boura',
    'fairy dragon',
    'medusa',
    'navrey',
    'enslaved gray goblin',
    'vitavi renowned',
    'putrid undead gargoyle',
  ];
  test("they are made from Stygian Abyss only; the Primeval Lich and the Abyssal Infernal too; the Shimmering Effusion's mantra effervescence Mondain's Legacy's", async () => {
    const all = await bestiary();
    const since = (key: string): string | undefined =>
      (
        all.find((kind) => kind.key === key.replaceAll(' ', '')) as
          { script?: { since?: string } } | undefined
      )?.script?.since;
    for (const key of OF_SA) assert.equal(since(key), 'sa', key);
    assert.deepEqual(
      [since('primeval lich'), since('abyssal infernal'), since('mantra effervescence')],
      ['sa', 'sa', 'ml'],
    );

    const ml = await world('ml', OF_SA);
    for (const key of OF_SA)
      assert.equal(ml.s.world.content.creatures[key.replaceAll(' ', '')], undefined, key);
    const sa = await world('sa', OF_SA);
    for (const key of OF_SA) assert.ok(sa.s.world.content.creatures[key.replaceAll(' ', '')], key);
  });

  test("Ilhenir's champion spawn in Bedlam, from Stygian Abyss: the plague's creatures and the bog's, then Ilhenir", async () => {
    type Spawns = { generate(): number; status(): { id: string; type: string }[] };
    const KINDS = [
      'plague beast',
      'bogling',
      'bog thing',
      'plague beast lord',
      'interred grizzle',
      'fetid essence',
      'pestilent bandage',
      'ilhenir',
    ];
    const spawns = async (era: EraKey) => {
      const w = await world(era, KINDS);
      const champions = w.s.world.services.get('champion-spawns') as unknown as Spawns;
      champions.generate();
      return { w, champions };
    };
    const ml = await spawns('ml');
    assert.equal(
      ml.champions.status().some((one) => one.id === 'bedlam'),
      false,
    );
    const { w, champions } = await spawns('sa');
    assert.equal(champions.status().find((one) => one.id === 'bedlam')?.type, 'Corrupt');
    // Its creatures are all there to be made in its era.
    for (const key of KINDS) assert.ok(w.s.world.content.creatures[key.replaceAll(' ', '')], key);
  });
});
