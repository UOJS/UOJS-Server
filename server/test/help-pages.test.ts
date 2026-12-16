import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { PacketReader, PacketWriter } from '@uojs/protocol';
import { buildApi } from '../src/admin/admin-api.ts';
import { pageStats, percentile, searchHistory, type PastPage } from '../src/admin/pages-api.ts';
import { PanelRequests } from '../src/admin/panel-requests.ts';
import { defaultConfig } from '../src/config.ts';
import { buildHandlers } from '../src/network/handlers/index.ts';
import { UoServer } from '../src/server.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene, type Scene } from './support/scene.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';
import { testRoles } from './support/roles.ts';

/**
 * The help page queue as staff work it beyond the game's own: assigning a page to a staff
 * account, staff notes, the urgent mark and the queue's order, the page history every page goes
 * to as it leaves the queue (and its search and bounds), the figures, pages kept through a
 * logout (and a restart) where the setting says, who on the panel may use it, and "[pages"
 * showing it all in the game (game/social/help.ts, admin/pages-api.ts).
 */

const handlers = buildHandlers();

interface Said {
  by: string;
  text: string;
  at: number;
}
interface Page {
  id: number;
  sender: number;
  senderName: string;
  type: string;
  message: string;
  sent: number;
  handler?: { serial?: number; name: string };
  assigned?: { account: string; by: string };
  notes?: Said[];
  urgent?: { by: string };
  away?: number;
  firstHandled?: number;
  firstBy?: string;
  responses: Said[];
}
interface Help {
  pages(): Page[];
  history(): PastPage[];
  handle(id: number, by: unknown): string | undefined;
  abandon(id: number, by: unknown): string | undefined;
  handled(id: number, by: unknown): string | undefined;
  remove(id: number, by: unknown): string | undefined;
  answer(id: number, by: unknown, text: string, close?: boolean): string | undefined;
  assign(id: number, account: string | undefined, by: unknown): string | undefined;
  note(id: number, by: unknown, text: string): string | undefined;
  setUrgent(id: number, on: boolean, by: unknown): string | undefined;
}

// A window's kind is sent as 0x5000 more than the script gives it.
const KIND = { help: 0x9801, prompt: 0x9802, queue: 0x9804, entry: 0x9805, already: 0xbfc0 };
const BUTTON = { question: 2, bug: 4, other: 7, verbal: 8, physical: 9 };

async function setUp(given?: Scene) {
  const s = given ?? scene();
  await s.scripts.load(null);
  const help = (): Help => s.world.services.get('help') as unknown as Help;
  const helpButton = (mobile: Mobile): void =>
    void handlers
      .get(0x9b)!
      .handle(
        { mobile, ctx: { world: s.world, scripts: s.scripts } } as never,
        new PacketReader(new PacketWriter(0x9b, 258).finish(), 1),
      );
  const open = (who: Mobile, kind: number): number | undefined =>
    [...who.gumps.entries()].find(([, g]) => g.typeId === kind)?.[0];
  const press = (who: Mobile, kind: number, button: number, typed: string[] = []): void => {
    const serial = open(who, kind);
    assert.ok(serial !== undefined, `${who.name} has no window of kind ${kind.toString(16)} open`);
    answerGump(who, serial, kind, {
      button,
      switches: [],
      text: new Map(typed.map((t, i) => [i + 1, t])),
    });
  };
  /** Pages staff from the help menu: the choice by its button, then the description. */
  const page = (who: Mobile, button: number, text: string): Page => {
    helpButton(who);
    press(who, KIND.help, button);
    press(who, KIND.prompt, 1, [text]);
    return help()
      .pages()
      .find((p) => p.sender === who.serial)!;
  };
  /** The words of the last window someone was sent. */
  const words = (who: Mobile): string =>
    (s.packets(who, 0xb0).at(-1) ?? Buffer.alloc(0)).toString('latin1').replaceAll('\0', '');
  const outcomes = (): string[] =>
    help()
      .history()
      .map((past) => past.outcome);
  return { s, help, helpButton, open, press, page, words, outcomes };
}

/** A page of the history made up for the figures and the search: times in minutes from `t0`. */
function past(
  t0: number,
  over: Partial<PastPage> & { sentMin: number; endedMin: number; firstMin?: number },
): PastPage {
  const { sentMin, endedMin, firstMin, ...rest } = over;
  return {
    id: 1,
    sender: 1,
    senderName: 'Pat',
    account: 'pat',
    type: 'question',
    message: 'How do I mine?',
    sent: t0 + sentMin * 60_000,
    at: { map: 0, x: 1, y: 1, z: 0 },
    ended: t0 + endedMin * 60_000,
    outcome: 'handled',
    endedBy: 'tess',
    urgent: false,
    ...(firstMin !== undefined ? { firstHandled: t0 + firstMin * 60_000, firstBy: 'tess' } : {}),
    responses: [],
    notes: [],
    ...rest,
  };
}

