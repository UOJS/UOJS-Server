import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { RECIPE_SCROLLS } from '../scripts/game/crafting/_recipes.ts';
import {
  KRAMPUS_SEASON,
  REWARDS,
  WAVES,
  drawReward,
  rewardChance,
  waveOf,
} from '../scripts/game/features/krampus/_data.ts';
import type { KrampusEncounter } from '../scripts/game/features/krampus/index.ts';
import type { SeasonalEvents } from '../scripts/game/features/seasonal-events/index.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';

/**
 * Endless Journey's part 8: the Krampus encounter (Publishes 103, 107 and
 * 111). Its season and setting, the trade routes' waves and how orders count
 * towards them, Krampus sighted and coming five minutes on with his guardians
 * and drakes, the orders halted meanwhile, his ways, the rewards on his fall,
 * the coin purse and its trinkets, the minions' candy canes, the titles, and
 * the whips' and shield orb's recipes. On Felucca alone, without terrain:
 * Krampus comes there for a world without Trammel.
 */

const DAY = 86_400_000;
const at = (x: number, y: number, z = 0) => ({ map: 0, x, y, z });
const KINDS = new Set([
  'krampus',
  'krampusminion',
  'frostdrake',
  'frostooze',
  'frostspider',
  'snowelemental',
  'iceelemental',
  'iceserpent',
  'frosttroll',
  'icefiend',
]);
const BEASTS = (await bestiary()).filter((kind) => KINDS.has(kind.key));

async function world(era: EraKey = 'ej', running = true, s: Scene = scene()) {
  const map = s.world.map(0);
  map.width = 6144;
  map.height = 4096;
  for (const kind of BEASTS) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  (s.world.content.regions as unknown[]).push(
    {
      name: 'Britain',
      map: 0,
      kind: 'town',
      guarded: true,
      rects: [
        [1416, 1498, 324, 279],
        [1385, 1538, 31, 239],
        [1416, 1777, 324, 60],
      ],
    },
    { name: 'Trinsic', map: 0, kind: 'town', guarded: true, rects: [[1816, 2664, 283, 231]] },
  );
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      accountOf: (serial: number) => `account${serial}`,
      accountCreated: () => Date.now() - 400 * DAY,
    },
  });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((one) => /krampus|city-trades|seasonal/i.test(String(one.where))),
    [],
  );
  if (running && era === 'ej') s.scripts.setSetting('system:krampus-encounter', 'running', 'on');
  s.clock.advance(1100);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const ke = (): KrampusEncounter => service<KrampusEncounter>('krampus-encounter');
  const person = (serial: number, spot: ReturnType<typeof at>): Mobile => {
    const m = s.person(serial, `P${serial}`, 10, 10);
    s.world.relocate(m, spot);
    return m;
  };
  const kinds = (kind: string): Creature[] =>
    engine.creatures().filter((one) => one.kind === kind && !one.dead);
  const pack = (m: Mobile): Thing[] => being(m).pack!.contents();
  return { s, engine, being, service, ke, person, kinds, pack };
}

