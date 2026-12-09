import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { ML_BUTTON, ML_WINDOW, PARCEL, mlWorld, rewarded } from './support/ml-quests.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('ml-quests');

/**
 * Mondain's Legacy's quest engine (game/quests/ml-quests.ts), with quests and givers of
 * the tests' own (support/ml-quests.ts).
 */

const BLACK_PEARL = 0x0f7a;

describe("Mondain's Legacy's quests: offering", () => {
  test('a giver offers its quest; refused, it says so; accepted, it is held; resigned, it is gone', async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Hero', 120, 120);
    const giver = w.giver('testgiver', 121, 120);
    w.talk(hero, giver);
    assert.ok(w.has(hero, ML_WINDOW.quest), 'the offer');
    const offer = w.layout(hero);
    assert.match(offer, /xmfhtmlgumpcolor 130 45 270 16 1049010 /, 'Quest Offer');
    assert.match(offer, /1072202/, 'Description');
    assert.match(offer, /1073100/, 'its description');
    assert.match(offer, /button 95 455 12000 12002 1 0 4/, 'Accept, as button 4');
    assert.match(offer, /button 313 455 12018 12020 1 0 2/, 'Refuse, as button 2');
    assert.match(offer, /noclose/, 'closed only by its buttons');
    // The objectives, then the rewards.
    w.press(hero, ML_BUTTON.next);
    const objectives = w.layout(hero);
    assert.match(objectives, /1049073/, 'Objective:');
    assert.match(objectives, /1072208/, 'All of the following');
    assert.match(objectives, /1072204/, 'Slay');
    assert.match(objectives, /3 gnaws/);
    w.press(hero, ML_BUTTON.next);
    assert.match(w.layout(hero), /1072201/, 'Reward');
    assert.match(w.layout(hero), /a hundred gold/);
    w.press(hero, ML_BUTTON.refuseQuest);
    assert.match(w.layout(hero), /3006156/, 'Quest Conversation');
    assert.match(w.layout(hero), /1073101/, 'what it says to one who refuses');
    assert.deepEqual(w.keys(hero), []);
    assert.ok(w.s.events.some((e) => e.type === 'ml-quests.refused'));

    w.take(hero, giver);
    assert.deepEqual(w.keys(hero), ['gnaw hunt']);
    assert.ok(w.s.clilocs(hero).includes(1049019), 'You have accepted the Quest.');
    assert.ok(
      w.s.events.some((e) => e.type === 'ml-quests.accepted' && e.data['giver'] === 'testgiver'),
    );
    // Talked to again, it speaks of the quest held.
    w.talk(hero, giver);
    assert.match(w.layout(hero), /1073102/, 'not done yet');

    // The quest log: a row, its button 11.
    w.service().questButton(w.being(hero));
    const log = w.layout(hero);
    assert.match(log, /1046026/, 'Quest Log');
    assert.match(log, /Gnaw Hunt/);
    assert.match(log, /button 368 140 9904 9905 1 0 11/);
    w.press(hero, ML_BUTTON.firstRow);
    assert.match(w.layout(hero), /button 95 455 12021 12023 1 0 3/, 'Resign, as button 3');
    w.press(hero, ML_BUTTON.resignQuest);
    assert.ok(w.has(hero, ML_WINDOW.resign));
    const resign = w.layout(hero, ML_WINDOW.resign);
    assert.match(resign, /1049000/);
    assert.match(resign, /1049005/);
    assert.doesNotMatch(resign, /1075023/, 'no chain to quit');
    // Okay, with "Yes, I really want to quit this quest!" (the first radio).
    w.press(hero, 1, ML_WINDOW.resign, [1]);
    assert.deepEqual(w.keys(hero), []);
    assert.ok(w.s.events.some((e) => e.type === 'ml-quests.resigned'));
    assert.equal(
      w.being(hero).saved['mlQuestsDone'],
      undefined,
      'nothing remembered of a quest resigned',
    );
  });

  test('ten quests at most; one quest from a kind of giver at a time; no two asking for the same', async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Hero', 120, 120);
    const giver = w.giver('testgiver', 121, 120);
    const other = w.giver('othergiver', 119, 120);
    w.take(hero, giver);
    // Another gnaw hunt is not offered while one is held.
    w.talk(hero, other);
    assert.ok(!w.layout(hero).includes('More Gnaws'), 'not offered');
    assert.ok(w.s.clilocs(hero).length > 0);
    assert.equal(w.service().offer(w.being(hero), 'more gnaws'), false);
    // Ten held: too busy.
    for (let i = 1; i <= 9; i++) w.start(hero, `busy ${i}`);
    assert.equal(w.keys(hero).length, 10);
    const busy = w.giver('busygiver', 120, 121);
    w.talk(hero, busy);
    assert.ok(
      w.s.clilocs(hero).includes(1075141),
      'You are too busy with other tasks at this time.',
    );
    // Its own giver still speaks of the quest held.
    w.talk(hero, giver);
    assert.match(w.layout(hero), /1073102/);
  });

  test('done once, never again; with a delay, not until it is up; remembered, for good; resigned, nothing', async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Hero', 120, 120);
    const finish = (key: string): void => {
      w.service().progress(w.being(hero), key, 0, 1);
    };
    const once = w.giver('oncegiver', 121, 120);
    w.take(hero, once);
    finish('only once');
    assert.ok(w.s.clilocs(hero).includes(1072273), "You've completed a quest!");
    // Without words for it being done or an item to give, its rewards are given when its giver is talked to.
    w.talk(hero, once);
    assert.deepEqual(w.keys(hero), []);
    const done = w.being(hero).saved['mlQuestsDone'] as Record<
      string,
      { once?: boolean; forever?: boolean }
    >;
    assert.equal(done['only once']?.once, true);
    w.talk(hero, once);
    assert.ok(w.s.clilocs(hero).includes(1075454), 'I can not offer you the quest again.');
    assert.equal(w.service().offer(w.being(hero), 'only once'), false);

    const daily = w.giver('dailygiver', 119, 120);
    w.take(hero, daily);
    finish('daily');
    w.talk(hero, daily);
    assert.deepEqual(w.keys(hero), []);
    assert.equal(w.service().offer(w.being(hero), 'daily'), false);
    w.talk(hero, daily);
    const said = w.s.packets(hero, 0xc1).map((p) => p.subarray(48).toString('utf16le'));
    assert.ok(
      said.some((line) => line.includes('for about 24 more hours')),
      'the wait, in whole hours',
    );
    // A day on, it may be taken again, and its record goes as it is.
    w.s.clock.advance(1000);
    const record = w.being(hero).saved['mlQuestsDone'] as Record<string, { until: number }>;
    w.being(hero).save('mlQuestsDone', { ...record, daily: { until: Date.now() - 1 } });
    assert.equal(w.service().offer(w.being(hero), 'daily'), true);
    w.press(hero, ML_BUTTON.acceptQuest);
    assert.equal(
      (w.being(hero).saved['mlQuestsDone'] as Record<string, unknown>)['daily'],
      undefined,
    );

    const remember = w.giver('remembergiver', 120, 119);
    w.take(hero, remember);
    finish('remembered');
    w.talk(hero, remember);
    const kept = w.being(hero).saved['mlQuestsDone'] as Record<string, { forever?: boolean }>;
    assert.equal(kept['remembered']?.forever, true, 'kept for good');
    w.s.clock.advance(5000);
    assert.equal(w.service().offer(w.being(hero), 'remembered'), true, 'yet it may be taken again');
    assert.equal(
      (w.being(hero).saved['mlQuestsDone'] as Record<string, unknown>)['remembered'] !== undefined,
      true,
    );
  });

  test('a chain: the next quest offered at once, refused taken up again, the record under its first quest; quitting the whole chain', async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Hero', 120, 120);
    const giver = w.giver('chaingiver', 121, 120);
    w.take(hero, giver);
    assert.match(w.layout(hero), /./);
    w.service().progress(w.being(hero), 'chain one', 0, 1);
    w.talk(hero, giver);
    assert.deepEqual(rewarded, ['chain one'], 'its reward given');
    // Offered at once: chain two, a quest of a chain ("Description (quest chain)").
    const next = w.layout(hero);
    assert.match(next, /Chain Two/);
    assert.match(next, /1075024/);
    w.press(hero, ML_BUTTON.refuseQuest);
    const chains = w.being(hero).saved['mlQuestChains'] as Record<
      string,
      { quest: string; giver?: string }
    >;
    assert.deepEqual(chains['test chain'], { quest: 'chain two', giver: 'chaingiver' });
    // The giver takes the chain up again before anything else; its first quest is not begun again.
    assert.equal(w.service().offer(w.being(hero), 'chain one'), false);
    w.talk(hero, giver);
    assert.match(w.layout(hero), /Chain Two/);
    w.press(hero, ML_BUTTON.acceptQuest);
    assert.deepEqual(w.keys(hero), ['chain two']);
    // Quitting the whole chain forgets it.
    w.service().questButton(w.being(hero));
    w.press(hero, ML_BUTTON.firstRow);
    w.press(hero, ML_BUTTON.resignQuest);
    assert.match(
      w.layout(hero, ML_WINDOW.resign),
      /1075023/,
      'Yes, I want to quit this entire chain!',
    );
    w.press(hero, 1, ML_WINDOW.resign, [1]);
    assert.deepEqual(w.keys(hero), []);
    assert.equal(w.being(hero).saved['mlQuestChains'], undefined);
    // Begun again and finished, the chain is remembered under its first quest.
    w.take(hero, giver);
    w.service().progress(w.being(hero), 'chain one', 0, 1);
    w.talk(hero, giver);
    w.press(hero, ML_BUTTON.acceptQuest);
    w.service().progress(w.being(hero), 'chain two', 0, 1);
    w.s.scripts.being(hero);
    w.service().questButton(w.being(hero));
    assert.deepEqual(w.keys(hero), ['chain two']);
    w.talk(hero, giver);
    assert.deepEqual(w.keys(hero), []);
    const done = w.being(hero).saved['mlQuestsDone'] as Record<string, { once?: boolean }>;
    assert.deepEqual(Object.keys(done), ['chain one'], 'under its first quest');
    assert.equal(done['chain one']?.once, true);
    assert.equal(w.being(hero).saved['mlQuestChains'], undefined, 'the chain is done');
  });
});

