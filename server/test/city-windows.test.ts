import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { readGump } from '@uojs/protocol';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump } from '../src/world/interaction.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { scene, withLuck } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('city-windows');

/**
 * The game's own windows of the loyalty cities and New Magincia, as a player
 * is shown them and answers them, each held to the golden
 * `goldens/windows/city-windows.txt`: City Loyalty (declaring and renouncing
 * citizenship, the titles and one to obtain), the guard captain's banner and
 * which way it hangs, the city stone, its bulletin board and the office
 * offered; the Minister of Trade's note, his trade offer, the cancelling of
 * an order, Slim's note and a city book; New Magincia's writ of lease, won
 * and read.
 */

const DAY = 86_400_000;
const GOLD = 0x0eed;

/** The wall clock, held at noon of a summer's day of High Seas: the windows' dates are the same on every run. */
const realNow = Date.now;
const NOON = Date.UTC(2014, 6, 15, 12);
beforeEach(() => {
  Date.now = () => NOON;
});
afterEach(() => {
  Date.now = realNow;
});

interface Loyalty {
  setGovernor(city: string, serial: number | null): string;
  setTreasury(city: string, gold: number): void;
  standing(who: Being, city: string): { love: number };
  status(): {
    cities: {
      key: string;
      stone: number | null;
      things: Record<string, number>;
      deal: { deal: string } | null;
      election: { candidates: { serial: number; endorsements: number; votes: number }[] } | null;
    }[];
  };
  declare(who: Being, city: string): void;
  setStanding(who: Being, city: string, to: Record<string, number>): void;
  showLoyalty(who: Being): void;
  place(): number;
  runElection(city: string, stage: string): string;
  menu(viewer: Being, target: Being): { cliloc: number; enabled?: boolean; run(): void }[];
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; enabled?: boolean; run(): void }[];
}
interface Trades {
  useMinister(minister: Being, by: Being): void;
  menu(viewer: Being, target: Being): { cliloc: number; run(): void }[];
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; run(): void }[];
  readNote(by: Being): void;
  readBook(book: Thing, by: Being): void;
  takeOrder(by: Being, minister: Being): void;
}

/** A world of High Seas whose one map stands for Trammel, with Britain's and Trinsic's regions. */
async function cities(era: EraKey = 'hs') {
  const s = scene();
  const map = s.world.map(0);
  map.width = 6144;
  map.height = 4096;
  s.world.setEra(era, { by: 'a test', backup: null });
  const town = (name: string, rects: number[][]) => ({
    name,
    map: 0,
    kind: 'town',
    guarded: true,
    rects,
  });
  (s.world.content.regions as unknown[]).push(
    town('Britain', [
      [1416, 1498, 324, 279],
      [1385, 1538, 31, 239],
      [1416, 1777, 324, 60],
    ]),
    town('Trinsic', [
      [1816, 2664, 283, 231],
      [2040, 2840, 60, 40],
    ]),
  );
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      accountOf: (serial: number) => `account${serial}`,
      accountCreated: () => Date.now() - 400 * DAY,
    },
  });
  await s.scripts.load(null);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const cl = s.world.services.get('city-loyalty') as unknown as Loyalty;
  const ct = s.world.services.get('city-trades') as unknown as Trades;
  const bank = (m: Mobile, gold: number): void => {
    for (let left = gold; left > 0; left -= 60_000)
      being(m).bankBox.add(GOLD, Math.min(60_000, left));
  };
  const press = (m: Mobile, button: number): void => {
    const [serial, open] = [...m.gumps.entries()].at(-1)!;
    s.answer(m, serial, open.typeId, button);
  };
  const britain = () => cl.status().cities.find((c) => c.key === 'britain')!;
  /** A citizen of Britain at a spot, with so much love there. */
  const citizen = (serial: number, name: string, love: number, x = 1450, y = 1690): Mobile => {
    const m = s.person(serial, name, x, y);
    cl.declare(being(m), 'britain');
    cl.setStanding(being(m), 'britain', { love });
    return m;
  };
  return { s, being, cl, ct, bank, press, britain, citizen };
}