describe('assigning, notes and the urgent mark', () => {
  test('a page is assigned and unassigned; handling it in the game takes it, abandoning gives it back', async () => {
    const { s, help, page, press } = await setUp();
    const pat = s.person(1, 'Pat', 1000, 1000);
    const { id } = page(pat, BUTTON.bug, 'The door will not open.');
    assert.equal(help().assign(id, 'tess', 'boss'), undefined);
    assert.deepEqual(
      [help().pages()[0]?.assigned?.account, help().pages()[0]?.assigned?.by],
      ['tess', 'boss'],
    );
    const assigned = s.events.filter((e) => e.type === 'help.assigned');
    assert.deepEqual(assigned.at(-1)?.data, {
      id,
      sender: 1,
      name: 'Pat',
      account: 'tess',
      by: 'boss',
    });
    assert.equal(help().assign(id, undefined, 'boss'), undefined);
    assert.equal(help().pages()[0]?.assigned, undefined);
    assert.equal(s.events.filter((e) => e.type === 'help.assigned').at(-1)?.data['account'], null);
    assert.equal(help().assign(id, undefined, 'boss'), 'That page is not assigned to anyone.');
    assert.equal(help().assign(999, 'tess', 'boss'), 'That page has been removed.');

    // Handled in the game: assigned to the handler, and first handled by them.
    const gm = s.person(2, 'GM', 1500, 1500);
    gm.accessLevel = 1;
    s.scripts.command(gm, '[pages');
    press(gm, KIND.queue, 1);
    press(gm, KIND.entry, 4); // send, then (bottom up) go to sender, delete, handle
    const handled = help().pages()[0]!;
    assert.equal(handled.handler?.name, 'GM');
    assert.equal(handled.assigned?.account, 'GM', 'handling takes it');
    assert.equal(handled.firstBy, 'GM');
    assert.ok(handled.firstHandled !== undefined);
    // Abandoned: nobody's again.
    assert.equal(help().abandon(id, s.scripts.being(gm)), undefined);
    assert.equal(help().pages()[0]?.assigned, undefined);
    assert.equal(help().pages()[0]?.firstBy, 'GM', 'the first handling stays');
  });

  test('staff notes keep who and when, are never sent to the player, and are bounded', async () => {
    const { s, help, page } = await setUp();
    const pat = s.person(1, 'Pat', 1000, 1000);
    const { id } = page(pat, BUTTON.other, 'My horse is gone.');
    const before = s.packets(pat, 0xb0).length + s.packets(pat, 0x1c).length;
    assert.equal(help().note(id, 'tess', '  Checked the stables: \u0007not there.  '), undefined);
    assert.equal(help().note(id, 'rowan', 'Asked the vendor.'), undefined);
    const notes = help().pages()[0]!.notes!;
    assert.deepEqual(
      notes.map((n) => [n.by, n.text]),
      [
        ['tess', 'Checked the stables: not there.'],
        ['rowan', 'Asked the vendor.'],
      ],
    );
    assert.ok(notes.every((n) => typeof n.at === 'number'));
    assert.equal(
      s.packets(pat, 0xb0).length + s.packets(pat, 0x1c).length,
      before,
      'the player is sent nothing',
    );
    assert.ok(
      s.events.some(
        (e) => e.type === 'help.noted' && e.data['by'] === 'rowan' && e.data['id'] === id,
      ),
    );
    assert.equal(help().note(id, 'tess', '   '), 'Write something to note.');
    assert.equal(help().note(id, 'tess', 'x'.repeat(5000)), undefined);
    assert.equal(help().pages()[0]!.notes!.at(-1)!.text.length, 1000);
    for (let i = 3; i < 50; i++) help().note(id, 'tess', `Note ${i}`);
    assert.equal(help().pages()[0]!.notes!.length, 50);
    assert.equal(help().note(id, 'tess', 'One more.'), 'A page has 50 notes at most.');
  });

  test('urgent pages come first, in the queue and in the place each sender is told; harassment starts urgent', async () => {
    const { s, help, page } = await setUp();
    const [pat, kim, rude] = [
      s.person(1, 'Pat', 1000, 1000),
      s.person(3, 'Kim', 1010, 1000),
      s.person(4, 'Lee', 1020, 1000),
    ];
    const first = page(pat, BUTTON.question, 'How do I mine?');
    const second = page(kim, BUTTON.bug, 'A wall I walk through.');
    const harassed = page(rude, BUTTON.physical, 'Someone keeps blocking me in.');
    assert.equal(harassed.urgent?.by, 'the help menu', 'harassment starts urgent');
    assert.equal(
      s.events.find((e) => e.type === 'help.paged' && e.data['id'] === harassed.id)?.data['urgent'],
      true,
    );
    assert.deepEqual(
      help()
        .pages()
        .map((p) => p.id),
      [harassed.id, first.id, second.id],
    );
    // The second marked urgent too: the urgent ones first, oldest first among them.
    assert.equal(help().setUrgent(second.id, true, 'tess'), undefined);
    assert.deepEqual(
      help()
        .pages()
        .map((p) => p.id),
      [second.id, harassed.id, first.id],
    );
    assert.ok(
      s.events.some(
        (e) => e.type === 'help.urgent' && e.data['urgent'] === true && e.data['by'] === 'tess',
      ),
    );
    // Each sender is told their place in that order.
    s.clock.advance(1100);
    const place = (who: Mobile): string | undefined =>
      s
        .packets(who, 0xcc)
        .filter((p) => p.readUInt32BE(14) === 1008077)
        .at(-1)
        ?.subarray(19)
        .toString('latin1')
        .replaceAll('\0', '');
    assert.match(place(kim) ?? '', /1/);
    assert.match(place(rude) ?? '', /2/);
    assert.match(place(pat) ?? '', /3/);
    // Taken off: back to its turn.
    assert.equal(help().setUrgent(second.id, false, 'tess'), undefined);
    assert.deepEqual(
      help()
        .pages()
        .map((p) => p.id),
      [harassed.id, first.id, second.id],
    );
    // With the setting off, a harassment page waits its turn.
    s.scripts.setSetting('system:help', 'harassmentUrgent', false);
    const other = s.person(5, 'Ann', 1030, 1000);
    assert.equal(page(other, BUTTON.verbal, 'Rude words.').urgent, undefined);
  });
});

