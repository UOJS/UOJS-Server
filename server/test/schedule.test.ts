import assert from 'node:assert/strict';
import { join } from 'node:path';
import { afterEach, describe, test } from 'node:test';
import {
  declareJob,
  declareSeason,
  removeJob,
  removeSeason,
  scheduleOf,
  type JobRun,
  type Schedule,
  type SeasonRun,
} from '../scripts/game/schedule/_api.ts';
import {
  checkRule,
  describeRule,
  momentOf,
  nextOf,
  partsOf,
  periodBounds,
  periodNumber,
  seasonAt,
} from '../scripts/game/schedule/_calendar.ts';
import { buildApi } from '../src/admin/admin-api.ts';
import { scene, type Scene } from './support/scene.ts';
import { testRoles } from './support/roles.ts';

/**
 * The scheduler and calendar: the calendar's sums (time zones, the clocks
 * changing, the next time a rule says, days and weeks, seasons), and the
 * `schedule` system's jobs, seasons, cooldowns and staff's announcements,
 * kept over a restart.
 */

const DEC_1 = Date.UTC(2026, 11, 1) / 1000; // a Tuesday
const HOUR = 3600;
const DAY = 86400;

const real = Date.now;
afterEach(() => {
  Date.now = real;
});

/** The real clock set to a moment, and the game's moved on a second, so that the schedule looks. */
function at(s: Scene, when: number): void {
  Date.now = () => when * 1000;
  s.clock.advance(1000);
}

describe('the calendar', () => {
  test('a moment in a time zone, and the moment of a time in one, over the clocks changing', () => {
    // 1 December 2026 at midnight in Dublin is midnight UTC (winter); in New York, five in the morning.
    assert.deepEqual(partsOf(DEC_1, 'Europe/Dublin').hour, 0);
    assert.equal(partsOf(DEC_1, 'America/New_York').day, 30);
    assert.equal(momentOf('America/New_York', 2026, 12, 1), DEC_1 + 5 * HOUR);
    // In summer Dublin is an hour ahead.
    assert.equal(momentOf('Europe/Dublin', 2026, 7, 1, 12), Date.UTC(2026, 6, 1, 11) / 1000);
    // 29 March 2026, the clocks go forward at one: half past one does not happen, and is half past two.
    assert.equal(
      momentOf('Europe/Dublin', 2026, 3, 29, 1, 30),
      Date.UTC(2026, 2, 29, 1, 30) / 1000,
    );
    // 25 October 2026, they go back at two: half past one happens twice, and is the first.
    assert.equal(
      momentOf('Europe/Dublin', 2026, 10, 25, 1, 30),
      Date.UTC(2026, 9, 25, 0, 30) / 1000,
    );
  });

  test('the next time a rule says', () => {
    const tue = DEC_1 + 10 * HOUR; // Tuesday 10:00
    assert.equal(nextOf({ every: 'day', at: '08:00' }, tue), DEC_1 + DAY + 8 * HOUR);
    assert.equal(nextOf({ every: 'day', at: '12:00' }, tue), DEC_1 + 12 * HOUR);
    assert.equal(
      nextOf({ every: 'week', on: 'friday', at: '20:00' }, tue),
      DEC_1 + 3 * DAY + 20 * HOUR,
    );
    assert.equal(nextOf({ every: 'week', on: ['monday', 'wednesday'] }, tue), DEC_1 + DAY);
    assert.equal(nextOf({ every: 'month', day: -1 }, tue), Date.UTC(2026, 11, 31) / 1000);
    assert.equal(
      nextOf({ every: 'month', day: 1, months: [3, 9] }, tue),
      Date.UTC(2027, 2, 1) / 1000,
    );
    assert.equal(nextOf({ every: 'year', month: 2, day: 29 }, tue), Date.UTC(2027, 1, 28) / 1000);
    assert.equal(nextOf({ every: 'hour', minute: 30 }, tue), tue + 30 * 60);
    assert.equal(nextOf({ every: 600 }, tue + 1), tue + 600);
    assert.equal(nextOf({ once: '2026-12-25T18:00' }, tue), Date.UTC(2026, 11, 25, 18) / 1000);
    assert.equal(nextOf({ once: '2026-11-25' }, tue), undefined);
    // In a time zone: eight in the morning in New York.
    assert.equal(nextOf({ every: 'day', at: '08:00' }, tue, 'America/New_York'), DEC_1 + 13 * HOUR);
    assert.equal(
      describeRule({ every: 'week', on: ['monday', 'friday'], at: '20:00' }),
      'every Monday and Friday at 20:00',
    );
    assert.match(checkRule({ every: 'week', on: 'someday' })!, /not a day of the week/);
    assert.match(checkRule({ every: 'day', at: '25:00' })!, /time of day/);
    assert.equal(checkRule({ every: 'month', day: 1, months: [3, 9] }), undefined);
  });

  test("days and weeks: a key for today's and this week's, and when each began and ends", () => {
    const tue = DEC_1 + 10 * HOUR;
    // Weeks from Monday in UTC are counted as a week's number was before: ⌊(days + 3) / 7⌋.
    assert.equal(periodNumber('week', tue), Math.floor((tue / DAY + 3) / 7));
    assert.deepEqual(periodBounds('week', tue), { from: DEC_1 - DAY, to: DEC_1 + 6 * DAY });
    assert.deepEqual(periodBounds('week', tue, 'UTC', 'sunday'), {
      from: DEC_1 - 2 * DAY,
      to: DEC_1 + 5 * DAY,
    });
    assert.equal(periodNumber('day', tue), periodNumber('day', DEC_1));
    assert.notEqual(periodNumber('day', tue), periodNumber('day', DEC_1 + DAY));
    assert.deepEqual(periodBounds('month', tue), { from: DEC_1, to: Date.UTC(2027, 0, 1) / 1000 });
  });

  test('a season over the new year', () => {
    const span = { from: '12-20', days: 20 };
    assert.deepEqual(seasonAt(span, DEC_1), {
      on: false,
      from: Date.UTC(2026, 11, 20) / 1000,
      to: Date.UTC(2027, 0, 9) / 1000,
    });
    const jan = Date.UTC(2027, 0, 3) / 1000;
    assert.equal(seasonAt(span, jan)!.on, true);
    assert.equal(seasonAt(span, jan)!.from, Date.UTC(2026, 11, 20) / 1000);
    assert.equal(
      seasonAt({ from: '10-01', to: '10-31' }, Date.UTC(2026, 9, 31, 23) / 1000)!.on,
      true,
    );
    assert.equal(seasonAt({ from: '10-01', to: '10-31' }, Date.UTC(2026, 10, 1) / 1000)!.on, false);
  });
});

