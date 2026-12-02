import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Teleporter } from '../src/world/content.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SHORES, shoresNearest, type Strandedness } from '../scripts/game/world/strandedness.ts';
import { bestiary } from './support/game.ts';
import { scene } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/**
 * The world around, where it had gone astray: a public moongate's heat of
 * battle is a fight with a player, not with a creature, and from Age of
 * Shadows one they began; a teleporter takes nobody dragging something from
 * Mondain's Legacy; a champion spawn in a dungeon is as dark as the dungeon;
 * nobody comes into the game standing in the sea; a trap goes off for one
 * who steps onto it, not for one who comes into the game on it; a mark
 * container marks the rune that goes into it; and the camps of the wilds are
 * kept by the world's clock and manned again after a restart.
 */

/** The world's light as a player's client was last told it (0x4F). */
const light = (s: ReturnType<typeof scene>, who: Mobile): number | undefined =>
  s.packets(who, 0x4f).at(-1)?.[1];

describe('public moongates', () => {
  test('a fight with a creature keeps nobody from a gate; one with a player does, in red', async () => {
    const s = scene();
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    const m = s.person(1, 'Traveller', 30, 31);
    const gate = s.world.items.create(0x0f6c, { kind: 'world', map: 0, x: 30, y: 30, z: 0 });
    s.world.items.setData(gate, { kind: 'public moongate' });
    const quarrel = (player: boolean) => ({
      at: s.scripts.engine.now(),
      criminal: false,
      canReport: false,
      name: 'someone',
      player,
    });
    const being = s.scripts.being(m);
    // An orc they have struck, and one that has struck them.
    being.quarrels.aggressed.set(900, quarrel(false));
    being.quarrels.aggressors.set(901, quarrel(false));
    s.scripts.use(m, gate);
    assert.equal(m.gumps.size, 1, 'the list of gates is offered');
    assert.equal(s.clilocs(m).includes(1005564), false);
    for (const [serial, open] of [...m.gumps.entries()]) s.answer(m, serial, open.typeId, 0);
    // Another player they have struck.
    being.quarrels.aggressed.set(2, quarrel(true));
    const before = m.gumps.size;
    s.scripts.use(m, gate);
    assert.equal(m.gumps.size, before, 'no list');
    assert.equal(s.clilocs(m).at(-1), 1005564, 'Wouldst thou flee during the heat of battle??');
    const told = s.packets(m, 0xc1).at(-1)!;
    assert.equal(told.readUInt16BE(10), 0x22, 'said in red');
  });
});

describe('public moongates, from Age of Shadows', () => {
  test('one whom another player attacked may flee by a gate; one who began the fight may not', async () => {
    const s = scene();
    s.world.setEra('aos', { by: 'a test', backup: null });
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    const m = s.person(1, 'Traveller', 30, 31);
    const gate = s.world.items.create(0x0f6c, { kind: 'world', map: 0, x: 30, y: 30, z: 0 });
    s.world.items.setData(gate, { kind: 'public moongate' });
    const quarrel = {
      at: s.scripts.engine.now(),
      criminal: false,
      canReport: false,
      name: 'someone',
      player: true,
    };
    const being = s.scripts.being(m);
    being.quarrels.aggressors.set(2, quarrel);
    s.scripts.use(m, gate);
    assert.equal(m.gumps.size, 1, 'the list of gates is offered');
    for (const [serial, open] of [...m.gumps.entries()]) s.answer(m, serial, open.typeId, 0);
    being.quarrels.aggressed.set(2, quarrel);
    s.scripts.use(m, gate);
    assert.equal(m.gumps.size, 0, 'no list');
    assert.equal(s.clilocs(m).at(-1), 1005564, 'Wouldst thou flee during the heat of battle??');
  });
});

