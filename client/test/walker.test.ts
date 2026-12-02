import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { ManualClock } from '@uojs/protocol';
import {
  MAX_STEP_COUNT,
  RUN_DELAY_MS,
  RUN_MOUNTED_DELAY_MS,
  SpeedMode,
  TURN_DELAY_MS,
  WALK_DELAY_MS,
  WALK_MOUNTED_DELAY_MS,
  Walker,
} from '../src/walker.ts';

const N = 0,
  E = 2,
  S = 4;

interface Sent {
  id: number;
  direction: number;
  sequence: number;
}

function setup(): { clock: ManualClock; walker: Walker; sent: Sent[] } {
  const clock = new ManualClock();
  const sent: Sent[] = [];
  const walker = new Walker(clock, (packet) =>
    sent.push({
      id: packet.readUInt8(0),
      direction: packet.readUInt8(1),
      sequence: packet.readUInt8(2),
    }),
  );
  walker.serverUpdate({ x: 100, y: 100, z: 0 }, N);
  return { clock, walker, sent };
}

/** Sends a request that the test expects to go out, and returns its sequence number. */
function mustSend(walker: Walker, direction: number, run = false): number {
  const result = walker.request(direction, run);
  assert.ok(result.sent, `request was not sent: ${result.sent ? '' : result.reason}`);
  return result.sequence;
}

