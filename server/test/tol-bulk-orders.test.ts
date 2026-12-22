import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createLogger } from '../src/log.ts';
import type { Being, Thing } from '../src/scripting/index.ts';
import { loadContent } from '../src/world/content.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import {
  SHOP,
  TRADES,
  bankedOf,
  bribeWorth,
  pointsOf,
  tableGold,
  tradeOfKind,
} from '../scripts/game/features/bulk-orders/_data.ts';
import { RECIPE_SCROLLS } from '../scripts/game/crafting/_recipes.ts';
import { ownTalisman } from '../scripts/game/items/_talismans.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('tol-bulk-orders');

/**
 * Time of Legends' bulk order revamp (Publish 95, 17 November 2016, with
 * Publish 96's additions): the six trades more, banked points, each trade's
 * rewards, the book's newer filter, and the rewards themselves.
 */

const GOLD = 0x0eed;
const REWARD_WINDOW = 0x5000 + 0x2258;
const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const real = loadContent(join(import.meta.dirname, '..', 'content'), createLogger('silent'));

interface Order {
  trade: string;
  amount: number;
  exceptional: boolean;
  material?: string;
  entries: { type: string; graphic: number; done: number }[];
  set?: string;
  gem?: string;
}
interface Service {
  menu(viewer: Being, target: Being): { cliloc: number; range: number; run(): void }[];
  orderFor(who: Being, trade: string): Order | undefined;
  worthOf(order: Order): { points: number; banked: number };
  standing(who: Being): {
    mode: string;
    trades: Record<string, { banked: number; owed: number }>;
  };
  setStanding(
    who: Being,
    change: { trade?: string; banked?: number; owed?: number; mode?: string },
  ): string | undefined;
  trades(): readonly string[];
  status(): { pending: { amount: number }[] };
}

const AUTOMATON = (await bestiary()).filter((kind) => kind.key === 'blackrockautomaton');

