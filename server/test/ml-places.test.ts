import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Region, Teleporter } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import { placeAt, regionAt } from '../src/world/law.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { Teleporters } from '../scripts/game/world/teleporters.ts';
import { scene } from './support/scene.ts';

/**
 * Mondain's Legacy's places: its dungeons, Heartwood, the areas within its
 * dungeons and its quests', and its teleporters, which a world has from
 * Mondain's Legacy on and not before, asked each time (the era may change
 * while the world runs). An area is never a town or a dungeon to whoever asks
 * where a spot is. Laid out on the flat test map.
 */

const REGIONS: Region[] = [
  // An area closes before its dungeon and is listed first, as the extractor gives them.
  {
    name: 'Crystal Field',
    map: 0,
    kind: 'area',
    guarded: false,
    rects: [[25, 5, 3, 3]],
    since: 'ml',
    type: 'crystal field',
    parent: 'Prism of Light',
    z: { min: -4 },
  },
  {
    name: 'Prism of Light',
    map: 0,
    kind: 'dungeon',
    guarded: false,
    rects: [[20, 0, 20, 20]],
    since: 'ml',
    type: 'mondain',
  },
  {
    name: 'Heartwood',
    map: 0,
    kind: 'town',
    guarded: true,
    rects: [[0, 0, 10, 10]],
    since: 'ml',
  },
  {
    name: "Huntsman's Forest",
    map: 0,
    kind: 'area',
    guarded: false,
    rects: [[40, 40, 10, 10]],
    since: 'ml',
  },
  { name: 'Britain', map: 0, kind: 'town', guarded: true, rects: [[50, 0, 10, 10]] },
];

const spot = (x: number, y: number, z = 0) => ({ map: 0, x, y, z });
const TELEPORTERS: Teleporter[] = [
  { from: spot(30, 30), to: spot(5, 50), since: 'ml' },
  { from: spot(32, 30), to: spot(5, 52), since: 'ml', requires: 'Blighted Grove' },
  { from: spot(34, 30), to: spot(5, 54) },
];

async function world(era: EraKey) {
  const s = scene();
  s.world.content = { ...s.world.content, regions: REGIONS, teleporters: TELEPORTERS };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const engine = s.scripts.engine;
  /** Where a player stepping onto a spot ends up. */
  const step = (m: Mobile, x: number, y: number): [number, number] => {
    s.world.relocate(m, spot(x, y));
    s.scripts.stepped(m);
    return [m.x, m.y];
  };
  return { s, engine, step };
}

describe("Mondain's Legacy's places", () => {
  test("before Mondain's Legacy: none of its regions, areas or teleporters, and Heartwood is no town", async () => {
    const { s, engine, step } = await world('se');
    assert.equal(engine.placeAt(spot(5, 5)), undefined);
    assert.equal(regionAt(s.world, spot(5, 5)), undefined);
    assert.equal(engine.placeAt(spot(30, 10)), undefined);
    assert.equal(engine.inPlace('Heartwood', spot(5, 5)), false);
    assert.equal(engine.inPlace("Huntsman's Forest", spot(45, 45)), false);
    assert.deepEqual(engine.areasAt(spot(26, 6)), []);
    assert.deepEqual(engine.areasAt(spot(45, 45)), []);
    // A town of every era is still one.
    assert.deepEqual(engine.placeAt(spot(55, 5)), { name: 'Britain', kind: 'town', guarded: true });

    const m = s.person(1, 'P1', 10, 30);
    assert.equal(s.scripts.being(m).town, undefined);
    s.world.relocate(m, spot(5, 5));
    assert.equal(s.scripts.being(m).town, undefined, 'Heartwood is not a town before its era');
    assert.deepEqual(step(m, 30, 30), [30, 30], "Mondain's Legacy's teleporter does nothing");
    assert.deepEqual(step(m, 34, 30), [5, 54], 'a teleporter of every era takes them');
  });

  test("from Mondain's Legacy: its dungeons with their sort, Heartwood guarded, and the areas for scripts to find", async () => {
    const { s, engine } = await world('ml');
    assert.deepEqual(engine.placeAt(spot(5, 5)), {
      name: 'Heartwood',
      kind: 'town',
      guarded: true,
    });
    assert.deepEqual(engine.placeAt(spot(30, 10)), {
      name: 'Prism of Light',
      kind: 'dungeon',
      guarded: false,
      type: 'mondain',
    });
    const m = s.person(1, 'P1', 5, 5);
    assert.deepEqual(s.scripts.being(m).town, { name: 'Heartwood', guarded: true });

    // An area is found as an area, within its dungeon, and held to its heights.
    assert.deepEqual(engine.areasAt(spot(26, 6)), [
      { name: 'Crystal Field', type: 'crystal field', parent: 'Prism of Light', z: { min: -4 } },
    ]);
    assert.deepEqual(engine.areasAt(spot(26, 6, -10)), [], 'below the field');
    assert.deepEqual(engine.areasAt({ map: 0, x: 26, y: 6 }), [
      { name: 'Crystal Field', type: 'crystal field', parent: 'Prism of Light', z: { min: -4 } },
    ]);
    assert.deepEqual(engine.areasAt(spot(45, 45)), [{ name: "Huntsman's Forest" }]);
    assert.equal(engine.inPlace("Huntsman's Forest", spot(45, 45)), true);
    assert.equal(engine.inPlace('Crystal Field', spot(26, 6)), true);
  });

  test('an area is never a town or a dungeon to whoever asks where a spot is', async () => {
    const { s, engine } = await world('ml');
    // Within its dungeon, the dungeon is the answer; out in the land, there is none.
    assert.equal(engine.placeAt(spot(26, 6))?.name, 'Prism of Light');
    assert.equal(engine.placeAt(spot(45, 45)), undefined);
    for (const kind of ['town', 'dungeon', 'no housing'] as const)
      assert.equal(placeAt(s.world, spot(45, 45), kind), undefined, kind);
    assert.equal(regionAt(s.world, spot(45, 45)), undefined);
    const m = s.person(1, 'P1', 45, 45);
    assert.equal(s.scripts.being(m).town, undefined);
  });

  test("from Mondain's Legacy its teleporters take a player; a dungeon's way in waits for its script", async () => {
    const { s, step } = await world('ml');
    const m = s.person(1, 'P1', 10, 30);
    assert.deepEqual(step(m, 30, 30), [5, 50]);
    assert.deepEqual(step(m, 32, 30), [32, 30], 'no script yet says who may pass');
    const teleporters = s.world.services.get('teleporters') as unknown as Teleporters;
    let allowed = false;
    teleporters.guardEntrance('Blighted Grove', () => allowed);
    assert.deepEqual(step(m, 32, 30), [32, 30], 'turned back');
    allowed = true;
    assert.deepEqual(step(m, 32, 30), [5, 52]);
  });

  test('the era is asked when the question is, not when the world was read', async () => {
    const { s, engine, step } = await world('se');
    const m = s.person(1, 'P1', 10, 30);
    assert.deepEqual(step(m, 30, 30), [30, 30]);
    assert.equal(engine.placeAt(spot(5, 5)), undefined);
    s.world.setEra('ml', { by: 'a test', backup: null });
    assert.equal(engine.placeAt(spot(5, 5))?.name, 'Heartwood');
    assert.equal(engine.areasAt(spot(45, 45)).length, 1);
    assert.deepEqual(step(m, 30, 30), [5, 50]);
  });
});
