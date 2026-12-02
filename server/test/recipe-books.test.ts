import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Creature, Thing } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerPrompt } from '../src/world/interaction.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import type { RecipeBooks } from '../scripts/game/crafting/recipe-books.ts';
import { scene } from './support/scene.ts';
import { buildMultiFiles } from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

/**
 * The recipe book's windows, as the client is sent them: the book (in the
 * pack, locked down in a house, and on a player vendor), its filter, the
 * buying window and Set Access.
 */

recordWindows('recipe-books');

const GOLD = 0x0eed;
/** The book's window (and its filter's), the buying window and the access window, as the client numbers them. */
const BOOK_WINDOW = 0x5000 + 0x7c50,
  BUY_WINDOW = 0x5000 + 0x7c51,
  ACCESS_WINDOW = 0x5000 + 0x7c52;
/** The book's buttons: a line's Drop and Price, and the paging. */
const DROP_X = 35,
  PRICE_X = 579,
  lineY = (line: number): number => 96 + line * 32 + 2;

async function world(houses = false) {
  const s = scene();
  if (houses) {
    const { index, data } = buildMultiFiles();
    s.world.multis = MultiData.parse(index, data);
  }
  s.world.setEra('ej', { by: 'a test', backup: null });
  if (houses) s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (graphic: number) =>
    graphic === GOLD ? { layer: 0, container: false, stackable: true } : traits(graphic);
  const being = (m: Mobile) => s.scripts.being(m);
  const thing = (record: ItemRecord): Thing => s.scripts.thing(record);
  const books = () => s.world.services.get('recipe-books') as unknown as RecipeBooks;
  const bookFor = (m: Mobile): ItemRecord => {
    const made = being(m).give('recipe book', 1);
    assert.ok(made, 'a recipe book is made');
    return s.world.items.get(made.serial)!;
  };
  /** The book holding so many of each scroll, by number. */
  const fill = (book: ItemRecord, counts: Record<string, number>): void =>
    thing(book).set('recipes', counts);
  /** The last window of a kind sent to someone: its buttons in the client's numbering, and its lines. */
  const window = (m: Mobile, kind: number) => {
    const packet = s
      .packets(m, 0xb0)
      .filter((p) => p.readUInt32BE(7) === kind)
      .at(-1);
    assert.ok(packet, `no window of kind ${kind.toString(16)} was sent`);
    const length = packet.readUInt16BE(19);
    const layout = packet.subarray(21, 21 + length).toString('latin1');
    const buttons = [...layout.matchAll(/\{ button (\d+) (\d+) (\d+) (\d+) 1 0 (\d+) \}/g)].map(
      (m) => ({ x: Number(m[1]), y: Number(m[2]), id: Number(m[5]) }),
    );
    const clilocs = [...layout.matchAll(/\{ xmfhtmlgumpcolor \d+ \d+ \d+ \d+ (\d+)/g)]
      .concat([...layout.matchAll(/\{ xmfhtmlgump \d+ \d+ \d+ \d+ (\d+)/g)])
      .map((m) => Number(m[1]));
    return { layout, buttons, clilocs };
  };
  /** Presses the button of an open window at a place. */
  const press = (m: Mobile, kind: number, x: number, y: number): void => {
    const button = window(m, kind).buttons.find((one) => one.x === x && one.y === y);
    assert.ok(button, `no button at ${x}, ${y}`);
    const open = [...m.gumps].find(([, g]) => g.typeId === kind);
    assert.ok(open, `${m.name} has no window of kind ${kind.toString(16)} open`);
    s.answer(m, open[0], kind, button.id);
  };
  /** Types a line into the speech bar someone has been asked to type into; nothing for Escape. */
  const type = (m: Mobile, text?: string): void => {
    const asked = m.promptRequest;
    assert.ok(asked, `${m.name} has not been asked to type anything`);
    answerPrompt(m, m.serial, asked.id, text !== undefined, text ?? '');
  };
  /** A house placed by someone, who then stands in it. */
  const house = (owner: Mobile) => {
    const placer = being(owner).give('stone-and-plaster house deed', 1)!;
    s.scripts.use(owner, s.world.items.get(placer.serial)!);
    s.pick(owner, { x: 40, y: 44 });
    const built = [...s.world.houses.values()][0];
    assert.ok(built, 'the house stands');
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    return built;
  };
  return { s, being, thing, books, bookFor, fill, window, press, type, house };
}

describe("the recipe book's windows", () => {
  test('in the pack: its pages, Drop and Price on each line, a price set, and the filter in each of its states', async () => {
    const { s, being, thing, bookFor, fill, window, press, type } = await world();
    const cook = s.person(1, 'Cook', 30, 30);
    const book = bookFor(cook);
    // Empty: every scroll of the era listed, none held.
    s.scripts.use(cook, book);
    const first = window(cook, BOOK_WINDOW);
    assert.ok(first.clilocs.includes(1158810), 'Recipe Book');
    assert.ok(first.clilocs.includes(1062475), 'Using No Filter');
    assert.ok(first.clilocs.includes(1062227), 'Set, in the pack');
    // Some held, and a price set on the second line.
    fill(book, { '100': 2, '101': 1, '600': 3 });
    s.scripts.use(cook, book);
    press(cook, BOOK_WINDOW, PRICE_X, lineY(1));
    assert.equal(s.clilocs(cook).at(-1), 1062383, 'Type in a price for the deed:');
    type(cook, '1250000');
    assert.equal(s.clilocs(cook).at(-1), 1158822, 'Recipe price set.');
    // The next page, and back.
    press(cook, BOOK_WINDOW, 225, 416);
    press(cook, BOOK_WINDOW, 75, 416);
    // A scroll taken out.
    press(cook, BOOK_WINDOW, DROP_X, lineY(0));
    assert.equal(s.clilocs(cook).at(-1), 1158820);

    // The filter: a trade, an expansion, and Owned, on the book.
    press(cook, BOOK_WINDOW, 35, 32);
    assert.ok(window(cook, BOOK_WINDOW).clilocs.includes(1062223), 'Filter Preference');
    press(cook, BOOK_WINDOW, 275, 128); // Cooking: the seventh, four to a line
    press(cook, BOOK_WINDOW, 150, 256); // Endless Journey: the sixth
    press(cook, BOOK_WINDOW, 150, 320); // Owned
    assert.deepEqual(thing(book).data['filter'], { skill: 6, expansion: 5, amount: 1 });
    press(cook, BOOK_WINDOW, 505, 352); // APPLY
    assert.ok(window(cook, BOOK_WINDOW).clilocs.includes(1062230), 'Using Book Filter');
    // The reader's own: Unknown.
    press(cook, BOOK_WINDOW, 35, 32);
    press(cook, BOOK_WINDOW, 200, 352); // Set Your Filter
    assert.equal(being(cook).saved['recipeBookOwnFilter'], true);
    press(cook, BOOK_WINDOW, 275, 320); // Unknown
    press(cook, BOOK_WINDOW, 505, 352);
    assert.ok(window(cook, BOOK_WINDOW).clilocs.includes(1062451), 'Using Your Filter');
    // Cleared, and back to the book's.
    press(cook, BOOK_WINDOW, 35, 32);
    press(cook, BOOK_WINDOW, 370, 352);
    press(cook, BOOK_WINDOW, 40, 352);
    assert.equal(being(cook).saved['recipeBookOwnFilter'], undefined);
    press(cook, BOOK_WINDOW, 505, 352);
    // EXIT closes it.
    press(cook, BOOK_WINDOW, 375, 416);
  });

  test('locked down in a house: Drop without Price, and its Set Access', async () => {
    const { s, being, thing, books, bookFor, fill, press, house } = await world(true);
    const owner = s.person(1, 'Owner', 40, 46);
    house(owner);
    const book = bookFor(owner);
    fill(book, { '100': 1 });
    s.world.items.move(book, { kind: 'world', map: 0, x: 41, y: 40, z: 0 });
    s.scripts.heard(owner, 'I wish to lock this down');
    s.pick(owner, book);
    assert.equal(s.clilocs(owner).at(-1), 501721, 'Locked down!');
    s.scripts.use(owner, book);
    const menu = books().thingMenu(being(owner), thing(book));
    assert.deepEqual(
      menu.map((one) => one.cliloc),
      [3006203],
      'Set Access Level',
    );
    menu[0]!.run();
    press(owner, ACCESS_WINDOW, 10, 130); // Anyone
    assert.equal(s.clilocs(owner).at(-1), 1061280, 'New access level set.');
  });

  test('on a player vendor: a Buy for each priced scroll it holds, and the buying window', async () => {
    const { s, being, bookFor, fill, window, press, type, house } = await world(true);
    const owner = s.person(1, 'Owner', 40, 46);
    const built = house(owner);
    const kept = s.world.scriptData.get('houses')?.get(`house:${built.serial}`) as Record<
      string,
      unknown
    >;
    s.world.setScriptData('houses', `house:${built.serial}`, { ...kept, public: true });
    s.scripts.use(owner, s.world.items.get(being(owner).give('contract of employment')!.serial)!);
    const vendor = s.scripts.engine
      .creatures()
      .find((one: Creature) => one.kind === 'playervendor')!;
    assert.ok(vendor, 'the vendor stands');
    const book = bookFor(owner);
    fill(book, { '100': 1, '101': 2 });
    s.scripts.use(owner, book);
    press(owner, BOOK_WINDOW, PRICE_X, lineY(1));
    type(owner, '2000');
    assert.equal(lift(s.world, owner, book.serial, 1), undefined);
    drop(s.world, owner, book.serial, 0, 0, 0, vendor.serial);
    type(owner);
    // A recipe book may be not for sale, as a book is: its scrolls are sold one by one.
    assert.notEqual(s.clilocs(owner).at(-1), 1043301, 'not refused as not-for-sale');

    const customer = s.person(2, 'Customer', 41, 40);
    s.scripts.use(customer, book);
    const shown = window(customer, BOOK_WINDOW);
    assert.ok(shown.clilocs.includes(1062219), 'Buy');
    assert.deepEqual(
      shown.buttons.filter((one) => one.x === PRICE_X).map((one) => one.y),
      [lineY(1)],
    );
    press(customer, BOOK_WINDOW, PRICE_X, lineY(1));
    press(customer, BUY_WINDOW, 250, 130);
    assert.equal(s.clilocs(customer).at(-1), 503207, 'Cancelled purchase.');
    being(customer).bankBox.add(GOLD, 2500);
    s.scripts.use(customer, book);
    press(customer, BOOK_WINDOW, PRICE_X, lineY(1));
    press(customer, BUY_WINDOW, 120, 130);
    assert.equal(
      s.clilocs(customer).at(-1),
      1158820,
      'The recipe has been placed in your backpack.',
    );
  });
});
