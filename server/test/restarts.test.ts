import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test, type TestContext } from 'node:test';
import {
  DailyRestart,
  RESTART_EXIT_CODE,
  RestartCountdown,
  dailyTimeProblem,
  nextDailyTime,
  parseDailyTime,
  planDaily,
  secondsAsked,
  timeInWords,
  type DailySettings,
} from '../src/admin/restarts.ts';
import { buildApi } from '../src/admin/admin-api.ts';
import { PanelRequests } from '../src/admin/panel-requests.ts';
import { ConfigStore, SettingsError } from '../src/admin/settings.ts';
import { defaultConfig, validateConfig } from '../src/config.ts';
import { createLogger } from '../src/log.ts';
import { isDelayed, shardCountsDown } from '../src/login/panel-side.ts';
import { ShardManager } from '../src/login/shard-manager.ts';
import { UoServer } from '../src/server.ts';
import { scene } from './support/scene.ts';
import { testRoles } from './support/roles.ts';

/** A countdown on a fake clock: what players were told, what was announced, and what was done. */
function countdownFor(t: TestContext, can: { restart?: boolean; shutdown?: boolean } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.UTC(2026, 11, 14, 12) });
  const told: string[] = [];
  const events: { type: string; data: Record<string, unknown> }[] = [];
  const done: string[] = [];
  const countdown = new RestartCountdown({
    restart: can.restart === false ? undefined : () => done.push('restart'),
    shutdown: can.shutdown === false ? undefined : () => done.push('shutdown'),
    tell: (text) => told.push(text),
    emit: (type, data) => events.push({ type, data }),
  });
  /** Moves the clock on by so many seconds, a second at a time, as the timers would. */
  const pass = (seconds: number): void => {
    for (let i = 0; i < seconds; i++) t.mock.timers.tick(1000);
  };
  return { countdown, told, events, done, pass };
}