describe('teleporters', () => {
  test("before Mondain's Legacy one dragging something is taken with it", async () => {
    const s = scene();
    const spot = (x: number, y: number) => ({ map: 0, x, y, z: 0 });
    const teleporters: Teleporter[] = [{ from: spot(30, 30), to: spot(5, 50) }];
    s.world.content = { ...s.world.content, teleporters };
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    const m = s.person(1, 'Walker', 10, 30);
    const coin = s.world.items.create(0x0eed, { kind: 'world', map: 0, x: 10, y: 30, z: 0 });
    m.holding = { item: coin, origin: { kind: 'world', map: 0, x: 10, y: 30, z: 0 } };
    s.world.relocate(m, spot(30, 30));
    s.scripts.stepped(m);
    assert.deepEqual([m.x, m.y], [5, 50]);
    assert.equal(s.clilocs(m).includes(1071955), false);
  });

  test("from Mondain's Legacy one dragging something is not taken", async () => {
    const s = scene();
    s.world.setEra('ml', { by: 'a test', backup: null });
    const spot = (x: number, y: number) => ({ map: 0, x, y, z: 0 });
    const teleporters: Teleporter[] = [{ from: spot(30, 30), to: spot(5, 50) }];
    s.world.content = { ...s.world.content, teleporters };
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    const m = s.person(1, 'Walker', 10, 30);
    const coin = s.world.items.create(0x0eed, { kind: 'world', map: 0, x: 10, y: 30, z: 0 });
    m.holding = { item: coin, origin: { kind: 'world', map: 0, x: 10, y: 30, z: 0 } };
    s.world.relocate(m, spot(30, 30));
    s.scripts.stepped(m);
    assert.deepEqual([m.x, m.y], [30, 30], 'left where they stand');
    assert.equal(s.clilocs(m).at(-1), 1071955, 'You cannot teleport while dragging an object.');
    m.holding = undefined;
    s.world.relocate(m, spot(29, 30));
    s.scripts.stepped(m);
    s.world.relocate(m, spot(30, 30));
    s.scripts.stepped(m);
    assert.deepEqual([m.x, m.y], [5, 50], 'taken once their hands are empty');
  });
});

describe('day and night', () => {
  test('a champion spawn in a dungeon is as dark as the dungeon; one under the sky darkens the day', async () => {
    const s = scene();
    s.world.content = {
      ...s.world.content,
      regions: [
        { name: 'Deep', map: 0, kind: 'dungeon', guarded: false, rects: [[40, 40, 10, 10]] },
      ],
    };
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    // A spawn at its fourth level wherever one asks.
    s.world.services.set('champion-spawns', { levelAt: () => 4 } as never);
    const gm = s.person(2, 'Staff', 5, 5);
    gm.accessLevel = 2;
    s.scripts.command(gm, '[globallight 0');
    const who = s.person(1, 'Delver', 30, 30);
    s.scripts.being(who).checkLight(true);
    assert.equal(light(s, who), 5, 'under the sky: one more than its level');
    s.world.relocate(who, { x: 45, y: 45, z: 0, map: 0 });
    s.scripts.stepped(who);
    assert.equal(light(s, who), 26, 'in a dungeon: dark as the dungeon');
  });
});

describe('strandedness', () => {
  test('the landing places of a sea, the nearest first; none where there is no sea', () => {
    assert.deepEqual(shoresNearest(0, 1500, 1900)[0], [1496, 1880]);
    assert.deepEqual(shoresNearest(1, 4550, 2340)[0], [4551, 2345], 'the Sea Market');
    assert.deepEqual(shoresNearest(4, 800, 1350)[0], [789, 1347]);
    assert.deepEqual(shoresNearest(3, 100, 100), [], 'Malas has no sea to be lost in');
  });

  test('one who comes into the game standing in the sea is put on the nearest shore; nobody else is moved', async () => {
    const s = scene();
    const terrain = testTerrain();
    s.world.tileData = terrain.data;
    s.world.map(0).tiles = terrain.tiles;
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    const stranded = s.world.services.get('strandedness') as unknown as Strandedness;
    // The test map's water is the one tile at 20, 10; a landing place is put on it, so the shore is beside it.
    const shores = SHORES as Record<number, readonly (readonly [number, number])[]>;
    const real = shores[0]!;
    shores[0] = [[20, 10]];
    try {
      const dry = s.person(1, 'Dry', 30, 30);
      assert.equal(stranded.isStranded(s.scripts.being(dry)), false);
      s.world.events.emit('player.enter', { serial: dry.serial, name: dry.name });
      assert.deepEqual([dry.x, dry.y], [30, 30], 'one on dry land stays');
      const wet = s.person(2, 'Wet', 20, 10);
      assert.equal(stranded.isStranded(s.scripts.being(wet)), true);
      const staff = s.person(3, 'Staff', 20, 10);
      staff.accessLevel = 2;
      assert.equal(stranded.isStranded(s.scripts.being(staff)), false, 'staff are left be');
      s.world.events.emit('player.enter', { serial: wet.serial, name: wet.name });
      assert.notDeepEqual([wet.x, wet.y], [20, 10], 'out of the water');
      assert.ok(
        Math.max(Math.abs(wet.x - 20), Math.abs(wet.y - 10)) === 1,
        'on the tile beside it',
      );
      assert.equal(stranded.isStranded(s.scripts.being(wet)), false);
    } finally {
      shores[0] = real;
    }
  });
});

