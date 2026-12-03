import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { TradeConfirmed } from '../scripts/game/features/new-magincia/bazaar.ts';
import { scene } from './support/scene.ts';
import { lotWindow } from '../scripts/game/features/new-magincia/index.ts';

/** The bazaar trades only what the customer confirmed, at its price; a bid changed from another character keeps the old one when it cannot be paid. */

const DAY = 86_400_000;
interface Bazaar {
  bid(
    by: Being,
    map: number,
    stall: string | undefined,
    amount: number,
  ): string | number | undefined;
  endAuction(map?: number, stall?: string): number;
  status(): { stalls: { stall: string; map: number; bids: number; topBid: number }[] };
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
  trade(
    by: Being,
    map: number,
    stall: string,
    entry: number,
    side: 'buy' | 'sell',
    amount: number,
    confirmed?: TradeConfirmed,
  ): string | number | undefined;
}

async function magincia(accountOf: (serial: number) => string = (serial) => `account${serial}`) {
  const s = scene();
  const map = s.world.map(0);
  map.width = 6144;
  map.height = 4096;
  s.world.setEra('hs', { by: 'a test', backup: null });
  (s.world.content.regions as unknown[]).push({
    name: 'Magincia',
    map: 0,
    kind: 'town',
    guarded: true,
    rects: [[3615, 2025, 205, 285]],
    since: 'hs',
  });
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      accountOf,
      accountCreated: () => Date.now() - 400 * DAY,
    },
  });
  await s.scripts.load(null);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const bank = (m: Mobile, gold: number): void => void being(m).bankBox.add(0x0eed, gold);
  const banked = (m: Mobile): number => being(m).bankBox.gold;
  const bazaar = s.world.services.get('magincia-bazaar') as unknown as Bazaar;
  return { s, being, bank, banked, bazaar };
}

test('a trade confirmed at one price does not go through at another, nor on another commodity', async () => {
  const { s, being, bank, banked, bazaar } = await magincia();
  const pat = s.person(1, 'Pat', 3700, 2200);
  const lee = s.person(3, 'Lee', 3700, 2202);
  bank(pat, 10_000);
  bank(lee, 10_000);
  bazaar.bid(being(pat), 0, 'C-1', 1000);
  bazaar.endAuction(0, 'C-1');
  bazaar.manage(being(pat), 0, 'C-1', { hire: 'commodity' });
  bazaar.stock(being(pat), 0, 'C-1', { add: being(pat).give(0x1bf2, 50)!, deposit: 2000 });
  const copper = being(pat).give(0x1bf2, 50)!;
  copper.setHue(0x973);
  assert.equal(bazaar.stock(being(pat), 0, 'C-1', { add: copper }), undefined);
  bazaar.stock(being(pat), 0, 'C-1', { prices: { entry: 0, sellPrice: 10, sellLimit: 0 } });
  bazaar.stock(being(pat), 0, 'C-1', { prices: { entry: 1, sellPrice: 5, sellLimit: 0 } });
  // The second commodity as the customer's window showed it.
  const record = s.world.scriptData.get('magincia-bazaar')!.get('stall:0:C-1') as {
    broker: { commodities: { graphic: number; hue: number; kind?: string }[] };
  };
  const second = record.broker.commodities[1]!;
  const confirmed: TradeConfirmed = {
    graphic: second.graphic,
    hue: second.hue,
    ...(second.kind !== undefined ? { kind: second.kind } : {}),
    price: 5,
  };
  // Lee confirms ten copper at five; the renter raises the price meanwhile.
  bazaar.stock(being(pat), 0, 'C-1', { prices: { entry: 1, sellPrice: 500, sellLimit: 0 } });
  assert.equal(bazaar.trade(being(lee), 0, 'C-1', 1, 'buy', 10, confirmed), 1150158);
  assert.equal(banked(lee), 10_000, 'nothing taken');
  // Put back at five, but the ingots taken away: the copper are now first, and the press's number is another's.
  bazaar.stock(being(pat), 0, 'C-1', { prices: { entry: 1, sellPrice: 5, sellLimit: 0 } });
  assert.equal(bazaar.stock(being(pat), 0, 'C-1', { remove: 0 }), undefined);
  assert.equal(
    bazaar.trade(being(lee), 0, 'C-1', 1, 'buy', 10, confirmed),
    undefined,
    'the copper, found',
  );
  assert.equal(banked(lee), 9950, 'at the price confirmed');
  // A commodity no longer there.
  const ingots: TradeConfirmed = { graphic: 0x1bf2, hue: 0, price: 10 };
  assert.equal(bazaar.trade(being(lee), 0, 'C-1', 0, 'buy', 1, ingots), 1150244);
});

