import assert from 'node:assert/strict';
import { afterEach, describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { answerPrompt, answerTarget } from '../src/world/interaction.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { ratingOf, titleCliloc } from '../scripts/game/features/city-loyalty/_data.ts';
import { settled } from '../scripts/game/features/city-loyalty/index.ts';
import { scene, withLuck } from './support/scene.ts';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const GOLD = 0x0eed;

/** The clock the system reads, held where a test puts it. */
const realNow = Date.now;
let clock = realNow();
const setNow = (at: number): void => {
  clock = at;
  Date.now = () => clock;
};
afterEach(() => {
  Date.now = realNow;
});

interface Loyalty {
  standing(
    who: Being,
    city: string,
  ): { love: number; hate: number; neutrality: number; rating: string };
  rating(who: Being, city: string): string;
  citizenOf(who: Being): string | undefined;
  awardLove(who: Being, city: string, amount: number, tell?: boolean): void;
  awardHate(who: Being, city: string, amount: number): void;
  setStanding(who: Being, city: string, to: Record<string, number>): void;
  declare(who: Being, city: string): void;
  renounce(who: Being): void;
  buyTitle(who: Being, title: string): string | undefined;
  showLoyalty(who: Being): void;
  place(): number;
  unplace(): number;
  status(): {
    placed: boolean;
    cities: {
      key: string;
      stone: number | null;
      governor: { serial: number; name: string } | null;
      elect: { serial: number; name: string } | null;
      pending: boolean;
      term: number;
      treasury: number;
      deal: { deal: string } | null;
      trades: number;
      citizens: number;
      election: {
        stage: string;
        candidates: { serial: number; endorsements: number; votes: number }[];
      } | null;
    }[];
  };
  of(saved: Readonly<Record<string, unknown>>): {
    citizen: string | null;
    titles: string[];
    customTitle: string | null;
  };
  nominate(who: Being, city: string): string | undefined;
  endorse(who: Being, city: string, nominee: number, sure?: boolean): Promise<string | undefined>;
  vote(who: Being, city: string, candidate: number, sure?: boolean): Promise<string | undefined>;
  runElection(city: string, stage: string): string;
  electionTick(): void;
  setGovernor(city: string, serial: number | null): string;
  setTreasury(city: string, gold: number): void;
  openDeal(city: string, deal: string | undefined): string | undefined;
  useDeal(who: Being, city: string): void;
  bandageBonus(healer: Being): number;
  setCustomTitle(who: Being, city: string, text: string, by?: Being): string | undefined;
  beingTooltip(who: Being): readonly { cliloc: number; args?: string }[];
  menu(viewer: Being, target: Being): { cliloc: number; enabled?: boolean; run(): void }[];
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; enabled?: boolean; run(): void }[];
  announce(city: string, text: string | undefined): void;
}
interface Trades {
  carrying(who: Being): boolean;
  ambush(who: Being, only?: readonly string[]): number;
  takeOrder(by: Being, minister: Being): void;
  deliver(by: Being, minister: Being, crate: Thing): boolean;
  fence(by: Being, slim: Being, crate: Thing): boolean;
  fulfilled(crate: Thing): boolean;
  status(): {
    orders: {
      serial: number;
      origin: string;
      destination: string;
      distance: number;
      forfeit: boolean;
      filled: boolean;
    }[];
    slim: number;
  };
  of(saved: Readonly<Record<string, unknown>>): {
    completed: number;
    slim: number;
    canceled: number;
    carrying: boolean;
  };
}

