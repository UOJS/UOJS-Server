import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { scene } from './support/scene.ts';

interface WorldSpawns {
  generate(): { points: number; spawners: number; skipped: number; unknown: string[] };
  remove(): number;
  status(): { points: number; open: number; raised: number };
}

/** A spawn point as the content folder's spawn files have it. */
type Point = {
  id: string;
  name: string;
  map: number;
  x: number;
  y: number;
  z: number;
  range: number;
  max: number;
  minDelay: number;
  maxDelay: number;
  entries: {
    kind: string;
    max: number;
    hue?: number;
    name?: string;
    z?: number;
    subgroup?: number;
    args?: string[];
  }[];
  area?: { x1: number; y1: number; x2: number; y2: number };
  homeRelative?: boolean;
  group?: boolean;
  proximity?: number;
  sequential?: number;
};

const point = (id: string, more: Partial<Point> = {}): Point => ({
  id,
  name: id,
  map: 0,
  x: 50,
  y: 50,
  z: 0,
  range: 3,
  max: 2,
  minDelay: 60,
  maxDelay: 120,
  entries: [{ kind: 'horse', max: 2 }],
  ...more,
});

/** A world of these points alone (the regions' own fields left out), its scripts read. */
async function world(points: Point[]) {
  const s = scene();
  Object.assign(s.world.maps.get(0)!, { width: 7168, height: 4096 });
  s.world.content = { ...s.world.content, spawns: points } as typeof s.world.content;
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const quiet = () => {
    const regions = s.world.services.get('region-spawns') as
      { spawnPoints(): unknown[] } | undefined;
    if (regions) regions.spawnPoints = () => [];
  };
  quiet();
  const spawns = () => s.world.services.get('world-spawns') as unknown as WorldSpawns;
  /** What the system keeps, read and written as the server's store does. */
  const store = () => ({
    get: (key: string) => s.world.scriptData.get('world-spawns')?.get(key),
    set: (key: string, value: unknown) => s.world.setScriptData('world-spawns', key, value),
    delete: (key: string) => s.world.setScriptData('world-spawns', key, undefined),
  });
  const ours = () => [...s.world.spawners.values()].filter((one) => one.spec?.source === 'world');
  const alive = (kind: string) =>
    [...s.world.mobiles.values()].filter((m) => m.npc?.kind === kind && !m.dead);
  /** The scripts read again, as the server starting with them. */
  const restart = async () => {
    await s.scripts.load(null);
    quiet();
    s.clock.advance(1_000);
  };
  return { s, spawns, store, ours, alive, restart };
}