describe('the schedule system', () => {
  const setUp = (start = DEC_1 + 10 * HOUR) => {
    Date.now = () => start * 1000;
    const s = scene();
    const service = (sc: Scene = s): Schedule =>
      scheduleOf(sc.scripts.being(sc.person(99, 'Nobody', 1, 1)).engine)!;
    return { s, service };
  };

  test('a job is done as its time comes, once; one named afresh does nothing for times before it', () => {
    const runs: JobRun[] = [];
    declareJob({
      name: 'test noon',
      rule: { every: 'day', at: '12:00' },
      run: (r) => void runs.push(r),
    });
    try {
      const { s, service } = setUp();
      at(s, DEC_1 + 10 * HOUR + 1);
      assert.equal(runs.length, 0);
      at(s, DEC_1 + 12 * HOUR);
      at(s, DEC_1 + 12 * HOUR + 1);
      assert.equal(runs.length, 1);
      assert.equal(runs[0]!.at, DEC_1 + 12 * HOUR);
      assert.equal(runs[0]!.missed, 0);
      const view = service()
        .jobs()
        .find((j) => j.name === 'test noon')!;
      assert.equal(view.says, 'every day at 12:00');
      assert.equal(view.next, DEC_1 + DAY + 12 * HOUR);
    } finally {
      removeJob('test noon');
    }
  });

  test('times missed while the server was down: once, each, or none', () => {
    const once: JobRun[] = [];
    const each: JobRun[] = [];
    const skip: JobRun[] = [];
    const rule = { every: 'day', at: '12:00' } as const;
    declareJob({ name: 'test once', rule, run: (r) => void once.push(r) });
    declareJob({ name: 'test each', rule, catchUp: 'each', run: (r) => void each.push(r) });
    declareJob({ name: 'test skip', rule, catchUp: 'skip', run: (r) => void skip.push(r) });
    try {
      const { s } = setUp();
      at(s, DEC_1 + 10 * HOUR + 1);
      // Down three days and more: back on the fourth at one in the afternoon.
      const again = s.restart();
      at(again, DEC_1 + 3 * DAY + 13 * HOUR);
      assert.equal(once.length, 1);
      assert.equal(once[0]!.at, DEC_1 + 3 * DAY + 12 * HOUR);
      assert.equal(once[0]!.missed, 3);
      assert.equal(once[0]!.late, HOUR);
      assert.deepEqual(
        each.map((r) => r.at),
        [0, 1, 2, 3].map((d) => DEC_1 + d * DAY + 12 * HOUR),
      );
      assert.equal(skip.length, 0, 'an hour late, it is let pass');
      // Not done again as the server runs on, nor after another restart.
      at(again, DEC_1 + 3 * DAY + 13 * HOUR + 5);
      const third = again.restart();
      at(third, DEC_1 + 3 * DAY + 14 * HOUR);
      assert.equal(once.length, 1);
      assert.equal(each.length, 4);
    } finally {
      for (const name of ['test once', 'test each', 'test skip']) removeJob(name);
    }
  });

  test('a season begins and ends once each time, even as the server was down over its turn', () => {
    const started: SeasonRun[] = [];
    const ended: SeasonRun[] = [];
    let mode: 'season' | 'on' | 'off' = 'season';
    declareSeason({
      name: 'test frost',
      span: { from: '12-05', days: 3 },
      mode: () => mode,
      onStart: (r) => void started.push(r),
      onEnd: (r) => void ended.push(r),
    });
    try {
      const { s, service } = setUp();
      at(s, DEC_1 + HOUR);
      assert.equal(service().isOn('test frost'), false);
      at(s, DEC_1 + 4 * DAY + 1);
      assert.equal(started.length, 1);
      assert.equal(started[0]!.late, false);
      assert.equal(service().isOn('test frost'), true);
      // Down over its end: ended as the server comes back.
      const again = s.restart();
      at(again, DEC_1 + 9 * DAY);
      assert.equal(ended.length, 1);
      assert.equal(ended[0]!.from, DEC_1 + 4 * DAY);
      assert.equal(started.length, 1);
      // Staff switch it on out of season: begun; off: ended.
      mode = 'on';
      at(again, DEC_1 + 9 * DAY + 5);
      assert.equal(started.length, 2);
      // Switched on, it has no end of its own: on until switched off, however long.
      assert.equal(started[1]!.to, Infinity);
      const listed = scheduleOf(again.scripts.being(again.person(98, 'Nobody', 1, 1)).engine)!
        .seasons()
        .find((x) => x.name === 'test frost')!;
      assert.equal(listed.on, true);
      assert.equal(listed.to, null);
      at(again, DEC_1 + 30 * DAY);
      assert.equal(ended.length, 1, 'not ended of itself');
      mode = 'off';
      at(again, DEC_1 + 9 * DAY + 10);
      assert.equal(ended.length, 2);
    } finally {
      removeSeason('test frost');
    }
  });

  test('once a day comes round at midnight; so many seconds, after them; kept on an account too', () => {
    const { s, service } = setUp(DEC_1 + 23 * HOUR);
    const ann = s.scripts.being(s.person(1, 'Ann', 10, 10));
    service().use(ann, 'gift', 'day');
    assert.equal(service().ready(ann, 'gift'), false);
    assert.equal(service().left(ann, 'gift'), HOUR);
    service().use(ann, 'pray', 600);
    service().use({ account: 'ann' }, 'vote', 'week');
    Date.now = () => (DEC_1 + DAY + 1) * 1000;
    assert.equal(service().ready(ann, 'gift'), true);
    assert.equal(service().ready(ann, 'pray'), true);
    assert.equal(service().ready({ account: 'Ann' }, 'vote'), false);
    assert.equal(service().left({ account: 'ann' }, 'vote'), 5 * DAY - 1);
    service().clear({ account: 'ann' }, 'vote');
    assert.equal(service().ready({ account: 'ann' }, 'vote'), true);
  });

  test("staff's announcement: warned before, said at its time, once", () => {
    const { s, service } = setUp();
    const ann = s.person(1, 'Ann', 10, 10);
    const made = service().announce(
      { words: 'The invasion begins!', rule: { once: '2026-12-01T12:00' }, warn: [5, 15] },
      'Staff',
    );
    assert.ok(!('error' in made), JSON.stringify(made));
    assert.match(
      (
        service().announce({ words: 'x', rule: { once: '2026-11-01T12:00' } }, 'Staff') as {
          error: string;
        }
      ).error,
      /gone by/,
    );
    at(s, DEC_1 + 12 * HOUR - 15 * 60);
    at(s, DEC_1 + 12 * HOUR - 15 * 60 + 1);
    at(s, DEC_1 + 12 * HOUR - 5 * 60);
    at(s, DEC_1 + 12 * HOUR);
    at(s, DEC_1 + 12 * HOUR + 1);
    const heard = s.told(ann).filter((line) => /invasion/.test(line));
    assert.deepEqual(heard, [
      'In 15 minutes: The invasion begins!',
      'In 5 minutes: The invasion begins!',
      'The invasion begins!',
    ]);
    assert.equal(service().announcements().length, 0, 'a once gone by is done with');
  });
});

