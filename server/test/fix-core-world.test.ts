import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { item, system, type Creature } from '../src/scripting/index.ts';
import { lootPack } from '../src/scripting/loot.ts';
import { rollAmount } from '../src/scripting/runtime.ts';
import { ItemId } from '../src/world/item-traits.ts';
import { trackGroundTime } from '../src/world/decay.ts';
import { Layer } from '../src/world/item.ts';
import { scene } from './support/scene.ts';

const CORPSE = ItemId.corpse;
/** Where a ring is worn. */
const RING_LAYER = 8;
const GOLD = 0x0eed;

describe('fix core: creature corpses are saved', () => {
  test('a body and its loot lie on over a restart and go when their time is up', async () => {
    const s = scene();
    await s.scripts.load(null);
    const orc = s.npcs.spawn('orc', { map: 0, x: 40, y: 40, z: 0 }, 0)!;
    const body = s.scripts.engine.layCarcass(
      s.scripts.being(orc),
      [{ graphic: GOLD, amount: 40, x: 60, y: 60 }],
      60,
    );
    const gold = s.world.items.childrenOf(body.serial)[0]!;
    s.scripts.engine.remove(s.scripts.being(orc));
    s.clock.advance(20_000);

    const after = s.restart();
    await after.scripts.load(null);
    assert.equal(after.world.items.get(body.serial)?.itemId, CORPSE, 'the body lies on');
    assert.equal(after.world.items.get(gold.serial)?.amount, 40, 'with its gold');
    // Its time runs on from where it stood: forty seconds are left of the minute.
    after.clock.advance(39_000);
    assert.ok(after.world.items.get(body.serial), 'not yet');
    after.clock.advance(1_100);
    assert.equal(after.world.items.get(body.serial), undefined, 'gone at the minute');
    assert.equal(after.world.items.get(gold.serial), undefined, 'with what was in it');
  });
});

describe('fix core: a body given a new time to go', () => {
  test('goes at the new time, not the old', async () => {
    const s = scene();
    await s.scripts.load(null);
    const orc = s.npcs.spawn('orc', { map: 0, x: 40, y: 40, z: 0 }, 0)!;
    const body = s.scripts.engine.layCarcass(s.scripts.being(orc), [], 420);
    s.scripts.engine.remove(s.scripts.being(orc));
    s.scripts.engine.setCarcassDecay(body, 60);
    s.clock.advance(59_000);
    assert.ok(s.world.items.get(body.serial));
    s.clock.advance(1_100);
    assert.equal(s.world.items.get(body.serial), undefined);
  });
});

describe('fix core: fields', () => {
  test('a fire field lies over a poison field; nothing lies over a wall of stone', async () => {
    const s = scene();
    await s.scripts.load(null);
    const mage = s.scripts.being(s.person(0x100, 'Mage', 30, 30));
    const at = { map: 0, x: 33, y: 30 };
    const field = (kind: string, blocks: boolean) => ({ kind, by: mage, magery: 80, blocks });
    assert.ok(s.scripts.engine.conjure(0x3915, at, field('poison', false), 10));
    assert.ok(s.scripts.engine.conjure(0x398c, at, field('fire', false), 10), 'stacked');
    const wall = { map: 0, x: 35, y: 30 };
    assert.ok(s.scripts.engine.conjure(0x80, wall, field('wall', true), 10));
    assert.equal(s.scripts.engine.conjure(0x398c, wall, field('fire', false), 10), undefined);
  });
});

describe('fix core: saved state through the index', () => {
  test('scenery and a house are changed through setters, and kept over a restart', async () => {
    const s = scene();
    await s.scripts.load(null);
    const lamp = s.world.items.create(0x0a22, { kind: 'world', map: 0, x: 30, y: 30, z: 0 });
    s.scripts.thing(lamp).setFixed(true);
    const after = s.restart();
    await after.scripts.load(null);
    assert.equal(after.world.items.get(lamp.serial)?.fixed, true);
    after.scripts.thing(after.world.items.get(lamp.serial)!).setFixed(false);
    const again = after.restart();
    await again.scripts.load(null);
    assert.equal(again.world.items.get(lamp.serial)?.fixed, undefined);
  });
});

