import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Creature, Thing } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerPrompt } from '../src/world/interaction.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { scene } from './support/scene.ts';
import { buildMultiFiles } from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('bulk-order-books');

const BOOK = 0x2259,
  DAGGER = 0x0f52,
  GOLD = 0x0eed;
/** The book's window (and its filter's), the buying window and the access window, as the client numbers them. */
const BOOK_WINDOW = 0x5000 + 0x2259,
  BUY_WINDOW = 0x5000 + 0x225a,
  ACCESS_WINDOW = 0x5000 + 0x225b;

interface Order {
  trade: 'Blacksmith' | 'Tailoring';
  amount: number;
  exceptional: boolean;
  material?: string;
  entries: { type: string; graphic: number; done: number }[];
  set?: string;
}
interface BookEntry {
  id: number;
  order: Order;
  price: number;
}

const smithOrder = (more: Partial<Order> = {}): Order => ({
  trade: 'Blacksmith',
  amount: 10,
  exceptional: false,
  entries: [{ type: 'Dagger', graphic: DAGGER, done: 3 }],
  ...more,
});
/** A tailor's large order: ServUO's farmer set, two of its four done. */
const farmerSet = (): Order => ({
  trade: 'Tailoring',
  amount: 15,
  exceptional: true,
  set: 'farmer',
  entries: [
    { type: 'StrawHat', graphic: 0x171a, done: 15 },
    { type: 'Tunic', graphic: 0x1fa1, done: 15 },
    { type: 'LongPants', graphic: 0x1539, done: 0 },
    { type: 'Boots', graphic: 0x170b, done: 0 },
  ],
});

