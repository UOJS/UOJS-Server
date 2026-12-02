import assert from 'node:assert/strict';
import { after, before, describe, mock, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { MlQuests } from '../scripts/game/quests/_ml-quests.ts';
import { GREETINGS, NEWS } from '../scripts/game/features/town-cryer/_data.ts';
import { eventTime, type TownCryerStaff } from '../scripts/game/features/town-cryer/index.ts';
import { scene } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('town-cryer');

/**
 * The real world's clock, held to a day of the test's own: a greeting's Created and Expires dates are
 * shown in its window, held to the golden, so they must not move with the day the tests run on.
 * Time still passes as it does.
 */
const realNow = Date.now;
const TODAY = Date.UTC(2026, 0, 15, 12);
before(() => {
  const began = realNow();
  Date.now = () => TODAY + (realNow() - began);
});
after(() => {
  Date.now = realNow;
});

/**
 * The Town Cryer (Endless Journey, Publish 99): the paper a crier hands out,
 * its sections and posting, the greeting at login, and where the criers
 * stand. On Trammel at its own size, without terrain.
 */

const TRAMMEL = 1;
const PAPER = 0x5000 + 0x7c01;
const GREETING = 0x5000 + 0x7c03;
const QUEST_WINDOW = 0x5000 + 0x6d51;
const at = (x: number, y: number) => ({ map: TRAMMEL, x, y, z: 0 });

interface Shown {
  serial: number;
  typeId: number;
  layout: string;
  buttons: { x: number; y: number; art: number; id: number }[];
  entries: { x: number; y: number; id: number }[];
  clilocs: number[];
  lines: string[];
}

async function world(era: EraKey = 'ej') {
  const s = scene();
  for (const map of [
    { id: 0, name: 'Felucca', width: 7168, height: 4096 },
    { id: TRAMMEL, name: 'Trammel', width: 7168, height: 4096, since: 'uor' as const },
  ])
    s.world.maps.set(map.id, { ...map, fileIndex: map.id, tiles: undefined });
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((e) => /town-cr/i.test(e.where)),
    [],
  );
  s.clock.advance(2000);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const cryer = (): TownCryerStaff | undefined =>
    s.world.services.get('town-cryer') as unknown as TownCryerStaff | undefined;
  const ml = () => s.world.services.get('ml-quests') as unknown as MlQuests;
  let serial = 1;
  const player = (name: string): Mobile => {
    const m = s.person(serial++, name, 10, 10);
    s.world.relocate(m, at(1000, 1000));
    return m;
  };
  const crier = engine.makeCreature('towncrier', at(1001, 1000), 0)!;
  /** The last window of a type sent to someone, read back from its packet. */
  const shown = (m: Mobile, typeId = PAPER): Shown => {
    const packet = s
      .packets(m, 0xb0)
      .filter((p) => p.readUInt32BE(7) === typeId)
      .at(-1);
    assert.ok(packet, `${m.name} was shown no such window`);
    const length = packet.readUInt16BE(19);
    const layout = packet.subarray(21, 21 + length).toString('latin1');
    let index = 21 + length;
    const count = packet.readUInt16BE(index);
    index += 2;
    const lines: string[] = [];
    for (let i = 0; i < count; i++) {
      const size = packet.readUInt16BE(index);
      index += 2;
      let line = '';
      for (let c = 0; c < size; c++, index += 2)
        line += String.fromCharCode(packet.readUInt16BE(index));
      lines.push(line);
    }
    return {
      serial: packet.readUInt32BE(3),
      typeId,
      layout,
      lines,
      buttons: [...layout.matchAll(/\{ button (\d+) (\d+) (\d+) (\d+) 1 0 (\d+) \}/g)].map((m) => ({
        x: Number(m[1]),
        y: Number(m[2]),
        art: Number(m[3]),
        id: Number(m[5]),
      })),
      entries: [...layout.matchAll(/\{ textentry (\d+) (\d+) \d+ \d+ \d+ (\d+) \d+ \}/g)].map(
        (m) => ({ x: Number(m[1]), y: Number(m[2]), id: Number(m[3]) }),
      ),
      clilocs: [...layout.matchAll(/\{ xmfhtml\w* \d+ \d+ \d+ \d+ (\d+)/g)].map((m) =>
        Number(m[1]),
      ),
    };
  };
  const isOpen = (m: Mobile, typeId = PAPER): boolean =>
    [...m.gumps.values()].some((g) => g.typeId === typeId);
  /** Presses the button at a spot of the window, typing into its boxes by where they are. */
  const press = (
    m: Mobile,
    x: number,
    y: number,
    typed: { x: number; y: number; text: string }[] = [],
    typeId = PAPER,
  ): void => {
    const w = shown(m, typeId);
    const button = w.buttons.find((b) => b.x === x && b.y === y);
    assert.ok(button, `${m.name} has a button at ${x}, ${y}`);
    const text = new Map<number, string>();
    for (const one of typed) {
      const entry = w.entries.find((e) => e.x === one.x && e.y === one.y);
      assert.ok(entry, `a box at ${one.x}, ${one.y}`);
      text.set(entry.id, one.text);
    }
    answerGump(m, w.serial, typeId, { button: button.id, switches: [], text });
  };
  const menuOf = (m: Mobile) =>
    (
      cryer() as unknown as {
        menu(viewer: Being, target: Being): { cliloc: number; enabled?: boolean; run(): void }[];
      }
    ).menu(being(m), crier);
  const said = (m: Mobile): number[] => s.clilocs(m);
  return { s, engine, being, cryer, ml, player, crier, shown, isOpen, press, menuOf, said };
}

describe('The Town Cryer', () => {
  test('is of Endless Journey: none before it', async () => {
    const { cryer } = await world('tol');
    assert.equal(cryer(), undefined);
  });

  test('a crier double-clicked opens the paper at its News, every article listed', async () => {
    const { s, player, crier, shown } = await world();
    const reader = player('Reader');
    void s.scripts.usedCreature(reader, s.world.mobiles.get(crier.serial)!);
    const paper = shown(reader);
    for (const article of NEWS)
      assert.ok(paper.clilocs.includes(article.title), `${article.key} listed`);
    // The four sections' buttons along the foot, News lit.
    for (const [x, art] of [
      [275, 0x5f6],
      [355, 0x5f3],
      [435, 0x5f7],
      [515, 0x5f1],
    ] as const)
      assert.ok(paper.buttons.some((b) => b.x === x && b.y === 598 && b.art === art));
  });

  test('"news" opens the paper, even from a crier crying', async () => {
    const { s, player, crier, isOpen } = await world();
    const reader = player('Reader');
    crier.data['crying'] = true;
    s.say(reader, 'news');
    assert.ok(isOpen(reader));
  });

  test('an article opens with its picture, Learn More opens its page, and Quest offers its quest once', async () => {
    const { s, player, crier, shown, press, isOpen, ml, being, said } = await world();
    const reader = player('Reader');
    void s.scripts.usedCreature(reader, s.world.mobiles.get(crier.serial)!);
    const index = NEWS.findIndex((one) => one.key === 'castle blackthorn');
    press(reader, 50, 170 + index * 23);
    const article = shown(reader);
    assert.ok(article.layout.includes(`gumppic 468 213 ${NEWS[index]!.image}`));
    assert.ok(article.clilocs.includes(NEWS[index]!.body));
    press(reader, 147, 600);
    const browser = s.packets(reader, 0xa5).at(-1);
    assert.ok(browser, 'the browser is opened');
    assert.equal(browser.subarray(3, browser.length - 1).toString('latin1'), NEWS[index]!.url);
    press(reader, 545, 600);
    assert.ok(isOpen(reader, QUEST_WINDOW), 'the quest is offered');
    answerGump(reader, shown(reader, QUEST_WINDOW).serial, QUEST_WINDOW, {
      button: 4,
      switches: [],
      text: new Map(),
    });
    assert.ok(ml().holds(being(reader), 'a visit to castle blackthorn'));
    // Held: nothing more for them.
    void s.scripts.usedCreature(reader, s.world.mobiles.get(crier.serial)!);
    press(reader, 50, 170 + index * 23);
    press(reader, 545, 600);
    assert.equal(said(reader).at(-1), 1080107);
  });

  test('an article whose quest is done is greyed', async () => {
    const { s, player, crier, shown, ml, being } = await world();
    const reader = player('Reader');
    const done = ml() as unknown as { done(who: Being, key: string): boolean };
    mock.method(done, 'done', (_who: Being, key: string) => key === 'paladins of trinsic');
    void s.scripts.usedCreature(reader, s.world.mobiles.get(crier.serial)!);
    const index = NEWS.findIndex((one) => one.key === 'shame');
    const grey = shown(reader).layout.match(
      new RegExp(
        `xmfhtmlgumpcolor 87 ${170 + index * 23} \\d+ \\d+ ${NEWS[index]!.title} 0 0 (\\d+)`,
      ),
    );
    assert.ok(grey, 'the shame article is coloured');
    void being;
  });

  test("Going Gumshoe's article has no Quest button until its quest exists", async () => {
    const { s, player, crier, shown, press } = await world();
    const reader = player('Reader');
    void s.scripts.usedCreature(reader, s.world.mobiles.get(crier.serial)!);
    const index = NEWS.findIndex((one) => one.key === 'going gumshoe');
    press(reader, 50, 170 + index * 23);
    const has = shown(reader).buttons.some((b) => b.x === 545 && b.y === 600);
    const { ML_QUESTS } = await import('../scripts/game/quests/_ml-quests.ts');
    assert.equal(has, ML_QUESTS.has('going gumshoe'));
  });

  test('EM posts: staff alone, 1 to 30 days, a headline and a paragraph, fifteen at once, then gone at expiry', async (t) => {
    const { player, menuOf, shown, press, said, cryer, s } = await world();
    const reader = player('Reader');
    assert.deepEqual(menuOf(reader), [], 'a player is offered nothing');
    const staff = player('Staff');
    s.world.mobiles.get(staff.serial)!.accessLevel = 1;
    const update = menuOf(staff).find((e) => e.cliloc === 1158022);
    assert.ok(update, 'Update EM Town Crier');
    assert.ok(
      !menuOf(staff).some((e) => e.cliloc === 1011405),
      'Change Greeting is an administrator’s',
    );
    update.run();
    const typed = (headline: string, body: string, days: string) => [
      { x: 59, y: 195, text: headline },
      { x: 59, y: 240, text: body },
      { x: 156, y: 360, text: days },
    ];
    press(staff, 40, 615, typed('A gathering', 'At the bank', '0'));
    assert.equal(said(staff).at(-1), 1158033);
    press(staff, 40, 615, typed('', 'At the bank', '3'));
    assert.equal(said(staff).at(-1), 1158032);
    // What was typed is kept for another try.
    assert.ok(shown(staff).lines.includes('At the bank'));
    press(staff, 40, 615, typed('A gathering', 'At the bank', '3'));
    assert.equal(said(staff).at(-1), 1158039);
    const em = cryer()!.status()['em'] as { title: string }[];
    assert.deepEqual(
      em.map((one) => one.title),
      ['A gathering'],
    );
    for (let i = 1; i < 15; i++)
      assert.equal(
        typeof cryer()!.staff('em', { title: `Event ${i}`, body1: 'Words', days: 30 }),
        'string',
      );
    assert.deepEqual(cryer()!.staff('em', { title: 'One more', body1: 'Words', days: 30 }), {
      error: 'The EM section is full (fifteen at once).',
    });
    assert.equal(menuOf(staff).find((e) => e.cliloc === 1158022)?.enabled, false);
    t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 4 * 24 * 3600 * 1000 });
    assert.equal((cryer()!.status()['em'] as unknown[]).length, 14, 'the three days’ one is gone');
  });

  test('city posts are the governor’s: 1 to 14 days, five at once, checked before anything changes', async () => {
    const { player, menuOf, press, said, cryer, s, being, shown } = await world();
    const governor = player('Governor');
    assert.ok(!menuOf(governor).some((e) => e.cliloc === 1158023));
    const loyalty = s.world.services.get('city-loyalty') as unknown as {
      governorOf(city: string): number | undefined;
    };
    mock.method(loyalty, 'governorOf', (city: string) =>
      city === 'minoc' ? governor.serial : undefined,
    );
    const update = menuOf(governor).find((e) => e.cliloc === 1158023);
    assert.ok(update, 'Update City Town Crier');
    update.run();
    const typed = (headline: string, body: string, days: string) => [
      { x: 59, y: 235, text: headline },
      { x: 59, y: 285, text: body },
      { x: 156, y: 330, text: days },
    ];
    press(governor, 40, 615, typed('Ore for all', 'The mines are open', '15'));
    assert.equal(said(governor).at(-1), 1158042);
    press(governor, 40, 615, typed('Ore for all', 'The mines are open', '14'));
    assert.equal(said(governor).at(-1), 1158039);
    const city = () => cryer()!.status()['city'] as { id: number; city: string; title: string }[];
    assert.deepEqual(
      city().map((one) => [one.city, one.title]),
      [['minoc', 'Ore for all']],
    );
    // A change that will not do leaves the article as it was.
    const paper = shown(governor);
    const edit = paper.buttons.find((b) => b.x === 735 && b.y === 300);
    assert.ok(edit, 'the governor may change it');
    press(governor, 735, 300);
    press(governor, 40, 615, typed('Changed', 'Changed too', '99'));
    assert.equal(said(governor).at(-1), 1158042);
    assert.equal(city()[0]!.title, 'Ore for all');
    for (let i = 0; i < 4; i++) {
      update.run();
      press(governor, 40, 615, typed(`News ${i}`, 'Words', '1'));
    }
    assert.equal(city().length, 5);
    update.run();
    assert.equal(said(governor).at(-1), 1158038);
    void being;
  });

  test('guild notices: leaders and warlords of twenty, one each, this month or next, gone after their day; staff bar a guild', async (t) => {
    const { player, menuOf, press, said, cryer, s } = await world();
    const leader = player('Leader');
    const fake = {
      guildOf: () => ({ id: 'g1', name: 'The Order', abbreviation: 'ORD' }),
      details: () => ({
        leader: leader.serial,
        members: Array.from({ length: 19 }, (_, i) => i + 100),
      }),
      memberOf: (serial: number) => ({
        id: 'g1',
        name: 'The Order',
        rank: serial === leader.serial ? 4 : 1,
        title: '',
      }),
      relation: () => undefined,
      warring: () => false,
      dismiss: () => undefined,
    };
    s.world.services.set('guilds', fake as never);
    assert.ok(!menuOf(leader).some((e) => e.cliloc === 1158024), 'nineteen members: no');
    fake.details = () => ({
      leader: leader.serial,
      members: Array.from({ length: 20 }, (_, i) => i + 100),
    });
    const update = menuOf(leader).find((e) => e.cliloc === 1158024);
    assert.ok(update, 'Update Guild Town Crier');
    // The shard's clock: UTC's, the calendar's own time zone unless staff set another.
    const now = new Date(Date.now());
    const later = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 15, 20));
    update.run();
    const typed = (month: string) => [
      { x: 59, y: 210, text: 'Hunt' },
      { x: 139, y: 240, text: month },
      { x: 324, y: 240, text: String(later.getUTCDate()) },
      { x: 530, y: 240, text: String(later.getUTCHours()) },
      { x: 59, y: 310, text: 'Bring bandages' },
      { x: 59, y: 360, text: 'Britain bank' },
    ];
    press(leader, 40, 615, typed(String(((now.getUTCMonth() + 2) % 12) + 1)));
    assert.equal(said(leader).at(-1), 1158032, 'two months on will not do');
    press(leader, 40, 615, typed(String(later.getUTCMonth() + 1)));
    assert.equal(said(leader).at(-1), 1158039);
    const guild = () => cryer()!.status()['guild'] as { title: string; abbreviation: string }[];
    assert.equal(guild().length, 1);
    assert.equal(menuOf(leader).find((e) => e.cliloc === 1158024)?.enabled, false, 'one each');
    // A warlord may change it; a member may not post.
    const member = player('Member');
    assert.ok(!menuOf(member).some((e) => e.cliloc === 1158024));
    // Gone once its day is over.
    t.mock.timers.enable({
      apis: ['Date'],
      now: Date.UTC(later.getUTCFullYear(), later.getUTCMonth(), later.getUTCDate() + 1, 0, 1),
    });
    assert.equal(guild().length, 0);
    // The sweep every five minutes takes it away for good, telling of it.
    s.clock.advance(301_000);
    t.mock.timers.reset();
    assert.equal(guild().length, 0);
    assert.ok(
      s.events.some(
        (e) =>
          e.type === 'town-cryer.removed' &&
          e.data['section'] === 'guild' &&
          e.data['why'] === 'expired',
      ),
    );
    // Barred, a guild may not post, and its notice goes.
    update.run();
    press(leader, 40, 615, typed(String(later.getUTCMonth() + 1)));
    assert.equal(guild().length, 1);
    assert.equal(typeof cryer()!.staff('bar', { guild: 'g1' }), 'string');
    assert.equal(guild().length, 0);
    assert.ok(!menuOf(leader).some((e) => e.cliloc === 1158024));
    assert.equal(typeof cryer()!.staff('unbar', { guild: 'g1' }), 'string');
    assert.ok(menuOf(leader).some((e) => e.cliloc === 1158024));
  });

  test('a guild event is this month or next, at an hour to come', () => {
    // The shard's clock is UTC's unless a time zone is given.
    const now = Date.UTC(2019, 11, 20, 12);
    assert.equal(eventTime('12', '19', '20', now), undefined, 'past');
    assert.equal(eventTime('12', '20', '12', now), undefined, 'this very hour is past');
    assert.equal(eventTime('12', '20', '13', now)?.event, Date.UTC(2019, 11, 20, 13));
    const january = eventTime('1', '5', '9', now)!;
    assert.equal(january.event, Date.UTC(2020, 0, 5, 9), "December's next is next year's");
    assert.equal(january.expires, Date.UTC(2020, 0, 6));
    assert.equal(eventTime('2', '1', '9', now), undefined, 'two months on');
    assert.equal(eventTime('12', '32', '9', now), undefined, 'no such day');
    assert.equal(
      eventTime('11', '31', '9', Date.UTC(2019, 10, 1)),
      undefined,
      'no 31st of November',
    );
    assert.equal(eventTime('12', '25', '24', now), undefined, 'no such hour');
    // In New York: the hour typed is New York's, and the notice goes at its midnight.
    const york = eventTime('12', '20', '9', Date.UTC(2019, 11, 20, 12), 'America/New_York')!;
    assert.equal(york.event, Date.UTC(2019, 11, 20, 14), "nine in New York's morning");
    assert.equal(york.expires, Date.UTC(2019, 11, 21, 5));
    // Half past midnight UTC on the 1st of January is still December in New York.
    const lateNight = Date.UTC(2020, 0, 1, 0, 30);
    assert.ok(eventTime('12', '31', '23', lateNight, 'America/New_York'));
    assert.equal(eventTime('12', '31', '23', lateNight), undefined, 'gone by, by UTC');
  });

  test("guild notices are written, shown and ended in the shard's time zone, named on the form", async (t) => {
    const { player, menuOf, press, shown, cryer, s } = await world();
    s.scripts.setSetting('system:schedule', 'timeZone', 'America/New_York');
    const leader = player('Leader');
    s.world.services.set('guilds', {
      guildOf: () => ({ id: 'g1', name: 'The Order', abbreviation: 'ORD' }),
      details: () => ({
        leader: leader.serial,
        members: Array.from({ length: 20 }, (_, i) => i + 100),
      }),
      memberOf: () => ({ id: 'g1', name: 'The Order', rank: 4, title: '' }),
      relation: () => undefined,
      warring: () => false,
      dismiss: () => undefined,
    } as never);
    // 15 January 2026 at noon UTC is seven in the morning in New York.
    menuOf(leader)
      .find((e) => e.cliloc === 1158024)!
      .run();
    assert.ok(shown(leader).lines.includes('America/New_York'), 'the form names the zone');
    press(leader, 40, 615, [
      { x: 59, y: 210, text: 'Hunt' },
      { x: 139, y: 240, text: '1' },
      { x: 324, y: 240, text: '20' },
      { x: 530, y: 240, text: '21' },
      { x: 59, y: 310, text: 'Bring bandages' },
      { x: 59, y: 360, text: 'Britain bank' },
    ]);
    const guild = () => cryer()!.status()['guild'] as { event: string; expires: string }[];
    assert.deepEqual(shown(leader).lines, ['1-20 [ORD] Hunt'], "listed by New York's date");
    assert.equal(cryer()!.status()['timeZone'], 'America/New_York');
    assert.equal(guild().length, 1);
    // Nine at night in New York is two in the morning UTC, the next day; it goes at New York's midnight.
    assert.equal(guild()[0]!.event, '2026-01-21T02:00:00.000Z');
    assert.equal(guild()[0]!.expires, '2026-01-21T05:00:00.000Z');
    t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 21, 4, 59) });
    assert.equal(guild().length, 1, 'still the 20th in New York');
    t.mock.timers.setTime(Date.UTC(2026, 0, 21, 5, 1));
    assert.equal(guild().length, 0, "gone at New York's midnight");
    t.mock.timers.reset();
  });

  test('the greeting: near a crier at login, sparing one who asks until a new one is written', async () => {
    const { s, player, shown, press, isOpen, cryer } = await world();
    const near = player('Near');
    s.world.events.emit('player.enter', { serial: near.serial, name: near.name });
    s.clock.advance(1500);
    assert.ok(isOpen(near, GREETING));
    assert.ok(shown(near, GREETING).clilocs.includes(GREETINGS[0]!.body));
    press(near, 525, 625, [], GREETING);
    s.world.events.emit('player.enter', { serial: near.serial, name: near.name });
    s.clock.advance(1500);
    assert.equal(s.packets(near, 0xb0).filter((p) => p.readUInt32BE(7) === GREETING).length, 1);
    // Far from any crier: none, until the shard writes one of its own.
    const far = player('Far');
    s.world.relocate(s.world.mobiles.get(far.serial)!, at(3000, 3000));
    s.world.events.emit('player.enter', { serial: far.serial, name: far.name });
    s.clock.advance(1500);
    assert.ok(!isOpen(far, GREETING));
    assert.equal(
      typeof cryer()!.staff('greeting', {
        title: 'Welcome',
        body1: 'A feast tonight',
        days: 3,
        link: 'https://example.com/feast',
      }),
      'string',
    );
    s.world.events.emit('player.enter', { serial: far.serial, name: far.name });
    s.clock.advance(1500);
    assert.ok(isOpen(far, GREETING));
    assert.ok(shown(far, GREETING).lines.some((line) => line.includes('A feast tonight')));
    // The one who was spared is shown the new one.
    s.world.events.emit('player.enter', { serial: near.serial, name: near.name });
    s.clock.advance(1500);
    assert.equal(s.packets(near, 0xb0).filter((p) => p.readUInt32BE(7) === GREETING).length, 2);
  });

  test('criers stand at the banks, the starting inns and the Eodon moongate; the wandering ones end', async () => {
    const { cryer, s, crier } = await world();
    const points = (
      cryer() as unknown as {
        spawnPoints(): { map: number; x: number; y: number; range: number; since: string }[];
      }
    ).spawnPoints();
    assert.ok(points.length >= 50);
    assert.ok(points.every((p) => p.range === 0 && p.since === 'ej'));
    assert.ok(
      points.some((p) => p.map === 5 && p.x === 717 && p.y === 1861),
      'the Eodon moongate',
    );
    assert.ok(
      points.some((p) => p.map === 1 && p.x === 1494 && p.y === 1627),
      'Sweet Dreams Inn',
    );
    const revised = (
      cryer() as unknown as { revise(p: unknown): { until?: string }[] | undefined }
    ).revise({
      id: 'x',
      map: 1,
      x: 1,
      y: 1,
      z: 0,
      range: 5,
      entries: [{ kind: 'towncrier', max: 1 }],
    });
    assert.equal(revised?.[0]?.until, 'ej');
    assert.equal(
      (cryer() as unknown as { revise(p: unknown): unknown }).revise({
        id: 'y',
        entries: [{ kind: 'banker', max: 1 }],
      }),
      undefined,
    );
    assert.equal(crier.data['cantWalk'], true, 'a crier of the era stands still');
    void s;
  });
});
