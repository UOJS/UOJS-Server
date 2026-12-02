import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createLogger } from '../src/log.ts';
import type { Being, Thing } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { loadContent } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { RUNE } from '../src/world/spellbook.ts';
import { scene, withLuck } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('tol-runic-atlas');

/**
 * Time of Legends' runic atlas (Publish 91): forty-eight runes and a hundred
 * charges, three pages of sixteen, Recall by spell or charge, Gate Travel
 * from 66 Magery and Sacred Journey; recipe 800. And the runebook's Sacred
 * Journey, from Age of Shadows.
 */

const MAGERY = SKILL_NAMES.indexOf('Magery');
const RECALL_SCROLL = 0x1f4c,
  BLACK_PEARL = 0x0f7a,
  RUNEBOOK = 0x22c5;

async function library(era: EraKey = 'tol', magery = 100) {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const mage = s.person(1, 'Mage', 30, 30, { [MAGERY]: magery });
  const atlas = s.scripts.createItem('runic atlas', {
    kind: 'container',
    parent: s.world.items.equippedOn(mage.serial, 21)!.serial,
    x: 5,
    y: 5,
  })!;
  const onto = (book: ItemRecord, item: ItemRecord, amount = item.amount): void => {
    lift(s.world, mage, item.serial, amount);
    drop(s.world, mage, mage.holding?.item.serial ?? 0, 0, 0, 0, book.serial);
  };
  const rune = (x: number, y: number, name: string): ItemRecord => {
    const one = s.give(mage, RUNE);
    s.world.items.setData(one, { mark: { map: 0, x, y, z: 0 }, name });
    return one;
  };
  const press = (button: number): void => {
    const [serial, open] = [...mage.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, 'no window is open');
    s.answer(mage, serial, open.typeId, button);
  };
  const count = (graphic: number): number =>
    s.world.items
      .childrenOf(s.world.items.equippedOn(mage.serial, 21)!.serial)
      .filter((i) => i.itemId === graphic)
      .reduce((sum, i) => sum + i.amount, 0);
  /** The window's layout as last sent. */
  const layout = (): string =>
    s.packets(mage, 0xb0).at(-1)?.toString('latin1').replaceAll(String.fromCharCode(0), '') ?? '';
  return { s, mage, atlas, onto, rune, press, count, layout };
}

/** The atlas window's buttons: rename (1), sixteen to choose a rune, then these, in order. */
const select = (index: number): number => 2 + index;
const DEFAULT = 18,
  DROP = 19,
  RECALL = 20,
  CHARGE = 21;

