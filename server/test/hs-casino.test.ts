import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { EraKey } from '../src/scripting/index.ts';
import type { Being, Thing } from '../src/scripting/index.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { riderHand } from '../scripts/game/features/fire-casino/index.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * Fortune's Fire Casino, from High Seas (Publish 78; Dice Rider Publish 79):
 * placing it, the cashiers' chips, the three dice games and what they pay,
 * Dice Rider finished for one who left, the drinks girls, and the no-fly zone.
 */

interface Casino {
  status(): {
    placed: boolean;
    open: boolean;
    things: number;
    cashiers: number;
    dealers: { game: string; serial: number; name: string }[];
    waitresses: number;
    players: { serial: number; name: string; chips: number }[];
    ledger: {
      sold: number;
      cashed: number;
      games: Record<string, { played: number; bet: number; paid: number }>;
    };
  };
  place(): number;
  remove(): number;
  chipsOf(who: Being): number;
  setChips(who: Being, chips: number): void;
  staff(action: { act: string; serial?: number; chips?: number }): string | { error: string };
}

/** The client's numbers for the casino's windows (a script's canvas kind is 0x5000 more). */
const CASHIER = 0x5c50,
  CHUCKLES = 0x5c51,
  HI_MIDDLE_LOW = 0x5c52,
  DICE_RIDER = 0x5c53;

/** Dice that fall as said, one face a die, pinned as withLuck pins a roll. */
function withDice<T>(faces: number[], run: () => T): T {
  return withLuck(0, () => {
    const left = [...faces];
    Math.random = () => ((left.shift() ?? 1) - 1) / 6 + 0.01;
    return run();
  });
}

async function casino(era: EraKey = 'hs') {
  const s = scene();
  const trammel = DEFAULT_MAPS.find((one) => one.id === 1)!;
  s.world.maps.set(1, { ...trammel, tiles: undefined });
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  // Only this system's own: others are being written alongside.
  assert.deepEqual(
    s.scripts.errors.filter((e) => /casino|grog|cashier|dealer|waitress/i.test(e.where)),
    [],
  );
  const fc = s.world.services.get('fire-casino') as unknown as Casino;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const at = (m: Mobile, x: number, y: number, z = 0): void => {
    s.world.relocate(m, { map: 1, x, y, z });
    s.world.arrived?.(m);
  };
  const hero = s.person(1, 'Hero', 4050, 3320);
  at(hero, 4050, 3320);
  const press = (m: Mobile, kind: number, button: number, typed?: string): void => {
    const open = [...m.gumps].find(([, g]) => g.typeId === kind);
    assert.ok(open, `${m.name} has no window of kind ${kind.toString(16)} open`);
    answerGump(m, open[0], kind, {
      button,
      switches: [],
      text: new Map(typed === undefined ? [] : [[1, typed]]),
    });
  };
  const has = (m: Mobile, kind: number): boolean =>
    [...m.gumps.values()].some((g) => g.typeId === kind);
  /** The casino's people, once its spawners have filled. */
  const placeIt = (): void => {
    assert.ok(fc.place() > 0);
    s.clock.advance(10_000);
  };
  const npc = (kind: string): Mobile => {
    const found = [...s.world.mobiles.values()].find(
      (m) => m.npc && s.scripts.being(m).kind?.replace(/\W/g, '') === kind,
    );
    assert.ok(found, `no ${kind} in the world`);
    return found;
  };
  /** Walks up to someone of the casino and double-clicks them. */
  const use = (m: Mobile, kind: string): Mobile => {
    const one = npc(kind);
    at(m, one.x + 1, one.y, one.z);
    assert.ok(s.scripts.usedBeing(m, one));
    return one;
  };
  const packOf = (m: Mobile): Thing[] => being(m).pack?.contents() ?? [];
  return { s, fc, hero, being, at, press, has, placeIt, npc, use, packOf };
}

