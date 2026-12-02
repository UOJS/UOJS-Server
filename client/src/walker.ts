import type { Clock } from '@uojs/protocol';
import { resyncRequest, walkRequest } from './outgoing.ts';

/**
 * The player's movement, ported from ClassicUO so this client paces, numbers
 * and recovers its steps the way a real one does. Sources, at the time of
 * writing: WalkerManager.cs (ConfirmWalk, DenyWalk, Reset), PlayerMobile.Walk
 * and Mobile.ProcessSteps.
 *
 * What is the same: one request per step delay, at most five steps
 * unconfirmed, sequence numbers 0, 1 ... 255, 1 ..., a full reset on a denial
 * or a position update, a resync request when a confirmation matches no step,
 * and turn requests being skipped while three or more are unconfirmed.
 *
 * What is different: there is no map, so every step is assumed walkable and
 * height is only known when the server says it (pass `canWalk` to change
 * that), and there are no frames, so a step finishes exactly one step delay
 * after it starts instead of on the next frame after that.
 */

export const MAX_STEP_COUNT = 5;
export const TURN_DELAY_MS = 80;
export const WALK_DELAY_MS = 400;
export const RUN_DELAY_MS = 200;
/** On a mount, in the air, or told to move as fast as a rider: twice as quick. */
export const WALK_MOUNTED_DELAY_MS = 200;
export const RUN_MOUNTED_DELAY_MS = 100;

/** How fast the server lets its player move, as it tells the client (0xBF 0x26). */
export const SpeedMode = {
  /** As their legs, or their mount, allow. */
  normal: 0,
  /** On foot as fast as a rider. */
  mount: 1,
  /** At a walk, never a run. */
  walk: 2,
  /** As fast as a rider, but never at a run. */
  walkFast: 3,
} as const;

export interface Position {
  x: number;
  y: number;
  z: number;
}

/** A step sent to the server and not yet both confirmed and finished on screen. */
interface StepInfo extends Position {
  sequence: number;
  accepted: boolean;
}

/** A step still to be played out on screen. */
interface QueuedStep extends Position {
  direction: number;
  run: boolean;
  /** How long the step takes on screen, by how the character moved when it was asked for. */
  delay: number;
}

/** [dx, dy] for the eight facings, starting north and going clockwise. */
const OFFSETS: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
];

export type RequestResult =
  | { sent: true; sequence: number }
  /** throttled: too soon after the last request. window: five steps unconfirmed. failed: waiting for a resync. */
  | { sent: false; reason: 'throttled' | 'window' | 'failed' | 'blocked' | 'coalesced' };

export type StepOutcome = 'confirmed' | 'denied' | 'dropped';

export type CanWalk = (from: Position, direction: number) => Position | undefined;

const assumeWalkable: CanWalk = (from, direction) => {
  const [dx, dy] = OFFSETS[direction & 7] ?? [0, 0];
  return { x: from.x + dx, y: from.y + dy, z: from.z };
};

export class Walker {
  /** Where the character is on screen: ahead of the server while steps are unconfirmed. */
  x = 0;
  y = 0;
  z = 0;
  direction = 0;
  running = false;
  /** Riding: the server has put a mount on the character. A rider's steps take half as long. */
  mounted = false;
  /** In the air, as a gargoyle may be: as fast as a rider. */
  flying = false;
  /** What the server last said of the character's speed (0xBF 0x26): see `SpeedMode`. */
  speedMode: number = SpeedMode.normal;
  /** The last position the server confirmed. */
  confirmed: Position = { x: 0, y: 0, z: 0 };

  walkSequence = 0;
  /** True from a confirmation that matched no step until the server sends our position. */
  walkingFailed = false;
  readonly stats = { requests: 0, confirmed: 0, denied: 0, resyncs: 0 };

  private queue: QueuedStep[] = [];
  private stepInfos: StepInfo[] = [];
  /** How many of stepInfos have finished on screen but are not confirmed yet. */
  private currentWalkSequence = 0;
  private lastStepTime = 0;
  private lastStepRequestTime = 0;
  private unacceptedPackets = 0;
  private resyncRequested = false;
  /** The facing the server knows, which lags `direction` when turns are coalesced. */
  private serverDirection = 0;
  private timer: unknown;
  /** True from `stop` until the server places us again: nothing more is sent, and no step waits. */
  private stopped = false;
  private readonly outcomes = new Map<number, (outcome: StepOutcome) => void>();
  private readonly changeListeners = new Set<() => void>();

  private readonly clock: Clock;
  private readonly send: (packet: Buffer) => void;
  private readonly canWalk: CanWalk;

