import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Creature } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { moveMobile } from '../src/world/presence.ts';
import { scene } from './support/scene.ts';
import { TEST_MAPS } from './support/terrain.ts';

/** Numbers that look drawn by chance and are the same each time. */
function drawn(seed: number): (below: number) => number {
  let state = seed;
  return (below) => {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
    return (state >>> 8) % below;
  };
}

const serials = (found: readonly { serial: number }[]): number[] =>
  found.map((one) => one.serial).sort((a, b) => a - b);
const within = (
  one: { x: number; y: number },
  at: { x: number; y: number },
  range: number,
): boolean => Math.abs(one.x - at.x) <= range && Math.abs(one.y - at.y) <= range;

describe('looking about', () => {
  const wide = TEST_MAPS.map((map) => ({ ...map, width: 256, height: 256 }));

  test('what comes into sight is what is in sight now and was not before, however far the move', async () => {
    const s = scene(wide);
    s.world.setEra('tol', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const r = drawn(3);
    const spot = (): { x: number; y: number } => ({ x: r(100), y: r(100) });
    const people = Array.from({ length: 30 }, (_, i) => {
      const { x, y } = spot();
      const person = s.person(0x100 + i, `P${i}`, x, y);
      person.viewRange = 18 + r(7);
      if (i % 5 === 0) person.client = undefined;
      return person;
    });
    for (let i = 0; i < 60; i++) s.npcs.spawn('cow', { map: 0, ...spot(), z: 0 }, 0);
    for (let i = 0; i < 300; i++)
      s.world.items.create(0x0eed, { kind: 'world', map: 0, ...spot(), z: 0 });
    const everyone = [...s.world.mobiles.values()];
    const lying = [...s.world.items.all()].flatMap((item) =>
      item.place.kind === 'world'
        ? [{ serial: item.serial, x: item.place.x, y: item.place.y }]
        : [],
    );

    for (let n = 0; n < 2000; n++) {
      const from = spot();
      // Most often a step, as in play.
      const to = n % 4 === 0 ? spot() : { x: from.x + r(3) - 1, y: from.y + r(3) - 1 };
      const range = 18 + r(7);
      const before = 18 + r(7);
      assert.deepEqual(
        serials(s.world.mobilesComeInto(0, to, from, range)),
        serials(everyone.filter((one) => within(one, to, range) && !within(one, from, range))),
      );
      assert.deepEqual(
        serials(s.world.items.comeInto(0, to, range, from, before)),
        serials(lying.filter((one) => within(one, to, range) && !within(one, from, before))),
      );
      const { still, met, left } = s.world.watchersOfMove(0, from, to, people[1]!);
      const watching = people.filter((one) => one.client && one !== people[1]);
      const see = (one: Mobile, at: { x: number; y: number }): boolean =>
        s.world.inViewOf(one, 0, at.x, at.y);
      assert.deepEqual(
        serials(still),
        serials(watching.filter((one) => see(one, to) && see(one, from))),
      );
      assert.deepEqual(
        serials(met),
        serials(watching.filter((one) => see(one, to) && !see(one, from))),
      );
      assert.deepEqual(
        serials(left),
        serials(watching.filter((one) => !see(one, to) && see(one, from))),
      );
    }
    s.loop.stop();
  });

  test('one whom a script sends to another map as they step is taken from those who saw them, and from nobody else', async () => {
    const s = scene([...wide, { ...wide[0]!, id: 1, name: 'Other' }]);
    await s.scripts.load(null);
    const walker = s.person(0x100, 'Pat', 50, 50);
    // At the edge of sight before the step, and out of it after.
    const edge = s.person(0x101, 'Sam', 32, 50);
    const far = s.person(0x102, 'Kim', 20, 50);
    const there = s.person(0x103, 'Lee', 60, 50);
    s.world.relocate(there, { x: 60, y: 50, z: 0, map: 1 });
    s.world.placed = (mobile) => {
      if (mobile === walker && mobile.map === 0)
        s.world.relocate(mobile, { x: 55, y: 50, z: 0, map: 1 });
    };
    moveMobile(s.world, walker, { x: 51, y: 50, z: 0 }, 2);
    const removed = (who: Mobile): number =>
      s.packets(who, 0x1d).filter((packet) => packet.readUInt32BE(1) === walker.serial).length;
    assert.deepEqual([edge, far, there].map(removed), [1, 0, 0]);
    // And they are shown what is about them there, though it lies where they could see on the map they left.
    const shown = (who: Mobile, whom: Mobile): boolean =>
      s.packets(who, 0x78).some((packet) => packet.readUInt32BE(3) === whom.serial);
    assert.deepEqual([shown(walker, there), shown(there, walker)], [true, true]);
    s.loop.stop();
  });

  test('a creature is among the people while it has a master or is summoned, wherever it goes', async () => {
    const s = scene(wide);
    await s.scripts.load(null);
    const { engine } = s.scripts;
    const person = s.person(0x100, 'Pat', 30, 30);
    const cow = s.npcs.spawn('cow', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    const being = s.scripts.being(cow) as Creature;
    const near = (x: number, y: number): number[] =>
      serials(engine.peopleNear({ map: 0, x, y }, 3));

    assert.deepEqual(near(30, 30), [person.serial]);
    being.setMaster(s.scripts.being(person));
    assert.deepEqual(near(30, 30), [person.serial, cow.serial]);
    s.world.relocate(cow, { x: 33, y: 30, z: 0 });
    assert.deepEqual(near(30, 30), [person.serial, cow.serial], 'after a step to another sector');
    s.world.relocate(cow, { x: 90, y: 90, z: 0 });
    assert.deepEqual([near(30, 30), near(90, 90)], [[person.serial], [cow.serial]]);
    being.setMaster(undefined);
    assert.deepEqual(near(90, 90), [], 'let go');
    being.setSummoned(true);
    assert.deepEqual(near(90, 90), [cow.serial], 'summoned');
    being.setMaster(s.scripts.being(person));
    being.setMaster(undefined);
    assert.deepEqual(near(90, 90), [cow.serial], 'summoned still, with no master');
    s.npcs.remove(cow);
    assert.deepEqual(near(90, 90), [], 'gone');
    s.loop.stop();
  });

  test('a creature at rest is found where it has been moved to, until it is woken or gone', async () => {
    const s = scene(wide);
    await s.scripts.load(null);
    const { engine } = s.scripts;
    const cow = s.npcs.spawn('cow', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    const resting = (x: number, y: number): number[] =>
      serials(engine.restingNear({ map: 0, x, y }, 5));

    assert.deepEqual(resting(30, 30), []);
    // With no player about, its next thought is to sleep.
    s.clock.advance(3000);
    assert.deepEqual(resting(30, 30), [cow.serial]);
    s.world.relocate(cow, { x: 100, y: 100, z: 0 });
    assert.deepEqual([resting(30, 30), resting(100, 100)], [[], [cow.serial]]);
    // A player coming near wakes it.
    s.person(0x100, 'Pat', 102, 100);
    assert.deepEqual(resting(100, 100), []);
    const other = s.npcs.spawn('cow', { map: 0, x: 200, y: 200, z: 0 }, 0)!;
    s.clock.advance(3000);
    assert.deepEqual(resting(200, 200), [other.serial]);
    s.npcs.remove(other);
    assert.deepEqual(resting(200, 200), []);
    s.loop.stop();
  });
});
