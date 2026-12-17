import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { creature } from '../src/scripting/index.ts';
import { scene, withLuck } from './support/scene.ts';

const DAGGER = 0x0f52,
  WOOL = 0x0df8,
  TAINTED_WOOL = 0x101f,
  COTTON = 0x0df9,
  FLAX = 0x1a9c,
  DARK_YARN = 0x0e1d,
  THREAD = 0x0fa0,
  BOLT = 0x0f95,
  CLOTH = 0x1766,
  BANDAGE = 0x0e21,
  SCISSORS = 0x0f9f;
const WHEEL = 0x1019,
  LOOM_EAST_HEAD = 0x1060,
  LOOM_EAST_TAIL = 0x105f;

async function farm() {
  const s = scene();
  // The game's sheep, which the test's few creatures do not include.
  s.scripts.builtin(
    creature('sheep', {
      name: 'a sheep',
      bodies: [0xcf],
      hits: [12, 12],
      damage: [1, 2],
      carves: { meat: 3 },
    }),
  );
  await s.scripts.load(null);
  // Fibre, yarn, thread, cloth and bandages pile up, as the client's own files have them (the test's have none of them).
  const traits = s.world.traits.bind(s.world);
  const PILES = new Set([
    WOOL,
    TAINTED_WOOL,
    COTTON,
    FLAX,
    DARK_YARN,
    THREAD,
    BOLT,
    CLOTH,
    BANDAGE,
  ]);
  s.world.traits = (graphic: number) =>
    PILES.has(graphic) ? { layer: 0, container: false, stackable: true } : traits(graphic);
  const packOf = (mobile: Mobile): ItemRecord => s.world.items.equippedOn(mobile.serial, 21)!;
  const inPack = (mobile: Mobile, graphic: number): ItemRecord[] =>
    s.world.items.childrenOf(packOf(mobile).serial).filter((item) => item.itemId === graphic);
  const count = (mobile: Mobile, graphic: number): number =>
    inPack(mobile, graphic).reduce((sum, item) => sum + item.amount, 0);
  /** Something that stands on the ground and cannot be lifted: a wheel, a loom's half. */
  const fixture = (graphic: number, x: number, y: number): ItemRecord => {
    const made = s.world.items.create(graphic, { kind: 'world', map: 0, x, y, z: 0 }, 1);
    s.scripts.thing(made).setFixed(true);
    return made;
  };
  const use = (
    mobile: Mobile,
    item: ItemRecord,
    at?: Mobile | ItemRecord | { x: number; y: number },
  ): void => {
    s.scripts.use(mobile, item);
    if (at) s.pick(mobile, at);
  };
  return { s, inPack, count, fixture, use };
}

