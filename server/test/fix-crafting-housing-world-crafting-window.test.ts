import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { CraftTrade } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';

/**
 * The trades' window as the game's own: one window of CATEGORIES, SELECTIONS
 * and NOTICES with the game's button numbers, the window of one thing with its
 * Exceptional Chance, LAST TEN kept with the character through a restart, and
 * DO NOT COLOR from Age of Shadows.
 */

const SMITHING = SKILL_NAMES.indexOf('Blacksmithy');
const [KATANA, TONGS, ANVIL, FORGE, INGOTS] = [0x13ff, 0x0fbb, 0x0faf, 0x0fb1, 0x1bf2];
const GOLDEN_HUE = 0x8a5;

/** The game's button numbers: one for each kind of button and its place in a list. */
const gid = (type: number, index: number): number => 1 + type + index * 7;
const [LAST_TEN, MAKE_LAST, DO_NOT_COLOR, CHOOSE_METAL] = [
  gid(6, 3),
  gid(6, 2),
  gid(6, 4),
  gid(6, 0),
];

const CRAFTS: Record<string, CraftTrade> = {
  Blacksmithy: {
    skill: SMITHING,
    chanceAtMin: 0,
    recipes: [
      {
        label: 'katana',
        graphic: KATANA,
        group: 'Bladed',
        skill: [44.1, 94.1],
        needs: [{ label: 'iron ingot', graphics: [INGOTS], amount: 8 }],
      },
    ],
  },
};

async function smithy(era: EraKey, from?: Scene) {
  const s = from ?? scene();
  // The test's trade is the content's, read again as a restarted server reads it.
  s.world.content = {
    ...s.world.content,
    crafts: { ...s.world.content.crafts, ...CRAFTS },
  } as typeof s.world.content;
  if (!from && era !== 'lbr') s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  /** The last window's layout, as it went to the client. */
  const layout = (who: Mobile): string =>
    (s.packets(who, 0xb0).at(-1)?.toString('latin1') ?? '').replace(/\0/g, '');
  const buttons = (who: Mobile): number[] =>
    [...layout(who).matchAll(/\{ button \d+ \d+ \d+ \d+ 1 0 (\d+) \}/g)].map((m) => Number(m[1]));
  const press = (who: Mobile, button: number): void => {
    const [serial, open] = [...who.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, 'no window is open');
    s.answer(who, serial, open.typeId, button);
  };
  const katanas = (who: Mobile): ItemRecord[] =>
    s.world.items
      .childrenOf(s.world.items.equippedOn(who.serial, 21)!.serial)
      .filter((item) => item.itemId === KATANA);
  return { s, layout, buttons, press, katanas };
}

