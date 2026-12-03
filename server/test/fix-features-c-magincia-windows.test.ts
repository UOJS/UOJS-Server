import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import { answerGump, answerTarget } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene, type Scene } from './support/scene.ts';

/**
 * New Magincia's windows as the game draws them: a stall sign's (Stall
 * Leasing, a bid and its result, the match bid, the lease, a style seen
 * first, the recall rune), the brokers' (a commodity broker's owner menu,
 * stock, prices and a customer's trade; an animal broker's pets put in,
 * seen in the pen and bought), and the town's messages, which expire and
 * can be deleted.
 */

const DAY = 86_400_000;

interface Bazaar {
  bid(
    by: Being,
    map: number,
    stall: string | undefined,
    amount: number,
  ): string | number | undefined;
  endAuction(map?: number, stall?: string): number;
  manage(
    by: Being,
    map: number,
    stall: string,
    what: Record<string, unknown>,
  ): string | number | undefined;
  stock(
    by: Being,
    map: number,
    stall: string,
    what: Record<string, unknown>,
  ): string | number | undefined;
  status(): {
    stalls: {
      stall: string;
      map: number;
      owner?: string;
      broker?: string;
      balance?: number;
      stock?: number;
    }[];
  };
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; range: number; run: () => void }[];
}
interface Town {
  message(
    serial: number,
    one: { title?: number | string; body: number | string; args?: string; expires?: number },
  ): void;
  messages(serial: number): { id?: number; body: number | string; expires?: number }[];
  deleteMessage(serial: number, id: number): boolean;
}

async function magincia(again?: Scene) {
  const s = again ?? scene();
  const map = s.world.map(0);
  map.width = 6144;
  map.height = 4096;
  if (!again) s.world.setEra('hs', { by: 'a test', backup: null });
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      accountOf: (serial) => `account${serial}`,
      accountCreated: () => Date.now() - 400 * DAY,
    },
  });
  await s.scripts.load(null);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const bank = (m: Mobile, gold: number): void => void being(m).bankBox.add(0x0eed, gold);
  const banked = (m: Mobile): number => being(m).bankBox.gold;
  const bazaar = s.world.services.get('magincia-bazaar') as unknown as Bazaar;
  const town = s.world.services.get('new-magincia') as unknown as Town;
  const layout = (m: Mobile): string =>
    s.packets(m, 0xb0).at(-1)?.toString('latin1').replaceAll(String.fromCharCode(0), '') ?? '';
  /** Whether the last window drawn says these words of the client's. */
  const says = (m: Mobile, ...clilocs: number[]): boolean =>
    clilocs.every((one) => new RegExp(`\\b${one}\\b`).test(layout(m)));
  /** The ids of the last window's boxes to type in, in order. */
  const entries = (m: Mobile): number[] =>
    [...layout(m).matchAll(/\{ textentry (?:\S+ ){5}(\d+) \d+ \}/g)].map((one) => Number(one[1]));
  /** Presses a button of the last window, with words typed in its boxes (by their order) and switches on. */
  const press = (
    m: Mobile,
    button: number,
    typed: Record<number, string> = {},
    switches: number[] = [],
  ): void => {
    const ids = entries(m);
    const [serial, open] = [...m.gumps.entries()].at(-1)!;
    answerGump(m, serial, open.typeId, {
      button,
      switches,
      text: new Map(Object.entries(typed).map(([at, words]) => [ids[Number(at)]!, words])),
    });
  };
  const cancelCursor = (m: Mobile): void => {
    const request = m.targetRequest;
    assert.ok(request, 'a cursor');
    answerTarget(m, request.id, true, { serial: 0, x: 0, y: 0, z: 0 });
  };
  const signOf = (id: string): Thing =>
    s.scripts.thing(
      s.world.items.get(s.world.scriptData.get('magincia-bazaar')!.get(`sign:0:${id}`) as number)!,
    );
  /** Brings someone to a stall's sign and uses it. */
  const atSign = (m: Mobile, id: string): Thing => {
    const sign = signOf(id);
    s.world.relocate(m, { map: 0, x: sign.spot!.x, y: sign.spot!.y + 1, z: 0 });
    s.scripts.use(m, s.world.items.get(sign.serial)!);
    return sign;
  };
  const brokerAt = (id: string): Mobile =>
    [...s.world.mobiles.values()].find(
      (one) => one.npc && String(s.scripts.being(one).data['stall']) === `0:${id}`,
    )!;
  const useBroker = (m: Mobile, id: string): void => {
    const broker = brokerAt(id);
    s.world.relocate(m, { map: 0, x: broker.x, y: broker.y + 1, z: broker.z });
    s.scripts.usedBeing(m, broker);
  };
  /** Pat leases a stall. */
  const lease = (m: Mobile, id: string): void => {
    bank(m, 1000);
    assert.equal(bazaar.bid(being(m), 0, id, 1000), undefined);
    bazaar.endAuction(0, id);
  };
  const stall = (id: string) =>
    bazaar.status().stalls.find((one) => one.stall === id && one.map === 0)!;
  return {
    s,
    being,
    bank,
    banked,
    bazaar,
    town,
    layout,
    says,
    press,
    cancelCursor,
    atSign,
    brokerAt,
    useBroker,
    lease,
    stall,
  };
}

