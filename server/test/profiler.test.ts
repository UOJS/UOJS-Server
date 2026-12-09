import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { ManualClock } from '@uojs/protocol';
import { CpuRecorder } from '../src/cpu-profile.ts';
import { EventBus } from '../src/events.ts';
import {
  DEFAULT_PROFILER_SETTINGS,
  Profiler,
  describeSlow,
  ownerOf,
  profilerSettings,
  waitedOnMachine,
  type SlowEntry,
} from '../src/profiler.ts';
import { GameLoop, namedLoop } from '../src/world/game-loop.ts';
import { scene } from './support/scene.ts';

/** A profiler on a clock the test moves by hand: work "takes" what the clock is moved by while it runs. */
function measured() {
  const clock = new ManualClock();
  const profiler = new Profiler(() => clock.time);
  const told: SlowEntry[] = [];
  profiler.onSlow = (entry) => void told.push(entry);
  const work = (ms: number) => () => void (clock.time += ms);
  return { clock, profiler, told, work };
}

describe('the profiler', () => {
  test("a stall says the processor time the game's thread used, and the memory free: waiting or working", async () => {
    const clock = new ManualClock();
    let cpuMicros = 0;
    const profiler = new Profiler(() => clock.time, {
      cpuMicros: () => cpuMicros,
      freeMemory: () => 512 * 2 ** 20,
    });
    const told: SlowEntry[] = [];
    profiler.onSlow = (entry) => void told.push({ ...entry });
    const check = () => new Promise((resolve) => setTimeout(resolve, 180));
    profiler.start();
    try {
      // Held a second, having used 30 ms of the processor over the span checked: waiting on the machine.
      clock.time += 1100;
      cpuMicros += 30_000;
      await check();
      // Held again within the minute, longer, and working the whole time: the worst's figures are kept beside the first's.
      clock.time += 2100;
      cpuMicros += 1_900_000;
      await check();
    } finally {
      profiler.stop();
    }
    const [first] = told.filter((entry) => entry.kind === 'stall');
    assert.ok(first, 'a stall was told');
    assert.deepEqual(
      [first.ms, first.cpuMs, first.sampledMs, first.freeMemoryMb],
      [1000, 30, 1100, 512],
    );
    assert.equal(waitedOnMachine(first), true);
    assert.match(
      describeSlow(first),
      /used 30 ms of processor time over 1100 ms \(waiting on the machine, not working\), 512 MB of memory free/,
    );
    const kept = profiler.slow.find((entry) => entry.kind === 'stall')!;
    assert.deepEqual([kept.repeats, kept.worstMs, kept.cpuMs, kept.sampledMs], [1, 2000, 30, 1100]);
    assert.equal(waitedOnMachine(kept), true, 'the first stays as it was told');
    assert.deepEqual(kept.worst, { cpuMs: 1900, sampledMs: 2100, freeMemoryMb: 512 });
    assert.equal(waitedOnMachine({ ...kept, ...kept.worst }), false);
    assert.match(describeSlow({ ...kept, ...kept.worst }), /\(working\)/);
    // Where the game's thread's own time cannot be read, a stall says the memory alone.
    assert.equal(
      describeSlow({ ...kept, cpuMs: undefined, sampledMs: undefined, worst: undefined }).includes(
        '; 512 MB of memory free',
      ),
      true,
    );
    // A slow call is told as before, with nothing of the machine.
    assert.doesNotMatch(
      describeSlow({ time: '', kind: 'call', ms: 30, label: 'save', repeats: 0, worstMs: 30 }),
      /processor/,
    );
  });

  test("a call's own time leaves out what it called, which is counted to the callee", () => {
    const { profiler, work } = measured();
    profiler.measure('system a, a timer', () => {
      work(3)();
      profiler.measure('system b, asked to think', work(10));
      work(2)();
    });
    const [b, a] = profiler.top('start');
    assert.deepEqual(
      [a, b].map((one) => [one?.label, one?.calls, one?.selfMs, one?.totalMs]),
      [
        ['system a, a timer', 1, 5, 15],
        ['system b, asked to think', 1, 10, 10],
      ],
    );
    // By whose work it is.
    assert.deepEqual(
      profiler.byOwner().map((one) => [one.owner, one.selfMs]),
      [
        ['system b', 10],
        ['system a', 5],
      ],
    );
  });

  test("a system's claim counts its creatures' work as its own, until let go", () => {
    const { profiler, work } = measured();
    const letGo = profiler.claim('system game', (label) => label.startsWith('creature game '));
    profiler.measure('system game, a timer', work(4));
    profiler.measure('creature game orc, onThink', work(6));
    profiler.measure('creature rabbit, onThink', work(1));
    assert.deepEqual(
      profiler.byOwner().map((one) => [one.owner, one.selfMs]),
      [
        ['system game', 10],
        ['creature', 1],
      ],
    );
    const mine = profiler.workOf('system game');
    assert.deepEqual(
      [mine.minute, mine.tenMinutes],
      [
        { calls: 2, selfMs: 10 },
        { calls: 2, selfMs: 10 },
      ],
    );
    assert.deepEqual(
      mine.top.map((one) => one.label),
      ['creature game orc, onThink', 'system game, a timer'],
    );
    letGo();
    assert.deepEqual(
      profiler
        .byOwner()
        .map((one) => one.owner)
        .sort(),
      ['creature', 'system game'],
    );
    assert.equal(profiler.workOf('system game').tenMinutes.selfMs, 4);
  });

  test('a slow call is told of once, and the same again within a minute is counted on it', () => {
    const { clock, profiler, told, work } = measured();
    profiler.measure('packet 0x02', work(40), 'Hero');
    profiler.measure('packet 0x02', work(60), 'Hero');
    assert.equal(told.length, 1);
    assert.deepEqual(
      [
        told[0]?.kind,
        told[0]?.label,
        told[0]?.ms,
        told[0]?.about,
        told[0]?.repeats,
        told[0]?.worstMs,
      ],
      ['call', 'packet 0x02', 40, 'Hero', 1, 60],
    );
    assert.equal(describeSlow(told[0]!), 'slow call, 40 ms: packet 0x02 (Hero)');
    // A fast one is nothing; a minute later the slow one is told of again.
    profiler.measure('packet 0x02', work(5));
    clock.time += 61_000;
    profiler.measure('packet 0x02', work(30));
    assert.equal(told.length, 2);
    // Only its own time counts: a fast caller of a slow callee is not slow.
    profiler.measure('system c, a timer', () => profiler.measure('save', work(80)));
    assert.deepEqual(
      told.slice(2).map((one) => one.label),
      ['save'],
    );
  });

  test('a slow tick of the game loop names the work that took most of it, from timers named by their owner', () => {
    const clock = new ManualClock();
    const loop = new GameLoop(clock, 50);
    const profiler = new Profiler(() => clock.time);
    const told: SlowEntry[] = [];
    profiler.onSlow = (entry) => void told.push(entry);
    loop.profile = profiler;
    const combat = namedLoop(loop, 'combat');
    combat.after(10, () => void (clock.time += 90));
    loop.after(10, () => void (clock.time += 25), 'timer spawners');
    loop.onTick(() => void (clock.time += 1), 'tick secure trades');
    loop.start();
    clock.advance(60);
    const tick = told.find((one) => one.kind === 'tick');
    assert.ok(tick, 'a tick of 116 ms is slow');
    assert.equal(tick.ms, 116);
    assert.deepEqual(tick.within, [
      { label: 'timer combat', ms: 90 },
      { label: 'timer spawners', ms: 25 },
      { label: 'tick secure trades', ms: 1 },
    ]);
    assert.match(
      describeSlow(tick),
      /^slow tick, 116 ms: timer combat 90 ms, timer spawners 25 ms/,
    );
    // The slow call within it is told of too.
    assert.ok(told.some((one) => one.kind === 'call' && one.label === 'timer combat'));
    loop.stop();
  });

  test('totals by the minute: the last minute, the last ten, and since the start', () => {
    const { clock, profiler, work } = measured();
    profiler.measure('event player.join', work(4));
    clock.time += 5 * 60_000;
    profiler.measure('event player.join', work(6));
    assert.equal(profiler.top('minute')[0]?.selfMs, 6);
    assert.equal(profiler.top('tenMinutes')[0]?.selfMs, 10);
    clock.time += 20 * 60_000;
    profiler.measure('save', work(1));
    assert.deepEqual(
      profiler.top('tenMinutes').map((one) => one.label),
      ['save'],
    );
    assert.equal(profiler.top('start').find((one) => one.label === 'event player.join')?.calls, 2);
    profiler.reset();
    assert.deepEqual(profiler.top('start'), []);
  });

  test('turned off, it only runs what it is given', () => {
    const { profiler, told, work } = measured();
    profiler.settings = { ...profiler.settings, enabled: false };
    assert.equal(
      profiler.measure('save', () => (work(500)(), 7)),
      7,
    );
    assert.deepEqual([profiler.top('start'), told], [[], []]);
  });

  test('its settings are read within their bounds, the defaults for what is missing or wrong', () => {
    assert.deepEqual(profilerSettings(undefined), DEFAULT_PROFILER_SETTINGS);
    assert.deepEqual(
      profilerSettings({ enabled: false, slowCallMs: 5, slowTickMs: 3, stallMs: 'x' }),
      {
        enabled: false,
        slowCallMs: 5,
        slowTickMs: DEFAULT_PROFILER_SETTINGS.slowTickMs,
        stallMs: DEFAULT_PROFILER_SETTINGS.stallMs,
      },
    );
  });

  test('whose work a label is', () => {
    assert.deepEqual(
      [
        'system creatures, a timer',
        'packet 0x02, by a script',
        'event player.join',
        'timer combat',
        'save',
        'garbage collection',
      ].map(ownerOf),
      ['system creatures', 'packet', 'event', 'timer', 'save', 'garbage collection'],
    );
  });
});

