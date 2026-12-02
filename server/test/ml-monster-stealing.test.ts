import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { Region } from '../src/world/content.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { isCommon, rareChance } from '../scripts/game/skills/monster-stealing.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * Stealing from monsters (Mondain's Legacy, Publish 57): once a monster;
 * what it carries; a grandmaster's chance of a rare thing by skill and fame,
 * only in Felucca's dungeons and champion spawns; the rare things' use; and
 * nothing of it before Mondain's Legacy.
 */

const map = (id: number, name: string) => ({
  id,
  name,
  fileIndex: id,
  width: 7168,
  height: 4096,
  trammelRules: id !== 0,
  tiles: undefined,
});
const REGIONS: Region[] = [
  { name: 'Despise', map: 0, kind: 'dungeon', guarded: false, rects: [[100, 100, 100, 100]] },
];
const skill = (name: string): number => SKILL_NAMES.indexOf(name);

async function world(era: EraKey = 'ml') {
  const s = scene();
  s.world.maps.set(0, map(0, 'Felucca') as never);
  s.world.maps.set(1, map(1, 'Trammel') as never);
  s.world.content = { ...s.world.content, regions: REGIONS };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  s.clock.advance(100);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const thief = (spot: { map: number; x: number; y: number }, points = 120): Mobile => {
    const m = s.person(1, 'Thief', 10, 10, { [skill('Stealing')]: points });
    s.world.relocate(m, { ...spot, z: 0 });
    return m;
  };
  const monster = (spot: { map: number; x: number; y: number }): Mobile =>
    s.npcs.spawn('skeleton', { ...spot, x: spot.x + 1, z: 0 }, 0)!;
  const steal = (m: Mobile, target: Mobile, roll = 0): void => {
    s.scripts.engine.service<{ steal(by: Being): void }>('thievery')!.steal(being(m));
    withLuck(roll, () => s.pick(m, target));
  };
  const pack = (m: Mobile): Thing[] => being(m).pack?.contents() ?? [];
  const has = (m: Mobile, kind: string): Thing | undefined =>
    pack(m).find((one) => one.kind === kind);
  return { s, being, thief, monster, steal, pack, has };
}

const RARES = [
  'seed of life',
  'mana draught',
  'gem of salvation',
  'balm of strength',
  'balm of wisdom',
  'balm of swiftness',
  'balm of protection',
  'stone skin lotion',
  'life shield lotion',
];

describe('stealing from monsters', () => {
  test("the publish's chances: by Stealing, and by fame's forty levels", () => {
    assert.equal(rareChance(120, 30000), 15, "the publish's own example");
    assert.equal(rareChance(100, 1), 2);
    assert.equal(rareChance(105, 11300), 6, 'level 15: one more');
    assert.equal(rareChance(115, 18800), 10, 'level 25: two more');
    assert.equal(rareChance(119.9, 26300), 11, 'level 35: three more');
    assert.equal(
      rareChance(99.9, 30000),
      5,
      'below a grandmaster, the fame alone (and no try at all)',
    );
  });

  test("a grandmaster in Felucca's dungeons steals a rare thing; a monster is stolen from once", async () => {
    const w = await world();
    const m = w.thief({ map: 0, x: 150, y: 150 });
    const target = w.monster({ map: 0, x: 150, y: 150 });
    w.steal(m, target);
    assert.ok(w.s.clilocs(m).includes(1094947), 'a special item');
    assert.ok(
      w.pack(m).some((one) => RARES.includes(one.kind ?? '')),
      'one of the nine',
    );
    w.steal(m, target);
    assert.ok(w.s.clilocs(m).includes(1094948), 'stolen from already');
  });

  test("not on Trammel's rules or outside a dungeon, nor below a grandmaster", async () => {
    const w = await world();
    const m = w.thief({ map: 1, x: 150, y: 150 });
    w.steal(m, w.monster({ map: 1, x: 150, y: 150 }));
    assert.ok(!w.s.clilocs(m).includes(1094947), 'none on Trammel');
    w.s.world.relocate(m, { map: 0, x: 500, y: 500, z: 0 });
    w.steal(m, w.monster({ map: 0, x: 500, y: 500 }));
    assert.ok(!w.s.clilocs(m).includes(1094947), 'none outside a dungeon');
    const novice = w.s.person(2, 'Novice', 150, 150, { [skill('Stealing')]: 99.9 });
    w.steal(novice, w.monster({ map: 0, x: 150, y: 150 }));
    assert.ok(!w.s.clilocs(novice).includes(1094947));
  });

  test('what a monster carries is its loot of gold, bandages, gems, potions and scrolls', async () => {
    const w = await world();
    const m = w.thief({ map: 0, x: 500, y: 500 });
    const target = w.monster({ map: 0, x: 500, y: 500 });
    w.steal(m, target, 0.5);
    const carried = w.s.scripts.being(target).pack?.contents() ?? [];
    assert.ok(carried.every(isCommon), 'only the common things');
  });

  test('the seed of life heals 25 to 40, ten minutes between; one balm or lotion replaces another', async () => {
    const w = await world();
    const m = w.thief({ map: 0, x: 500, y: 500 });
    const me = w.being(m);
    me.setHits(1);
    const seed = me.give('seed of life', 1)!;
    withLuck(0, () => void w.s.scripts.use(m, w.s.world.items.get(seed.serial)!));
    assert.equal(me.hits, 26);
    const second = me.give('seed of life', 1)!;
    void w.s.scripts.use(m, w.s.world.items.get(second.serial)!);
    assert.ok(w.s.clilocs(m).includes(1079263), 'ten minutes between');
    const str = me.str;
    const balm = me.give('balm of strength', 1)!;
    void w.s.scripts.use(m, w.s.world.items.get(balm.serial)!);
    assert.equal(me.str, str + 10);
    const lotion = me.give('stone skin lotion', 1)!;
    void w.s.scripts.use(m, w.s.world.items.get(lotion.serial)!);
    assert.equal(me.str, str, 'the balm replaced');
    assert.deepEqual(me.resistMod('stone skin lotion'), { physical: 30, fire: -5, cold: -5 });
    w.s.clock.advance(30 * 60_000 + 11_000);
    assert.ok(w.s.clilocs(m).includes(1095134), 'worn off');
    assert.equal(me.resistMod('stone skin lotion'), undefined);
  });

  test("the gem of salvation: on its carrier's death, the choice to rise, the gem spent", async () => {
    const w = await world();
    const m = w.thief({ map: 0, x: 500, y: 500 });
    w.being(m).give('gem of salvation', 1);
    w.s.combat.kill(m);
    w.s.clock.advance(2_100);
    assert.equal(w.being(m).dead, true);
    const [serial, open] = [...m.gumps.entries()].at(-1)!;
    w.s.answer(m, serial, open.typeId, 1);
    await new Promise((done) => setImmediate(done));
    assert.equal(w.being(m).dead, false, 'risen');
    assert.ok(w.s.clilocs(m).includes(1095132));
    assert.equal(w.has(m, 'gem of salvation'), undefined, 'spent');
  });

  test("nothing of it before Mondain's Legacy", async () => {
    const w = await world('se');
    assert.equal(w.s.world.services.get('monster-stealing'), undefined);
    assert.equal(w.s.scripts.engine.itemKindNames().includes('seed of life'), false);
  });
});