const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
/** Types into the window last opened (its first box) and presses a button. */
async function type(m: Mobile, words: string, button = 1): Promise<void> {
  await settle();
  const [serial, open] = [...m.gumps.entries()].at(-1)!;
  answerGump(m, serial, open.typeId, { button, switches: [], text: new Map([[1, words]]) });
  await settle();
}
/** Presses a button of the window last opened, and lets what waits on it run. */
async function pressed(m: Mobile, button: number): Promise<void> {
  await settle();
  const [serial, open] = [...m.gumps.entries()].at(-1)!;
  answerGump(m, serial, open.typeId, { button, switches: [], text: new Map() });
  await settle();
}

describe('City Loyalty', () => {
  test('the City Loyalty window: a citizenship declared and renounced, the titles and one to obtain', async () => {
    const { s, being, cl, bank, press } = await cities();
    const m = s.person(1, 'Pat', 1450, 1690);
    const pat = being(m);
    cl.showLoyalty(pat);
    // The first city's gem: its declaration, cancelled, then made.
    press(m, 1);
    press(m, 2);
    press(m, 1);
    press(m, 1);
    // A citizen's window: the titles, the first of them short of funds, then not loyal enough, then to be had.
    press(m, 1);
    press(m, 1);
    press(m, 1);
    bank(m, 20_000);
    press(m, 1);
    press(m, 1);
    cl.setStanding(pat, 'moonglow', { love: 250 });
    press(m, 1);
    press(m, 2);
    // Renounced: the window says how long until another.
    cl.showLoyalty(pat);
    press(m, 2);
    press(m, 1);
    assert.ok(m.gumps.size > 0, 'the City Loyalty window, renounced');
  });

  test("the guard captain's banner, offered to an Adored citizen", async () => {
    const { s, being, cl, bank, press } = await cities();
    cl.place();
    s.clock.advance(1100);
    const m = s.person(1, 'Pat', 1450, 1690);
    cl.declare(being(m), 'britain');
    cl.setStanding(being(m), 'britain', { love: 30_000 });
    bank(m, 600_000);
    const captain = s.world
      .mobilesInRange(0, 1417, 1715, 2)
      .find((one) => one.npc && /captain/.test(one.name))!;
    cl.menu(being(m), s.scripts.being(captain))
      .find((e) => e.cliloc === 1152366)!
      .run();
    press(m, 1);
    assert.ok(
      being(m)
        .pack!.contents()
        .some((one) => one.kind === 'city banner deed'),
    );
  });

  test('a city banner in a corner of two walls: which way it hangs, asked', async () => {
    const s = scene();
    const terrain = testTerrain();
    s.world.tileData = terrain.data;
    s.world.map(0).tiles = terrain.tiles;
    const { index, data } = buildMultiFiles();
    s.world.multis = MultiData.parse(index, data);
    s.world.setEra('hs', { by: 'a test', backup: null });
    s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
    await s.scripts.load(null);
    const owner = s.person(1, 'Owner', 40, 46);
    const being = (m: Mobile): Being => s.scripts.being(m);
    const deed = being(owner).give('stone-and-plaster house deed', 1)!;
    s.scripts.use(owner, s.world.items.get(deed.serial)!);
    s.pick(owner, { x: 40, y: 44 });
    s.world.relocate(owner, {
      x: 40,
      y: 40,
      z: s.scripts.engine.standableZ({ map: 0, x: 40, y: 40 }) ?? 0,
    });
    const cl = s.world.services.get('city-loyalty') as unknown as Loyalty;
    cl.declare(being(owner), 'britain');
    cl.setStanding(being(owner), 'britain', { love: 250 });
    const banner = being(owner).give('city banner deed', 1)!;
    banner.set('city', 'britain');
    s.scripts.use(owner, s.world.items.get(banner.serial)!);
    s.pick(owner, { x: 39, y: 39 });
    assert.ok(owner.gumps.size > 0, 'which way, asked');
  });

  test('the city stone, before an election and in one; its bulletin board; the office offered', async () => {
    const { s, being, cl, press, britain } = await cities();
    cl.place();
    s.clock.advance(1100);
    const m = s.person(1, 'Pat', 1450, 1690);
    const pat = being(m);
    cl.declare(pat, 'britain');
    const stone = s.world.items.get(britain().stone!)!;
    const at = stone.place as { x: number; y: number; z: number };
    s.world.relocate(m, { x: at.x + 1, y: at.y, z: at.z, map: 0 });
    s.scripts.use(m, stone);
    cl.runElection('britain', 'start');
    s.scripts.use(m, stone);
    // The board, with the governor's news and a citizen's post.
    const kept = s.world.scriptData.get('city-loyalty')?.get('city:britain') as Record<
      string,
      unknown
    >;
    s.world.setScriptData('city-loyalty', 'city:britain', {
      ...kept,
      news: { headline: 'Market day', body: 'The market opens at dawn.', by: 'Gov', at: NOON },
      posts: [{ serial: m.serial, name: 'Pat', text: 'Fresh bread for sale.', at: NOON }],
    });
    const board = s.world.items.get(britain().things['board']!)!;
    const near = board.place as { x: number; y: number; z: number };
    s.world.relocate(m, { x: near.x + 1, y: near.y, z: near.z, map: 0 });
    s.scripts.use(m, board);
    // Elected: the office offered at the stone.
    const now = s.world.scriptData.get('city-loyalty')?.get('city:britain') as Record<
      string,
      unknown
    >;
    s.world.setScriptData('city-loyalty', 'city:britain', {
      ...now,
      elect: { serial: m.serial, name: 'Pat', until: NOON + 7 * DAY },
    });
    cl.thingMenu(pat, s.scripts.thing(stone))
      .find((e) => e.cliloc === 1154068)!
      .run();
    press(m, 1);
    assert.equal(
      (s.world.scriptData.get('city-loyalty')?.get('city:britain') as { governor?: unknown })
        .governor !== undefined,
      true,
    );
  });
});

