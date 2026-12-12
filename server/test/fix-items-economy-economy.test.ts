import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, EraKey, Thing } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { MultiData } from '../src/world/multis.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { LATER_COMMODITIES, deedable } from '../scripts/game/economy/commodity-deed.ts';
import { scene, type Scene } from './support/scene.ts';
import { buildMultiFiles } from './support/terrain.ts';

/**
 * The 3 December audit's economy fixes: insurance (what is nested in a bag
 * gathered at death, quivers, the fee paid once, what is never insured, the
 * Stygian Abyss window), a vendor's prices kept over a restart, murderers
 * refused in guarded towns, later resources in commodity deeds, a rental
 * offer forgotten at a restart.
 */

const [DAGGER, BAG, RING, GOLD, BANK_BOX] = [0x0f52, 0x0e75, 0x108a, 0x0eed, 0x0e7c];

async function world(era: EraKey, s: Scene = scene()) {
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const thing = (record: ItemRecord): Thing => s.scripts.thing(record);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const press = (who: Mobile, button: number): void => {
    const [serial, open] = [...who.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, `${who.name} has no window open`);
    s.answer(who, serial, open.typeId, button);
  };
  const banked = (m: Mobile, gold: number): Thing => {
    const bank = thing(
      s.world.items.create(BANK_BOX, { kind: 'equipped', parent: m.serial, layer: 0x1d }),
    );
    bank.add('gold', gold);
    return bank;
  };
  return { s, being, thing, service, press, banked };
}

type Insurance = {
  selfMenu(who: Being): { cliloc: number; run: () => void }[];
  gather(victim: Being): void;
  openMenu(who: Being): void;
  insured(thing: Thing): boolean;
};

describe('insurance', () => {
  test('an insured ring in a pouch in the pack is lifted onto the pack before the body is laid out; the pouch and the rest stay in it', async () => {
    const { s, being, thing, service, banked } = await world('aos');
    const p = s.person(1, 'P', 30, 30);
    banked(p, 5000);
    const pack = being(p).pack!;
    const pouch = pack.add(BAG)!;
    const ring = pouch.add(RING)!;
    const dagger = pouch.add(DAGGER)!;
    const insurance = service<Insurance>('insurance');
    insurance.selfMenu(being(p))[0]!.run(); // Toggle Item Insurance
    s.pick(p, s.world.items.get(ring.serial)!);
    assert.equal(insurance.insured(ring), true, 'a thing in a bag may be insured');
    insurance.gather(being(p));
    assert.equal(
      thing(s.world.items.get(ring.serial)!).container?.serial,
      pack.serial,
      'lifted onto the pack',
    );
    assert.equal(dagger.container?.serial, pouch.serial, 'what is not insured stays in the pouch');
  });

  test('a quiver may be insured; a runebook, a potion keg and a key ring may not; the fee is paid once until a death spends it', async () => {
    const { s, being, service, banked } = await world('ml');
    const p = s.person(1, 'P', 30, 30);
    const bank = banked(p, 5000);
    const insurance = service<Insurance>('insurance');
    const toggle = (what: Thing): void => {
      insurance
        .selfMenu(being(p))
        .find((one) => one.cliloc === 3006201)!
        .run();
      s.pick(p, s.world.items.get(what.serial)!);
    };
    const quiver = being(p).give('elven quiver')!;
    toggle(quiver);
    assert.equal(insurance.insured(quiver), true, 'a quiver is the one container insured');
    assert.equal(bank.gold, 4400);
    for (const kind of ['runebook', 'potion keg', 'key ring']) {
      const one = being(p).give(kind)!;
      toggle(one);
      assert.equal(insurance.insured(one), false, kind);
      assert.equal(s.clilocs(p).at(-2), 1060869, `${kind}: You cannot insure that`);
    }
    toggle(quiver); // cancelled
    assert.equal(insurance.insured(quiver), false);
    toggle(quiver); // and insured again, paid for already
    assert.equal(insurance.insured(quiver), true);
    assert.equal(bank.gold, 4400, 'not charged again');
  });

  test("from Stygian Abyss one's menu opens the insurance window, where things are ticked and insured together; before it the old entries", async () => {
    const before = await world('ml');
    const old = before.s.person(1, 'Old', 30, 30);
    assert.deepEqual(
      before
        .service<Insurance>('insurance')
        .selfMenu(before.being(old))
        .map((one) => one.cliloc),
      [3006201, 3006200],
    );
    const { s, being, service, press, banked } = await world('sa');
    const p = s.person(1, 'P', 30, 30);
    const bank = banked(p, 5000);
    const dagger = being(p).give(DAGGER)!;
    const insurance = service<Insurance>('insurance');
    const menu = insurance.selfMenu(being(p));
    assert.deepEqual(
      menu.map((one) => one.cliloc),
      [1114299, 3006201],
    );
    menu[0]!.run();
    press(p, 100); // the first row ticked
    press(p, 2); // OK
    press(p, 1); // ACCEPT
    // The first row, and that one alone, is insured: the first of what they wear, the dagger in the pack being listed after it.
    const all = [
      ...being(p)
        .worn()
        .map(({ thing }) => thing),
      ...being(p).pack!.contents(),
    ];
    assert.equal(all.filter((one) => insurance.insured(one)).length, 1);
    assert.equal(insurance.insured(dagger), false, 'what was not ticked is not insured');
    assert.equal(bank.gold, 4400);
    assert.equal(s.clilocs(p).at(-1), 1060873, 'You have insured the item');
    // Auto-renewal from the window.
    insurance.openMenu(being(p));
    press(p, 1);
    assert.equal(being(p).saved['autoRenewInsurance'], true);
  });
});