describe('the Krampus encounter: its season and waves', () => {
  test('from the first of December for sixty days, off by default, a seasonal event of Publish 103', async () => {
    assert.deepEqual(KRAMPUS_SEASON, { from: [12, 1], days: 60 });
    const off = await world('ej', false);
    const event = off
      .service<SeasonalEvents>('seasonal-events')
      .list()
      .find((one) => one.key === 'krampus-encounter')!;
    assert.ok(event);
    assert.equal(event.publish, 'Publish 103');
    assert.equal(event.since, 'ej');
    assert.equal(event.mode, 'off');
    assert.equal(off.ke().running(), false);
    assert.equal(off.ke().ambushers(off.being(off.person(1, at(1000, 1000))), false), undefined);
    const before = await world('tol', false);
    assert.equal(before.service<KrampusEncounter | undefined>('krampus-encounter'), undefined);
  });

  test('each five orders bring the next wave; an order through a moongate counts only once the minions come', async () => {
    assert.deepEqual(
      [0, 4, 5, 9, 10, 15, 20, 24, 25, 99].map((n) => waveOf(n, 5)),
      [1, 1, 2, 2, 3, 4, 5, 5, 6, 6],
    );
    const w = await world();
    const p = w.being(w.person(1, at(1000, 1000)));
    assert.deepEqual(w.ke().ambushers(p, false), WAVES[0]);
    assert.equal(w.ke().ambushers(p, true), undefined, 'at sea, the sea creatures');
    for (let i = 0; i < 5; i++) w.ke().delivered(p, { forfeit: false });
    assert.deepEqual(w.ke().ambushers(p, false), ['snowelemental', 'iceelemental']);
    w.ke().delivered(p, { forfeit: true });
    assert.equal(w.ke().status().orders, 5, 'not through a moongate, yet');
    for (let i = 0; i < 15; i++) w.ke().delivered(p, { forfeit: false });
    assert.deepEqual(w.ke().ambushers(p, false), ['krampusminion']);
    w.ke().delivered(p, { forfeit: true });
    assert.equal(w.ke().status().orders, 21, 'with the minions, any order');
    assert.equal(w.ke().status().traders[0]?.orders, 20, "a trader's own: not through a moongate");
    // An ambush of the first wave is of its creatures.
    const fresh = await world();
    const q = fresh.person(2, at(1000, 1000));
    const made = fresh
      .service<{ ambush(who: Being): number }>('city-trades')
      .ambush(fresh.being(q));
    assert.ok(made >= 3);
    assert.ok(fresh.kinds('frostooze').length + fresh.kinds('frostspider').length >= 3);
  });
});