describe('the runic atlas', () => {
  test('holds forty-eight marked runes and a hundred charges', async () => {
    const { s, mage, atlas, onto, rune, count } = await library();
    assert.deepEqual([atlas.itemId, atlas.data?.props?.['maxCharges']], [0x9c16, 100]);
    for (let i = 0; i < 48; i++) onto(atlas, rune(20 + i, 20, `rune ${i}`));
    assert.equal(s.world.items.childrenOf(atlas.serial).length, 48);
    onto(atlas, rune(70, 20, 'one too many'));
    assert.equal(s.clilocs(mage).at(-1), 502401, 'This runebook is full.');
    onto(atlas, s.give(mage, RECALL_SCROLL, 120));
    assert.equal(atlas.data?.props?.['charges'], 100);
    assert.equal(count(RECALL_SCROLL), 20, 'the rest are kept');
  });

  test('a rune chosen is recalled to on a charge with no reagents, and said where; dropped, it goes back to the pack', async () => {
    const { s, mage, atlas, onto, rune, press, count } = await library();
    onto(atlas, rune(20, 20, 'the Field'));
    onto(atlas, rune(25, 25, 'the Wood'));
    onto(atlas, s.give(mage, RECALL_SCROLL, 2));
    s.scripts.use(mage, atlas);
    press(select(1));
    assert.equal(atlas.data?.props?.['selected'], 1);
    const pearls = count(BLACK_PEARL);
    withLuck(0, () => {
      press(CHARGE);
      s.clock.advance(3000);
    });
    assert.deepEqual([mage.x, mage.y], [25, 25]);
    assert.equal(atlas.data?.props?.['charges'], 1);
    assert.equal(count(BLACK_PEARL), pearls, 'no reagents');
    s.scripts.use(mage, atlas);
    press(DEFAULT);
    assert.ok(s.clilocs(mage).includes(502417), 'New default location set.');
    press(DROP);
    assert.equal(s.world.items.childrenOf(atlas.serial).length, 1);
    assert.equal(count(RUNE), 1);
  });

  test('Recall by spell, and Gate Travel offered from 66 Magery only', async () => {
    const strong = await library('tol', 100);
    strong.onto(strong.atlas, strong.rune(20, 20, 'the Field'));
    strong.s.scripts.use(strong.mage, strong.atlas);
    assert.ok(strong.layout().includes('1015214'), 'Gate Travel');
    strong.press(select(0));
    withLuck(0, () => {
      strong.press(RECALL);
      strong.s.clock.advance(3000);
    });
    assert.deepEqual([strong.mage.x, strong.mage.y], [20, 20]);
    const weak = await library('tol', 50);
    weak.onto(weak.atlas, weak.rune(20, 20, 'the Field'));
    weak.s.scripts.use(weak.mage, weak.atlas);
    assert.ok(!weak.layout().includes('1015214'), 'no Gate Travel below 66');
    assert.ok(weak.layout().includes('1060502'), 'Sacred Journey always');
  });

  test('three pages of sixteen', async () => {
    const { s, mage, atlas, onto, rune, press, layout } = await library();
    for (let i = 0; i < 20; i++) onto(atlas, rune(20 + i, 20, `rune ${i}`));
    s.scripts.use(mage, atlas);
    assert.ok(layout().includes('rune 15') && !layout().includes('rune 16'));
    // The page's turn is the last button: next, on the first page.
    const buttons = (layout().match(/\{ button /g) ?? []).length;
    press(buttons);
    assert.ok(layout().includes('rune 16') && layout().includes('rune 19'));
    // The second page's first place is the seventeenth rune; chosen, the atlas stays at its page.
    press(select(0));
    assert.equal(atlas.data?.props?.['selected'], 16);
    assert.ok(layout().includes('rune 16') && !layout().includes('rune 15'));
    // Next, then back: the last two buttons from the second page on, back alone on the last.
    press((layout().match(/\{ button /g) ?? []).length - 1);
    assert.ok(layout().includes('Empty') && !layout().includes('rune 19'), 'the third page');
    press((layout().match(/\{ button /g) ?? []).length);
    assert.ok(layout().includes('rune 19'), 'back to the second');
  });

  test('a scribe makes it from recipe 800, from Time of Legends', () => {
    const real = loadContent(
      join(import.meta.dirname, '..', 'content', 'generated'),
      createLogger('silent'),
    );
    const recipe = real.crafts['Inscription']!.recipes.find((one) => one.label === 'runic atlas');
    assert.ok(recipe);
    assert.deepEqual([recipe.since, recipe.recipe, recipe.skill], ['tol', 800, [45, 95]]);
  });
});

describe("the runebook's Sacred Journey", () => {
  test('from Age of Shadows a paladin journeys by a rune in a runebook; not before', async () => {
    for (const [era, offered] of [
      ['aos', true],
      ['lbr', false],
    ] as const) {
      const s = scene();
      s.world.setEra(era, { by: 'a test', backup: null });
      await s.scripts.load(null);
      const mage = s.person(1, 'Mage', 30, 30);
      const book = s.give(mage, RUNEBOOK);
      const one = s.give(mage, RUNE);
      s.world.items.setData(one, { mark: { map: 0, x: 20, y: 20, z: 0 }, name: 'the Field' });
      lift(s.world, mage, one.serial, 1);
      drop(s.world, mage, one.serial, 0, 0, 0, book.serial);
      s.scripts.use(mage, book);
      const layout =
        s.packets(mage, 0xb0).at(-1)?.toString('latin1').replaceAll(String.fromCharCode(0), '') ??
        '';
      assert.equal(layout.includes('Sacred Journey'), offered, era);
      if (!offered) continue;
      // Without a book of chivalry, the spell is not theirs.
      const [serial, open] = [...mage.gumps.entries()].at(-1)!;
      s.answer(mage, serial, open.typeId, 7);
      assert.equal(s.clilocs(mage).at(-1), 500015, 'You do not have that spell!');
    }
  });
});

describe('a runebook locked down, and its rest between journeys', () => {
  /** A stone-and-plaster house at 40, 40 of Pat's, with a book of runes locked down on its floor. */
  async function house(era: EraKey, kind: 'runebook' | 'runic atlas' = 'runebook') {
    const s = scene();
    const terrain = testTerrain();
    s.world.tileData = terrain.data;
    s.world.map(0).tiles = terrain.tiles;
    const { index, data } = buildMultiFiles();
    s.world.multis = MultiData.parse(index, data);
    s.world.setEra(era, { by: 'a test', backup: null });
    s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
    await s.scripts.load(null);
    const pat = s.person(1, 'Pat', 40, 46, { [MAGERY]: 100 });
    const deed = s.scripts.being(pat).give('stone-and-plaster house deed', 1)!;
    s.scripts.use(pat, s.world.items.get(deed.serial)!);
    s.pick(pat, { x: 40, y: 44 });
    const built = [...s.world.houses.values()][0]!;
    const floor = s.scripts.engine.standableZ({ map: 0, x: 40, y: 40 }) ?? 0;
    s.world.relocate(pat, { x: 40, y: 40, z: floor });
    const book = s.scripts.createItem(kind, { kind: 'world', map: 0, x: 41, y: 40, z: floor })!;
    const rune = s.give(pat, RUNE);
    s.world.items.setData(rune, { mark: { map: 0, x: 20, y: 20, z: 0 }, name: 'the Field' });
    lift(s.world, pat, rune.serial, 1);
    drop(s.world, pat, rune.serial, 0, 0, 0, book.serial);
    s.scripts.heard(pat, 'I wish to lock this down');
    s.pick(pat, book);
    assert.equal(s.clilocs(pat).at(-1), 501721, 'Locked down!');
    const visitor = s.person(2, 'Visitor', 41, 41);
    s.world.relocate(visitor, { x: 41, y: 41, z: floor });
    const friend = (m: Mobile): void => {
      const key = `house:${built.serial}`;
      const kept = s.world.scriptData.get('houses')?.get(key) as { friends: number[] };
      s.world.setScriptData('houses', key, { ...kept, friends: [...kept.friends, m.serial] });
    };
    const opened = (m: Mobile): boolean => {
      const before = m.gumps.size;
      s.scripts.use(m, book);
      return m.gumps.size > before || s.clilocs(m).at(-1) !== 502436;
    };
    return { s, pat, visitor, book, friend, opened };
  }

  test("before Age of Shadows a locked-down runebook is for the house's owner, co-owners and friends", async () => {
    const { s, visitor, friend, opened } = await house('lbr');
    assert.equal(opened(visitor), false);
    assert.equal(s.clilocs(visitor).at(-1), 502436, 'That is not accessible.');
    friend(visitor);
    assert.equal(opened(visitor), true, 'a friend may');
  });

  test('from Age of Shadows it is for co-owners at first, and its owner sets another level with Set Access', async () => {
    const { s, pat, visitor, book, friend, opened } = await house('aos');
    friend(visitor);
    assert.equal(opened(visitor), false, 'a friend is not a co-owner');
    const houses = s.world.services.get('houses') as unknown as {
      thingMenu(viewer: Being, thing: Thing): { cliloc: number; run(): void }[];
    };
    assert.deepEqual(houses.thingMenu(s.scripts.being(visitor), s.scripts.thing(book)), []);
    const [entry] = houses.thingMenu(s.scripts.being(pat), s.scripts.thing(book));
    assert.equal(entry?.cliloc, 6203);
    entry!.run();
    const [serial, open] = [...pat.gumps.entries()].at(-1)!;
    // Owner Only, Co-Owners, Friends, Guild Members, Anyone.
    s.answer(pat, serial, open.typeId, 3);
    assert.ok(s.clilocs(pat).includes(1061280), 'New access level set.');
    assert.equal(opened(visitor), true, 'friends now');
  });

  test('locked down, its runes are not dropped out or in, nor is it renamed', async () => {
    const { s, pat, book } = await house('aos');
    s.scripts.use(pat, book);
    const press = (button: number): void => {
      const [serial, open] = [...pat.gumps.entries()].at(-1)!;
      s.answer(pat, serial, open.typeId, button);
    };
    press(1); // Rename book
    assert.equal(s.clilocs(pat).at(-1), 502416);
    s.scripts.use(pat, book);
    press(5); // Drop rune, for the first rune
    assert.equal(s.clilocs(pat).at(-1), 502413);
    assert.equal(s.world.items.childrenOf(book.serial).length, 1);
    const more = s.give(pat, RUNE);
    s.world.items.setData(more, { mark: { map: 0, x: 22, y: 22, z: 0 }, name: 'the Wood' });
    lift(s.world, pat, more.serial, 1);
    drop(s.world, pat, more.serial, 0, 0, 0, book.serial);
    assert.equal(s.clilocs(pat).at(-1), 502413);
    assert.equal(s.world.items.childrenOf(book.serial).length, 1);
  });

  test("a runic atlas locked down is the house's as a runebook is", async () => {
    const { s, visitor, opened } = await house('tol', 'runic atlas');
    assert.equal(opened(visitor), false);
    assert.equal(s.clilocs(visitor).at(-1), 502436);
  });

  test('before Stygian Abyss a runebook travelled by rests seven seconds before it opens again; not from it', async () => {
    for (const [era, rests] of [
      ['ml', true],
      ['sa', false],
    ] as const) {
      const { s, mage, atlas: _atlas, onto, rune } = await library(era);
      const book = s.give(mage, RUNEBOOK);
      onto(book, rune(20, 20, 'the Field'));
      s.scripts.use(mage, book);
      const press = (button: number): void => {
        const [serial, open] = [...mage.gumps.entries()].at(-1)!;
        s.answer(mage, serial, open.typeId, button);
      };
      withLuck(0, () => {
        press(3); // Recall, by the spell
        s.clock.advance(3000);
      });
      assert.deepEqual([mage.x, mage.y], [20, 20], era);
      s.scripts.use(mage, book);
      assert.equal(s.clilocs(mage).at(-1) === 502406, rests, era);
      s.clock.advance(5000);
      const before = mage.gumps.size;
      s.scripts.use(mage, book);
      assert.ok(s.clilocs(mage).at(-1) !== 502406 || mage.gumps.size > before, `${era}: rested`);
    }
  });
});