test("a stall sign: Stall Leasing, a bid on the stall told in the game's words, and retracted", async () => {
  const { s, bank, banked, says, press, atSign, stall, layout } = await magincia();
  const pat = s.person(1, 'Pat', 3700, 2200);
  bank(pat, 10_000);
  atSign(pat, 'C-1');
  assert.ok(says(pat, 1150385, 1150386, 1150542, 1150555, 1150556), 'Stall Leasing, not occupied');
  // MY STALL LEASE, not theirs: the game's words, and no window.
  press(pat, 3);
  assert.equal(s.clilocs(pat).at(-1), 1150685);
  atSign(pat, 'C-1');
  press(pat, 4); // MY STALL BID
  assert.ok(says(pat, 1150389, 1150396, 1150568, 1150569), 'bidding on NONE');
  press(pat, 2, { 0: '2,500' }); // BID ON THIS STALL: rounded down to 2,000
  assert.ok(says(pat, 1150578, 1150585), 'a new bid posted; now bidding on the stall');
  assert.equal(banked(pat), 8000);
  assert.equal(stall('C-1').stock, undefined);
  press(pat, 1); // MY STALL BID
  assert.ok(says(pat, 1150407) && layout(pat).includes('2,000'));
  // The same again: nothing changes.
  press(pat, 2, { 0: '2000' });
  assert.ok(says(pat, 1150570, 1150583));
  press(pat, 1);
  // Nothing on the first available, with a bid standing: it is retracted.
  press(pat, 3, { 0: '' });
  assert.ok(says(pat, 1150576), 'canceled, the gold back');
  assert.equal(banked(pat), 10_000);
  // Too much: refused in the game's words, nothing taken.
  press(pat, 1);
  press(pat, 2, { 0: '50000' });
  assert.ok(says(pat, 1150577, 1150541));
  assert.equal(banked(pat), 10_000);
});