describe('a restart with warning', () => {
  test('players are told at each time left within the time chosen, and then it restarts', (t) => {
    const { countdown, told, events, done, pass } = countdownFor(t);
    const begun = countdown.start('restart', { inSeconds: 300, reason: 'New scripts', by: 'boss' });
    assert.equal(begun?.secondsLeft, 300);
    assert.equal(begun?.reason, 'New scripts');
    // The reason is in the first warning only.
    assert.deepEqual(told, ['The server restarts in 5 minutes (New scripts).']);
    assert.equal(events[0]?.type, 'server.restart-scheduled');
    assert.equal(events[0]?.data['inSeconds'], 300);
    assert.equal(events[0]?.data['by'], 'boss');
    pass(179);
    assert.equal(told.length, 1);
    pass(1);
    assert.equal(told.at(-1), 'The server restarts in 2 minutes.');
    pass(60);
    assert.equal(told.at(-1), 'The server restarts in 1 minute.');
    assert.equal(countdown.view?.secondsLeft, 60);
    pass(30);
    assert.equal(told.at(-1), 'The server restarts in 30 seconds.');
    pass(20);
    assert.equal(told.at(-1), 'The server restarts in 10 seconds.');
    assert.deepEqual(done, []);
    pass(10);
    assert.equal(told.at(-1), 'The server is restarting now.');
    assert.deepEqual(done, ['restart']);
    assert.equal(countdown.view, null);
    assert.equal(told.length, 6);
  });

  test("an update's restart ends in what it was given to do, not the usual restart", (t) => {
    const { countdown, told, done, pass } = countdownFor(t, { restart: false });
    countdown.start('restart', {
      inSeconds: 30,
      reason: 'Updating UOJS',
      by: 'boss',
      act: () => done.push('update'),
    });
    assert.equal(countdown.ending, false);
    pass(30);
    assert.equal(told.at(-1), 'The server is restarting now.');
    assert.deepEqual(done, ['update']);
    assert.equal(countdown.ending, true);
  });

  test('a longer one starts at the time chosen and says each mark after; a shutdown says so', (t) => {
    const { countdown, told, done, pass } = countdownFor(t);
    countdown.start('shutdown', { inSeconds: 1800, by: 'boss' });
    pass(1800);
    assert.deepEqual(told, [
      'The server shuts down in 30 minutes.',
      'The server shuts down in 15 minutes.',
      'The server shuts down in 10 minutes.',
      'The server shuts down in 5 minutes.',
      'The server shuts down in 2 minutes.',
      'The server shuts down in 1 minute.',
      'The server shuts down in 30 seconds.',
      'The server shuts down in 10 seconds.',
      'The server is shutting down now.',
    ]);
    assert.deepEqual(done, ['shutdown']);
  });

  test('one at a time; cancelled, players are told and nothing is done', (t) => {
    const { countdown, told, events, done, pass } = countdownFor(t);
    countdown.start('restart', { inSeconds: 60, by: 'boss' });
    assert.throws(
      () => countdown.start('shutdown', { inSeconds: 600, by: 'other' }),
      (error: Error & { status?: number }) =>
        error.status === 409 && /restarts in 1 minute already/.test(error.message),
    );
    pass(20);
    const cancelled = countdown.cancel('other');
    assert.equal(cancelled?.kind, 'restart');
    assert.equal(told.at(-1), 'The server restart is called off.');
    assert.deepEqual(
      events.map((one) => one.type),
      ['server.restart-scheduled', 'server.restart-cancelled'],
    );
    assert.equal(events[1]?.data['by'], 'other');
    assert.equal(events[1]?.data['startedBy'], 'boss');
    pass(120);
    assert.deepEqual(done, []);
    assert.equal(countdown.cancel('other'), null);
    // Another may be begun now.
    assert.ok(countdown.start('restart', { inSeconds: 30, by: 'boss' }));
  });

  test('now restarts a moment later, with no countdown; a server that cannot is refused', (t) => {
    const { countdown, told, events, done } = countdownFor(t, { shutdown: false });
    assert.equal(countdown.start('restart', { inSeconds: 0, by: 'boss' }), null);
    assert.deepEqual(told, ['The server is restarting now.']);
    assert.deepEqual(events, []);
    t.mock.timers.tick(300);
    assert.deepEqual(done, ['restart']);
    assert.throws(
      () => countdown.start('shutdown', { inSeconds: 60, by: 'boss' }),
      (error: Error & { status?: number }) => error.status === 501,
    );
    // Once it is restarting, nothing more is begun.
    assert.throws(() => countdown.start('restart', { inSeconds: 60, by: 'boss' }), /already/);
  });

  test('times are said in words', () => {
    assert.equal(timeInWords(1), '1 second');
    assert.equal(timeInWords(45), '45 seconds');
    assert.equal(timeInWords(59.6), '1 minute');
    assert.equal(timeInWords(60), '1 minute');
    assert.equal(timeInWords(61), '1 minute 1 second');
    assert.equal(timeInWords(70), '1 minute 10 seconds');
    assert.equal(timeInWords(420), '7 minutes');
    assert.equal(timeInWords(599), '9 minutes 59 seconds');
    assert.equal(timeInWords(630), '11 minutes');
  });
});