  constructor(clock: Clock, send: (packet: Buffer) => void, canWalk: CanWalk = assumeWalkable) {
    this.clock = clock;
    this.send = send;
    this.canWalk = canWalk;
  }

  /** Steps sent and not yet both confirmed and finished. */
  get unconfirmedSteps(): number {
    return this.stepInfos.length;
  }

  /** Milliseconds until the pacing allows another request. */
  get requestDelay(): number {
    return Math.max(0, this.lastStepRequestTime - this.clock.now());
  }

  /**
   * The facing the next request starts from: that of the last request sent,
   * played out on screen or not. A request in another direction only turns.
   */
  get requestFacing(): number {
    const last = this.queue[this.queue.length - 1];
    return last ? last.direction : this.serverDirection;
  }

  /** Whether a run may be asked for: not where the server keeps the character to a walk. */
  get mayRun(): boolean {
    return this.speedMode !== SpeedMode.walk && this.speedMode !== SpeedMode.walkFast;
  }

  /**
   * How long a step takes now, walking or running: half as long for a rider,
   * for one in the air and for one the server lets move as a rider does, and
   * a walk's time for a run where running is not allowed.
   */
  stepDelay(run: boolean): number {
    const fast =
      this.mounted ||
      this.flying ||
      this.speedMode === SpeedMode.mount ||
      this.speedMode === SpeedMode.walkFast;
    if (run && this.mayRun) return fast ? RUN_MOUNTED_DELAY_MS : RUN_DELAY_MS;
    return fast ? WALK_MOUNTED_DELAY_MS : WALK_DELAY_MS;
  }

  /** PlayerMobile.Walk: send one walk, run or turn request if the client is allowed to right now. */
  request(direction: number, run: boolean): RequestResult {
    // Kept to a walk, a client does not ask to run.
    const running = run && this.mayRun;
    const now = this.clock.now();
    if (this.walkingFailed) return { sent: false, reason: 'failed' };
    if (this.lastStepRequestTime > now) return { sent: false, reason: 'throttled' };
    if (this.stepInfos.length >= MAX_STEP_COUNT) return { sent: false, reason: 'window' };

    const facing = direction & 7;
    const last = this.queue[this.queue.length - 1];
    let position: Position = last ?? { x: this.x, y: this.y, z: this.z };
    const oldDirection = this.requestFacing;

    let walkTime = TURN_DELAY_MS;
    let turning = true;
    if ((oldDirection & 7) === facing) {
      const target = this.canWalk(position, facing);
      if (!target) return { sent: false, reason: 'blocked' };
      position = target;
      walkTime = this.stepDelay(running);
      turning = false;
    }

    // With the server falling behind, turn-only requests are shown locally and not sent.
    if (turning && this.unacceptedPackets >= 3) {
      this.direction = facing;
      this.lastStepRequestTime = now + walkTime;
      return { sent: false, reason: 'coalesced' };
    }

    if (this.queue.length === 0) this.lastStepTime = now;
    const sequence = this.walkSequence;
    this.stepInfos.push({ sequence, accepted: false, ...position });
    this.queue.push({ ...position, direction: facing, run: running, delay: walkTime });

    this.send(walkRequest(facing, sequence, running));
    this.stats.requests++;
    this.serverDirection = facing;
    this.walkSequence = sequence === 0xff ? 1 : sequence + 1;
    this.unacceptedPackets++;
    this.lastStepRequestTime = now + walkTime;
    this.processSteps();
    return { sent: true, sequence };
  }

  /**
   * Sends a request as soon as the pacing allows and resolves when the server
   * answers it: confirmed, denied, or dropped because another step's denial or
   * a resync discarded it. Once stopped (the connection gone), every step is
   * dropped at once: there is nobody to answer it.
   */
  async step(direction: number, run = false): Promise<StepOutcome> {
    for (;;) {
      if (this.stopped) return 'dropped';
      const result = this.request(direction, run);
      if (result.sent) {
        return new Promise((resolve) => this.outcomes.set(result.sequence, resolve));
      }
      if (result.reason === 'blocked') return 'denied';
      if (result.reason === 'coalesced') return 'confirmed';
      if (result.reason === 'throttled') {
        await new Promise<void>((resolve) => this.clock.setTimer(resolve, this.requestDelay));
      } else {
        await this.nextChange();
      }
    }
  }