async function world(houses = false) {
  const s = scene();
  if (houses) {
    const { index, data } = buildMultiFiles();
    s.world.multis = MultiData.parse(index, data);
  }
  s.world.setEra('aos', { by: 'a test', backup: null });
  if (houses) s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  // The test content has no bulk order lists: the tailor's leather, for what a set is made of.
  s.world.content = {
    ...s.world.content,
    bulkOrders: {
      Tailoring: { small: { leather: [{ type: 'Boots', graphic: 0x170b }] }, large: {} },
    },
  };
  await s.scripts.load(null);
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (graphic: number) =>
    graphic === GOLD ? { layer: 0, container: false, stackable: true } : traits(graphic);
  const being = (m: Mobile) => s.scripts.being(m);
  const thing = (record: ItemRecord): Thing => s.scripts.thing(record);
  const books = () =>
    s.world.services.get('bulk-order-books') as unknown as {
      entriesOf(book: Thing): readonly BookEntry[];
      tooltip(book: Thing): { cliloc: number; args?: string }[];
      thingMenu(viewer: unknown, thing: Thing): { cliloc: number; run(): void }[];
    };
  const bookFor = (m: Mobile): ItemRecord => {
    const made = being(m).give('bulk order book', 1);
    assert.ok(made, 'a bulk order book is made');
    return s.world.items.get(made.serial)!;
  };
  const deed = (m: Mobile, order: Order): ItemRecord => {
    const made = being(m).give(order.set ? 'large bulk order' : 'small bulk order', 1)!;
    made.set('order', order);
    return s.world.items.get(made.serial)!;
  };
  /** Drags something onto the book, as the client does. */
  const onto = (m: Mobile, item: ItemRecord, book: ItemRecord): void => {
    assert.equal(lift(s.world, m, item.serial, item.amount), undefined);
    drop(s.world, m, item.serial, 0, 0, 0, book.serial);
  };
  const entries = (book: ItemRecord): readonly BookEntry[] => books().entriesOf(thing(book));
  /** The last window of a kind sent to someone: its layout, its buttons in the client's numbering, and its lines of text. */
  const window = (m: Mobile, kind: number) => {
    const packet = s
      .packets(m, 0xb0)
      .filter((p) => p.readUInt32BE(7) === kind)
      .at(-1);
    assert.ok(packet, `no window of kind ${kind.toString(16)} was sent`);
    const length = packet.readUInt16BE(19);
    const layout = packet.subarray(21, 21 + length).toString('latin1');
    let at = 21 + length;
    const count = packet.readUInt16BE(at);
    at += 2;
    const lines: string[] = [];
    for (let i = 0; i < count; i++) {
      const size = packet.readUInt16BE(at);
      at += 2;
      let line = '';
      for (let c = 0; c < size; c++, at += 2) line += String.fromCharCode(packet.readUInt16BE(at));
      lines.push(line);
    }
    const buttons = [...layout.matchAll(/\{ button (\d+) (\d+) (\d+) (\d+) 1 0 (\d+) \}/g)].map(
      (m) => ({ x: Number(m[1]), y: Number(m[2]), art: Number(m[3]), id: Number(m[5]) }),
    );
    const clilocs = [...layout.matchAll(/\{ xmfhtmlgumpcolor \d+ \d+ \d+ \d+ (\d+)/g)]
      .concat([...layout.matchAll(/\{ xmfhtmlgump \d+ \d+ \d+ \d+ (\d+)/g)])
      .map((m) => Number(m[1]));
    /** The Drop buttons: one for each deed shown, in the pack. */
    const drops = buttons.filter((one) => one.x === DROP_X && one.art === DROP_ART).length;
    return { layout, buttons, lines, clilocs, drops };
  };
  /** Presses the button of an open window at a place. */
  const press = (m: Mobile, kind: number, x: number, y: number): void => {
    const button = window(m, kind).buttons.find((one) => one.x === x && one.y === y);
    assert.ok(button, `no button at ${x}, ${y}`);
    const open = [...m.gumps].find(([, g]) => g.typeId === kind);
    assert.ok(open, `${m.name} has no window of kind ${kind.toString(16)} open`);
    s.answer(m, open[0], kind, button.id);
  };
  const isOpen = (m: Mobile, kind: number): boolean =>
    [...m.gumps.values()].some((g) => g.typeId === kind);
  /** Types a line into the speech bar someone has been asked to type into; nothing for Escape. */
  const type = (m: Mobile, text?: string): void => {
    const asked = m.promptRequest;
    assert.ok(asked, `${m.name} has not been asked to type anything`);
    answerPrompt(m, m.serial, asked.id, text !== undefined, text ?? '');
  };
  const inPack = (m: Mobile, kind: string): ItemRecord[] => {
    const pack = s.world.items.equippedOn(m.serial, 21)!;
    return [...s.world.items.all()].filter(
      (item) => s.world.items.isWithin(item, pack) && s.scripts.thing(item).kind === kind,
    );
  };
  const orderOn = (item: ItemRecord): Order => item.data?.props?.['order'] as Order;
  return {
    s,
    being,
    thing,
    books,
    bookFor,
    deed,
    onto,
    entries,
    window,
    press,
    isOpen,
    type,
    inPack,
    orderOn,
  };
}

/** The buttons of the book's window: a deed's Drop (by its line), Price and the paging. */
const DROP_X = 35,
  DROP_ART = 5602,
  PRICE_X = 579,
  lineY = (line: number): number => 96 + line * 32 + 2;

describe('bulk order books', () => {
  test('a bulk order book is an Age of Shadows thing: its graphic, blessed, and its tooltip counts its deeds', async () => {
    const { s, being, bookFor, books, thing } = await world();
    const scribe = s.person(1, 'Scribe', 30, 30);
    const book = bookFor(scribe);
    assert.equal(book.itemId, BOOK);
    assert.equal(thing(book).data['blessed'], true);
    assert.deepEqual(books().tooltip(thing(book)), [{ cliloc: 1062344, args: '0' }]);
    // Before Age of Shadows there is no such thing.
    const old = scene();
    await old.scripts.load(null);
    const someone = old.person(1, 'Someone', 30, 30);
    assert.equal(old.scripts.being(someone).give('bulk order book', 1), undefined);
    void being;
  });

  test('small and large deeds go in from the pack, and anything else is refused', async () => {
    const { s, bookFor, deed, onto, entries, isOpen, books, thing } = await world();
    const smith = s.person(1, 'Smith', 30, 30);
    const book = bookFor(smith);
    // Empty, it says so.
    s.scripts.use(smith, book);
    assert.equal(s.clilocs(smith).at(-1), 1062381, 'The book is empty.');

    const small = deed(smith, smithOrder({ material: 'dull copper' }));
    onto(smith, small, book);
    assert.equal(s.clilocs(smith).at(-1), 1062386, 'Deed added to book.');
    assert.equal(s.world.items.get(small.serial), undefined, 'the deed is taken into the book');
    assert.ok(isOpen(smith, BOOK_WINDOW), 'the book opens');
    const large = deed(smith, farmerSet());
    onto(smith, large, book);
    assert.deepEqual(
      entries(book).map((one) => [one.order.set ?? 'small', one.order.amount, one.price]),
      [
        ['small', 10, 0],
        ['farmer', 15, 0],
      ],
    );
    assert.deepEqual(entries(book)[0]!.order, smithOrder({ material: 'dull copper' }));
    assert.deepEqual(books().tooltip(thing(book)), [{ cliloc: 1062344, args: '2' }]);

    // Not a deed.
    const dagger = s.give(smith, DAGGER);
    onto(smith, dagger, book);
    assert.equal(s.clilocs(smith).at(-1), 1062388, 'That is not a bulk order deed.');
    assert.ok(s.world.items.get(dagger.serial), 'the dagger is not taken');
    // The book not in the pack.
    s.world.items.move(book, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    const another = deed(smith, smithOrder());
    onto(smith, another, book);
    assert.equal(
      s.clilocs(smith).at(-1),
      1062385,
      'You must have the book in your backpack to add deeds to it.',
    );
    assert.equal(entries(book).length, 2);
    // Full, at five hundred.
    const pack = s.world.items.equippedOn(smith.serial, 21)!;
    s.world.items.move(book, { kind: 'container', parent: pack.serial, x: 1, y: 1 });
    const full = Array.from({ length: 500 }, (_, i) => ({
      id: i + 1,
      order: smithOrder(),
      price: 0,
    }));
    thing(book).set('entries', full);
    onto(smith, s.world.items.get(another.serial)!, book);
    assert.equal(s.clilocs(smith).at(-1), 1062387, 'The book is full of deeds.');
  });

  test('a deed goes in only if the pack could hold it', async () => {
    const { s, bookFor, deed, onto, entries } = await world();
    const smith = s.person(1, 'Smith', 30, 30);
    const book = bookFor(smith);
    const pack = s.world.items.equippedOn(smith.serial, 21)!;
    const count = (): number => s.world.items.childrenOf(pack.serial).length;
    // A pack of 125 things, the deed among them: it goes in, being already there.
    const inside = deed(smith, smithOrder());
    while (count() < 125) s.give(smith, DAGGER);
    onto(smith, inside, book);
    assert.equal(s.clilocs(smith).at(-1), 1062386, 'Deed added to book.');
    // A deed from the ground, with the pack full: refused.
    s.give(smith, DAGGER);
    const outside = deed(smith, smithOrder());
    s.world.items.move(outside, { kind: 'world', map: 0, x: 30, y: 31, z: 0 });
    onto(smith, outside, book);
    assert.equal(s.clilocs(smith).at(-1), 1080017, 'That container cannot hold more items.');
    assert.equal(entries(book).length, 1);
  });

  test('the book counts as one thing more in the pack for every five deeds in it', async () => {
    const { s, bookFor, deed, onto, thing } = await world();
    const smith = s.person(1, 'Smith', 30, 30);
    const book = bookFor(smith);
    for (let i = 0; i < 4; i++) onto(smith, deed(smith, smithOrder()), book);
    assert.equal(thing(book).data['items'], undefined);
    onto(smith, deed(smith, smithOrder()), book);
    assert.equal(thing(book).data['items'], 2, 'five deeds: one more');
    for (let i = 0; i < 5; i++) onto(smith, deed(smith, smithOrder()), book);
    assert.equal(thing(book).data['items'], 3);
  });

  test('its window lists the deeds a page at a time, and a deed is taken out as the order it went in', async () => {
    const { s, bookFor, deed, onto, entries, window, press, inPack, orderOn } = await world();
    const smith = s.person(1, 'Smith', 30, 30);
    const book = bookFor(smith);
    onto(smith, deed(smith, farmerSet()), book);
    for (let i = 0; i < 7; i++)
      onto(
        smith,
        deed(
          smith,
          smithOrder({ amount: 20, entries: [{ type: 'Dagger', graphic: DAGGER, done: i }] }),
        ),
        book,
      );
    s.scripts.use(smith, book);
    const first = window(smith, BOOK_WINDOW);
    // The large order a line for each of its four, then six small ones: ten lines.
    assert.ok(first.clilocs.includes(1062225), 'Large');
    assert.ok(first.clilocs.includes(1062224), 'Small');
    assert.ok(first.clilocs.includes(1020000 + 0x171a), 'the straw hat by its name');
    assert.ok(first.clilocs.includes(1060636), 'exceptional');
    assert.ok(first.clilocs.includes(1044286), 'cloth, for a tunic');
    assert.ok(first.clilocs.includes(1062235), 'leather, for boots');
    assert.ok(first.clilocs.includes(1062226), 'iron, for a dagger');
    assert.ok(first.lines.includes('15 / 15') && first.lines.includes('5 / 20'));
    assert.equal(first.lines.includes('6 / 20'), false, 'the seventh is on the next page');
    assert.equal(first.drops, 7, 'a Drop for each deed');
    // The next page.
    press(smith, BOOK_WINDOW, 225, 416);
    const second = window(smith, BOOK_WINDOW);
    assert.ok(second.lines.includes('6 / 20'));
    assert.equal(second.drops, 1);
    assert.ok(
      second.buttons.some((one) => one.x === 75 && one.y === 416),
      'Previous page',
    );
    press(smith, BOOK_WINDOW, 75, 416);

    // Taken out: the large order, into the pack, as it was.
    press(smith, BOOK_WINDOW, DROP_X, lineY(0));
    assert.equal(
      s.clilocs(smith).at(-1),
      1045152,
      'The bulk order deed has been placed in your backpack.',
    );
    const [large] = inPack(smith, 'large bulk order');
    assert.ok(large);
    assert.deepEqual(orderOn(large), farmerSet());
    assert.equal(large.itemId, 0x2258);
    assert.equal(entries(book).length, 7);
    // And the rest, one by one, until it is empty.
    for (let i = 0; i < 7; i++) press(smith, BOOK_WINDOW, DROP_X, lineY(0));
    assert.equal(s.clilocs(smith).at(-1), 1062381, 'The book is empty.');
    assert.deepEqual(
      inPack(smith, 'small bulk order')
        .map((one) => orderOn(one).entries[0]!.done)
        .sort(),
      [0, 1, 2, 3, 4, 5, 6],
    );
  });

  test('a deed is not taken out when the pack has no room for it', async () => {
    const { s, bookFor, deed, onto, entries, press } = await world();
    const smith = s.person(1, 'Smith', 30, 30);
    const book = bookFor(smith);
    onto(smith, deed(smith, smithOrder()), book);
    s.scripts.use(smith, book);
    // A pack at its 400 stones.
    s.give(smith, 0x1bf2, 4000);
    press(smith, BOOK_WINDOW, DROP_X, lineY(0));
    assert.equal(s.clilocs(smith).at(-1), 503204, 'You do not have room in your backpack for this');
    assert.equal(entries(book).length, 1);
  });

  test("the filter shows only some deeds: the book's own, or the reader's", async () => {
    const { s, being, thing, bookFor, deed, onto, window, press } = await world();
    const smith = s.person(1, 'Smith', 30, 30);
    const book = bookFor(smith);
    onto(smith, deed(smith, smithOrder({ material: 'dull copper' })), book);
    onto(smith, deed(smith, smithOrder({ exceptional: true })), book);
    onto(smith, deed(smith, farmerSet()), book);
    s.scripts.use(smith, book);
    assert.ok(window(smith, BOOK_WINDOW).clilocs.includes(1062475), 'Using No Filter');
    // Set Filter, then Small.
    press(smith, BOOK_WINDOW, 35, 32);
    const filter = window(smith, BOOK_WINDOW);
    assert.ok(filter.clilocs.includes(1062223), 'Filter Preference');
    press(smith, BOOK_WINDOW, 25 + 75, 96);
    assert.deepEqual(thing(book).data['filter'], { type: 1, quality: 0, material: 0, quantity: 0 });
    // APPLY: the small ones alone, with the book's filter.
    press(smith, BOOK_WINDOW, 505, 416);
    let shown = window(smith, BOOK_WINDOW);
    assert.ok(shown.clilocs.includes(1062230), 'Using Book Filter');
    assert.equal(shown.clilocs.includes(1062225), false, 'no large order');
    assert.equal(shown.drops, 2);
    // Dull copper alone (the material list's third choice).
    press(smith, BOOK_WINDOW, 35, 32);
    press(smith, BOOK_WINDOW, 25 + 212, 192);
    press(smith, BOOK_WINDOW, 505, 416);
    shown = window(smith, BOOK_WINDOW);
    assert.equal(shown.drops, 1);
    assert.ok(shown.clilocs.includes(1018332), 'dull copper');

    // The reader's own filter: exceptional, kept with them, the book's left alone.
    press(smith, BOOK_WINDOW, 35, 32);
    press(smith, BOOK_WINDOW, 200, 416); // Set Your Filter
    assert.equal(being(smith).saved['bobOwnFilter'], true);
    press(smith, BOOK_WINDOW, 320 + 170, 96); // Exceptional
    assert.deepEqual(being(smith).saved['bobFilter'], {
      type: 0,
      quality: 2,
      material: 0,
      quantity: 0,
    });
    press(smith, BOOK_WINDOW, 505, 416);
    shown = window(smith, BOOK_WINDOW);
    assert.ok(shown.clilocs.includes(1062451), 'Using Your Filter');
    assert.equal(shown.drops, 2, 'exceptional: one small and the set');
    assert.equal((thing(book).data['filter'] as { material: number }).material, 4);
    // Cleared.
    press(smith, BOOK_WINDOW, 35, 32);
    press(smith, BOOK_WINDOW, 370, 416);
    assert.deepEqual(being(smith).saved['bobFilter'], {
      type: 0,
      quality: 0,
      material: 0,
      quantity: 0,
    });
  });

  test('its menu names it, in the pack, and its tooltip says the name', async () => {
    const { s, bookFor, books, thing, type, being } = await world();
    const scribe = s.person(1, 'Scribe', 30, 30);
    const book = bookFor(scribe);
    const menu = books().thingMenu(being(scribe), thing(book));
    assert.deepEqual(
      menu.map((one) => one.cliloc),
      [3006216],
      'Name Book',
    );
    menu[0]!.run();
    assert.equal(s.clilocs(scribe).at(-1), 1062479, 'Type in the new name of the book:');
    type(scribe, '  Smithing <orders> of #1 and a great many more words  ');
    assert.equal(s.clilocs(scribe).at(-1), 1062480, "The bulk order book's name has been changed.");
    assert.equal(thing(book).data['bookName'], 'Smithing (orders) of -1 and a great ma');
    assert.deepEqual(books().tooltip(thing(book))[1], {
      cliloc: 1062481,
      args: 'Smithing (orders) of -1 and a great ma',
    });
    // Not from the ground.
    s.world.items.move(book, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    assert.deepEqual(books().thingMenu(being(scribe), thing(book)), []);
  });

  test('deeds are priced, one or all, within reason', async () => {
    const { s, bookFor, deed, onto, entries, press, type, window } = await world();
    const smith = s.person(1, 'Smith', 30, 30);
    const book = bookFor(smith);
    onto(smith, deed(smith, smithOrder()), book);
    onto(smith, deed(smith, smithOrder({ amount: 15 })), book);
    s.scripts.use(smith, book);
    assert.ok(window(smith, BOOK_WINDOW).clilocs.includes(1062227), 'Set');
    press(smith, BOOK_WINDOW, PRICE_X, lineY(1));
    assert.equal(s.clilocs(smith).at(-1), 1062383, 'Type in a price for the deed:');
    type(smith, '1500');
    assert.equal(s.clilocs(smith).at(-1), 1062384, 'Deed price set.');
    assert.deepEqual(
      entries(book).map((one) => one.price),
      [0, 1500],
    );
    assert.ok(window(smith, BOOK_WINDOW).lines.includes('1500'));
    // Price all: too much, then a price.
    press(smith, BOOK_WINDOW, 450, 416);
    assert.equal(s.told(smith).at(-1), 'Type in a price for all deeds in the book:');
    type(smith, '250000001');
    assert.equal(s.clilocs(smith).at(-1), 1062390, 'The price you requested is outrageous!');
    s.scripts.use(smith, book);
    press(smith, BOOK_WINDOW, 450, 416);
    type(smith, '-1');
    assert.equal(s.clilocs(smith).at(-1), 1062390);
    s.scripts.use(smith, book);
    press(smith, BOOK_WINDOW, 450, 416);
    type(smith, '700');
    assert.equal(s.told(smith).at(-1), 'Deed prices set.');
    assert.deepEqual(
      entries(book).map((one) => one.price),
      [700, 700],
    );
    // Words are no number: nothing.
    press(smith, BOOK_WINDOW, PRICE_X, lineY(0));
    type(smith, 'cheap');
    assert.deepEqual(
      entries(book).map((one) => one.price),
      [0, 700],
    );
  });

  test('locked down in a house, only those its access level lets read it may, and its owner sets the level', async () => {
    const { s, being, thing, bookFor, deed, onto, books, press } = await world(true);
    const owner = s.person(1, 'Owner', 40, 46);
    const placer = being(owner).give('stone-and-plaster house deed', 1)!;
    s.scripts.use(owner, s.world.items.get(placer.serial)!);
    s.pick(owner, { x: 40, y: 44 });
    assert.ok([...s.world.houses.values()][0], 'the house stands');
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    const book = bookFor(owner);
    onto(owner, deed(owner, smithOrder()), book);
    s.world.items.move(book, { kind: 'world', map: 0, x: 41, y: 40, z: 0 });
    s.scripts.heard(owner, 'I wish to lock this down');
    s.pick(owner, book);
    assert.equal(s.clilocs(owner).at(-1), 501721, 'Locked down!');

    // A visitor may not: co-owners only, at first.
    const visitor = s.person(2, 'Visitor', 41, 41);
    s.scripts.use(visitor, book);
    assert.equal(s.clilocs(visitor).at(-1), 1061637, 'You are not allowed to access this.');
    assert.deepEqual(books().thingMenu(being(visitor), thing(book)), [], 'nor set its level');
    // The owner may, and sets it to Anyone.
    s.scripts.use(owner, book);
    assert.notEqual(s.clilocs(owner).at(-1), 1061637);
    const menu = books().thingMenu(being(owner), thing(book));
    assert.deepEqual(
      menu.map((one) => one.cliloc),
      [3006203],
      'Set Access Level',
    );
    menu[0]!.run();
    press(owner, ACCESS_WINDOW, 10, 130); // Anyone
    assert.equal(s.clilocs(owner).at(-1), 1061280, 'New access level set.');
    menu[0]!.run();
    press(owner, ACCESS_WINDOW, 10, 130);
    assert.equal(s.clilocs(owner).at(-1), 1061281, 'Access level unchanged.');
    const before = s.packets(visitor, 0xb0).length;
    s.scripts.use(visitor, book);
    assert.equal(s.packets(visitor, 0xb0).length, before + 1, 'the visitor reads it');
  });

  test("on a player vendor, not for sale, its priced deeds are bought one by one, the gold held for the vendor's owner", async () => {
    const { s, being, thing, bookFor, deed, onto, entries, press, type, window, inPack, orderOn } =
      await world(true);
    const owner = s.person(1, 'Owner', 40, 46);
    const placer = being(owner).give('stone-and-plaster house deed', 1)!;
    s.scripts.use(owner, s.world.items.get(placer.serial)!);
    s.pick(owner, { x: 40, y: 44 });
    const house = [...s.world.houses.values()][0]!;
    const kept = s.world.scriptData.get('houses')?.get(`house:${house.serial}`) as Record<
      string,
      unknown
    >;
    s.world.setScriptData('houses', `house:${house.serial}`, { ...kept, public: true });
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    s.scripts.use(owner, s.world.items.get(being(owner).give('contract of employment')!.serial)!);
    const vendor = s.scripts.engine
      .creatures()
      .find((one: Creature) => one.kind === 'playervendor')!;
    assert.ok(vendor, 'the vendor stands');

    // Two deeds, one priced.
    const book = bookFor(owner);
    onto(owner, deed(owner, smithOrder()), book);
    onto(owner, deed(owner, farmerSet()), book);
    s.scripts.use(owner, book);
    press(owner, BOOK_WINDOW, PRICE_X, lineY(1));
    type(owner, '2000');
    // Handed to the vendor, and made not for sale.
    assert.equal(lift(s.world, owner, book.serial, 1), undefined);
    drop(s.world, owner, book.serial, 0, 0, 0, vendor.serial);
    type(owner);
    assert.deepEqual(s.scripts.labels(book), [{ cliloc: 1043307 }], 'Price: Not for sale.');

    // A customer opens it: a Buy for the priced one alone.
    const customer = s.person(2, 'Customer', 41, 40);
    s.scripts.use(customer, book);
    const shown = window(customer, BOOK_WINDOW);
    assert.ok(shown.clilocs.includes(1062219), 'Buy');
    assert.deepEqual(
      shown.buttons.filter((one) => one.x === PRICE_X).map((one) => one.y),
      [lineY(1)],
    );
    assert.equal(shown.drops, 0, 'no Drop');
    // Too far off, it cannot be read.
    const faraway = s.person(3, 'Faraway', 44, 40);
    s.scripts.use(faraway, book);
    assert.equal(s.clilocs(faraway).at(-1), 1019045, "I can't reach that.");

    // Cancelled, then bought without the gold, then bought from the bank.
    press(customer, BOOK_WINDOW, PRICE_X, lineY(1));
    assert.ok(window(customer, BUY_WINDOW).lines.includes('2000'));
    press(customer, BUY_WINDOW, 250, 130);
    assert.equal(s.clilocs(customer).at(-1), 503207, 'Cancelled purchase.');
    s.scripts.use(customer, book);
    press(customer, BOOK_WINDOW, PRICE_X, lineY(1));
    press(customer, BUY_WINDOW, 120, 130);
    assert.equal(s.clilocs(customer).at(-1), 503205, 'You cannot afford this item.');
    being(customer).bankBox.add(GOLD, 2500);
    s.scripts.use(customer, book);
    press(customer, BOOK_WINDOW, PRICE_X, lineY(1));
    press(customer, BUY_WINDOW, 120, 130);
    assert.equal(
      s.clilocs(customer).at(-1),
      1045152,
      'The bulk order deed has been placed in your backpack.',
    );
    const [bought] = inPack(customer, 'large bulk order');
    assert.ok(bought);
    assert.deepEqual(orderOn(bought), farmerSet());
    assert.equal(being(customer).bankBox.gold, 500);
    assert.equal(entries(book).length, 1);
    const held = (
      s.world.services.get('player-vendors') as unknown as {
        list(): { held?: number }[];
      }
    ).list()[0]!.held;
    assert.equal(held, 3 + 2000, 'held for the owner, with the three a new vendor starts with');
    assert.ok(s.events.some((one) => one.type === 'player-vendor.sold'));
    void thing;
  });
});