describe('traps', () => {
  test('a trap goes off for one who steps onto it, not for one who comes into the game standing on it', async () => {
    const s = scene();
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    const trap = s.world.items.create(4360, { kind: 'world', map: 0, x: 30, y: 30, z: 0 });
    s.world.items.setData(trap, { kind: 'spike trap' });
    const m = s.person(1, 'Delver', 30, 30);
    const hits = m.hits;
    s.world.events.emit('player.enter', { serial: m.serial, name: m.name });
    s.scripts.stepped(m);
    assert.equal(m.hits, hits, 'unhurt where they already stood');
    assert.equal(s.clilocs(m).includes(500852), false);
    s.world.relocate(m, { x: 31, y: 30, z: 0 });
    s.scripts.stepped(m);
    s.world.relocate(m, { x: 30, y: 30, z: 0 });
    s.scripts.stepped(m);
    assert.equal(s.clilocs(m).at(-1), 500852, 'You stepped onto a spike trap!');
    assert.ok(m.hits < hits, 'and hurt');
  });
});

describe("Malas's mark containers", () => {
  test('a rune is marked once it is in the container, and nothing else goes in', async () => {
    const s = scene();
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    const m = s.person(1, 'Pilgrim', 30, 31);
    // The heap of bones, which holds things as a pouch does.
    const pouch = s.world.items.create(0x0eca, { kind: 'world', map: 0, x: 30, y: 30, z: 0 });
    s.world.items.setData(pouch, { kind: 'mark container' });
    s.scripts
      .thing(pouch)
      .set('markContainer', { target: { map: 0, x: 77, y: 88, z: 0 }, autoLock: false });
    const rune = s.scripts.being(m).give('recall rune', 1)!;
    const coin = s.give(m, 0x0eed, 5);
    assert.equal(lift(s.world, m, coin.serial, 5), undefined);
    drop(s.world, m, coin.serial, 0, 0, 0, pouch.serial);
    assert.equal(s.world.items.childrenOf(pouch.serial).length, 0, 'gold does not go in');
    assert.equal(s.scripts.engine.runeMark(rune), undefined, 'not marked while it is in the pack');
    assert.equal(lift(s.world, m, rune.serial, 1), undefined);
    drop(s.world, m, rune.serial, 0, 0, 0, pouch.serial);
    assert.equal(s.world.items.childrenOf(pouch.serial).length, 1, 'the rune goes in');
    const mark = s.scripts.engine.runeMark(rune);
    assert.deepEqual([mark?.x, mark?.y], [77, 88], 'marked for the place the container leads to');
  });
});