test('the renter: a match bid raised; a style seen for two minutes, then confirmed; a broker fired', async () => {
  const { s, bank, banked, says, press, atSign, lease, stall } = await magincia();
  const pat = s.person(1, 'Pat', 3700, 2200);
  lease(pat, 'C-2');
  bank(pat, 10_000);
  atSign(pat, 'C-2');
  assert.ok(says(pat, 1150539), 'You are Leasing This Stall');
  press(pat, 5); // MY BID MATCHING
  assert.ok(says(pat, 1150393, 1150587));
  press(pat, 2, { 0: '3999' });
  assert.ok(says(pat, 1150589), 'raised to 3,000');
  assert.equal(banked(pat), 7000);
  press(pat, 1);
  press(pat, 2, { 0: '3000' });
  assert.ok(says(pat, 1150592), 'not changed');

  atSign(pat, 'C-2');
  press(pat, 3); // MY STALL LEASE
  assert.ok(says(pat, 1150686, 1150687, 1150689));
  press(pat, 2); // HIRE COMMODITY BROKER
  assert.ok(says(pat, 1150690, 1150701));
  const preview = () =>
    s.world.scriptData.get('magincia-bazaar')!.get('preview:0:C-2') as
      { style: number } | undefined;
  press(pat, 2); // STYLE 2: seen in the stall
  assert.equal(preview()?.style, 1, 'its pieces stand');
  assert.ok(says(pat, 1150696, 1150697, 1150695));
  // Two minutes go by: the pieces go, and CONFIRM is told the preview has timed out.
  s.clock.advance(121_000);
  assert.equal(preview(), undefined);
  press(pat, 2);
  assert.match(String(s.told(pat).at(-1)), /timed out/);
  assert.ok(says(pat, 1150690), 'back to the styles');
  press(pat, 1); // STYLE 1
  press(pat, 2); // CONFIRM
  assert.equal(stall('C-2').broker, 'commodity');
  // Fired: asked first, and gone.
  atSign(pat, 'C-2');
  press(pat, 3);
  press(pat, 3); // FIRE BROKER
  assert.ok(says(pat, 1150692, 1150695));
  press(pat, 1);
  assert.equal(stall('C-2').broker, undefined);
});

test("a stall sign's recall rune, from its context menu: a hundred from the bank", async () => {
  const { s, being, bank, banked, bazaar, says, press, atSign } = await magincia();
  const pat = s.person(1, 'Pat', 3700, 2200);
  bank(pat, 1000);
  const sign = atSign(pat, 'D-1');
  const entries = bazaar.thingMenu(being(pat), sign);
  assert.deepEqual(
    entries.map((one) => [one.cliloc, one.range]),
    [[1151508, 2]],
  );
  entries[0]!.run();
  assert.ok(says(pat, 1151508, 1150458));
  press(pat, 1); // PURCHASE
  assert.equal(banked(pat), 900);
  assert.equal(s.clilocs(pat).at(-1), 1153657);
  assert.ok(
    being(pat)
      .pack!.contents()
      .some((one) => one.kind === 'recall rune'),
  );
});

test('a commodity broker: its renter puts stock in and prices it; a customer buys, asked first; an entry removed, warned first', async () => {
  const {
    s,
    being,
    bank,
    banked,
    bazaar,
    says,
    press,
    cancelCursor,
    useBroker,
    lease,
    stall,
    layout,
  } = await magincia();
  const pat = s.person(1, 'Pat', 3700, 2200);
  const lee = s.person(3, 'Lee', 3700, 2202);
  lease(pat, 'E-1');
  bazaar.manage(being(pat), 0, 'E-1', { hire: 'commodity' });
  bank(pat, 5000);
  bank(lee, 5000);
  useBroker(pat, 'E-1');
  assert.ok(says(pat, 1150636, 1150328, 1150199, 1150192, 1150193, 1150194), 'the owner menu');
  press(pat, 4, { 2: '2000' }); // Deposit Funds (the third box)
  assert.equal(stall('E-1').balance, 2000);
  assert.ok(says(pat, 1150328), 'the menu again');
  // ADD TO INVENTORY: aimed at ingots, then the aiming ended: to the prices.
  press(pat, 5);
  assert.ok(says(pat, 1150209));
  const ingots = s.give(pat, 0x1bf2, 100);
  s.pick(pat, ingots);
  assert.equal(stall('E-1').stock, 100);
  cancelCursor(pat);
  assert.ok(says(pat, 1150204, 1150645, 1150205, 1150646), 'SET PRICES AND LIMITS');
  press(pat, 500, {}); // nothing chosen
  assert.equal(s.clilocs(pat).at(-1), 1150642);
  press(pat, 2); // EDIT the first
  press(pat, 500, { 0: '0', 1: '0', 2: '7', 3: '70000' });
  assert.equal(s.clilocs(pat).at(-1), 1150776, 'a limit over 60,000');
  press(pat, 500, { 0: '0', 1: '0', 2: '7', 3: '10' });
  // A customer: bought ten, asked first.
  useBroker(lee, 'E-1');
  assert.ok(says(lee, 1150656, 1150657, 1150662));
  press(lee, 500, { 0: '10' }, []); // nothing picked
  assert.ok(says(lee, 1150642));
  press(lee, 999);
  press(lee, 500, { 0: '95' }, [2]); // more than are for sale (90)
  assert.ok(says(lee, 1150215));
  press(lee, 999);
  press(lee, 500, { 0: '10' }, [2]);
  assert.ok(says(lee, 1150666, 1150144), 'the trade asked');
  press(lee, 1);
  assert.equal(banked(lee), 4930);
  assert.equal(stall('E-1').stock, 90);
  // VIEW INVENTORY: chosen, then removed after the warning.
  useBroker(pat, 'E-1');
  press(pat, 6);
  assert.ok(says(pat, 1150641, 1150201));
  press(pat, 1000); // SELECT
  press(pat, 3); // Remove from Inventory
  assert.ok(layout(pat).includes('Remove Commodity Confirmation'));
  press(pat, 2, {}, [1]); // Break on, then the button
  assert.equal(stall('E-1').stock, 0);
});

