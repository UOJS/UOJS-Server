import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import {
  EJ_ANNIVERSARIES,
  JEWELERS,
  LAMPPOST,
} from '../scripts/game/features/anniversary-gifts/_data-ej.ts';
import type { AnniversaryGifts } from '../scripts/game/features/anniversary-gifts/index.ts';
import type { SeasonalEvents } from '../scripts/game/features/seasonal-events/index.ts';
import { scene, withLuck } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';

/**
 * Endless Journey's 22nd, 23rd and 24th anniversary gifts: their seasons, the
 * bag with its token and card, each token's gifts in a bag of its colour (the
 * 22nd's one time in ten antique), and what the gifts do: turned, lit, played,
 * and the ship relief and the cauldron placed in a house from their deeds and
 * chopped back.
 */

async function world(era: EraKey = 'ej', housed = false) {
  const s = scene();
  if (housed) {
    const terrain = testTerrain();
    s.world.tileData = terrain.data;
    s.world.map(0).tiles = terrain.tiles;
    const { index, data } = buildMultiFiles();
    s.world.multis = MultiData.parse(index, data);
  }
  s.world.setEra(era, { by: 'a test', backup: null });
  if (housed) s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((one) => /anniversar|seasonal|addons/i.test(String(one.where))),
    [],
  );
  const being = (m: Mobile): Being => s.scripts.being(m);
  const gifts = (): AnniversaryGifts =>
    s.world.services.get('anniversary-gifts') as unknown as AnniversaryGifts;
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const pack = (m: Mobile): Thing[] => being(m).pack!.contents();
  const things = (kind: string): Thing[] =>
    [...s.world.items.all()].map((one) => s.scripts.thing(one)).filter((one) => one.kind === kind);
  return { s, being, gifts, service, pack, things };
}

/** A token of a year, given straight to a player, and a gift of it chosen: the bag it comes in. */
function redeem(w: Awaited<ReturnType<typeof world>>, m: Mobile, year: number, key: string) {
  const kind = EJ_ANNIVERSARIES.find((one) => one.year === year)!.token;
  const token = w.being(m).give(kind, 1)!;
  const made = w.gifts().redeem(token, w.being(m), key);
  assert.ok(made, `${key} was made`);
  assert.equal(token.exists, false);
  return made.container!;
}