/** A world of an era whose one map stands for Trammel (the cities' facet where there is no Trammel), with Britain's, Trinsic's and Moonglow's regions. */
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
    town('Moonglow', [
      [4278, 915, 300, 300],
      [4400, 1030, 200, 200],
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
  // This file's own scripts read without fault (others in the checkout are another test's business).
  assert.deepEqual(
    s.scripts.errors.filter((one) => /city|loyalty|trade/i.test(one.where)),
    [],
  );
  const being = (m: Mobile): Being => s.scripts.being(m);
  const cl = s.world.services.get('city-loyalty') as unknown as Loyalty | undefined;
  const ct = s.world.services.get('city-trades') as unknown as Trades | undefined;
  const bank = (m: Mobile, gold: number): void => {
    for (let left = gold; left > 0; left -= 60_000)
      being(m).bankBox.add(GOLD, Math.min(60_000, left));
  };
  const banked = (m: Mobile): number => being(m).bankBox.gold;
  const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
  const press = (m: Mobile, button: number): void => {
    const [serial, open] = [...m.gumps.entries()].at(-1)!;
    s.answer(m, serial, open.typeId, button);
  };
  /** A citizen of Britain, standing there. */
  const citizen = (serial: number, name: string, love = 0) => {
    const m = s.person(serial, name, 1450, 1690);
    cl!.declare(being(m), 'britain');
    if (love) cl!.setStanding(being(m), 'britain', { love });
    return m;
  };
  const things = (city: string) =>
    (
      cl!.status().cities.find((c) => c.key === city) as unknown as {
        things: Record<string, number | null>;
      }
    ).things;
  return { s, being, cl, ct, bank, banked, settle, press, citizen, things };
}

describe('City Loyalty (High Seas, Publishes 74 to 86)', () => {
  test("it is High Seas': nothing before", async () => {
    const { cl, ct } = await cities('sa');
    assert.equal(cl, undefined);
    assert.equal(ct, undefined);
  });

  test('the ratings: the largest of love, hate and neutrality, by its own steps', () => {
    assert.equal(ratingOf({ love: 0, hate: 0, neutrality: 0 }), 'Unknown');
    assert.equal(ratingOf({ love: 249, hate: 0, neutrality: 0 }), 'Unknown');
    assert.equal(ratingOf({ love: 250, hate: 0, neutrality: 0 }), 'Commended');
    assert.equal(ratingOf({ love: 1000, hate: 0, neutrality: 0 }), 'Respected');
    assert.equal(ratingOf({ love: 25000, hate: 0, neutrality: 0 }), 'Adored');
    assert.equal(ratingOf({ love: 1_000_000, hate: 0, neutrality: 0 }), 'Venerated');
    assert.equal(ratingOf({ love: 100, hate: 600, neutrality: 0 }), 'Disliked');
    assert.equal(ratingOf({ love: 100, hate: 1_000_000, neutrality: 0 }), 'Abhorred');
    assert.equal(ratingOf({ love: 100, hate: 50, neutrality: 1000 }), 'Distrusted');
    assert.equal(
      ratingOf({ love: 500, hate: 0, neutrality: 500 }),
      'Esteemed',
      'a tie goes to love',
    );
  });

  test('love won turns a seventy-fifth of hate to neutrality; hate won turns a seventy-fifth of love to hate (not of hate)', async () => {
    const { s, being, cl } = await cities();
    const pat = being(s.person(1, 'Pat', 1450, 1690));
    cl!.setStanding(pat, 'britain', { love: 7500, hate: 750 });
    cl!.awardLove(pat, 'britain', 100);
    assert.deepEqual(
      (({ love, hate, neutrality }) => ({ love, hate, neutrality }))(cl!.standing(pat, 'britain')),
      { love: 7600, hate: 740, neutrality: 10 },
    );
    cl!.awardHate(pat, 'britain', 50);
    assert.deepEqual(
      (({ love, hate, neutrality }) => ({ love, hate, neutrality }))(cl!.standing(pat, 'britain')),
      { love: 7499, hate: 891, neutrality: 10 },
    );
    assert.ok(s.clilocs(s.world.mobiles.get(1)!).includes(1152320), 'worthy of praise');
    assert.ok(s.clilocs(s.world.mobiles.get(1)!).includes(1152321), 'worthy of censure');
    assert.ok(
      s.events.some((e) => e.type === 'city-loyalty.rating' && e.data['rating'] === 'Honored'),
    );
  });

  test('every day neutrality fades by a fiftieth, hate by a hundredth, and love by a seventy-fifth for one away forty hours', () => {
    const start = Date.UTC(2014, 0, 1);
    const kept = {
      cities: { britain: { love: 7500, hate: 1000, neutrality: 500 } },
      decayedAt: start,
      seen: start,
    };
    // Seen within forty hours of each day: love is kept.
    const one = settled({ ...kept, seen: start + DAY }, start + DAY);
    assert.deepEqual(one.cities!.britain, { love: 7500, hate: 990, neutrality: 490 });
    // Away three days: love fades the second and third days.
    const three = settled(kept, start + 3 * DAY);
    assert.equal(three.cities!.britain!.love, 7500 - 100 - 98);
    assert.equal(three.decayedAt, start + 3 * DAY);
  });

  test('citizenship: declared with no rating needed, its title given; renounced, titles go and a week passes before another', async () => {
    const { s, being, cl } = await cities();
    const m = s.person(1, 'Pat', 1450, 1690);
    const pat = being(m);
    cl!.showLoyalty(pat);
    assert.ok(m.gumps.size > 0, 'the City Loyalty window');
    cl!.declare(pat, 'britain');
    assert.equal(cl!.citizenOf(pat), 'britain');
    const title = titleCliloc('britain', 'citizen', false);
    assert.equal(title, 1152755);
    assert.ok((pat.saved['rewardTitles'] as number[]).includes(title));
    assert.ok(s.clilocs(m).includes(1073625));
    cl!.declare(pat, 'trinsic');
    assert.equal(cl!.citizenOf(pat), 'britain', 'one city');
    cl!.renounce(pat);
    assert.equal(cl!.citizenOf(pat), undefined);
    assert.ok(!(pat.saved['rewardTitles'] as number[]).includes(title));
    cl!.declare(pat, 'trinsic');
    assert.equal(cl!.citizenOf(pat), undefined, 'not for a week');
    setNow(Date.now() + 7 * DAY + 1000);
    cl!.declare(pat, 'trinsic');
    assert.equal(cl!.citizenOf(pat), 'trinsic');
    assert.ok(
      s.events.some((e) => e.type === 'city-loyalty.citizen' && e.data['declared'] === false),
    );
  });

  test("a citizen's titles: from the bank to the treasury, at the rating each asks, and the donation wins love", async () => {
    const { being, cl, bank, banked, citizen } = await cities();
    const m = citizen(1, 'Pat');
    const pat = being(m);
    bank(m, 120_000);
    assert.equal(cl!.buyTitle(pat, 'knight'), 'loyalty', 'Commended is needed');
    cl!.setStanding(pat, 'britain', { love: 250 });
    assert.equal(cl!.buyTitle(pat, 'knight'), undefined);
    assert.equal(banked(m), 110_000);
    assert.ok(
      (pat.saved['rewardTitles'] as number[]).includes(titleCliloc('britain', 'knight', false)),
    );
    assert.equal(cl!.status().cities.find((c) => c.key === 'britain')!.treasury, 10_000);
    assert.equal(cl!.standing(pat, 'britain').love, 250 + 40);
    cl!.setStanding(pat, 'britain', { love: 1000 });
    assert.equal(cl!.buyTitle(pat, 'baron'), 'gold', 'not enough in the bank');
    assert.equal(banked(m), 110_000, 'and nothing taken');
  });

  test('the herald: gold dropped on him goes to the treasury for a point of love each 250; other gifts are kept for the governor', async () => {
    const { s, being, cl, citizen } = await cities();
    cl!.place();
    s.clock.advance(1100);
    const m = citizen(1, 'Pat');
    const herald = s.world
      .mobilesInRange(0, 1446, 1694, 3)
      .find((one) => one.npc && /herald/.test(one.name));
    assert.ok(herald, 'the herald stands by the stone');
    being(m).moveTo({ map: 0, x: 1447, y: 1694, z: 0 });
    const coins = s.give(m, GOLD, 5000);
    lift(s.world, m, coins.serial, 5000);
    drop(s.world, m, coins.serial, 0, 0, 0, herald.serial);
    assert.equal(cl!.status().cities.find((c) => c.key === 'britain')!.treasury, 5000);
    assert.equal(cl!.standing(being(m), 'britain').love, 20);
    assert.ok(s.clilocs(m).includes(1152926));
    const gift = s.give(m, 0x0e21, 5);
    lift(s.world, m, gift.serial, 5);
    drop(s.world, m, gift.serial, 0, 0, 0, herald.serial);
    assert.ok(s.events.some((e) => e.type === 'city-loyalty.donated'));
  });

  test("from Time of Legends the herald's Donate Gold takes a donation from the bank, as gold given him does", async () => {
    const { s, being, cl, citizen, bank, banked } = await cities('tol');
    cl!.place();
    s.clock.advance(1100);
    const m = citizen(1, 'Pat');
    bank(m, 8000);
    const herald = s.world
      .mobilesInRange(0, 1446, 1694, 3)
      .find((one) => one.npc && /herald/.test(one.name))!;
    const menu = (
      s.world.services.get('city-loyalty') as unknown as {
        menu(viewer: Being, target: Being): { cliloc: number; run(): void }[];
      }
    ).menu(being(m), being(herald));
    assert.deepEqual(
      menu.map((one) => one.cliloc),
      [1156237],
    );
    menu[0]!.run();
    answerPrompt(m, m.serial, m.promptRequest!.id, true, '9000');
    assert.ok(s.clilocs(m).includes(1155867), 'more than the bank holds');
    menu[0]!.run();
    answerPrompt(m, m.serial, m.promptRequest!.id, true, '5000');
    assert.equal(banked(m), 3000);
    assert.equal(cl!.status().cities.find((c) => c.key === 'britain')!.treasury, 5000);
    assert.equal(cl!.standing(being(m), 'britain').love, 20);
  });

  test('before Time of Legends the herald has no Donate Gold', async () => {
    const { s, being, cl, citizen } = await cities();
    cl!.place();
    s.clock.advance(1100);
    const m = citizen(1, 'Pat');
    const herald = s.world
      .mobilesInRange(0, 1446, 1694, 3)
      .find((one) => one.npc && /herald/.test(one.name))!;
    const menu = (
      s.world.services.get('city-loyalty') as unknown as {
        menu(viewer: Being, target: Being): { cliloc: number }[];
      }
    ).menu(being(m), being(herald));
    assert.deepEqual(menu, []);
  });

  test("bulk orders handed in within a city and a champion spawn's creatures win love", async () => {
    const { s, being, cl, settle } = await cities();
    const m = s.person(1, 'Pat', 1450, 1690);
    s.world.events.emit('bulkorder.completed', {
      serial: 1,
      name: 'Pat',
      trade: 'Blacksmith',
      points: 10,
      gold: 3200,
    });
    assert.equal(cl!.standing(being(m), 'britain').love, 32);
    s.world.events.emit('bulkorder.completed', {
      serial: 1,
      name: 'Pat',
      trade: 'Blacksmith',
      points: 10,
      gold: 300,
    });
    assert.equal(cl!.standing(being(m), 'britain').love, 42, 'ten at the least');
    // A citizen of Trinsic kills a champion's creature of the third rank far away: Trinsic's love.
    cl!.declare(being(m), 'trinsic');
    const rat = s.npcs.spawn('raider', { map: 0, x: 1452, y: 1690, z: 0 }, 0);
    assert.ok(rat);
    const victim = s.scripts.being(rat);
    victim.data['championSpawn'] = 'test';
    victim.data['championRank'] = 2;
    victim.damage(1, being(m));
    victim.slay(being(m));
    await settle();
    s.clock.advance(100);
    await settle();
    assert.equal(cl!.standing(being(m), 'trinsic').love, 4);
  });

  test('an election: nominations of the Adored, endorsements, a week of voting by the Respected, the most votes wins and accepts office', async () => {
    const { s, being, cl, citizen, press } = await cities();
    cl!.place();
    s.clock.advance(1100);
    setNow(Date.UTC(2014, 5, 1, 8));
    cl!.electionTick();
    const britain = () => cl!.status().cities.find((c) => c.key === 'britain')!;
    assert.equal(britain().election?.stage, 'nominating', 'begun on the first of June');
    const alice = citizen(1, 'Alice', 30_000);
    const bob = citizen(2, 'Bob', 26_000);
    const cal = citizen(3, 'Cal', 2000);
    const dee = citizen(4, 'Dee', 2000);
    const eve = citizen(5, 'Eve', 300);
    assert.equal(cl!.nominate(being(cal), 'britain'), 'adored');
    assert.equal(cl!.nominate(being(alice), 'britain'), undefined);
    assert.equal(cl!.nominate(being(bob), 'britain'), undefined);
    assert.equal(cl!.nominate(being(alice), 'britain'), 'account', 'nominated already');
    assert.equal(await cl!.endorse(being(cal), 'britain', 1, true), undefined);
    assert.equal(await cl!.endorse(being(cal), 'britain', 2, true), 'endorsed', 'once an account');
    assert.equal(
      await cl!.endorse(being(bob), 'britain', 1, true),
      'nominated',
      'a nominee endorses nobody',
    );
    // Bob is not endorsed within 24 hours: struck off.
    setNow(Date.now() + 25 * HOUR);
    cl!.electionTick();
    assert.deepEqual(
      britain().election!.candidates.map((c) => c.serial),
      [1],
    );
    assert.equal(await cl!.vote(being(dee), 'britain', 1, true), 'not voting');
    setNow(Date.now() + 7 * DAY);
    cl!.electionTick();
    assert.equal(britain().election?.stage, 'voting');
    assert.equal(await cl!.vote(being(eve), 'britain', 1, true), 'respected');
    assert.equal(await cl!.vote(being(dee), 'britain', 1, true), undefined);
    assert.equal(await cl!.vote(being(dee), 'britain', 1, true), 'voted');
    setNow(Date.now() + 7 * DAY);
    cl!.electionTick();
    assert.equal(britain().election, null);
    assert.equal(britain().elect?.serial, 1);
    // Alice accepts at the stone.
    const stone = s.scripts.thing(s.world.items.get(britain().stone!)!);
    const accept = cl!.thingMenu(being(alice), stone).find((e) => e.cliloc === 1154068)!;
    assert.equal(accept.enabled, true);
    accept.run();
    press(alice, 1);
    assert.equal(britain().governor?.serial, 1);
    assert.ok(s.events.some((e) => e.type === 'city-loyalty.governor' && e.data['governor'] === 1));
    // Not again this June.
    cl!.electionTick();
    assert.equal(britain().election, null);
  });

  test('ties: the most love at nomination, then the least hate, then the King chooses by lot', async () => {
    const { being, cl, citizen } = await cities();
    cl!.runElection('britain', 'start');
    const a = citizen(1, 'Ann', 30_000);
    const b = citizen(2, 'Ben', 30_000);
    const c = citizen(3, 'Cid', 2000);
    const d = citizen(4, 'Dot', 2000);
    cl!.setStanding(being(b), 'britain', { hate: 10 });
    cl!.nominate(being(a), 'britain');
    cl!.nominate(being(b), 'britain');
    await cl!.endorse(being(c), 'britain', 1, true);
    await cl!.endorse(being(d), 'britain', 2, true);
    cl!.runElection('britain', 'voting');
    cl!.runElection('britain', 'end');
    assert.equal(
      cl!.status().cities.find((x) => x.key === 'britain')!.elect?.serial,
      1,
      'the less hated',
    );
  });

  test("the governor's powers: titles that last their term, a trade deal from the treasury used by the Respected", async () => {
    const { s, being, cl, citizen } = await cities();
    const gov = citizen(1, 'Gov', 30_000);
    const pat = citizen(2, 'Pat', 1500);
    cl!.setGovernor('britain', 1);
    assert.equal(cl!.setCustomTitle(being(pat), 'britain', 'Brave', being(gov)), undefined);
    assert.deepEqual(cl!.beingTooltip(being(pat)), [{ cliloc: 1154017, args: 'Brave\tBritain' }]);
    assert.equal(cl!.openDeal('britain', 'guild of healers'), undefined);
    cl!.useDeal(being(pat), 'britain');
    assert.equal(cl!.bandageBonus(being(pat)), 5);
    assert.ok(s.clilocs(pat).includes(1154075));
    // A new term ends the title.
    cl!.setGovernor('britain', 2);
    assert.deepEqual(cl!.beingTooltip(being(pat)), []);
    // The deal's hours run out.
    setNow(Date.now() + 25 * HOUR);
    s.clock.advance(31_000);
    assert.equal(cl!.bandageBonus(being(pat)), 0);
  });

  test("a governor's trade deal costs 2,000,000 of the treasury, and is changed once a week; the warriors' gives hit chance as a property", async () => {
    const { s, being, cl, citizen } = await cities();
    citizen(1, 'Gov', 30_000);
    const pat = citizen(2, 'Pat', 1500);
    cl!.setGovernor('britain', 1);
    const stone = (() => {
      cl!.place();
      s.clock.advance(1100);
      const serial = cl!.status().cities.find((c) => c.key === 'britain')!.stone!;
      return s.scripts.thing(s.world.items.get(serial)!);
    })();
    const menu = cl!.thingMenu(being(s.world.mobiles.get(1)!), stone);
    assert.ok(menu.find((e) => e.cliloc === 1154031)!.enabled, 'Open Trade Deal for the governor');
    assert.equal(
      cl!.thingMenu(being(pat), stone).find((e) => e.cliloc === 1154031)!.enabled,
      false,
    );
    // Through the governor's own way (not staff's), the treasury must have it.
    cl!.setTreasury('britain', 2_500_000);
    assert.equal(cl!.openDeal('britain', "warriors' guild"), undefined);
    cl!.useDeal(being(pat), 'britain');
    assert.deepEqual(being(pat).data['laid trade deal'], { hitChance: 5 });
  });

  test('the guard captain: a banner for 250,000 to an Adored citizen, one a week; a raider arrested with his rope and brought back', async () => {
    const { s, being, cl, bank, banked, citizen, press, things } = await cities();
    cl!.place();
    s.clock.advance(1100);
    const m = citizen(1, 'Pat', 30_000);
    const captain = s.world
      .mobilesInRange(0, 1417, 1715, 2)
      .find((one) => one.npc && /captain/.test(one.name))!;
    assert.ok(captain);
    bank(m, 600_000);
    const banner = cl!.menu(being(m), s.scripts.being(captain)).find((e) => e.cliloc === 1152366)!;
    assert.equal(banner.enabled, true);
    banner.run();
    press(m, 1);
    assert.equal(banked(m), 350_000);
    const deed = being(m)
      .pack!.contents()
      .find((one) => one.kind === 'city banner deed');
    assert.ok(deed);
    assert.equal(deed.data['city'], 'britain');
    banner.run();
    assert.ok(s.clilocs(m).includes(1152364), 'a backlog: one a week');
    // The rope from the box at his feet, and a raider.
    being(m).moveTo({ map: 0, x: 1417, y: 1716, z: 0 });
    const box = s.scripts.thing(s.world.items.get(things('britain').box!)!);
    s.scripts.use(m, s.world.items.get(box.serial)!);
    assert.ok(s.clilocs(m).includes(1152263));
    const rope = being(m)
      .pack!.contents()
      .find((one) => one.kind === 'guardsmans rope')!;
    assert.ok(rope);
    const raider = s.npcs.spawn('raider', { map: 0, x: 1417, y: 1717, z: 0 }, 0)!;
    s.scripts.use(m, s.world.items.get(rope.serial)!);
    s.pick(m, raider);
    assert.ok(s.clilocs(m).includes(1152229), 'too strong yet');
    const r = s.scripts.being(raider);
    r.setHits(Math.floor(r.hitsMax / 20));
    s.scripts.use(m, s.world.items.get(rope.serial)!);
    s.pick(m, raider);
    assert.ok(s.clilocs(m).includes(1152236), 'arrested');
    const love = cl!.standing(being(m), 'britain').love;
    s.clock.advance(2100);
    assert.equal(cl!.standing(being(m), 'britain').love, love + 1000);
    assert.ok(
      s.events.some((e) => e.type === 'city-loyalty.arrest' && e.data['delivered'] === true),
    );
  });
});

describe("the loyalty cities' elections by the shard's clock", () => {
  type Running = { stage: string; month: string; nominationsEnd: number } | null;
  const electionOf = (cl: Loyalty, city = 'britain'): Running =>
    cl.status().cities.find((c) => c.key === city)!.election as unknown as Running;
  const nextOf = (cl: Loyalty): number | null =>
    (cl.status() as unknown as { nextElection: number | null }).nextElection;

  test('down over the first of June: begun as the server comes back within the week of nominations', async () => {
    setNow(Date.UTC(2026, 4, 20, 12));
    const { s, cl } = await cities();
    s.clock.advance(1_000);
    assert.equal(electionOf(cl!), null);
    assert.equal(nextOf(cl!), Date.UTC(2026, 5, 1), "the 1st of June, at UTC's midnight");
    // Back on the 5th: begun, as of the 1st, nominations to the 8th.
    setNow(Date.UTC(2026, 5, 5, 12));
    const again = s.restart();
    await again.scripts.load(null);
    again.clock.advance(1_000);
    const after = again.world.services.get('city-loyalty') as unknown as Loyalty;
    assert.equal(electionOf(after)?.stage, 'nominating');
    assert.equal(electionOf(after)?.month, '2026-06');
    assert.equal(electionOf(after)?.nominationsEnd, Date.UTC(2026, 5, 8));
    assert.equal(electionOf(after, 'moonglow')?.stage, 'nominating', 'in every city');
    // Not begun again that month, ended or not.
    again.clock.advance(61_000);
    assert.ok(after.runElection('britain', 'cancel'));
    again.clock.advance(61_000);
    assert.equal(electionOf(after), null);
  });

  test('down over the whole week of nominations: not begun until the next', async () => {
    setNow(Date.UTC(2026, 4, 20, 12));
    const { s } = await cities();
    s.clock.advance(1_000);
    setNow(Date.UTC(2026, 5, 8, 0, 0, 1));
    const again = s.restart();
    await again.scripts.load(null);
    again.clock.advance(61_000);
    const after = again.world.services.get('city-loyalty') as unknown as Loyalty;
    assert.equal(electionOf(after), null);
    assert.equal(nextOf(after), Date.UTC(2026, 11, 1), 'December');
  });

  test("in the shard's time zone: begun at its midnight, the stone's dates its own", async () => {
    setNow(Date.UTC(2026, 4, 31, 12));
    const { s, cl } = await cities();
    s.scripts.setSetting('system:schedule', 'timeZone', 'America/New_York');
    s.clock.advance(1_000);
    // New York keeps summer time in June, four hours behind UTC.
    assert.equal(nextOf(cl!), Date.UTC(2026, 5, 1, 4));
    setNow(Date.UTC(2026, 5, 1, 3, 59));
    s.clock.advance(61_000);
    assert.equal(electionOf(cl!), null, "UTC's June, New York's May");
    setNow(Date.UTC(2026, 5, 1, 4, 0, 1));
    s.clock.advance(1_000);
    assert.equal(electionOf(cl!)?.month, '2026-06');
    assert.equal(electionOf(cl!)?.nominationsEnd, Date.UTC(2026, 5, 8, 4));
    // The stone says when nominations end by New York's calendar.
    cl!.place();
    s.clock.advance(1_100);
    const britain = cl!.status().cities.find((c) => c.key === 'britain')!;
    const stone = s.scripts.thing(s.world.items.get(britain.stone!)!);
    const lines = (
      cl as unknown as { stoneTooltip(stone: Thing): { cliloc: number; args?: string }[] }
    ).stoneTooltip(stone);
    assert.equal(lines.find((l) => l.cliloc === 1155756)?.args, 'Mon Jun 08 2026');
  });
});

describe('City Trades and the trade orders (High Seas, Publishes 77 and 86)', () => {
  test("the Minister's crate takes the city's needs for love; the hitching post its animals", async () => {
    const { s, being, cl, things } = await cities();
    cl!.place();
    s.clock.advance(1100);
    const m = s.person(1, 'Pat', 1436, 1758);
    const crate = s.world.items.get(things('britain').crate!)!;
    const ingots = s.give(m, 0x1bf2, 7);
    lift(s.world, m, ingots.serial, 7);
    drop(s.world, m, ingots.serial, 0, 0, 0, crate.serial);
    assert.equal(cl!.standing(being(m), 'britain').love, 70);
    assert.equal(s.world.items.get(ingots.serial), undefined, 'given');
    const dagger = s.give(m, 0x0f52, 1);
    lift(s.world, m, dagger.serial, 1);
    drop(s.world, m, dagger.serial, 0, 0, 0, crate.serial);
    assert.ok(s.clilocs(m).includes(1152927), 'not wanted');
  });

  test("a trade order: goods of the city's shops to another city's minister, gold to the treasury, love from both, the Trader's title; Slim takes them for hate", async () => {
    const { s, being, cl, ct } = await cities();
    cl!.place();
    s.clock.advance(1100);
    // Britain's minister, and a shopkeeper of Britain to choose the goods from.
    s.npcs.spawn('blacksmith', { map: 0, x: 1450, y: 1700, z: 0 }, 0);
    const m = s.person(1, 'Pat', 1436, 1758);
    const minister = s.world
      .mobilesInRange(0, 1436, 1760, 2)
      .find((one) => one.npc && /minister/.test(one.name))!;
    assert.ok(minister);
    // Sent to Trinsic, which has a region here.
    withLuck(0.6, () => ct!.takeOrder(being(m), s.scripts.being(minister)));
    const order = ct!.status().orders[0]!;
    assert.equal(order.origin, 'britain');
    assert.notEqual(order.destination, 'britain');
    assert.ok(order.distance > 0);
    assert.ok(
      being(m)
        .pack!.contents()
        .some((one) => one.kind === 'mysterious note'),
      "the first order: Slim's note",
    );
    const crate = being(m)
      .pack!.contents()
      .find((one) => one.kind === 'trade order crate')!;
    // Recall is refused while carrying it.
    // Fill it as it asks.
    const details = crate.data['order'] as {
      details: { graphic: number; kind?: string; amount: number }[];
    };
    fill(being(m), crate, details.details);
    assert.ok(crateTooltipHas(crate), 'the crate tells its city and counts');
    assert.equal(ct!.fulfilled(crate), true);
    // At the wrong city, refused.
    assert.equal(ct!.deliver(being(m), s.scripts.being(minister), crate), false);
    assert.ok(s.clilocs(m).includes(1151738));
    // Delivered where it was sent (its minister stands at its docks).
    const dest = order.destination;
    const there = s.world
      .mobilesInRange(0, ...(destSpot(dest) as [number, number]), 3)
      .find((one) => one.npc && /minister/.test(one.name));
    assert.ok(there, "Trinsic's minister");
    {
      withLuck(0.6, () => assert.equal(ct!.deliver(being(m), s.scripts.being(there), crate), true));
      const status = cl!.status().cities.find((c) => c.key === 'britain')!;
      assert.ok(status.treasury >= 10_000);
      assert.equal(status.trades, 1);
      assert.equal(cl!.standing(being(m), 'britain').love, 150);
      assert.equal(cl!.standing(being(m), dest).love, 150);
      assert.ok((being(m).saved['rewardTitles'] as number[]).includes(1151739), 'Trader');
      assert.equal(ct!.of(being(m).saved).completed, 1);
    }
    // Another to Slim, for hate.
    withLuck(0.6, () => ct!.takeOrder(being(m), s.scripts.being(minister)));
    const second = being(m)
      .pack!.contents()
      .find((one) => one.kind === 'trade order crate')!;
    fill(
      being(m),
      second,
      (second.data['order'] as { details: { graphic: number; kind?: string; amount: number }[] })
        .details,
    );
    const slim = s.npcs.spawn('slimthefence', { map: 0, x: 1437, y: 1758, z: 0 }, 0)!;
    withLuck(0.9, () => assert.equal(ct!.fence(being(m), s.scripts.being(slim), second), true));
    assert.equal(cl!.standing(being(m), 'britain').hate > 0, true);
    assert.equal(ct!.of(being(m).saved).slim, 1);
  });

  test('turning in a trade order: the cursor put away asks nothing more; something else targeted asks again', async () => {
    const { s, being, cl, ct, settle } = await cities();
    cl!.place();
    s.clock.advance(1100);
    s.npcs.spawn('blacksmith', { map: 0, x: 1450, y: 1700, z: 0 }, 0);
    const m = s.person(1, 'Pat', 1436, 1758);
    const minister = s.world
      .mobilesInRange(0, 1436, 1760, 2)
      .find((one) => one.npc && /minister/.test(one.name))!;
    withLuck(0.6, () => ct!.takeOrder(being(m), s.scripts.being(minister)));
    const turnIn = () =>
      (ct as unknown as Loyalty)
        .menu(being(m), s.scripts.being(minister))
        .find((one) => one.cliloc === 1151729)!;
    turnIn().run();
    await settle();
    assert.ok(m.targetRequest, 'a cursor for the order');
    // Something that is no trade order: told so, and asked again.
    s.pick(m, s.give(m, 0x0f52));
    await settle();
    assert.equal(
      s.clilocs(m).at(-2),
      1151731,
      'That is not a valid trade order. Please try again.',
    );
    assert.ok(m.targetRequest, 'asked again');
    // The cursor put away: no more is asked.
    const told = s.clilocs(m).length;
    answerTarget(m, m.targetRequest.id, true, { serial: 0, x: 0, y: 0, z: 0 });
    await settle();
    await settle();
    assert.equal(m.targetRequest, undefined, 'no cursor is handed back');
    assert.equal(s.clilocs(m).length, told, 'and nothing more is said');
    assert.equal(ct!.carrying(being(m)), true, 'the order is still theirs');
  });
});

describe('the API of the loyalty cities', () => {
  test("GET /api/world and a character's read say how the cities stand; the actions run their governments and set a character's loyalty", async () => {
    const { s, being, cl, citizen } = await cities();
    const api = buildApi({
      ctx: {
        world: s.world,
        scripts: s.scripts,
        npcs: s.npcs,
        combat: s.combat,
        accounts: { all: () => [], get: () => undefined },
        sessions: new Map(),
      } as never,
      store: undefined as never,
      settings: undefined as never,
      metrics: undefined as never,
      audit: undefined as never,
      access: undefined as never,
      webhooks: undefined as never,
      startedAt: Date.now(),
      endSessionsOf: () => undefined,
      shutdown: undefined,
    });
    const act = async (route: string, body: object): Promise<string> => {
      const said = await api.actions[route]!.run(body as never, 'boss');
      return typeof said === 'string' ? said : (said as { message: string }).message;
    };
    assert.match(await act('/api/world/city-loyalty', { action: 'place' }), /Placed \d+/);
    const pat = citizen(1, 'Pat', 2000);
    assert.match(
      await act('/api/world/city-loyalty', {
        action: 'treasury',
        city: 'britain',
        gold: 3_000_000,
      }),
      /3,000,000/,
    );
    assert.match(
      await act('/api/world/city-loyalty', { action: 'governor', city: 'britain', governor: 1 }),
      /Pat is governor/,
    );
    assert.match(
      await act('/api/world/city-loyalty', {
        action: 'trade-deal',
        city: 'britain',
        deal: 'maritime guild',
      }),
      /maritime guild/,
    );
    assert.match(
      await act('/api/world/city-loyalty', { action: 'election', city: 'trinsic', stage: 'start' }),
      /nominations are open/,
    );
    await assert.rejects(
      Promise.resolve().then(() =>
        act('/api/world/city-loyalty', { action: 'election', city: 'atlantis', stage: 'start' }),
      ),
    );
    const stone = cl!.status().cities.find((c) => c.key === 'britain')!.stone!;
    assert.match(
      await act('/api/world/city-loyalty', {
        serial: stone,
        action: 'announce',
        text: 'Market day!',
      }),
      /48 hours/,
    );
    assert.match(
      await act('/api/characters/city-loyalty', { serial: 1, city: 'britain', love: 30_000 }),
      /Pat is Adored in Britain/,
    );
    assert.match(
      await act('/api/characters/city-loyalty', { serial: 1, citizen: 'trinsic' }),
      /citizen of trinsic/,
    );
    assert.equal(cl!.citizenOf(being(pat)), 'trinsic', 'without the week');
    const world = (await api.reads['/api/world']!('boss' as never, new URLSearchParams())) as {
      cityLoyalty: {
        placed: boolean;
        cities: {
          key: string;
          treasury: number;
          deal: { deal: string } | null;
          governor: unknown;
          election: unknown;
          announcement: string | null;
        }[];
      };
    };
    assert.equal(world.cityLoyalty.placed, true);
    const britain = world.cityLoyalty.cities.find((c) => c.key === 'britain')!;
    assert.equal(britain.deal?.deal, 'maritime guild');
    assert.equal(britain.treasury, 3_000_000, 'staff make the deal without its cost');
    assert.equal(britain.announcement, 'Market day!');
    assert.ok(world.cityLoyalty.cities.find((c) => c.key === 'trinsic')!.election);
    const read = (await api.reads['/api/character']!(
      'boss' as never,
      new URLSearchParams({ serial: '1' }),
    )) as {
      cityLoyalty: {
        citizen: string;
        cities: { city: string; rating: string }[];
        trades: { completed: number };
      };
    };
    assert.equal(read.cityLoyalty.citizen, 'trinsic');
    assert.equal(read.cityLoyalty.cities.find((c) => c.city === 'britain')!.rating, 'Adored');
    assert.equal(read.cityLoyalty.trades.completed, 0);
  });
});

describe('carrying a trade order', () => {
  test('the crate takes only what it asks; no recall; a leap by magic leaves it worth its goods alone; given up, the goods come back', async () => {
    const { s, being, cl, ct } = await cities();
    cl!.place();
    s.clock.advance(1100);
    s.npcs.spawn('blacksmith', { map: 0, x: 1450, y: 1700, z: 0 }, 0);
    const m = s.person(1, 'Pat', 1436, 1758);
    const minister = s.world
      .mobilesInRange(0, 1436, 1760, 2)
      .find((one) => one.npc && /minister/.test(one.name))!;
    withLuck(0.6, () => ct!.takeOrder(being(m), s.scripts.being(minister)));
    withLuck(0.6, () => ct!.takeOrder(being(m), s.scripts.being(minister)));
    assert.ok(s.clilocs(m).includes(1151722), 'one at a time');
    const crate = being(m)
      .pack!.contents()
      .find((one) => one.kind === 'trade order crate')!;
    const d = (
      crate.data['order'] as { details: { graphic: number; kind?: string; amount: number }[] }
    ).details[0]!;
    // Not what it asks: refused.
    const wrong = s.give(m, 0x0e21, 3);
    lift(s.world, m, wrong.serial, 3);
    drop(s.world, m, wrong.serial, 0, 0, 0, crate.serial);
    assert.ok(s.clilocs(m).includes(1151725));
    // What it asks goes in.
    const right = being(m).pack!.add(d.kind ?? d.graphic, 1)!;
    lift(s.world, m, right.serial, right.amount);
    drop(s.world, m, right.serial, 0, 0, 0, crate.serial);
    assert.ok(right.isWithin(crate));
    // No recall.
    assert.equal(
      being(m).engine.forbidden('cast', being(m), 'Recall'),
      'You cannot do that while carrying a Trade Order.',
    );
    // Carried off by a public moongate: the order has gone no distance.
    s.clock.advance(10_100);
    being(m).moveTo({ map: 0, x: 3000, y: 3000, z: 0 });
    s.clock.advance(10_100);
    assert.equal(ct!.status().orders[0]!.forfeit, true);
    assert.ok(ct!.status().orders[0]!.distance > 0, 'the distance it was to go is still told');
    // Given up from its menu: the goods back in the pack.
    const cancel = (
      s.world.services.get('city-trades') as unknown as {
        thingMenu(v: Being, t: Thing): { cliloc: number; run(): void }[];
      }
    )
      .thingMenu(being(m), crate)
      .find((e) => e.cliloc === 1151727)!;
    cancel.run();
    const [serial, open] = [...m.gumps.entries()].at(-1)!;
    s.answer(m, serial, open.typeId, 1);
    assert.equal(crate.exists, false);
    assert.ok(right.isWithin(being(m).pack!));
    assert.equal(ct!.of(being(m).saved).canceled, 1);
  });
});

describe('the trade orders as the later publishes left them (Publishes 86 to 88)', () => {
  /** A world with Britain's minister and a smith to choose goods from, and Pat carrying an order. */
  async function carrying(completed = 0, luck = 0.6) {
    const w = await cities();
    w.cl!.place();
    w.s.clock.advance(1100);
    w.s.npcs.spawn('blacksmith', { map: 0, x: 1450, y: 1700, z: 0 }, 0);
    const m = w.s.person(1, 'Pat', 1436, 1758);
    w.being(m).save('cityTrades', { completed, noted: true });
    const minister = w.s.world
      .mobilesInRange(0, 1436, 1760, 2)
      .find((one) => one.npc && /minister/.test(one.name))!;
    withLuck(luck, () => w.ct!.takeOrder(w.being(m), w.s.scripts.being(minister)));
    const crate = w
      .being(m)
      .pack!.contents()
      .find((one) => one.kind === 'trade order crate')!;
    return { ...w, m, crate };
  }

  test('no teleporter, house teleporter or Gate Travel moongate takes one carrying an order', async () => {
    const { s, being, ct, m } = await carrying();
    assert.equal(ct!.carrying(being(m)), true);
    // A teleporter (the stairs, the ferry, the tiles, the Solen hole are all teleporters).
    (s.world.content as { teleporters?: unknown[] }).teleporters = [
      { from: { map: 0, x: 1440, y: 1758, z: 0 }, to: { map: 0, x: 1460, y: 1758, z: 0 } },
    ];
    being(m).moveTo({ map: 0, x: 1440, y: 1758, z: 0 });
    s.scripts.stepped(m);
    assert.deepEqual([m.x, m.y], [1440, 1758], 'the teleporter does not take them');
    // A Gate Travel's moongate.
    being(m).engine.conjureGate(
      { map: 0, x: 1441, y: 1758, z: 0 },
      { map: 0, x: 1500, y: 1500, z: 0 },
      30,
    );
    const gate = being(m)
      .engine.thingsNear(being(m), 2)
      .find((one) => being(m).engine.gateOf(one));
    assert.ok(gate);
    being(m).engine.enterGate(being(m), gate);
    assert.ok(s.clilocs(m).includes(1151733), 'You cannot do that while carrying a Trade Order.');
    s.clock.advance(1100);
    assert.deepEqual([m.x, m.y], [1440, 1758]);
  });

  test('at most five kinds to an order, no two of one name; the crate holds 1,000 stones; filling from the pack leaves stacks to the hand', async () => {
    const { s, being, m, crate } = await carrying(500, 0.99);
    const details = (
      crate.data['order'] as { details: { label: string; graphic: number; kind?: string }[] }
    ).details;
    assert.ok(details.length >= 1 && details.length <= 5, `${details.length} kinds`);
    assert.equal(new Set(details.map((d) => d.label)).size, details.length, 'no name twice');
    assert.equal(
      (s.world.items.get(crate.serial)!.data as { holds?: number }).holds,
      1000,
      'a thousand stones (Publish 88)',
    );
    // Filling from the pack: not what is blessed (nor insured, nor what stacks).
    const d = details[0]!;
    const blessed = being(m).pack!.add(d.kind ?? d.graphic, 1)!;
    blessed.set('blessed', true);
    const fill = () =>
      (
        s.world.services.get('city-trades') as unknown as {
          thingMenu(v: Being, t: Thing): { cliloc: number; run(): void }[];
        }
      )
        .thingMenu(being(m), crate)
        .find((e) => e.cliloc === 1154908)!
        .run();
    fill();
    if (!blessed.stacks) {
      assert.equal(blessed.isWithin(crate), false, 'the blessed one is left');
      blessed.set('blessed', undefined);
      fill();
      assert.equal(blessed.isWithin(crate), true, 'unblessed, it goes in');
    }
  });

  test("a shopkeeper does not buy what is in a trade order's crate", async () => {
    const { s, being, m, crate } = await carrying();
    // Daggers, which a weaponsmith buys: one in the crate, one in the pack, beside him.
    s.npcs.spawn('weaponsmith', { map: 0, x: 1440, y: 1720, z: 0 }, 0);
    being(m).moveTo({ map: 0, x: 1441, y: 1720, z: 0 });
    const inside = being(m).pack!.add(0x0f52, 1)!;
    inside.putIn(crate);
    const outside = being(m).pack!.add(0x0f52, 1)!;
    s.say(m, 'vendor sell');
    const offered = s.packets(m, 0x9e).flatMap((p) => {
      const serials: number[] = [];
      for (let i = 0; i + 4 <= p.length; i++) serials.push(p.readUInt32BE(i));
      return serials;
    });
    assert.ok(offered.includes(outside.serial), 'the same in the pack is offered');
    assert.ok(!offered.includes(inside.serial), 'what is in the crate is not offered');
  });

  test('ambushers say so, and go ten minutes after they were last attacked', async () => {
    const { s, being, cl, ct, m } = await carrying();
    assert.equal(ct!.ambush(being(m), ['raider']) > 0, true);
    const ambusher = s.world
      .mobilesInRange(0, m.x, m.y, 6)
      .find((one) => one.npc && /raider/.test(one.name))!;
    assert.ok(ambusher);
    const a = s.scripts.being(ambusher);
    assert.equal(a.passing, true, 'of the moment, and not saved');
    assert.deepEqual(cl!.beingTooltip(a), [{ cliloc: 1155480 }]);
    setNow(Date.now() + 9 * 60_000);
    a.damage(1, being(m));
    // Then nobody touches it: Pat goes far off, out of the fight, where no blow of hers can land on it again.
    being(m).moveTo({ map: 0, x: 1500, y: 1600, z: 0 });
    setNow(Date.now() + 5 * 60_000);
    s.clock.advance(10_100);
    assert.equal(s.world.mobiles.has(ambusher.serial), true, 'attacked five minutes ago: it stays');
    setNow(Date.now() + 6 * 60_000);
    s.clock.advance(10_100);
    assert.equal(s.world.mobiles.has(ambusher.serial), false, 'ten minutes untouched: gone');
  });
});

/** Fills a trade order's crate with what it asks, made in the pack and put in. */
function fill(
  who: Being,
  crate: Thing,
  details: readonly { graphic: number; kind?: string; amount: number }[],
): void {
  for (const d of details)
    for (let had = 0; had < d.amount;) {
      const made = who.pack!.add(d.kind ?? d.graphic, d.amount - had)!;
      had += made.amount;
      made.putIn(crate);
    }
}
const crateTooltipHas = (crate: Thing): boolean =>
  crate.engine
    .service<{ crateTooltip(c: Thing): { cliloc: number }[] }>('city-trades')!
    .crateTooltip(crate)
    .some((line) => line.cliloc === 1151737);

/** Where each loyalty city's minister stands. */
function destSpot(city: string): [number, number] {
  const spots: Record<string, [number, number]> = {
    moonglow: [4416, 1044],
    britain: [1436, 1760],
    jhelom: [1377, 3879],
    yew: [621, 1043],
    minoc: [2499, 398],
    trinsic: [2061, 2855],
    'skara brae': [645, 2228],
    'new magincia': [3677, 2254],
    vesper: [3004, 834],
  };
  return spots[city]!;
}

describe('the loyalty cities: the raiders, the ropes and an order gone through a moongate', () => {
  test('a raider wears a bow or crossbow, gold earrings and a skirt or short pants, and has arrows or bolts for it', async () => {
    const { s } = await cities();
    for (let i = 0; i < 8; i++) {
      const raider = s.scripts.being(
        s.npcs.spawn('raider', { map: 0, x: 1420 + i, y: 1720, z: 0 }, 0)!,
      );
      const worn = raider.worn();
      const bow = worn.find((one) => one.layer === 2)?.thing;
      assert.ok(bow && [0x26c2, 0x0f50, 0x13b2, 0x13fd].includes(bow.graphic), 'a bow');
      assert.equal(
        raider.data['shot'],
        [0x26c2, 0x13b2].includes(bow.graphic) ? 'arrow' : 'bolt',
        'what it leaves on its body: arrows for a bow, bolts for a crossbow',
      );
      assert.ok(
        worn.some((one) => one.layer === 18 && one.thing.graphic === 0x1087),
        'gold earrings',
      );
      assert.ok(
        worn.some((one) => one.thing.graphic === (raider.female ? 0x1516 : 0x152e)),
        'a skirt or short pants',
      );
      assert.ok(
        worn.some((one) => one.layer === 1 && one.thing.graphic === 0x1441),
        'its cutlass still',
      );
    }
  });

  test('an arrest, tried and made, is seen by those near and not said twice to the captor; a rope not used is gone in an hour', async () => {
    const { s, being, cl, citizen, things } = await cities();
    setNow(realNow());
    cl!.place();
    s.clock.advance(1100);
    const m = citizen(1, 'Pat', 30_000);
    being(m).moveTo({ map: 0, x: 1417, y: 1716, z: 0 });
    const sam = s.person(2, 'Sam', 1418, 1716);
    const box = s.world.items.get(things('britain').box!)!;
    s.scripts.use(m, box);
    const rope = being(m)
      .pack!.contents()
      .find((one) => one.kind === 'guardsmans rope')!;
    const raider = s.npcs.spawn('raider', { map: 0, x: 1417, y: 1717, z: 0 }, 0)!;
    s.scripts.use(m, s.world.items.get(rope.serial)!);
    s.pick(m, raider);
    assert.ok(s.clilocs(sam).includes(1152237), 'the try is seen');
    assert.ok(!s.clilocs(m).includes(1152237), 'the captor has their own words for it');
    const r = s.scripts.being(raider);
    r.setHits(Math.floor(r.hitsMax / 20));
    s.scripts.use(m, s.world.items.get(rope.serial)!);
    s.pick(m, raider);
    assert.ok(s.clilocs(sam).includes(1152238), 'the arrest is seen');
    assert.ok(!s.clilocs(m).includes(1152238));
    assert.equal(s.world.items.get(rope.serial), undefined, 'the rope is spent');

    // Another rope, a minute on, and left in the pack: gone when its hour is up.
    setNow(clock + 61_000);
    s.scripts.use(m, box);
    const second = being(m)
      .pack!.contents()
      .find((one) => one.kind === 'guardsmans rope')!;
    assert.ok(second, 'a second rope');
    setNow(clock + HOUR - 5000);
    s.clock.advance(31_000);
    assert.ok(s.world.items.get(second.serial), 'still there within the hour');
    setNow(clock + 6000);
    s.clock.advance(31_000);
    assert.equal(s.world.items.get(second.serial), undefined, 'gone with its hour');
    assert.ok(s.clilocs(m).includes(1072515), 'and its holder told');
  });

  test('an order carried at a run is whole; one taken through a moongate has gone no distance, and gives nothing when turned in', async () => {
    const { s, being, cl, ct } = await cities();
    cl!.place();
    s.clock.advance(1100);
    s.npcs.spawn('blacksmith', { map: 0, x: 1450, y: 1700, z: 0 }, 0);
    const m = s.person(1, 'Pat', 1436, 1758);
    const minister = s.world
      .mobilesInRange(0, 1436, 1760, 2)
      .find((one) => one.npc && /minister/.test(one.name))!;
    withLuck(0.6, () => ct!.takeOrder(being(m), s.scripts.being(minister)));
    const order = ct!.status().orders[0]!;
    const crate = being(m)
      .pack!.contents()
      .find((one) => one.kind === 'trade order crate')!;
    fill(
      being(m),
      crate,
      (crate.data['order'] as { details: { graphic: number; kind?: string; amount: number }[] })
        .details,
    );
    // A long way in ten seconds, a few tiles at a time, as one riding goes: no gate.
    for (let i = 1; i <= 12; i++) being(m).moveTo({ map: 0, x: 1436 + i * 10, y: 1758, z: 0 });
    s.clock.advance(10_100);
    assert.equal(ct!.status().orders[0]!.forfeit, false, 'riding fast is not a gate');
    // Through a gate, to the city it is for.
    const [x, y] = destSpot(order.destination);
    being(m).moveTo({ map: 0, x, y: y - 1, z: 0 });
    assert.equal(ct!.status().orders[0]!.forfeit, true, 'a leap is');
    const there = s.world
      .mobilesInRange(0, x, y, 3)
      .find((one) => one.npc && /minister/.test(one.name))!;
    const before = s.clilocs(m).length;
    withLuck(0.6, () => assert.equal(ct!.deliver(being(m), s.scripts.being(there), crate), true));
    const britain = cl!.status().cities.find((c) => c.key === 'britain')!;
    assert.equal(britain.treasury, 0, 'no gold to the treasury');
    assert.equal(britain.trades, 1, 'though the trade is counted');
    assert.equal(cl!.standing(being(m), 'britain').love, 0, 'no love');
    assert.equal(cl!.standing(being(m), order.destination).love, 0);
    assert.equal(ct!.of(being(m).saved).completed, 1);
    assert.ok(!s.clilocs(m).slice(before).includes(1073621), 'and no reward');
    assert.equal(s.world.items.get(crate.serial), undefined, 'the order is taken');
  });
});
