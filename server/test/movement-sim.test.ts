import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Walker } from '@uojs/client';
import { ManualClock } from '@uojs/protocol';
import type { CharacterRecord } from '../src/world/mobile.ts';
import { attachMovement, resyncPlayer } from '../src/network/handlers/movement.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import { Mobile } from '../src/world/mobile.ts';
import { World } from '../src/world/world.ts';

/**
 * The client's walker (a port of ClassicUO's) wired to the server's real
 * movement code through a simulated connection, in simulated time. This is the
 * closest thing to a real client on a bad connection that runs unattended.
 */

const S = 4;
const FRAME_MS = 10;

function jitter(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    return state / 0x7fffffff;
  };
}

function simulate(
  latency: (time: number) => number,
  durationMs: number,
): { walker: Walker; mobile: Mobile } {
  const clock = new ManualClock();
  const world = new World(DEFAULT_MAPS);
  const record: CharacterRecord = {
    serial: 1,
    name: 'Sim',
    female: false,
    body: 400,
    hue: 0x83ea,
    map: 0,
    x: 1000,
    y: 1000,
    z: 0,
    direction: S,
    str: 10,
    dex: 10,
    int: 10,
  };
  const mobile = new Mobile(record);
  world.add(mobile);
  attachMovement(world, mobile, clock);

  // Each direction delivers in order, like TCP: a delayed packet holds back the ones behind it.
  const link = (deliver: (packet: Buffer) => void): ((packet: Buffer) => void) => {
    let lastDelivery = 0;
    return (packet) => {
      lastDelivery = Math.max(lastDelivery, clock.time + latency(clock.time));
      clock.setTimer(() => deliver(packet), lastDelivery - clock.time);
    };
  };

  const toServer = link((packet) => {
    if (packet.readUInt8(0) === 0x02) {
      mobile.pacer?.submit({ direction: packet.readUInt8(1), sequence: packet.readUInt8(2) });
    } else if (packet.readUInt8(0) === 0x22) {
      resyncPlayer(world, mobile);
    }
  });
  const walker = new Walker(clock, toServer);
  walker.serverUpdate({ x: mobile.x, y: mobile.y, z: mobile.z }, mobile.direction);

  mobile.client = {
    version: undefined,
    send: link((packet) => {
      const id = packet.readUInt8(0);
      if (id === 0x22) {
        walker.confirm(packet.readUInt8(1));
      } else if (id === 0x21) {
        const position = {
          x: packet.readUInt16BE(2),
          y: packet.readUInt16BE(4),
          z: packet.readInt8(7),
        };
        walker.deny(packet.readUInt8(1), position, packet.readUInt8(6));
      } else if (id === 0x20) {
        const position = {
          x: packet.readUInt16BE(11),
          y: packet.readUInt16BE(13),
          z: packet.readInt8(18),
        };
        walker.serverUpdate(position, packet.readUInt8(17));
      }
    }),
  };

  // The player holds "run south" down: every frame the client sends a step if it is allowed to.
  const frame = (): void => {
    if (clock.time >= durationMs) return;
    walker.request(S, true);
    clock.setTimer(frame, FRAME_MS);
  };
  frame();
  clock.run();
  return { walker, mobile };
}

const steady = (): ((time: number) => number) => {
  const random = jitter(11);
  return () => 30 + random() * 70;
};

/** A stall of `size` ms every three seconds, each longer than one step so a request always hits it. */
const spiky = (size: number): ((time: number) => number) => {
  const base = steady();
  return (time) => (time % 3000 >= 2500 && time % 3000 < 2750 ? size : base(time));
};

describe('ClassicUO-style walker against the server movement code', () => {
  for (const [name, latency] of [
    ['a jittery connection', steady()],
    ['500 ms lag spikes', spiky(500)],
    ['900 ms lag spikes', spiky(900)],
    ['1500 ms lag spikes', spiky(1500)],
  ] as const) {
    test(`running for 20 seconds on ${name}: no denials, no resyncs, positions agree`, () => {
      const { walker, mobile } = simulate(latency, 20_000);
      const { requests, confirmed, denied, resyncs } = walker.stats;
      assert.deepEqual({ denied, resyncs }, { denied: 0, resyncs: 0 });
      assert.equal(confirmed, requests);
      assert.ok(requests > 50, `only ${requests} steps were sent`);
      assert.deepEqual({ x: walker.x, y: walker.y }, { x: mobile.x, y: mobile.y });
      assert.deepEqual(walker.confirmed, { x: mobile.x, y: mobile.y, z: mobile.z });
      assert.equal(mobile.y, 1000 + requests);
    });
  }
});