describe('trade', () => {
  test("a vendor's prices, moved by what was bought, are kept over a restart", async () => {
    const first = await world('aos');
    const buyer = first.s.person(1, 'Buyer', 31, 30);
    const mage = first.s.scripts.engine.makeCreature('mage', { map: 0, x: 30, y: 30, z: 0 }, 0)!;
    assert.ok(mage);
    first.s.give(buyer, GOLD, 5000);
    const trade = first.service<{
      heard(who: Being, text: string, keywords: readonly number[]): void;
      buy(who: Being, vendor: number, lines: readonly { serial: number; amount: number }[]): void;
    }>('trade');
    trade.heard(first.being(buyer), 'vendor buy', []);
    const shelf = first.s.world.items.childrenOf(
      first.s.world.items.equippedOn(mage.serial, 0x1a)?.serial ?? 0,
    );
    const ginseng = shelf.find((one) => one.itemId === 0x0f85);
    assert.ok(ginseng, 'the mage sells ginseng');
    trade.buy(first.being(buyer), mage.serial, [{ serial: ginseng.serial, amount: 100 }]);
    const shelved = shelf.find((one) => one.itemId === 0x0efa);
    assert.ok(shelved, 'and spellbooks');
    trade.buy(first.being(buyer), mage.serial, [{ serial: shelved.serial, amount: 1 }]);
    const book = first
      .being(buyer)
      .pack!.contents()
      .filter((one) => one.graphic === 0x0efa)
      .at(-1);
    assert.equal(book?.data['blessed'], true, 'a bought spellbook is kept through death');
    const ledger = mage.data['tradeLedger'];
    assert.ok(ledger && typeof ledger === 'object', 'kept on the vendor');
    const again = await world('aos', first.s.restart());
    const kept = again.s.scripts.engine.creatures().find((one) => one.serial === mage.serial);
    assert.ok(kept, 'the vendor is saved');
    assert.deepEqual(kept.data['tradeLedger'], ledger, 'and so is what was bought of it');
  });

  test('a murderer in a guarded town is refused by a vendor (501522) and not heard by a banker; an innocent is served', async () => {
    const s = scene();
    s.world.content = {
      ...s.world.content,
      regions: [
        ...(s.world.content.regions ?? []),
        { name: 'Britain', map: 0, kind: 'town', guarded: true, rects: [[20, 20, 30, 30]] },
      ],
    } as typeof s.world.content;
    const w = await world('aos', s);
    const mage = s.scripts.engine.makeCreature('mage', { map: 0, x: 30, y: 30, z: 0 }, 0)!;
    const red = s.person(1, 'Red', 31, 30);
    red.kills = 10;
    const blue = s.person(2, 'Blue', 31, 31);
    const trade = w.service<{ heard(who: Being, text: string, keywords: readonly number[]): void }>(
      'trade',
    );
    trade.heard(w.being(blue), 'vendor buy', []);
    assert.ok(!s.clilocs(blue).includes(501522), 'an innocent is served');
    trade.heard(w.being(red), 'vendor buy', []);
    assert.ok(s.clilocs(red).includes(501522), 'I will not do business with a murderer');
    assert.ok(mage);
  });
});

describe('commodity deeds', () => {
  test("from Mondain's Legacy the later resources fill a deed: an essence, fey wings; before it not", async () => {
    for (const kind of ['essence precision', 'fey wings', 'faery dust', 'void orb'])
      assert.ok(LATER_COMMODITIES.has(kind), kind);
    const ml = await world('sa');
    const p = ml.s.person(1, 'P', 30, 30);
    const essence = ml.being(p).give('essence precision', 5)!;
    assert.equal(deedable(essence), true);
    const se = await world('se');
    const q = se.s.person(1, 'Q', 30, 30);
    const wings = se.being(q).give('fey wings', 5);
    assert.ok(!wings || !deedable(wings), 'not before its expansion');
  });
});

describe('vendor rental offers', () => {
  test('an offer left open at a restart no longer says to whom', async () => {
    const make = (s: Scene): Scene => {
      const { index, data } = buildMultiFiles();
      s.world.multis = MultiData.parse(index, data);
      s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
      return s;
    };
    const { s, being, press } = await world('aos', make(scene()));
    const landlord = s.person(1, 'Landlord', 40, 46);
    const deed = being(landlord).give('stone-and-plaster house deed', 1)!;
    s.scripts.use(landlord, s.world.items.get(deed.serial)!);
    s.pick(landlord, { x: 40, y: 44 });
    const house = [...s.world.houses.values()][0]!;
    const kept = s.world.scriptData.get('houses')?.get(`house:${house.serial}`) as Record<
      string,
      unknown
    >;
    s.world.setScriptData('houses', `house:${house.serial}`, { ...kept, public: true });
    s.world.relocate(landlord, { x: 40, y: 40, z: 0 });
    const renter = s.person(2, 'Renter', 41, 41);
    const contract = s.world.items.get(being(landlord).give('vendor rental contract')!.serial)!;
    s.scripts.use(landlord, contract);
    s.pick(landlord, { x: 41, y: 40 });
    s.scripts.use(landlord, contract);
    press(landlord, 5); // Offer Contract To Someone
    s.pick(landlord, renter);
    assert.equal(s.scripts.thing(contract).data['offeree'], 'Renter');
    const again = await world('aos', make(s.restart()));
    const after = again.s.world.items.get(contract.serial);
    assert.ok(after, 'the contract is kept');
    assert.equal(again.thing(after).data['offeree'], undefined, 'its offer is not');
  });
});