describe('the page history', () => {
  test('every way a page leaves the queue is kept, with its whole record', async () => {
    const { s, help, page, helpButton, outcomes } = await setUp();
    const gm = s.person(2, 'GM', 1500, 1500);
    gm.accessLevel = 1;
    const staff = s.scripts.being(gm);
    // Handled, with an answer and a note.
    const pat = s.person(1, 'Pat', 1000, 1000);
    const a = page(pat, BUTTON.question, 'How do I mine?');
    help().handle(a.id, staff);
    help().answer(a.id, staff, 'Use a pickaxe on a mountain.');
    help().note(a.id, 'tess', 'Asked twice before.');
    assert.equal(help().handled(a.id, staff), undefined);
    // Answered and closed, from the panel.
    const kim = s.person(3, 'Kim', 1010, 1000);
    const b = page(kim, BUTTON.bug, 'A wall I walk through.');
    assert.equal(help().answer(b.id, 'tess', 'Fixed, thank you.', true), undefined);
    // Deleted.
    const lee = s.person(4, 'Lee', 1020, 1000);
    const c = page(lee, BUTTON.other, 'Nothing really.');
    assert.equal(help().remove(c.id, 'rowan'), undefined);
    // Taken back by the player.
    const ann = s.person(5, 'Ann', 1030, 1000);
    page(ann, BUTTON.question, 'Never mind.');
    helpButton(ann);
    const [serial, menu] = [...ann.gumps.entries()].at(-1)!;
    s.answer(ann, serial, menu.typeId, 2);
    await Promise.resolve();
    // Gone with its sender, as the game had it.
    const bo = s.person(6, 'Bo', 1040, 1000);
    page(bo, BUTTON.verbal, 'Rude words.');
    bo.client = undefined;
    s.clock.advance(1100);

    assert.equal(help().pages().length, 0);
    assert.deepEqual(outcomes().sort(), ['answered', 'cancelled', 'deleted', 'handled', 'logout']);
    const kept = help().history();
    const handled = kept.find((p) => p.outcome === 'handled')!;
    assert.equal(handled.message, 'How do I mine?');
    assert.equal(handled.senderName, 'Pat');
    assert.equal(handled.endedBy, 'GM');
    assert.equal(handled.handler, 'GM');
    assert.equal(handled.assigned, 'GM');
    assert.equal(handled.firstBy, 'GM');
    assert.deepEqual(
      handled.responses.map((r) => r.text),
      ['[Response] Use a pickaxe on a mountain.'],
    );
    assert.deepEqual(
      handled.notes.map((n) => n.text),
      ['Asked twice before.'],
    );
    const answered = kept.find((p) => p.outcome === 'answered')!;
    assert.deepEqual([answered.endedBy, answered.firstBy], ['tess', 'tess']);
    assert.equal(kept.find((p) => p.outcome === 'deleted')?.endedBy, 'rowan');
    assert.equal(kept.find((p) => p.outcome === 'cancelled')?.endedBy, 'Ann');
    const gone = kept.find((p) => p.outcome === 'logout')!;
    assert.deepEqual([gone.endedBy, gone.urgent, gone.type], ['Bo', true, 'verbal']);
    assert.ok(Array.isArray(gone.speechLog), 'the speech log goes with it');
    assert.ok(
      kept.every((p, i) => i === 0 || kept[i - 1]!.ended >= p.ended),
      'newest first',
    );
    // help.removed says how each ended.
    assert.deepEqual(
      s.events
        .filter((e) => e.type === 'help.removed')
        .map((e) => e.data['why'])
        .sort(),
      ['answered', 'cancelled', 'deleted', 'handled', 'logout'],
    );
    // Closing with an answer is refused for a page someone else is handling.
    const cy = s.person(7, 'Cy', 1050, 1000);
    const d = page(cy, BUTTON.question, 'Where is the bank?');
    help().handle(d.id, staff);
    assert.equal(
      help().answer(d.id, 'tess', 'North.', true),
      'Someone else is handling that page: it is theirs to close.',
    );
  });

  test('the history keeps 180 days and 5,000 pages at most, a month to a key', async () => {
    const { s, help, page } = await setUp();
    const now = Date.now();
    const month = (time: number): string => `history.${new Date(time).toISOString().slice(0, 7)}`;
    // Far too old: let go as a page next leaves the queue.
    s.world.setScriptData('help', 'history.2020-01', [
      past(Date.UTC(2020, 0, 2), { id: 1, sentMin: 0, endedMin: 5 }),
    ]);
    // 5,100 a month ago: the oldest go once the next makes it more than a hundred over.
    const monthAgo = now - 30 * 86_400_000;
    s.world.setScriptData(
      'help',
      month(monthAgo),
      Array.from({ length: 5100 }, (_, i) =>
        past(monthAgo, { id: 10 + i, sentMin: i, endedMin: i + 1 }),
      ),
    );
    assert.equal(help().history().length, 5000, 'never more than 5,000 read');
    const pat = s.person(1, 'Pat', 1000, 1000);
    help().remove(page(pat, BUTTON.question, 'Hello?').id, 'tess');
    const keys = [...(s.world.scriptData.get('help')?.keys() ?? [])].filter((k) =>
      k.startsWith('history.'),
    );
    assert.ok(!keys.includes('history.2020-01'), 'the old month is gone');
    const total = keys.reduce(
      (sum, key) => sum + ((s.world.scriptData.get('help')?.get(key) as unknown[]) ?? []).length,
      0,
    );
    assert.equal(total, 5000);
    const kept = help().history();
    assert.equal(kept[0]?.message, 'Hello?', 'the newest is kept');
    assert.equal(
      kept.some((p) => p.id === 10),
      false,
      'the oldest went',
    );
  });

  test('searched by words, player, account, staff, kind, outcome and dates', () => {
    const t0 = Date.UTC(2026, 10, 1);
    const all = [
      past(t0, { id: 1, sentMin: 0, endedMin: 10, message: 'My horse is gone' }),
      past(t0, {
        id: 2,
        sentMin: 0,
        endedMin: 60 * 24 * 3,
        senderName: 'Kim',
        account: 'kimacc',
        type: 'bug',
        outcome: 'deleted',
        endedBy: 'rowan',
        notes: [{ by: 'tess', text: 'A wall bug again', at: t0 }],
      }),
      past(t0, {
        id: 3,
        sentMin: 0,
        endedMin: 60 * 24 * 10,
        responses: [{ by: 'mira', text: '[Response] Try the stables', at: t0 }],
        outcome: 'answered',
        endedBy: 'mira',
      }),
    ];
    const ids = (filter: Parameters<typeof searchHistory>[1]) =>
      searchHistory(all, filter).map((p) => p.id);
    assert.deepEqual(ids({ words: 'HORSE' }), [1]);
    assert.deepEqual(ids({ id: 2 }), [2], 'one page, by its number');
    assert.deepEqual(ids({ words: 'wall bug' }), [2], 'in a note');
    assert.deepEqual(ids({ words: 'stables' }), [3], 'in an answer');
    assert.deepEqual(ids({ player: 'ki' }), [2]);
    assert.deepEqual(ids({ account: 'KIMACC' }), [2]);
    assert.deepEqual(ids({ staff: 'tess' }), [1, 2], 'who ended it, or noted it');
    assert.deepEqual(ids({ staff: 'mira' }), [3]);
    assert.deepEqual(ids({ kind: 'bug' }), [2]);
    assert.deepEqual(ids({ outcome: 'answered' }), [3]);
    assert.deepEqual(ids({ from: t0 + 86_400_000, to: t0 + 5 * 86_400_000 }), [2]);
    assert.deepEqual(ids({}), [1, 2, 3]);
  });
});