async function world(era: 'tol' | 'hs' = 'tol') {
  const s = scene();
  for (const kind of AUTOMATON) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  s.world.content = { ...s.world.content, crafts: real.crafts, bulkOrders: real.bulkOrders };
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (graphic: number) =>
    [GOLD, 0x0f3f, 0x09d0].includes(graphic)
      ? { layer: 0, container: false, stackable: true }
      : traits(graphic);
  const bods = s.world.services.get('bulk-orders') as unknown as Service;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const crafter = s.person(1, 'Crafter', 30, 30, {
    [skill('Cooking')]: 100,
    [skill('Carpentry')]: 100,
    [skill('Alchemy')]: 100,
    [skill('Tinkering')]: 100,
    [skill('Inscription')]: 100,
    [skill('Blacksmithy')]: 100,
    [skill('Tailoring')]: 100,
  });
  const vendor = (kind: string, x = 31) => s.npcs.spawn(kind, { map: 0, x, y: 30, z: 0 }, 0)!;
  const deed = (order: Order): Thing => {
    const made = being(crafter).give(order.set ? 'large bulk order' : 'small bulk order', 1)!;
    made.set('order', structuredClone(order));
    return made;
  };
  const hand = (thing: Thing, to: Mobile): void => {
    lift(s.world, crafter, thing.serial, 1);
    drop(s.world, crafter, thing.serial, 0, 0, 0, to.serial);
  };
  const orderOf = (thing: Thing): Order =>
    s.world.items.get(thing.serial)?.data?.props?.['order'] as Order;
  const last = (): number | undefined => s.clilocs(crafter).at(-1);
  const settle = (): void => s.clock.advance(100);
  const menuEntry = (to: Mobile, cliloc: number) => {
    const found = bods.menu(being(crafter), being(to)).find((one) => one.cliloc === cliloc);
    assert.ok(found, `the menu has ${cliloc}`);
    return found;
  };
  /** The last window of a kind sent to the crafter: its buttons by place, and its clilocs. */
  const window = (kind: number) => {
    const packet = s
      .packets(crafter, 0xb0)
      .filter((p) => p.readUInt32BE(7) === kind)
      .at(-1);
    assert.ok(packet, `no window of kind ${kind.toString(16)} was sent`);
    const length = packet.readUInt16BE(19);
    const layout = packet.subarray(21, 21 + length).toString('latin1');
    const buttons = [...layout.matchAll(/\{ button (\d+) (\d+) (\d+) (\d+) 1 0 (\d+) \}/g)].map(
      (m) => ({ x: Number(m[1]), y: Number(m[2]), id: Number(m[5]) }),
    );
    const clilocs = [...layout.matchAll(/\{ xmfhtml\w* \d+ \d+ \d+ \d+ (\d+)/g)].map((m) =>
      Number(m[1]),
    );
    return { layout, buttons, clilocs };
  };
  const press = (kind: number, x: number, y: number): void => {
    const button = window(kind).buttons.find((one) => one.x === x && one.y === y);
    assert.ok(button, `no button at ${x}, ${y}`);
    const open = [...crafter.gumps].filter(([, g]) => g.typeId === kind).at(-1);
    assert.ok(open, `no window of kind ${kind.toString(16)} open`);
    s.answer(crafter, open[0], kind, button.id);
  };
  /** Presses the n-th button (from 1) of the last window of rows. */
  const pressRow = (button: number): void => {
    const [serial, open] = [...crafter.gumps.entries()].at(-1)!;
    s.answer(crafter, serial, open.typeId, button);
  };
  const isOpen = (kind: number): boolean =>
    [...crafter.gumps.values()].some((g) => g.typeId === kind);
  const inPack = (kind: string): Thing[] =>
    being(crafter)
      .pack!.contents()
      .filter((one) => one.kind === kind);
  const bankGold = (): number => being(crafter).bankBox.gold;
  return {
    s,
    bods,
    being,
    crafter,
    vendor,
    deed,
    hand,
    orderOf,
    last,
    settle,
    menuEntry,
    window,
    press,
    pressRow,
    isOpen,
    inPack,
    bankGold,
  };
}

const smallOf = (trade: string, type: string, graphic: number, amount = 10, done = 0): Order => ({
  trade,
  amount,
  exceptional: false,
  entries: [{ type, graphic, done }],
});

describe("Time of Legends' bulk orders: the numbers", () => {
  test('eight trades, each with its reward list: 179 rewards in all', () => {
    assert.equal(TRADES.length, 8);
    const sizes = Object.fromEntries(TRADES.map((trade) => [trade, SHOP[trade].length]));
    assert.deepEqual(sizes, {
      Blacksmith: 40,
      Tailoring: 25,
      Alchemy: 18,
      Carpentry: 27,
      Cooking: 13,
      Fletching: 17,
      Inscription: 14,
      Tinkering: 25,
    });
    assert.equal(
      Object.values(sizes).reduce((sum, n) => sum + n, 0),
      179,
    );
    // Each trade's titles are its own, 1157181 to 1157203, every one given once.
    const titles = TRADES.flatMap((trade) =>
      SHOP[trade].flatMap((one) => ('title' in one.make ? [one.make.title] : [])),
    ).sort();
    assert.deepEqual(
      titles,
      Array.from({ length: 23 }, (_, i) => 1157181 + i),
    );
    // The recipe scrolls of the rewards, Publish 96's two among them.
    const recipes = TRADES.flatMap((trade) =>
      SHOP[trade].flatMap((one) => ('recipe' in one.make ? [one.make.recipe] : [])),
    ).sort((a, b) => a - b);
    assert.deepEqual(recipes, [170, 457, 458, 599, 800]);
    for (const id of recipes) assert.equal(RECIPE_SCROLLS.get(id)?.since, 'tol', `recipe ${id}`);
    // The Mechanic title at uo.com's 325.
    assert.equal(SHOP.Tinkering.find((one) => one.cliloc === 1157189)?.points, 325);
  });

  test("the points of each trade's orders, and what they bank", () => {
    const small = (trade: (typeof TRADES)[number], extra: object = {}) =>
      pointsOf({ trade, amount: 20, exceptional: false, parts: 1, ...extra });
    assert.equal(small('Carpentry', { exceptional: true, material: 'oak' }), 50 + 200 + 300);
    assert.equal(small('Fletching', { material: 'frostwood' }), 50 + 550);
    assert.equal(small('Tinkering', { material: 'valorite', exceptional: true }), 50 + 550 + 200);
    assert.equal(small('Inscription'), 50);
    assert.equal(small('Alchemy', { type: 'NexusCore' }), 150, "a Nexus core's is worth 100 more");
    assert.equal(
      pointsOf({ trade: 'Alchemy', amount: 10, exceptional: false, parts: 6, set: 'explosive' }),
      360,
    );
    assert.equal(
      pointsOf({ trade: 'Inscription', amount: 15, exceptional: false, parts: 4, set: 'books' }),
      475,
    );
    assert.equal(
      pointsOf({ trade: 'Tinkering', amount: 10, exceptional: true, parts: 6, set: 'dining' }),
      610,
    );
    // A smith's and a tailor's as ever.
    assert.equal(
      pointsOf({
        trade: 'Blacksmith',
        amount: 20,
        exceptional: true,
        parts: 6,
        set: 'plate',
        material: 'valorite',
      }),
      50 + 200 + 400 + 550,
    );
    // A fiftieth of a small order's, a fifth of a large one's (uo.com).
    assert.equal(bankedOf(650, false), 13);
    assert.equal(bankedOf(950, true), 190);
  });

  test("gold by the trades' tables, their slips mended", () => {
    const facts = { amount: 20, exceptional: true, parts: 4 } as const;
    assert.equal(tableGold({ trade: 'Tinkering', ...facts, set: 'keyglobe' }), 10000);
    assert.equal(
      tableGold({ trade: 'Tinkering', amount: 10, exceptional: false, parts: 3, set: 'jewelry' }),
      2500,
      'a three-part order of its own row',
    );
    assert.equal(
      tableGold({ trade: 'Carpentry', amount: 10, exceptional: false, parts: 2, set: 'cabinets' }),
      2000,
      'a two-part order of its own row',
    );
    assert.equal(
      tableGold({ trade: 'Carpentry', ...facts, material: 'ash', set: 'armoire' }),
      12500,
      'not 1,250',
    );
    assert.equal(tableGold({ trade: 'Alchemy', amount: 15, exceptional: false, parts: 5 }), 11250);
    assert.equal(tableGold({ trade: 'Cooking', amount: 10, exceptional: false, parts: 1 }), 150);
  });

  test('a bribe is worth a wood as a metal is', () => {
    assert.equal(
      bribeWorth({ trade: 'Carpentry', amount: 10, exceptional: false, parts: 1, material: 'yew' }),
      400,
    );
    assert.equal(
      bribeWorth({
        trade: 'Fletching',
        amount: 20,
        exceptional: true,
        parts: 5,
        set: 'elvenbows1',
        material: 'frostwood',
      }),
      (400 + 600 + 250) * 4,
    );
  });

  test('the shopkeepers of each trade, from Time of Legends', () => {
    assert.equal(tradeOfKind('carpenter', false), undefined);
    assert.equal(tradeOfKind('carpenter', true), 'Carpentry');
    assert.equal(tradeOfKind('thepem', true), 'Alchemy');
    assert.equal(tradeOfKind('bowyer', true), 'Fletching');
    assert.equal(tradeOfKind('blacksmith', false), 'Blacksmith');
  });
});

describe("Time of Legends' bulk orders: the vendors", () => {
  test('a carpenter offers no orders before Time of Legends, and from it Bulk Order Info, Bribe and Claim Rewards', async () => {
    const hs = await world('hs');
    const carpenter = hs.vendor('carpenter');
    assert.deepEqual(hs.bods.menu(hs.being(hs.crafter), hs.being(carpenter)), []);
    assert.deepEqual(hs.bods.trades(), ['Blacksmith', 'Tailoring']);
    const tol = await world();
    const there = tol.vendor('carpenter');
    const clilocs = tol.bods
      .menu(tol.being(tol.crafter), tol.being(there))
      .map((one) => one.cliloc);
    assert.deepEqual(clilocs, [3006152, 1152294, 1155593]);
    assert.equal(tol.bods.trades().length, 8);
  });

  test('a carpenter makes small orders and, now and then, large ones', async () => {
    const { bods, being, crafter } = await world();
    // No large (0.99 over the chance), no wood, twenty, not exceptional.
    const small = withLuck(0.99, () => bods.orderFor(being(crafter), 'Carpentry'))!;
    assert.equal(small.trade, 'Carpentry');
    assert.equal(small.amount, 20);
    assert.equal(small.exceptional, false);
    assert.equal(small.material, undefined);
    assert.equal(small.set, undefined);
    assert.ok(
      real.bulkOrders!['Carpentry']!.small['smalls']!.some(
        (one) => one.type === small.entries[0]!.type,
      ),
    );
    // A large one: the first set, ten, exceptional, and plain wood by the roll.
    const large = withLuck(0.1, () => bods.orderFor(being(crafter), 'Carpentry'))!;
    assert.equal(large.set, 'armoire');
    assert.equal(large.entries.length, 4);
    assert.equal(large.amount, 10);
    assert.equal(large.exceptional, true);
    // An alchemist's is never exceptional; a scribe's neither.
    const potion = withLuck(0.99, () => bods.orderFor(being(crafter), 'Alchemy'))!;
    assert.equal(potion.exceptional, false);
    assert.equal(potion.material, undefined);
    const scroll = withLuck(0.3, () => bods.orderFor(being(crafter), 'Inscription'))!;
    assert.equal(scroll.exceptional, false);
    // Before Time of Legends nobody makes a carpenter's order.
  });

  test('a tinker of a jewel order must set it with the gem asked for', async () => {
    const { s, being, crafter, deed, orderOf, pressRow, last } = await world();
    void last;
    const order = deed({ ...smallOf('Tinkering', 'GoldRing', 0x108a), gem: 'ruby' });
    const ring = being(crafter).give(0x108a, 1)!;
    const rubyRing = being(crafter).give(0x108a, 1)!;
    rubyRing.set('gem', 'ruby');
    s.scripts.use(crafter, s.world.items.get(order.serial)!);
    pressRow(2); // Combine this deed with the item requested.
    s.pick(crafter, s.world.items.get(ring.serial)!);
    assert.equal(last(), 1045169, 'The item is not in the request.');
    s.scripts.use(crafter, s.world.items.get(order.serial)!);
    pressRow(2);
    s.pick(crafter, s.world.items.get(rubyRing.serial)!);
    assert.ok(s.clilocs(crafter).includes(1045170), 'The item has been combined with the deed.');
    assert.equal(orderOf(order).entries[0]!.done, 1);
  });

  test("a deed is filled from a container's things of its kind, and a pile goes in at once", async () => {
    const { s, being, crafter, deed, orderOf, pressRow, last } = await world();
    const order = deed(smallOf('Cooking', 'UnbakedApplePie', 0x1042));
    const bag = being(crafter).give(0x0e76, 1)!;
    for (let i = 0; i < 9; i++) bag.add('unbaked apple pie', 1);
    // Of the same look, but not of the kind asked for.
    bag.add('unbaked peach cobbler', 1);
    s.scripts.use(crafter, s.world.items.get(order.serial)!);
    // Its worth, how points are banked, then Combine and Combine from a container.
    pressRow(3);
    s.pick(crafter, s.world.items.get(bag.serial)!);
    assert.equal(orderOf(order).entries[0]!.done, 9);
    assert.ok(bag.contents().some((one) => one.kind === 'unbaked peach cobbler'));
    // A pile of arrows into an order of ammunition: all at once, but never more than it asks.
    const arrows = deed(smallOf('Fletching', 'Arrow', 0x0f3f, 10, 5));
    const pile = being(crafter).give('arrow', 6) ?? being(crafter).give(0x0f3f, 6)!;
    s.scripts.use(crafter, s.world.items.get(arrows.serial)!);
    pressRow(2);
    s.pick(crafter, s.world.items.get(pile.serial)!);
    assert.equal(
      last(),
      1157222,
      'You have provided more than which has been requested by this deed.',
    );
    pile.consume(1);
    s.scripts.use(crafter, s.world.items.get(arrows.serial)!);
    pressRow(2);
    s.pick(crafter, s.world.items.get(pile.serial)!);
    assert.equal(orderOf(arrows).entries[0]!.done, 10);
  });

  test("a carpenter's order bribed may be given oak", async () => {
    const { being, crafter, vendor, deed, hand, orderOf, menuEntry, s, bods } = await world();
    const carpenter = vendor('carpenter');
    being(crafter).bankBox.add(GOLD, 100000);
    const order = deed(smallOf('Carpentry', 'Stool', 0x0a2a));
    withLuck(0, () => {
      menuEntry(carpenter, 1152294).run();
      s.pick(crafter, s.world.items.get(order.serial)!);
    });
    assert.equal(bods.status().pending[0]?.amount, 100, 'ten to make, a greed of one');
    // The last way: the first wood.
    withLuck(0.99, () => hand(order, carpenter));
    assert.equal(orderOf(order).material, 'oak');
  });
});

describe("Time of Legends' bulk orders: handing in, banking and the rewards", () => {
  test('banking asked: a small order banks a fiftieth, then the banked points buy a reward', async () => {
    const {
      s,
      bods,
      being,
      crafter,
      vendor,
      deed,
      hand,
      last,
      settle,
      press,
      window,
      inPack,
      menuEntry,
      bankGold,
    } = await world();
    const cook = vendor('cook');
    const order = deed(smallOf('Cooking', 'UnbakedApplePie', 0x1042, 10, 10));
    const before = bankGold();
    hand(order, cook);
    assert.ok(s.clilocs(crafter).includes(1157204), 'Ho! Ho! Thank ye ~1_PLAYER~');
    const gold = bankGold() - before;
    assert.ok(gold > 0, `gold into the bank at once: ${gold}`);
    settle();
    // Asked whether to bank: OK banks the fiftieth of its ten points.
    assert.ok(
      window(REWARD_WINDOW).layout.includes('1157077 @0.200000	10@'),
      '1157077, the share and the worth',
    );
    assert.equal(bods.standing(being(crafter)).trades['Cooking']!.owed, 10);
    press(REWARD_WINDOW, 30, 185);
    assert.equal(bods.standing(being(crafter)).trades['Cooking']!.banked, 0.2);
    assert.equal(bods.standing(being(crafter)).trades['Cooking']!.owed, 0);
    assert.ok(window(REWARD_WINDOW).clilocs.includes(1157082), 'the list for the points banked');
    // With more banked, Claim Rewards buys the gingerbread cookie's recipe (25).
    bods.setStanding(being(crafter), { trade: 'Cooking', banked: 30 });
    menuEntry(cook, 1155593).run();
    const recipe = SHOP.Cooking.findIndex((one) => 'recipe' in one.make);
    assert.equal(recipe, 2);
    press(REWARD_WINDOW, 400, 70 + recipe * 52);
    assert.equal(last(), 1073621, 'Your reward has been placed in your backpack.');
    const scroll = inPack('recipe scroll')[0]!;
    assert.equal(scroll.data['recipe'], 599);
    assert.equal(bods.standing(being(crafter)).trades['Cooking']!.banked, 5);
    assert.ok(s.events.some((e) => e.type === 'bulk-orders.reward'));
    assert.ok(s.events.some((e) => e.type === 'bulk-orders.banked'));
  });

  test('banking disabled: the order is claimed, its excess lost; until it is, no other is taken', async () => {
    const {
      bods,
      being,
      crafter,
      vendor,
      deed,
      hand,
      last,
      settle,
      press,
      isOpen,
      inPack,
      menuEntry,
      s,
    } = await world();
    const cook = vendor('cook');
    bods.setStanding(being(crafter), { mode: 'disabled' });
    // Twenty, exceptional: 250 points.
    const order = deed({
      ...smallOf('Cooking', 'UnbakedApplePie', 0x1042, 20, 20),
      exceptional: true,
    });
    hand(order, cook);
    settle();
    assert.ok(isOpen(REWARD_WINDOW), 'the list, for the turn-in points');
    assert.equal(bods.standing(being(crafter)).trades['Cooking']!.owed, 250);
    // Closed without a choice: owed, and another order is refused.
    const [serial] = [...crafter.gumps].filter(([, g]) => g.typeId === REWARD_WINDOW).at(-1)!;
    s.answer(crafter, serial, REWARD_WINDOW, 0);
    const next = deed(smallOf('Cooking', 'UnbakedApplePie', 0x1042, 10, 10));
    // (Two seconds over the last, from Mondain's Legacy.)
    s.clock.advance(2100);
    hand(next, cook);
    assert.equal(last(), 1157083, 'You must claim your last turn-in reward');
    // Claimed from the menu: a master craftsman talisman of ten charges (250).
    menuEntry(cook, 1155593).run();
    const talisman = SHOP.Cooking.findIndex((one) => 'craftsman' in one.make);
    press(REWARD_WINDOW, 400, 70 + talisman * 52);
    const made = being(crafter)
      .pack!.contents()
      .find((one) => one.graphic === 0x9e27)!;
    const state = made.data['talisman'] as {
      craft: string;
      charges: number;
      failureProtection: boolean;
    };
    assert.equal(state.craft, 'cooking');
    assert.equal(state.charges, 10);
    assert.equal(state.failureProtection, true);
    assert.equal(bods.standing(being(crafter)).trades['Cooking']!.owed, 0);
    assert.equal(bods.standing(being(crafter)).trades['Cooking']!.banked, 0, 'nothing banked');
    // Now the next is taken.
    hand(next, cook);
    assert.ok(s.clilocs(crafter).filter((one) => one === 1157204).length >= 2);
    void inPack;
  });

  test('banking automatic: banked at once, a large order a fifth of its worth', async () => {
    const { bods, being, crafter, vendor, deed, hand, settle, isOpen, orderOf } = await world();
    const scribe = vendor('scribe');
    bods.setStanding(being(crafter), { mode: 'automatic' });
    const order = deed({
      trade: 'Inscription',
      amount: 10,
      exceptional: false,
      set: 'circle1',
      entries: [
        { type: 'ClumsyScroll', graphic: 0x1f2e, done: 10 },
        { type: 'FeeblemindScroll', graphic: 0x1f30, done: 10 },
        { type: 'WeakenScroll', graphic: 0x1f34, done: 10 },
      ],
    });
    assert.deepEqual(bods.worthOf(orderOf(order)), { points: 210, banked: 42 });
    hand(order, scribe);
    settle();
    assert.equal(bods.standing(being(crafter)).trades['Inscription']!.banked, 42);
    assert.equal(bods.standing(being(crafter)).trades['Inscription']!.owed, 0);
    assert.ok(isOpen(REWARD_WINDOW));
  });

  test("a small order pays half the vendor's price of its thing, times its amount", async () => {
    const { bods, being, crafter, vendor, deed, hand, bankGold } = await world();
    const alchemist = vendor('alchemist');
    bods.setStanding(being(crafter), { mode: 'automatic' });
    const before = bankGold();
    hand(deed(smallOf('Alchemy', 'RefreshPotion', 0x0f0b, 10, 10)), alchemist);
    assert.equal(bankGold() - before, 75, 'ten refresh potions at 15 each, halved');
  });

  test('a shopkeeper of another trade will not take it; before Time of Legends there is no banking', async () => {
    const tol = await world();
    const smith = tol.vendor('blacksmith');
    tol.hand(tol.deed(smallOf('Cooking', 'UnbakedApplePie', 0x1042, 10, 10)), smith);
    assert.equal(tol.last(), 1045130, 'That order is for some other shopkeeper.');
    const hs = await world('hs');
    const hsSmith = hs.vendor('blacksmith');
    hs.hand(hs.deed(smallOf('Blacksmith', 'Dagger', 0x0f52, 10, 10)), hsSmith);
    assert.equal(hs.last(), 1045132, 'Thank you so much! Here is a reward for your effort.');
    hs.settle();
    assert.ok(!hs.isOpen(REWARD_WINDOW));
  });
});

describe("Time of Legends' bulk order rewards", () => {
  test('a reward title deed gives its title once', async () => {
    const { s, being, crafter, last } = await world();
    const deed = being(crafter).give('bulk order title deed', 1)!;
    deed.set('title', 1157197);
    s.scripts.use(crafter, s.world.items.get(deed.serial)!);
    assert.equal(last(), 1155605, 'Thou hath been bestowed the title ~1_TITLE~!');
    assert.equal(s.world.items.get(deed.serial), undefined);
    const again = being(crafter).give('bulk order title deed', 1)!;
    again.set('title', 1157197);
    s.scripts.use(crafter, s.world.items.get(again.serial)!);
    assert.equal(last(), 1073626, 'You already have that title!');
  });

  test('a master craftsman talisman spends a charge for a failure of its craft; the spellbook one improves a spellbook', async () => {
    const { s, being, crafter } = await world();
    const talismans = s.world.services.get('talismans') as unknown as {
      dress(thing: Thing, key?: string): void;
      spendCraftCharge(by: Being, trade: string, what: string): boolean;
    };
    assert.equal(ownTalisman('master craftsman talisman:carpentry:25')?.charges, 25);
    const made = being(crafter).give(0x9e2c, 1)!;
    talismans.dress(made, 'master craftsman talisman:carpentry:10');
    assert.equal(made.data['cliloc'], 1157217);
    assert.ok(!talismans.spendCraftCharge(being(crafter), 'Carpentry', 'failure'), 'not worn');
    being(crafter).putOn(made, 9);
    assert.ok(!talismans.spendCraftCharge(being(crafter), 'Tailoring', 'failure'), 'not its craft');
    assert.ok(talismans.spendCraftCharge(being(crafter), 'Carpentry', 'failure'));
    assert.equal((made.data['talisman'] as { charges: number }).charges, 9);
    assert.ok(!talismans.spendCraftCharge(being(crafter), 'Carpentry', 'spellbook'));
  });

  test('the plum tree gives plums; the fermentation barrel makes wine of them', async () => {
    const { s, being, crafter, last, inPack } = await world();
    const me = being(crafter);
    const tree = s.scripts.thing(s.world.items.get(me.drop('plum tree', 1)!.serial)!);
    const canopy = me.drop('plum tree canopy', 1)!;
    // One plum hangs on it (the roll of nought), picked from either piece.
    withLuck(0, () => s.scripts.use(crafter, s.world.items.get(canopy.serial)!));
    assert.equal(last(), 501016, 'You pick some fruit and put it in your backpack.');
    s.scripts.use(crafter, s.world.items.get(tree.serial)!);
    assert.equal(last(), 501017, 'There is no more fruit on this tree');
    assert.equal(inPack('plum').length, 1);
    // The barrel: one fruit's kind, and yeast.
    const barrel = me.drop('fermentation barrel', 1)!;
    const rewards = s.world.services.get('bulk-order-rewards') as unknown as {
      fillBarrel(barrel: Thing, given: Thing, by: Being): boolean;
      useBarrel(barrel: Thing, by: Being): void;
    };
    const apples = me.give(0x09d0, 30)!;
    rewards.fillBarrel(barrel, apples, me);
    rewards.fillBarrel(barrel, inPack('plum')[0]!, me);
    assert.equal(last(), 1157243, 'only one type of fruit');
    const yeast = me.give('yeast', 1)!;
    yeast.set('resistance', 5);
    rewards.fillBarrel(barrel, yeast, me);
    const state = barrel.data['barrel'] as { count: number; resistance: number };
    assert.equal(state.count, 30);
    assert.equal(state.resistance, 5);
    // A day on (its end put in the past), a good batch: a bottle for every four apples.
    barrel.set('barrel', { ...state, fruit: 1, endsAt: Date.now() - 1, maker: 'Crafter' });
    withLuck(0, () => rewards.useBarrel(barrel, me));
    const bottle = inPack('bottle of fermented wine')[0]!;
    assert.equal(bottle.data['fruit'], 1);
    assert.equal((barrel.data['barrel'] as { bottles: number }).bottles, 6);
  });

  test('a grandmaster tinker makes a blackrock automaton head a bonded pet', async () => {
    const { s, being, crafter } = await world();
    const head = being(crafter).give('blackrock automaton head', 1)!;
    s.scripts.use(crafter, s.world.items.get(head.serial)!);
    s.clock.advance(3100);
    assert.equal(s.world.items.get(head.serial), undefined, 'the head is gone');
    const automaton = s.pets().petsOf(being(crafter))[0];
    assert.ok(automaton, 'a pet');
    assert.match(automaton.name, /blackrock automaton/);
    const bonding = s.world.services.get('pets') as unknown as { isBonded(pet: Being): boolean };
    assert.ok(bonding.isBonded(automaton), 'bonded');
    assert.ok(s.events.some((e) => e.type === 'bulk-orders.automaton'));
  });

  test("before Time of Legends a tailor's reward of a hide, tapestry or rug is a real add-on deed", async () => {
    const { being, crafter, vendor, deed, hand } = await world('hs');
    const tailor = vendor('tailor');
    // A four-part large order of ten: 10 + 300 points, the group of the stretched hides.
    hand(
      deed({
        trade: 'Tailoring',
        amount: 10,
        exceptional: false,
        set: 'farmer',
        entries: real.bulkOrders!['Tailoring']!.large['farmer']!.map((one) => ({
          ...one,
          done: 10,
        })),
      }),
      tailor,
    );
    const hides = being(crafter)
      .pack!.contents()
      .filter((one) => (one.kind ?? '').includes('stretched hide'));
    assert.equal(hides.length, 1);
    const addons = await import('../scripts/game/housing/addons.ts');
    assert.ok(addons.ADDONS.some((one) => one.deed === hides[0]!.kind && one.since === undefined));
  });

  test('a large order of things that share a look takes each small order into its own piece', async () => {
    const { s, crafter, deed, orderOf, last, pressRow } = await world();
    const bows = real.bulkOrders!['Fletching']!.large['elvenbows1']!;
    assert.ok(
      bows.every((one) => one.graphic === bows[0]!.graphic),
      'the five elven shortbows look alike',
    );
    const large = deed({
      trade: 'Fletching',
      amount: 10,
      exceptional: false,
      set: 'elvenbows1',
      entries: bows.map((one) => ({ ...one, done: 0 })),
    });
    /** Combines a small order into a large one, from the large deed's window. */
    const combine = (into: Thing, small: Thing): void => {
      s.scripts.use(crafter, s.world.items.get(into.serial)!);
      pressRow(2);
      s.pick(crafter, s.world.items.get(small.serial)!);
      // Taken, the deed asks for the next: that cursor is put away.
      if (crafter.targetRequest) s.pick(crafter, { x: 0, y: 0 });
    };
    // Last piece first: each goes into the piece of its own name, not the first of its look.
    for (const bow of [...bows].reverse()) {
      combine(large, deed(smallOf('Fletching', bow.type, bow.graphic, 10, 10)));
      assert.equal(last(), 1045165, `the order of ${bow.type} is combined`);
    }
    assert.deepEqual(
      orderOf(large).entries.map((one) => one.done),
      [10, 10, 10, 10, 10],
    );
    // A lesser potion's order is no piece of a set of the potions themselves, for all that they look alike.
    const potions = real.bulkOrders!['Alchemy']!.large['regular']!;
    const heal = potions.find((one) => one.type === 'HealPotion')!;
    const regular = deed({
      trade: 'Alchemy',
      amount: 10,
      exceptional: false,
      set: 'regular',
      entries: potions.map((one) => ({ ...one, done: 0 })),
    });
    combine(regular, deed(smallOf('Alchemy', 'LesserHealPotion', heal.graphic, 10, 10)));
    assert.equal(last(), 1045160, 'That is not a bulk order for this large request.');
    assert.ok(orderOf(regular).entries.every((one) => one.done === 0));
    combine(regular, deed(smallOf('Alchemy', 'HealPotion', heal.graphic, 10, 10)));
    assert.equal(last(), 1045165);
  });

  test('before Time of Legends a runic tool is of fewer uses the better its material, and cloth and sandals of a colour chosen as they are given', async () => {
    const { s, being, crafter, vendor, deed, hand } = await world('hs');
    const smith = vendor('blacksmith');
    const tailor = vendor('tailor', 32);
    const full = (trade: string, set: string, material: string): Order => ({
      trade,
      amount: 20,
      exceptional: true,
      material,
      set,
      entries: real.bulkOrders![trade]!.large[set]!.map((one) => ({ ...one, done: 20 })),
    });
    const found = (kind: string): Thing | undefined =>
      being(crafter)
        .pack!.contents()
        .find((one) => one.kind === kind);
    // Twenty exceptional valorite plate: 1,200 points, a valorite runic hammer of 15 uses.
    hand(deed(full('Blacksmith', 'plate', 'valorite')), smith);
    assert.equal(found('valorite runic hammer')?.data['uses'], 15);
    s.clock.advance(5000);
    // Twenty exceptional barbed leather, six pieces: 800 points, a barbed runic sewing kit of 15 uses.
    hand(deed(full('Tailoring', 'maleleatherset', 'barbed')), tailor);
    assert.equal(found('barbed runic sewing kit')?.data['uses'], 15);
    // Ten plain shirts, twice: cloth of the first set's first colour and of its last, by the roll.
    const hues = [0, 0.99].map((luck) => {
      s.clock.advance(5000);
      const before = new Set(
        being(crafter)
          .pack!.contents()
          .map((one) => one.serial),
      );
      withLuck(luck, () => hand(deed(smallOf('Tailoring', 'Shirt', 0x1517, 10, 10)), tailor));
      const cloth = being(crafter)
        .pack!.contents()
        .find((one) => !before.has(one.serial) && one.graphic === 0x1766);
      assert.ok(cloth, 'a hundred of cloth');
      return cloth.hue;
    });
    assert.deepEqual(hues, [0x483, 0x48a]);
  });

  test('a deed a bribe was named for, filled since, is handed in as any other', async () => {
    const { s, bods, being, crafter, vendor, deed, hand, last } = await world();
    const smith = vendor('blacksmith');
    being(crafter).bankBox.add(GOLD, 60_000);
    const order = deed(smallOf('Blacksmith', 'Dagger', 0x0f52, 10, 0));
    bods
      .menu(being(crafter), being(smith))
      .find((one) => one.cliloc === 1152294)!
      .run();
    s.pick(crafter, s.world.items.get(order.serial)!);
    assert.equal(bods.status().pending.length, 1, 'a bribe is named for the deed');
    order.set('order', smallOf('Blacksmith', 'Dagger', 0x0f52, 10, 10));
    hand(order, smith);
    assert.equal(last(), 1157204, 'Ho! Ho! Thank ye for giving me a Bulk Order Deed!');
    assert.equal(bods.status().pending.length, 0, 'the bribe is forgotten');
    assert.equal(s.world.items.get(order.serial), undefined, 'the deed is taken');
  });
});

describe('what the revamp touches elsewhere', () => {
  test("the bulk order book's newer filter: a trade's deeds only; a filter chosen before is the same choice", async () => {
    const { s, being, crafter, deed } = await world();
    const book = being(crafter).give('bulk order book', 1)!;
    const books = s.world.services.get('bulk-order-books') as unknown as {
      receive(book: Thing, given: Thing, by: Being): boolean;
      open(book: Thing, by: Being): void;
    };
    books.receive(book, deed(smallOf('Carpentry', 'Stool', 0x0a2a)), being(crafter));
    books.receive(book, deed(smallOf('Blacksmith', 'Dagger', 0x0f52)), being(crafter));
    books.receive(book, deed(smallOf('Tinkering', 'KeyRing', 0x1011)), being(crafter));
    const shown = (): number => {
      books.open(book, being(crafter));
      const packet = s
        .packets(crafter, 0xb0)
        .filter((p) => p.readUInt32BE(7) === 0x5000 + 0x2259)
        .at(-1)!;
      const layout = packet.subarray(21, 21 + packet.readUInt16BE(19)).toString('latin1');
      return [...layout.matchAll(/\{ button 35 \d+ 5602 /g)].length;
    };
    assert.equal(shown(), 3);
    // Carpentry, of the newer list.
    book.set('filter', { type: 0, quality: 0, material: 4, quantity: 0, tol: true });
    assert.equal(shown(), 1);
    // Tinkering's iron.
    book.set('filter', { type: 0, quality: 0, material: 23, quantity: 0, tol: true });
    assert.equal(shown(), 1);
    // A filter of the older list (Blacksmithy, 1): the same in the newer.
    book.set('filter', { type: 0, quality: 0, material: 3, quantity: 0 });
    assert.equal(shown(), 1, "the older list's iron is a smith's iron");
  });

  test("a tinker sets gems; a scribe makes a necromancer's book; the rock hammer digs", async () => {
    const { s, being, crafter } = await world();
    const hammer = being(crafter).give('rock hammer', 1)!;
    assert.equal(hammer.data['uses'], 500);
    s.scripts.use(crafter, s.world.items.get(hammer.serial)!);
    assert.ok(crafter.targetRequest, 'it asks where to dig');
    const crafting = s.world.services.get('crafting') as unknown as {
      recipes(trade: string): { label: string; needs: { label: string }[] }[];
    };
    const ruby = crafting.recipes('Tinkering').find((one) => one.label === 'ruby gold ring');
    assert.deepEqual(
      ruby?.needs.map((one) => one.label),
      ['ingots', 'ruby'],
    );
    assert.equal(
      crafting.recipes('Tinkering').filter((one) => /^(star sapphire|diamond) /.test(one.label))
        .length,
      12,
    );
    assert.ok(crafting.recipes('Inscription').some((one) => one.label === 'necromancer spellbook'));
    const { YIELDS } = await import('../scripts/game/crafting/gathering.ts');
    assert.ok(YIELDS['ore']!.tools.includes(0x9e7e));
  });

  test('a special natural dye for spellbooks only colours a spellbook; the powder keg holds and gives powder', async () => {
    const { s, being, crafter, last } = await world();
    const me = being(crafter);
    const dye = me.give('special natural dye', 1)!;
    dye.set('dye', 'wind azul');
    dye.set('booksOnly', true);
    dye.setHue(2741);
    const shirt = me.give(0x1517, 1)!;
    const book = me.give(0x0efa, 1)!;
    s.scripts.use(crafter, s.world.items.get(dye.serial)!);
    s.pick(crafter, s.world.items.get(shirt.serial)!);
    assert.equal(last(), 1042083, 'You cannot dye that.');
    s.scripts.use(crafter, s.world.items.get(dye.serial)!);
    s.pick(crafter, s.world.items.get(book.serial)!);
    assert.equal(s.scripts.thing(s.world.items.get(book.serial)!).hue, 2741);
    assert.equal(dye.data['uses'], 4);
    // The keg.
    const keg = me.give('powder of fortifying keg', 1)!;
    const powder = me.give('powder of fortifying', 1)!;
    const rewards = s.world.services.get('bulk-order-rewards') as unknown as {
      fillKeg(keg: Thing, given: Thing, by: Being): boolean;
      useKeg(keg: Thing, by: Being): void;
    };
    rewards.fillKeg(keg, powder, me);
    assert.equal(keg.data['charges'], 10);
    assert.equal(s.world.items.get(powder.serial), undefined, 'the powder poured in');
    rewards.useKeg(keg, me);
    assert.equal(keg.data['charges'], 9);
    const out = me.pack!.contents().find((one) => one.kind === 'powder of fortifying')!;
    assert.equal(out.data['uses'], 1);
  });

  test("yeast from High Seas on an orc brute's body", async () => {
    const { s } = await world('hs');
    for (const kind of (await bestiary()).filter((one) => one.key === 'orcbrute'))
      s.scripts.builtin(kind);
    await s.scripts.load(null);
    const brute = s.npcs.spawn('orcbrute', { map: 0, x: 40, y: 40, z: 0 }, 0);
    assert.ok(brute, 'an orc brute');
    s.combat.kill(brute);
    const body = s.world.items.at(0, 40, 40).find((item) => item.itemId === 0x2006);
    assert.ok(body, 'its body');
    assert.ok(
      s.world.items.childrenOf(body.serial).some((one) => s.scripts.thing(one).kind === 'yeast'),
    );
  });
});

describe("Time of Legends' bulk orders in the API", () => {
  test("a character's read gives every trade's orders kept and their points; staff set them", async () => {
    const { s, being, crafter, bods } = await world();
    const { buildApi } = await import('../src/admin/admin-api.ts');
    const api = buildApi({
      ctx: {
        world: s.world,
        scripts: s.scripts,
        npcs: s.npcs,
        combat: s.combat,
        accounts: { all: () => [], get: () => undefined },
        sessions: new Map(),
      } as never,
      store: undefined as never,
      settings: undefined as never,
      metrics: undefined as never,
      audit: undefined as never,
      access: undefined as never,
      webhooks: undefined as never,
      startedAt: Date.now(),
      endSessionsOf: () => undefined,
      shutdown: undefined,
    });
    const act = async (body: object): Promise<string> => {
      const said = await api.actions['/api/world/bulk-orders']!.run(body as never, 'boss');
      return typeof said === 'string' ? said : (said as { message: string }).message;
    };
    const character = async () =>
      (await api.reads['/api/character']!(
        'boss' as never,
        new URLSearchParams({ serial: String(crafter.serial) }),
      )) as Record<string, unknown>;
    let c = await character();
    assert.equal(Object.keys(c['bulkOrderCache'] as object).length, 8);
    assert.deepEqual((c['bulkOrderPoints'] as { mode: string }).mode, 'enabled');
    assert.match(
      await act({ action: 'cache', serial: crafter.serial, trade: 'Carpentry', count: 1 }),
      /1 carpentry order kept/,
    );
    assert.match(
      await act({ action: 'points', serial: crafter.serial, trade: 'Cooking', banked: 12.5 }),
      /points are set/,
    );
    await act({ action: 'points', serial: crafter.serial, mode: 'automatic' });
    c = await character();
    const points = c['bulkOrderPoints'] as {
      mode: string;
      trades: Record<string, { banked: number; owed: number }>;
    };
    assert.equal(points.mode, 'automatic');
    assert.equal(points.trades['Cooking']!.banked, 12.5);
    assert.equal(bods.standing(being(crafter)).trades['Cooking']!.banked, 12.5);
    await assert.rejects(act({ action: 'points', serial: crafter.serial, mode: 'sometimes' }), {
      status: 400,
    });
    await assert.rejects(
      act({ action: 'cache', serial: crafter.serial, trade: 'Mining', count: 1 }),
      {
        status: 400,
      },
    );
  });
});