describe("Endless Journey's 22nd to 24th anniversary gifts", () => {
  test('each is a seasonal event of its season, listed from Endless Journey', async () => {
    const w = await world();
    const listed = w
      .service<SeasonalEvents>('seasonal-events')
      .list()
      .filter(
        (one) =>
          ['22', '23', '24'].includes(one.key.split(':')[1] ?? '') &&
          one.key.startsWith('anniversary-gifts:'),
      );
    assert.deepEqual(
      listed.map((one) => [one.key, one.publish, one.mode, one.season]),
      [
        ['anniversary-gifts:22', 'Publish 106', 'off', { from: [9, 1], days: 79 }],
        ['anniversary-gifts:23', 'Publish 109', 'off', { from: [9, 1], days: 31 }],
        ['anniversary-gifts:24', 'Publish 111', 'off', { from: [9, 22], days: 23 }],
      ],
    );
    const tol = await world('tol');
    assert.equal(
      tol
        .service<SeasonalEvents>('seasonal-events')
        .list()
        .some((one) => /^anniversary-gifts:2[1-4]$/.test(one.key)),
      false,
    );
    assert.equal(tol.gifts().give(tol.being(tol.s.person(1, 'P', 30, 30)), 22), false);
  });

  test("each year's bag holds its token and a card of the year's line", async () => {
    const w = await world();
    const m = w.s.person(1, 'Pat', 30, 30);
    for (const year of EJ_ANNIVERSARIES) {
      assert.equal(w.gifts().give(w.being(m), year.year), true);
      const bag = w
        .pack(m)
        .find((one) => one.data['cliloc'] === { 22: 1159141, 23: 1159511, 24: 1159738 }[year.year]);
      assert.ok(bag, `the ${year.year}th bag`);
      const inside = bag.contents();
      assert.ok(inside.some((one) => one.kind === year.token));
      const card = inside.find((one) => one.kind === 'anniversary card');
      assert.equal(card?.data['line'], year.cardLine);
    }
    assert.ok(w.s.clilocs(m).includes(1159142), 'Happy 22nd Anniversary! ... in your backpack');
    assert.ok(w.s.clilocs(m).includes(1159512));
  });

  test("the 22nd's copper gifts, named, in a bag of 1286; one time in ten antique", async () => {
    const w = await world();
    const m = w.s.person(1, 'Pat', 30, 30);
    const bag = withLuck(0.5, () => redeem(w, m, 22, 'copper portraits'));
    assert.equal(bag.hue, 1286);
    const portraits = bag.contents().filter((one) => one.kind === 'copper portrait');
    assert.equal(portraits.length, 2);
    assert.deepEqual(
      portraits.map((one) => one.graphic).sort(),
      [0xa3e0, 0xa3e3],
      'the two portraits, each its own',
    );
    assert.ok(portraits.every((one) => typeof one.data['giftName'] === 'string'));
    assert.ok(portraits.every((one) => one.data['antique'] !== true));
    const antique = withLuck(0.05, () => redeem(w, m, 22, 'copper wings'));
    const wings = antique.contents().find((one) => one.kind === 'copper wings')!;
    assert.equal(wings.hue, 2951);
    assert.equal(wings.data['antique'], true);
    // Turned between its two looks from its menu, in the pack.
    const menu = w
      .service<{ thingMenu(viewer: Being, thing: Thing): { cliloc: number; run(): void }[] }>(
        'anniversary-gifts-ej',
      )
      .thingMenu(w.being(m), wings);
    assert.deepEqual(
      menu.map((one) => one.cliloc),
      [1151586],
    );
    menu[0]!.run();
    assert.equal(wings.graphic, 0xa3df);
  });

  test("the 23rd's lamppost lit and put out; the tome named; the 24th's opals set by a jeweller, the harp played", async () => {
    const w = await world();
    const m = w.s.person(1, 'Pat', 30, 30);
    const lamp = redeem(w, m, 23, 'silver plated lamppost').contents()[0]!;
    assert.equal(lamp.graphic, LAMPPOST.unlit);
    w.s.scripts.use(m, w.s.world.items.get(lamp.serial)!);
    assert.ok((LAMPPOST.lit as readonly number[]).includes(lamp.graphic));
    w.s.scripts.use(m, w.s.world.items.get(lamp.serial)!);
    assert.equal(lamp.graphic, LAMPPOST.unlit);
    const tome = redeem(w, m, 23, 'silver plated tome').contents()[0]!;
    const line = tome.data['nameLine'] as { cliloc: number; args: string };
    assert.equal(line.cliloc, 1159515);
    assert.match(line.args, /^[A-Za-z]+ of [A-Za-z ]+$/);
    const harp = redeem(w, m, 24, 'opal standing harp').contents()[0]!;
    assert.ok((JEWELERS as readonly number[]).includes(Number(harp.data['jeweler'])));
    w.s.scripts.use(m, w.s.world.items.get(harp.serial)!);
    assert.equal(w.s.scripts.errors.length, 0);
  });

  test('the ship relief and the cauldron are placed in a house from their deeds, and chopped back', async () => {
    const w = await world('ej', true);
    const pat = w.s.person(1, 'Pat', 40, 46);
    const houseDeed = w.being(pat).give('stone-and-plaster house deed', 1)!;
    w.s.scripts.use(pat, w.s.world.items.get(houseDeed.serial)!);
    w.s.pick(pat, { x: 40, y: 44 });
    const floor = (x: number, y: number): number =>
      w.s.scripts.engine.standableZ({ map: 0, x, y }) ?? 0;
    w.s.world.relocate(pat, { x: 40, y: 40, z: floor(40, 40) });
    const being = w.being(pat);

    const deed = being.give('copper ship relief deed', 1)!;
    deed.set('giftName', 'The Ararat');
    w.s.scripts.use(pat, w.s.world.items.get(deed.serial)!);
    const choice = [...pat.gumps].at(-1)!;
    w.s.answer(pat, choice[0], choice[1].typeId, 1); // South
    await new Promise((resolve) => setImmediate(resolve));
    w.s.pick(pat, { x: 40, y: 39 });
    const pieces = w.things('copper ship relief');
    assert.equal(pieces.length, 2, 'two pieces stand');
    assert.deepEqual(pieces.map((one) => one.graphic).sort(), [41953, 41954]);
    assert.ok(pieces.every((one) => one.data['giftName'] === 'The Ararat'));
    assert.equal(deed.exists, false);
    w.service<{ chopped(by: Being, piece: Thing): void }>('anniversary-gifts-ej').chopped(
      being,
      pieces[0]!,
    );
    assert.equal(w.things('copper ship relief').length, 0);
    const back = being.pack!.contents().find((one) => one.kind === 'copper ship relief deed');
    assert.equal(back?.data['giftName'], 'The Ararat');

    const pot = being.give('silver plated bubbling cauldron deed', 1)!;
    const hue = Number(pot.data['cauldronHue']);
    assert.ok(hue >= 18 && hue <= 224);
    w.s.scripts.use(pat, w.s.world.items.get(pot.serial)!);
    w.s.pick(pat, { x: 41, y: 40 });
    const cauldron = w.things('silver plated bubbling cauldron');
    assert.equal(cauldron.length, 2);
    assert.deepEqual(
      cauldron.map((one) => [one.graphic, one.hue]).sort(),
      [
        [0xa5b4, 0],
        [0xa5b5, hue],
      ].sort(),
    );
    w.service<{ chopped(by: Being, piece: Thing): void }>('anniversary-gifts-ej').chopped(
      being,
      cauldron[0]!,
    );
    const again = being
      .pack!.contents()
      .find((one) => one.kind === 'silver plated bubbling cauldron deed');
    assert.equal(again?.data['cauldronHue'], hue);
    assert.equal(again?.hue, hue);
  });
});