describe('the figures', () => {
  test('median and 90th percentile waits, by kind and staff member, pages a day and the queue now', () => {
    assert.equal(percentile([], 0.5), null);
    assert.equal(percentile([5, 1, 3], 0.5), 3);
    assert.equal(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0.9), 9);
    const now = Date.UTC(2026, 11, 6, 12, 0);
    const t0 = now - 2 * 86_400_000;
    const history = [
      // Questions: first handled after 2, 4 and 30 minutes; closed after 10, 20 and 60.
      past(t0, { id: 1, sentMin: 0, firstMin: 2, endedMin: 10 }),
      past(t0, { id: 2, sentMin: 0, firstMin: 4, endedMin: 20, endedBy: 'rowan' }),
      past(t0, {
        id: 3,
        sentMin: 0,
        firstMin: 30,
        endedMin: 60,
        outcome: 'answered',
        responses: [{ by: 'tess', text: '[Response] Yes.', at: t0 }],
      }),
      // A bug its sender took back: no handling, not counted as closed by staff.
      past(t0, {
        id: 4,
        sentMin: 0,
        endedMin: 5,
        type: 'bug',
        outcome: 'cancelled',
        endedBy: 'Pat',
      }),
      // Long ago: out of the period.
      past(now - 40 * 86_400_000, { id: 5, sentMin: 0, firstMin: 1, endedMin: 2 }),
    ];
    const queue = [
      {
        id: 9,
        sender: 2,
        senderName: 'Kim',
        account: 'kim',
        type: 'bug',
        message: 'Stuck in a wall.',
        sent: now - 15 * 60_000,
        at: { map: 0, x: 1, y: 1, z: 0 },
        responses: [],
        urgent: { by: 'tess', at: now },
      },
    ];
    const f = pageStats(history, queue, now, 7);
    assert.equal(f.sent, 5, 'four of the history and one waiting, in the seven days');
    assert.equal(f.ended, 4);
    assert.deepEqual(f.toFirstHandling, { count: 3, median: 240, p90: 1800 });
    assert.deepEqual(f.toClosing, { count: 3, median: 1200, p90: 3600 });
    assert.deepEqual(f.outcomes, { handled: 2, answered: 1, deleted: 0, cancelled: 1, logout: 0 });
    assert.equal(f.perDay.length, 7);
    assert.equal(f.perDay.find((d) => d.day === '2026-12-04')?.pages, 4);
    assert.equal(f.perDay.at(-1)?.day, '2026-12-06');
    assert.equal(f.perDay.at(-1)?.pages, 1);
    assert.equal(
      f.perWeek.reduce((sum, w) => sum + w.pages, 0),
      5,
    );
    assert.ok(
      f.perWeek.every((w) => new Date(`${w.week}T00:00:00Z`).getUTCDay() === 1),
      'Mondays',
    );
    const question = f.byKind.find((k) => k.kind === 'question')!;
    assert.deepEqual([question.sent, question.ended, question.waiting], [3, 3, 0]);
    assert.equal(question.toFirstHandling.median, 240);
    const bug = f.byKind.find((k) => k.kind === 'bug')!;
    assert.deepEqual([bug.sent, bug.ended, bug.waiting, bug.toClosing.count], [2, 1, 1, 0]);
    const tess = f.byStaff.find((one) => one.staff === 'tess')!;
    assert.deepEqual([tess.firstHandled, tess.closed, tess.answers], [3, 2, 1]);
    assert.deepEqual(tess.toClosing, { count: 2, median: 600, p90: 3600 });
    const rowan = f.byStaff.find((one) => one.staff === 'rowan')!;
    assert.deepEqual([rowan.firstHandled, rowan.closed], [0, 1]);
    assert.deepEqual(f.queue, {
      waiting: 1,
      urgent: 1,
      unassigned: 1,
      unhandled: 1,
      away: 0,
      oldestSeconds: 900,
    });
  });
});

