import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

const DAGGER = 0x0f52;
const PLATE_CHEST = 0x1415;
const GOLD = 0x0eed;
const BLACKSMITHY = SKILL_NAMES.indexOf('Blacksmithy');
const HOUR = 3_600_000;

interface Order {
  trade: 'Blacksmith' | 'Tailoring';
  amount: number;
  exceptional: boolean;
  material?: string;
  entries: { type: string; graphic: number; done: number }[];
  set?: string;
}
interface Service {
  menu(viewer: Being, target: Being): { cliloc: number; range: number; run(): void }[];
  cacheOf(who: Being, trade: string): { count: number; nextAt: number | null };
  setCache(who: Being, trade: string, count: number): void;
  hoursLeft(who: Being, trade: string): number;
  status(): {
    vendors: {
      serial: number;
      name: string;
      trade: string | null;
      multiplier: number;
      decayAt: number;
      recentBribes: number;
      watchedUntil: number | null;
    }[];
    pending: { player: number; vendor: number; deed: number; amount: number }[];
  };
  clearScrutiny(serial: number): boolean;
}

async function world(era: 'hs' | 'sa' = 'hs') {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  s.world.content = {
    ...s.world.content,
    bulkOrders: {
      Blacksmith: {
        small: {
          weapons: [{ type: 'Dagger', graphic: DAGGER }],
          armor: [{ type: 'PlateChest', graphic: PLATE_CHEST }],
        },
        large: {},
      },
    },
  };
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (graphic: number) =>
    graphic === GOLD ? { layer: 0, container: false, stackable: true } : traits(graphic);
  const bods = s.world.services.get('bulk-orders') as unknown as Service;
  const smith = s.person(1, 'Smith', 30, 30, { [BLACKSMITHY]: 80 });
  const vendor = s.npcs.spawn('blacksmith', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const entry = (cliloc: number) => {
    const found = bods.menu(being(smith), being(vendor)).find((one) => one.cliloc === cliloc);
    assert.ok(found, `the vendor's menu has ${cliloc}`);
    return found;
  };
  const deed = (order: Order): Thing => {
    const made = being(smith).give(order.set ? 'large bulk order' : 'small bulk order', 1)!;
    made.set('order', structuredClone(order));
    return made;
  };
  const hand = (thing: Thing): void => {
    lift(s.world, smith, thing.serial, 1);
    drop(s.world, smith, thing.serial, 0, 0, 0, vendor.serial);
  };
  const orderOf = (thing: Thing): Order =>
    s.world.items.get(thing.serial)?.data?.props?.['order'] as Order;
  const last = (): number | undefined => s.clilocs(smith).at(-1);
  /** Bribe: the menu, then the deed picked. */
  const bribe = (thing: Thing): void => {
    entry(1152294).run();
    s.pick(smith, s.world.items.get(thing.serial)!);
  };
  return { s, bods, smith, vendor, being, entry, deed, hand, orderOf, last, bribe };
}

const dagger = (amount = 10, exceptional = false): Order => ({
  trade: 'Blacksmith',
  amount,
  exceptional,
  entries: [{ type: 'Dagger', graphic: DAGGER, done: 0 }],
});

describe('High Seas bulk order caching (Publish 74)', () => {
  test('a smith new to the trade finds three orders kept, has them one after another, then waits six hours', async () => {
    const { bods, smith, being, entry, last } = await world();
    assert.deepEqual(bods.cacheOf(being(smith), 'Blacksmith'), { count: 3, nextAt: null });
    // Not large (0.99 is over the chance), weapons, twenty, not exceptional: a dagger.
    for (let i = 0; i < 3; i++) {
      withLuck(0.99, () => entry(3006152).run());
      assert.equal(last(), 1049038, 'You can get an order now.');
    }
    const kept = bods.cacheOf(being(smith), 'Blacksmith');
    assert.equal(kept.count, 0);
    assert.ok(kept.nextAt !== null && Math.abs(kept.nextAt - (Date.now() + 6 * HOUR)) < 5000);
    entry(3006152).run();
    assert.equal(last(), 1072058, 'An offer may be available in about ~1_minutes~ minutes.');
    assert.equal(bods.hoursLeft(being(smith), 'Blacksmith'), 6, 'whatever the skill');
  });

  test('one more is kept every six hours, up to three', async () => {
    const { bods, smith, being } = await world();
    being(smith).save('bodCacheBlacksmith', { count: 0, since: Date.now() - 13 * HOUR });
    assert.equal(bods.cacheOf(being(smith), 'Blacksmith').count, 2);
    being(smith).save('bodCacheBlacksmith', { count: 1, since: Date.now() - 40 * HOUR });
    assert.deepEqual(bods.cacheOf(being(smith), 'Blacksmith'), { count: 3, nextAt: null });
    bods.setCache(being(smith), 'Blacksmith', 1);
    assert.equal(bods.cacheOf(being(smith), 'Blacksmith').count, 1);
  });

  test('an order handed in adds one kept, and is told with the gold it gave', async () => {
    const { s, bods, smith, being, deed, hand, last } = await world();
    bods.setCache(being(smith), 'Blacksmith', 1);
    const done = deed({ ...dagger(), entries: [{ type: 'Dagger', graphic: DAGGER, done: 10 }] });
    const since = s.world.events.lastId;
    hand(done);
    assert.equal(last(), 1045132, 'Thank you so much! Here is a reward for your effort.');
    assert.equal(bods.cacheOf(being(smith), 'Blacksmith').count, 2);
    const told = s.world.events.since(since).find((e) => e.type === 'bulkorder.completed');
    assert.ok(told, 'bulkorder.completed is told');
    const gold = Number((told.data as { gold?: number }).gold);
    assert.ok(gold >= 135 && gold <= 166, `the gold given: ${gold}`);
  });

  test('before High Seas the wait is by skill, and there is no bribe', async () => {
    const { bods, smith, being, vendor, entry, last } = await world('sa');
    withLuck(0.99, () => entry(3006152).run());
    assert.equal(last(), 1049038);
    entry(3006152).run();
    assert.equal(last(), 1072058, 'a wait at once: nothing is kept before High Seas');
    assert.ok(
      bods.menu(being(smith), being(vendor)).every((one) => one.cliloc !== 1152294),
      'no Bribe on the menu',
    );
  });
});

describe('High Seas bulk order bribery (Publish 74)', () => {
  test('a deed shown is priced at its worth times the greed, and handed over is paid from the bank and made better', async () => {
    const { s, bods, smith, being, deed, hand, orderOf, last, bribe } = await world();
    being(smith).bankBox.add(GOLD, 1000);
    const order = deed(dagger());
    // A greed of one (the least) by the first roll, for an order worth 100 (ten to make).
    withLuck(0, () => bribe(order));
    const said = s.clilocs(smith);
    assert.ok(said.includes(1152295), 'So you want to do a little business under the table?');
    assert.ok(said.includes(1152296), 'Target a bulk order deed to show to the shopkeeper.');
    assert.equal(last(), 1152292, 'the price named');
    assert.equal(bods.status().pending[0]?.amount, 100);
    // The first way open: all exceptional.
    withLuck(0, () => hand(order));
    assert.equal(last(), 1152303, "You'll find this one much more to your liking.");
    assert.equal(being(smith).bankBox.gold, 900);
    assert.ok(s.world.items.get(order.serial), 'the deed comes back');
    assert.equal(orderOf(order).exceptional, true);
    const vendor = bods.status().vendors[0]!;
    assert.equal(vendor.multiplier, 2, 'greedier by one');
    assert.equal(vendor.recentBribes, 1);
    assert.equal(bods.status().pending.length, 0);
    // The next: the price of an exceptional ten (500) times two; the way open, five more.
    withLuck(0, () => bribe(order));
    assert.equal(bods.status().pending[0]?.amount, 1000);
    being(smith).bankBox.add(GOLD, 100);
    withLuck(0, () => hand(order));
    assert.equal(orderOf(order).amount, 15);
  });

  test('an armour order may be given a metal, the next after the one it has', async () => {
    const { being, smith, deed, hand, orderOf, bribe } = await world();
    being(smith).bankBox.add(GOLD, 100000);
    const order = deed({
      trade: 'Blacksmith',
      amount: 20,
      exceptional: true,
      entries: [{ type: 'PlateChest', graphic: PLATE_CHEST, done: 0 }],
    });
    withLuck(0, () => bribe(order));
    withLuck(0, () => hand(order));
    assert.equal(orderOf(order).material, 'dull copper');
    withLuck(0, () => bribe(order));
    withLuck(0, () => hand(order));
    assert.equal(orderOf(order).material, 'shadow iron');
  });

  test('what a vendor will not deal in', async () => {
    const { being, smith, deed, hand, last, bribe, orderOf } = await world();
    // Partly filled.
    bribe(deed({ ...dagger(), entries: [{ type: 'Dagger', graphic: DAGGER, done: 1 }] }));
    assert.equal(last(), 1152299, 'I cannot work with a deed that is even partially filled.');
    // Another trade's.
    bribe(
      deed({
        trade: 'Tailoring',
        amount: 10,
        exceptional: false,
        entries: [{ type: 'Shirt', graphic: 0x1517, done: 0 }],
      }),
    );
    assert.equal(last(), 1152298, "I don't deal in those goods.");
    // A weapon order of twenty, exceptional: no better to be had (a weapon takes no metal).
    bribe(deed(dagger(20, true)));
    assert.equal(last(), 1152291, "I won't be able to replace that bulk order with a better one.");
    // Not a deed.
    bribe(being(smith).give('dagger', 1)!);
    assert.equal(last(), 1152297, 'That is not a bulk order deed.');
    // No gold in the bank: refused, and the deed is not changed.
    const poor = deed(dagger());
    withLuck(0, () => bribe(poor));
    hand(poor);
    assert.equal(last(), 1152302, 'your bank box does not contain the funds');
    assert.equal(orderOf(poor).exceptional, false);
  });

  test("a vendor's greed and recent bribes hold through a restart", async () => {
    const { s, bods, smith, being, deed, hand, bribe } = await world();
    being(smith).bankBox.add(GOLD, 1000);
    const order = deed(dagger());
    withLuck(0, () => bribe(order));
    withLuck(0, () => hand(order));
    const before = bods.status().vendors[0]!;
    assert.equal(before.recentBribes, 1);
    const again = s.restart();
    await again.scripts.load(null);
    assert.deepEqual(again.scripts.errors, []);
    const after = (again.world.services.get('bulk-orders') as unknown as Service).status();
    assert.deepEqual(after.vendors, [before], 'the same vendor, as greedy as it was');
  });

  test("bribed often, a vendor comes under the Guild's scrutiny and takes none until it ends", async () => {
    const { bods, being, smith, vendor, deed, hand, last, bribe, entry } = await world();
    being(smith).bankBox.add(GOLD, 1_000_000);
    for (let i = 0; i < 3; i++) {
      const order = deed(dagger());
      withLuck(0, () => bribe(order));
      // The third: three recent bribes, and a roll of nought in six is under three.
      withLuck(0, () => hand(order));
    }
    const watched = bods.status().vendors[0]!;
    assert.equal(watched.recentBribes, 3);
    assert.ok(watched.watchedUntil !== null && watched.watchedUntil > Date.now() + 119 * 60_000);
    entry(1152294).run();
    assert.equal(last(), 1152293, 'My business is being watched by the Guild');
    assert.equal(bods.clearScrutiny(vendor.serial), true);
    assert.equal(bods.status().vendors[0]!.watchedUntil, null);
    entry(1152294).run();
    assert.equal(last(), 1152296);
  });

  test('a scrutiny that has run out is forgotten, with the recent bribes', async () => {
    const { bods, being, smith, vendor, deed, hand, last, bribe, entry } = await world();
    assert.equal(bods.clearScrutiny(vendor.serial), false, 'no record before a bribe');
    being(smith).bankBox.add(GOLD, 1_000_000);
    for (let i = 0; i < 3; i++) {
      const order = deed(dagger());
      withLuck(0, () => bribe(order));
      withLuck(0, () => hand(order));
    }
    const real = Date.now;
    const later = real() + 4 * HOUR;
    Date.now = () => later;
    try {
      entry(1152294).run();
      assert.equal(last(), 1152296, 'it deals again');
      assert.equal(bods.status().vendors[0]!.recentBribes, 0);
    } finally {
      Date.now = real;
    }
  });
});