describe("Fortune's Fire Casino", () => {
  test('is High Seas’: before it there is no casino, nor its people', async () => {
    const { s, fc } = await casino('sa');
    assert.equal(fc, undefined);
    assert.equal(s.world.content.creatures['casinocashier'], undefined);
    assert.equal(s.world.content.creatures['diceriderdealer'], undefined);
  });

  test('placed on Trammel: its two tents, the house rules, the hitching post, its people; and taken away', async () => {
    const { s, fc, placeIt } = await casino();
    assert.equal(fc.status().placed, false);
    placeIt();
    const st = fc.status();
    assert.equal(st.placed, true);
    assert.equal(st.open, true);
    assert.ok(st.things > 200, `${st.things} things in the tents`);
    assert.equal(st.cashiers, 3);
    assert.deepEqual(st.dealers.map((d) => d.game).sort(), [
      'chuckles',
      'dice-rider',
      'hi-middle-low',
    ]);
    assert.equal(st.waitresses, 8);
    // The house rules are a book of the casino's.
    const book = [...s.world.items.all()].find((item) => item.itemId === 0x0ff2);
    assert.ok(book, 'the house rules lie at the door');
    const rules = s.scripts.thing(book);
    const books = s.world.services.get('books') as unknown as {
      read(t: Thing): { title?: string; author?: string; writable: boolean } | undefined;
    };
    assert.deepEqual(
      { title: books.read(rules)?.title, author: books.read(rules)?.author },
      { title: 'Welcome!', author: 'Louie the Dealer' },
    );
    assert.equal(books.read(rules)?.writable, false);
    assert.deepEqual(fc.staff({ act: 'place' }), {
      error: "Fortune's Fire Casino stands already.",
    });
    assert.ok(s.events.some((e) => e.type === 'fire-casino.placed'));
    assert.ok(fc.remove() > 200);
    s.clock.advance(1000);
    assert.equal(fc.status().placed, false);
    assert.equal(fc.status().cashiers, 0);
    assert.ok(![...s.world.items.all()].some((item) => item.itemId === 0x0ff2));
  });

  test('the cashier sells chips at 100 gold from the bank and buys them back into it', async () => {
    const { s, fc, hero, being, press, placeIt, use } = await casino();
    placeIt();
    being(hero).bankBox.add('gold', 5000);
    use(hero, 'casinocashier');
    press(hero, CASHIER, 1); // Buy Chips
    // More than the bank holds.
    press(hero, CASHIER, 3, '51');
    assert.equal(fc.chipsOf(being(hero)), 0);
    assert.equal(being(hero).bankBox.gold, 5000);
    press(hero, CASHIER, 5); // Back
    press(hero, CASHIER, 1);
    press(hero, CASHIER, 3, 'ten'); // not a number
    assert.equal(fc.chipsOf(being(hero)), 0);
    press(hero, CASHIER, 5);
    press(hero, CASHIER, 1);
    press(hero, CASHIER, 3, '40');
    assert.equal(fc.chipsOf(being(hero)), 40);
    assert.equal(being(hero).bankBox.gold, 1000);
    // Cashing out more than held is refused; fifteen go back as 1,500 gold.
    press(hero, CASHIER, 2);
    press(hero, CASHIER, 4, '41');
    assert.equal(fc.chipsOf(being(hero)), 40);
    press(hero, CASHIER, 5);
    press(hero, CASHIER, 2);
    press(hero, CASHIER, 4, '15');
    assert.equal(fc.chipsOf(being(hero)), 25);
    assert.equal(being(hero).bankBox.gold, 2500);
    assert.ok(s.clilocs(hero).includes(1060397)); // ...gold has been deposited into your bank box.
    assert.deepEqual(
      { sold: fc.status().ledger.sold, cashed: fc.status().ledger.cashed },
      { sold: 40, cashed: 15 },
    );
    const told = s.events.filter((e) => e.type === 'fire-casino.chips').map((e) => e.data);
    assert.equal(told[0]?.['bought'], 40);
    assert.equal(told[1]?.['cashed'], 15);
    assert.deepEqual(fc.status().players, [{ serial: 1, name: 'Hero', chips: 25 }]);
  });

  test("Chuckles' Luck: the bet is won once for each die showing the number, and given back with it", async () => {
    const { s, fc, hero, being, press, has, placeIt, use } = await casino();
    placeIt();
    fc.setChips(being(hero), 100);
    use(hero, 'chucklesluckdealer');
    assert.ok(has(hero, CHUCKLES));
    // Two dice of five: 10 bet, 20 won, 30 back.
    withDice([5, 2, 5], () => press(hero, CHUCKLES, 5, '10'));
    assert.equal(fc.chipsOf(being(hero)), 120);
    assert.ok(s.clilocs(hero).includes(1153375)); // *bets ~1_AMT~ chips on ~2_PROP~*
    s.clock.advance(3100);
    assert.ok(s.clilocs(hero).includes(1153391)); // *rolls the dice...*
    assert.ok(s.clilocs(hero).includes(1153377)); // *pays out ~2_VAL~ chips to ~1_NAME~*
    s.clock.advance(1100);
    press(hero, CHUCKLES, 7); // Collect
    // No match: the bet is raked in.
    withDice([1, 2, 3], () => press(hero, CHUCKLES, 6, '20'));
    assert.equal(fc.chipsOf(being(hero)), 100);
    s.clock.advance(3100);
    assert.ok(s.clilocs(hero).includes(1153376)); // *rakes in ~1_NAME~'s ~2_VAL~-chip bet*
    s.clock.advance(1100);
    press(hero, CHUCKLES, 7);
    // More than held is an invalid bet, and nothing is taken.
    press(hero, CHUCKLES, 1, '101');
    assert.equal(fc.chipsOf(being(hero)), 100);
    const played = s.events.filter((e) => e.type === 'fire-casino.played').map((e) => e.data);
    assert.deepEqual(
      played.map((p) => [p['game'], p['bet'], p['won'], p['paid'], p['dice']]),
      [
        ['chuckles', 10, 20, 30, [5, 2, 5]],
        ['chuckles', 20, 0, 0, [1, 2, 3]],
      ],
    );
    assert.deepEqual(fc.status().ledger.games['chuckles'], { played: 2, bet: 30, paid: 30 });
  });

  test('Hi-Middle-Lo: High, Middle and Low pay even money, Outside 5 to 1, and three of a kind loses', async () => {
    const { s, fc, hero, being, press, placeIt, use } = await casino();
    placeIt();
    fc.setChips(being(hero), 100);
    use(hero, 'himiddlelowdealer');
    // 6 5 4 is 15: Outside wins 5 to 1, 60 back for 10.
    withDice([6, 5, 4], () => press(hero, HI_MIDDLE_LOW, 4, '10'));
    assert.equal(fc.chipsOf(being(hero)), 150);
    s.clock.advance(4200);
    press(hero, HI_MIDDLE_LOW, 5);
    // 15 is High too: even money.
    withDice([6, 5, 4], () => press(hero, HI_MIDDLE_LOW, 1, '10'));
    assert.equal(fc.chipsOf(being(hero)), 160);
    s.clock.advance(4200);
    press(hero, HI_MIDDLE_LOW, 5);
    // 15 is not Middle nor Low.
    withDice([6, 5, 4], () => press(hero, HI_MIDDLE_LOW, 2, '10'));
    assert.equal(fc.chipsOf(being(hero)), 150);
    s.clock.advance(4200);
    press(hero, HI_MIDDLE_LOW, 5);
    withDice([6, 5, 4], () => press(hero, HI_MIDDLE_LOW, 3, '10'));
    assert.equal(fc.chipsOf(being(hero)), 140);
    s.clock.advance(4200);
    press(hero, HI_MIDDLE_LOW, 5);
    // 4 4 4 is 12, High and Middle, but the house wins on three of a kind.
    withDice([4, 4, 4], () => press(hero, HI_MIDDLE_LOW, 2, '10'));
    assert.equal(fc.chipsOf(being(hero)), 130);
  });

  test('Dice Rider: three bets, two may be pulled back, and the hand pays on what rides', async () => {
    const { s, fc, hero, being, press, has, placeIt, use } = await casino();
    placeIt();
    fc.setChips(being(hero), 100);
    use(hero, 'diceriderdealer');
    withDice([3, 3, 3], () => press(hero, DICE_RIDER, 1, '10'));
    assert.equal(fc.chipsOf(being(hero)), 70, 'three bets of ten');
    s.clock.advance(4200);
    assert.ok(has(hero, DICE_RIDER));
    // Pull one back: ten chips home; the fourth die falls.
    withDice([3], () => press(hero, DICE_RIDER, 2));
    assert.equal(fc.chipsOf(being(hero)), 80);
    s.clock.advance(3100);
    assert.ok(s.clilocs(hero).includes(1153633)); // *rolls the fourth die: ~1_DIE4~*
    s.clock.advance(1100);
    // Let it ride: a five, and four of a kind pays 3 to 1 on the twenty riding.
    withDice([5], () => press(hero, DICE_RIDER, 3));
    assert.equal(fc.chipsOf(being(hero)), 160);
    assert.equal(being(hero).saved['casinoRider'], undefined, 'the game is done');
    s.clock.advance(3100);
    assert.ok(s.clilocs(hero).includes(1153634)); // *rolls the fifth die*
    assert.ok(s.clilocs(hero).includes(1153377));
    s.clock.advance(1100);
    press(hero, DICE_RIDER, 4); // Collect
    // Half a minute without an answer lets it ride; nothing made loses all thirty.
    withDice([1, 2, 4], () => press(hero, DICE_RIDER, 1, '10'));
    assert.equal(fc.chipsOf(being(hero)), 130);
    // Every die from here a six (what else rolls meanwhile cannot change that).
    withLuck(0.9, () => s.clock.advance(4200 + 30_100 + 4200 + 30_100));
    assert.equal(fc.chipsOf(being(hero)), 130);
    assert.equal(being(hero).saved['casinoRider'], undefined);
    const last = s.events.filter((e) => e.type === 'fire-casino.played').at(-1)!.data;
    assert.deepEqual([last['dice'], last['bet'], last['paid']], [[1, 2, 4, 6, 6], 30, 0]);
  });

  test("Dice Rider's hands, and a game left when the player went is finished, every bet riding, when they come back", async () => {
    assert.equal(riderHand([2, 2, 2, 2, 2])?.odds, 80);
    assert.equal(riderHand([2, 2, 5, 2, 2])?.odds, 3);
    assert.equal(riderHand([6, 2, 3, 4, 5])?.odds, 2);
    assert.equal(riderHand([1, 2, 3, 4, 5])?.odds, 2);
    assert.equal(riderHand([3, 3, 1, 1, 3])?.odds, 1.5);
    assert.equal(riderHand([3, 3, 1, 2, 3])?.odds, 1);
    assert.equal(riderHand([1, 2, 3, 4, 6]), undefined);
    const { s, fc, hero, being, press, placeIt, use } = await casino();
    placeIt();
    fc.setChips(being(hero), 100);
    use(hero, 'diceriderdealer');
    withDice([4, 4, 4], () => press(hero, DICE_RIDER, 1, '7'));
    assert.deepEqual(being(hero).saved['casinoRider'], { bets: [7, 7, 7], dice: [4, 4, 4] });
    s.world.events.emit('player.leave', { serial: 1, name: 'Hero' });
    s.clock.advance(60_000);
    assert.equal(fc.chipsOf(being(hero)), 79, 'nothing paid while away');
    // Back: the last two dice fall, both fours, five of a kind paying 80 to 1 on the 21 riding, and the 21 back.
    withLuck(0.5, () => s.world.events.emit('player.enter', { serial: 1 }));
    assert.equal(fc.chipsOf(being(hero)), 79 + 21 + 80 * 21);
    assert.ok(s.told(hero).some((line) => line.includes('Dice Rider game was finished')));
    assert.equal(being(hero).saved['casinoRider'], undefined);
  });

  test('a roll missed with the connection lost is seen at the table again; a Dice Rider game rides out when the casino is taken away', async () => {
    const { s, fc, hero, being, press, has, placeIt, use } = await casino();
    placeIt();
    fc.setChips(being(hero), 100);
    use(hero, 'chucklesluckdealer');
    withDice([5, 2, 5], () => press(hero, CHUCKLES, 5, '10'));
    assert.equal(fc.chipsOf(being(hero)), 120, 'paid as the dice fell');
    // The connection is lost while the dealer rolls, and comes back.
    const client = hero.client;
    hero.client = undefined;
    s.clock.advance(10_000);
    hero.client = client;
    use(hero, 'chucklesluckdealer');
    assert.ok(s.clilocs(hero).includes(1153391), 'the roll is seen now'); // *rolls the dice...*
    s.clock.advance(1100);
    assert.ok(has(hero, CHUCKLES));
    press(hero, CHUCKLES, 7); // Collect
    withDice([1, 2, 3], () => press(hero, CHUCKLES, 6, '20'));
    assert.equal(fc.chipsOf(being(hero)), 100, 'the table takes a bet again');
    // A Dice Rider game under way as the casino goes: both dice to come are fours, and all three bets ride.
    use(hero, 'diceriderdealer');
    withDice([4, 4, 4], () => press(hero, DICE_RIDER, 1, '7'));
    assert.equal(fc.chipsOf(being(hero)), 79);
    withLuck(0.5, () => fc.remove());
    assert.equal(fc.chipsOf(being(hero)), 79 + 21 + 80 * 21);
    assert.equal(being(hero).saved['casinoRider'], undefined);
  });

  test('the drinks girls give two mugs of grog an hour, and take a tip with thanks', async () => {
    const { s, hero, being, placeIt, use, packOf } = await casino();
    placeIt();
    const girl = use(hero, 'casinowaitress');
    const grogs = (): Thing[] => packOf(hero).filter((t) => t.kind === 'fortunes fire grog');
    assert.equal(grogs().length, 1);
    assert.equal(grogs()[0]!.data['content'], 'liquor');
    s.world.relocate(hero, { map: 1, x: girl.x + 1, y: girl.y, z: girl.z });
    s.scripts.usedBeing(hero, girl);
    s.scripts.usedBeing(hero, girl);
    assert.equal(grogs().length, 2, 'two from her, and no more');
    const gold = s.give(hero, 0x0eed, 50);
    const systems = (
      s.scripts as unknown as {
        systems: { given(giver: Mobile, receiver: Mobile, item: unknown): boolean };
      }
    ).systems;
    assert.ok(systems.given(hero, girl, gold));
    assert.ok(s.clilocs(hero).includes(1153420)); // Oh, thank you dearie!
    assert.equal(being(hero).pack?.gold, 0);
    assert.ok(s.events.some((e) => e.type === 'fire-casino.tip' && e.data['gold'] === 50));
    // An hour on, two more.
    s.clock.advance(3_600_000);
    s.world.relocate(hero, { map: 1, x: girl.x + 1, y: girl.y, z: girl.z });
    s.scripts.usedBeing(hero, girl);
    assert.equal(grogs().length, 3);
  });

  test('a no-fly zone: no taking off within the casino once it stands', async () => {
    const { s, hero, placeIt } = await casino();
    const inside = { map: 1, x: 4050, y: 3320, z: 0 };
    assert.equal(s.world.forbidden?.('fly', hero, inside), undefined, 'before it is placed');
    placeIt();
    assert.match(String(s.world.forbidden?.('fly', hero, inside)), /no-fly zone/);
    assert.equal(s.world.forbidden?.('fly', hero, { map: 1, x: 4000, y: 3320, z: 0 }), undefined);
  });

  test('staff set a player’s chips', async () => {
    const { fc, being, hero } = await casino();
    assert.equal(
      fc.staff({ act: 'chips', serial: 1, chips: 250 }),
      'Hero has 250 casino chips now.',
    );
    assert.equal(fc.chipsOf(being(hero)), 250);
    assert.deepEqual(fc.staff({ act: 'chips', serial: 99, chips: 1 }), {
      error: 'There is no such player in the game.',
    });
  });
});