describe('fix core: moving worn things through a handle', () => {
  test("putting a worn thing in a bag, or on the ground, runs its kind's taking off", async () => {
    const s = scene();
    const off: string[] = [];
    s.scripts.builtin(
      item('fixcorering', { graphic: 0x108a, onUnequip: (_ring, who) => void off.push(who.name) }),
    );
    await s.scripts.load(null);
    const pia = s.person(0x101, 'Pia', 30, 30);
    const ring = s.scripts.being(pia).give('fixcorering', 1)!;
    assert.ok(s.scripts.being(pia).putOn(ring, RING_LAYER));
    const pack = s.world.items.equippedOn(pia.serial, Layer.backpack)!;
    ring.putIn(s.scripts.thing(pack));
    assert.deepEqual(off, ['Pia']);
    assert.ok(s.scripts.being(pia).putOn(ring, RING_LAYER));
    ring.place({ map: 0, x: 31, y: 30, z: 0 });
    assert.deepEqual(off, ['Pia', 'Pia']);
  });
});

describe('fix core: stats and timers', () => {
  test("a creature's stat set by setBaseStat stays through a recompute and a restart", async () => {
    const s = scene();
    await s.scripts.load(null);
    const orc = s.npcs.spawn('orc', { map: 0, x: 40, y: 40, z: 0 }, 0)!;
    s.scripts.being(orc).setBaseStat('str', 222);
    s.scripts.being(orc).recomputeStats();
    assert.equal(orc.record.str, 222);
    const after = s.restart();
    await after.scripts.load(null);
    assert.equal(after.world.mobiles.get(orc.serial)?.record.str, 222);
  });

  test("what was set to run later through a being's handle does not run after a script reload", async () => {
    const s = scene();
    await s.scripts.load(null);
    const ran: number[] = [];
    const orc = s.npcs.spawn('orc', { map: 0, x: 40, y: 40, z: 0 }, 0)!;
    s.scripts.being(orc).after(5, () => void ran.push(1));
    await s.scripts.load(null);
    s.clock.advance(6_000);
    assert.deepEqual(ran, []);
  });

  test('a system is told of each creature restored from the save', async () => {
    const s = scene();
    const seen: number[] = [];
    s.scripts.builtin(
      system('fixcorewatcher', ({ onCreatureRestored }) =>
        onCreatureRestored((creature: Creature) => void seen.push(creature.serial)),
      ),
    );
    await s.scripts.load(null);
    const orc = s.npcs.spawn('orc', { map: 0, x: 40, y: 40, z: 0 }, 0)!;
    assert.equal(seen.length, 0);
    const after = s.restart();
    await after.scripts.load(null);
    assert.ok(seen.includes(orc.serial));
  });
});

describe('fix core: time on the ground', () => {
  test('a thing that has lain half an hour has lain half an hour after a restart', async () => {
    const s = scene();
    await s.scripts.load(null);
    // As the server does as it starts.
    trackGroundTime(s.world, s.loop);
    // The game's clock is not always at a whole millisecond (a live loop's never is): it is saved all the same.
    s.clock.advance(0.25);
    const ham = s.world.items.create(0x09c9, { kind: 'world', map: 0, x: 30, y: 30, z: 0 });
    s.clock.advance(30 * 60_000);
    const after = s.restart();
    await after.scripts.load(null);
    trackGroundTime(after.world, after.loop);
    const lying = after.scripts.engine.lyingAbout(29 * 60).map((thing) => thing.serial);
    assert.ok(lying.includes(ham.serial), 'it has lain since before the restart');
  });
});

describe('fix core: loot', () => {
  test('gold is rolled from dice', () => {
    for (let i = 0; i < 50; i++) {
      const rolled = rollAmount('2d10+20');
      assert.ok(rolled >= 22 && rolled <= 40, String(rolled));
    }
    assert.equal(rollAmount(7), 7);
  });

  test('every mage scroll of its circles can be found, the eighth circle too', () => {
    const mage = (pack: 'low scrolls' | 'medium scrolls' | 'high scrolls') =>
      new Set(
        lootPack(pack)
          .filter((line) => line.until === 'aos')
          .flatMap((line) => (Array.isArray(line.item) ? line.item : [])),
      );
    assert.equal(mage('low scrolls').size, 24);
    assert.equal(mage('medium scrolls').size, 32);
    assert.equal(mage('high scrolls').size, 8);
    assert.ok(mage('high scrolls').has('resurrection scroll'));
  });
});