function smith(s: Scene): { smith: Mobile; tongs: ItemRecord } {
  s.world.items.create(ANVIL, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
  s.world.items.create(FORGE, { kind: 'world', map: 0, x: 30, y: 32, z: 0 });
  const one = s.person(1, 'Hob', 30, 30, { [SMITHING]: 100 });
  const tongs = s.give(one, TONGS);
  s.give(one, INGOTS, 80);
  return { smith: one, tongs };
}

describe("the trades' window", () => {
  test("is the game's: CATEGORIES, SELECTIONS, NOTICES and EXIT, by the game's button numbers, and a thing's window with its Exceptional Chance", async () => {
    const { s, layout, buttons, press, katanas } = await smithy('lbr');
    const { smith: hob, tongs } = smith(s);
    assert.equal(s.scripts.use(hob, tongs), true);
    const first = layout(hob);
    assert.match(first, /resizepic 0 0 5054 530 497/);
    for (const cliloc of [1044002, 1044010, 1044011, 1044012, 1011441, 1044014, 1044013, 1044259])
      assert.match(first, new RegExp(` ${cliloc} `), `the window says ${cliloc}`);
    // EXIT is 0, the metal 7, MAKE LAST 21, LAST TEN 28, the first group 1; mending 42, smelting 14.
    assert.deepEqual(
      [0, CHOOSE_METAL, MAKE_LAST, LAST_TEN, gid(0, 0), gid(6, 5), gid(6, 1)].map((id) =>
        buttons(hob).includes(id),
      ),
      [true, true, true, true, true, true, true],
    );
    // The first group: its first thing made by 2, shown by 3.
    press(hob, gid(0, 0));
    assert.deepEqual(
      [gid(1, 0), gid(2, 0)].map((id) => buttons(hob).includes(id)),
      [true, true],
    );
    assert.match(layout(hob), /katana/);
    press(hob, gid(2, 0));
    // The thing's own window: its success and exceptional chances, and MAKE NOW; BACK is 0.
    const item = layout(hob);
    assert.match(item, /resizepic 0 0 5054 530 417/);
    for (const cliloc of [1044057, 1044058, 1044151])
      assert.match(item, new RegExp(` ${cliloc} `), `the thing's window says ${cliloc}`);
    press(hob, 0);
    assert.match(layout(hob), / 1044010 /, 'BACK is the trade again');
    press(hob, gid(1, 0));
    withLuck(0.99, () => s.clock.advance(2600));
    assert.equal(katanas(hob).length, 1);
    // The window again, with what came of it under NOTICES.
    assert.match(layout(hob), / 1044154 /, 'You create the item.');
    // MAKE LAST.
    press(hob, MAKE_LAST);
    withLuck(0.99, () => s.clock.advance(2600));
    assert.equal(katanas(hob).length, 2);
  });

  test('LAST TEN lists what was made, latest first, and is kept with the character through a restart', async () => {
    const { s, layout, press } = await smithy('lbr');
    const { smith: hob, tongs } = smith(s);
    s.scripts.use(hob, tongs);
    press(hob, LAST_TEN);
    assert.match(layout(hob), / 1044165 /, "You haven't made anything yet.");
    press(hob, gid(0, 0));
    press(hob, gid(1, 0));
    withLuck(0.99, () => s.clock.advance(2600));
    const again = s.restart();
    const back = await smithy('lbr', again);
    const hob2 = again.enter(hob.serial);
    const tongs2 = again.world.items.get(tongs.serial)!;
    again.world.items.create(ANVIL, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    again.world.items.create(FORGE, { kind: 'world', map: 0, x: 30, y: 32, z: 0 });
    again.scripts.use(hob2, tongs2);
    back.press(hob2, LAST_TEN);
    assert.match(back.layout(hob2), /katana/);
    assert.doesNotMatch(back.layout(hob2), / 1044165 /);
    // Made again from the list: its first make button, 4.
    assert.ok(back.buttons(hob2).includes(gid(3, 0)));
    back.press(hob2, gid(3, 0));
    withLuck(0.99, () => again.clock.advance(2600));
    assert.equal(back.katanas(hob2).length, 2);
  });

  test('DO NOT COLOR, from Age of Shadows: what is made keeps its own colour, chosen with the metal', async () => {
    const before = await smithy('lbr');
    const old = smith(before.s);
    before.s.scripts.use(old.smith, old.tongs);
    before.press(old.smith, CHOOSE_METAL);
    assert.doesNotMatch(
      before.layout(old.smith),
      / 1061591 /,
      'no DO NOT COLOR before Age of Shadows',
    );
    assert.ok(!before.buttons(old.smith).includes(DO_NOT_COLOR));

    const { s, layout, buttons, press, katanas } = await smithy('aos');
    const { smith: hob } = smith(s);
    const tongs = s.give(hob, TONGS);
    s.scripts.being(hob).pack!.add('golden ingots', 40);
    s.scripts.use(hob, tongs);
    press(hob, CHOOSE_METAL);
    assert.match(layout(hob), / 1061591 /, 'DO NOT COLOR');
    assert.ok(buttons(hob).includes(DO_NOT_COLOR));
    // Golden is the sixth metal: the plain iron, dull copper, shadow, copper, bronze, then golden.
    press(hob, gid(5, 5));
    press(hob, gid(0, 0));
    press(hob, gid(1, 0));
    withLuck(0.99, () => s.clock.advance(2600));
    assert.deepEqual(
      katanas(hob).map((one) => one.hue),
      [GOLDEN_HUE],
    );
    press(hob, CHOOSE_METAL);
    press(hob, DO_NOT_COLOR);
    assert.match(layout(hob), / 1061590 /, 'USE MATERIAL COLOR, while it is chosen');
    press(hob, 0);
    s.scripts.use(hob, tongs);
    press(hob, gid(1, 0));
    withLuck(0.99, () => s.clock.advance(2600));
    const made = katanas(hob);
    assert.deepEqual(
      made.map((one) => one.hue),
      [GOLDEN_HUE, 0],
    );
    assert.equal(s.scripts.thing(made[1]!).data['material'], 'golden', 'still of golden metal');
  });
});
