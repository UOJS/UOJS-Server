import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import type { EraKey } from '../src/scripting/index.ts';
import { ML_QUESTERS, ML_QUESTS } from '../scripts/game/quests/_ml-quests.ts';
import { QUEST_POINTS } from '../scripts/game/quests/ml-by-hand.ts';
import { NEW_HAVEN_POINTS } from '../scripts/game/quests/town-escorts.ts';
import { GAME_DIR, bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * Where the things Mondain's Legacy's quests ask for come from: the bodies of
 * brigands and evil healers, and what the world's spawns leave lying.
 */

const EARS = 'severed human ears';
const FRAGMENT = 'map fragment';
const CREATURES = [
  'brigand',
  'brigandcannibal',
  'brigandcannibalmage',
  'archmage',
  'savage',
  'savagerider',
  'savageshaman',
];
const beasts = (await bestiary()).filter((kind) => CREATURES.includes(kind.key));

/** A spawn point of the content folder's, keeping so many of one thing. */
const point = (kind: string, x: number, max: number) => ({
  id: `p-${kind}`,
  name: 'Spawner',
  map: 0,
  x,
  y: 50,
  z: 0,
  range: 3,
  max,
  minDelay: 300,
  maxDelay: 600,
  entries: [{ kind, max }],
});

async function world(era: EraKey, spawns: ReturnType<typeof point>[] = []) {
  const s = scene();
  Object.assign(s.world.maps.get(0)!, { width: 7168, height: 4096 });
  for (const kind of beasts) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  s.world.content = { ...s.world.content, spawns } as typeof s.world.content;
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const regions = s.world.services.get('region-spawns') as { spawnPoints(): unknown[] } | undefined;
  if (regions) regions.spawnPoints = () => [];
  /** How many of a thing the body of a creature of a kind has, killed with dice that always roll the same. */
  const left = (kind: string, thing: string, roll: number): number =>
    withLuck(roll, () => {
      const made = s.scripts.engine.makeCreature(kind, { map: 0, x: 30, y: 30, z: 0 }, 0);
      assert.ok(made, kind);
      const killer = s.person(900, 'Killer', 31, 30);
      s.combat.kill(s.world.mobiles.get(made.serial)!, killer);
      const corpse = s.world.items
        .inRange(0, 30, 30, 1)
        .filter((item) => item.itemId === 0x2006)
        .at(-1);
      assert.ok(corpse, `the body of ${kind}`);
      return s.world.items
        .childrenOf(corpse.serial)
        .filter((item) => item.data?.kind === thing)
        .reduce((sum, item) => sum + item.amount, 0);
    });
  const lying = (thing: string) =>
    [...s.world.items.inRange(0, 50, 50, 60)].filter((item) => item.data?.kind === thing);
  const raise = () =>
    (
      s.world.services.get('world-spawns') as unknown as {
        generate(): { spawners: number; unknown: string[] };
      }
    ).generate();
  return { s, left, lying, raise };
}

describe("what Mondain's Legacy's quests ask for: off a body", () => {
  test("a brigand leaves severed human ears three times in four from Mondain's Legacy, never before", async () => {
    assert.equal((await world('se')).left('brigand', EARS, 0), 0);
    assert.equal((await world('ml')).left('brigand', EARS, 0.7), 1);
    assert.equal((await world('ml')).left('brigand', EARS, 0.76), 0);
  });

  test('so do the people of Wrong from High Seas', async () => {
    for (const kind of ['brigandcannibal', 'brigandcannibalmage', 'archmage']) {
      assert.equal((await world('hs')).left(kind, EARS, 0.7), 1, kind);
      assert.equal((await world('hs')).left(kind, EARS, 0.76), 0, kind);
    }
  });

  test('and the savage tribe in Endless Journey, not before', async () => {
    for (const kind of ['savage', 'savagerider', 'savageshaman']) {
      assert.equal((await world('tol')).left(kind, EARS, 0.05), 0, kind);
      assert.equal((await world('ej')).left(kind, EARS, 0.05), 1, kind);
    }
  });

  test("an evil wandering healer leaves a fragment of a map one time in four from Mondain's Legacy; a good one never", async () => {
    assert.equal((await world('se')).left('evilwanderinghealer', FRAGMENT, 0), 0);
    assert.equal((await world('ml')).left('evilwanderinghealer', FRAGMENT, 0.2), 1);
    assert.equal((await world('ml')).left('evilwanderinghealer', FRAGMENT, 0.26), 0);
    assert.equal((await world('ml')).left('wanderinghealer', FRAGMENT, 0), 0);
  });
});

describe('whom the spawn files leave out', () => {
  test("Kane, the battered buckets, Doom's banshees and New Haven's escorts are points of the world's spawns from Mondain's Legacy", async () => {
    const known = new Set((await bestiary()).map((kind) => kind.key));
    for (const { entries, since } of [...QUEST_POINTS, ...NEW_HAVEN_POINTS]) {
      assert.equal(since, 'ml');
      for (const { kind } of entries)
        assert.ok(
          ML_QUESTERS.has(kind) || known.has(kind) || kind === 'batteredbucket',
          `${kind} is one there is`,
        );
    }
    const { s, raise } = await world('ml');
    const { unknown } = raise();
    assert.ok(!unknown.includes('kane') && !unknown.includes('batteredbucket'));
    s.clock.advance(700_000);
    const lying = [...s.world.items.all()].filter((item) => item.data?.kind === 'battered bucket');
    assert.equal(lying.length, 4, 'one at each spot in Sanctuary, on the one facet of this world');
    assert.ok(s.scripts.engine.creaturesOfKind((kind) => kind === 'kane').length === 1);
  });

  test('nothing of theirs before it', async () => {
    const { s, raise } = await world('se');
    raise();
    s.clock.advance(700_000);
    assert.ok(![...s.world.items.all()].some((item) => item.data?.kind === 'battered bucket'));
  });
});

describe("what Mondain's Legacy's quests ask for: left lying by the world's spawns", () => {
  const POINTS = [
    point('miniaturemushroom', 30, 4),
    point('minotaurartifact', 45, 3),
    point('samplesofcorruptedwater', 60, 5),
    point('sosariasap', 75, 1),
    point('ariellesbauble', 90, 2),
    point('prismaticcrystal', 100, 1),
  ];

  test("from Mondain's Legacy each point keeps its things lying, and puts out another once one is taken", async () => {
    const { s, lying, raise } = await world('ml', POINTS);
    // (Mondain's Legacy's systems have points of their own on this map too.)
    const { unknown } = raise();
    for (const { entries } of POINTS) assert.ok(!unknown.includes(entries[0]!.kind));
    s.clock.advance(60_000);
    for (const [thing, count] of [
      ['miniature mushroom', 4],
      ['minotaur artifact', 3],
      ['samples of corrupted water', 5],
      ['sosaria sap', 1],
      ['arielles bauble', 2],
      ['prismatic crystal', 1],
    ] as const)
      assert.equal(lying(thing).length, count, thing);

    const hero = s.scripts.being(s.person(1, 'Hero', 75, 50));
    const sap = s.scripts.thing(lying('sosaria sap')[0]!);
    assert.ok(sap.putIn(hero.pack!));
    assert.equal(lying('sosaria sap').length, 0);
    s.clock.advance(620_000);
    assert.equal(lying('sosaria sap').length, 1, 'another in its place');
  });

  test('the scripts read again, each spawner has what it left lying still, and makes no second set', async () => {
    const { s, lying, raise } = await world('ml', POINTS);
    raise();
    s.clock.advance(60_000);
    const before = lying('miniature mushroom').map((item) => item.serial);
    assert.equal(before.length, 4);
    await s.scripts.load(null);
    s.clock.advance(700_000);
    assert.deepEqual(
      lying('miniature mushroom').map((item) => item.serial),
      before,
    );
    assert.equal(lying('prismatic crystal').length, 1);
    // One taken since is made again, as before.
    const hero = s.scripts.being(s.person(1, 'Hero', 30, 50));
    assert.ok(s.scripts.thing(lying('miniature mushroom')[0]!).putIn(hero.pack!));
    await s.scripts.load(null);
    s.clock.advance(620_000);
    assert.equal(lying('miniature mushroom').length, 4);
    // Taken away with the world's spawns, all of them go.
    (s.world.services.get('world-spawns') as unknown as { remove(): number }).remove();
    assert.equal(lying('miniature mushroom').length, 0);
  });

  test('before it none is raised, and an update brings them to a world raised already', async () => {
    const before = await world('se', [point('horse', 50, 1), ...POINTS]);
    const made = before.raise();
    assert.equal(made.spawners, 1);
    assert.ok(made.unknown.includes('sosariasap'));
    before.s.clock.advance(60_000);
    assert.equal(before.lying('sosaria sap').length, 0);

    before.s.world.setEra('ml', { by: 'a test', backup: null });
    await before.s.scripts.load(null);
    before.s.clock.advance(60_000);
    assert.equal(before.lying('sosaria sap').length, 1, 'raised as the server starts');
  });

  test('the prismatic crystal cannot be lifted; used, it gives its amber to one who has none, and is gone', async () => {
    const { s, lying, raise } = await world('ml', [point('prismaticcrystal', 50, 1)]);
    raise();
    s.clock.advance(5_000);
    const crystal = s.scripts.thing(lying('prismatic crystal')[0]!);
    assert.equal(crystal.fixed, true);
    const spot = crystal.spot!;
    const m = s.person(1, 'Hero', spot.x, spot.y);
    const hero = s.scripts.being(m);
    hero.give('prismatic amber');
    s.scripts.use(m, s.world.items.get(crystal.serial)!);
    assert.equal(crystal.exists, true, 'one who has amber leaves it be');
    for (const amber of hero.pack!.contents()) if (amber.kind === 'prismatic amber') amber.remove();
    s.scripts.use(m, s.world.items.get(crystal.serial)!);
    assert.equal(crystal.exists, false);
    assert.equal(hero.pack!.contents().filter((t) => t.kind === 'prismatic amber').length, 1);
    s.clock.advance(620_000);
    assert.equal(lying('prismatic crystal').length, 1, 'another grows');
  });
});

describe("what Mondain's Legacy's quests ask for: all of it", () => {
  test('nothing asked for by a kind of its own is named by the quests alone', () => {
    // Made by craftsmen or sold in shops, by the content folder's recipes and lists.
    const MADE_OR_SOLD = new Set(['barrel tap', 'beads', 'fancy wind chimes']);
    const sources = readdirSync(GAME_DIR, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.ts'))
      .map((file) =>
        readFileSync(join(GAME_DIR, file), 'utf8')
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/^\s*\/\/.*$/gm, '')
          // What asks for it, what describes it, and its name in either are no source of it.
          .replace(/\b(?:obtain|deliver)\(\s*(?:'[^']*'|"[^"]*")(?:,\s*(?:'[^']*'|"[^"]*"))?/g, '')
          .replace(/\bitem\(\s*(?:'[^']*'|"[^"]*")/g, '')
          .replace(/\b(?:name|label): *(?:'[^']*'|"[^"]*")/g, ''),
      )
      .join('\n');
    const lost = new Set<string>();
    for (const quest of ML_QUESTS.values())
      for (const o of quest.objectives) {
        if (o.kind !== 'obtain') continue;
        const wanted = Array.isArray(o.items) ? o.items : [o.items];
        // Any one of several will do.
        if (
          wanted.every(
            (one) =>
              typeof one === 'string' &&
              !MADE_OR_SOLD.has(one) &&
              !sources.includes(`'${one}'`) &&
              !sources.includes(`"${one}"`),
          )
        )
          lost.add(`${quest.key}: ${wanted.join(', ')}`);
      }
    assert.deepEqual([...lost], []);
  });
});