describe('City Loyalty, its government', () => {
  test("the governor's windows from the stone's menu: the inventory and the herald's donations, a trade deal, a citizen's title, the news; a post on the board", async () => {
    const { s, being, cl, britain, citizen } = await cities();
    cl.place();
    s.clock.advance(1100);
    const gov = citizen(1, 'Gov', 30_000, 1447, 1694);
    const pat = citizen(2, 'Pat', 500, 1448, 1694);
    cl.setGovernor('britain', gov.serial);
    cl.setTreasury('britain', 2_500_000);
    // A gift for the governor, given to the herald.
    const herald = s.world
      .mobilesInRange(0, 1446, 1694, 3)
      .find((one) => one.npc && /herald/.test(one.name))!;
    const gift = s.give(gov, 0x0e21, 5);
    lift(s.world, gov, gift.serial, 5);
    drop(s.world, gov, gift.serial, 0, 0, 0, herald.serial);
    const stone = s.scripts.thing(s.world.items.get(britain().stone!)!);
    const run = (cliloc: number): void =>
      cl
        .thingMenu(being(gov), stone)
        .find((e) => e.cliloc === cliloc)!
        .run();
    // Open Inventory: no boxes placed; the donations, and the bandages taken.
    run(1154277);
    await pressed(gov, 1);
    await pressed(gov, 1);
    assert.ok(
      being(gov)
        .pack!.contents()
        .some((one) => one.graphic === 0x0e21),
      'taken into the pack',
    );
    // Open Trade Deal: the Guild of Arcane Arts.
    run(1154031);
    await pressed(gov, 1);
    assert.equal(britain().deal?.deal, 'guild of arcane arts');
    // Grant Citizen Title: Pat, made Brave.
    run(1154018);
    await settle();
    s.pick(gov, pat);
    await type(gov, 'Brave');
    assert.equal(
      (being(pat).saved['cityLoyalty'] as { custom?: { title: string } }).custom?.title,
      'Brave',
    );
    // Set Headline.
    run(1154913);
    await type(gov, 'Market day');
    // A post on the board, by Pat.
    const board = s.world.items.get(britain().things['board']!)!;
    const near = board.place as { x: number; y: number; z: number };
    s.world.relocate(pat, { x: near.x + 1, y: near.y, z: near.z, map: 0 });
    s.scripts.use(pat, board);
    await pressed(pat, 1);
    await type(pat, 'Fresh bread for sale.');
    const posts = (
      s.world.scriptData.get('city-loyalty')?.get('city:britain') as { posts: { text: string }[] }
    ).posts;
    assert.deepEqual(
      posts.map((one) => one.text),
      ['Fresh bread for sale.'],
    );
  });

  test('an election at the stone: nominating, the nominees endorsed, the candidates voted for, a withdrawal asked first', async () => {
    const { s, being, cl, britain, citizen } = await cities();
    cl.place();
    s.clock.advance(1100);
    cl.runElection('britain', 'start');
    const stone = s.world.items.get(britain().stone!)!;
    const at = stone.place as { x: number; y: number; z: number };
    const alice = citizen(1, 'Alice', 30_000, at.x + 1, at.y);
    const cal = citizen(3, 'Cal', 2000, at.x + 1, at.y + 1);
    // Alice nominates herself.
    s.scripts.use(alice, stone);
    await pressed(alice, 1);
    // Cal looks at the nominees, and endorses her.
    s.scripts.use(cal, stone);
    await pressed(cal, 2);
    await pressed(cal, 1);
    await pressed(cal, 1);
    assert.equal(britain().election?.candidates[0]?.endorsements, 1);
    // Alice thinks of withdrawing, and does not.
    s.scripts.use(alice, stone);
    await pressed(alice, 2);
    await pressed(alice, 3);
    await pressed(alice, 2);
    assert.equal(britain().election?.candidates.length, 1);
    // Voting: Cal casts his vote for her.
    cl.runElection('britain', 'voting');
    s.scripts.use(cal, stone);
    await pressed(cal, 2);
    await pressed(cal, 1);
    await pressed(cal, 1);
    assert.equal(britain().election?.candidates[0]?.votes, 1);
    void being;
  });
});