describe("Mondain's Legacy's quests: objectives", () => {
  test('a kill counts for everyone with a right to the loot, and only in the region asked', async () => {
    const w = await mlWorld();
    const a = w.s.person(1, 'A', 120, 120);
    const b = w.s.person(2, 'B', 121, 121);
    const giver = w.giver('testgiver', 121, 120);
    w.take(a, giver);
    w.take(b, giver);
    const gnaw = w.creature('gnaw', 122, 122);
    w.kill(gnaw, a, b);
    assert.equal(w.held(a)[0]?.objectives[0]?.progress, 1);
    assert.equal(w.held(b)[0]?.objectives[0]?.progress, 1, 'both had a right to it');
    assert.ok(
      w.s.clilocs(a).includes(1075051),
      'You have killed a quest creature. ~1_val~ more left.',
    );
    w.kill(w.creature('gnaw', 122, 122), a);
    w.kill(w.creature('gnaw', 122, 122), a);
    assert.ok(
      w.s.clilocs(a).includes(1075050),
      'You have killed all the required quest creatures of this type.',
    );
    assert.ok(w.s.clilocs(a).includes(1072273), "You've completed a quest!");
    assert.equal(w.held(b)[0]?.objectives[0]?.progress, 1);
    // Done, its giver's words, then its rewards on the Complete button.
    w.talk(a, giver);
    assert.match(w.layout(a), /1073103/);
    w.press(a, ML_BUTTON.complete);
    assert.match(w.layout(a), /1072201/, 'the rewards');
    assert.match(w.layout(a), /button 95 455 12000 12002 1 0 5/, 'Accept Reward, as button 5');
    const gold = w.being(a).gold;
    w.press(a, ML_BUTTON.acceptReward);
    assert.equal(w.being(a).gold, gold + 100);
    assert.ok(w.s.clilocs(a).includes(1074360), 'You receive a reward');
    assert.deepEqual(w.keys(a), []);
    assert.ok(
      w.s.events.some((e) => e.type === 'ml-quests.completed' && e.data['rewarded'] === true),
    );

    // A rat counts only in Minoc.
    const ratter = w.giver('ratgiver', 120, 119);
    w.take(a, ratter);
    w.kill(w.creature('rat', 122, 122), a);
    assert.equal(w.held(a)[0]?.objectives[0]?.progress, 0, 'not in Minoc');
    const rat = w.creature('rat', 210, 110);
    w.kill(rat, a);
    assert.equal(w.held(a)[0]?.objectives[0]?.progress, 1, 'in Minoc');
  });

  test('obtaining: toggled at the top of the pack only, counted up to what is asked, taken on completion', async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Hero', 120, 120);
    const giver = w.giver('pearlgiver', 121, 120);
    w.take(hero, giver);
    const pack = w.being(hero).pack!;
    const pearls = pack.contents().find((t) => t.graphic === BLACK_PEARL)!;
    // From one's own menu.
    const menu = w.service().menu(w.being(hero), w.being(hero));
    assert.deepEqual(
      menu.map((e) => e.cliloc),
      [6169],
      'Toggle Quest Item',
    );
    menu[0]!.run();
    assert.ok(w.s.clilocs(hero).includes(1072352));
    w.s.pick(hero, w.s.world.items.get(pearls.serial)!);
    assert.ok(pearls.questItem, 'marked');
    assert.equal(pearls.shownHue, 0x04ea);
    assert.ok(w.s.clilocs(hero).includes(1072353));
    assert.equal(w.held(hero)[0]?.objectives[0]?.progress, 10);
    // In a bag within the pack, it will not do.
    const bag = pack.add(0x0e76)!;
    const more = bag.add(BLACK_PEARL, 20, { apart: true })!;
    assert.equal(w.service().toggle(w.being(hero), more), false);
    assert.ok(w.s.clilocs(hero).includes(1074769));
    // At the top, counted up to what is asked.
    const loose = pack.add(BLACK_PEARL, 20, { apart: true })!;
    assert.equal(w.service().toggle(w.being(hero), loose), true);
    assert.equal(w.held(hero)[0]?.objectives[0]?.progress, 15, 'no more than fifteen');
    assert.ok(w.s.clilocs(hero).includes(1072273), 'done');
    // Unmarked, it counts no more.
    assert.equal(w.service().toggle(w.being(hero), loose), true);
    assert.ok(w.s.clilocs(hero).includes(1072354));
    assert.equal(w.held(hero)[0]?.objectives[0]?.progress, 10);
    w.service().toggle(w.being(hero), loose);
    // Handed in: fifteen taken, the rest unmarked.
    w.talk(hero, giver);
    w.press(hero, ML_BUTTON.acceptReward);
    assert.deepEqual(w.keys(hero), []);
    const left = pack.contents().filter((t) => t.graphic === BLACK_PEARL);
    assert.equal(
      left.reduce((n, t) => n + t.amount, 0),
      15,
    );
    assert.ok(left.every((t) => !t.questItem && t.shownHue === undefined));
  });

  test('quest items: kept on death, not dropped, traded, sold, split or used; put on, unmarked; the window shows the rows', async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Hero', 120, 120);
    const other = w.s.person(2, 'Other', 121, 121);
    const giver = w.giver('pearlgiver', 121, 120);
    w.take(hero, giver);
    const pack = w.being(hero).pack!;
    const pearls = pack.contents().find((t) => t.graphic === BLACK_PEARL)!;
    w.service().toggle(w.being(hero), pearls);
    const e = w.s.scripts.engine;
    assert.ok(e.forbidden('drop', w.being(hero), pearls), 'not on the ground');
    assert.ok(e.forbidden('use', w.being(hero), pearls), 'not used');
    const item = w.s.world.items.get(pearls.serial)!;
    const back = (): void =>
      assert.equal(pearls.container?.serial, pack.serial, 'back in the pack');
    // Not into a bag, nor onto another player (a trade), nor onto a creature.
    const bag = pack.add(0x0e76)!;
    lift(w.s.world, hero, item.serial, item.amount);
    drop(w.s.world, hero, item.serial, 0xffff, 0xffff, 0, bag.serial);
    back();
    lift(w.s.world, hero, item.serial, item.amount);
    drop(w.s.world, hero, item.serial, 0, 0, 0, other.serial);
    back();
    lift(w.s.world, hero, item.serial, item.amount);
    drop(w.s.world, hero, item.serial, 0, 0, 0, giver.serial);
    back();
    assert.ok(w.s.told(hero).some((line) => line.includes('top-most level of your backpack')));
    // Into the pack itself it goes.
    lift(w.s.world, hero, item.serial, item.amount);
    drop(w.s.world, hero, item.serial, 0xffff, 0xffff, 0, pack.serial);
    back();
    assert.ok(pearls.questItem);
    // Not sold: a mage buys black pearls, but not these.
    const mage = w.s.scripts.engine.makeCreature('mage', { map: 0, x: 121, y: 121, z: 0 }, 0)!;
    const trade = w.s.world.services.get('trade') as unknown as {
      sell(seller: unknown, vendor: number, lines: { serial: number; amount: number }[]): void;
    };
    trade.sell(w.being(hero), mage.serial, [{ serial: pearls.serial, amount: 10 }]);
    assert.equal(pearls.amount, 10, 'still theirs');
    // Not a part of the pile lifted.
    assert.notEqual(lift(w.s.world, hero, item.serial, 3), undefined);
    assert.ok(w.s.clilocs(hero).includes(1074868), 'Stacks of quest items cannot be unstacked.');
    // A plain pile dropped on it goes in beside it.
    const plain = w.s.give(hero, BLACK_PEARL, 4);
    lift(w.s.world, hero, plain.serial, 4);
    drop(w.s.world, hero, plain.serial, 0, 0, 0, item.serial);
    assert.equal(item.amount, 10, 'piled with nothing');
    // Tooltip.
    const tooltips = w.s.world.services.get('tooltips') as unknown as {
      item(t: unknown): { cliloc: number }[];
    };
    assert.ok(
      tooltips.item(pearls).some((l) => l.cliloc === 1072351),
      'Quest Item',
    );
    // Kept on death.
    w.being(hero).slay();
    w.s.clock.advance(100);
    assert.ok(pearls.exists && pearls.container?.serial === pack.serial, 'still in the pack');
  });

  test('a quest item put on is one no more, and counts no more', async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Hero', 120, 120);
    w.take(hero, w.giver('ringgiver', 121, 120));
    const ring = w.being(hero).give(0x108a)!;
    assert.equal(w.service().toggle(w.being(hero), ring), true);
    assert.equal(w.held(hero)[0]?.objectives[0]?.progress, 1);
    w.being(hero).putOn(ring, 8);
    assert.equal(ring.questItem, false);
    assert.equal(ring.shownHue, undefined);
    assert.ok(w.s.clilocs(hero).includes(1074769));
    assert.equal(w.held(hero)[0]?.objectives[0]?.progress, 0);
  });

  test('a quest of the engine before, held beside these, is a row of the log that opens its own', async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Hero', 120, 120);
    w.being(hero).save('quest', {
      key: 'the summoning',
      data: {},
      objectives: [],
      conversations: [],
    });
    w.take(hero, w.giver('testgiver', 121, 120));
    w.service().questButton(w.being(hero));
    const log = w.layout(hero);
    assert.match(log, /button 368 140 9904 9905 1 0 11/, 'the quest of these eras');
    assert.match(log, /button 368 161 9904 9905 1 0 99/, 'and the one of the eras before');
    assert.match(log, /xmfhtmlgumpcolor 98 161 270 21 1050025 /, 'its name');
    w.press(hero, 99);
  });

  test('delivering: made in the pack, none if it will not fit, handed over at the destination', async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Hero', 120, 120);
    const giver = w.giver('parcelgiver', 121, 120);
    const receiver = w.giver('testreceiver', 125, 125);
    w.take(hero, giver);
    const pack = w.being(hero).pack!;
    const parcels = pack.contents().filter((t) => t.graphic === PARCEL);
    assert.equal(parcels.length, 2);
    assert.ok(parcels.every((t) => t.questItem));
    w.service().questButton(w.being(hero));
    w.press(hero, ML_BUTTON.firstRow);
    w.press(hero, ML_BUTTON.next);
    const objectives = w.layout(hero);
    assert.match(objectives, /1072207/, 'Deliver');
    assert.match(objectives, /1072379/, 'Deliver to');
    assert.match(objectives, /The Receiver/);
    w.talk(hero, receiver);
    assert.ok(w.s.clilocs(hero).includes(1046258), 'Your quest is complete.');
    assert.match(w.layout(hero), /Thank you\./);
    w.press(hero, ML_BUTTON.complete);
    assert.ok(
      pack.contents().every((t) => t.graphic !== PARCEL),
      'the parcels taken',
    );
    w.press(hero, ML_BUTTON.acceptReward);
    assert.deepEqual(w.keys(hero), []);

    // A pack with no room: the quest is not taken.
    const full = w.s.person(2, 'Full', 120, 121);
    w.being(full).pack!.setHolds(1);
    w.take(full, giver);
    assert.ok(w.s.clilocs(full).includes(503200));
    assert.ok(w.s.clilocs(full).includes(1075574));
    assert.deepEqual(w.keys(full), []);
    assert.ok(
      w
        .being(full)
        .pack!.contents()
        .every((t) => t.graphic !== PARCEL),
    );
  });

  test('an escort follows, and arriving completes the quest; left out of sight two minutes, it fails', async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Hero', 120, 120);
    const guide = w.giver('testescort', 121, 120);
    w.take(hero, guide);
    assert.equal(w.escorted(guide).masterSerial, hero.serial, 'it follows');
    w.being(hero).moveTo({ x: 210, y: 110 });
    w.escorted(guide).moveTo({ x: 211, y: 110 });
    w.s.clock.advance(1100);
    assert.ok(w.s.clilocs(hero).includes(1042809), 'We have arrived!');
    assert.ok(w.s.clilocs(hero).includes(1046258), 'Your quest is complete.');
    assert.deepEqual(w.keys(hero), [], 'its rewards given, none being an item');
    const virtues = w.s.world.services.get('virtues') as unknown as {
      points(who: unknown, v: string): number;
    };
    assert.equal(virtues.points(w.being(hero), 'compassion'), 200);
    w.s.clock.advance(6000);
    assert.equal(w.escorted(guide), undefined, 'gone');

    const other = w.s.person(2, 'Other', 120, 122);
    const second = w.giver('testescort', 121, 122);
    w.take(other, second);
    assert.deepEqual(w.keys(other), ['lead me']);
    w.being(other).moveTo({ x: 400, y: 400 });
    w.s.clock.advance(122_000);
    assert.ok(w.s.clilocs(other).includes(1071194), 'You have failed your escort quest…');
    w.s.clock.advance(6000);
    assert.deepEqual(w.keys(other), [], 'its escort gone, the quest with it');
    assert.ok(w.s.events.some((e) => e.type === 'ml-quests.failed'));
  });

  test('a timed objective fails when its time is up, counting only while its owner is in the game', async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Hero', 120, 120);
    const giver = w.giver('hurrygiver', 121, 120);
    w.take(hero, giver);
    w.s.clock.advance(5000);
    const left = w.held(hero)[0]!.objectives[0]!.seconds!;
    assert.ok(left <= 6 && left >= 4, `about five seconds left (${left})`);
    // Away, it waits.
    w.s.world.remove(hero);
    w.s.clock.advance(60_000);
    w.s.world.add(hero);
    assert.equal(w.held(hero)[0]!.objectives[0]!.seconds, left);
    w.s.clock.advance(7000);
    assert.ok(w.s.clilocs(hero).includes(1072258), 'You failed to complete an objective in time!');
    assert.equal(w.held(hero)[0]!.objectives[0]!.progress, -1);
    w.service().questButton(w.being(hero));
    assert.match(w.layout(hero), /<BASEFONT COLOR=#780000>Hurry</, 'red, for a failed quest');
  });

  test('a starting item offers its quest, delivers itself, and crumbles when its lifespan is up', async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Hero', 120, 120);
    const receiver = w.giver('testreceiver', 125, 125);
    const letter = w.being(hero).give('ml test letter')!;
    const tooltips = w.s.world.services.get('tooltips') as unknown as {
      item(t: unknown): { cliloc: number; args?: string }[];
    };
    const lines = tooltips.item(letter);
    assert.ok(
      lines.some((l) => l.cliloc === 1072351),
      'Quest Item',
    );
    assert.equal(letter.data['blessed'], true, 'blessed');
    assert.ok(
      lines.some((l) => l.cliloc === 1072517 && l.args === '30'),
      'Lifespan: 30 seconds',
    );
    w.s.world.itemHandled?.(hero, w.s.world.items.get(letter.serial)!, 'use', undefined);
    assert.match(w.layout(hero), /The Letter/);
    w.press(hero, ML_BUTTON.acceptQuest);
    assert.ok(letter.questItem, 'the letter is what is delivered');
    w.talk(hero, receiver);
    assert.ok(w.s.clilocs(hero).includes(1046258));
    assert.deepEqual(w.keys(hero), [], 'given at once, with no words and no item to give');
    assert.equal(letter.exists, false, 'the letter taken');

    const another = w.being(hero).give('ml test letter')!;
    tooltips.item(another);
    w.s.clock.advance(31_000);
    assert.equal(another.exists, false, 'crumbled');
  });

  test('staff: the window has a button to finish a quest; the character block and actions work offline', async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Hero', 120, 120);
    hero.accessLevel = 1;
    const giver = w.giver('testgiver', 121, 120);
    w.take(hero, giver);
    w.service().questButton(w.being(hero));
    w.press(hero, ML_BUTTON.firstRow);
    assert.match(w.layout(hero), /button 379 60 5545 5545 1 0 9/, 'Complete Quest, as button 9');
    w.press(hero, ML_BUTTON.completeQuest);
    assert.equal(w.held(hero)[0]?.objectives[0]?.progress, 3);
    const block = w.service().describe(w.being(hero).saved) as {
      held: {
        key: string;
        objectives: { kind: string; progress: number; max: number }[];
        completed: boolean;
      }[];
      quests: string[];
    };
    assert.equal(block.held[0]?.key, 'gnaw hunt');
    assert.deepEqual(block.held[0]?.objectives[0], {
      kind: 'slay',
      progress: 3,
      max: 3,
      seconds: null,
      completed: true,
      failed: false,
    });
    assert.ok(block.quests.includes('pearls'));
    // Offline: what is saved is changed.
    let saved: Record<string, unknown> = {};
    const said = w
      .service()
      .staffQuest(99, 'Away', saved, (p) => void (saved = p), { quest: 'busy 1', action: 'start' });
    assert.equal(typeof said, 'string');
    assert.deepEqual(
      (saved['mlQuests'] as { key: string }[]).map((q) => q.key),
      ['busy 1'],
    );
    const refused = w
      .service()
      .staffQuest(99, 'Away', saved, (p) => void (saved = p), { quest: 'parcel', action: 'start' });
    assert.equal(typeof refused, 'object', 'a delivery is begun only in the game');
    w.service().staffQuest(99, 'Away', saved, (p) => void (saved = p), {
      quest: 'busy 1',
      action: 'set',
      objective: 0,
      progress: 1,
    });
    assert.equal(
      (saved['mlQuests'] as { objectives: { progress: number }[] }[])[0]?.objectives[0]?.progress,
      1,
    );
    w.service().staffQuest(99, 'Away', saved, (p) => void (saved = p), {
      quest: 'busy 1',
      action: 'resign',
    });
    assert.equal(saved['mlQuests'], undefined);
  });

  test("before Mondain's Legacy there is none of it", async () => {
    const w = await mlWorld('se');
    assert.equal(w.s.world.services.get('ml-quests'), undefined);
    const hero = w.s.person(1, 'Hero', 120, 120);
    const giver = w.giver('testgiver', 121, 120);
    w.talk(hero, giver);
    assert.ok(![...hero.gumps.values()].some((g) => g.typeId === ML_WINDOW.quest));
  });
});