describe("the world's spawns as spawners", () => {
  test('each point is one spawner, all it says in its spec, raised once however often asked', async () => {
    const { spawns, ours } = await world([
      point('plain', {
        name: 'Two kinds',
        max: 3,
        minDelay: 300,
        maxDelay: 600,
        entries: [
          { kind: 'horse', max: 2 },
          { kind: 'cow', max: 2 },
        ],
      }),
      point('tower', {
        x: 70,
        z: 20,
        range: 0,
        entries: [
          { kind: 'horse', max: 1, z: 20, hue: 33, name: 'Dobbin', args: ['Kurak'] },
          { kind: 'cow', max: 1, z: 20, subgroup: 2 },
        ],
      }),
      // More than a spawner may keep or wait, and its least wait after its most, as the files have a few.
      point('big', {
        x: 90,
        max: 260,
        minDelay: 3_456_000,
        maxDelay: 2_592_000,
        entries: [
          { kind: 'horse', max: 80 },
          { kind: 'cow', max: 300 },
        ],
      }),
    ]);
    assert.deepEqual(spawns().generate(), { points: 3, spawners: 3, skipped: 0, unknown: [] });
    const [plain, tower, big] = ours();
    assert.deepEqual(
      [plain!.kind, plain!.count, plain!.range, plain!.respawnSeconds, plain!.spec],
      [
        'horse',
        3,
        3,
        450,
        {
          uid: 'world:plain',
          name: 'Two kinds',
          source: 'world',
          entries: [
            { kind: 'horse', max: 2 },
            { kind: 'cow', max: 2 },
          ],
          minDelay: 300,
          maxDelay: 600,
        },
      ],
    );
    assert.deepEqual(
      [tower!.range, tower!.z, tower!.spec],
      [
        1,
        20,
        {
          uid: 'world:tower',
          name: 'tower',
          source: 'world',
          entries: [
            { kind: 'horse', max: 1, hue: 33, name: 'Dobbin', args: ['Kurak'] },
            { kind: 'cow', max: 1, pack: 2 },
          ],
          minDelay: 60,
          maxDelay: 120,
          zMin: 20,
          zMax: 20,
        },
      ],
    );
    assert.deepEqual(
      [big!.count, big!.spec?.minDelay, big!.spec?.maxDelay, big!.spec?.entries],
      [
        200,
        604_800,
        604_800,
        [
          { kind: 'horse', max: 80 },
          { kind: 'cow', max: 200 },
        ],
      ],
    );
    assert.deepEqual(spawns().generate(), { points: 0, spawners: 0, skipped: 0, unknown: [] });
    assert.equal(ours().length, 3, 'nothing twice');
    // Five points: these three, and the game's own two in Ilshenar's gargoyle city (game/skills/specializations.ts), whose map this world has not.
    assert.deepEqual(spawns().status(), { points: 5, open: 3, raised: 3 });
    assert.equal(spawns().remove(), 3);
    assert.equal(ours().length, 0);
  });

  test("a shopkeeper appears on its point's own tile and keeps to the point, as the spawn files say; one that keeps to where it appeared does", async () => {
    const { s, spawns, ours, alive } = await world([
      // A shop's: an area of the point's tile alone, its range how far it may go from there.
      point('shop', {
        range: 25,
        max: 1,
        entries: [{ kind: 'horse', max: 1 }],
        area: { x1: 50, y1: 50, x2: 50, y2: 50 },
      }),
      // A field's, wider than its range, its creatures each keeping to where they appeared.
      point('field', {
        x: 200,
        range: 4,
        max: 1,
        entries: [{ kind: 'cow', max: 1 }],
        area: { x1: 190, y1: 40, x2: 210, y2: 60 },
        homeRelative: true,
      }),
    ]);
    spawns().generate();
    const [shop, field] = ours();
    assert.deepEqual(
      [shop!.spec?.rects, shop!.spec?.wander],
      [[{ x1: 50, y1: 50, x2: 50, y2: 50 }], 25],
    );
    assert.deepEqual(
      [field!.spec?.rects, field!.spec?.wander],
      [[{ x1: 190, y1: 40, x2: 210, y2: 60 }], undefined],
    );
    s.clock.advance(1_000);
    const [keeper] = alive('horse');
    assert.deepEqual([keeper?.x, keeper?.y], [50, 50], 'on the shop tile, not anywhere within 25');
    assert.deepEqual([keeper!.npc!.home, keeper!.npc!.range], [{ x: 50, y: 50 }, 25]);
    const [cow] = alive('cow');
    assert.ok(cow && cow.x >= 190 && cow.x <= 210 && cow.y >= 40 && cow.y <= 60);
    assert.deepEqual(cow!.npc!.home, { x: cow!.x, y: cow!.y }, 'its home where it appeared');
  });

  test("an area over the map's edge is kept to the tiles a spawner may name, the point raised all the same", async () => {
    const { spawns, ours } = await world([
      point('edge', { x: 5, y: 2, area: { x1: -5, y1: -8, x2: 15, y2: 12 } }),
    ]);
    assert.equal(spawns().generate().spawners, 1);
    assert.deepEqual(ours()[0]!.spec?.rects, [{ x1: 0, y1: 0, x2: 15, y2: 12 }]);
  });

  test("a world raised before the points' areas were kept has its spawners given them once, but not one staff moved or gave a wander", async () => {
    const shop = {
      range: 25,
      max: 1,
      entries: [{ kind: 'horse', max: 1 }],
      area: { x1: 50, y1: 50, x2: 50, y2: 50 },
    };
    const { s, spawns, store, ours, restart } = await world([
      point('shop', shop),
      point('moved', { ...shop, x: 70, area: { x1: 70, y1: 50, x2: 70, y2: 50 } }),
      point('own', { ...shop, x: 90, area: { x1: 90, y1: 50, x2: 90, y2: 50 } }),
    ]);
    spawns().generate();
    // As raised before: no area nor wander kept.
    for (const one of ours()) {
      const { rects, wander, ...rest } = one.spec!;
      void [rects, wander];
      s.world.changeSpawner(one.id, { spec: rest });
    }
    const byUid = (uid: string) => ours().find((one) => one.spec?.uid === `world:${uid}`)!;
    s.world.changeSpawner(byUid('moved').id, { x: 75 });
    s.world.changeSpawner(byUid('own').id, { spec: { ...byUid('own').spec!, wander: 2 } });
    store().delete('placedAs');
    await restart();
    assert.equal(store().get('placedAs'), 1);
    assert.deepEqual(
      [byUid('shop').spec?.rects, byUid('shop').spec?.wander],
      [[{ x1: 50, y1: 50, x2: 50, y2: 50 }], 25],
    );
    assert.deepEqual(
      [byUid('moved').spec?.rects, byUid('moved').spec?.wander],
      [undefined, undefined],
    );
    assert.deepEqual([byUid('own').spec?.rects, byUid('own').spec?.wander], [undefined, 2]);
    // Once: what staff change afterwards stays.
    s.world.changeSpawner(byUid('shop').id, {
      spec: { ...byUid('shop').spec!, rects: undefined, wander: undefined },
    });
    await restart();
    assert.equal(byUid('shop').spec?.wander, undefined);
  });

  test("the tinker's shop of the Royal City has room for Aliabeth beside its tinker, in a world raised before too, but not where staff said how many", async () => {
    const id = '8263a24b-7f69-416a-95be-2d5b0db6db2e';
    const shop = point(id, {
      max: 1,
      entries: [
        { kind: 'horse', max: 1 },
        { kind: 'cow', max: 1 },
      ],
    });
    const { s, spawns, store, ours, alive, restart } = await world([shop]);
    spawns().generate();
    assert.equal(ours()[0]!.count, 2);
    s.clock.advance(300_000);
    assert.deepEqual([alive('horse').length, alive('cow').length], [1, 1], 'both of them stand');
    // As raised before: room for one.
    s.world.changeSpawner(ours()[0]!.id, { count: 1 });
    store().delete('roomGiven');
    await restart();
    assert.equal(ours()[0]!.count, 2);
    // Once: what staff change afterwards stays, and so does another number of theirs before.
    s.world.changeSpawner(ours()[0]!.id, { count: 1 });
    await restart();
    assert.equal(ours()[0]!.count, 1);
    s.world.changeSpawner(ours()[0]!.id, { count: 5 });
    store().delete('roomGiven');
    await restart();
    assert.equal(ours()[0]!.count, 5);
  });

  test('a point an update brings is raised as the world starts, where its spawns were raised; one staff took away is not', async () => {
    const { s, ours, spawns, restart } = await world([point('first'), point('taken', { x: 70 })]);
    spawns().generate();
    const byUid = (uid: string) => ours().find((one) => one.spec?.uid === `world:${uid}`);
    assert.ok(s.world.deleteSpawner(byUid('taken')!.id), 'staff take one away');
    // An update brings a point the world has not had.
    s.world.content = {
      ...s.world.content,
      spawns: [...(s.world.content.spawns ?? []), point('brought', { x: 90 })],
    } as typeof s.world.content;
    await restart();
    assert.ok(byUid('brought'), 'the new point raised');
    assert.equal(byUid('taken'), undefined, 'what staff took away stays away');
    assert.ok(byUid('first'));
  });

  test('a world whose spawns were never raised is not given them by starting', async () => {
    const { s, ours, restart } = await world([point('first')]);
    s.world.content = {
      ...s.world.content,
      spawns: [...(s.world.content.spawns ?? []), point('brought', { x: 90 })],
    } as typeof s.world.content;
    await restart();
    assert.deepEqual(ours(), []);
  });
  test("a point's spawner already standing (brought in from a file) is its own, and one staff changed is not put back", async () => {
    const { s, spawns, ours } = await world([point('herd'), point('flock', { x: 70 })]);
    // The herd's, from another shard's file: kept, not raised again.
    const brought = s.world.addSpawner({
      kind: 'cow',
      count: 5,
      map: 0,
      x: 10,
      y: 10,
      z: 0,
      range: 4,
      respawnSeconds: 60,
      spec: { uid: 'world:herd', source: 'world', name: 'Herd, moved' },
    });
    assert.equal(spawns().generate().spawners, 1);
    assert.equal(ours().length, 2);
    assert.equal(s.world.spawners.get(brought.id)!.kind, 'cow');
    const flock = ours().find((one) => one.spec?.uid === 'world:flock')!;
    s.world.changeSpawner(flock.id, { count: 9 });
    spawns().generate();
    assert.equal(s.world.spawners.get(flock.id)!.count, 9);
  });

  test("a kind another's spawner keeps at the spot already (a quest's) is left out of the point's", async () => {
    const { s, spawns, ours } = await world([
      point('quest', {
        entries: [
          { kind: 'horse', max: 1 },
          { kind: 'cow', max: 1 },
        ],
      }),
    ]);
    s.world.addSpawner({
      kind: 'horse',
      count: 1,
      map: 0,
      x: 50,
      y: 50,
      z: 0,
      range: 1,
      respawnSeconds: 60,
    });
    spawns().generate();
    assert.deepEqual(ours()[0]!.spec?.entries, [{ kind: 'cow', max: 1 }]);
  });

  test('one that wakes for company is set off by a player near: all it keeps at once, again only when all are gone and its delay has passed', async () => {
    const { s, spawns, ours, alive } = await world([
      point('ambush', {
        max: 3,
        minDelay: 30,
        maxDelay: 90,
        proximity: 3,
        entries: [{ kind: 'horse', max: 3 }],
      }),
    ]);
    spawns().generate();
    assert.deepEqual(ours()[0]!.spec?.trigger, { range: 3, cooldown: 60 });
    const player = s.person(1, 'Walker', 70, 70);
    s.clock.advance(10_000);
    assert.equal(alive('horse').length, 0, 'nobody near');
    s.world.relocate(player, { x: 52, y: 50, z: 0 });
    s.clock.advance(2_000);
    assert.equal(alive('horse').length, 3, 'all at once');
    for (const horse of alive('horse')) s.combat.kill(horse, undefined);
    s.world.relocate(player, { x: 51, y: 50, z: 0 });
    s.clock.advance(5_000);
    assert.equal(alive('horse').length, 0, 'not before its delay');
    s.clock.advance(60_000);
    s.world.relocate(player, { x: 52, y: 51, z: 0 });
    s.clock.advance(2_000);
    assert.equal(alive('horse').length, 3);
  });
});

