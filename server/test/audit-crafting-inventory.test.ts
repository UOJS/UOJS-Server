import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createLogger } from '../src/log.ts';
import type { Being, Recipe, Thing } from '../src/scripting/index.ts';
import { loadContent } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import { containerGump } from '../src/world/item-traits.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * Things the content folder's recipes list that the trades make here: a
 * cartographer's tattered wall maps and a carpenter's academic bookcase, of
 * Mondain's Legacy, and Stygian Abyss's woven baskets.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [CARTOGRAPHY, CARPENTRY, TINKERING] = [
  skill('Cartography'),
  skill('Carpentry'),
  skill('Tinkering'),
];
const [SAW, BOARD, TINKER_TOOLS] = [0x1034, 0x1bd7, 0x1eb8];

const real = loadContent(
  join(import.meta.dirname, '..', 'content', 'generated'),
  createLogger('silent'),
);

interface Crafting {
  recipes(trade: string): readonly Recipe[];
  make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
}

async function world(era: EraKey) {
  const s = scene();
  s.world.content = {
    ...s.world.content,
    crafts: {
      ...s.world.content.crafts,
      Cartography: real.crafts['Cartography']!,
      Carpentry: real.crafts['Carpentry']!,
      Tinkering: real.crafts['Tinkering']!,
    },
  };
  if (era !== 'lbr') s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const crafting = (): Crafting => s.world.services.get('crafting') as unknown as Crafting;
  const thing = (record: ItemRecord): Thing => s.scripts.thing(record);
  const labels = (trade: string): string[] =>
    crafting()
      .recipes(trade)
      .map((one) => one.label);
  const make = (m: Mobile, tool: Thing, trade: string, label: string) => {
    const recipe = crafting()
      .recipes(trade)
      .find((one) => one.label === label);
    assert.ok(recipe, `no recipe for ${label}`);
    const [told, clilocs] = [s.told(m).length, s.clilocs(m).length];
    const before = new Set(
      being(m)
        .pack!.contents()
        .map((one) => one.serial),
    );
    crafting().make(being(m), tool, trade, recipe);
    s.clock.advance(2600);
    return {
      told: s.told(m).slice(told),
      clilocs: s.clilocs(m).slice(clilocs),
      made: being(m)
        .pack!.contents()
        .find((one) => !before.has(one.serial)),
    };
  };
  return { s, being, thing, labels, make };
}

/** Treasure maps of a level in someone's pack, dug up by whoever is given. */
const giveMaps = (me: Being, level: number, count: number, by: Being | undefined): Thing[] =>
  Array.from({ length: count }, () => {
    const map = me.give('treasure map')!;
    map.set('level', level);
    if (by) {
      map.set('completed', true);
      map.set('completedBy', by.name);
      map.set('completer', by.serial);
    }
    return map;
  });
const mapsIn = (me: Being): Thing[] =>
  me.pack!.contents().filter((one) => one.kind === 'treasure map');

