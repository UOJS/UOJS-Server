import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createLogger } from '../src/log.ts';
import type { Being, Recipe, Thing } from '../src/scripting/index.ts';
import { loadContent } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { MultiData } from '../src/world/multis.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import type { HolidayGifts } from '../scripts/game/features/holiday-gifts/index.ts';
import type { RecipeBooks } from '../scripts/game/crafting/recipe-books.ts';
import type { SeasonalEvents } from '../scripts/game/features/seasonal-events/index.ts';
import { scene, withLuck } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';

/**
 * The holiday gifts of Time of Legends (2015, 2016, 2017) and Endless Journey
 * (2018, 2019): each a seasonal event, its token, the gift boxes, the gifts
 * themselves, the chocolate nutcrackers and the recipe book.
 */

const real = loadContent(join(import.meta.dirname, '..', 'content'), createLogger('silent'));
const DAY = 86_400_000;
const COOKING = SKILL_NAMES.indexOf('Cooking');

interface Crafting {
  recipes(trade: string): readonly Recipe[];
}

async function world(era: EraKey = 'ej', withHouse = false) {
  const s = scene();
  s.world.content = { ...s.world.content, crafts: real.crafts };
  if (withHouse) {
    const terrain = testTerrain();
    s.world.tileData = terrain.data;
    s.world.map(0).tiles = terrain.tiles;
    const { index, data } = buildMultiFiles();
    s.world.multis = MultiData.parse(index, data);
  }
  s.world.setEra(era, { by: 'a test', backup: null });
  if (withHouse) s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((one) => /holiday|recipe|seasonal|dyes/i.test(String(one.where))),
    [],
  );
  const being = (m: Mobile): Being => s.scripts.being(m);
  const gifts = (): HolidayGifts & {
    thingMenu(v: Being, t: Thing): { cliloc: number; run(): void }[];
  } =>
    s.world.services.get('holiday-gifts') as unknown as HolidayGifts & {
      thingMenu(v: Being, t: Thing): { cliloc: number; run(): void }[];
    };
  const enter = (m: Mobile): void =>
    s.world.events.emit('player.enter', { serial: m.serial, name: m.name });
  const pack = (m: Mobile): Thing[] => being(m).pack!.contents();
  const person = (serial: number, daysOld = 400, x = 30, y = 30): Mobile => {
    const m = s.person(serial, `P${serial}`, x, y, { [COOKING]: 100 });
    m.record.createdAt = Date.now() - daysOld * DAY;
    return m;
  };
  const tokenOf = (m: Mobile, year: number): Thing | undefined =>
    pack(m).find((one) => one.kind === `holiday gift token ${year}`);
  return { s, being, gifts, enter, pack, person, tokenOf };
}

