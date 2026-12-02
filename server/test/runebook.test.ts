import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { RUNE } from '../src/world/spellbook.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('runebook');

const MAGERY = SKILL_NAMES.indexOf('Magery');
const RUNEBOOK = 0x22c5,
  RECALL_SCROLL = 0x1f4c,
  BLACK_PEARL = 0x0f7a;

async function library() {
  const s = scene();
  await s.scripts.load(null);
  const mage = s.person(1, 'Mage', 30, 30, { [MAGERY]: 100 });
  const book = s.give(mage, RUNEBOOK);
  const onto = (item: ItemRecord, amount = item.amount): void => {
    lift(s.world, mage, item.serial, amount);
    drop(s.world, mage, mage.holding?.item.serial ?? 0, 0, 0, 0, book.serial);
  };
  const press = (button: number): void => {
    const [serial, open] = [...mage.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, 'no window is open');
    s.answer(mage, serial, open.typeId, button);
  };
  const count = (who: Mobile, graphic: number): number =>
    s.world.items
      .childrenOf(s.world.items.equippedOn(who.serial, 21)?.serial ?? 0)
      .filter((i) => i.itemId === graphic)
      .reduce((sum, i) => sum + i.amount, 0);
  return { s, mage, book, onto, press, count };
}

describe('runebooks', () => {
  test('a marked rune goes in as it was; recall scrolls are charges, up to the most it holds', async () => {
    const { s, mage, book, onto, count } = await library();
    const blank = s.give(mage, RUNE);
    onto(blank);
    assert.ok(s.clilocs(mage).includes(502409), 'an unmarked rune is refused');
    assert.ok(s.world.items.get(blank.serial), 'and kept');
    const rune = s.give(mage, RUNE);
    s.world.items.setData(rune, { mark: { map: 0, x: 20, y: 20, z: 0 }, name: 'the Field' });
    onto(rune);
    const inside = s.world.items.childrenOf(book.serial);
    assert.deepEqual(
      inside.map((i) => [i.itemId, i.data?.mark?.x, i.data?.name]),
      [[RUNE, 20, 'the Field']],
    );
    assert.equal(s.world.items.get(rune.serial), undefined, 'the one dropped is used up');
    onto(s.give(mage, RECALL_SCROLL, 8));
    assert.equal(book.data?.props?.['charges'], 6);
    assert.equal(count(mage, RECALL_SCROLL), 2, 'the rest are kept');
  });

  test('opened, it recalls on a charge with no reagents, and drops a rune back into the pack', async () => {
    const { s, mage, book, onto, press, count } = await library();
    const rune = s.give(mage, RUNE);
    s.world.items.setData(rune, { mark: { map: 0, x: 20, y: 20, z: 0 }, name: 'the Field' });
    onto(rune);
    onto(s.give(mage, RECALL_SCROLL, 2));
    const pearls = count(mage, BLACK_PEARL);
    s.scripts.use(mage, book);
    // Rename is the first button; then for the first rune, Recall on a charge.
    withLuck(0, () => {
      press(2);
      s.clock.advance(3000);
    });
    assert.deepEqual([mage.x, mage.y], [20, 20]);
    assert.equal(book.data?.props?.['charges'], 1);
    assert.equal(count(mage, BLACK_PEARL), pearls, 'no reagents');
    // Before Stygian Abyss it rests seven seconds after a journey.
    s.scripts.use(mage, book);
    assert.equal(s.clilocs(mage).at(-1), 502406, 'This book needs time to recharge.');
    s.clock.advance(4000);
    s.scripts.use(mage, book);
    press(5); // Drop rune
    assert.equal(s.world.items.childrenOf(book.serial).length, 0);
    assert.equal(count(mage, RUNE), 1);
  });
});