describe('Krampus', () => {
  test('sighted after the minions, he comes five minutes on with his guardians and two frost drakes; meanwhile no orders', async () => {
    const w = await world();
    const p = w.person(1, at(1000, 1000));
    w.ke().staff('orders', { orders: 25 });
    assert.equal(w.ke().status().wave, 6);
    assert.deepEqual(
      w.ke().ambushers(w.being(p), false),
      ['krampusminion'],
      'the ambush that calls him',
    );
    const coming = w.ke().status().coming;
    assert.ok(coming, 'sighted');
    assert.ok(Math.abs(coming.x - 1000) <= 3 && Math.abs(coming.y - 1000) <= 3);
    assert.ok(w.ke().halted()?.cliloc === 1158790, 'no new orders');
    // Meanwhile the icy creatures and minions ambush.
    assert.ok((w.ke().ambushers(w.being(p), false)?.length ?? 0) > 2);
    assert.equal(w.kinds('krampus').length, 0);
    w.s.clock.advance(306_000);
    const krampus = w.kinds('krampus')[0];
    assert.ok(krampus, 'he comes');
    assert.equal(w.ke().status().krampus?.guardians !== undefined, true);
    assert.ok((w.ke().status().krampus?.guardians ?? 0) >= 3);
    assert.equal(w.kinds('frostdrake').length, 2);
    assert.deepEqual(w.ke().ambushers(w.being(p), false), [], 'no ambush while he stands');
    assert.equal(w.ke().status().coming, null);
  });

  test('his guardians keep him from harm; once they fall he is hurt; fallen, he rewards the traders and the orders are counted afresh', async () => {
    const w = await world();
    const p = w.person(1, at(1002, 1000));
    for (let i = 0; i < 3; i++) w.ke().delivered(w.being(p), { forfeit: false });
    const krampus = withLuck(0.5, () => w.ke().summon(at(1000, 1000)))!;
    assert.ok(krampus);
    assert.equal(w.ke().guarded(krampus), true);
    const combat = w.service<{ damage(target: Being, amount: number, from?: Being): void }>(
      'combat',
    );
    const before = krampus.hits;
    combat.damage(krampus, 100, w.being(p));
    assert.equal(krampus.hits, before, 'guarded');
    for (const one of w.kinds('krampusminion')) w.engine.remove(one);
    assert.equal(w.ke().guarded(krampus), false);
    combat.damage(krampus, 100, w.being(p));
    assert.ok(krampus.hits < before, 'hurt');
    withLuck(0.01, () => w.s.combat.kill(w.s.world.mobiles.get(krampus.serial)!, p));
    w.s.clock.advance(200);
    assert.ok(w.s.clilocs(p).includes(1156269), 'three orders: a reward, surely');
    assert.ok(w.s.events.some((one) => one.type === 'krampus-encounter.reward'));
    assert.equal(w.ke().status().orders, 0);
    assert.deepEqual(w.ke().status().traders, []);
    assert.equal(w.ke().status().krampus, null);
  });

  test('while he stands nobody is ambushed, at sea either; fallen, the town criers cry him no more', async () => {
    const w = await world();
    const p = w.person(1, at(1002, 1000));
    const criers = w.service<{ news(town?: string): { lines: string[] }[] }>('town-criers');
    const ofKrampus = (): number =>
      criers.news().filter((one) => one.lines.some((line) => /Krampus/.test(line))).length;
    const krampus = w.ke().summon(at(1000, 1000))!;
    assert.equal(ofKrampus(), 1, 'cried while he stands');
    assert.deepEqual(w.ke().ambushers(w.being(p), true), [], 'none at sea while he stands');
    for (const one of w.kinds('krampusminion')) w.engine.remove(one);
    w.s.combat.kill(w.s.world.mobiles.get(krampus.serial)!, p);
    w.s.clock.advance(200);
    assert.equal(w.ke().status().krampus, null);
    assert.equal(ofKrampus(), 0, 'his news is taken away with him');
    assert.equal(w.ke().halted(), undefined, 'orders are given again');
  });

  test('pulled to him from afar, and the strike about him with cold', async () => {
    const w = await world();
    const krampus = w.ke().summon(at(1000, 1000))!;
    for (const one of w.kinds('krampusminion')) w.engine.remove(one);
    // Half a minute and more after he came, with nobody about; then two come.
    w.s.clock.advance(41_000);
    const p = w.person(1, at(1010, 1000));
    const q = w.person(2, at(krampus.x + 2, krampus.y));
    krampus.attack(w.being(p));
    // He pulls one to him (a low roll, the first of those about, the first spot beside him),
    // and then strikes about him (a low roll for his special, a high one for the strike).
    const rolls = [0.1, 0, 0, 0.1, 0.9];
    const real = Math.random;
    Math.random = () => rolls.shift() ?? 0.9;
    try {
      w.ke().krampusThinks(krampus);
    } finally {
      Math.random = real;
    }
    const moved = [w.being(p), w.being(q)].find((one) =>
      w.s.clilocs(w.s.world.mobiles.get(one.serial)!).includes(1072195),
    );
    assert.ok(moved, 'one was pulled');
    assert.ok(moved.distanceTo(krampus) <= 1, 'pulled to his side');
    assert.ok(w.s.clilocs(q).includes(1158802), 'Time for your punishment!');
    assert.ok(w.being(q).hits < w.being(q).hitsMax, 'struck with cold');
  });
});