describe("Mondain's Legacy's quests: the panel and the API", () => {
  test("GET /api/character's mlQuests, and the actions on a character in the game and out of it", async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Hero', 120, 120);
    const { s } = w;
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
    const act = async (path: string, body: object): Promise<string> =>
      String(await api.actions[path]!.run({ serial: hero.serial, ...body }, 'boss'));
    assert.match(
      await act('/api/characters/ml-quest', { quest: 'gnaw hunt', action: 'start' }),
      /holds "gnaw hunt"/,
    );
    assert.match(
      await act('/api/characters/ml-quest', {
        quest: 'gnaw hunt',
        action: 'set',
        objective: 0,
        progress: 2,
      }),
      /2 of 3/,
    );
    const sheet = api.reads['/api/character']!('boss', new URLSearchParams({ serial: '1' })) as {
      mlQuests: { held: { key: string; objectives: { progress: number }[] }[] };
    };
    assert.equal(sheet.mlQuests.held[0]?.key, 'gnaw hunt');
    assert.equal(sheet.mlQuests.held[0]?.objectives[0]?.progress, 2);
    await assert.rejects(
      Promise.resolve().then(() =>
        act('/api/characters/ml-quest', { quest: 'nothing such', action: 'start' }),
      ),
      /no quest "nothing such"/,
    );
    assert.match(
      await act('/api/characters/ml-quest', { quest: 'gnaw hunt', action: 'complete' }),
      /done/,
    );
    assert.match(
      await act('/api/characters/ml-quest', { quest: 'gnaw hunt', action: 'resign' }),
      /resigned/,
    );
    assert.deepEqual(w.keys(hero), []);
    // Waits and chains.
    w.being(hero).save('mlQuestsDone', { daily: { until: Date.now() + 60_000 } });
    w.being(hero).save('mlQuestChains', { 'test chain': { quest: 'chain two' } });
    assert.match(
      await act('/api/characters/ml-quest-wait', { quest: 'daily' }),
      /may take "daily" again/,
    );
    assert.equal(w.being(hero).saved['mlQuestsDone'], undefined);
    assert.match(
      await act('/api/characters/ml-chain', { chain: 'test chain', remove: true }),
      /afresh/,
    );
    assert.equal(w.being(hero).saved['mlQuestChains'], undefined);
    assert.match(
      await act('/api/characters/ml-chain', {
        chain: 'test chain',
        quest: 'chain two',
        giver: 'chaingiver',
      }),
      /taken up again at "chain two"/,
    );
    // The world's line.
    const world = (await api.reads['/api/world']!('boss', new URLSearchParams())) as {
      mlQuests: { quests: number; players: unknown[] };
    };
    assert.ok(world.mlQuests.quests > 10);
    // Out of the game, what is saved is changed.
    s.world.remove(hero);
    assert.match(
      await act('/api/characters/ml-quest', { quest: 'busy 1', action: 'start' }),
      /holds "busy 1"/,
    );
    assert.deepEqual(
      (s.world.characters.get(1)?.props?.['mlQuests'] as { key: string }[]).map((q) => q.key),
      ['busy 1'],
    );
  });
});
