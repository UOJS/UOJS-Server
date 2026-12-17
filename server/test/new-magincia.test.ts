import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import { createLogger } from '../src/log.ts';
import { loadContent } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import { maginciaOf, maginciaProblem } from '../src/world/magincia.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { TileMatrix } from '../src/world/tile-matrix.ts';
import { World } from '../src/world/world.ts';
import { scene, withLuck } from './support/scene.ts';

const DAY = 86_400_000;
const HEIGHT = 4096;
const BLOCKS_HIGH = HEIGHT >> 3;
/** A map wide enough for Magincia, bare but for a fixture on each tile given. */
function felucca(fixtures: readonly (readonly [number, number])[], width = 3840): TileMatrix {
  const blocks = (width >> 3) * BLOCKS_HIGH;
  const index = Buffer.alloc(blocks * 12, 0xff);
  const entries: Buffer[] = [];
  fixtures.forEach(([x, y], i) => {
    const entry = Buffer.alloc(7);
    entry.writeUInt16LE(0x4fd, 0);
    entry.writeUInt8(x & 7, 2);
    entry.writeUInt8(y & 7, 3);
    entries.push(entry);
    const block = (x >> 3) * BLOCKS_HIGH + (y >> 3);
    index.writeInt32LE(i * 7, block * 12);
    index.writeInt32LE(7, block * 12 + 4);
  });
  return new TileMatrix(HEIGHT, Buffer.alloc(blocks * 196), index, Buffer.concat(entries));
}
const OLD_TOWN = [
  [3702, 2183],
  [3719, 2095],
  [3735, 2073],
] as const;
const NEW_TOWN = [
  [3716, 2069],
  [3725, 2061],
  [3690, 2246],
] as const;