describe("Krampus's rewards", () => {
  test('the chance by orders, the draw by weight: the newer twice the older', () => {
    assert.deepEqual([0, 1, 2, 3, 9].map(rewardChance), [1 / 9, 2 / 9, 3 / 9, 1, 1]);
    const total = REWARDS.reduce((sum, one) => sum + one.weight, 0);
    assert.equal(total, 11 + 4 * 2);
    assert.equal(drawReward(0).key, 'barbed whip');
    assert.equal(drawReward(0.999).key, 'shield orb recipe');
    for (const one of REWARDS.filter((r) => r.publish > 103)) assert.equal(one.weight, 2, one.key);
    for (const id of [586, 587, 588, 463, 466, 467, 468, 357, 465])
      assert.equal(RECIPE_SCROLLS.get(id)?.since, 'ej', String(id));
  });

  test("the coin purse: twenty-five gems, 2,000 to 5,000 gold and a trinket; the branch by karma; the list with one's name", async () => {
    const w = await world();
    const p = w.person(1, at(1000, 1000));
    const purse = withLuck(0, () => w.ke().givePurse(w.being(p)))!;
    assert.equal(purse.name, "Krampus' Coin Purse");
    const inside = purse.contents();
    const gold = inside
      .filter((one) => one.graphic === 0x0eed)
      .reduce((sum, one) => sum + one.amount, 0);
    assert.equal(gold, 2000);
    const gems = inside.filter((one) => one.graphic !== 0x0eed && one.kind !== 'dirty snowballs');
    assert.equal(
      gems.reduce((sum, one) => sum + one.amount, 0),
      25,
    );
    assert.ok(
      inside.some((one) => one.kind === 'dirty snowballs'),
      'the first trinket at the low roll',
    );
    const list = withLuck(0.3, () => w.ke().givePurse(w.being(p)))!
      .contents()
      .find((one) => one.kind === 'punishin list');
    assert.deepEqual(list?.data['nameLine'], { cliloc: 1158834, args: 'P1' });
    const card = withLuck(0.6, () => w.ke().givePurse(w.being(p)))!
      .contents()
      .find((one) => one.kind === 'card of semidar');
    assert.ok(card);
    const branch = withLuck(0.99, () => w.ke().givePurse(w.being(p)))!
      .contents()
      .find((one) => one.kind === 'krampus branch');
    assert.equal(branch?.hue, 2500, 'silver for no karma');
  });

  test("a reward title deed gives its title; a minion may drop a candy cane; the recipes are a tinker's and a smith's", async () => {
    const w = await world();
    const p = w.person(1, at(1000, 1000));
    const deed = w.ke().giveReward(w.being(p), 'title punisher')!;
    assert.equal(deed.data['title'], 1158795);
    w.ke().useTitleDeed(deed, w.being(p));
    assert.ok((w.being(p).saved['rewardTitles'] as number[] | undefined)?.includes(1158795));
    assert.equal(deed.exists, false);
    const minion = w.engine.makeCreature('krampusminion', at(1003, 1000), 0)!;
    withLuck(0, () => w.s.combat.kill(w.s.world.mobiles.get(minion.serial)!, p));
    w.s.clock.advance(200);
    const corpse = w.engine
      .thingsNear(w.being(p), 6)
      .find((one) => one.graphic === 0x2006 && one.spot?.x === 1003);
    assert.ok(
      corpse?.contents().some((one) => one.kind === 'candy cane'),
      'a candy cane',
    );
    const crafting = w.service<{
      recipes(
        trade: string,
      ): readonly { label: string; skill: readonly number[]; recipe?: number }[];
    }>('crafting');
    const whip = crafting.recipes('Tinkering').find((one) => one.label === 'barbed whip');
    assert.deepEqual(whip?.skill, [100, 150]);
    assert.equal(whip?.recipe, 466);
    const orb = crafting.recipes('Blacksmithy').find((one) => one.label === 'shield orb');
    assert.equal(orb?.recipe, 357);
    const scroll = w.ke().giveReward(w.being(p), 'shield orb recipe')!;
    assert.equal(scroll.data['recipe'], 357);
    // The orb itself asks 20 Strength of whoever would hold it.
    const made = w.being(p).give('shield orb', 1)!;
    assert.equal(w.s.world.armourStrengthOf(w.s.world.items.get(made.serial)!), 20);
    // A snowball is thrown at one whose snow lies in a bag within their pack, too.
    const thrower = w.being(p);
    const other = w.person(2, at(1001, 1000));
    w.being(other).give(0x0e76, 1)!.add('pile of snow', 1);
    const snow = thrower.give('pile of snow', 1)!;
    w.s.scripts.use(p, w.s.world.items.get(snow.serial)!);
    w.s.pick(p, other);
    assert.equal(w.s.clilocs(p).includes(1005577), false, 'one who can throw one back');
  });
});