test('an animal broker: a stabled pet put in at a price, seen in the pen (where it cannot be hurt), and back in its keeping over a restart', async () => {
  const { s, being, bank, bazaar, says, press, useBroker, lease } = await magincia();
  const pat = s.person(1, 'Pat', 3700, 2200);
  const lee = s.person(3, 'Lee', 3700, 2202);
  lease(pat, 'F-1');
  bazaar.manage(being(pat), 0, 'F-1', { hire: 'animal' });
  bank(lee, 5000);
  const pets = s.world.services.get('pets') as unknown as {
    adopt(pet: Being, master: Being): void;
    board(pet: Being, master: Being): number;
    stalled(master: Being): { id: number; name: string }[];
  };
  const horse = s.npcs.spawn('horse', { map: 0, x: 3700, y: 2201, z: 0 }, 0)!;
  s.scripts.being(horse).rename('Dobbin');
  pets.adopt(s.scripts.being(horse), being(pat));
  pets.board(s.scripts.being(horse), being(pat));
  useBroker(pat, 'F-1');
  assert.ok(says(pat, 1150311, 1150328, 1150276, 1150277, 1150334));
  press(pat, 5); // TRANSFER STABLED PETS TO MERCHANT
  assert.ok(says(pat, 1150337, 1150340));
  press(pat, 501, { 0: '1500' }); // nothing chosen
  assert.equal(s.clilocs(pat).at(-1), 1150341);
  press(pat, 1);
  press(pat, 501, { 0: '1,500' });
  assert.equal(s.clilocs(pat).at(-1), 1150345);
  assert.equal(pets.stalled(being(pat)).length, 0);
  // A customer sees it in the pen: there for two minutes, frozen, and not to be hurt.
  useBroker(lee, 'F-1');
  assert.ok(says(lee, 1150346, 1150351, 1150353, 1150350));
  press(lee, 200); // VIEW
  assert.equal(s.clilocs(lee).at(-1), 1150369);
  const out = [...s.world.mobiles.values()].find((one) => one.npc && one.name === 'Dobbin');
  assert.ok(out, 'in the pen');
  assert.ok(s.world.forbidden?.('harm', lee, out), 'cannot be hurt');
  // Over a restart (its timer gone), it is back in the broker's keeping, still for sale.
  const after = await magincia(s.restart());
  const dobbin = () =>
    [...after.s.world.mobiles.values()].filter((one) => one.npc && one.name === 'Dobbin');
  assert.equal(dobbin().length, 0, 'not left in the pen');
  const kept = after.s.world.scriptData.get('magincia-bazaar')!.get('stall:0:F-1') as {
    broker: { animals: { name: string }[] };
  };
  assert.deepEqual(
    kept.broker.animals.map((one) => one.name),
    ['Dobbin'],
  );
  // Seen again, its time runs out as it should.
  const lee2 = after.s.enter(lee.serial);
  after.bank(lee2, 0);
  after.useBroker(lee2, 'F-1');
  after.press(lee2, 200);
  assert.equal(dobbin().length, 1);
  after.s.clock.advance(121_000);
  assert.equal(dobbin().length, 0);
  void s;
});