describe('a world that cannot be saved', () => {
  test('a countdown is put off at its end while the save fails, and goes ahead once it works', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.UTC(2026, 11, 14, 12) });
    const told: string[] = [];
    const events: string[] = [];
    const done: string[] = [];
    let problem: string | null = null;
    const countdown = new RestartCountdown({
      restart: () => done.push('restart'),
      shutdown: () => done.push('shutdown'),
      tell: (text) => told.push(text),
      emit: (type) => events.push(type),
      saveFirst: async () => problem,
      saveFailing: () => problem,
    });
    const settle = async (): Promise<void> => {
      for (let i = 0; i < 5; i++) await Promise.resolve();
    };
    problem = 'The disk is full.';
    // Asked while saves fail: a shutdown or a restart now is refused, saying why.
    assert.throws(
      () => countdown.start('shutdown', { inSeconds: 0, by: 'boss' }),
      (error: Error & { status?: number }) =>
        error.status === 409 &&
        /cannot be saved.*does not shut down.*disk is full/.test(error.message),
    );
    countdown.start('restart', { inSeconds: 30, by: 'boss' });
    t.mock.timers.tick(30_000);
    await settle();
    assert.deepEqual(done, []);
    assert.equal(told.at(-1), 'The server restart is postponed.');
    assert.deepEqual(events, ['server.restart-scheduled', 'server.restart-postponed']);
    assert.equal(countdown.view?.postponed, 'The disk is full.');
    // Still failing a minute on: tried again, not said again.
    t.mock.timers.tick(60_000);
    await settle();
    assert.deepEqual(done, []);
    assert.equal(told.filter((one) => /postponed/.test(one)).length, 1);
    assert.equal(events.length, 2);
    // Room again: the next try saves, and it restarts.
    problem = null;
    t.mock.timers.tick(60_000);
    await settle();
    assert.equal(told.at(-1), 'The server is restarting now.');
    assert.deepEqual(done, ['restart']);
  });

  test('a postponed one can be cancelled; a restart counting down may be set while saves fail', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.UTC(2026, 11, 14, 12) });
    const done: string[] = [];
    const countdown = new RestartCountdown({
      restart: () => done.push('restart'),
      shutdown: () => done.push('shutdown'),
      tell: () => undefined,
      emit: () => undefined,
      saveFirst: async () => 'No room.',
      saveFailing: () => 'No room.',
    });
    assert.throws(
      () => countdown.start('restart', { inSeconds: 0, by: 'boss' }),
      /does not restart/,
    );
    assert.throws(() => countdown.start('shutdown', { inSeconds: 300, by: 'boss' }), /shut down/);
    assert.ok(countdown.start('restart', { inSeconds: 10, by: 'boss' }));
    t.mock.timers.tick(10_000);
    for (let i = 0; i < 5; i++) await Promise.resolve();
    assert.equal(countdown.view?.postponed, 'No room.');
    assert.equal(countdown.cancel('boss')?.kind, 'restart');
    t.mock.timers.tick(120_000);
    assert.deepEqual(done, []);
  });
});

