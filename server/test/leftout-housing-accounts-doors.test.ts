import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createLogger } from '../src/log.ts';
import type { Recipe, Thing } from '../src/scripting/index.ts';
import { loadContent } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';

/**
 * Time of Legends' house-only crafted doors (Publish 90) and Publish 107's
 * rule for them: made by masons and tinkers, set only in a house by its
 * owner or a co-owner (before Endless Journey not one of its owner's
 * design), and doors of the house once locked down there.
 */

const real = loadContent(join(import.meta.dirname, '..', 'content'), createLogger('silent'));
const TINKERING = SKILL_NAMES.indexOf('Tinkering');
const NO_CONTAINER = 0xffffffff;

interface Crafting {
  recipes(trade: string): readonly Recipe[];
  make(
    by: ReturnType<ReturnType<typeof scene>['scripts']['being']>,
    tool: Thing,
    trade: string,
    recipe: Recipe,
  ): void;
}

async function home(era: EraKey) {
  const s = scene();
  s.world.content = { ...s.world.content, crafts: real.crafts };
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((one) => /door|houses|crafting/i.test(String(one.where))),
    [],
  );
  const owner = s.person(1, 'Owner', 40, 46, { [TINKERING]: 1200 });
  const deed = s.scripts.being(owner).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(owner, s.world.items.get(deed.serial)!);
  s.pick(owner, { x: 40, y: 44 });
  const house = [...s.world.houses.values()][0]!;
  assert.ok(house, 'the house stands');
  s.world.relocate(owner, { x: 40, y: 41, z: 0 });
  const being = (m: Mobile) => s.scripts.being(m);
  const crafting = () => s.world.services.get('crafting') as unknown as Crafting;
  /** Picks a thing up and sets it down on the ground. */
  const setDown = (m: Mobile, thing: Thing, at: { x: number; y: number }): void => {
    lift(s.world, m, thing.serial, 1);
    drop(s.world, m, thing.serial, at.x, at.y, 0, NO_CONTAINER);
  };
  const lockDown = (m: Mobile, thing: Thing): void => {
    s.say(m, 'I wish to lock this down');
    s.pick(m, s.world.items.get(thing.serial)!);
  };
  const makeFriend = (who: Mobile): void => {
    const key = `house:${house.serial}`;
    const kept = s.world.scriptData.get('houses')?.get(key) as { friends: number[] };
    s.world.setScriptData('houses', key, { ...kept, friends: [...kept.friends, who.serial] });
  };
  return { s, owner, house, being, crafting, setDown, lockDown, makeFriend };
}

