import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { HouseSystem } from '../src/world/houses.ts';
import { MultiData } from '../src/world/multis.ts';
import { scene } from './support/scene.ts';
import { TEST_HOUSE, buildMultiFiles } from './support/terrain.ts';

async function harbour() {
  const s = scene();
  const { index, data } = buildMultiFiles();
  const real = MultiData.parse(index, data);
  // The test world has one building; every ship takes its shape here.
  s.world.multis = {
    get: (id: number) => real.get(id <= 0x17 ? TEST_HOUSE : id),
  } as unknown as MultiData;
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
  return { s, settle };
}

describe('boats', () => {
  test('a deed puts a ship on the water with keys, a tillerman, a hold and locked planks; it sails, turns and stops on command', async () => {
    const { s } = await harbour();
    const captain = s.person(1, 'Captain', 40, 50);
    const deed = s.scripts.being(captain).give('small ship deed', 1)!;
    s.scripts.use(captain, s.world.items.get(deed.serial)!);
    s.pick(captain, { x: 40, y: 40 });
    const ship = [...s.world.houses.values()][0];
    assert.ok(ship, 'the ship is on the water');
    assert.equal(
      [...s.world.items.all()].filter((item) => item.data?.kind === 'ship key').length,
      2,
    );
    const store = s.world.scriptData.get('boats')?.get(`boat:${ship.serial}`) as {
      tiller: number;
      planks: number[];
      facing: number;
    };
    assert.ok(s.world.items.get(store.tiller), 'a tillerman');
    assert.equal(
      s.world.items.get(store.planks[0]!)?.data?.props?.['locked'],
      true,
      'locked planks',
    );
    // Aboard, "forward one" takes the ship a tile north, and the captain with it.
    s.world.relocate(captain, { x: 40, y: 40, z: ship.z });
    s.scripts.heard(captain, 'forward one');
    assert.deepEqual([ship.x, ship.y, captain.x, captain.y], [40, 39, 40, 39]);
    assert.equal(s.clilocs(captain).at(-1), 501429, 'Aye aye sir.');
    s.scripts.heard(captain, 'turn right');
    s.clock.advance(600);
    assert.equal(
      (s.world.scriptData.get('boats')?.get(`boat:${ship.serial}`) as { facing: number }).facing,
      1,
      'facing east',
    );
    assert.equal(ship.multiId, 0x01);
    s.scripts.heard(captain, 'forward');
    s.clock.advance(1100);
    assert.ok(ship.x > 40, 'sailing east');
    s.scripts.heard(captain, 'stop');
    const x = ship.x;
    s.clock.advance(1000);
    assert.equal(ship.x, x, 'stopped');
  });

  test('dry docked by its owner from ashore, it becomes an item in the pack, placed again as a deed is', async () => {
    const { s, settle } = await harbour();
    const captain = s.person(1, 'Captain', 40, 50);
    const deed = s.scripts.being(captain).give('small ship deed', 1)!;
    s.scripts.use(captain, s.world.items.get(deed.serial)!);
    s.pick(captain, { x: 40, y: 40 });
    const ship = [...s.world.houses.values()][0]!;
    const tiller = s.world.items.get(
      (s.world.scriptData.get('boats')?.get(`boat:${ship.serial}`) as { tiller: number }).tiller,
    )!;
    // Not until it lies at anchor.
    s.world.relocate(captain, { x: 40, y: 46, z: 0 });
    s.scripts.use(captain, tiller);
    await settle();
    assert.equal(s.clilocs(captain).at(-1), 1010570, 'You must lower the anchor to dock the boat.');
    assert.equal(s.world.houses.size, 1, 'still on the water');
    s.world.relocate(captain, { x: 40, y: 40, z: ship.z });
    s.scripts.heard(captain, 'drop anchor');
    assert.equal(s.clilocs(captain).at(-1), 501444, 'Ar, anchor dropped sir.');
    s.world.relocate(captain, { x: 40, y: 46, z: 0 });
    s.scripts.use(captain, tiller);
    await settle();
    const [serial, open] = [...captain.gumps.entries()].at(-1)!;
    s.answer(captain, serial, open.typeId, 1);
    await settle();
    assert.equal(s.world.houses.size, 0, 'the ship is gone from the water');
    const docked = [...s.world.items.all()].find((item) => item.data?.kind === 'dry docked ship');
    assert.ok(docked, 'and in the pack');
    s.scripts.use(captain, docked);
    s.pick(captain, { x: 60, y: 40 });
    assert.equal(s.world.houses.size, 1, 'on the water again');
  });

  /** A small ship put on the water at 40,40 by a captain, who is then aboard. */
  async function afloat() {
    const { s, settle } = await harbour();
    const captain = s.person(1, 'Captain', 40, 50);
    const deed = s.scripts.being(captain).give('small ship deed', 1)!;
    s.scripts.use(captain, s.world.items.get(deed.serial)!);
    s.pick(captain, { x: 40, y: 40 });
    const ship = [...s.world.houses.values()][0]!;
    const store = (): { tiller: number; planks: number[]; facing: number; anchored?: boolean } =>
      s.world.scriptData.get('boats')?.get(`boat:${ship.serial}`) as never;
    s.world.relocate(captain, { x: 40, y: 40, z: ship.z });
    return { s, settle, captain, ship, store };
  }

  test('with nobody in sight it sails on with all aboard, and whoever comes by sees it where it is', async () => {
    const { s, captain, ship } = await afloat();
    const crate = s.world.items.create(0x0e3d, {
      kind: 'world',
      map: 0,
      x: ship.x,
      y: ship.y,
      z: ship.z,
    });
    const hand = s.npcs.spawn('nightmare', { map: 0, x: ship.x, y: ship.y, z: ship.z })!;
    // A lamp of the ship's own, which goes with it from beyond the test building's few tiles too.
    const lamp = s.world.items.create(0x0a22, {
      kind: 'world',
      map: 0,
      x: ship.x,
      y: ship.y + 9,
      z: ship.z,
    });
    new HouseSystem(s.world, s.loop).addFitting(ship, lamp);
    const offset = (item: typeof crate): [number, number] => {
      assert.ok(item.place.kind === 'world');
      return [item.place.x - ship.x, item.place.y - ship.y];
    };
    const where = [offset(crate), offset(lamp)];
    s.scripts.heard(captain, 'slow forward');
    // The captain is carried off, out of sight of it.
    s.world.relocate(captain, { x: 110, y: 110, z: 0 });
    const seen = [0xf3, 0x1a, 0xf6, 0x78, 0x77].map((id) => s.packets(captain, id).length);
    const from = ship.y;
    s.clock.advance(5_000);
    assert.ok(ship.y < from - 3, 'it sailed on');
    assert.deepEqual([offset(crate), offset(lamp)], where, 'what is aboard went with it');
    assert.deepEqual([hand.x, hand.y], [ship.x, ship.y]);
    assert.deepEqual(
      [0xf3, 0x1a, 0xf6, 0x78, 0x77].map((id) => s.packets(captain, id).length),
      seen,
      'and nobody was told',
    );
    for (const item of [crate, lamp]) {
      assert.ok(item.place.kind === 'world');
      const { x, y } = item.place;
      assert.ok(s.world.items.at(0, x, y).includes(item), 'found where it lies');
      assert.ok(!s.world.items.at(0, x, y + 3).includes(item), 'and nowhere else');
    }
    // One just near enough to see the ship is told of its next step.
    s.world.relocate(captain, { x: ship.x, y: ship.y + 20, z: 0 });
    const before = s.packets(captain, 0xf3).length + s.packets(captain, 0x1a).length;
    s.clock.advance(1_100);
    assert.ok(s.packets(captain, 0xf3).length + s.packets(captain, 0x1a).length > before);
    assert.deepEqual(s.scripts.errors, []);
  });

  test('an anchored ship neither sails nor turns', async () => {
    const { s, captain, ship, store } = await afloat();
    s.scripts.heard(captain, 'drop anchor');
    s.scripts.heard(captain, 'turn right');
    assert.equal(s.clilocs(captain).at(-1), 501419, 'Ar, the anchor is down sir!');
    s.clock.advance(600);
    assert.equal(store().facing, 0, 'still facing north');
    s.scripts.heard(captain, 'forward');
    assert.equal(s.clilocs(captain).at(-1), 501419);
    s.clock.advance(600);
    assert.deepEqual([ship.x, ship.y], [40, 40]);
    s.scripts.heard(captain, 'raise anchor');
    s.scripts.heard(captain, 'turn right');
    s.clock.advance(600);
    assert.equal(store().facing, 1, 'turned once the anchor is up');
  });

  test("the slow orders are known by the client's keywords for them", async () => {
    const { s, captain, ship } = await afloat();
    // Words the ship does not know by heart, with the keyword the client sends for "slow left" (0x50).
    s.scripts.heard(captain, 'slow left, if you please', [0x50]);
    s.clock.advance(1100);
    assert.ok(ship.x < 40 && ship.y === 40, 'drifting to port');
    s.scripts.heard(captain, 'stop');
    const x = ship.x;
    // "slow backwards" is heard by the client as "slow back" (0x53).
    s.scripts.heard(captain, 'slow backwards', [0x53]);
    s.clock.advance(1100);
    assert.ok(ship.y > 40 && ship.x === x, 'backing slowly');
    s.scripts.heard(captain, 'stop');
    const y = ship.y;
    // "back right one" (0x5e) is a step astern to starboard; "slow forward" is heard as "forward" too, and is slow.
    s.scripts.heard(captain, 'one back right', [0x5e]);
    assert.deepEqual([ship.x, ship.y], [x + 1, y + 1]);
  });

  test('one aboard who walks onto an open plank steps ashore beyond it', async () => {
    const { s, captain, ship, store } = await afloat();
    const being = s.scripts.being(captain);
    const starboard = s.world.items.get(store().planks[0]!)!;
    // The starboard plank of a ship facing north is two tiles east of its middle.
    const at = s.scripts.thing(starboard).spot!;
    assert.deepEqual([at.x, at.y], [42, 40]);
    const onto = { map: 0, x: at.x, y: at.y, z: ship.z };
    s.world.relocate(captain, { x: at.x - 1, y: at.y, z: ship.z });
    // Shut, it is only a plank.
    assert.equal(s.scripts.engine.forbidden('step', being, onto), undefined);
    assert.deepEqual([captain.x, captain.y], [at.x - 1, at.y]);
    // Opened from aboard, a step onto it lands them on the ground beyond.
    s.scripts.use(captain, starboard);
    assert.equal(starboard.itemId, 0x3ed4, 'the plank is out');
    assert.notEqual(
      s.scripts.engine.forbidden('step', being, onto),
      undefined,
      'the step is not taken',
    );
    assert.deepEqual([captain.x, captain.y], [at.x + 1, at.y], 'ashore, a tile beyond the plank');
    // From ashore the plank is walked onto as any tile is.
    assert.equal(s.scripts.engine.forbidden('step', being, onto), undefined);
  });

  test('the tillerman, used from aboard, asks its owner the name and growls at anyone else', async () => {
    const { s, settle, captain, ship, store } = await afloat();
    const tiller = s.world.items.get(store().tiller)!;
    // Both at the stern, within reach of him.
    const mate = s.person(2, 'Mate', 41, 42);
    s.world.relocate(mate, { x: 41, y: 42, z: ship.z });
    s.world.relocate(captain, { x: 40, y: 42, z: ship.z });
    s.scripts.use(mate, tiller);
    await settle();
    const growl = s.clilocs(mate).at(-1)!;
    assert.ok(growl >= 1042876 && growl <= 1042879, "Arr, don't do that!");
    assert.equal(mate.gumps.size, 0);
    s.scripts.use(captain, tiller);
    await settle();
    assert.equal(s.clilocs(captain).at(-1), 502580, 'What dost thou wish to name thy ship?');
    assert.equal(captain.gumps.size, 1, 'asked its name');
    assert.equal(s.world.houses.size, 1, 'and not dry docked');
    // Named, the ship's tillerman is called by it.
    assert.equal(s.scripts.looks(tiller), undefined, 'a tiller man');
    s.scripts.heard(captain, 'set name Gull');
    assert.deepEqual(s.scripts.looks(tiller), { cliloc: 1042884, args: 'Gull' });
  });

  test('a ship is not dry docked with a creature aboard', async () => {
    const { s, settle, captain, ship, store } = await afloat();
    s.scripts.heard(captain, 'drop anchor');
    const dog = s.scripts.engine.makeCreature('dog', { map: 0, x: 40, y: 41, z: ship.z }, 0)!;
    s.world.relocate(captain, { x: 40, y: 46, z: 0 });
    s.scripts.use(captain, s.world.items.get(store().tiller)!);
    await settle();
    assert.equal(
      s.clilocs(captain).at(-1),
      502495,
      'You cannot dock the ship with beings on board!',
    );
    s.scripts.engine.remove(dog);
    s.scripts.use(captain, s.world.items.get(store().tiller)!);
    await settle();
    assert.equal(captain.gumps.size, 1, 'asked whether to dry dock it');
  });

  test('a ship lasts thirteen days from its last use: its tillerman says how worn it is, one aboard keeps it as new, and left alone it cries out and goes down', async (t) => {
    const { s, captain, store } = await afloat();
    const DAY = 24 * 3600 * 1000;
    const real = Date.now;
    let ahead = 0;
    t.mock.method(Date, 'now', () => real() + ahead);
    const boats = s.world.services.get('boats') as unknown as {
      tillerTooltip(tiller: unknown): { cliloc: number }[];
      find(serial: number): number | undefined;
    };
    const tiller = store().tiller;
    // What the panel tells a ship from a house by.
    for (const serial of s.world.houses.keys()) assert.equal(boats.find(serial), serial);
    const shows = (): number[] =>
      boats.tillerTooltip(s.scripts.thing(s.world.items.get(tiller)!)).map((line) => line.cliloc);
    assert.deepEqual(shows(), [1043010], 'This structure is like new.');
    ahead += 7 * DAY;
    assert.deepEqual(shows(), [1043013], 'fairly worn, with half its time gone');
    // A minute with its captain aboard, and it is as new.
    s.clock.advance(61_000);
    assert.deepEqual(shows(), [1043010]);
    ahead += 14 * DAY;
    s.clock.advance(61_000);
    assert.equal(s.world.houses.size, 1, 'no ship goes down under a player');
    // Left alone past its time, it goes down, its tillerman crying out five times.
    s.world.relocate(captain, { x: 40, y: 46, z: 0 });
    ahead += 13 * DAY + 60_000;
    assert.deepEqual(shows(), [1043015], 'This structure is in danger of collapsing.');
    s.clock.advance(61_000);
    assert.equal(s.world.houses.size, 1, 'not at once');
    s.clock.advance(30_000);
    for (const cry of [1007168, 1007169, 1007170, 1007171, 1007172])
      assert.ok(s.clilocs(captain).includes(cry), `the tillerman cries ${cry}`);
    assert.equal(s.world.houses.size, 0, 'gone');
    assert.equal(s.world.items.get(tiller), undefined, 'its tillerman with it');
  });

  test('before High Seas whoever holds its key may dry dock it', async () => {
    const { s, settle, captain, store } = await afloat();
    s.scripts.heard(captain, 'drop anchor');
    s.world.relocate(captain, { x: 40, y: 46, z: 0 });
    const tiller = s.world.items.get(store().tiller)!;
    const mate = s.person(2, 'Mate', 41, 46);
    s.scripts.use(mate, tiller);
    await settle();
    assert.equal(
      s.clilocs(mate).at(-1),
      502494,
      'You must have a key to the ship to dock the boat.',
    );
    const key = s.scripts.being(mate).give('ship key', 1)!;
    key.set('keyValue', (store() as unknown as { key: number }).key);
    s.scripts.use(mate, tiller);
    await settle();
    const [serial, open] = [...mate.gumps.entries()].at(-1)!;
    s.answer(mate, serial, open.typeId, 1);
    await settle();
    assert.equal(s.world.houses.size, 0, 'the ship is gone from the water');
    const docked = [...s.world.items.all()].find((item) => item.data?.kind === 'dry docked ship');
    assert.equal(s.scripts.thing(docked!).holder?.serial, mate.serial, "in the mate's pack");
  });

  test('its tillerman is hailed from ashore as far as twelve tiles off, seen or not', async () => {
    const { s, settle, captain, store } = await afloat();
    s.scripts.heard(captain, 'drop anchor');
    const tiller = s.world.items.get(store().tiller)!;
    const at = s.scripts.thing(tiller).spot!;
    s.world.relocate(captain, { x: at.x, y: at.y + 13, z: 0 });
    s.scripts.use(captain, tiller);
    await settle();
    assert.equal(captain.gumps.size, 0, 'thirteen tiles off is too far');
    s.world.relocate(captain, { x: at.x, y: at.y + 12, z: 0 });
    s.scripts.use(captain, tiller);
    await settle();
    assert.equal(captain.gumps.size, 1, 'at twelve he asks whether to dry dock the ship');
  });

  test('from High Seas the helm is taken from beside the tillerman only', async () => {
    const { s, settle, captain, ship, store } = await afloat();
    s.world.setEra('hs', { by: 'a test', backup: null });
    // Read again, for what High Seas brings.
    await s.scripts.load(null);
    const tiller = s.world.items.get(store().tiller)!;
    const { x, y } = s.scripts.thing(tiller).spot!;
    const boats = s.world.services.get('boats') as { shipOf(who: unknown): number | undefined };
    const aboard = (far: number): void => {
      for (let dx = -far; dx <= far; dx++)
        for (let dy = -far; dy <= far; dy++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== far) continue;
          s.world.relocate(captain, { x: x + dx, y: y + dy, z: ship.z });
          if (boats.shipOf(s.scripts.being(captain)) === ship.serial) return;
        }
      assert.fail(`no deck ${far} tiles from the tillerman`);
    };
    aboard(3);
    s.scripts.use(captain, tiller);
    await settle();
    assert.equal(s.clilocs(captain).at(-1), 500295, 'You are too far away to do that.');
    aboard(2);
    s.clock.advance(1000);
    s.scripts.use(captain, tiller);
    await settle();
    assert.ok(s.clilocs(captain).includes(1116727), 'You are now piloting this vessel.');
  });

  test('the pets beside their master come aboard by the plank with them; a plank with someone on it is not shut', async () => {
    const { s, captain, ship, store } = await afloat();
    const starboard = s.world.items.get(store().planks[0]!)!;
    const at = s.scripts.thing(starboard).spot!;
    // Opened and unlocked from aboard, then used from the shore beside it.
    s.scripts.use(captain, starboard);
    s.scripts.thing(starboard).set('locked', undefined);
    assert.equal(starboard.itemId, 0x3ed4, 'the plank is out');
    s.world.relocate(captain, { x: at.x + 1, y: at.y, z: 0 });
    const dog = s.scripts.engine.makeCreature('dog', { map: 0, x: at.x + 2, y: at.y, z: 0 }, 0)!;
    const stray = s.scripts.engine.makeCreature(
      'dog',
      { map: 0, x: at.x + 2, y: at.y + 1, z: 0 },
      0,
    )!;
    (
      s.world.services.get('pets') as unknown as { adopt(pet: unknown, master: unknown): void }
    ).adopt(dog, s.scripts.being(captain));
    s.scripts.use(captain, starboard);
    assert.deepEqual([captain.x, captain.y], [at.x, at.y], 'aboard, on the plank');
    assert.deepEqual([dog.x, dog.y], [at.x, at.y], 'and the dog with them');
    assert.deepEqual([stray.x, stray.y], [at.x + 2, at.y + 1], "nobody else's creature comes");
    // Standing on it, they cannot shut it; a step inboard, they can.
    s.scripts.use(captain, starboard);
    assert.equal(starboard.itemId, 0x3ed4, 'still out');
    s.scripts.engine.remove(dog);
    s.world.relocate(captain, { x: at.x - 1, y: at.y, z: ship.z });
    s.scripts.use(captain, starboard);
    assert.equal(starboard.itemId, 0x3eb2, 'shut');
  });

  test('a plank is used from up to eight tiles ashore: locked, it says so; unlocked, it opens, then takes one aboard', async () => {
    const { s, captain, store } = await afloat();
    const starboard = s.world.items.get(store().planks[0]!)!;
    const at = s.scripts.thing(starboard).spot!;
    s.world.relocate(captain, { x: at.x + 4, y: at.y, z: 0 });
    s.scripts.use(captain, starboard);
    assert.equal(s.clilocs(captain).at(-1), 502503, 'That is locked.');
    assert.equal(starboard.itemId, 0x3eb2, 'still shut');
    s.scripts.thing(starboard).set('locked', undefined);
    s.scripts.use(captain, starboard);
    assert.equal(starboard.itemId, 0x3ed4, 'opened from ashore');
    s.scripts.use(captain, starboard);
    assert.deepEqual([captain.x, captain.y], [at.x, at.y], 'aboard, on the plank');
    // Nine tiles off is too far.
    s.scripts.use(captain, starboard);
    s.world.relocate(captain, { x: at.x + 9, y: at.y, z: 0 });
    const was = starboard.itemId;
    s.scripts.use(captain, starboard);
    assert.equal(starboard.itemId, was);
  });

  test('one aboard a ship that is sunk under them is left where they stand', async () => {
    const { s, captain, ship } = await afloat();
    const boats = s.world.services.get('boats') as unknown as { sinkShip(ship: number): void };
    boats.sinkShip(ship.serial);
    assert.equal(s.world.houses.size, 0, 'the ship is gone');
    assert.deepEqual([captain.x, captain.y], [40, 40], 'and they are in the water it stood on');
  });
});
