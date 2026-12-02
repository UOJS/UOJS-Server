import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createLogger } from '../src/log.ts';
import type { Being, Recipe, Thing } from '../src/scripting/index.ts';
import { loadContent } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { TIMEPIECE, timepieceLook } from '../scripts/game/features/anniversary-gifts/items.ts';
import { ADDONS } from '../scripts/game/housing/addons.ts';
import type { AnniversaryGifts } from '../scripts/game/features/anniversary-gifts/index.ts';
import type { SeasonalEvents } from '../scripts/game/features/seasonal-events/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump } from '../src/world/interaction.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { MultiData } from '../src/world/multis.ts';
import { scene, withLuck } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';

/**
 * Time of Legends' part 12: the anniversary gifts of its years, the 18th
 * (Publish 90), the 19th (Publish 94) and the 20th (Publish 98.1), each a
 * seasonal event; what their bags and tokens hold; the enchanted timepiece;
 * the 19th's weathered bronze sculptures, a tinker's by recipes 459 to 462;
 * the white leather dye tub and the scroll books.
 */

const real = loadContent(
  join(import.meta.dirname, '..', 'content', 'generated'),
  createLogger('silent'),
);
const DAY = 86_400_000;

async function world(era: EraKey = 'tol') {
  const s = scene();
  s.world.content = { ...s.world.content, crafts: real.crafts };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((one) => /anniversar|seasonal|addons|dyes/i.test(String(one.where))),
    [],
  );
  const being = (m: Mobile): Being => s.scripts.being(m);
  const gifts = (): AnniversaryGifts =>
    s.world.services.get('anniversary-gifts') as unknown as AnniversaryGifts;
  const enter = (m: Mobile): void =>
    s.world.events.emit('player.enter', { serial: m.serial, name: m.name });
  const pack = (m: Mobile): Thing[] => being(m).pack!.contents();
  const bagOf = (m: Mobile, cliloc: number): Thing | undefined =>
    pack(m).find((one) => one.data['cliloc'] === cliloc);
  const person = (serial: number, daysOld = 400): Mobile => {
    const m = s.person(serial, `P${serial}`, 30, 30);
    m.record.createdAt = Date.now() - daysOld * DAY;
    return m;
  };
  return { s, being, gifts, enter, pack, bagOf, person };
}