describe('the daily restart', () => {
  test('its time is HH:MM, or empty for none', () => {
    assert.deepEqual(parseDailyTime('05:00'), { hours: 5, minutes: 0 });
    assert.deepEqual(parseDailyTime('5:30'), { hours: 5, minutes: 30 });
    assert.deepEqual(parseDailyTime(' 23:59 '), { hours: 23, minutes: 59 });
    for (const bad of ['24:00', '12:60', '0500', '5', 'noon', '05:00:00'])
      assert.equal(parseDailyTime(bad), null, bad);
    assert.equal(dailyTimeProblem(''), undefined);
    assert.equal(dailyTimeProblem(null), undefined);
    assert.match(dailyTimeProblem('25:00') ?? '', /HH:MM/);
    assert.throws(
      () => validateConfig({ ...defaultConfig, dailyRestart: '7am' }),
      /dailyRestart: write the time of day as HH:MM/,
    );
    assert.throws(
      () => validateConfig({ ...defaultConfig, dailyRestartWarnMinutes: 0 }),
      /dailyRestartWarnMinutes/,
    );
    assert.doesNotThrow(() => validateConfig({ ...defaultConfig, dailyRestart: '04:30' }));
  });

  test('the next one is today if it is still to come, else tomorrow, by the local clock', () => {
    const five = { hours: 5, minutes: 0 };
    const early = new Date(2026, 5, 10, 3, 15);
    assert.deepEqual(nextDailyTime(five, early), new Date(2026, 5, 10, 5, 0));
    const late = new Date(2026, 5, 10, 5, 0);
    assert.deepEqual(nextDailyTime(five, late), new Date(2026, 5, 11, 5, 0));
    // Across the end of a month and a year.
    assert.deepEqual(nextDailyTime(five, new Date(2026, 11, 31, 9)), new Date(2027, 0, 1, 5, 0));
  });

  test('a time in the hour the clocks skip is at its own time again the next day', (t) => {
    const was = process.env['TZ'];
    process.env['TZ'] = 'America/New_York';
    t.after(() => {
      if (was === undefined) delete process.env['TZ'];
      else process.env['TZ'] = was;
    });
    // The clocks go from 02:00 to 03:00 on 8 March 2026 there.
    const half = { hours: 2, minutes: 30 };
    const skipped = nextDailyTime(half, new Date(2026, 2, 8, 1, 0));
    assert.equal(skipped.getHours(), 3);
    const after = nextDailyTime(half, skipped);
    assert.deepEqual([after.getDate(), after.getHours(), after.getMinutes()], [9, 2, 30]);
  });

  test('its countdown begins the warning before, at once within it, and not at all too close', () => {
    const five = { hours: 5, minutes: 0 };
    const plan = planDaily(five, 5, new Date(2026, 5, 10, 1, 0));
    assert.deepEqual(plan.restartAt, new Date(2026, 5, 10, 5, 0));
    assert.deepEqual(plan.startAt, new Date(2026, 5, 10, 4, 55));
    // Started within the five minutes: the countdown begins now, with what is left.
    const within = planDaily(five, 5, new Date(2026, 5, 10, 4, 57));
    assert.deepEqual(within.restartAt, new Date(2026, 5, 10, 5, 0));
    assert.deepEqual(within.startAt, new Date(2026, 5, 10, 4, 57));
    // Under a minute before (a shard just come back from it, say): the next day's.
    const close = planDaily(five, 5, new Date(2026, 5, 10, 4, 59, 30));
    assert.deepEqual(close.restartAt, new Date(2026, 5, 11, 5, 0));
  });

  test('it counts down with its reason, and skips a day with players on when asked to', (t) => {
    const { countdown, told, events, done, pass } = countdownFor(t);
    t.mock.timers.setTime(new Date(2026, 5, 10, 4, 0).getTime());
    const settings: DailySettings = {
      dailyRestart: '04:10',
      dailyRestartWarnMinutes: 5,
      dailyRestartSkipWithPlayers: true,
    };
    let players = 2;
    const daily = new DailyRestart({
      countdown,
      settings: () => settings,
      players: () => players,
      log: createLogger('silent'),
    });
    daily.arm();
    assert.equal(daily.view?.time, '04:10');
    assert.equal(daily.view?.next, new Date(2026, 5, 10, 4, 10).toISOString());
    // Players on: today's is skipped, tomorrow's waited for.
    t.mock.timers.tick(5 * 60_000);
    assert.equal(countdown.view, null);
    assert.equal(daily.view?.next, new Date(2026, 5, 11, 4, 10).toISOString());
    // Nobody on the next day: warned five minutes before, and restarted.
    players = 0;
    t.mock.timers.tick(24 * 3_600_000);
    const view = (): RestartCountdown['view'] => countdown.view;
    assert.equal(view()?.daily, true);
    assert.equal(told.at(-1), 'The server restarts in 5 minutes (Daily restart).');
    assert.equal(events.at(-1)?.data['by'], 'daily restart');
    pass(300);
    assert.deepEqual(done, ['restart']);
    daily.stop();
    assert.equal(daily.view, null);
  });

  test('changed or turned off in its warning, its countdown is called off and planned anew', (t) => {
    const { countdown, told, done, pass } = countdownFor(t);
    t.mock.timers.setTime(new Date(2026, 5, 10, 4, 0).getTime());
    const settings: DailySettings = {
      dailyRestart: '04:10',
      dailyRestartWarnMinutes: 5,
      dailyRestartSkipWithPlayers: false,
    };
    const daily = new DailyRestart({ countdown, settings: () => settings, players: () => 0 });
    daily.arm();
    t.mock.timers.tick(6 * 60_000);
    const view = (): RestartCountdown['view'] => countdown.view;
    assert.equal(view()?.daily, true);
    // A later time: this one called off, and the new one counted down to.
    settings.dailyRestart = '04:20';
    daily.changed();
    assert.equal(told.at(-1), 'The server restart is called off.');
    assert.equal(view(), null);
    assert.equal(daily.view?.next, new Date(2026, 5, 10, 4, 20).toISOString());
    // Turned off within the new one's warning: nothing restarts.
    t.mock.timers.tick(10 * 60_000);
    assert.equal(view()?.daily, true);
    settings.dailyRestart = '';
    daily.changed();
    assert.equal(view(), null);
    assert.equal(daily.view, null);
    pass(900);
    assert.deepEqual(done, []);
  });
});