describe('cloth', () => {
  test('a shorn sheep stays shorn through a restart and grows its wool again in its time', async (t) => {
    const { s, use } = await farm();
    const shepherd = s.person(1, 'Bo', 30, 30);
    const blade = s.give(shepherd, DAGGER);
    const sheep = s.npcs.spawn('sheep', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    use(shepherd, blade, sheep);
    assert.equal(sheep.body, 0xdf);
    const again = s.restart();
    await again.scripts.load(null);
    const back = again.world.mobiles.get(sheep.serial)!;
    assert.equal(back.body, 0xdf, 'still shorn');
    again.clock.advance(31_000);
    assert.equal(back.body, 0xdf, 'and not yet woolly');
    const real = Date.now;
    t.mock.method(Date, 'now', () => real() + 2 * 3600 * 1000 + 60_000);
    again.clock.advance(31_000);
    assert.equal(back.body, 0xcf, 'woolly again two hours on');
  });

  test('a sheep is shorn with a blade, goes bare, and grows its wool again; its woolly body gives tainted wool', async () => {
    const { s, count, use } = await farm();
    const shepherd = s.person(1, 'Bo', 30, 30);
    const blade = s.give(shepherd, DAGGER);
    const sheep = s.npcs.spawn('sheep', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    assert.equal(sheep.body, 0xcf);
    use(shepherd, blade, sheep);
    assert.equal(
      s.clilocs(shepherd).at(-1),
      500452,
      'You place the gathered wool into your backpack.',
    );
    assert.deepEqual([count(shepherd, WOOL), sheep.body], [1, 0xdf]);
    use(shepherd, blade, sheep);
    assert.equal(s.clilocs(shepherd).at(-1), 500449, 'This sheep is not yet ready to be shorn.');
    assert.equal(count(shepherd, WOOL), 1);
    // Two hours on, the fleece is back.
    s.clock.advance(2 * 3600 * 1000 + 60_000);
    const real = Date.now;
    Date.now = () => real() + 2 * 3600 * 1000 + 60_000;
    try {
      s.clock.advance(31_000);
    } finally {
      Date.now = real;
    }
    assert.equal(sheep.body, 0xcf, 'woolly again');

    // Killed in its fleece, its body is shorn as it is carved: three of tainted wool with the meat.
    s.combat.kill(sheep, shepherd);
    const corpse = [...s.world.items.all()].find((item) => item.itemId === 0x2006)!;
    use(shepherd, blade, corpse);
    assert.equal(
      s.clilocs(shepherd).at(-1),
      500483,
      'You shear it, and the wool is now on the corpse.',
    );
    assert.deepEqual(
      s.world.items
        .childrenOf(corpse.serial)
        .filter((item) => item.itemId === TAINTED_WOOL)
        .map((item) => item.amount),
      [3],
    );
  });

  test('wool, cotton and flax are spun on a wheel, which turns and is in use meanwhile, into yarn or thread of their colour', async () => {
    const { s, count, inPack, fixture, use } = await farm();
    const spinner = s.person(1, 'Ana', 30, 30);
    const other = s.person(2, 'Bea', 31, 31);
    const wheel = fixture(WHEEL, 31, 30);
    const wool = s.give(spinner, WOOL, 2);
    s.world.items.setHue(wool, 0x21);
    use(spinner, wool, wheel);
    assert.equal(wheel.itemId, WHEEL + 1, 'the wheel turns');
    assert.equal(wool.amount, 1, 'one at a time');
    // Nobody else may spin on it while it turns.
    const cotton = s.give(other, COTTON, 1);
    use(other, cotton, wheel);
    assert.equal(s.clilocs(other).at(-1), 502656, 'That spinning wheel is being used.');
    s.clock.advance(6_100);
    assert.equal(wheel.itemId, WHEEL, 'at rest again');
    assert.equal(s.clilocs(spinner).at(-1), 1010576, 'You put the balls of yarn in your backpack.');
    assert.deepEqual(
      inPack(spinner, DARK_YARN).map((yarn) => [yarn.amount, yarn.hue]),
      [[3, 0x21]],
    );
    use(other, cotton, wheel);
    s.clock.advance(6_100);
    assert.deepEqual([count(other, THREAD), count(other, COTTON)], [6, 0]);
    // Flax gives thread too; anything but a wheel will not do, nor one out of reach.
    const flax = s.give(spinner, FLAX, 1);
    use(spinner, flax, s.give(spinner, DAGGER));
    assert.equal(s.clilocs(spinner).at(-1), 502658, 'Use that on a spinning wheel.');
    const far = fixture(WHEEL, 40, 30);
    use(spinner, flax, far);
    assert.equal(s.clilocs(spinner).at(-1), 500446, 'That is too far away.');
    use(spinner, flax, wheel);
    s.clock.advance(6_100);
    assert.equal(count(spinner, THREAD), 6);
    // Tainted wool, from a carcass, gives a single ball.
    use(spinner, s.give(spinner, TAINTED_WOOL, 1), wheel);
    s.clock.advance(6_100);
    assert.equal(s.clilocs(spinner).at(-1), 1010574, 'You put a ball of yarn in your backpack.');
    assert.equal(count(spinner, DARK_YARN), 4);
  });

  test('yarn or thread is woven on a loom, five to a bolt of cloth; each loom keeps how far its cloth has come; scissors cut a bolt into cloth and cloth into bandages', async () => {
    const { s, count, inPack, fixture, use } = await farm();
    const weaver = s.person(1, 'Cy', 30, 30);
    const head = fixture(LOOM_EAST_HEAD, 31, 30);
    const tail = fixture(LOOM_EAST_TAIL, 31, 31);
    const yarn = s.give(weaver, DARK_YARN, 9);
    s.world.items.setHue(yarn, 0x44);
    for (let i = 0; i < 4; i++) use(weaver, yarn, i % 2 === 0 ? head : tail);
    assert.deepEqual(
      s.clilocs(weaver).filter((n) => n >= 1010001 && n <= 1010004),
      [1010001, 1010002, 1010003, 1010004],
      'the cloth takes shape, whichever half is used',
    );
    assert.equal(count(weaver, BOLT), 0);
    use(weaver, yarn, tail);
    assert.equal(
      s.clilocs(weaver).at(-1),
      500368,
      'You create some cloth and put it in your backpack.',
    );
    assert.deepEqual(
      inPack(weaver, BOLT).map((bolt) => bolt.hue),
      [0x44],
    );
    assert.equal(yarn.amount, 4);
    use(weaver, yarn, s.give(weaver, DAGGER));
    assert.equal(s.clilocs(weaver).at(-1), 500367, 'Try using that on a loom.');

    const scissors = s.give(weaver, SCISSORS);
    // A bolt cut where it lies leaves its cloth there; cloth cut in the pack leaves its bandages there.
    const bolt = inPack(weaver, BOLT)[0]!;
    s.world.items.move(bolt, { kind: 'world', map: 0, x: 30, y: 31, z: 0 });
    use(weaver, scissors, bolt);
    assert.equal(s.world.items.get(bolt.serial), undefined);
    assert.deepEqual(
      s.world.items
        .at(0, 30, 31)
        .filter((item) => item.itemId === CLOTH)
        .map((cloth) => [cloth.amount, cloth.hue]),
      [[50, 0x44]],
    );
    const cloth = s.give(weaver, CLOTH, 3);
    use(weaver, scissors, cloth);
    assert.deepEqual([count(weaver, CLOTH), count(weaver, BANDAGE)], [0, 3]);
    use(weaver, scissors, s.give(weaver, DAGGER));
    assert.equal(
      s.clilocs(weaver).at(-1),
      502440,
      'Scissors can not be used on that to produce anything.',
    );
  });

  test('what scissors cut keeps its colour on a pile of its own; hides are cut into as much leather', async () => {
    const { s, count, inPack, use } = await farm();
    const [HIDES, LEATHER] = [0x1079, 0x1081];
    const traits = s.world.traits.bind(s.world);
    s.world.traits = (graphic: number) =>
      graphic === HIDES || graphic === LEATHER
        ? { layer: 0, container: false, stackable: true }
        : traits(graphic);
    const tailor = s.person(1, 'Em', 30, 30);
    const scissors = s.give(tailor, SCISSORS);
    const piles = (): number[][] =>
      inPack(tailor, CLOTH)
        .map((pile) => [pile.amount, pile.hue])
        .sort((a, b) => a[0]! - b[0]!);
    // A red bolt cut beside a pile of plain cloth: neither takes the other's colour.
    s.give(tailor, CLOTH, 5);
    for (const all of [
      [
        [5, 0],
        [50, 0x21],
      ],
      [
        [5, 0],
        [100, 0x21],
      ],
    ]) {
      const bolt = s.world.items.create(
        BOLT,
        {
          kind: 'container',
          parent: s.world.items.equippedOn(tailor.serial, 21)!.serial,
          x: 60,
          y: 60,
        },
        1,
      );
      s.world.items.setHue(bolt, 0x21);
      use(tailor, scissors, bolt);
      assert.deepEqual(piles(), all);
    }
    const hides = s.give(tailor, HIDES, 4);
    use(tailor, scissors, hides);
    assert.deepEqual([count(tailor, HIDES), count(tailor, LEATHER)], [0, 4]);
  });

  test("the farmers' fields are planted with the world's spawns, picked by hand, and planted again", async (t) => {
    const real = Date.now;
    let ahead = 0;
    t.mock.method(Date, 'now', () => real() + ahead);
    const { s, use } = await farm();
    s.world.content = {
      ...s.world.content,
      spawns: [
        {
          id: 'cotton',
          name: 'farmablecotton',
          map: 0,
          x: 50,
          y: 50,
          z: 0,
          range: 2,
          max: 3,
          minDelay: 60,
          maxDelay: 60,
          entries: [{ kind: 'farmablecotton', max: 3 }],
        },
      ],
    };
    const spawns = s.world.services.get('world-spawns') as unknown as {
      generate(): { points: number; spawners: number; skipped: number };
      remove(): number;
    };
    assert.deepEqual(spawns.generate(), { points: 1, spawners: 0, skipped: 0, unknown: [] });
    const plants = (): ItemRecord[] =>
      [...s.world.items.all()].filter((item) => item.data?.kind === 'cotton plant');
    assert.equal(plants().length, 3);
    const plant = plants()[0]!;
    assert.ok(plant.itemId >= 0x0c51 && plant.itemId <= 0x0c54);
    assert.ok(plant.place.kind === 'world');
    const farmer = s.person(1, 'Di', plant.place.x, plant.place.y + 1);
    withLuck(0, () => use(farmer, plant));
    assert.equal(plant.itemId, 0x0cb6, 'picked bare');
    const lying = [...s.world.items.all()].filter(
      (item) => item.itemId === COTTON && item.place.kind === 'world',
    );
    assert.equal(lying.length, 1, 'its cotton left on the ground');
    // Another planted in its place a minute after, as the point waits, while the picked one stands bare.
    const growing = (): number =>
      plants().filter(
        (one) => !(one.data?.['props'] as Record<string, unknown> | undefined)?.['pickedAt'],
      ).length;
    ahead += 30_000;
    s.clock.advance(6000);
    assert.equal(growing(), 2, 'not yet');
    ahead += 35_000;
    s.clock.advance(6000);
    assert.equal(growing(), 3);
    // The picked one is gone five minutes on.
    ahead += 5 * 60 * 1000;
    s.clock.advance(5 * 60 * 1000);
    assert.equal(s.world.items.get(plant.serial), undefined);
    assert.equal(plants().length, 3);
    assert.ok(spawns.remove() >= 1);
    assert.equal(plants().length, 0, 'taken away with the spawns');
  });

  test('a spawn point whose area is its corners has its crops planted within them, each where it can be saved', async () => {
    const { s } = await farm();
    s.world.content = {
      ...s.world.content,
      spawns: [
        {
          id: 'cotton',
          name: 'farmablecotton',
          map: 0,
          x: 50,
          y: 50,
          z: 0,
          range: 2,
          max: 12,
          minDelay: 60,
          maxDelay: 60,
          entries: [{ kind: 'farmablecotton', max: 12 }],
          // The spawn files' corners, east before west as a few points have them.
          area: { x1: 60, y1: 42, x2: 55, y2: 44 },
        },
      ],
    };
    const spawns = s.world.services.get('world-spawns') as unknown as {
      generate(): { points: number };
    };
    spawns.generate();
    const plants = [...s.world.items.all()].filter((item) => item.data?.kind === 'cotton plant');
    assert.equal(plants.length, 12);
    for (const plant of plants) {
      assert.ok(plant.place.kind === 'world');
      const { x, y } = plant.place;
      assert.ok(x >= 55 && x <= 60 && y >= 42 && y <= 44, `${x}, ${y} is within the corners`);
    }
  });

  test('a field kept before its area was corners grows again within its rectangle', async (t) => {
    const real = Date.now;
    t.mock.method(Date, 'now', () => real() + 120_000);
    const { s } = await farm();
    // A region's field as it was kept: its west and north edges, width and height, with nothing standing.
    s.world.setScriptData('cloth', 'fields', {
      'region-felucca-1': {
        map: 0,
        x: 48,
        y: 48,
        z: 0,
        range: 8,
        minDelay: 10,
        maxDelay: 30,
        area: { x: 40, y: 40, width: 4, height: 3 },
        crops: { farmablecotton: { max: 2, plants: [], next: 0 } },
      },
    });
    s.clock.advance(6000);
    const plants = [...s.world.items.all()].filter((item) => item.data?.kind === 'cotton plant');
    assert.equal(plants.length, 1, 'one plant a turn, as the point waits');
    const place = plants[0]!.place;
    assert.ok(place.kind === 'world');
    assert.ok(place.x >= 40 && place.x <= 43 && place.y >= 40 && place.y <= 42);
  });

  test('a plant standing nowhere goes, and another grows in the field in its place', async (t) => {
    const real = Date.now;
    t.mock.method(Date, 'now', () => real() + 120_000);
    const { s } = await farm();
    // As a field whose area was misread planted it: no x or y, so it cannot be saved.
    const lost = s.world.items.create(0x0c51, { kind: 'world', map: 0, x: NaN, y: NaN, z: 0 }, 1);
    s.world.items.setData(lost, { kind: 'cotton plant' });
    s.world.setScriptData('cloth', 'fields', {
      cotton: {
        map: 0,
        x: 50,
        y: 50,
        z: 0,
        range: 2,
        minDelay: 10,
        maxDelay: 30,
        crops: { farmablecotton: { max: 1, plants: [lost.serial], next: 0 } },
      },
    });
    s.clock.advance(6000);
    assert.equal(s.world.items.get(lost.serial), undefined, 'the lost one is gone');
    const plants = [...s.world.items.all()].filter((item) => item.data?.kind === 'cotton plant');
    assert.equal(plants.length, 1, 'another in its place');
    const place = plants[0]!.place;
    assert.ok(place.kind === 'world' && Number.isFinite(place.x) && Number.isFinite(place.y));
  });

  test('a field whose area reaches over the map edge is planted only on the map', async () => {
    const { s } = await farm();
    const { width, height } = s.world.map(0);
    s.world.content = {
      ...s.world.content,
      spawns: [
        {
          id: 'edge',
          name: 'farmablecotton',
          map: 0,
          x: width - 2,
          y: height - 2,
          z: 0,
          range: 2,
          max: 6,
          minDelay: 60,
          maxDelay: 60,
          entries: [{ kind: 'farmablecotton', max: 6 }],
          area: { x1: width - 3, y1: height - 3, x2: width + 4, y2: height + 4 },
        },
      ],
    };
    (s.world.services.get('world-spawns') as unknown as { generate(): unknown }).generate();
    const plants = [...s.world.items.all()].filter((item) => item.data?.kind === 'cotton plant');
    assert.equal(plants.length, 6, 'all planted on the part that is on the map');
    for (const plant of plants) {
      assert.ok(plant.place.kind === 'world');
      assert.ok(plant.place.x < width && plant.place.y < height, 'none past the edge');
    }
  });
});