describe("the trades' later things, as the recipes list them", () => {
  test("tattered wall maps from Mondain's Legacy, of treasure maps their maker dug up", async () => {
    const early = await world('se');
    assert.ok(!early.labels('Cartography').includes('tattered wall map south'));

    const w = await world('ml');
    for (const label of ['tattered wall map south', 'tattered wall map east'])
      assert.ok(w.labels('Cartography').includes(label), label);
    const recipe = w.s.world.services.get('crafting') as unknown as Crafting;
    const south = recipe.recipes('Cartography').find((r) => r.label === 'tattered wall map south')!;
    assert.deepEqual(south.skill, [90, 150]);
    assert.deepEqual(
      south.needs.map((need) => [need.amount, need.label]),
      [
        [10, 'Level 1 Treasure Maps'],
        [5, 'Level 3 Treasure Maps'],
        [3, 'Level 4 Treasure Maps'],
        [1, 'Level 5 Treasure Maps'],
      ],
    );

    const m = w.s.person(1, 'Mapper', 30, 30, { [CARTOGRAPHY]: 120 });
    const other = w.s.person(2, 'Other', 32, 30, {});
    const me = w.being(m);
    const pen = me.give("mapmaker's pen")!;
    // Maps dug up by another, or never dug up, are none of them: the client's words for the first level lacking.
    giveMaps(me, 1, 10, w.being(other));
    giveMaps(me, 1, 10, undefined);
    giveMaps(me, 3, 5, me);
    giveMaps(me, 4, 3, me);
    giveMaps(me, 5, 1, me);
    assert.deepEqual(w.make(m, pen, 'Cartography', 'tattered wall map south').clilocs, [1073495]); // You need more level 1 treasure maps that have been completed by you.
    assert.equal(mapsIn(me).length, 29, 'nothing is taken');

    // Its own level 1 maps, but a level 4 map short.
    giveMaps(me, 1, 10, me);
    mapsIn(me)
      .find((one) => one.data['level'] === 4)!
      .remove();
    assert.deepEqual(w.make(m, pen, 'Cartography', 'tattered wall map south').clilocs, [1073501]);

    // A failure loses none of the maps.
    giveMaps(me, 4, 1, me);
    const before = mapsIn(me).length;
    const failed = withLuck(0.999, () => w.make(m, pen, 'Cartography', 'tattered wall map east'));
    assert.equal(failed.made, undefined);
    assert.equal(mapsIn(me).length, before);

    // Made: the very maps it takes, and no others.
    const made = withLuck(0, () => w.make(m, pen, 'Cartography', 'tattered wall map south'));
    assert.equal(made.made?.graphic, 0x2d74);
    assert.equal(
      made.made?.data['bounds'],
      undefined,
      'a wall map shows no map of where it was made',
    );
    const left = mapsIn(me);
    assert.equal(left.length, before - 19);
    assert.equal(left.filter((one) => one.data['completer'] === me.serial).length, 0);
    assert.equal(left.length, 20, "another's and undug maps are left");
  });

  test("the academic bookcase from Mondain's Legacy, of boards and the academic books", async () => {
    const early = await world('se');
    assert.ok(!early.labels('Carpentry').includes('academic bookcase'));
    // The small display cases are of a later day still.
    assert.ok(!early.labels('Carpentry').includes('small display case south deed'));

    const w = await world('ml');
    assert.ok(w.labels('Carpentry').includes('academic bookcase'));
    assert.ok(!w.labels('Carpentry').includes('small display case south deed'));
    const m = w.s.person(1, 'Carpenter', 30, 30, { [CARPENTRY]: 100 });
    const me = w.being(m);
    const saw = w.thing(w.s.give(m, SAW));
    w.s.give(m, BOARD, 25);
    assert.match(
      w.make(m, saw, 'Carpentry', 'academic bookcase').told.at(-1)!,
      /^You do not have enough academic books artifact/,
    );
    me.give('academic books artifact');
    const made = withLuck(0, () => w.make(m, saw, 'Carpentry', 'academic bookcase')).made;
    assert.equal(made?.graphic, 0x0a99);
    assert.equal(made?.name, 'academic bookcase');
    // A bookcase's container window, as the other bookcases'.
    assert.equal(containerGump(made!.graphic), containerGump(0x0a9d));
    assert.equal(containerGump(made!.graphic), 0x4d);
    assert.equal(
      me.pack!.contents().some((one) => one.kind === 'academic books artifact'),
      false,
      'the books are taken',
    );
  });

  test('a woven basket is the plain basket, never the artifact of its look', async () => {
    const w = await world('sa');
    const m = w.s.person(1, 'Weaver', 30, 30, { [TINKERING]: 100 });
    const me = w.being(m);
    w.s.scripts.use(m, w.s.world.items.get(me.give('basket weaving book')!.serial)!);
    assert.equal(me.saved['basketWeaving'], true);
    const tools = w.thing(w.s.give(m, TINKER_TOOLS));
    // The eleven woven baskets (the enchanted picnic basket is of Endless Journey), some of a look a stealable artifact has.
    const woven = w.s.world.services.get('crafting') as unknown as Crafting;
    const baskets = woven
      .recipes('Tinkering')
      .filter((one) => one.basketWeaving === true && one.label !== 'softened reeds');
    assert.equal(baskets.length, 11);
    for (const label of ['basket', 'picnic basket', 'square basket'])
      assert.ok(
        baskets.some((one) => one.label === label),
        label,
      );
    // The square basket looks as the sixth basket artifact does.
    assert.equal(w.s.scripts.engine.named('basket 6 artifact')?.graphic, 0x24d5);
    assert.equal(baskets.find((one) => one.label === 'square basket')?.graphic, 0x24d5);
    for (const basket of baskets) {
      me.pack!.add('softened reeds', 3);
      me.pack!.add('shaft', 4);
      const tried = withLuck(0, () => w.make(m, tools, 'Tinkering', basket.label));
      const made = tried.made;
      assert.equal(
        made?.graphic,
        basket.graphic,
        `${basket.label}: ${tried.told} ${tried.clilocs}`,
      );
      assert.equal(made?.kind, undefined, `${basket.label} is no ${made?.kind}`);
      assert.notEqual(made?.data['artifact'], true, basket.label);
    }
  });
});