describe('what the server measures', () => {
  test("each event's listeners, under the event's type", () => {
    const { profiler, work } = measured();
    const bus = new EventBus();
    bus.measure = (label, run) => profiler.measure(label, run);
    bus.subscribe(work(3));
    bus.subscribe(work(4));
    bus.emit('player.join');
    assert.deepEqual(
      profiler.top('start').map((one) => [one.label, one.calls, one.selfMs]),
      [['event player.join', 2, 7]],
    );
  });

  test('every call of a script, under where it was made', async () => {
    const s = scene();
    await s.scripts.load(null);
    const { profiler } = measured();
    s.scripts.measure = (label, run) => profiler.measure(label, run);
    assert.equal(
      s.scripts.run('system test, asked to count', () => 3),
      3,
    );
    // A call that goes wrong is counted, and its trouble is the script's, as before.
    assert.equal(
      s.scripts.run('system test, a timer', () => {
        throw new Error('broken');
      }),
      undefined,
    );
    assert.deepEqual(
      profiler
        .top('start')
        .map((one) => [one.label, one.calls])
        .sort(),
      [
        ['system test, a timer', 1],
        ['system test, asked to count', 1],
      ],
    );
  });
});

describe("the server's CPU profile, recorded on demand", () => {
  test('is saved as a .cpuprofile, summed up by the functions that took the most time, and kept', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'uojs-profile-'));
    try {
      const recorder = new CpuRecorder(folder, join(import.meta.dirname, '..'));
      const busy = setInterval(() => {
        let n = 0;
        for (let i = 0; i < 200_000; i++) n += Math.sqrt(i);
        return n;
      }, 5);
      const summary = await recorder.record(0.4);
      clearInterval(busy);
      assert.match(summary.name, /^profile-[0-9TZ-]+\.cpuprofile$/);
      assert.ok(existsSync(join(folder, summary.name)));
      assert.ok(summary.top.length > 0, 'something was busy');
      assert.ok(summary.busyPercent > 0);
      assert.equal(recorder.active, undefined);
      assert.deepEqual(
        recorder.recordings.map((one) => one.name),
        [summary.name],
      );
      // The file as DevTools read it; never one outside the folder.
      const file = recorder.file(summary.name) as { nodes: unknown[] };
      assert.ok(Array.isArray(file.nodes));
      assert.equal(recorder.file('../world.db'), undefined);
      // A recorder made again finds what was kept.
      const again = new CpuRecorder(folder, join(import.meta.dirname, '..'));
      await again.load();
      assert.deepEqual(
        again.recordings.map((one) => one.name),
        [summary.name],
      );
      // One at a time.
      const first = recorder.record(0.2);
      await assert.rejects(recorder.record(0.2), /already under way/);
      await first;
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  });
});