describe('pages and logging out', () => {
  test('off, as the game was: the page goes when its sender leaves', async () => {
    const { s, help, page, outcomes } = await setUp();
    const pat = s.person(1, 'Pat', 1000, 1000);
    page(pat, BUTTON.question, 'How do I mine?');
    pat.client = undefined;
    s.clock.advance(1100);
    assert.equal(help().pages().length, 0);
    assert.deepEqual(outcomes(), ['logout']);
  });

  test('on: the page stays, marked away; they are told its place as they come back, and the answer waits', async () => {
    const { s, help, page, open } = await setUp();
    s.scripts.setSetting('system:help', 'keepAway', true);
    const pat = s.person(1, 'Pat', 1000, 1000);
    const { id } = page(pat, BUTTON.question, 'How do I mine?');
    s.clock.advance(1100);
    const client = pat.client;
    pat.client = undefined;
    s.clock.advance(STATUS_MS);
    assert.equal(help().pages().length, 1, 'kept');
    assert.ok(help().pages()[0]!.away !== undefined, 'marked away');
    // A GM opening the queue keeps it too.
    const gm = s.person(2, 'GM', 1500, 1500);
    gm.accessLevel = 1;
    s.scripts.command(gm, '[pages');
    assert.ok(open(gm, KIND.queue) !== undefined);
    assert.equal(help().pages().length, 1);
    assert.equal(help().answer(id, 'tess', 'Use a pickaxe.'), undefined);
    // Back in the game: no longer away, told their place again two seconds on, and handed the answer.
    const told = s.packets(pat, 0xcc).filter((p) => p.readUInt32BE(14) === 1008077).length;
    pat.client = client;
    s.world.events.emit('player.enter', { serial: pat.serial, name: pat.name });
    assert.equal(help().pages()[0]!.away, undefined);
    s.clock.advance(2100);
    assert.equal(
      s.packets(pat, 0xcc).filter((p) => p.readUInt32BE(14) === 1008077).length,
      told + 1,
      'told its place again',
    );
    assert.ok(open(pat, 0x9806) !== undefined, 'the answer is waiting for them');
  });

  test('an answer still unread as its sender leaves the game waits for them, and is not shown to no one', async () => {
    const { s, help, page, open, press } = await setUp();
    const pat = s.person(1, 'Pat', 1000, 1000);
    const { id } = page(pat, BUTTON.question, 'How do I mine?');
    assert.equal(help().answer(id, 'tess', 'Use a pickaxe.'), undefined);
    const errors = (): number => s.scripts.errors.length;
    const before = errors();

    // Gone with the Message window unread.
    assert.ok(open(pat, 0x9806) !== undefined, 'the Message window is on their screen');
    const client = pat.client;
    pat.client = undefined;
    pat.gumps.clear();
    s.world.events.emit('player.disconnect', { serial: pat.serial, name: pat.name });
    assert.equal(errors(), before, 'no window goes round for one who cannot see it');
    const expiry = (): number | undefined =>
      (s.world.scriptData.get('help')?.get('waiting') as { expires: number }[] | undefined)?.[0]
        ?.expires;
    const firstExpiry = expiry();
    assert.ok(firstExpiry !== undefined, 'kept for them');
    // Time passes, so an answer kept afresh would be given a later end.
    for (const until = Date.now() + 5; Date.now() < until;);
    pat.client = client;
    s.world.events.emit('player.enter', { serial: pat.serial, name: pat.name });
    s.clock.advance(2100);
    assert.ok(open(pat, 0x9806) !== undefined, 'the answer is waiting for them');

    // Gone with the answer itself open, its OKAY not pressed.
    press(pat, 0x9806, 1);
    assert.ok(open(pat, 0x9807) !== undefined, 'the answer is open');
    pat.client = undefined;
    pat.gumps.clear();
    s.world.events.emit('player.disconnect', { serial: pat.serial, name: pat.name });
    assert.equal(errors(), before);
    assert.equal(
      expiry(),
      firstExpiry,
      'its seven days run from when it was answered, not from each logout',
    );
    pat.client = client;
    s.world.events.emit('player.enter', { serial: pat.serial, name: pat.name });
    s.clock.advance(2100);
    assert.ok(open(pat, 0x9806) !== undefined, 'waiting again');
  });

  test('across a restart, as the setting says', async () => {
    // Kept: after the restart the page is there, away until its sender comes back.
    {
      const { s, help, page } = await setUp();
      s.scripts.setSetting('system:help', 'keepAway', true);
      const pat = s.person(1, 'Pat', 1000, 1000);
      const { id } = page(pat, BUTTON.bug, 'A wall I walk through.');
      help().note(id, 'tess', 'Seen it.');
      const again = await setUp(s.restart());
      again.s.clock.advance(1100);
      const kept = again.help().pages();
      assert.deepEqual(
        kept.map((p) => [p.id, p.message, p.notes?.length]),
        [[id, 'A wall I walk through.', 1]],
      );
      assert.ok(kept[0]!.away !== undefined);
      again.s.enter(1);
      assert.equal(again.help().pages()[0]!.away, undefined);
    }
    // Not kept: gone at its first status, into the history.
    {
      const { s, help, page } = await setUp();
      const pat = s.person(1, 'Pat', 1000, 1000);
      page(pat, BUTTON.bug, 'A wall I walk through.');
      assert.equal(help().pages().length, 1);
      const again = await setUp(s.restart());
      again.s.clock.advance(1100);
      assert.equal(again.help().pages().length, 0);
      assert.deepEqual(again.outcomes(), ['logout']);
    }
  });
});