describe("a shard's own panel and API", () => {
  test('restart and shut down take a countdown and a reason; status shows it; it can be cancelled', async (t) => {
    const dataDir = await mkdtemp(join(tmpdir(), 'uojs-restarts-'));
    let restarted = 0;
    const server = await UoServer.create(
      {
        ...defaultConfig,
        port: 0,
        dataDir,
        logLevel: 'silent',
        dailyRestart: '05:00',
      },
      { onRestart: () => restarted++, onShutdown: () => undefined },
    );
    t.after(async () => {
      await server.stop();
      await rm(dataDir, { recursive: true, force: true });
    });
    await server.listen();
    const events: string[] = [];
    server.ctx.world.events.subscribe(
      (event) => events.push(event.type),
      ['server.restart-scheduled', 'server.restart-cancelled'],
    );
    const act = async (path: string, body: Record<string, unknown> = {}) => {
      const answer = await server.actions.actions[path]!.run(body, 'boss');
      return typeof answer === 'string' ? { message: answer, data: {} } : answer;
    };
    const status = () =>
      server.actions.reads['/api/status']!('boss', new URLSearchParams()) as {
        countdown: { kind: string; secondsLeft: number; reason: string | null } | null;
        dailyRestart: { time: string; next: string } | null;
        canRestart: boolean;
      };
    assert.equal(status().countdown, null);
    assert.equal(status().canRestart, true);
    assert.equal(status().dailyRestart?.time, '05:00');

    await assert.rejects(act('/api/server/restart', { inSeconds: -5 }), /inSeconds/);
    await assert.rejects(act('/api/server/restart', { inSeconds: 90_000 }), /inSeconds/);
    await assert.rejects(
      act('/api/server/restart', { inSeconds: 60, reason: 'x'.repeat(101) }),
      /100/,
    );
    const begun = await act('/api/server/restart', { inSeconds: 600, reason: '  New\nscripts ' });
    assert.match(begun.message, /restarts in 10 minutes/);
    assert.equal(status().countdown?.kind, 'restart');
    assert.equal(status().countdown?.reason, 'New scripts');
    await assert.rejects(act('/api/server/shutdown', { inSeconds: 60 }), /cancel that first/);
    const cancelled = await act('/api/server/restart/cancel');
    assert.match(cancelled.message, /cancelled/);
    assert.equal(status().countdown, null);
    await assert.rejects(act('/api/server/restart/cancel'), /No restart or shutdown/);
    assert.deepEqual(events, ['server.restart-scheduled', 'server.restart-cancelled']);
    assert.equal(restarted, 0);

    // The daily restart is set and changed on the Settings page.
    assert.throws(
      () => server.settings.update({ dailyRestart: '25:61' }),
      (error: Error) => error instanceof SettingsError && /HH:MM/.test(error.message),
    );
    server.settings.update({ dailyRestart: '06:30' });
    assert.equal(status().dailyRestart?.time, '06:30');
    server.settings.update({ dailyRestart: '' });
    assert.equal(status().dailyRestart, null);
  });
});

describe('a shard of an older UOJS', () => {
  test('is told apart by its status, and is never asked to count down', async () => {
    const statusOf: Record<string, Record<string, unknown> | null> = {
      new: { players: 1, countdown: null },
      old: { players: 1 },
      gone: null,
    };
    const directory = {
      isConnected: (name: string) => name in statusOf && statusOf[name] !== null,
      call: async (name: string) => ({ status: 200, json: statusOf[name] }),
    };
    assert.equal(await shardCountsDown(directory as never, 'new'), true);
    assert.equal(await shardCountsDown(directory as never, 'old'), false);
    assert.equal(await shardCountsDown(directory as never, 'gone'), null);
    const failing = { isConnected: () => true, call: async () => ({ status: 503, json: {} }) };
    assert.equal(await shardCountsDown(failing as never, 'new'), null);
    // Later is anything but none or 0: only that is checked first.
    for (const now of [undefined, null, 0, '0']) assert.equal(isDelayed(now), false);
    for (const later of [60, '60', -1, 'soon']) assert.equal(isDelayed(later), true);
  });
});

