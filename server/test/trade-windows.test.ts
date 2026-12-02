import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import { atLeast } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('trade-windows');

/**
 * The windows of the trades and shops, as a player is shown them and
 * answers them: Hal of Kotl City (the turn-in, the rewards, the claim, the
 * ring and Dr. Spector's journal), the Agents of the Crown of Blackthorn's
 * dungeon (the turn-in, the rewards, the claim and the shard shields), the
 * Black Market Merchant of Rising Tide (the cargo sold, the loot bought, the
 * Triton redeemed, the statue's lore, the wall map, a fellowship medallion,
 * Hook's map), a Sea Market shipping crate destroyed, and the Void Pool's
 * rewards and standing. Each is held to the golden
 * `goldens/windows/trade-windows.txt`.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);

async function world(era: 'tol' | 'ej' | 'hs' = 'ej', skills: Record<number, number> = {}) {
  const s = scene();
  for (const map of DEFAULT_MAPS) s.world.maps.set(map.id, { ...map, tiles: undefined });
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  for (const [name, since] of [
    ['kotl-city', 'tol'],
    ['rising-tide', 'ej'],
  ] as const)
    if (atLeast(era, since)) s.scripts.setSetting(`system:${name}`, 'running', 'on');
  s.clock.advance(4000);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const press = (m: Mobile, button: number): void => {
    const [serial, open] = [...m.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, `${m.name} has no window open`);
    s.answer(m, serial, open.typeId, button);
  };
  /** Two people side by side on a facet: the player, and one standing in for the trader. */
  const pair = (map: number): [Mobile, Mobile] => {
    const p = s.person(1, 'Hero', 10, 10, skills);
    const trader = s.person(2, 'Trader', 11, 10);
    s.world.relocate(p, { map, x: 100, y: 100, z: 0 });
    s.world.relocate(trader, { map, x: 101, y: 100, z: 0 });
    return [p, trader];
  };
  const crested = (m: Mobile, crest: string, count: number): Thing[] =>
    Array.from({ length: count }, (_, i) => {
      const made = being(m).give(i === 0 ? 'longsword' : 'gold ring', 1)!;
      made.set('crest', crest);
      return made;
    });
  const use = (m: Mobile, thing: Thing): void =>
    void s.scripts.use(m, s.world.items.get(thing.serial)!);
  const settle = (): Promise<void> => new Promise((done) => setImmediate(done));
  return { s, being, service, press, pair, crested, use, settle };
}

interface Trader {
  turnIn(by: Being, who: Being): void;
  showRewards(by: Being, who: Being): void;
  staff(action: string, body: Record<string, unknown>): unknown;
  describe(saved: Readonly<Record<string, unknown>>): { points: number };
}

describe('the turn-ins of Kotl City and Blackthorn', () => {
  for (const [name, crest, map, title, era] of [
    ['kotl-city', 'kotl', 5, 'Hal', 'tol'],
    ['blackthorn-dungeon', 'minax', 1, 'an Agent of the Crown', 'hs'],
  ] as const)
    test(`${title}: two to turn in, one turned in, the other left; the rewards, one claimed`, async () => {
      const w = await world(era);
      const [p, trader] = w.pair(map);
      const [first, second] = w.crested(p, crest, 2);
      const service = w.service<Trader>(name);
      service.turnIn(w.being(trader), w.being(p));
      w.press(p, 1);
      assert.equal(first!.exists, false);
      assert.equal(service.describe(w.being(p).saved).points, 1);
      w.press(p, 0);
      assert.equal(second!.exists, true);
      service.staff('points', { serial: p.serial, points: 60 });
      service.showRewards(w.being(trader), w.being(p));
      w.press(p, 2);
      await w.settle();
      w.press(p, 1);
      await w.settle();
      assert.ok(service.describe(w.being(p).saved).points < 60, 'a reward claimed');
    });

  test("Katalkotl's Ring: a skill chosen, and asked if they are sure; Dr. Spector's journal", async () => {
    const w = await world('tol');
    const [p] = w.pair(5);
    const kotl = w.service<{
      useRing(ring: Thing, by: Being): void;
      readJournal(journal: Thing, by: Being): void;
    }>('kotl-city');
    const ring = w.being(p).give('katalkotls ring', 1)!;
    kotl.useRing(ring, w.being(p));
    await w.settle();
    w.press(p, 2);
    await w.settle();
    w.press(p, 1);
    await w.settle();
    assert.equal(ring.data['ringSkill'], 'Magery');
    kotl.readJournal(w.being(p).give('journal of dr spector ii', 1)!, w.being(p));
  });

  test('the decorative shard shield deed: the shields to choose from', async () => {
    const w = await world('hs');
    const [p] = w.pair(1);
    const deed = w.being(p).give('decorative shard shield deed', 1)!;
    w.service<{ useShieldDeed(deed: Thing, by: Being): void }>('blackthorn-dungeon').useShieldDeed(
      deed,
      w.being(p),
    );
    w.press(p, 3);
    assert.ok(p.targetRequest, 'where to place it is asked');
  });
});