describe('crafted house doors', () => {
  test('a tinker makes the eight metal doors from Time of Legends, each a door of its way, House Only', async () => {
    const hs = await home('hs');
    assert.equal(
      hs
        .crafting()
        .recipes('Tinkering')
        .some((one) => one.label.includes('metal door')),
      false,
      'not before Time of Legends',
    );
    assert.equal(
      hs.s.scripts.thing(hs.s.give(hs.owner, 0x0eed)).engine.named('left metal door s in')?.kind,
      undefined,
    );

    const w = await home('tol');
    const doors = w
      .crafting()
      .recipes('Tinkering')
      .filter((one) => one.label.includes('metal door'));
    assert.equal(doors.length, 8);
    assert.equal(
      w
        .crafting()
        .recipes('Masonry')
        .filter((one) => one.label.startsWith('stone door')).length,
      4,
    );
    const left = doors.find((one) => one.label === 'left metal door s in')!;
    const tools = w.s.give(w.owner, 0x1eb8);
    w.s.give(w.owner, 0x1bf2, 50);
    withLuck(0, () =>
      w.crafting().make(w.being(w.owner), w.s.scripts.thing(tools), 'Tinkering', left),
    );
    w.s.clock.advance(3000);
    const made = w
      .being(w.owner)
      .pack!.contents()
      .find((one) => one.kind === 'left metal door s in');
    assert.ok(made, 'the door is made');
    assert.equal(made.graphic, 0x679, 'shut, west, counter-clockwise');
    assert.equal(made.data['houseOnly'], true);
    assert.equal(made.data['cliloc'], 1156080);
    const tooltips = w.s.world.services.get('tooltips') as unknown as {
      item(thing: Thing): { cliloc: number }[];
    };
    assert.ok(
      tooltips.item(made).some((one) => one.cliloc === 1153494),
      'House Only',
    );
  });

  test('set down outside a house, or by one who does not co-own it, it goes back to the pack', async () => {
    const w = await home('tol');
    const door = w.being(w.owner).give('right metal door e in', 1)!;
    w.s.world.relocate(w.owner, { x: 40, y: 47, z: 0 });
    w.setDown(w.owner, door, { x: 41, y: 48 });
    assert.ok(door.isWithin(w.being(w.owner).pack!), 'outside the house: back in the pack');
    const friend = w.s.person(2, 'Friend', 40, 41);
    w.makeFriend(friend);
    const theirs = w.being(friend).give('stone door s in', 1)!;
    w.setDown(friend, theirs, { x: 41, y: 41 });
    assert.ok(theirs.isWithin(w.being(friend).pack!), 'a friend is no co-owner');
    w.s.world.relocate(w.owner, { x: 40, y: 41, z: 0 });
    w.setDown(w.owner, door, { x: 41, y: 41 });
    assert.deepEqual(
      door.spot && [door.spot.x, door.spot.y],
      [41, 41],
      'the owner sets it in the house',
    );
    // Not into a bag that may be carried.
    const bag = w.being(w.owner).pack!.add(0x0e75, 1, { apart: true })!;
    const another = w.being(w.owner).give('stone door e out', 1)!;
    assert.notEqual(
      w.s.scripts.engine.forbidden('put', w.being(w.owner), { thing: another, into: bag }),
      undefined,
    );
    assert.equal(
      w.s.scripts.engine.forbidden('put', w.being(w.owner), {
        thing: another,
        into: w.being(w.owner).pack!,
      }),
      undefined,
    );
  });

  test("before Endless Journey not in a house of its owner's design; from it in any house", async () => {
    for (const era of ['tol', 'ej'] as const) {
      const w = await home(era);
      // The test's house taken for one of its owner's design.
      const design = w.s.world.services.get('house-design') as object;
      w.s.world.services.set('house-design', { ...design, isDesigned: () => true });
      const door = w.being(w.owner).give('stone door s out', 1)!;
      w.setDown(w.owner, door, { x: 41, y: 41 });
      assert.equal(door.isWithin(w.being(w.owner).pack!), era === 'tol', era);
    }
  });

  test('locked down, it opens to whom the house lets in; from Publish 107 only locked down', async () => {
    for (const era of ['tol', 'ej'] as const) {
      const w = await home(era);
      const door = w.being(w.owner).give('stone door s in', 1)!;
      w.setDown(w.owner, door, { x: 41, y: 41 });
      const shut = door.graphic;
      // Set down and not locked down: before Endless Journey it opens as it stands; from it, not at all.
      w.s.scripts.use(w.owner, w.s.world.items.get(door.serial)!);
      assert.equal(door.graphic, era === 'tol' ? shut + 1 : shut, `${era}: not locked down`);
      if (door.graphic !== shut) w.s.scripts.use(w.owner, w.s.world.items.get(door.serial)!);
      assert.equal(door.graphic, shut);
      w.lockDown(w.owner, door);
      assert.notEqual(door.data['lockedDown'], undefined, 'locked down');
      w.s.scripts.use(w.owner, w.s.world.items.get(door.serial)!);
      assert.equal(door.graphic, shut + 1, 'open to its owner');
      // It shuts itself after a while.
      w.s.clock.advance(21_000);
      assert.equal(door.graphic, shut, 'shut again');
      // A stranger, in a private house: You are not allowed to access this.
      const stranger = w.s.person(3, 'Stranger', 41, 42);
      w.s.world.relocate(stranger, { x: 40, y: 41, z: 0 });
      w.s.scripts.use(stranger, w.s.world.items.get(door.serial)!);
      assert.equal(door.graphic, shut);
      assert.ok(w.s.clilocs(stranger).includes(1061637));
      // A friend of the house may.
      w.makeFriend(stranger);
      w.s.scripts.use(stranger, w.s.world.items.get(door.serial)!);
      assert.equal(door.graphic, shut + 1, 'open to a friend');
      // What makes it a door of the house is saved with it.
      const again = w.s.restart();
      const kept = again.scripts.thing(again.world.items.get(door.serial)!);
      assert.equal(kept.kind, 'stone door s in');
      assert.equal(kept.data['houseOnly'], true);
      assert.equal(kept.data['lockedDown'], door.data['lockedDown']);
      again.loop.stop();
    }
  });
});