describe('the anniversary gifts of Time of Legends', () => {
  test('each is a seasonal event, off by default, 1 September for 79 days; none before Time of Legends', async () => {
    const w = await world();
    const listed = (w.s.world.services.get('seasonal-events') as unknown as SeasonalEvents)
      .list()
      .filter((one) => one.key.startsWith('anniversary-gifts:'))
      .filter((one) => Number(one.key.split(':')[1]) >= 18 && Number(one.key.split(':')[1]) <= 20);
    assert.deepEqual(
      listed.map((one) => [one.key, one.publish, one.mode, one.season]),
      [
        ['anniversary-gifts:18', 'Publish 90', 'off', { from: [9, 1], days: 79 }],
        ['anniversary-gifts:19', 'Publish 94', 'off', { from: [9, 1], days: 79 }],
        ['anniversary-gifts:20', 'Publish 98.1', 'off', { from: [9, 1], days: 79 }],
      ],
    );
    const p = w.person(1);
    w.enter(p);
    assert.equal(w.bagOf(p, 1156141), undefined);
    // Before Time of Legends, the 18th is not given even turned on (the earlier years are anniversary-gifts-earlier.test.ts's).
    const hs = await world('hs');
    hs.s.scripts.setSetting('system:anniversary-gifts', 'eighteenth', 'on');
    const h = hs.person(1);
    hs.enter(h);
    assert.equal(hs.bagOf(h, 1156141), undefined);
  });

  test('the 18th: a bag of a vase recipe, the plate, the timepiece and a card, once, to a character thirty days old', async () => {
    const w = await world();
    w.s.scripts.setSetting('system:anniversary-gifts', 'eighteenth', 'on');
    const p = w.person(1);
    withLuck(0.5, () => w.enter(p));
    const bag = w.bagOf(p, 1156141);
    assert.ok(bag, 'the 18th Anniversary Gift Bag');
    assert.equal(bag.hue, 1164);
    assert.ok(w.s.clilocs(p).includes(1156142));
    const inside = bag.contents();
    const scroll = inside.find((one) => one.kind === 'recipe scroll')!;
    assert.ok([701, 702].includes(Number(scroll.data['recipe'])));
    const plate = inside.find((one) => one.kind === 'anniversary plate')!;
    assert.equal(plate.data['cliloc'], 1156149);
    const engraving = Number(plate.data['engraving']);
    assert.ok(engraving >= 1156150 && engraving <= 1156157, String(engraving));
    assert.ok(inside.some((one) => one.kind === 'enchanted timepiece'));
    const card = inside.find((one) => one.kind === 'anniversary card')!;
    assert.deepEqual(card.data['nameLine'], { cliloc: 1156145, args: 'the staff\tP1' });
    assert.equal(card.data['line'], 1156146);
    assert.equal(card.hue, 124);
    assert.ok(w.s.events.some((e) => e.type === 'anniversary-gifts.given'));
    // Once only.
    w.enter(p);
    assert.equal(w.pack(p).filter((one) => one.data['cliloc'] === 1156141).length, 1);
    // One time in a hundred, the plate is of its owner's first adventure.
    const q = w.person(2);
    withLuck(0, () => w.enter(q));
    const own = w
      .bagOf(q, 1156141)!
      .contents()
      .find((one) => one.kind === 'anniversary plate')!;
    assert.equal(own.data['engraving'], "P2's First Adventure in Britannia");
    // Too young, none.
    const young = w.person(3, 10);
    w.enter(young);
    assert.equal(w.bagOf(young, 1156141), undefined);
    assert.equal(
      w
        .gifts()
        .status()
        .gifts.find((one) => one.year === 18)!.given,
      2,
    );
  });

  test('in season it is given from 1 September to 18 November, and not after', async () => {
    const w = await world();
    w.s.scripts.setSetting('system:anniversary-gifts', 'nineteenth', 'in season');
    const now = new Date();
    const inSeason =
      now.getUTCMonth() === 8 ||
      now.getUTCMonth() === 9 ||
      (now.getUTCMonth() === 10 && now.getUTCDate() < 19);
    const listed = (w.s.world.services.get('seasonal-events') as unknown as SeasonalEvents)
      .list()
      .find((one) => one.key === 'anniversary-gifts:19')!;
    assert.equal(listed.running, inSeason);
    w.s.scripts.setSetting('system:anniversary-gifts', 'nineteenthStarts', '01-01');
    w.s.scripts.setSetting('system:anniversary-gifts', 'nineteenthDays', 366);
    const p = w.person(1);
    w.enter(p);
    assert.ok(w.bagOf(p, 1156877), 'given in its (moved) season');
  });

  test('the 19th token: a bronze sculpture recipe or a card', async () => {
    const w = await world();
    const p = w.person(1);
    assert.equal(w.gifts().give(w.being(p), 19), true);
    const bag = w.bagOf(p, 1156877)!;
    const token = bag.contents().find((one) => one.kind === 'nineteenth anniversary gift token')!;
    assert.equal(token.data['cliloc'], 1156887);
    // Used from the bag, not the pack: it must be in the pack.
    token.putIn(w.being(p).pack!);
    const recipe = withLuck(0.5, () => w.gifts().redeem(token, w.being(p), 'sculpture recipe'))!;
    assert.equal(recipe.kind, 'recipe scroll');
    assert.equal(recipe.data['recipe'], 461);
    assert.equal(token.exists, false);
    w.gifts().give(w.being(p), 19);
    const second = w
      .bagOf(p, 1156877)!
      .contents()
      .find((one) => one.kind === 'nineteenth anniversary gift token');
    const again = w
      .pack(p)
      .filter((one) => one.data['cliloc'] === 1156877)
      .flatMap((one) => one.contents())
      .find((one) => one.kind === 'nineteenth anniversary gift token')!;
    void second;
    again.putIn(w.being(p).pack!);
    const card = w.gifts().redeem(again, w.being(p), 'card')!;
    assert.equal(card.kind, 'anniversary card');
    assert.equal(card.data['line'], 1156889);
  });

  test('the 20th token: each of its eleven gifts', async () => {
    const w = await world();
    const p = w.person(1);
    const kinds: Record<string, string> = {
      'confetti cannon': 'confetti cannon',
      'platinum dragon statue': 'platinum dragon statue',
      'codex of virtue': 'codex of virtue deed',
      'ultima banner': 'ultima banner',
      'alacrity book': 'scrolls of alacrity book',
      'transcendence book': 'scrolls of transcendence book',
      'power scroll book': 'power scroll book',
      'display case south': 'small display case south deed',
      'display case east': 'small display case east deed',
      'white leather dye tub': 'white leather dye tub',
      harpsichord: 'harpsichord deed',
    };
    for (const [key, kind] of Object.entries(kinds)) {
      const token = w.being(p).give('twentieth anniversary gift token', 1)!;
      const made = w.gifts().redeem(token, w.being(p), key);
      assert.ok(made, key);
      assert.equal(made.kind, kind, key);
      assert.equal(token.exists, false, key);
    }
    const harpsichord = w.pack(p).find((one) => one.kind === 'harpsichord deed')!;
    assert.ok(
      [1168, 1177, 1195, 1910, 1922, 1933, 2498, 2584, 2541, 2609].includes(harpsichord.hue),
    );
    const tub = w.pack(p).find((one) => one.kind === 'white leather dye tub')!;
    assert.equal(tub.hue, 2498);
    assert.equal(tub.data['cliloc'], 1149900);
    // The confetti cannon fires.
    const cannon = w.pack(p).find((one) => one.kind === 'confetti cannon')!;
    w.s.scripts.use(p, w.s.world.items.get(cannon.serial)!);
    assert.ok(w.s.clilocs(p).includes(1157675));
    // A token's window names its gifts by the client's words.
    const token = w.being(p).give('twentieth anniversary gift token', 1)!;
    w.gifts().useToken(token, w.being(p));
    const layout = w.s.packets(p, 0xb0).at(-1)?.toString('latin1') ?? '';
    assert.ok(layout.includes('1156888') || w.s.packets(p, 0xdd).length > 0, 'the window');
  });

  test('the enchanted timepiece: a sun dial by day, a moon dial by night, the hour when locked down', () => {
    assert.deepEqual(timepieceLook(12, false), { graphic: TIMEPIECE, cliloc: 1123890 });
    assert.deepEqual(timepieceLook(22, false), { graphic: TIMEPIECE, cliloc: 1156199 });
    assert.deepEqual(timepieceLook(3, true), { graphic: 0x9bba + 2, cliloc: 1156199 });
    assert.deepEqual(timepieceLook(15, true), { graphic: 0x9bba + 2, cliloc: 1123890 });
    assert.deepEqual(timepieceLook(0, true), { graphic: 0x9bba + 11, cliloc: 1156199 });
  });

  test('used, the timepiece tells the time as a clock does', async () => {
    const w = await world();
    const p = w.person(1);
    const piece = w.being(p).give('enchanted timepiece', 1)!;
    w.s.scripts.use(p, w.s.world.items.get(piece.serial)!);
    assert.ok(w.s.clilocs(p).includes(1042958));
  });
});