describe('walker', () => {
  test('a new direction turns first, and requests are spaced by the move they follow', () => {
    const { clock, walker, sent } = setup();
    mustSend(walker, E);
    assert.deepEqual(walker.request(E, false), { sent: false, reason: 'throttled' });
    assert.equal(walker.requestDelay, TURN_DELAY_MS);

    clock.advance(TURN_DELAY_MS);
    mustSend(walker, E);
    clock.advance(WALK_DELAY_MS - 1);
    assert.deepEqual(walker.request(E, false), { sent: false, reason: 'throttled' });
    clock.advance(1);
    mustSend(walker, E, true);

    assert.deepEqual(sent, [
      { id: 0x02, direction: E, sequence: 0 },
      { id: 0x02, direction: E, sequence: 1 },
      { id: 0x02, direction: E | 0x80, sequence: 2 },
    ]);
    clock.run();
    assert.deepEqual([walker.x, walker.y, walker.direction], [102, 100, E]);
  });

  test('sequence numbers skip 0 when they wrap', () => {
    const { clock, walker, sent } = setup();
    walker.walkSequence = 0xff;
    mustSend(walker, N);
    walker.confirm(0xff);
    clock.advance(WALK_DELAY_MS);
    mustSend(walker, N);
    assert.deepEqual(
      sent.map((p) => p.sequence),
      [0xff, 1],
    );
  });

  test('no more than five steps go unconfirmed', () => {
    const { clock, walker } = setup();
    const sequences: number[] = [];
    for (let i = 0; i < MAX_STEP_COUNT; i++) {
      sequences.push(mustSend(walker, N, true));
      clock.advance(RUN_DELAY_MS);
    }
    assert.deepEqual(walker.request(N, true), { sent: false, reason: 'window' });

    walker.confirm(sequences[0] ?? -1);
    assert.equal(walker.unconfirmedSteps, MAX_STEP_COUNT - 1);
    mustSend(walker, N, true);
  });

  test('a step confirmed while still on screen is cleared when it finishes', () => {
    const { clock, walker } = setup();
    const sequence = mustSend(walker, N);
    walker.confirm(sequence);
    assert.equal(walker.unconfirmedSteps, 1);
    assert.deepEqual(walker.confirmed, { x: 100, y: 99, z: 0 });
    assert.equal(walker.y, 100, 'still walking on screen');

    clock.advance(WALK_DELAY_MS);
    assert.equal(walker.unconfirmedSteps, 0);
    assert.equal(walker.y, 99);
  });

  test('a denial puts the player back and restarts the sequence at 0', async () => {
    const { clock, walker, sent } = setup();
    const first = walker.step(N, true);
    clock.advance(RUN_DELAY_MS);
    const second = walker.step(N, true);
    walker.deny(0, { x: 100, y: 100, z: 5 }, S);

    assert.deepEqual(await Promise.all([first, second]), ['denied', 'dropped']);
    assert.deepEqual([walker.x, walker.y, walker.z, walker.direction], [100, 100, 5, S]);
    assert.equal(walker.unconfirmedSteps, 0);
    mustSend(walker, S);
    assert.equal(sent[sent.length - 1]?.sequence, 0);
  });

  test('a confirmation that matches no step asks for a resync once and stops walking', () => {
    const { walker, sent } = setup();
    mustSend(walker, N);
    walker.confirm(42);
    walker.confirm(43);
    assert.deepEqual(sent.filter((p) => p.id === 0x22).length, 1);
    assert.deepEqual(walker.request(N, false), { sent: false, reason: 'failed' });

    walker.serverUpdate({ x: 100, y: 100, z: 0 }, N);
    mustSend(walker, N);
    assert.equal(sent[sent.length - 1]?.sequence, 0);
  });

  test('the facing a request starts from is that of the last one sent, not the one on screen', () => {
    const { clock, walker, sent } = setup();
    for (let i = 0; i < 3; i++) {
      mustSend(walker, N, true);
      clock.advance(RUN_DELAY_MS);
    }
    // A turn shown and not sent: the screen faces east, the server still north.
    assert.deepEqual(walker.request(E, false), { sent: false, reason: 'coalesced' });
    assert.equal(walker.direction, E);
    assert.equal(walker.requestFacing, N);

    // So the next request east is the turn, and only the one after it a step.
    for (let sequence = 0; sequence < 3; sequence++) walker.confirm(sequence);
    clock.advance(TURN_DELAY_MS);
    mustSend(walker, E);
    assert.equal(walker.requestFacing, E);
    clock.advance(TURN_DELAY_MS);
    mustSend(walker, E);
    clock.run();
    assert.deepEqual([walker.x, walker.y], [101, 97]);
    assert.equal(sent.length, 5);
  });

  test('once stopped, steps waiting their turn and steps taken after are dropped', async () => {
    const { clock, walker, sent } = setup();
    for (let i = 0; i < MAX_STEP_COUNT; i++) {
      mustSend(walker, N, true);
      clock.advance(RUN_DELAY_MS);
    }
    const waiting = walker.step(N, true);
    walker.stop();
    assert.equal(await waiting, 'dropped');
    assert.equal(await walker.step(N, true), 'dropped');
    assert.equal(sent.length, MAX_STEP_COUNT);

    walker.serverUpdate({ x: 100, y: 100, z: 0 }, N);
    mustSend(walker, N);
  });

  test('a rider, one in the air and one let move as a rider are paced twice as fast', () => {
    for (const fast of ['mounted', 'flying', 'speed'] as const) {
      const { clock, walker } = setup();
      if (fast === 'speed') walker.speedMode = SpeedMode.mount;
      else walker[fast] = true;
      assert.equal(walker.stepDelay(false), WALK_MOUNTED_DELAY_MS);
      assert.equal(walker.stepDelay(true), RUN_MOUNTED_DELAY_MS);

      mustSend(walker, N);
      assert.equal(walker.requestDelay, 200);
      clock.advance(199);
      assert.deepEqual(walker.request(N, false), { sent: false, reason: 'throttled' });
      assert.equal(walker.y, 100, 'the step is still playing out');
      clock.advance(1);
      assert.equal(walker.y, 99);
      mustSend(walker, N, true);
      assert.equal(walker.requestDelay, 100);
      clock.advance(100);
      assert.equal(walker.y, 98);
      mustSend(walker, N, true);
    }
  });

  test('a step asked for before dismounting plays out at the speed it was asked for at', () => {
    const { clock, walker } = setup();
    walker.mounted = true;
    mustSend(walker, N, true);
    walker.mounted = false;
    clock.advance(RUN_MOUNTED_DELAY_MS);
    assert.equal(walker.y, 99);
    mustSend(walker, N, true);
    assert.equal(walker.requestDelay, RUN_DELAY_MS);
  });

  test('kept to a walk, a run is not asked for and is paced as a walk', () => {
    const { clock, walker, sent } = setup();
    walker.speedMode = SpeedMode.walk;
    assert.equal(walker.mayRun, false);
    mustSend(walker, N, true);
    assert.equal(sent[0]?.direction, N, 'the running bit is not sent');
    assert.equal(walker.requestDelay, WALK_DELAY_MS);
    clock.advance(WALK_DELAY_MS);
    assert.equal(walker.running, false);

    // As fast as a rider but never at a run: a rider's walk whatever is asked.
    walker.speedMode = SpeedMode.walkFast;
    mustSend(walker, N, true);
    assert.equal(sent[1]?.direction, N);
    assert.equal(walker.requestDelay, WALK_MOUNTED_DELAY_MS);
    clock.advance(WALK_MOUNTED_DELAY_MS);

    // Even a rider is held to a walk, at a rider's pace.
    walker.speedMode = SpeedMode.walk;
    walker.mounted = true;
    mustSend(walker, N, true);
    assert.equal(sent[2]?.direction, N);
    assert.equal(walker.requestDelay, WALK_MOUNTED_DELAY_MS);
    clock.advance(WALK_MOUNTED_DELAY_MS);

    walker.speedMode = SpeedMode.normal;
    assert.equal(walker.mayRun, true);
    mustSend(walker, N, true);
    assert.equal(sent[3]?.direction, N | 0x80);
    assert.equal(walker.requestDelay, RUN_MOUNTED_DELAY_MS);
  });

  test('carried by a ship, steps under way go with it and keep their numbers', async () => {
    const { clock, walker, sent } = setup();
    const first = walker.step(N);
    clock.advance(WALK_DELAY_MS / 2);
    walker.carry(1, 0, -2);
    assert.deepEqual([walker.x, walker.y, walker.z], [101, 100, -2], 'still mid-step, a tile east');
    walker.confirm(0);
    assert.equal(await first, 'confirmed');
    assert.deepEqual(walker.confirmed, { x: 101, y: 99, z: -2 });
    clock.advance(WALK_DELAY_MS / 2);
    assert.deepEqual([walker.x, walker.y], [101, 99]);
    assert.equal(walker.unconfirmedSteps, 0);
    mustSend(walker, N);
    assert.equal(sent[sent.length - 1]?.sequence, 1);
  });

  test('turns are shown but not sent while three requests are unconfirmed', () => {
    const { clock, walker, sent } = setup();
    for (let i = 0; i < 3; i++) {
      mustSend(walker, N, true);
      clock.advance(RUN_DELAY_MS);
    }
    assert.deepEqual(walker.request(E, false), { sent: false, reason: 'coalesced' });
    assert.equal(walker.direction, E);
    assert.equal(sent.length, 3);
  });
});
