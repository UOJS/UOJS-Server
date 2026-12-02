import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { ManualClock } from '@uojs/protocol';
import { MAX_UNCONFIRMED_STEPS, StepPacer } from '../src/world/step-pacer.ts';

/**
 * Simulates a client running in a straight line against two speed policies:
 * the pacer, and the fixed-threshold refusal RunUO uses (kept here only as a
 * baseline). The client model follows ClassicUO: one request per step delay,
 * at most five unconfirmed, everything dropped and restarted on a refusal.
 */

const RUN_MS = 200;
const FRAME_MS = 10;
const DURATION_MS = 10_000;

/** Deterministic jitter so the test is repeatable. */
function jitter(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    return state / 0x7fffffff;
  };
}

interface Result {
  sent: number;
  applied: number;
  refused: number;
  /** Most steps the server ever applied beyond what legal speed allows by that time. */
  maxLead: number;
}

interface Scenario {
  policy: 'pacer' | 'threshold';
  /** Time between the client's requests; below RUN_MS is a speed hack. */
  intervalMs: number;
  respectWindow: boolean;
  /** One-way latency for a packet sent at this time. */
  latency: (time: number) => number;
}

function simulate(scenario: Scenario): Result {
  const sim = new ManualClock();
  const result: Result = { sent: 0, applied: 0, refused: 0, maxLead: 0 };
  let unconfirmed = 0;
  let nextSend = 0;
  let lastDelivery = 0;
  let firstApplied: number | undefined;

  const toClient = (action: () => void): void => {
    sim.setTimer(action, scenario.latency(sim.time));
  };
  const applied = (): void => {
    result.applied++;
    firstApplied ??= sim.time;
    const legal = 1 + (sim.time - firstApplied) / RUN_MS;
    result.maxLead = Math.max(result.maxLead, result.applied - legal);
    toClient(() => (unconfirmed = Math.max(0, unconfirmed - 1)));
  };
  const refused = (): void => {
    result.refused++;
    toClient(() => (unconfirmed = 0));
  };

  let receive: () => void;
  if (scenario.policy === 'pacer') {
    const pacer = new StepPacer<null>(sim, () => (applied(), RUN_MS), refused);
    receive = () => pacer.submit(null);
  } else {
    let busyUntil = 0;
    receive = () => {
      if (busyUntil - sim.time > 400) return refused();
      busyUntil = Math.max(busyUntil, sim.time) + RUN_MS;
      applied();
    };
  }

  const frame = (): void => {
    if (sim.time >= DURATION_MS) return;
    const windowOpen = !scenario.respectWindow || unconfirmed < MAX_UNCONFIRMED_STEPS;
    if (sim.time >= nextSend && windowOpen) {
      result.sent++;
      unconfirmed++;
      nextSend = sim.time + scenario.intervalMs;
      // TCP delivers in order, so a delayed packet holds back the ones behind it.
      lastDelivery = Math.max(lastDelivery, sim.time + scenario.latency(sim.time));
      sim.setTimer(receive, lastDelivery - sim.time);
    }
    sim.setTimer(frame, FRAME_MS);
  };
  frame();
  sim.run();
  return result;
}

const steady = (): ((time: number) => number) => {
  const random = jitter(7);
  return () => 40 + random() * 60;
};

/**
 * Steady latency with a 900 ms stall every three seconds, as on a connection
 * that hiccups. Each stall lasts longer than one step, so a request always hits it.
 */
const spiky = (): ((time: number) => number) => {
  const base = steady();
  return (time) => (time % 3000 >= 2500 && time % 3000 < 2750 ? 900 : base(time));
};

describe('movement pacing', () => {
  test('an honest client on a jittery connection is never refused', () => {
    const result = simulate({
      policy: 'pacer',
      intervalMs: RUN_MS,
      respectWindow: true,
      latency: steady(),
    });
    assert.equal(result.refused, 0);
    assert.equal(result.applied, result.sent);
  });

  test('lag spikes are absorbed, where a fixed threshold snaps the player back', () => {
    const paced = simulate({
      policy: 'pacer',
      intervalMs: RUN_MS,
      respectWindow: true,
      latency: spiky(),
    });
    assert.equal(paced.refused, 0);
    assert.equal(paced.applied, paced.sent);

    const threshold = simulate({
      policy: 'threshold',
      intervalMs: RUN_MS,
      respectWindow: true,
      latency: spiky(),
    });
    assert.ok(threshold.refused > 0, 'baseline should show the problem being fixed');
  });

  test('a speed hack gains no distance and almost no head start', () => {
    const legalSteps = DURATION_MS / RUN_MS;
    for (const respectWindow of [true, false]) {
      const hack = simulate({
        policy: 'pacer',
        intervalMs: RUN_MS / 2,
        respectWindow,
        latency: steady(),
      });
      assert.ok(hack.applied <= legalSteps + 5, `applied ${hack.applied} of ${hack.sent} sent`);
      assert.ok(hack.maxLead <= 1, `head start ${hack.maxLead.toFixed(2)} steps`);
    }
    const flood = simulate({
      policy: 'pacer',
      intervalMs: RUN_MS / 2,
      respectWindow: false,
      latency: steady(),
    });
    assert.ok(flood.refused > 0, 'ignoring the unconfirmed-step limit is refused');

    const threshold = simulate({
      policy: 'threshold',
      intervalMs: RUN_MS / 2,
      respectWindow: true,
      latency: steady(),
    });
    assert.ok(threshold.maxLead > flood.maxLead, 'the fixed threshold allows a bigger head start');
  });
});

describe('step pacer', () => {
  test('a refusal drops the requests queued behind it', () => {
    const sim = new ManualClock();
    const ran: string[] = [];
    const pacer = new StepPacer<string>(
      sim,
      (name) => (ran.push(name), name === 'bad' ? undefined : RUN_MS),
      () => undefined,
    );
    for (const name of ['a', 'bad', 'c']) pacer.submit(name);
    sim.run();
    assert.deepEqual(ran, ['a', 'bad']);
    assert.equal(pacer.pending, 0);
  });

  test('turns cost no time but keep their place in the queue', () => {
    const sim = new ManualClock();
    const ran: [string, number][] = [];
    const pacer = new StepPacer<string>(
      sim,
      (name) => (ran.push([name, sim.time]), name === 'turn' ? 0 : RUN_MS),
      () => undefined,
    );
    for (const name of ['step', 'turn', 'step']) pacer.submit(name);
    sim.run();
    assert.deepEqual(ran, [
      ['step', 0],
      ['turn', 100],
      ['step', 100],
    ]);
  });
});