// The status every two minutes, and a little over.
const STATUS_MS = 121_000;

describe('in the game, and on the panel', () => {
  test('[pages shows the urgent mark first, who it is assigned to, its notes and an away sender', async () => {
    const { s, help, page, press, words } = await setUp();
    s.scripts.setSetting('system:help', 'keepAway', true);
    const pat = s.person(1, 'Pat', 1000, 1000);
    const kim = s.person(3, 'Kim', 1010, 1000);
    const a = page(pat, BUTTON.question, 'How do I mine?');
    const b = page(kim, BUTTON.bug, 'A wall I walk through.');
    help().setUrgent(b.id, true, 'tess');
    help().assign(a.id, 'tess', 'boss');
    help().note(a.id, 'tess', 'One.');
    help().note(a.id, 'tess', 'Two.');
    pat.client = undefined;
    s.clock.advance(1100);
    const gm = s.person(2, 'GM', 1500, 1500);
    gm.accessLevel = 1;
    s.scripts.command(gm, '[pages');
    const queue = words(gm);
    assert.ok(queue.indexOf('A wall') < queue.indexOf('How do I mine'), 'the urgent page first');
    assert.match(queue, /\[<b>Urgent<\/b>\]/);
    assert.match(queue, /Assigned to tess, 2 staff notes, Sender away\./);
    // The page's own window: Assigned To, the urgent mark on its kind, and its notes.
    press(gm, KIND.queue, 1);
    const urgent = words(gm);
    assert.match(urgent, /Assigned To:/);
    assert.match(urgent, /Bug \(Urgent\)/);
    assert.match(urgent, /Staff Notes:/);
  });

  test('game masters and admins may use the Help pages page and its API; a player may not; the setting is for admins', async () => {
    const { s, help, page } = await setUp();
    const pat = s.person(1, 'Pat', 1000, 1000);
    const { id } = page(pat, BUTTON.question, 'How do I mine?');
    const ctx = {
      world: s.world,
      scripts: s.scripts,
      npcs: s.npcs,
      combat: s.combat,
      houses: { houseAt: () => undefined },
      config: {},
      log: { info: () => undefined, warn: () => undefined, error: () => undefined },
      accounts: { all: () => [], get: () => undefined },
      sessions: new Map(),
      roles: testRoles({ GmAcc: 'gm', BossAcc: 'admin' }, (permission) =>
        s.scripts.permissionTier(permission),
      ),
    };
    const api = buildApi({
      ctx: ctx as never,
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
    const panel = new PanelRequests(ctx as never, api, { record: () => undefined } as never);
    const ask = async (actor: string, path: string, body?: Record<string, unknown>) =>
      (await panel.run({
        actor,
        address: '127.0.0.1',
        method: body ? 'POST' : 'GET',
        path: path.split('?')[0]!,
        query: new URLSearchParams(path.split('?')[1] ?? ''),
        ...(body ? { body } : {}),
      })) as { status: number; json: Record<string, unknown> };

    // A game master works the queue.
    const read = await ask('gmacc', '/api/pages');
    assert.equal(read.status, 200);
    const pages = read.json['pages'] as { id: number; urgent: unknown; notes: unknown[] }[];
    assert.deepEqual([pages[0]?.id, pages[0]?.urgent, pages[0]?.notes], [id, null, []]);
    assert.deepEqual(read.json['staff'], [
      { account: 'BossAcc', role: 'admin' },
      { account: 'GmAcc', role: 'gm' },
    ]);
    assert.equal(read.json['keepAway'], false);
    assert.equal((await ask('gmacc', '/api/pages/assign', { id, account: 'bossacc' })).status, 200);
    assert.equal(help().pages()[0]?.assigned?.account, 'BossAcc', 'as the role has it');
    assert.equal(
      (await ask('gmacc', '/api/pages/assign', { id, account: 'stranger' })).status,
      400,
      'only to staff',
    );
    assert.equal((await ask('gmacc', '/api/pages/note', { id, text: 'Seen.' })).status, 200);
    assert.equal(help().pages()[0]?.notes?.[0]?.by, 'gmacc');
    assert.equal((await ask('gmacc', '/api/pages/urgent', { id, urgent: true })).status, 200);
    assert.equal((await ask('gmacc', '/api/pages/urgent', { id, urgent: 'yes' })).status, 400);
    assert.equal((await ask('gmacc', '/api/pages/note', { id: 999, text: 'x' })).status, 404);
    assert.equal(
      (await ask('gmacc', '/api/pages/answer', { id, text: 'Use a pickaxe.', close: true })).status,
      200,
    );
    assert.equal(help().pages().length, 0);
    const found = await ask('gmacc', '/api/pages/history?outcome=answered&account=');
    assert.equal(found.status, 200);
    const history = found.json['pages'] as Record<string, unknown>[];
    assert.equal(found.json['total'], 1);
    assert.equal(history[0]?.['outcome'], 'answered');
    assert.equal(history[0]?.['assigned'], 'BossAcc');
    assert.equal(history[0]?.['urgent'], true);
    assert.equal(typeof history[0]?.['ended'], 'string');
    assert.equal((await ask('gmacc', '/api/pages/history?kind=nonsense')).status, 400);
    assert.equal((await ask('gmacc', '/api/pages/history?from=yesterday')).status, 400);
    const stats = await ask('gmacc', '/api/pages/stats?days=7');
    assert.equal(stats.status, 200);
    assert.equal(stats.json['ended'], 1);
    assert.equal((await ask('gmacc', '/api/pages/stats?days=999')).status, 400);
    // An admin too; a player not at all.
    assert.equal((await ask('bossacc', '/api/pages/history')).status, 200);
    assert.equal((await ask('nobody', '/api/pages')).status, 401);
    // Keeping pages through a logout is the help script's setting: an admin's.
    const setting = { script: 'system:help', key: 'keepAway', value: true };
    assert.notEqual((await ask('gmacc', '/api/scripts/setting', setting)).status, 200);
    assert.equal(help().pages().length, 0);
    assert.equal((await ask('bossacc', '/api/scripts/setting', setting)).status, 200);
    assert.equal((await ask('gmacc', '/api/pages')).json['keepAway'], true);
  });

  test('the status every page of the panel reads has the pages waiting and the newest number', async () => {
    const uoDataDir = await writeClientData();
    const dataDir = await mkdtemp(join(tmpdir(), 'uojs-help-pages-'));
    const server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
    });
    try {
      const reads = (
        server as unknown as {
          actions: { reads: Record<string, (by: never, q: URLSearchParams) => unknown> };
        }
      ).actions.reads;
      const status = async () =>
        (await reads['/api/status']!('boss' as never, new URLSearchParams())) as {
          pagesWaiting: number | null;
          pagesNewest: number | null;
        };
      assert.deepEqual([(await status()).pagesWaiting, (await status()).pagesNewest], [0, 0]);
      const waiting = (id: number) => ({
        id,
        sender: id,
        senderName: `Pager ${id}`,
        account: undefined,
        type: 'question',
        message: 'Hello?',
        sent: Date.now(),
        at: { map: 0, x: 1, y: 1, z: 0 },
        responses: [],
      });
      server.ctx.world.setScriptData('help', 'pages', [waiting(4), waiting(7)]);
      assert.deepEqual([(await status()).pagesWaiting, (await status()).pagesNewest], [2, 7]);
    } finally {
      await server.stop();
      await rm(uoDataDir, { recursive: true, force: true });
      await rm(dataDir, { recursive: true, force: true });
    }
  });
});