describe('which Magincia the world has', () => {
  test("the map tells: the old town's buildings, or New Magincia's; neither (the ruins' years, or a map too small)", () => {
    assert.equal(maginciaOf(felucca(OLD_TOWN)), 'old magincia');
    assert.equal(maginciaOf(felucca(NEW_TOWN)), 'new magincia');
    assert.equal(maginciaOf(felucca([])), undefined, 'the ruins: neither');
    assert.equal(maginciaOf(felucca([...OLD_TOWN, ...NEW_TOWN])), undefined);
    assert.equal(maginciaOf(felucca([], 64)), undefined);
    assert.equal(maginciaOf(undefined), undefined);
  });

  test('a world has the Magincia of its map, and of its era where the map does not tell; and is warned where they disagree', () => {
    const world = new World([
      { id: 0, name: 'Felucca', fileIndex: 0, width: 3840, height: HEIGHT },
    ]);
    assert.deepEqual([world.maginciaOnMap, world.magincia], [undefined, 'old magincia']);
    world.setEra('hs', { by: 'a test', backup: null });
    assert.equal(world.magincia, 'new magincia');
    world.map(0).tiles = felucca(OLD_TOWN);
    assert.deepEqual([world.maginciaOnMap, world.magincia], ['old magincia', 'old magincia']);
    assert.match(maginciaProblem('old magincia', 'hs')!, /as it was before it fell/);
    assert.match(
      maginciaProblem('new magincia', 'sa')!,
      /New Magincia, which came after Stygian Abyss/,
    );
    assert.equal(maginciaProblem('new magincia', 'hs'), undefined);
    assert.equal(maginciaProblem('old magincia', 'aos'), undefined);
    assert.equal(maginciaProblem(undefined, 'hs'), undefined);
  });

  test("what is of one Magincia alone is read only where the map has that one; what is of a Haven is the Haven's business", async () => {
    const dir = await mkdtemp(join(tmpdir(), 'uojs-magincia-'));
    try {
      const town = (place?: string, more: Record<string, unknown> = {}) => ({
        name: 'Magincia',
        map: 0,
        guarded: true,
        rects: [[3652, 2094, 160, 180]],
        ...(place ? { place } : {}),
        ...more,
      });
      await writeFile(
        join(dir, 'regions.json'),
        JSON.stringify([
          town('old magincia', { until: 'hs' }),
          town('new magincia', { since: 'hs' }),
          { name: 'New Haven', map: 1, guarded: true, rects: [[1, 1, 1, 1]], place: 'new haven' },
        ]),
      );
      const list = (file: string, place?: string) => ({
        file,
        maps: [0, 1],
        type: 'Static',
        graphic: 1,
        spots: [[3700, 2200, 0]],
        ...(place ? { place } : {}),
      });
      await writeFile(
        join(dir, 'decoration.json'),
        JSON.stringify({
          lists: [
            list('RunUO signs.cfg', 'old magincia'),
            list('Britannia/magincia.cfg', 'new magincia'),
            list('Trammel/magincia.cfg'),
          ],
        }),
      );
      const log = createLogger('silent');
      const read = (magincia?: 'old magincia' | 'new magincia') => {
        const content = loadContent(dir, log, 'new haven', magincia);
        return [
          content.regions.map((r) => `${r.name} ${r.place ?? ''}`.trim()),
          content.decoration?.lists.map((l) => l.file),
        ];
      };
      assert.deepEqual(read('old magincia'), [
        ['Magincia old magincia', 'New Haven new haven'],
        ['RunUO signs.cfg', 'Trammel/magincia.cfg'],
      ]);
      assert.deepEqual(read('new magincia'), [
        ['Magincia new magincia', 'New Haven new haven'],
        ['Britannia/magincia.cfg', 'Trammel/magincia.cfg'],
      ]);
      // Where the map does not tell, both, and the era chooses between them.
      assert.equal(read()[0]!.length, 3);
      assert.ok(
        log
          .recent()
          .some((entry) =>
            /^2 regions and lists of decoration left out: they are for New Magincia/.test(
              entry.message,
            ),
          ),
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

interface Lottery {
  status(): {
    era: boolean;
    plots: {
      plot: string;
      map: number;
      state: string;
      tickets: number;
      entrants: number;
      winner?: string;
    }[];
  };
  buyTickets(by: Being, map: number, plot: string, count: number): number | string | undefined;
  draw(map?: number, plot?: string): number;
  restart(map?: number, plot?: string): number;
  letsBuild(by: Being, map: number, tiles: readonly { x: number; y: number }[]): boolean;
  built(by: Being, map: number, tiles: readonly { x: number; y: number }[]): void;
  message(serial: number, message: { body: number | string; args?: string }): void;
  credit(serial: number, gold: number): void;
}
interface Bazaar {
  status(): {
    stalls: {
      stall: string;
      map: number;
      owner?: string;
      broker?: string;
      bids: number;
      topBid: number;
      balance?: number;
      stock?: number;
    }[];
    nextAvailable: number;
    stored: number;
  };
  bid(
    by: Being,
    map: number,
    stall: string | undefined,
    amount: number,
  ): string | number | undefined;
  retract(by: Being): boolean;
  setMatch(by: Being, amount: number): string | number | undefined;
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
  trade(
    by: Being,
    map: number,
    stall: string,
    entry: number,
    side: 'buy' | 'sell',
    amount: number,
  ): string | number | undefined;
  claimStorage(by: Being): string | number | undefined;
}

/** A world of an era whose map 0 is as large as Felucca, with Magincia's region from High Seas, every character on an account of their own. */
async function magincia(era: EraKey = 'hs', accounts: Record<string, number[]> = {}) {
  const s = scene();
  const map = s.world.map(0);
  map.width = 6144;
  map.height = 4096;
  s.world.setEra(era, { by: 'a test', backup: null });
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
      accountOf: (serial: number) =>
        Object.entries(accounts).find(([, serials]) => serials.includes(serial))?.[0] ??
        `account${serial}`,
      accounts: (name: string) =>
        (accounts[name] ?? [Number(name.replace('account', ''))]).filter((serial) =>
          s.world.characters.has(serial),
        ),
      accountCreated: () => Date.now() - 400 * DAY,
    },
  } as never);
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const bank = (m: Mobile, gold: number): void => void being(m).bankBox.add(0x0eed, gold);
  const banked = (m: Mobile): number => being(m).bankBox.gold;
  const lottery = s.world.services.get('new-magincia') as unknown as Lottery | undefined;
  const bazaar = s.world.services.get('magincia-bazaar') as unknown as Bazaar | undefined;
  const everything = (where: Thing | undefined): Thing[] =>
    (where?.contents() ?? []).flatMap((one) => [one, ...everything(one)]);
  return { s, being, bank, banked, lottery, bazaar, everything };
}

describe("New Magincia's housing lottery (High Seas, Publish 70)", () => {
  test('it is High Seas’: no lottery, no bazaar before', async () => {
    const { lottery, bazaar } = await magincia('sa');
    assert.equal(lottery, undefined);
    assert.equal(bazaar, undefined);
  });

  test('twenty-two plots on each facet; a north plot is 10,000 a ticket and one to an account, a south one 2,000 and as many as one likes, from the bank', async () => {
    const { s, being, bank, banked, lottery } = await magincia();
    assert.ok(lottery);
    // The test world has Felucca alone.
    assert.equal(lottery.status().plots.length, 22);
    assert.ok(lottery.status().plots.every((one) => one.state === 'lottery'));
    const pat = s.person(1, 'Pat', 3700, 2100);
    bank(pat, 30_000);
    assert.equal(lottery.buyTickets(being(pat), 0, 'C-2', 1), undefined);
    assert.equal(banked(pat), 20_000);
    assert.equal(lottery.buyTickets(being(pat), 0, 'C-2', 1), 1150475, 'one to an account');
    assert.equal(lottery.buyTickets(being(pat), 0, 'C-1', 5), undefined, 'a south plot: five');
    assert.equal(banked(pat), 10_000);
    assert.equal(lottery.buyTickets(being(pat), 0, 'C-1', 6), 1150479, 'not enough in the bank');
    assert.equal(banked(pat), 10_000);
    const c1 = lottery.status().plots.find((one) => one.plot === 'C-1')!;
    assert.deepEqual([c1.tickets, c1.entrants], [5, 1]);
    assert.ok(s.events.some((one) => one.type === 'new-magincia.ticket'));
  });

  test("the draw: a ticket's chance each; the winner claims a writ, builds on the plot with it, and the plot is let go", async () => {
    const { s, being, bank, lottery, everything } = await magincia();
    const pat = s.person(1, 'Pat', 3700, 2100);
    const sam = s.person(2, 'Sam', 3702, 2100);
    bank(pat, 10_000);
    bank(sam, 10_000);
    lottery!.buyTickets(being(pat), 0, 'C-1', 1);
    lottery!.buyTickets(being(sam), 0, 'C-1', 4);
    // The roll falls among Sam's four tickets.
    assert.equal(
      withLuck(0.9, () => lottery!.draw(0, 'C-1')),
      1,
    );
    const c1 = () => lottery!.status().plots.find((one) => one.plot === 'C-1')!;
    assert.deepEqual([c1().state, c1().winner], ['won', 'Sam']);
    // Sam is shown the winner's window, and claims the deed.
    const [serial, open] = [...sam.gumps.entries()].at(-1)!;
    s.answer(sam, serial, open.typeId, 1);
    const writ = everything(being(sam).pack).find((one) => one.kind === 'writ of lease');
    assert.ok(writ, 'the writ is in the pack');
    assert.equal(c1().state, 'leased');
    const tiles = [
      { x: 3690, y: 2130 },
      { x: 3695, y: 2135 },
    ];
    assert.equal(lottery!.letsBuild(being(sam), 0, tiles), true);
    assert.equal(lottery!.letsBuild(being(pat), 0, tiles), false, 'not without the writ');
    assert.equal(
      lottery!.letsBuild(being(sam), 0, [...tiles, { x: 3600, y: 2130 }]),
      false,
      'not off the plot',
    );
    lottery!.built(being(sam), 0, tiles);
    assert.equal(c1().state, 'free');
    assert.equal(writ.data['expired'], true, 'the writ is spent');
    // Let go, anyone may build there.
    assert.equal(lottery!.letsBuild(being(pat), 0, tiles), true);
    assert.ok(s.events.some((one) => one.type === 'new-magincia.built'));
  });

  test('a draw nobody bought into begins again at once; with that turned off it ends with nothing won, and staff may begin it again', async () => {
    const { s, lottery } = await magincia();
    const sw1 = () => lottery!.status().plots.find((one) => one.plot === 'SW-1')!;
    lottery!.draw(0, 'SW-1');
    assert.equal(sw1().state, 'lottery', 'offered again, as the game does');
    s.scripts.setSetting('system:new-magincia', 'restartUnsold', false);
    lottery!.draw(0, 'SW-1');
    assert.equal(sw1().state, 'ended');
    assert.equal(lottery!.restart(0, 'SW-1'), 1);
    assert.equal(sw1().state, 'lottery');
  });

  test("gold owed to one not in the game goes to the bank as they come in; the town's messages wait for them", async () => {
    const { s, being, banked, lottery } = await magincia();
    lottery!.credit(7, 3000);
    lottery!.message(7, { body: 1150430, args: 'A-1\tFelucca' });
    const lee = s.person(7, 'Lee', 3700, 2100);
    s.world.events.emit('player.enter', { serial: lee.serial, name: lee.name });
    assert.equal(banked(lee), 3000);
    assert.ok(lee.gumps.size > 0, 'the messages are shown');
    void being;
  });
});

describe("New Magincia's places", () => {
  test("its moongate is New Magincia's from High Seas; its gardeners and the bazaar's signs stand; the stall sign says its auction", async () => {
    for (const era of ['sa', 'hs'] as const) {
      const { s, lottery } = await magincia(era);
      const gates = (
        s.world.services.get('public-moongates') as unknown as {
          gates(): { map: number; towns: { name: string }[] }[];
        }
      ).gates();
      const names = gates.find((one) => one.map === 0)?.towns.map((one) => one.name) ?? [];
      assert.equal(names.includes('New Magincia'), era === 'hs', era);
      assert.equal(names.includes('Magincia'), era !== 'hs', era);
      if (era !== 'hs') continue;
      assert.equal((lottery!.status() as unknown as { gardeners: number }).gardeners, 2);
      const sign = s.world.items
        .at(0, 3717, 2196)
        .map((one) => s.scripts.thing(one))
        .find((one) => one.kind === 'bazaar stall sign');
      assert.ok(sign, "stall A-1's sign");
      assert.equal(sign.data['stall'], 'A-1');
      const stone = s.world.items
        .at(0, 3683, 2134)
        .map((one) => s.scripts.thing(one))
        .find((one) => one.kind === 'magincia plot stone');
      assert.equal(stone?.data['plot'], 'C-1');
    }
  });
});

describe("New Magincia's stones and signs, laid too low", () => {
  test('a plot stone or stall sign sunk under its height (laid where the map was misread) is put back on its spot, its posts too', async () => {
    const { s } = await magincia('hs');
    const at = (x: number, y: number, kind: string) =>
      s.world.items
        .at(0, x, y)
        .map((one) => s.scripts.thing(one))
        .find((one) => one.kind === kind)!;
    const stone = at(3683, 2134, 'magincia plot stone');
    const sign = at(3717, 2196, 'bazaar stall sign');
    const [stoneZ, signZ] = [stone.spot!.z ?? 0, sign.spot!.z ?? 0];
    assert.ok(stoneZ > 4 && signZ > 4, `heights to sink below: ${stoneZ}, ${signZ}`);
    const pole = s.world.items
      .at(0, 3717, 2196)
      .map((one) => s.scripts.thing(one))
      .find((one) => one.serial !== sign.serial)!;
    for (const one of [stone, sign, pole])
      one.place({ map: 0, x: one.spot!.x, y: one.spot!.y, z: 0 });
    await s.scripts.load(null);
    assert.equal(at(3683, 2134, 'magincia plot stone').serial, stone.serial, 'the same stone');
    assert.equal(s.scripts.thing(s.world.items.get(stone.serial)!).spot!.z, stoneZ);
    assert.equal(s.scripts.thing(s.world.items.get(sign.serial)!).spot!.z, signZ);
    assert.equal(s.scripts.thing(s.world.items.get(pole.serial)!).spot!.z, signZ, 'its pole');
  });
});
describe('the New Magincia Bazaar (High Seas)', () => {
  test('bids: thousands, held from the bank, one to an account; the highest wins, the rest are paid back', async () => {
    const { s, being, bank, banked, bazaar } = await magincia();
    assert.ok(bazaar);
    assert.equal(bazaar.status().stalls.length, 50);
    const pat = s.person(1, 'Pat', 3700, 2200);
    const sam = s.person(2, 'Sam', 3700, 2201);
    bank(pat, 10_000);
    bank(sam, 10_000);
    assert.match(String(bazaar.bid(being(pat), 0, 'A-1', 1500)), /multiple of 1,000/);
    assert.equal(bazaar.bid(being(pat), 0, 'A-1', 3000), undefined);
    assert.equal(banked(pat), 7000);
    // A new bid takes the old one's place.
    assert.equal(bazaar.bid(being(pat), 0, 'A-1', 4000), undefined);
    assert.equal(banked(pat), 6000);
    assert.equal(bazaar.bid(being(sam), 0, 'A-1', 2000), undefined);
    bazaar.endAuction(0, 'A-1');
    const a1 = () => bazaar.status().stalls.find((one) => one.stall === 'A-1' && one.map === 0)!;
    assert.equal(a1().owner, 'Pat');
    assert.equal(banked(sam), 10_000, 'the loser is paid back');
    assert.equal(banked(pat), 6000);
    assert.ok(s.events.some((one) => one.type === 'magincia-bazaar.won'));
  });

  test("a match bid keeps the stall; without one, a next-available bid takes it, and the broker's goods go to the warehouse", async () => {
    const { s, being, bank, banked, bazaar, everything } = await magincia();
    const pat = s.person(1, 'Pat', 3700, 2200);
    const sam = s.person(2, 'Sam', 3700, 2201);
    bank(pat, 20_000);
    bank(sam, 20_000);
    bazaar!.bid(being(pat), 0, 'B-1', 1000);
    bazaar!.endAuction(0, 'B-1');
    assert.equal(bazaar!.setMatch(being(pat), 5000), undefined);
    assert.equal(banked(pat), 14_000);
    bazaar!.bid(being(sam), 0, undefined, 3000);
    bazaar!.endAuction(0, 'B-1');
    const b1 = () => bazaar!.status().stalls.find((one) => one.stall === 'B-1' && one.map === 0)!;
    assert.equal(b1().owner, 'Pat', 'kept: the match was enough');
    assert.equal(bazaar!.status().nextAvailable, 1, 'the next-available bid waits');
    // Pat hires a commodity broker and stocks it with ingots.
    assert.equal(bazaar!.manage(being(pat), 0, 'B-1', { hire: 'commodity', style: 1 }), undefined);
    const ingots = being(pat).give(0x1bf2, 100)!;
    assert.equal(bazaar!.stock(being(pat), 0, 'B-1', { add: ingots }), undefined);
    assert.equal(ingots.exists, false);
    // The match now 2,000 (5,000 less the 3,000 matched): not enough against 4,000.
    bazaar!.retract(being(sam));
    bazaar!.bid(being(sam), 0, undefined, 4000);
    bazaar!.endAuction(0, 'B-1');
    assert.equal(b1().owner, 'Sam');
    assert.equal(bazaar!.status().stored, 1, "Pat's ingots are in the warehouse");
    assert.equal(bazaar!.claimStorage(being(pat)), undefined);
    const deed = everything(being(pat).pack).find((one) => one.kind === 'commodity deed');
    assert.equal((deed?.data['commodity'] as { amount: number } | undefined)?.amount, 100);
  });

  test("a deleted renter's lease passes to another character of the account; with none it ends, and a deleted bidder's bid is gone", async () => {
    const { s, being, bank, bazaar } = await magincia('hs', { shared: [1, 3] });
    const pat = s.person(1, 'Pat', 3700, 2200);
    const kit = s.person(3, 'Kit', 3700, 2202);
    const sam = s.person(2, 'Sam', 3700, 2201);
    const lee = s.person(4, 'Lee', 3700, 2203);
    const ray = s.person(5, 'Ray', 3700, 2204);
    for (const one of [pat, sam, lee, ray]) bank(one, 20_000);
    const stall = (id: string) =>
      bazaar!.status().stalls.find((one) => one.stall === id && one.map === 0)!;
    const lease = (who: Mobile, id: string): void => {
      bazaar!.bid(being(who), 0, id, 1000);
      bazaar!.endAuction(0, id);
      bazaar!.manage(being(who), 0, id, { hire: 'commodity', style: 1 });
      bazaar!.stock(being(who), 0, id, { add: being(who).give(0x1bf2, 100)! });
    };
    const deleteCharacter = (who: Mobile): void => {
      s.world.remove(who);
      s.world.deleteCharacter(who.serial);
    };
    lease(pat, 'D-1');
    lease(sam, 'D-2');
    bazaar!.bid(being(lee), 0, 'D-3', 2000);
    bazaar!.bid(being(ray), 0, undefined, 3000);
    assert.equal(stall('D-3').bids, 1);
    assert.equal(bazaar!.status().nextAvailable, 1);

    deleteCharacter(pat);
    assert.equal(stall('D-1').owner, 'Kit', 'the account keeps the lease');
    assert.equal(stall('D-1').stock, 100, 'and its broker and stock');
    deleteCharacter(sam);
    assert.equal(stall('D-2').owner, undefined, 'nobody of the account left: the lease ends');
    assert.equal(stall('D-2').broker, undefined);
    assert.equal(bazaar!.status().stored, 0, 'nothing kept for nobody to claim');
    deleteCharacter(lee);
    deleteCharacter(ray);
    assert.equal(stall('D-3').bids, 0);
    assert.equal(bazaar!.status().nextAvailable, 0);
    assert.ok(being(kit));
  });

  test("a commodity broker sells into a deed from the buyer's bank and buys from their pack, five in a hundred its own", async () => {
    const { s, being, bank, banked, bazaar, everything } = await magincia();
    const pat = s.person(1, 'Pat', 3700, 2200);
    const lee = s.person(3, 'Lee', 3700, 2202);
    bank(pat, 10_000);
    bank(lee, 10_000);
    bazaar!.bid(being(pat), 0, 'C-1', 1000);
    bazaar!.endAuction(0, 'C-1');
    bazaar!.manage(being(pat), 0, 'C-1', { hire: 'commodity', name: 'Pat’s Ingots' });
    bazaar!.stock(being(pat), 0, 'C-1', { add: being(pat).give(0x1bf2, 50)!, deposit: 2000 });
    assert.equal(
      bazaar!.stock(being(pat), 0, 'C-1', {
        prices: { entry: 0, sellPrice: 10, sellLimit: 5, buyPrice: 8, buyLimit: 100 },
      }),
      undefined,
    );
    assert.equal(
      bazaar!.trade(being(lee), 0, 'C-1', 0, 'buy', 46),
      'The broker does not have so many for sale.',
    );
    assert.equal(bazaar!.trade(being(lee), 0, 'C-1', 0, 'buy', 20), undefined);
    assert.equal(banked(lee), 9800);
    const stall = () =>
      bazaar!.status().stalls.find((one) => one.stall === 'C-1' && one.map === 0)!;
    assert.equal(stall().balance, 2000 + 190, 'the price less five in a hundred');
    assert.equal(stall().stock, 30);
    const deed = everything(being(lee).pack).find((one) => one.kind === 'commodity deed');
    assert.equal((deed?.data['commodity'] as { amount: number } | undefined)?.amount, 20);
    // Lee sells ten back from the deed.
    assert.equal(bazaar!.trade(being(lee), 0, 'C-1', 0, 'sell', 10), undefined);
    assert.equal(banked(lee), 9880);
    assert.equal(stall().balance, 2190 - 84, 'the price and five in a hundred more');
    assert.equal(stall().stock, 40);
    assert.ok(s.events.some((one) => one.type === 'magincia-bazaar.traded'));
    // Prices that are refused are not set: a broker never buys at what it sells for, or more.
    assert.equal(
      bazaar!.stock(being(pat), 0, 'C-1', { prices: { entry: 0, sellPrice: 5, buyPrice: 8 } }),
      'The price you buy at must be less than the price you sell at.',
    );
    assert.equal(
      bazaar!.trade(being(lee), 0, 'C-1', 0, 'buy', 10),
      undefined,
      'still sold at ten each',
    );
    assert.equal(banked(lee), 9780);
  });
});
