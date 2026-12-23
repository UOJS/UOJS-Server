import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing, TooltipLine } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump, answerPrompt } from '../src/world/interaction.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { scene, withLuck } from './support/scene.ts';
import { buildMultiFiles } from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('hs-vendor-search');

const GOLD = 0x0eed,
  DAGGER = 0x0f52,
  RING = 0x108a,
  BAG = 0x0e76;
/** The client's numbers for the search's windows (a script's canvas kind is 0x5000 more). */
const SEARCH = 0x53ec,
  RESULTS = 0x53ed,
  CONFIRM = 0x53ee;

interface Result {
  vendor: { serial: number; name: string; shop: string; map: number };
  item: { serial: number; name: string };
  price: number;
  inContainer: boolean;
  facet: string;
}
interface Search {
  search(criteria: {
    name?: string;
    minPrice?: number;
    maxPrice?: number;
    sort?: 'low' | 'high';
    details?: { key: string; value?: number }[];
  }): Result[];
  criteria(): { key: string }[];
  canSearch(who: Being): boolean;
  open(who: Being): void;
  status(): {
    open: boolean;
    vendors: number;
    goods: number;
    maps: { serial: number; holder: number | null; forSale: boolean; returnTo: unknown }[];
  };
  menu(viewer: Being, target: Being): { cliloc: number; run(): void }[];
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; enabled?: boolean; run(): void }[];
  tooltip(map: Thing): TooltipLine[];
}

interface Gump {
  serial: number;
  typeId: number;
  layout: string;
}
function readGump(packet: Buffer): Gump {
  const serial = packet.readUInt32BE(3);
  const typeId = packet.readUInt32BE(7);
  const length = packet.readUInt16BE(19);
  return { serial, typeId, layout: packet.subarray(21, 21 + length).toString('latin1') };
}

/** A High Seas world with a public house of the shopkeeper's, a vendor in it with goods priced, and a shopper. */
async function market(era: 'hs' | 'sa' | 'ej' = 'hs') {
  const s = scene();
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  // Every character on an account of its own name, all of them Endless Journey accounts once made so (`makeEndless`).
  let kind: 'full' | 'endless' = 'full';
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      accountOf: (serial) => s.world.characters.get(serial)?.name.toLowerCase(),
      accountKind: () => kind,
    },
  });
  await s.scripts.load(null);
  // Only what this concerns: other scripts are written alongside.
  assert.deepEqual(
    s.scripts.errors.filter((one) => /vendor|map/i.test(one.where)),
    [],
  );
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (graphic: number) =>
    graphic === GOLD
      ? { layer: 0, container: false, stackable: true }
      : graphic === BAG
        ? { layer: 0, container: true, stackable: false }
        : graphic === RING
          ? { layer: 8, container: false, stackable: false }
          : graphic === DAGGER
            ? { layer: 1, container: false, stackable: false }
            : traits(graphic);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const vs = s.world.services.get('vendor-search') as unknown as Search;
  const type = (who: Mobile, text?: string): void => {
    const asked = who.promptRequest;
    assert.ok(asked, `${who.name} has not been asked to type anything`);
    answerPrompt(who, who.serial, asked.id, text !== undefined, text ?? '');
  };
  const hand = (from: Mobile, thing: ItemRecord, to: Mobile): void => {
    assert.equal(lift(s.world, from, thing.serial, thing.amount), undefined);
    drop(s.world, from, thing.serial, 0, 0, 0, to.serial);
  };
  const keeper = s.person(1, 'Keeper', 40, 46);
  const deed = being(keeper).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(keeper, s.world.items.get(deed.serial)!);
  s.pick(keeper, { x: 40, y: 44 });
  const house = [...s.world.houses.values()][0]!;
  const kept = s.world.scriptData.get('houses')?.get(`house:${house.serial}`) as Record<
    string,
    unknown
  >;
  s.world.setScriptData('houses', `house:${house.serial}`, { ...kept, public: true });
  s.world.relocate(keeper, { x: 40, y: 40, z: 0 });
  const contract = being(keeper).give('contract of employment')!;
  // The vendor's name is a roll: pinned, so its windows are the same each run.
  withLuck(0, () => s.scripts.use(keeper, s.world.items.get(contract.serial)!));
  const vendor = s.scripts.engine.creatures().find((one) => one.kind === 'playervendor')!;
  assert.ok(vendor, 'the vendor stands');
  const vendorMobile = s.world.mobiles.get(vendor.serial)!;
  /** Hands the vendor a thing and prices it. */
  const sell = (thing: Thing, price: string): Thing => {
    hand(keeper, s.world.items.get(thing.serial)!, vendorMobile);
    type(keeper, price);
    return thing;
  };
  // The goods: a dagger of Hit Lightning 30 and Fencing +10, a ring of luck 80, a bag sold whole with a ring in it, a dagger not for sale in a bag.
  const dagger = being(keeper).give('dagger')!;
  dagger.set('properties', { hitLightning: 30, luck: 20 });
  dagger.set('skillBonuses', { Fencing: 10 });
  const ring = being(keeper).give(RING)!;
  ring.rename('a fine ring of fortune');
  ring.set('properties', { luck: 80 });
  return {
    s,
    vs,
    being,
    keeper,
    house,
    vendor,
    vendorMobile,
    sell,
    dagger,
    ring,
    type,
    makeEndless: (): void => void (kind = 'endless'),
  };
}