describe('City Trades', () => {
  test("the Minister of Trade's note and his offer; a trade order cancelled; Slim's note; a city book", async () => {
    const { s, being, cl, ct, press } = await cities();
    cl.place();
    s.clock.advance(1100);
    s.npcs.spawn('blacksmith', { map: 0, x: 1450, y: 1700, z: 0 }, 0);
    const m = s.person(1, 'Pat', 1436, 1758);
    const pat = being(m);
    const minister = s.scripts.being(
      s.world.mobilesInRange(0, 1436, 1760, 2).find((one) => one.npc && /minister/.test(one.name))!,
    );
    ct.useMinister(minister, pat);
    ct.menu(pat, minister)
      .find((e) => e.cliloc === 1114453)!
      .run();
    withLuck(0.6, () => press(m, 1));
    const crate = pat.pack!.contents().find((one) => one.kind === 'trade order crate')!;
    ct.thingMenu(pat, crate)
      .find((e) => e.cliloc === 1151727)!
      .run();
    press(m, 2);
    press(m, 0);
    ct.readNote(pat);
    for (const city of ['britain', 'skara brae']) {
      const book = pat.give('loyalty book', 1)!;
      book.set('city', city);
      ct.readBook(book, pat);
    }
    assert.ok(crate.exists, 'kept: the cancelling was cancelled');
  });

  test("a bag dropped into the minister's crate: how many of each it holds to give, asked", async () => {
    const { s, being, cl, britain } = await cities();
    cl.place();
    s.clock.advance(1100);
    const m = s.person(1, 'Pat', 1436, 1758);
    // A backpack: the one container the test world knows without the client's tile data.
    const bag = being(m).give(0x0e75, 1)!;
    bag.add(0x1bf2, 7);
    bag.add(0x1bd7, 3);
    lift(s.world, m, bag.serial, 1);
    drop(s.world, m, bag.serial, 0, 0, 0, britain().things['crate']!);
    await type(m, '5');
    assert.equal(
      cl.standing(being(m), 'britain').love,
      30,
      'the three boards given (five asked), no ingots',
    );
  });
});