test('a bid changed from another character of the account, not paid for, leaves the old bid standing', async () => {
  const { s, being, bank, banked, bazaar } = await magincia(() => 'one account');
  const pat = s.person(1, 'Pat', 3700, 2200);
  const alt = s.person(2, 'Alt', 3700, 2201);
  bank(pat, 10_000);
  bank(alt, 1_000);
  assert.equal(bazaar.bid(being(pat), 0, 'A-1', 5000), undefined);
  assert.equal(banked(pat), 5000);
  // The alt has not 6,000 of its own: refused, and Pat's bid stands.
  assert.equal(bazaar.bid(being(alt), 0, 'A-1', 6000), 1150252);
  const a1 = () => bazaar.status().stalls.find((one) => one.stall === 'A-1' && one.map === 0)!;
  assert.equal(a1().bids, 1);
  assert.equal(a1().topBid, 5000);
  assert.equal(banked(pat), 5000, 'not paid back');
  // With the gold, the alt's bid takes its place and Pat is paid back.
  bank(alt, 5000);
  assert.equal(bazaar.bid(being(alt), 0, 'A-1', 6000), undefined);
  assert.equal(a1().bids, 1);
  assert.equal(a1().topBid, 6000);
  assert.equal(banked(pat), 10_000);
  assert.equal(banked(alt), 0);
});

test('a lottery nobody bought into begins again at once; the setting off, it waits for staff', async () => {
  const { s } = await magincia();
  const lottery = s.world.services.get('new-magincia') as unknown as {
    draw(map?: number, plot?: string): number;
    status(): { plots: { plot: string; map: number; state: string }[] };
  };
  const sw1 = () => lottery.status().plots.find((one) => one.plot === 'SW-1' && one.map === 0)!;
  lottery.draw(0, 'SW-1');
  assert.equal(sw1().state, 'lottery', 'offered again');
  s.scripts.setSetting('system:new-magincia', 'restartUnsold', false);
  lottery.draw(0, 'SW-1');
  assert.equal(sw1().state, 'ended');
});

test("a writ of lease leads the travelling spells to its plot, says the shard, and is read in the client's words", async () => {
  const { s, being } = await magincia();
  const m = s.person(1, 'Pat', 3700, 2200);
  const writ = being(m).give('writ of lease', 1)!;
  writ.set('plot', 'SW-1');
  writ.set('facet', 0);
  const lottery = s.world.services.get('new-magincia') as unknown as {
    travelMark(thing: unknown): { map: number; x: number; y: number; z: number } | undefined;
  };
  const mark = lottery.travelMark(writ);
  assert.ok(mark && mark.map === 0 && mark.x > 3600 && mark.y > 2000, JSON.stringify(mark));
  assert.equal(lottery.travelMark(being(m).give(0x0eed, 1)!), undefined, 'gold is no rune');
  const lines = (
    s.world.services.get('tooltips') as unknown as {
      item(thing: unknown): { cliloc: number; args?: string }[];
    }
  ).item(writ);
  assert.ok(
    lines.some((one) => one.cliloc === 1150546),
    'Shard: ~1_SHARDNAME~',
  );
  s.scripts.use(m, s.world.items.get(writ.serial)!);
  assert.ok([...m.gumps.values()].length > 0, 'the writ is read');
});

test("a lottery stone's window is the game's: its own words by number, on its own backing", () => {
  const view = {
    facet: 'Trammel',
    plot: 'C-2',
    sold: 4,
    north: true,
    mine: 1,
    price: 10_000,
    mayBuy: false,
    days: 3,
  };
  const clilocs = (one: typeof view) =>
    lotWindow(one)
      .canvas()
      .parts.flatMap((part) =>
        'cliloc' in part && typeof part.cliloc === 'number' ? [part.cliloc] : [],
      );
  const north = clilocs(view);
  for (const cliloc of [
    1150460, 1150461, 1150462, 1150463, 1150464, 1150466, 1150468, 1150472, 1150475, 1150476,
    1150504,
  ])
    assert.ok(north.includes(cliloc), String(cliloc));
  const south = clilocs({ ...view, north: false, mine: 0, days: 0 });
  for (const cliloc of [1150465, 1150467, 1150477, 1150503])
    assert.ok(south.includes(cliloc), String(cliloc));
  const canvas = lotWindow(view).canvas();
  assert.deepEqual([canvas.width, canvas.height], [350, 380]);
  assert.ok(
    canvas.parts.some((part) => 'panel' in part && (part as { art?: number }).art === 9500),
  );
});
