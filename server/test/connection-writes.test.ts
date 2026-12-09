import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Socket } from 'node:net';
import { Connection, type ServerContext } from '../src/network/connection.ts';

/** A socket that keeps what it is written, and how it was closed. */
function fakeSocket(drains = true): { socket: Socket; writes: Buffer[]; ended: string[] } {
  const writes: Buffer[] = [];
  const ended: string[] = [];
  const socket = {
    remoteAddress: '127.0.0.1',
    destroyed: false,
    setNoDelay: () => undefined,
    setTimeout: () => undefined,
    on: () => undefined,
    once: () => undefined,
    write: (bytes: Buffer) => void writes.push(Buffer.from(bytes)),
    end(finished?: () => void) {
      ended.push('end');
      // What was written has gone at once, unless the client is not reading.
      if (drains) finished?.();
    },
    destroy() {
      ended.push('destroy');
      this.destroyed = true;
    },
  };
  return { socket: socket as unknown as Socket, writes, ended };
}

const quiet = { info() {}, debug() {}, warn() {}, error() {} };
const ctx = { log: quiet } as unknown as ServerContext;
const turn = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

describe("a connection's packets, written a turn at a time", () => {
  test('what is sent in one turn goes to the socket in one write, in the order it was sent', async () => {
    const { socket, writes } = fakeSocket();
    const conn = new Connection(socket, ctx, () => undefined);
    conn.send(Buffer.from([1, 2]));
    conn.send(Buffer.from([3]));
    conn.send(Buffer.from([4, 5, 6]));
    assert.equal(writes.length, 0, 'nothing is written while the turn lasts');
    await turn();
    assert.deepEqual(
      writes.map((bytes) => [...bytes]),
      [[1, 2, 3, 4, 5, 6]],
    );
    // The next turn's packets are a write of their own, and a turn with none writes nothing.
    conn.send(Buffer.from([7]));
    await turn();
    await turn();
    assert.deepEqual(
      writes.map((bytes) => [...bytes]),
      [[1, 2, 3, 4, 5, 6], [7]],
    );
  });

  test('two connections sent to in one turn are each written once', async () => {
    const one = fakeSocket();
    const two = fakeSocket();
    const first = new Connection(one.socket, ctx, () => undefined);
    const second = new Connection(two.socket, ctx, () => undefined);
    const shared = Buffer.from([9, 9]);
    first.send(shared);
    second.send(shared);
    first.send(Buffer.from([1]));
    // A packet made once and sent to several is each one's own: changed afterwards, it goes as it was sent.
    shared[0] = 0;
    await turn();
    assert.deepEqual([...(one.writes[0] ?? [])], [9, 9, 1]);
    assert.deepEqual([...(two.writes[0] ?? [])], [9, 9]);
    assert.deepEqual([one.writes.length, two.writes.length], [1, 1]);
  });

  test('a connection that is closed is written what it was sent first, and nothing after', async () => {
    const ending = fakeSocket();
    const conn = new Connection(ending.socket, ctx, () => undefined);
    conn.send(Buffer.from([1]));
    conn.closeAfterSend();
    assert.deepEqual([ending.writes.map((bytes) => [...bytes]), ending.ended], [[[1]], ['end']]);
    conn.send(Buffer.from([2]));
    await turn();
    assert.equal(ending.writes.length, 1, 'nothing is sent to a closed connection');

    const closing = fakeSocket();
    const other = new Connection(closing.socket, ctx, () => undefined);
    other.send(Buffer.from([3]));
    other.send(Buffer.from([4]));
    other.close();
    assert.deepEqual(
      [closing.writes.map((bytes) => [...bytes]), closing.ended],
      [[[3, 4]], ['destroy']],
    );
    await turn();
    assert.equal(closing.writes.length, 1);
  });

  test('a connection ended from this side is let go of if the client never closes its own', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const ending = fakeSocket();
    const conn = new Connection(ending.socket, ctx, () => undefined);
    conn.closeAfterSend();
    t.mock.timers.tick(4_999);
    assert.deepEqual(ending.ended, ['end'], 'the client is given time to close');
    t.mock.timers.tick(1);
    assert.deepEqual(ending.ended, ['end', 'destroy']);

    // One that stops reading is given longer, for what is left to go, and then let go of.
    const stuck = fakeSocket(false);
    new Connection(stuck.socket, ctx, () => undefined).closeAfterSend();
    t.mock.timers.tick(29_999);
    assert.deepEqual(stuck.ended, ['end'], 'what is left is given time to go');
    t.mock.timers.tick(1);
    assert.deepEqual(stuck.ended, ['end', 'destroy']);
  });
});