describe("Rising Tide's Black Market and its things", () => {
  test('the cargo sold, the loot bought; the Triton redeemed', async () => {
    const w = await world('ej', {
      [skill('Animal Taming')]: 100,
      [skill('Carpentry')]: 100,
    });
    const [p, merchant] = w.pair(0);
    const tide = w.service<{
      giveCargo(into: Thing, quality?: string): Thing | undefined;
      sellCargo(merchant: Being, by: Being): void;
      showRewards(merchant: Being, by: Being): void;
      staff(action: string, body: Record<string, unknown>): unknown;
      make(into: Thing, key: string, by?: Being): Thing | undefined;
      doubloonsOf(saved: Readonly<Record<string, unknown>>): number;
    }>('rising-tide');
    withLuck(0.5, () => {
      tide.giveCargo(w.being(p).pack!, 'exalted');
      tide.giveCargo(w.being(p).pack!, 'mythical');
    });
    withLuck(0, () => {
      tide.sellCargo(w.being(merchant), w.being(p));
      w.press(p, 1);
    });
    w.press(p, 0);
    assert.ok(tide.doubloonsOf(w.being(p).saved) > 0, 'sold for doubloons');
    tide.staff('doubloons', { serial: p.serial, doubloons: 200_000 });
    tide.showRewards(w.being(merchant), w.being(p));
    w.press(p, 1);
    await w.settle();
    w.press(p, 1);
    await w.settle();
    assert.ok(tide.doubloonsOf(w.being(p).saved) < 200_000, 'loot bought');
    const triton = tide.make(w.being(p).pack!, 'triton', w.being(p))!;
    w.use(p, triton);
    await w.settle();
    w.press(p, 2);
    await w.settle();
    assert.equal(triton.exists, true, 'not now: kept');
  });

  test("the statue's lore, the wall map, a fellowship medallion and Hook's map", async () => {
    const w = await world('ej', { [skill('Carpentry')]: 100 });
    const [p] = w.pair(0);
    const tide = w.service<{ make(into: Thing, key: string, by?: Being): Thing | undefined }>(
      'rising-tide',
    );
    w.use(p, tide.make(w.being(p).pack!, 'mysterious statue', w.being(p))!);
    for (const kind of ['pirate wall map', 'fellowship medallion', 'hooks treasure map']) {
      const made = w.being(p).give(kind, 1);
      assert.ok(made, kind);
      w.use(p, made);
    }
  });
});

describe('the Sea Market and the Void Pool', () => {
  test('a shipping crate: destroying it is asked first', async () => {
    const w = await world('hs');
    const [p] = w.pair(0);
    const crate = w.being(p).give('shipping crate', 1)!;
    crate.set('owner', p.serial);
    const menu = w
      .service<{ thingMenu(viewer: Being, thing: Thing): { cliloc: number; run(): void }[] }>(
        'sea-market',
      )
      .thingMenu(w.being(p), crate);
    menu.find((one) => one.cliloc === 1116522)!.run();
    await w.settle();
    w.press(p, 2);
    await w.settle();
    assert.equal(crate.exists, true, 'cancelled: kept');
    menu.find((one) => one.cliloc === 1116522)!.run();
    await w.settle();
    w.press(p, 1);
    await w.settle();
    assert.equal(crate.exists, false, 'destroyed');
  });

  test("the Void Pool: Vela's rewards, and where the battle stands", async () => {
    const w = await world('hs');
    const [p] = w.pair(0);
    const pool = w.service<{
      addPoints(who: Being, amount: number): number;
      showRewards(by: Being): void;
      showStatus(by: Being): void;
    }>('void-pool');
    pool.addPoints(w.being(p), 3000);
    pool.showRewards(w.being(p));
    w.press(p, 1);
    pool.showStatus(w.being(p));
    w.press(p, 1);
  });
});