  /** WalkerManager.ConfirmWalk, for packet 0x22. */
  confirm(sequence: number): void {
    if (this.unacceptedPackets !== 0) this.unacceptedPackets--;

    const index = this.stepInfos.findIndex((step) => step.sequence === sequence);
    const step = this.stepInfos[index];
    let badStep = step === undefined;

    if (step) {
      if (index >= this.currentWalkSequence) {
        // Still playing out on screen; ProcessSteps removes it when it finishes.
        step.accepted = true;
        this.confirmed = { x: step.x, y: step.y, z: step.z };
      } else if (index === 0) {
        this.confirmed = { x: step.x, y: step.y, z: step.z };
        this.stepInfos.shift();
        this.currentWalkSequence--;
      } else {
        badStep = true;
      }
    }

    if (badStep) {
      if (!this.resyncRequested) {
        this.send(resyncRequest());
        this.resyncRequested = true;
        this.stats.resyncs++;
      }
      this.walkingFailed = true;
      this.stepInfos = [];
      this.currentWalkSequence = 0;
      this.settleAll('dropped');
    } else {
      this.stats.confirmed++;
      this.settle(sequence, 'confirmed');
    }
    this.changed();
  }

  /** WalkerManager.DenyWalk, for packet 0x21: drop everything and stand where the server says. */
  deny(sequence: number, position: Position, direction: number): void {
    this.stats.denied++;
    this.settle(sequence, 'denied');
    this.reset();
    this.place(position, direction);
    this.changed();
  }

  /** Packet 0x20: the server placed us. The client restarts its walking state the same way as a denial. */
  serverUpdate(position: Position, direction: number): void {
    this.reset();
    this.place(position, direction);
    this.changed();
  }

  /**
   * A ship moved with us aboard (packet 0xF6): we are carried so far, and
   * every step under way with us. Nothing is started again, as it is when
   * the server places us: steps sent keep their numbers and their answers.
   */
  carry(dx: number, dy: number, z: number): void {
    const places: Position[] = [this, this.confirmed, ...this.queue, ...this.stepInfos];
    for (const place of places) {
      place.x += dx;
      place.y += dy;
      place.z = z;
    }
    this.changed();
  }

  /** Stops timers and abandons anything pending, the steps still waiting their turn to be sent among them. */
  stop(): void {
    this.stopped = true;
    this.reset();
    this.changed();
  }

  private place(position: Position, direction: number): void {
    this.x = position.x;
    this.y = position.y;
    this.z = position.z;
    this.confirmed = { ...position };
    this.stopped = false;
    this.direction = direction & 7;
    this.serverDirection = direction & 7;
  }

  /** ClearSteps plus WalkerManager.Reset. */
  private reset(): void {
    this.queue = [];
    this.stepInfos = [];
    this.unacceptedPackets = 0;
    this.walkSequence = 0;
    this.currentWalkSequence = 0;
    this.walkingFailed = false;
    this.resyncRequested = false;
    this.lastStepRequestTime = 0;
    if (this.timer !== undefined) this.clock.clearTimer(this.timer);
    this.timer = undefined;
    this.settleAll('dropped');
  }

  /** Mobile.ProcessSteps: play queued steps out, each taking its step delay; turns are instant. */
  private processSteps(): void {
    if (this.timer !== undefined) this.clock.clearTimer(this.timer);
    this.timer = undefined;

    for (;;) {
      const step = this.queue[0];
      if (!step) return;
      const now = this.clock.now();
      const moves = this.x !== step.x || this.y !== step.y;

      if (moves) {
        const remaining = step.delay - (now - this.lastStepTime);
        if (remaining > 0) {
          this.timer = this.clock.setTimer(() => this.processSteps(), remaining);
          return;
        }
      }

      if (this.stepInfos[this.currentWalkSequence]?.accepted) {
        this.stepInfos.splice(this.currentWalkSequence, 1);
      } else {
        this.currentWalkSequence++;
      }
      this.x = step.x;
      this.y = step.y;
      this.z = step.z;
      this.direction = step.direction;
      this.running = step.run;
      this.queue.shift();
      if (moves) this.lastStepTime = now;
      this.changed();
    }
  }

  private settle(sequence: number, outcome: StepOutcome): void {
    const resolve = this.outcomes.get(sequence);
    this.outcomes.delete(sequence);
    resolve?.(outcome);
  }

  private settleAll(outcome: StepOutcome): void {
    const pending = [...this.outcomes.values()];
    this.outcomes.clear();
    for (const resolve of pending) resolve(outcome);
  }

  private nextChange(): Promise<void> {
    return new Promise((resolve) => {
      const listener = (): void => {
        this.changeListeners.delete(listener);
        resolve();
      };
      this.changeListeners.add(listener);
    });
  }

  private changed(): void {
    for (const listener of [...this.changeListeners]) listener();
  }
}