/** The last window of a kind someone was sent, if it is still open. */
function gumpOf(s: ReturnType<typeof scene>, who: Mobile, kind: number): Gump | undefined {
  const found = s
    .packets(who, 0xb0)
    .map(readGump)
    .filter((gump) => gump.typeId === kind)
    .at(-1);
  return found && who.gumps.has(found.serial) ? found : undefined;
}
const idAt = (gump: Gump, at: string): number => {
  const found = new RegExp(`\\{ button ${at} \\d+ \\d+ 1 0 (\\d+) \\}`).exec(gump.layout);
  assert.ok(found, `a button at ${at}`);
  return Number(found[1]);
};
function press(
  s: ReturnType<typeof scene>,
  who: Mobile,
  kind: number,
  at: string,
  text: Record<number, string> = {},
): void {
  const gump = gumpOf(s, who, kind);
  assert.ok(gump, `a window of kind ${kind.toString(16)} is open`);
  answerGump(who, gump.serial, kind, {
    button: idAt(gump, at),
    switches: [],
    text: new Map(Object.entries(text).map(([key, value]) => [Number(key), value])),
  });
}

describe('vendor search (High Seas, Publish 85.4 and 86)', () => {
  test("Search Vendors is on a living player's own menu from High Seas, and works only somewhere safe", async () => {
    const { s, vs, being, keeper } = await market();
    const me = being(keeper);
    assert.deepEqual(
      vs.menu(me, me).map((one) => one.cliloc),
      [1154679],
    );
    // In a house where they are a friend (their own): safe.
    assert.equal(vs.canSearch(me), true);
    // Out in the wild: not safe.
    const wanderer = s.person(5, 'Wanderer', 120, 120);
    assert.equal(vs.canSearch(being(wanderer)), false);
    vs.menu(being(wanderer), being(wanderer))[0]!.run();
    assert.equal(
      s.clilocs(wanderer).at(-1),
      1154680,
      'must be in a justice region or a safe log-out location',
    );
    assert.equal(gumpOf(s, wanderer, SEARCH), undefined);

    // Before High Seas there is no such thing.
    const sa = await market('sa');
    assert.equal(sa.vs, undefined, 'not offered before High Seas');
  });

  test('every word of the name, the price range, properties at least so much, the layer, and sorting', async () => {
    const { s, vs, sell, dagger, ring, being, keeper, vendor } = await market();
    sell(dagger, '5000 a lightning dagger');
    sell(ring, '20000 lucky');
    const bag = being(keeper).give(BAG)!;
    const inBag = bag.add(RING, 1)!;
    inBag.set('properties', { luck: 100 });
    sell(bag, '900 a bag of rings');
    const free = being(keeper).give('dagger')!;
    sell(free, '0 free');
    const names = (results: Result[]): number[] => results.map((one) => one.item.serial);

    // Words are matched each on its own, in any order.
    assert.deepEqual(names(vs.search({ name: 'fortune ring' })), [ring.serial]);
    assert.deepEqual(names(vs.search({ name: 'ring fine' })), [ring.serial]);
    assert.deepEqual(vs.search({ name: 'ring of doom' }), []);
    // Luck of at least 50: the ring, and the ring in the bag at the bag's price; never what is free.
    const lucky = vs.search({ details: [{ key: 'luck', value: 50 }] });
    assert.deepEqual(names(lucky), [inBag.serial, ring.serial], 'low to high');
    assert.deepEqual(
      lucky.map((one) => [one.price, one.inContainer]),
      [
        [900, true],
        [20000, false],
      ],
    );
    assert.equal(lucky[0]!.vendor.serial, vendor.serial);
    assert.equal(lucky[0]!.facet, s.scripts.engine.mapName(0));
    assert.deepEqual(names(vs.search({ details: [{ key: 'luck', value: 50 }], sort: 'high' })), [
      ring.serial,
      inBag.serial,
    ]);
    // Nothing typed is one: luck at all.
    assert.equal(vs.search({ details: [{ key: 'luck' }] }).length, 3);
    // The price range.
    assert.deepEqual(
      names(vs.search({ details: [{ key: 'luck' }], minPrice: 1000, maxPrice: 10000 })),
      [dagger.serial],
    );
    // A hit spell, the skill it is used with, a skill it raises, and what it is worn on.
    assert.deepEqual(names(vs.search({ details: [{ key: 'hitLightning', value: 25 }] })), [
      dagger.serial,
    ]);
    assert.deepEqual(vs.search({ details: [{ key: 'hitLightning', value: 35 }] }), []);
    assert.deepEqual(names(vs.search({ details: [{ key: 'requiredSkill:fencing' }] })), [
      dagger.serial,
    ]);
    assert.deepEqual(names(vs.search({ details: [{ key: 'skill1:fencing', value: 10 }] })), [
      dagger.serial,
    ]);
    assert.deepEqual(vs.search({ details: [{ key: 'skill1:fencing', value: 11 }] }), []);
    assert.deepEqual(
      names(vs.search({ details: [{ key: 'layer:ring' }, { key: 'luck', value: 90 }] })),
      [inBag.serial],
    );
    // Not in Felucca: this vendor is.
    assert.deepEqual(vs.search({ details: [{ key: 'excludeFelucca' }] }), []);
    // Cursed or not, from High Seas' loot.
    ring.set('cursed', true);
    assert.deepEqual(names(vs.search({ details: [{ key: 'cursed' }] })), [ring.serial]);
    assert.ok(
      !names(vs.search({ details: [{ key: 'notCursed' }, { key: 'luck' }] })).includes(ring.serial),
    );
    const status = vs.status();
    assert.equal(status.open, true);
    assert.equal(status.vendors, 1);
    assert.equal(
      status.goods,
      5,
      'the dagger, the ring, the bag and its ring, and the free dagger',
    );
  });

  test('the window: choosing criteria, searching, the results with their properties, and a vendor map', async () => {
    const { s, vs, sell, dagger, ring, keeper, being, vendor } = await market();
    sell(dagger, '5000');
    sell(ring, '20000');
    vs.open(being(keeper));
    // Nothing chosen: nothing to search for.
    press(s, keeper, SEARCH, '740 570');
    assert.ok(gumpOf(s, keeper, SEARCH)!.layout.includes('1154586'), 'Please select some criteria');
    // The miscellaneous page is shown first; Luck there, of at least 50 (its box is the fourth to type in, after the name, Enhance Potions and Lower Requirements).
    const luckRow = 50 + 22 * 15; // Luck is the sixteenth of the miscellaneous criteria
    press(s, keeper, SEARCH, `266 ${luckRow}`, { 4: '50' });
    assert.ok(gumpOf(s, keeper, SEARCH)!.layout.includes('1060436'), 'Luck ~1_val~ chosen');
    // The search: the ring alone, with its properties shown as the pointer rests on it.
    press(s, keeper, SEARCH, '740 570');
    const results = gumpOf(s, keeper, RESULTS);
    assert.ok(results, 'the results');
    assert.ok(results.layout.includes(`{ itemproperty ${ring.serial} }`));
    assert.ok(!results.layout.includes(`{ itemproperty ${dagger.serial} }`));
    // Its list was sent with the window.
    assert.ok(
      s.packets(keeper, 0xd6).some((packet) => packet.readUInt32BE(5) === ring.serial),
      'the ring’s properties',
    );
    // Create Map.
    press(s, keeper, RESULTS, '386 101');
    assert.equal(
      s.clilocs(keeper).at(-1),
      1154690,
      'The vendor map has been placed in your backpack.',
    );
    const map = being(keeper)
      .pack!.contents()
      .find((one) => one.kind === 'vendor search map')!;
    assert.ok(map, 'a vendor map');
    assert.equal(map.data['blessed'], true);
    assert.equal(map.data['protected'], true);
    // Map to Vendor ~1_Name~: ~2_Shop~
    assert.deepEqual(map.data['nameLine'], {
      cliloc: 1154559,
      args: `${vendor.name}\tShop Not Yet Named`,
    });
    assert.deepEqual(
      vs.tooltip(map).map((line) => line.cliloc),
      [1154639, 1075269],
    );
    // One map a thing in the half hour: searched again, Create Map gives no second.
    assert.equal(gumpOf(s, keeper, RESULTS), undefined, 'the results close');
    vs.open(being(keeper));
    press(s, keeper, SEARCH, '740 570');
    press(s, keeper, RESULTS, '386 101');
    assert.equal(
      being(keeper)
        .pack!.contents()
        .filter((one) => one.kind === 'vendor search map').length,
      1,
    );
    // The criteria are kept with the character: removed, the search is empty again.
    vs.open(being(keeper));
    press(s, keeper, SEARCH, '522 50');
    press(s, keeper, SEARCH, '740 570');
    assert.ok(gumpOf(s, keeper, SEARCH)!.layout.includes('1154586'));
    // Clear Search Criteria; then a name that matches nothing.
    press(s, keeper, SEARCH, '740 550', { 1: 'mithril' });
    press(s, keeper, SEARCH, '740 570', { 1: 'mithril' });
    assert.ok(
      gumpOf(s, keeper, SEARCH)!.layout.includes('1154587'),
      'No items matched your search.',
    );
  });

  test('the results five to a page, turned on and back, each page with its own maps', async () => {
    const { s, sell, being, keeper, vs } = await market();
    const daggers = [1, 2, 3, 4, 5, 6, 7].map((n) => {
      const one = being(keeper).give('dagger')!;
      one.rename('a plain dagger');
      return sell(one, `${n}00`);
    });
    vs.open(being(keeper));
    press(s, keeper, SEARCH, '740 570', { 1: 'dagger' });
    const shown = (): number[] =>
      daggers.flatMap((one, i) =>
        gumpOf(s, keeper, RESULTS)!.layout.includes(`{ itemproperty ${one.serial} }`) ? [i] : [],
      );
    assert.deepEqual(shown(), [0, 1, 2, 3, 4], 'the cheapest five first');
    assert.ok(!gumpOf(s, keeper, RESULTS)!.layout.includes('1044044'), 'no PREV PAGE on the first');
    press(s, keeper, RESULTS, '430 480'); // NEXT PAGE
    assert.deepEqual(shown(), [5, 6]);
    assert.ok(!gumpOf(s, keeper, RESULTS)!.layout.includes('#1044045'), 'no NEXT PAGE on the last');
    press(s, keeper, RESULTS, '386 176'); // Create Map, for the second there
    const map = being(keeper)
      .pack!.contents()
      .find((one) => one.kind === 'vendor search map');
    assert.equal(map?.data['searchItem'], daggers[6]!.serial);
    vs.open(being(keeper));
    press(s, keeper, SEARCH, '740 570', { 1: 'dagger' });
    press(s, keeper, RESULTS, '430 480');
    press(s, keeper, RESULTS, '50 480'); // PREV PAGE
    assert.deepEqual(shown(), [0, 1, 2, 3, 4]);
  });

  test('the map teleports for 1,000 gold to below the vendor house sign, and back once, free', async () => {
    const { s, vs, sell, ring, being, house, vendor } = await market();
    sell(ring, '20000');
    // A shopper in a guarded town far off, with 400 in the pack and 600 in the bank.
    const shopper = s.person(7, 'Shopper', 300, 300);
    const me = being(shopper);
    s.world.relocate(shopper, { x: 60, y: 46, z: 0 });
    // Searching from the keeper's house as his friend stands in for a safe spot.
    const houses = s.world.services.get('houses') as unknown as {
      banSpotOf(house: number): { map: number; x: number; y: number; z: number };
    };
    const town = (): void => {
      Object.defineProperty(me, 'town', {
        value: { name: 'Britain', guarded: true },
        configurable: true,
      });
    };
    town();
    assert.equal(vs.canSearch(me), true);
    const [result] = vs.search({ details: [{ key: 'luck', value: 50 }] });
    assert.ok(result);
    // The results window, for the map.
    vs.open(me);
    const luckRow = 50 + 22 * 15;
    press(s, shopper, SEARCH, `266 ${luckRow}`, { 4: '50' });
    press(s, shopper, SEARCH, '740 570');
    press(s, shopper, RESULTS, '386 101');
    const map = me.pack!.contents().find((one) => one.kind === 'vendor search map')!;
    assert.ok(map);
    const menu = (): { cliloc: number; enabled?: boolean; run(): void }[] => vs.thingMenu(me, map);
    assert.deepEqual(
      menu().map((one) => [one.cliloc, one.enabled]),
      [
        [3006150, undefined],
        [1154558, true],
        [1154699, false],
      ],
      'Open Map, Teleport To Vendor, and Open Container greyed: too far',
    );
    // Too poor.
    menu()[1]!.run();
    press(s, shopper, CONFIRM, '377 167');
    assert.equal(
      s.clilocs(shopper).at(-1),
      1154672,
      'You cannot afford to teleport to the vendor.',
    );
    me.pack!.add('gold', 400);
    me.bankBox.add('gold', 600);
    // Not in the heat of battle: having struck at another player. One set upon is held by nothing.
    const brawler = s.person(8, 'Brawler', 61, 46);
    s.scripts.engine.harmed(me, being(brawler));
    me.setCriminal(false);
    menu()[1]!.run();
    press(s, shopper, CONFIRM, '377 167');
    assert.equal(s.told(shopper).at(-1), 'Wouldst thou flee during the heat of battle??');
    assert.deepEqual([shopper.x, shopper.y], [60, 46]);
    me.quarrels.aggressors.clear();
    me.quarrels.aggressed.clear();
    // Off they go: 400 from the pack, 600 from the bank, to below the sign.
    menu()[1]!.run();
    press(s, shopper, CONFIRM, '377 167');
    const below = houses.banSpotOf(house.serial);
    assert.deepEqual([shopper.x, shopper.y], [below.x, below.y]);
    assert.ok(s.clilocs(shopper).includes(1070905), 'redirected to a safer location');
    assert.ok(s.clilocs(shopper).includes(1060398), 'withdrawn from the bank');
    assert.equal(me.gold, 0);
    assert.equal(me.bankBox.gold, 0);
    assert.deepEqual(map.data['returnTo'], { map: 0, x: 60, y: 46, z: 0 });
    assert.equal(vs.tooltip(map)[0]!.cliloc, 1154638, 'Return to ~1_loc~');
    assert.deepEqual(
      vs.status().maps.map((one) => [one.holder, one.forSale]),
      [[shopper.serial, true]],
    );
    // Within eighteen paces of the vendor: Open Container Containing Item opens its pack.
    assert.equal(menu()[2]!.enabled, true);
    menu()[2]!.run();
    assert.ok(s.clilocs(shopper).includes(503208), 'Take a look at my goods.');
    // Back again, for nothing, and the map is gone.
    assert.equal(menu()[1]!.cliloc, 1154636, 'Return to Previous Location');
    menu()[1]!.run();
    assert.ok(gumpOf(s, shopper, CONFIRM)!.layout.includes('1154637'));
    press(s, shopper, CONFIRM, '377 167');
    assert.deepEqual([shopper.x, shopper.y], [60, 46]);
    assert.equal(map.exists, false, 'deleted after use');
    assert.ok(vendor);
  });

  test('a thing no longer for sale, a dropped map, and one whose half hour is up', async () => {
    const { s, vs, sell, ring, being, keeper } = await market();
    sell(ring, '20000');
    const me = being(keeper);
    vs.open(me);
    press(s, keeper, SEARCH, `266 ${50 + 22 * 15}`, { 4: '1' });
    press(s, keeper, SEARCH, '740 570');
    press(s, keeper, RESULTS, '386 101');
    const map = me.pack!.contents().find((one) => one.kind === 'vendor search map')!;
    // Taken off the vendor: no longer for sale.
    ring.putIn(me.pack!);
    assert.deepEqual(
      vs.tooltip(map).map((line) => line.cliloc),
      [1154639, 1154700, 1075269],
    );
    const teleport = vs.thingMenu(me, map)[1]!;
    assert.equal(teleport.enabled, false);
    teleport.run();
    assert.equal(s.clilocs(keeper).at(-1), 1154700, 'Item no longer for sale.');
    // Not to be traded.
    const friend = s.person(9, 'Friend', keeper.x + 1, keeper.y);
    assert.ok(
      s.world.forbidden?.('trade', keeper, { to: friend, item: s.world.items.get(map.serial)! }),
    );
    // Dropped, it is destroyed.
    const second = me.give('vendor search map')!;
    const record = s.world.items.get(second.serial)!;
    assert.equal(lift(s.world, keeper, record.serial, 1), undefined);
    drop(s.world, keeper, record.serial, keeper.x + 1, keeper.y, 0, 0xffffffff);
    assert.equal(second.exists, false);
    assert.equal(s.clilocs(keeper).at(-1), 500424, 'You destroyed the item.');
    // Its half hour up, it goes.
    const real = Date.now;
    const then = real() + 31 * 60_000;
    Date.now = () => then;
    try {
      withLuck(0, () => s.clock.advance(61_000));
    } finally {
      Date.now = real;
    }
    assert.equal(map.exists, false);
    assert.deepEqual(vs.status().maps, []);
  });

  test('results still open make no map to a vendor taken out of the search since', async () => {
    const { s, vs, sell, ring, being, keeper } = await market();
    sell(ring, '20000');
    vs.open(being(keeper));
    press(s, keeper, SEARCH, `266 ${50 + 22 * 15}`, { 4: '1' });
    press(s, keeper, SEARCH, '740 570');
    const kept = s.world.scriptData.get('player-vendors')!.get('vendors') as Record<string, object>;
    s.world.setScriptData(
      'player-vendors',
      'vendors',
      Object.fromEntries(
        Object.entries(kept).map(([id, one]) => [id, { ...one, unsearched: true }]),
      ),
    );
    press(s, keeper, RESULTS, '386 101');
    assert.equal(s.clilocs(keeper).at(-1), 1154643, 'That item is no longer for sale.');
  });

  test('a map goes with its half hour though the scripts were read again meanwhile', async () => {
    const { s, vs, sell, ring, being, keeper } = await market();
    sell(ring, '20000');
    vs.open(being(keeper));
    press(s, keeper, SEARCH, `266 ${50 + 22 * 15}`, { 4: '1' });
    press(s, keeper, SEARCH, '740 570');
    press(s, keeper, RESULTS, '386 101');
    const map = being(keeper)
      .pack!.contents()
      .find((one) => one.kind === 'vendor search map')!;
    await s.scripts.load(null);
    withLuck(0, () => s.clock.advance(61_000));
    assert.equal(s.world.items.get(map.serial) !== undefined, true, 'its half hour runs on');
    const real = Date.now;
    const then = real() + 31 * 60_000;
    Date.now = () => then;
    try {
      withLuck(0, () => s.clock.advance(61_000));
    } finally {
      Date.now = real;
    }
    assert.equal(s.world.items.get(map.serial), undefined);
  });

  test("from Endless Journey's Publish 110 an Endless Journey account searches by no name, and a minute apart", async () => {
    const { s, vs, sell, dagger, ring, keeper, being, makeEndless } = await market('ej');
    sell(dagger, '5000');
    sell(ring, '20000');
    makeEndless();
    vs.open(being(keeper));
    // A name alone is no criterion for it.
    press(s, keeper, SEARCH, '740 570', { 1: 'ring' });
    assert.ok(gumpOf(s, keeper, SEARCH)!.layout.includes('1154586'), 'Please select some criteria');
    const luckRow = 50 + 22 * 15;
    press(s, keeper, SEARCH, `266 ${luckRow}`, { 4: '50' });
    press(s, keeper, SEARCH, '740 570');
    assert.ok(gumpOf(s, keeper, RESULTS), 'the first search');
    press(s, keeper, SEARCH, '740 570');
    assert.ok(
      gumpOf(s, keeper, SEARCH)!.layout.includes('1155888'),
      'the next within a minute waits',
    );
    s.clock.advance(61_000);
    const before = s.packets(keeper, 0xb0).length;
    press(s, keeper, SEARCH, '740 570');
    assert.ok(
      s
        .packets(keeper, 0xb0)
        .slice(before)
        .map(readGump)
        .some((one) => one.typeId === RESULTS),
      'a minute on, another',
    );
  });
});