describe('a world whose spawns were raised before, brought over as the server starts', () => {
  test('each point raised becomes one spawner keeping its first number, and the points the system ran are raised; once', async () => {
    const { s, store, ours, alive, restart } = await world([
      point('plain', {
        max: 3,
        entries: [
          { kind: 'horse', max: 2 },
          { kind: 'cow', max: 2 },
        ],
      }),
      point('hued', { x: 70, entries: [{ kind: 'horse', max: 2, hue: 33 }] }),
      point('gone by staff', { x: 90 }),
    ]);
    // As the world's spawns kept them: a spawner for each kind of the plain point, its count shared out, its wait averaged;
    // the hued point run by the system out of sight; and a point whose spawner staff took away.
    const plain = { map: 0, x: 50, y: 50, z: 0, range: 3, respawnSeconds: 90 };
    const horse = s.world.addSpawner({ ...plain, kind: 'horse', count: 2 });
    const cow = s.world.addSpawner({ ...plain, kind: 'cow', count: 1 });
    const staffs = s.world.addSpawner({ ...plain, x: 200, kind: 'horse', count: 1 });
    store().set('raised', { plain: [horse.id, cow.id], 'gone by staff': [999] });
    store().set('managed', { hued: { out: [], next: 0 } });
    store().set('run', 1);
    store().delete('keptAs');
    await restart();
    assert.deepEqual(
      ours().map((one) => [one.id, one.spec?.uid, one.count]),
      [
        [horse.id, 'world:plain', 3],
        [ours()[1]!.id, 'world:hued', 2],
      ],
    );
    assert.equal(
      s.world.spawners.has(cow.id),
      false,
      "the plain point's other kind is its one spawner's now",
    );
    assert.deepEqual(s.world.spawners.get(horse.id)!.spec?.entries, [
      { kind: 'horse', max: 2 },
      { kind: 'cow', max: 2 },
    ]);
    assert.equal(s.world.spawners.get(staffs.id)?.spec, undefined, "staff's own is not touched");
    assert.deepEqual(store().get('raised'), {
      plain: [horse.id],
      hued: [ours()[1]!.id],
      'gone by staff': [999],
    });
    assert.equal(store().get('managed'), undefined);
    assert.equal(store().get('run'), undefined);
    s.clock.advance(5_000);
    assert.ok(
      alive('horse').some((one) => one.hue === 33),
      'the hued point spawns as its spawner',
    );
    // Started again: nothing more is changed.
    const before = JSON.stringify([...s.world.spawners.values()]);
    await restart();
    assert.equal(JSON.stringify([...s.world.spawners.values()]), before);
  });
});