describe('the last save', () => {
  test('a server does not finish stopping until its last save has worked', async (t) => {
    const dataDir = await mkdtemp(join(tmpdir(), 'uojs-restarts-'));
    const server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
    });
    t.after(() => rm(dataDir, { recursive: true, force: true }));
    await server.listen();
    const save = server.ctx.save.bind(server.ctx);
    let fails = 2;
    let tries = 0;
    server.ctx.save = async () => {
      tries++;
      if (fails-- > 0) throw Object.assign(new Error('no room'), { code: 'ENOSPC' });
      return save();
    };
    server.lastSaveRetryMs = 20;
    let stopped = false;
    const stopping = server.stop().then(() => (stopped = true));
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(stopped, false);
    assert.equal(server.saveTrouble.failing?.diskFull, true);
    await stopping;
    assert.equal(tries, 3);
    assert.equal(server.saveTrouble.failing, null);
  });
});

describe('who may restart', () => {
  test('the daily restart needs the power to restart, and a key the "protected" scope', async () => {
    const s = scene();
    await s.scripts.load(null);
    const roles = testRoles({ Lead: 'seer', Boss: 'owner' }, (permission) =>
      s.scripts.permissionTier(permission),
    );
    // The seer may change settings, but not restart the shard.
    roles.saveLevels(
      roles
        .definitions()
        .map((one) =>
          one.key === 'seer'
            ? { ...one, set: { ...one.set, 'read:settings': true, 'change:settings': true } }
            : one,
        ),
    );
    assert.ok(!roles.may('Lead', 'power:server.restart'));
    const accounts = ['Lead', 'Boss'].map((username) => ({ username, characters: [] }));
    const ctx = {
      world: s.world,
      scripts: s.scripts,
      config: {},
      log: { info: () => undefined, warn: () => undefined, error: () => undefined },
      accounts: {
        all: () => accounts,
        get: (name: string) => accounts.find((one) => one.username === name),
        authenticate: async () => ({ ok: true }),
      },
      sessions: new Map(),
      roles,
    };
    const api = buildApi({
      ctx: ctx as never,
      store: undefined as never,
      settings: new ConfigStore({ ...defaultConfig }, undefined),
      metrics: undefined as never,
      audit: undefined as never,
      access: undefined as never,
      webhooks: undefined as never,
      startedAt: Date.now(),
      endSessionsOf: () => undefined,
      shutdown: undefined,
    });
    const panel = new PanelRequests(ctx as never, api, { record: () => undefined } as never);
    const change = async (who: string | { protected: boolean }, changes: object) =>
      (
        (await panel.run({
          actor: typeof who === 'string' ? who : 'key:bot',
          ...(typeof who === 'string' ? {} : { key: who }),
          address: '127.0.0.1',
          method: 'POST',
          path: '/api/settings/update',
          query: new URLSearchParams(),
          body: { confirmPassword: 'pw', changes },
        } as never)) as { status: number }
      ).status;
    assert.equal(await change('Lead', { dailyRestart: '05:00' }), 403);
    assert.equal(await change('Lead', { dailyRestartSkipWithPlayers: true }), 403);
    assert.equal(await change('Lead', { lookForUpdates: false }), 200);
    const scopes = ['settings:read', 'settings:write', 'server:read', 'server:write'];
    assert.equal(
      await change({ protected: false, scopes } as never, { dailyRestart: '05:00' }),
      403,
    );
    assert.equal(
      await change({ protected: true, scopes: ['settings:write', 'protected'] } as never, {
        dailyRestart: '05:00',
      }),
      403,
    );
    assert.equal(
      await change({ protected: true, scopes: [...scopes, 'protected'] } as never, {
        dailyRestart: '05:00',
      }),
      200,
    );
    assert.equal(await change('Boss', { dailyRestartWarnMinutes: 10 }), 200);
  });

  test('a time to wait that is not a number is refused, never taken as now', (t) => {
    const { countdown, done } = countdownFor(t);
    for (const bad of [false, true, [], {}, '', ' ', '5m', 1.5, -1])
      assert.throws(
        () => countdown.start('restart', { inSeconds: secondsAsked(bad), by: 'boss' }),
        (error: Error & { status?: number }) => error.status === 400,
        String(JSON.stringify(bad)),
      );
    assert.equal(secondsAsked('60'), 60);
    assert.equal(secondsAsked(undefined), 0);
    t.mock.timers.tick(1000);
    assert.deepEqual(done, []);
  });
});