describe('the trade routes while the encounter runs', () => {
  test('a trade order comes in a gift box; while Krampus stands the Ministers of Trade give none, and say where he is', async () => {
    const w = await world();
    w.service<{ place(): number }>('city-loyalty').place();
    w.s.clock.advance(1100);
    w.s.npcs.spawn('blacksmith', { map: 0, x: 1450, y: 1700, z: 0 }, 0);
    const m = w.person(1, at(1436, 1758));
    const minister = w.s.world
      .mobilesInRange(0, 1436, 1760, 2)
      .find((one) => one.npc && /minister/.test(one.name))!;
    assert.ok(minister, "Britain's Minister of Trade");
    const ct = w.service<{
      takeOrder(by: Being, minister: Being): void;
      cancelOrder(who: Being): boolean;
    }>('city-trades');
    withLuck(0.6, () => ct.takeOrder(w.being(m), w.s.scripts.being(minister)));
    const crate = w.pack(m).find((one) => one.kind === 'trade order crate')!;
    assert.ok(crate);
    assert.ok(
      [0x46a2, 0x46a3, 0x46a4, 0x46a5, 0x46a6, 0x46a7].includes(crate.graphic),
      'a gift box',
    );
    assert.deepEqual(crate.data['nameLine'], { cliloc: 1123594 });
    assert.ok(crate.isContainer);
    ct.cancelOrder(w.being(m));
    w.ke().summon(at(2000, 2000));
    withLuck(0.6, () => ct.takeOrder(w.being(m), w.s.scripts.being(minister)));
    assert.ok(w.s.clilocs(m).includes(1158790), 'suspended');
    assert.equal(
      w.pack(m).some((one) => one.kind === 'trade order crate'),
      false,
    );
  });
});

describe('the Krampus encounter over a restart', () => {
  test('Krampus is kept with his guardians and his ways: still guarded, no second, and he goes after his idle hours', async () => {
    const w = await world();
    const krampus = withLuck(0.5, () => w.ke().summon(at(1000, 1000)))!;
    assert.ok(krampus);
    const guardians = w.ke().status().krampus!.guardians;
    assert.ok(guardians >= 3);

    const again = w.s.restart();
    const after = await world('ej', true, again);
    const kept = after.s.world.mobiles.get(krampus.serial);
    assert.equal(kept?.npc?.kind, 'krampus', 'he is kept');
    after.s.clock.advance(61_000);
    const him = after.ke().status().krampus;
    assert.equal(him?.serial, krampus.serial, 'the encounter knows him still');
    assert.equal(him?.guardians, guardians, 'his guardians with him');
    assert.equal(after.ke().guarded(after.being(kept!)), true, 'and they keep him from harm');
    assert.equal(after.kinds('krampus').length, 1);
    assert.deepEqual(after.ke().staff('summon', { x: 1100, y: 1100 }), {
      error: 'Krampus stands already.',
    });
    assert.deepEqual(after.ke().ambushers(after.being(kept!), false), [], 'nobody is ambushed');

    // His home and his idle time are kept with him: long with nobody to fight, he goes.
    const self = after.being(kept!) as Creature;
    const ways = self.data['krampusWays'] as { lastActive: number; home?: unknown };
    assert.ok(ways.home, 'where he came is kept');
    ways.lastActive = after.engine.now() - 2 * 3600 - 1;
    after.ke().krampusThinks(self);
    assert.equal(after.s.world.mobiles.get(krampus.serial), undefined, 'gone');
    assert.equal(after.ke().status().krampus, null);
  });
});