describe('the holiday gifts of Time of Legends and Endless Journey', () => {
  test('each year is a seasonal event of its era, off by default, in its season as it was given', async () => {
    const tol = await world('tol');
    const keys = (w: Awaited<ReturnType<typeof world>>) =>
      (w.s.world.services.get('seasonal-events') as unknown as SeasonalEvents)
        .list()
        .filter((one) => one.key.startsWith('holiday-gifts'))
        .map((one) => [one.key, one.mode, one.season]);
    assert.deepEqual(keys(tol), [
      ['holiday-gifts', 'off', null],
      ['holiday-gifts:2015', 'off', { from: [12, 1], days: 31 }],
      ['holiday-gifts:2016', 'off', { from: [12, 1], days: 31 }],
      ['holiday-gifts:2017', 'off', { from: [12, 1], days: 31 }],
    ]);
    const ej = await world('ej');
    assert.deepEqual(keys(ej).slice(4), [
      ['holiday-gifts:2018', 'off', { from: [12, 4], days: 32 }],
      ['holiday-gifts:2019', 'off', { from: [12, 3], days: 32 }],
    ]);
    // Endless Journey's are not given before it, even turned on.
    tol.s.scripts.setSetting('system:holiday-gifts', 'gift2018', 'on');
    const p = tol.person(1);
    tol.enter(p);
    assert.equal(tol.tokenOf(p, 2018), undefined);
  });

  test('a token, once, in the pack, to a character thirty days old while it is given', async () => {
    const w = await world();
    const p = w.person(1);
    w.enter(p);
    assert.equal(w.tokenOf(p, 2018), undefined, 'not while off');
    w.s.scripts.setSetting('system:holiday-gifts', 'gift2018', 'on');
    const young = w.person(2, 5);
    w.enter(young);
    assert.equal(w.tokenOf(young, 2018), undefined, 'too young');
    w.enter(p);
    const token = w.tokenOf(p, 2018)!;
    assert.ok(token);
    assert.deepEqual([token.graphic, token.hue, token.data['blessed']], [0xa094, 1371, true]);
    assert.ok(w.s.clilocs(p).includes(1062835));
    w.enter(p);
    assert.equal(w.pack(p).filter((one) => one.kind === 'holiday gift token 2018').length, 1);
    assert.ok(w.s.events.some((e) => e.type === 'holiday-gift.given' && e.data['year'] === 2018));
    // In season: the setting's own season, today in it.
    w.s.scripts.setSetting('system:holiday-gifts', 'gift2019', 'in season');
    const today = new Date();
    const day = `${String(today.getUTCMonth() + 1).padStart(2, '0')}-${String(today.getUTCDate()).padStart(2, '0')}`;
    w.s.scripts.setSetting('system:holiday-gifts', 'gift2019Starts', day);
    w.enter(p);
    assert.ok(w.tokenOf(p, 2019));
    // Staff may give one.
    assert.equal(w.gifts().give(w.being(young), 2017), true);
    assert.ok(w.tokenOf(young, 2017));
  });

  test("2018's: a gift box of the gift, a gingerbread cookie, a poinsettia and the Town Cryer's special edition", async () => {
    const w = await world();
    const p = w.person(1);
    w.gifts().give(w.being(p), 2018);
    const token = w.tokenOf(p, 2018)!;
    const box = withLuck(0.5, () => w.gifts().redeem(token, w.being(p), 'wreath'))!;
    assert.ok(box);
    assert.equal(token.exists, false);
    assert.ok([0x46a2, 0x46a3, 0x46a4, 0x46a5, 0x46a6, 0x46a7].includes(box.graphic));
    assert.equal(box.data['cliloc'], 1156382);
    const kinds = box
      .contents()
      .map((one) => one.kind ?? one.graphic)
      .sort();
    assert.deepEqual(kinds, [
      0x2331,
      'ginger bread cookie',
      'holiday wreath',
      'town cryer special edition',
    ]);
    const wreath = box.contents().find((one) => one.kind === 'holiday wreath')!;
    const where = Number(wreath.data['engraved']);
    assert.ok(where >= 1114138 && where <= 1114150);
    assert.deepEqual(w.gifts().tooltip(wreath), [{ cliloc: 1158828, args: `#${where}` }]);
    assert.ok(w.s.clilocs(p).includes(1062306));
    assert.ok(
      w.s.events.some((e) => e.type === 'holiday-gift.redeemed' && e.data['gift'] === 'wreath'),
    );
    // The rare box, in a rare colour.
    w.gifts().give(w.being(w.person(2)), 2018);
    const q = w.s.world.mobiles.get(2)!;
    const rare = withLuck(0, () => w.gifts().redeem(w.tokenOf(q, 2018)!, w.being(q), 'sign'))!;
    assert.ok([0x232a, 0x232b].includes(rare.graphic));
    assert.ok([0x438, 0x424, 0x433, 0x445, 0x42b, 0x448].includes(rare.hue));
    // The sign shows its greeting.
    const sign = rare.contents().find((one) => one.kind === 'candlelit holiday sign')!;
    sign.place({ map: 0, x: 30, y: 31, z: 0 });
    w.gifts().useSign(sign, w.being(q));
    const [, open] = [...q.gumps.entries()].at(-1)!;
    assert.ok(open);
  });

  test("2019's: wall art that lights, a dove cage that coos, and a jolly holiday tree's deed", async () => {
    const w = await world();
    const p = w.person(1);
    for (const key of ['wall art', 'dove cage', 'jolly holiday tree']) {
      w.gifts().give(w.being(p), 2019);
      p.record.props = { ...p.record.props, holidayGift2019: undefined };
      const box = withLuck(0.5, () => w.gifts().redeem(w.tokenOf(p, 2019)!, w.being(p), key))!;
      assert.ok(box, key);
      assert.ok(
        box.contents().some((one) => one.graphic === 0x2331),
        'a poinsettia',
      );
    }
    const all = w.pack(p).flatMap((one) => one.contents());
    const art = all.find((one) => one.kind === 'holiday wall art')!;
    assert.equal(art.graphic, 0xa4b7, 'the second design, by the dice');
    w.gifts().toggleLight(art, w.being(p));
    assert.equal(art.graphic, 0xa4b8, 'lit');
    w.gifts().toggleLight(art, w.being(p));
    assert.equal(art.graphic, 0xa4b7);
    assert.equal(w.gifts().tooltip(art)[0]?.cliloc, 1159260);
    const cage = all.find((one) => one.kind === 'dove cage')!;
    assert.equal(w.gifts().tooltip(cage)[0]?.cliloc, 1159261);
    const deed = all.find((one) => one.kind === 'jolly holiday tree deed')!;
    assert.equal(w.gifts().tooltip(deed)[0]?.cliloc, 1159271);
  });

  test("Time of Legends': the tile boxes, the 2017 gifts, and the nutcracker that is made, unwrapped and found holding a card", async () => {
    const w = await world('tol');
    const p = w.person(1);
    w.gifts().give(w.being(p), 2016);
    const box = withLuck(0.5, () =>
      w.gifts().redeem(w.tokenOf(p, 2016)!, w.being(p), 'snow tiles'),
    )!;
    const tiles = box.contents().find((one) => one.kind === 'box of snow tiles')!;
    assert.equal(tiles.contents().length, 3);
    assert.ok(tiles.contents().every((one) => one.kind === 'holiday snow tile'));
    w.gifts().give(w.being(p), 2017);
    const garlandBox = withLuck(0.5, () =>
      w.gifts().redeem(w.tokenOf(p, 2017)!, w.being(p), 'firefly garland'),
    )!;
    const garland = garlandBox.contents().find((one) => one.kind === 'firefly garland')!;
    w.gifts().toggleLight(garland, w.being(p));
    assert.equal(garland.graphic, 0x9ffb);
    assert.equal(w.gifts().tooltip(garland)[0]?.cliloc, 1157970);
    // The jewelry box must be locked down, and holds jewellery alone.
    const jewels = w.being(p).give('jewelry box', 1)!;
    w.gifts().useJewelryBox(jewels, w.being(p));
    assert.ok(w.s.clilocs(p).includes(1157727));
    assert.equal(jewels.data['weightReduction'], 70);
    // 2015's nutcracker recipe teaches one of the three.
    w.gifts().give(w.being(p), 2015);
    const recipeBox = withLuck(0.5, () =>
      w.gifts().redeem(w.tokenOf(p, 2015)!, w.being(p), 'nutcracker recipe'),
    )!;
    const scroll = recipeBox.contents().find((one) => one.kind === 'recipe scroll')!;
    assert.ok([600, 601, 602].includes(Number(scroll.data['recipe'])));
    const crafting = w.s.world.services.get('crafting') as unknown as Crafting;
    const dark = crafting
      .recipes('Cooking')
      .find((one) => one.label === 'dark chocolate nutcracker')!;
    assert.ok(dark, 'the dark chocolate nutcracker is a recipe of its own');
    assert.deepEqual(
      dark.needs.map((one) => [one.label, one.amount]),
      [
        ['sweet cocoa butter', 1],
        ['gold foil', 1],
        ['cocoa liquor', 1],
      ],
    );
    assert.equal(dark.recipe, 600);
    assert.equal(
      crafting.recipes('Cooking').some((one) => one.label === 'chocolate nutcracker'),
      false,
    );
    const nut = w.being(p).give('milk chocolate nutcracker', 1)!;
    assert.equal(nut.data['cliloc'], 1156388);
    withLuck(0, () => {
      w.gifts().useNutcracker(nut, w.being(p));
      w.s.clock.advance(1100);
    });
    for (let i = 0; i < 20 && nut.data['wrapped'] !== false; i++) w.s.clock.advance(100);
    assert.equal(nut.data['wrapped'], false);
    assert.deepEqual([nut.graphic, nut.hue, nut.data['cliloc']], [0x9c12, 0x461, 1156391]);
    assert.ok(w.s.clilocs(p).includes(1156439));
    assert.ok(w.pack(p).some((one) => one.kind === 'card of semidar'));
  });

  test('the recipe book keeps scrolls by number, gives them back, prices them, and names its count', async () => {
    const w = await world();
    const p = w.person(1);
    const books = w.s.world.services.get('recipe-books') as unknown as RecipeBooks;
    const book = w.being(p).give('recipe book', 1)!;
    assert.equal(book.data['blessed'], true);
    const scroll = w.being(p).give('recipe scroll', 1)!;
    scroll.set('recipe', 600);
    const dropOn = (thing: Thing): void => {
      lift(w.s.world, p, thing.serial, 1);
      drop(w.s.world, p, thing.serial, 0, 0, 0, book.serial);
    };
    dropOn(scroll);
    assert.ok(w.s.clilocs(p).includes(1158826));
    assert.equal(scroll.exists, false);
    assert.deepEqual(books.countsOf(book), { '600': 1 });
    assert.deepEqual(books.tooltip(book), [{ cliloc: 1158849, args: '1' }]);
    // Anything else is refused.
    const other = w.being(p).give('ginger bread cookie', 1)!;
    dropOn(other);
    assert.ok(w.s.clilocs(p).includes(1158825));
    assert.equal(other.exists, true);
    const back = books.takeOut(book, w.being(p), 600)!;
    assert.equal(back.data['recipe'], 600);
    assert.ok(w.s.clilocs(p).includes(1158820));
    assert.equal(books.takeOut(book, w.being(p), 600), undefined);
    assert.ok(w.s.clilocs(p).includes(1158821));
    // Opened, it lists the era's scrolls.
    w.s.scripts.use(p, w.s.world.items.get(book.serial)!);
    const [serial, open] = [...p.gumps.entries()].at(-1)!;
    // Its first button, Set Filter, opens the filter; its first choice, a trade, keeps it on the book.
    w.s.answer(p, serial, open.typeId, 1);
    const [filterSerial, filter] = [...p.gumps.entries()].at(-1)!;
    assert.notEqual(filterSerial, serial);
    w.s.answer(p, filterSerial, filter.typeId, 2);
    assert.deepEqual(book.data['filter'], { skill: 1, expansion: 0, amount: 0 });
  });

  test('in a house: the sign changes its greeting and lights, and the jolly tree stands, is dyed and is chopped back to its deed', async () => {
    const w = await world('ej', true);
    const { s } = w;
    const owner = w.person(1, 400, 40, 46);
    const deed = w.being(owner).give('stone-and-plaster house deed', 1)!;
    s.scripts.use(owner, s.world.items.get(deed.serial)!);
    s.pick(owner, { x: 40, y: 44 });
    assert.ok([...s.world.houses.values()][0], 'the house stands');
    owner.x = 40;
    owner.y = 41;
    const sign = w.being(owner).give('candlelit holiday sign', 1)!;
    sign.place({ map: 0, x: 41, y: 41, z: 0 });
    assert.deepEqual(w.gifts().thingMenu(w.being(owner), sign), [], 'not locked down');
    sign.set('lockedDown', owner.serial);
    const menu = w.gifts().thingMenu(w.being(owner), sign);
    assert.deepEqual(
      menu.map((one) => one.cliloc),
      [1158829, 1155742],
    );
    menu[0]!.run();
    assert.equal(sign.data['greeting'], 1);
    assert.ok(s.clilocs(owner).includes(1158830));
    menu[1]!.run();
    assert.equal(sign.graphic, 0xa131, 'lit');
    const tree = withLuck(0.5, () => w.being(owner).give('jolly holiday tree deed', 1))!;
    const pirate = String(tree.data['engraved']);
    s.scripts.use(owner, s.world.items.get(tree.serial)!);
    s.pick(owner, { x: 40, y: 40 });
    const placed = [...s.world.items.all()].find(
      (one) => one.itemId === 0xa4d0 && one.place.kind === 'world',
    );
    assert.ok(placed, 'the tree stands');
    const standing = s.scripts.thing(placed);
    assert.equal(standing.data['engraved'], pirate);
    assert.equal(w.gifts().dyePlaced(standing, w.being(owner), 0x21, 'tub'), true);
    assert.equal(standing.hue, 0x21);
    w.gifts().chopped(w.being(owner), standing);
    const again = w.pack(owner).find((one) => one.kind === 'jolly holiday tree deed')!;
    assert.ok(again, 'the deed is back');
    assert.equal(again.data['engraved'], pirate);
    assert.equal(again.hue, 0x21);

    // A jewelry box secured in the house: ADD JEWELRY takes what is targeted in the pack, a ring at a time
    // or every jewel of a bag, until the cursor is put away.
    // The test's client data knows no jewellery: a ring, a necklace and a bracelet are worn where the game's are.
    const traits = s.world.traits.bind(s.world);
    const worn: Record<number, number> = { 0x108a: 8, 0x1088: 10, 0x1086: 14 };
    s.world.traits = (id) => (worn[id] ? { ...traits(id), layer: worn[id] } : traits(id));
    const box = w.being(owner).give('jewelry box', 1)!;
    box.place({ map: 0, x: 41, y: 40, z: 0 });
    assert.deepEqual(w.gifts().thingMenu(w.being(owner), box), [], 'not secured');
    box.set('lockedDown', owner.serial);
    // ADD JEWELRY is the box's window's (button 3), no longer its menu's.
    assert.deepEqual(w.gifts().thingMenu(w.being(owner), box), []);
    const add = [
      {
        run: () => {
          w.gifts().useJewelryBox(box, w.being(owner));
          const [serial, open] = [...owner.gumps.entries()].at(-1)!;
          s.answer(owner, serial, open.typeId, 3);
        },
      },
    ];
    add[0]!.run();
    assert.ok(s.clilocs(owner).includes(1157725), 'Target rings, bracelets...');
    const ring = s.give(owner, 0x108a);
    s.pick(owner, ring);
    assert.equal(box.contents().length, 1, 'the ring is in');
    assert.ok(owner.targetRequest, 'and the cursor comes back for the next');
    const bag = w.being(owner).pack!.add(0x0e75, 1, { apart: true })!;
    bag.add(0x1088, 1, { apart: true });
    bag.add(0x1086, 1, { apart: true });
    const apple = bag.add(0x09d0, 1, { apart: true })!;
    s.pick(owner, s.world.items.get(bag.serial)!);
    assert.equal(box.contents().length, 3, 'the necklace and the bracelet from the bag');
    assert.deepEqual(
      bag.contents().map((one) => one.serial),
      [apple.serial],
      'the apple stays',
    );
    const loose = s.give(owner, 0x09d0);
    add[0]!.run();
    s.pick(owner, loose);
    assert.ok(s.clilocs(owner).includes(1157724), 'not a jewel');
  });
});