describe('New Magincia', () => {
  test('a writ of lease: the winner told and claiming it, then reading it, before and after it is spent', async () => {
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
        accountOf: (serial: number) => `account${serial}`,
        accountCreated: () => Date.now() - 400 * DAY,
      },
    });
    await s.scripts.load(null);
    const lottery = s.world.services.get('new-magincia') as unknown as {
      buyTickets(by: Being, map: number, plot: string, count: number): unknown;
      draw(map?: number, plot?: string): number;
      built(by: Being, map: number, tiles: readonly { x: number; y: number }[]): void;
      writWindow(writ: Thing, by: Being): void;
    };
    const sam = s.person(2, 'Sam', 3702, 2100);
    const samb = s.scripts.being(sam);
    samb.bankBox.add(GOLD, 10_000);
    lottery.buyTickets(samb, 0, 'C-1', 1);
    withLuck(0.5, () => lottery.draw(0, 'C-1'));
    const [serial, open] = [...sam.gumps.entries()].at(-1)!;
    s.answer(sam, serial, open.typeId, 1);
    const writ = samb.pack!.contents().find((one) => one.kind === 'writ of lease')!;
    lottery.writWindow(writ, samb);
    lottery.built(samb, 0, [{ x: 3690, y: 2130 }]);
    lottery.writWindow(writ, samb);
    assert.equal(writ.data['expired'], true);
  });
});

/** A world of High Seas with New Magincia on a map as large as Felucca, every character on an account of their own. */
async function magincia() {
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
      accountOf: (serial: number) => `account${serial}`,
      accountCreated: () => Date.now() - 400 * DAY,
    },
  });
  await s.scripts.load(null);
  const lottery = s.world.services.get('new-magincia') as unknown as {
    buyTickets(by: Being, map: number, plot: string, count: number): unknown;
    message(
      serial: number,
      message: { title?: string; body: number | string; args?: string },
    ): void;
  };
  const bazaar = s.world.services.get('magincia-bazaar') as unknown as {
    endAuction(map?: number, stall?: string): number;
    manage(by: Being, map: number, stall: string, what: Record<string, unknown>): unknown;
    stock(by: Being, map: number, stall: string, what: Record<string, unknown>): unknown;
  };
  /** The client's numbers of the buttons of the window last sent someone, in the order drawn. */
  const replies = (m: Mobile): number[] =>
    [
      ...readGump([...s.packets(m, 0xb0), ...s.packets(m, 0xdd)].at(-1)!).layout.matchAll(
        /\{ button -?\d+ -?\d+ \d+ \d+ 1 0 (\d+) \}/g,
      ),
    ].map((one) => Number(one[1]));
  const thingAt = (x: number, y: number, kind: string): ItemRecord =>
    s.world.items.at(0, x, y).find((one) => s.scripts.thing(one).kind === kind)!;
  /** Presses a button of the window last opened, with words typed in its boxes (by their order) and switches on. */
  const answer = async (
    m: Mobile,
    button: number,
    typed: Record<number, string> = {},
    switches: number[] = [],
  ): Promise<void> => {
    await settle();
    const ids = [
      ...readGump([...s.packets(m, 0xb0), ...s.packets(m, 0xdd)].at(-1)!).layout.matchAll(
        /\{ textentry (?:\S+ ){5}(\d+) \d+ \}/g,
      ),
    ].map((one) => Number(one[1]));
    const [serial, open] = [...m.gumps.entries()].at(-1)!;
    answerGump(m, serial, open.typeId, {
      button,
      switches,
      text: new Map(Object.entries(typed).map(([at, words]) => [ids[Number(at)]!, words])),
    });
    await settle();
  };
  return { s, lottery, bazaar, replies, thingAt, answer };
}