describe('the panel and the API: the schedule', () => {
  test('jobs, seasons and the time listed; an announcement made, done now and taken away', async () => {
    let done = 0;
    declareJob({ name: 'test hourly', rule: { every: 'hour' }, run: () => void done++ });
    declareSeason({ name: 'test frost', span: { from: '12-05', days: 3 } });
    try {
      Date.now = () => (DEC_1 + 10 * HOUR) * 1000;
      const s = scene();
      const api = buildApi({
        ctx: {
          world: s.world,
          scripts: s.scripts,
          npcs: s.npcs,
          combat: s.combat,
          accounts: { all: () => [], get: () => undefined },
          sessions: new Map(),
          roles: testRoles({}, undefined, 'admin'),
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
      const read = async () =>
        (await api.reads['/api/schedule']!('boss' as never, new URLSearchParams())) as {
          available: boolean;
          timeZone: string;
          now: { at: number; shown: string };
          jobs: { name: string; says: string; next: { shown: string } | null }[];
          seasons: { name: string; on: boolean; from: { shown: string } | null }[];
          announcements: { id: number; words: string }[];
        };
      const act = async (path: string, body: object) =>
        (await api.actions[path]!.run(body as never, 'boss')) as string;
      const first = await read();
      assert.equal(first.available, true);
      assert.equal(first.timeZone, 'UTC');
      assert.equal(first.now.shown, '2026-12-01 10:00');
      const hourly = first.jobs.find((j) => j.name === 'test hourly')!;
      assert.equal(hourly.says, 'every hour at 00 minutes past');
      assert.equal(hourly.next!.shown, '2026-12-01 11:00');
      assert.equal(
        first.seasons.find((x) => x.name === 'test frost')!.from!.shown,
        '2026-12-05 00:00',
      );
      // Done now by staff.
      assert.match(await act('/api/schedule/run', { name: 'test hourly' }), /done now/);
      assert.equal(done, 1);
      await assert.rejects(act('/api/schedule/run', { name: 'nothing' }), /no job/);
      // An announcement: made (the rule as JSON text, as a form sends it), listed, said now, taken away.
      assert.match(
        await act('/api/schedule/announce', {
          words: 'Fishing contest at the docks!',
          rule: '{"every":"week","on":"friday","at":"20:00"}',
          warn: '15, 5',
        }),
        /Announcement 1 is made/,
      );
      await assert.rejects(
        act('/api/schedule/announce', { words: 'x', rule: { every: 'fortnight' } }),
        /"every"/,
      );
      const second = await read();
      assert.equal(second.announcements[0]!.words, 'Fishing contest at the docks!');
      const listed = second.jobs.find((j) => j.name === 'announcement 1')!;
      assert.equal(listed.says, 'every Friday at 20:00');
      assert.equal(listed.next!.shown, '2026-12-04 20:00');
      const ann = s.person(1, 'Ann', 10, 10);
      await act('/api/schedule/run', { name: 'announcement 1' });
      assert.ok(s.told(ann).includes('Fishing contest at the docks!'));
      assert.match(await act('/api/schedule/unannounce', { id: 1 }), /taken away/);
      assert.equal((await read()).announcements.length, 0);
    } finally {
      removeJob('test hourly');
      removeSeason('test frost');
    }
  });
});

describe('the example: the harvest fair', () => {
  test('in October, a basket a day (round again at midnight) and a draw on Friday evening', async () => {
    // Friday 2 October 2026, at noon: the fair is on.
    const OCT_2 = Date.UTC(2026, 9, 2) / 1000;
    Date.now = () => (OCT_2 + 12 * HOUR) * 1000;
    const s = scene();
    await s.scripts.load(join(import.meta.dirname, '..', 'scripts', 'examples'));
    assert.deepEqual(
      s.scripts.errors.filter((e) => /fair|schedule/i.test(e.where)),
      [],
    );
    const ann = s.person(1, 'Ann', 10, 10);
    const everyone = s.person(2, 'Ben', 12, 10);
    at(s, OCT_2 + 12 * HOUR + 1);
    assert.ok(s.told(everyone).some((line) => /harvest fair has begun/.test(line)));
    s.scripts.command(ann, '[fair');
    assert.ok(s.told(ann).some((line) => /basket of the fair's apples/.test(line)));
    s.scripts.command(ann, '[fair');
    assert.ok(s.told(ann).some((line) => /had today's basket/.test(line)));
    // Friday at eight: Ann, the one entrant, wins.
    at(s, OCT_2 + 20 * HOUR);
    at(s, OCT_2 + 20 * HOUR + 1);
    assert.ok(s.told(everyone).some((line) => /Ann wins the harvest fair's draw/.test(line)));
    // Drawn once: not again as the evening goes on.
    at(s, OCT_2 + 21 * HOUR);
    assert.equal(
      s.told(everyone).filter((line) => /wins the harvest fair's draw/.test(line)).length,
      1,
    );
    // The next day, a basket again.
    at(s, OCT_2 + DAY + 9 * HOUR);
    s.scripts.command(ann, '[fair');
    assert.equal(s.told(ann).filter((line) => /basket of the fair's apples/.test(line)).length, 2);
  });
});

describe('the scripts read again', () => {
  test('what a reading declares stays; what the reading before declared, and this one does not, goes', async () => {
    Date.now = () => (DEC_1 + 10 * HOUR) * 1000;
    const s = scene();
    const examples = join(import.meta.dirname, '..', 'scripts', 'examples');
    await s.scripts.load(examples);
    // A job of a system long gone, declared before this reading's systems started.
    declareJob({ name: 'test leftover', rule: { every: 'day' }, run: () => undefined });
    at(s, DEC_1 + 10 * HOUR + 1);
    const names = () => {
      const service = scheduleOf(s.scripts.being(s.person(99, 'Nobody', 1, 1)).engine)!;
      return {
        jobs: service.jobs().map((j) => j.name),
        seasons: service.seasons().map((x) => x.name),
      };
    };
    assert.ok(names().jobs.includes('test leftover'));
    assert.ok(names().jobs.includes('harvest fair draw'));
    await s.scripts.load(examples);
    at(s, DEC_1 + 10 * HOUR + 2);
    // The fair's season (declared as its file is read) and its draw (as its system starts) are there again.
    assert.ok(names().seasons.includes('harvest fair'));
    assert.ok(names().jobs.includes('harvest fair draw'));
    assert.ok(!names().jobs.includes('test leftover'), 'declared by nothing in this reading');
    // Read again without the examples: the fair is gone with them.
    await s.scripts.load(null);
    at(s, DEC_1 + 10 * HOUR + 3);
    assert.ok(!names().seasons.includes('harvest fair'));
    assert.ok(!names().jobs.includes('harvest fair draw'));
  });
});

describe('jobs that wait, and jobs that know when they were last done', () => {
  test('a time due while it says not now waits for yes (within its time); one named afresh catches up from its own record', () => {
    let allowed = false;
    const waited: JobRun[] = [];
    const caught: JobRun[] = [];
    declareJob({
      name: 'test waits',
      rule: { every: 'day', at: '12:00' },
      within: 6 * HOUR,
      waits: true,
      when: () => allowed,
      run: (r) => void waited.push(r),
    });
    declareJob({
      name: 'test since',
      rule: { every: 'month', day: 1 },
      // Its own record says it last ran on 1 November.
      since: () => Date.UTC(2026, 10, 1) / 1000,
      run: (r) => void caught.push(r),
    });
    try {
      Date.now = () => (DEC_1 + 10 * HOUR) * 1000;
      const s = scene();
      at(s, DEC_1 + 10 * HOUR + 1);
      // Named on 1 December at ten: 1 December's turn, missed, is done at once.
      assert.equal(caught.length, 1);
      assert.equal(caught[0]!.at, DEC_1);
      at(s, DEC_1 + 12 * HOUR);
      at(s, DEC_1 + 13 * HOUR);
      assert.equal(waited.length, 0, 'not now: it waits');
      allowed = true;
      at(s, DEC_1 + 14 * HOUR);
      assert.equal(waited.length, 1);
      assert.equal(waited[0]!.at, DEC_1 + 12 * HOUR);
      // The next day it says no past its six hours: that one passes by.
      allowed = false;
      at(s, DEC_1 + DAY + 12 * HOUR);
      at(s, DEC_1 + DAY + 19 * HOUR);
      allowed = true;
      at(s, DEC_1 + DAY + 20 * HOUR);
      assert.equal(waited.length, 1);
      const service = scheduleOf(s.scripts.being(s.person(99, 'Nobody', 1, 1)).engine)!;
      assert.equal(service.moment(2026, 12, 25, 18), Date.UTC(2026, 11, 25, 18) / 1000);
    } finally {
      removeJob('test waits');
      removeJob('test since');
    }
  });
});