describe('the camps of the wilds', () => {
  /** A scene with the creatures a camp keeps, read from their scripts. */
  async function withKinds(s: ReturnType<typeof scene>, kinds: readonly string[]) {
    for (const kind of await bestiary()) if (kinds.includes(kind.key)) s.scripts.builtin(kind);
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    return s;
  }
  type Camps = {
    raise(kind: string, at: { map: number; x: number; y: number; z: number }): string | undefined;
    status(): { id: string; kind: string; prisoner: boolean; decaying: boolean }[];
  };
  const campsOf = (s: ReturnType<typeof scene>): Camps =>
    s.world.services.get('camps') as unknown as Camps;
  const count = (s: ReturnType<typeof scene>, kind: string): number =>
    s.scripts.engine.creatures().filter((one) => !one.gone && one.kind === kind).length;

  test("a mage's camp has its gates, its sign and two mages, and is gone half an hour on", async (t) => {
    const s = await withKinds(scene(), ['mage']);
    const real = Date.now;
    let ahead = 0;
    t.mock.method(Date, 'now', () => real() + ahead);
    const id = campsOf(s).raise('magecamp', { map: 0, x: 150, y: 150, z: 0 });
    assert.ok(id);
    assert.equal(count(s, 'mage'), 2);
    const graphics = s.world.items.inRange(0, 150, 150, 8).map((item) => item.itemId);
    for (const graphic of [0x0839, 0x083b, 0x0bae])
      assert.ok(graphics.includes(graphic), `0x${graphic.toString(16)} stands`);
    assert.equal(campsOf(s).status()[0]?.decaying, true, 'its time runs from when it is raised');
    ahead += 29 * 60_000;
    s.clock.advance(6000);
    assert.equal(campsOf(s).status().length, 1, 'still standing');
    ahead += 2 * 60_000;
    s.clock.advance(6000);
    assert.equal(campsOf(s).status().length, 0, 'gone');
    assert.equal(count(s, 'mage'), 0, 'its mages with it');
    assert.equal(s.world.items.inRange(0, 150, 150, 8).length, 0, 'and its gates and sign');
  });

  test("an elf brigand camp is of Mondain's Legacy", async () => {
    const before = await withKinds(scene(), ['elfbrigand', 'noble', 'seekerofadventure']);
    assert.equal(
      campsOf(before).raise('elfbrigandcamp', { map: 0, x: 150, y: 150, z: 0 }),
      undefined,
    );
    const s = scene();
    s.world.setEra('ml', { by: 'a test', backup: null });
    await withKinds(s, ['elfbrigand', 'noble', 'seekerofadventure']);
    assert.ok(campsOf(s).raise('elfbrigandcamp', { map: 0, x: 150, y: 150, z: 0 }));
    assert.equal(count(s, 'elfbrigand'), 4);
    assert.equal(campsOf(s).status()[0]?.prisoner, true);
  });

  test('a camp stands through a restart as it was, its creatures saved; one that had begun to go goes in its time', async (t) => {
    const real = Date.now;
    let ahead = 0;
    t.mock.method(Date, 'now', () => real() + ahead);
    const kinds = ['brigand', 'noble', 'seekerofadventure'];
    const s = await withKinds(scene(), kinds);
    assert.ok(campsOf(s).raise('brigandcamp', { map: 0, x: 150, y: 150, z: 0 }));
    assert.ok(campsOf(s).raise('brigandcamp', { map: 0, x: 60, y: 60, z: 0 }));
    // One of the first camp's brigands is killed: it is not made again.
    const slain = s.scripts.engine
      .creatures()
      .find((one) => one.kind === 'brigand' && Math.abs(one.x - 150) <= 10)!;
    s.scripts.engine.remove(slain);
    // The second camp's chests are emptied: it begins to go.
    for (const chest of s.world.items
      .inRange(0, 60, 60, 3)
      .filter((item) => [0x0e3c, 0x0e3e, 0x09a9, 0x09ab, 0x0e40, 0x0e42].includes(item.itemId)))
      for (const thing of s.world.items.childrenOf(chest.serial)) s.scripts.thing(thing).remove();
    s.clock.advance(6000);
    assert.deepEqual(
      campsOf(s)
        .status()
        .map((camp) => camp.decaying)
        .sort(),
      [false, true],
    );
    const again = await withKinds(s.restart(), kinds);
    again.clock.advance(100);
    assert.equal(campsOf(again).status().length, 2, 'both camps stand');
    assert.equal(count(again, 'brigand'), 7, 'with their brigands, none doubled nor made again');
    assert.equal(
      count(again, 'noble') + count(again, 'seekerofadventure'),
      2,
      'and one prisoner each',
    );
    assert.deepEqual(
      campsOf(again)
        .status()
        .map((camp) => [camp.decaying, camp.prisoner])
        .sort(),
      [
        [false, true],
        [true, true],
      ],
      'the one going still going, the other standing, its prisoner in chains',
    );
    ahead += 6 * 60_000;
    again.clock.advance(6000);
    assert.equal(campsOf(again).status().length, 1, 'the camp that was going is gone in its time');
    assert.equal(campsOf(again).status()[0]?.decaying, false, 'and the other stands');
    assert.equal(count(again, 'brigand'), 3, "the going camp's brigands with it");
    assert.equal(
      again.world.items.inRange(0, 60, 60, 8).filter((item) => item.fixed).length,
      0,
      'nothing of the camp that went is left',
    );
  });

  test('a camp manned before creatures were saved is manned again at a restart; one that had begun to go is taken away', async () => {
    const kinds = ['brigand', 'noble', 'seekerofadventure'];
    const s = await withKinds(scene(), kinds);
    assert.ok(campsOf(s).raise('brigandcamp', { map: 0, x: 150, y: 150, z: 0 }));
    assert.ok(campsOf(s).raise('brigandcamp', { map: 0, x: 60, y: 60, z: 0 }));
    for (const chest of s.world.items
      .inRange(0, 60, 60, 3)
      .filter((item) => [0x0e3c, 0x0e3e, 0x09a9, 0x09ab, 0x0e40, 0x0e42].includes(item.itemId)))
      for (const thing of s.world.items.childrenOf(chest.serial)) s.scripts.thing(thing).remove();
    s.clock.advance(6000);
    // As they were kept then: of an earlier start, not marked as saved, and their creatures gone with it.
    const kept = s.world.scriptData.get('camps')!;
    const all = kept.get('camps') as Record<string, { run?: number; saved?: true }>;
    for (const camp of Object.values(all)) {
      camp.run = 1;
      delete camp.saved;
    }
    kept.set('camps', all);
    for (const one of s.scripts.engine.creatures()) s.scripts.engine.remove(one);
    const again = await withKinds(s.restart(), kinds);
    again.clock.advance(100);
    assert.equal(campsOf(again).status().length, 1, 'the camp that was going is gone');
    assert.equal(campsOf(again).status()[0]?.decaying, false);
    assert.equal(count(again, 'brigand'), 4, 'the other has its brigands again');
    assert.equal(campsOf(again).status()[0]?.prisoner, true, 'and its prisoner in chains');
    assert.equal(
      again.world.items.inRange(0, 60, 60, 8).filter((item) => item.fixed).length,
      0,
      'nothing of the camp that went is left',
    );
    // Manned again, it is saved from now on: another restart does not man it twice.
    const third = await withKinds(again.restart(), kinds);
    third.clock.advance(100);
    assert.equal(count(third, 'brigand'), 4, 'not doubled');
  });

  test('a camp whose prisoner could not be made stands until its chests are emptied', async () => {
    const s = await withKinds(scene(), ['brigand']);
    const id = campsOf(s).raise('brigandcamp', { map: 0, x: 150, y: 150, z: 0 })!;
    // As it is kept when no prisoner could be made: none written down.
    const kept = s.world.scriptData.get('camps')!;
    const all = kept.get('camps') as Record<string, { prisoner?: number }>;
    const prisoner = s.scripts.engine.creatures().find((one) => one.serial === all[id]!.prisoner)!;
    s.scripts.engine.remove(prisoner);
    delete all[id]!.prisoner;
    kept.set('camps', all);
    assert.equal(campsOf(s).status()[0]?.prisoner, false);
    s.clock.advance(6000);
    assert.equal(campsOf(s).status()[0]?.decaying, false, 'its chests are still full');
  });
});