describe('the login service and its shards', () => {
  const manager = async (t: TestContext) => {
    const dir = await mkdtemp(join(tmpdir(), 'uojs-restarts-'));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const shards = new ShardManager(dir, createLogger('silent'));
    const { folder } = shards.create({
      name: 'Felucca',
      port: 2593,
      loginService: 'http://localhost:2600',
      secret: 'a sufficiently long secret',
    });
    const events: { type: string; data: Record<string, unknown> }[] = [];
    shards.useEvents((type, data) => events.push({ type, data }));
    const started: string[] = [];
    // Nothing is really started: the manager is told its shard is running, as a process would be.
    t.mock.method(shards, 'start', (name: string) => {
      started.push(name);
      return shards.get(name)!;
    });
    const running = (): { child: EventEmitter; asked: boolean } => {
      const entry = { child: new EventEmitter(), asked: false };
      Reflect.set(shards, 'running', new Map([[folder, entry]]));
      return entry;
    };
    const exit = (entry: unknown, code: number | null, signal: string | null = null): void =>
      (Reflect.get(shards, 'exited') as (...args: unknown[]) => void).call(
        shards,
        folder,
        entry,
        code,
        signal,
      );
    return { shards, folder, events, started, running, exit };
  };

  test('a shard that restarts itself is started again at once, not counted as a crash', async (t) => {
    const { shards, folder, events, started, running, exit } = await manager(t);
    exit(running(), RESTART_EXIT_CODE);
    assert.deepEqual(started, [folder]);
    assert.equal(shards.get(folder)?.crashes, 0);
    assert.equal(shards.get(folder)?.crash, null);
    assert.deepEqual(events, []);
  });

  test('while UOJS is being updated, a shard that restarts itself waits, stopped, for the service', async (t) => {
    const { shards, folder, events, started, running, exit } = await manager(t);
    shards.holdRestarts();
    exit(running(), RESTART_EXIT_CODE);
    assert.deepEqual(started, []);
    assert.equal(shards.get(folder)?.state, 'stopped');
    assert.equal(shards.get(folder)?.crash, null);
    assert.deepEqual(events, []);
  });

  test('while an update changes the files, no shard starts: each start waits, and is made once it lets go', async (t) => {
    const dir = await mkdtemp(join(tmpdir(), 'uojs-restarts-'));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const shards = new ShardManager(dir, createLogger('silent'));
    const made = (name: string, port: number) =>
      shards.create({
        name,
        port,
        loginService: 'http://localhost:2600',
        secret: 'a sufficiently long secret',
      }).folder;
    const [felucca, trammel] = [made('Felucca', 2593), made('Trammel', 2597)];
    shards.holdStarts();
    assert.equal(shards.startsHeld, true);
    // Asked by staff, or by a crash's retry: nothing is started, each waits.
    assert.equal(shards.start(felucca).state, 'stopped');
    shards.start(trammel);
    assert.equal(Reflect.get(shards, 'running').size, 0);
    // Stopped by staff meanwhile: it no longer starts after the update.
    await shards.stop(trammel);
    const started: string[] = [];
    t.mock.method(shards, 'start', (folder: string) => {
      started.push(folder);
      return shards.get(folder)!;
    });
    shards.releaseStarts();
    assert.equal(shards.startsHeld, false);
    assert.deepEqual(started, [felucca]);
  });

  test('one that stops unasked is told with its last lines, and again when it is back up', async (t) => {
    const { shards, folder, events, started, running, exit } = await manager(t);
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const shard = shards.get(folder)!;
    shard.output.push(...Array.from({ length: 30 }, (_, i) => `line ${i + 1}`));
    exit(running(), 1);
    assert.equal(events[0]?.type, 'shard.crashed');
    assert.equal(events[0]?.data['shard'], 'Felucca');
    assert.equal(events[0]?.data['exitCode'], 1);
    assert.equal(events[0]?.data['restarting'], true);
    assert.equal(events[0]?.data['inSeconds'], 2);
    assert.equal(events[0]?.data['crashes'], 1);
    const lines = events[0]?.data['lines'] as string[];
    assert.equal(lines.length, 20);
    assert.equal(lines.at(-1), 'line 30');
    // The panel's warning, for an hour.
    assert.equal(shards.list()[0]?.crash?.exitCode, 1);
    t.mock.timers.tick(2000);
    assert.deepEqual(started, [folder]);
    (Reflect.get(shards, 'recovered') as (one: unknown) => void).call(shards, shard);
    assert.equal(events[1]?.type, 'shard.recovered');
    assert.equal(events[1]?.data['crashes'], 1);
    // Told once.
    (Reflect.get(shards, 'recovered') as (one: unknown) => void).call(shards, shard);
    assert.equal(events.length, 2);
    shards.dismissCrash(folder);
    assert.equal(shards.list()[0]?.crash, null);
  });

  test('stopping a shard whose last save fails is waited for while it says so, up to 15 minutes', async (t) => {
    const { shards, folder } = await manager(t);
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    const make = () => {
      const signals: string[] = [];
      const child = Object.assign(new EventEmitter(), {
        connected: true,
        send: () => true,
        kill: (signal: string) => {
          signals.push(signal);
          return true;
        },
      });
      Reflect.set(shards, 'running', new Map([[folder, { child, asked: false }]]));
      return { child, signals };
    };
    // Saying each minute it tries again: waited for past 30 seconds, and shown.
    const { child, signals } = make();
    const stopped = shards.stop(folder);
    t.mock.timers.tick(20_000);
    child.emit('message', { type: 'saving', reason: 'The disk is full.', retryMs: 60_000 });
    assert.equal(shards.get(folder)?.saving, 'The disk is full.');
    t.mock.timers.tick(60_000);
    assert.deepEqual(signals, []);
    child.emit('message', { type: 'saving', reason: 'The disk is full.', retryMs: 60_000 });
    t.mock.timers.tick(60_000);
    assert.deepEqual(signals, []);
    // It saved, and stops.
    child.emit('exit', 0, null);
    await stopped;
    assert.deepEqual(signals, []);
    assert.equal(shards.get(folder)?.saving, null);

    // Saying so for ever: ended at 15 minutes.
    const again = make();
    const ended = shards.stop(folder);
    let minutes = 0;
    while (again.signals.length === 0 && minutes < 20) {
      again.child.emit('message', { type: 'saving', reason: 'No room.', retryMs: 60_000 });
      t.mock.timers.tick(60_000);
      minutes++;
    }
    assert.deepEqual(again.signals, ['SIGKILL']);
    assert.equal(minutes, 15);
    again.child.emit('exit', null, 'SIGKILL');
    await ended;

    // Saying nothing: ended at 30 seconds, as before.
    const quiet = make();
    const cut = shards.stop(folder);
    t.mock.timers.tick(30_000);
    assert.deepEqual(quiet.signals, ['SIGKILL']);
    quiet.child.emit('exit', null, 'SIGKILL');
    await cut;
  });

  test('five stops in five minutes leave it stopped as crashed, and say so', async (t) => {
    const { shards, folder, events, running, exit } = await manager(t);
    t.mock.timers.enable({ apis: ['setTimeout'] });
    for (let i = 0; i < 5; i++) exit(running(), null, 'SIGSEGV');
    const last = events.at(-1)!;
    assert.equal(last.data['restarting'], false);
    assert.equal(last.data['crashes'], 5);
    assert.equal(last.data['signal'], 'SIGSEGV');
    assert.equal(last.data['inSeconds'], null);
    assert.equal(shards.get(folder)?.state, 'crashed');
    // Started again by staff later, its coming up is still told.
    const shard = shards.get(folder)!;
    (Reflect.get(shards, 'recovered') as (one: unknown) => void).call(shards, shard);
    assert.equal(events.at(-1)?.type, 'shard.recovered');
    assert.equal(events.at(-1)?.data['crashes'], 5);
  });
});
