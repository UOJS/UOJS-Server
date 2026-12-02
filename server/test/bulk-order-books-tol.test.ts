import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Thing } from '../src/scripting/index.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

/**
 * The bulk order book from Time of Legends, as the client is sent it: its
 * window with the newer trades' deeds (a carpenter's of a coloured wood), and
 * its filter with the newer, taller list of materials, a choice lit in it.
 */

recordWindows('bulk-order-books-tol');

const BOOK_WINDOW = 0x5000 + 0x2259;

async function world() {
  const s = scene();
  s.world.setEra('tol', { by: 'a test', backup: null });
  s.world.content = {
    ...s.world.content,
    bulkOrders: {
      Tailoring: { small: { leather: [{ type: 'Boots', graphic: 0x170b }] }, large: {} },
    },
  };
  await s.scripts.load(null);
  const being = (m: Mobile) => s.scripts.being(m);
  const thing = (record: ItemRecord): Thing => s.scripts.thing(record);
  const bookFor = (m: Mobile): ItemRecord => {
    const made = being(m).give('bulk order book', 1);
    assert.ok(made, 'a bulk order book is made');
    return s.world.items.get(made.serial)!;
  };
  /** A small deed of a trade, dropped on the book. */
  const add = (m: Mobile, book: ItemRecord, order: Record<string, unknown>): void => {
    const deed = being(m).give('small bulk order', 1)!;
    deed.set('order', order);
    assert.equal(lift(s.world, m, deed.serial, 1), undefined);
    drop(s.world, m, deed.serial, 0, 0, 0, book.serial);
  };
  /** Presses the button of the open book at a place. */
  const press = (m: Mobile, x: number, y: number): void => {
    const packet = s
      .packets(m, 0xb0)
      .filter((p) => p.readUInt32BE(7) === BOOK_WINDOW)
      .at(-1);
    assert.ok(packet, 'no book window was sent');
    const layout = packet.subarray(21, 21 + packet.readUInt16BE(19)).toString('latin1');
    const button = [...layout.matchAll(/\{ button (\d+) (\d+) \d+ \d+ 1 0 (\d+) \}/g)].find(
      (one) => Number(one[1]) === x && Number(one[2]) === y,
    );
    assert.ok(button, `no button at ${x}, ${y}`);
    const open = [...m.gumps].find(([, g]) => g.typeId === BOOK_WINDOW);
    assert.ok(open, 'the book is not open');
    s.answer(m, open[0], BOOK_WINDOW, Number(button[3]));
  };
  return { s, thing, bookFor, add, press };
}

describe('the bulk order book from Time of Legends', () => {
  test("its deeds of the newer trades, and its filter's newer list of materials", async () => {
    const { s, thing, bookFor, add, press } = await world();
    const crafter = s.person(1, 'Crafter', 30, 30);
    const book = bookFor(crafter);
    add(crafter, book, {
      trade: 'Carpentry',
      amount: 10,
      exceptional: true,
      material: 'heartwood',
      entries: [{ type: 'WoodenBox', graphic: 0x09aa, done: 4 }],
    });
    add(crafter, book, {
      trade: 'Blacksmith',
      amount: 20,
      exceptional: false,
      entries: [{ type: 'Dagger', graphic: 0x0f52, done: 0 }],
    });
    s.scripts.use(crafter, book);
    // Set Filter: the newer list, and Heartwood among the carpenter's woods (37).
    press(crafter, 35, 32);
    press(crafter, 25 + 212, 130 + 32 + 6 * 35); // the 39th place: the seventh row's third
    assert.equal((thing(book).data['filter'] as { material: number }).material, 37);
    // APPLY: the carpenter's deed alone.
    press(crafter, 505, 670);
    // The reader's own filter, then cleared.
    press(crafter, 35, 32);
    press(crafter, 200, 670);
    press(crafter, 370, 670);
    press(crafter, 505, 670);
  });
});