test('an animal broker: a pet bought, asked first, into the buyer’s stables', async () => {
  const { s, being, bank, bazaar, says, press, useBroker, lease } = await magincia();
  const pat = s.person(1, 'Pat', 3700, 2200);
  const lee = s.person(3, 'Lee', 3700, 2202);
  lease(pat, 'F-1');
  bazaar.manage(being(pat), 0, 'F-1', { hire: 'animal' });
  bank(lee, 5000);
  const pets = s.world.services.get('pets') as unknown as {
    adopt(pet: Being, master: Being): void;
    board(pet: Being, master: Being): number;
    stalled(master: Being): { id: number; name: string }[];
  };
  const horse = s.npcs.spawn('horse', { map: 0, x: 3700, y: 2201, z: 0 }, 0)!;
  s.scripts.being(horse).rename('Dobbin');
  pets.adopt(s.scripts.being(horse), being(pat));
  const id = pets.board(s.scripts.being(horse), being(pat));
  assert.equal(bazaar.stock(being(pat), 0, 'F-1', { pet: { id, price: 1500 } }), undefined);
  useBroker(lee, 'F-1');
  press(lee, 200); // VIEW
  s.clock.advance(121_000);
  assert.equal(
    [...s.world.mobiles.values()].some((one) => one.npc && one.name === 'Dobbin'),
    false,
    'back in the broker’s keeping',
  );
  // Bought, asked first: into Lee's stables.
  press(lee, 300); // BUY
  assert.ok(says(lee, 1150375, 1150372, 1150373, 1150374));
  press(lee, 1); // ACCEPT
  assert.equal(s.clilocs(lee).at(-1), 1150380);
  assert.deepEqual(
    pets.stalled(being(lee)).map((one) => one.name),
    ['Dobbin'],
  );
});

test("the town's messages: a button that counts them, the list, one read and deleted; a week, then gone", async () => {
  const { s, being, town, says, press, layout } = await magincia();
  const pat = s.person(1, 'Pat', 3700, 2200);
  town.message(pat.serial, { title: 1150676, body: 1150674 });
  town.message(pat.serial, { body: 1150430, args: 'A-1\tFelucca', expires: Date.now() + DAY });
  assert.ok(says(pat, 1150425), '~1_COUNT~ Messages');
  const list = town.messages(pat.serial);
  assert.equal(list.length, 2);
  assert.equal(list[0]!.body, 1150430, 'soonest to expire first');
  assert.ok(list.every((one) => typeof one.id === 'number'));
  // Closed, the button comes back while any wait.
  press(pat, 0);
  assert.ok(says(pat, 1150425));
  press(pat, 1); // the list
  assert.ok(says(pat, 1150430, 1150676));
  press(pat, 1); // wide
  assert.ok(/\{ resizepic 0 0 9400 514 441 \}/.test(layout(pat)), 'the wide list');
  press(pat, 1001); // the second: the warehouse's
  assert.ok(says(pat, 1150432, 1150433, 1150674));
  press(pat, 2); // DELETE NOW
  assert.deepEqual(
    town.messages(pat.serial).map((one) => one.body),
    [1150430],
  );
  assert.ok(says(pat, 1150425), 'back to the list');
  // A day on, the other has expired, and is let go.
  const real = Date.now;
  Date.now = () => real() + DAY + 1000;
  try {
    s.clock.advance(61_000);
    assert.deepEqual(town.messages(pat.serial), []);
  } finally {
    Date.now = real;
  }
  // Kept from before messages had numbers: given one, and a week from when it came.
  const store = s.world.scriptData.get('new-magincia')!;
  store.set(`messages:${pat.serial}`, [{ body: 'Old words', at: Date.now() }]);
  const [old] = town.messages(pat.serial);
  assert.equal(typeof old?.id, 'number');
  assert.equal(town.deleteMessage(pat.serial, old!.id!), true);
  assert.equal(town.deleteMessage(pat.serial, old!.id!), false);
  void being;
});