describe("the 19th anniversary's weathered bronze sculptures", () => {
  interface Crafting {
    recipes(trade: string): readonly Recipe[];
  }
  test('a tinker makes them of 200 bronze ingots from recipes 459 to 462, from Time of Legends', async () => {
    const w = await world();
    const crafting = w.s.world.services.get('crafting') as unknown as Crafting;
    const found = crafting
      .recipes('Tinkering')
      .filter((one) => /weathered bronze/.test(one.label))
      .map((one) => [one.label, one.recipe, one.needs.map((n) => [n.label, n.amount])]);
    assert.deepEqual(found.sort(), [
      ['weathered bronze archer deed', 459, [['bronze ingot', 200]]],
      ['weathered bronze fairy sculpture deed', 460, [['bronze ingot', 200]]],
      ['weathered bronze globe sculpture deed', 461, [['bronze ingot', 200]]],
      ['weathered bronze man on abench deed', 462, [['bronze ingot', 200]]],
    ]);
    const hs = await world('hs');
    const before = hs.s.world.services.get('crafting') as unknown as Crafting;
    assert.equal(
      before.recipes('Tinkering').filter((one) => /weathered bronze/.test(one.label)).length,
      0,
    );
    // Each deed places its sculpture.
    for (const deed of [
      'weathered bronze globe sculpture deed',
      'weathered bronze man on abench deed',
      'weathered bronze fairy sculpture deed',
      'weathered bronze archer deed',
    ])
      assert.ok(
        ADDONS.some((one) => one.deed === deed && one.since === 'tol'),
        deed,
      );
  });
});