describe('New Magincia, its lottery and its bazaar', () => {
  test("a lottery stone's tickets bought, and the town's messages: the button, the list over pages, one read and deleted", async () => {
    const { s, lottery, replies, thingAt } = await magincia();
    const pat = s.person(1, 'Pat', 3683, 2135);
    s.scripts.being(pat).bankBox.add(GOLD, 10_000);
    s.scripts.use(pat, thingAt(3683, 2134, 'magincia plot stone'));
    await type(pat, '2', replies(pat)[0]);
    assert.ok(s.clilocs(pat).includes(1150480), 'the tickets bought');
    const town = lottery as unknown as { messages(serial: number): { body: number | string }[] };
    // Eight: two pages of the list, six to a page.
    for (const stall of ['A-1', 'A-2', 'B-1', 'B-2', 'C-1', 'C-2', 'D-1', 'D-2'])
      lottery.message(pat.serial, {
        title: `Stall ${stall}`,
        body: 1150430,
        args: `${stall}	Felucca`,
      });
    await pressed(pat, 1); // the little button: the list
    await pressed(pat, 1006); // the seventh, on the second page: read
    await pressed(pat, 2); // DELETE NOW: back to the list
    assert.equal(town.messages(pat.serial).length, 7);
    await pressed(pat, 0); // closed: the little button again, while any wait
    assert.equal(pat.gumps.size, 1, 'the button');
  });

  test("a stall's sign: a bid, won; the renter's stall and its giving up, asked; its broker to its renter and a customer, a trade asked first", async () => {
    const { s, bazaar, thingAt, answer } = await magincia();
    const pat = s.person(1, 'Pat', 3717, 2197);
    const lee = s.person(3, 'Lee', 3718, 2197);
    const [patb, leeb] = [s.scripts.being(pat), s.scripts.being(lee)];
    patb.bankBox.add(GOLD, 10_000);
    leeb.bankBox.add(GOLD, 10_000);
    const sign = thingAt(3717, 2196, 'bazaar stall sign');
    /** The auction's end, which is drawn by lot within its hours, held where the sign tells the same each run. */
    const endsIn = (hours: number): void => {
      const key = 'stall:0:A-1';
      const kept = s.world.scriptData.get('magincia-bazaar')?.get(key) as Record<string, unknown>;
      s.world.setScriptData('magincia-bazaar', key, { ...kept, endsAt: NOON + hours * 3_600_000 });
    };
    // A bid of 2,000 on the stall, from its sign: MY STALL BID, typed in its box; won.
    endsIn(12);
    s.scripts.use(pat, sign);
    await answer(pat, 4); // MY STALL BID
    await answer(pat, 2, { 0: '2000' }); // BID ON THIS STALL
    bazaar.endAuction(0, 'A-1');
    // Its renter's sign: giving it up, asked, and not.
    endsIn(170);
    s.scripts.use(pat, sign);
    await answer(pat, 3); // MY STALL LEASE
    await answer(pat, 4); // ABANDON LEASE: asked
    await answer(pat, 0); // not
    const owner = () =>
      (s.world.scriptData.get('magincia-bazaar')?.get('stall:0:A-1') as { owner?: number }).owner;
    assert.equal(owner(), pat.serial, 'still leased');
    // A broker of commodities, stocked with ingots and priced.
    withLuck(0.5, () => bazaar.manage(patb, 0, 'A-1', { hire: 'commodity', style: 0 }));
    bazaar.stock(patb, 0, 'A-1', { add: patb.give(0x1bf2, 50)!, deposit: 2000 });
    bazaar.stock(patb, 0, 'A-1', {
      prices: { entry: 0, sellPrice: 10, sellLimit: 5, buyPrice: 8, buyLimit: 100 },
    });
    const broker = s.world
      .mobilesInRange(0, 3717, 2197, 8)
      .find((one) => one.npc && /broker/i.test(s.scripts.being(one).kind))!;
    assert.ok(broker, 'the broker stands');
    // To its renter: 1,000 more into its account (Deposit Funds, the third box).
    s.scripts.usedBeing(pat, broker);
    await answer(pat, 4, { 2: '1000' });
    // To a customer: two ingots bought (the first row picked), the trade asked first.
    s.scripts.usedBeing(lee, broker);
    await answer(lee, 500, { 0: '2' }, [2]);
    await answer(lee, 1);
    assert.equal(leeb.bankBox.gold, 10_000 - 20);
  });
});