/** A Time of Legends world with a house on it, centred at 40, 40, owned by the first person. */
async function home() {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra('tol', { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  const owner = s.person(1, 'Owner', 40, 46);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const deed = being(owner).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(owner, s.world.items.get(deed.serial)!);
  s.pick(owner, { x: 40, y: 44 });
  assert.ok([...s.world.houses.values()][0], 'the house stands');
  owner.x = 40;
  owner.y = 41;
  return { s, owner, being };
}

describe('the scroll books', () => {
  test('each takes only its own scrolls, locked down in a house, and gives them back', async () => {
    const { s, owner, being } = await home();
    for (const [kind, scrollKind, hue, words] of [
      ['scrolls of alacrity book', 'scroll of alacrity', 1195, [1154323, 1154326, 1154322]],
      [
        'scrolls of transcendence book',
        'scroll of transcendence',
        0x490,
        [1151677, 1151674, 1151658],
      ],
    ] as const) {
      const book = being(owner).give(kind, 1)!;
      assert.deepEqual([book.data['blessed'], book.hue], [true, hue]);
      const dropOn = (thing: Thing): void => {
        lift(s.world, owner, thing.serial, 1);
        drop(s.world, owner, thing.serial, 0, 0, 0, book.serial);
      };
      book.place({ map: 0, x: 40, y: 40, z: 0 });
      const scroll = being(owner).give(scrollKind, 1)!;
      scroll.set('skill', 'Magery');
      if (scrollKind === 'scroll of transcendence') scroll.set('value', 0.5);
      dropOn(scroll);
      assert.ok(s.clilocs(owner).includes(1151765), 'not locked down');
      book.set('lockedDown', owner.serial);
      const wrong = being(owner).give('power scroll', 1)!;
      wrong.set('skill', 'Magery');
      dropOn(wrong);
      assert.ok(s.clilocs(owner).includes(words[0]));
      assert.equal(wrong.exists, true);
      dropOn(scroll);
      assert.ok(s.clilocs(owner).includes(words[1]));
      assert.equal(scroll.exists, false);
      assert.equal((book.data['scrolls'] as unknown[]).length, 1);
      s.scripts.use(owner, s.world.items.get(book.serial)!);
      const [serial, open] = [...owner.gumps.entries()].at(-1)!;
      answerGump(owner, serial, open.typeId, { button: 1, switches: [], text: new Map() });
      assert.ok(s.clilocs(owner).includes(words[2]));
      assert.equal((book.data['scrolls'] as unknown[]).length, 0);
      const back = being(owner)
        .pack!.contents()
        .find((one) => one.kind === scrollKind)!;
      assert.equal(back.data['skill'], 'Magery');
      if (scrollKind === 'scroll of transcendence') assert.equal(back.data['value'], 0.5);
      back.remove();
      book.remove();
    }
  });
});
