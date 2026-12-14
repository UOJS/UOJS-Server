import assert from 'node:assert/strict';
import { once } from 'node:events';
import { connect, createServer, type Socket } from 'node:net';
import { describe, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { compress } from '@uojs/protocol';
import { Connection, type ServerContext } from '../src/network/connection.ts';
import { teleport } from '../src/network/handlers/movement.ts';
import { SharedPackets } from '../src/network/shared-packets.ts';
import { announceDeparture, announceUpdate } from '../src/world/presence.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';

/** Many people in one place: what they are told is made once for them all, and none of it is lost or told out of turn. */

/** A connection of the server's with a socket at its other end, and what has come there. */
async function line(): Promise<{
  conn: Connection;
  got: () => Buffer;
  writes: () => number;
  close: () => void;
}> {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const at = server.address() as { port: number };
  const far = connect(at.port, '127.0.0.1');
  const [near] = (await once(server, 'connection')) as [Socket];
  const came: Buffer[] = [];
  far.on('data', (chunk: Buffer) => came.push(chunk));
  let writes = 0;
  const write = near.write.bind(near);
  near.write = ((...args: Parameters<typeof write>) => {
    writes++;
    return write(...args);
  }) as typeof near.write;
  const log = { info() {}, debug() {}, warn() {}, error() {} };
  const conn = new Connection(
    near,
    { log, sessions: new Map() } as unknown as ServerContext,
    () => undefined,
  );
  return {
    conn,
    got: () => Buffer.concat(came),
    writes: () => writes,
    close: () => {
      conn.close();
      far.destroy();
      server.close();
    },
  };
}
const packet = (n: number): Buffer => Buffer.from([n, n, n]);

describe('what many clients are sent alike', () => {
  test('goes to each in the order it was sent, and what may wait goes with what may not', async () => {
    const one = await line();
    one.conn.compression = true;
    one.conn.share(new SharedPackets(packet(1)), true);
    one.conn.share(new SharedPackets(packet(2), packet(3)), true);
    one.conn.send(packet(4));
    one.conn.share(new SharedPackets(packet(5)), true);
    await sleep(5);
    const whole = Buffer.concat([1, 2, 3, 4, 5].map((n) => compress(packet(n))));
    for (let i = 0; i < 100 && one.got().length < whole.length; i++) await sleep(5);
    assert.deepEqual(one.got(), whole);
    assert.equal(one.writes(), 1, 'all of it in one write');
    one.close();
  });

  test('what may wait goes by itself when nothing follows, and at once when the connection closes', async () => {
    const one = await line();
    one.conn.compression = true;
    one.conn.share(new SharedPackets(packet(1)), true);
    for (let i = 0; i < 100 && one.got().length === 0; i++) await sleep(5);
    assert.deepEqual(one.got(), compress(packet(1)));
    one.conn.share(new SharedPackets(packet(2)), true);
    one.conn.closeAfterSend();
    const whole = Buffer.concat([compress(packet(1)), compress(packet(2))]);
    for (let i = 0; i < 100 && one.got().length < whole.length; i++) await sleep(5);
    assert.deepEqual(one.got(), whole);
    one.close();
  });

  test('is as it was made where the connection does not compress, and is seen by whoever watches what is sent', async () => {
    const one = await line();
    one.conn.share(new SharedPackets(packet(1), packet(2)), true);
    for (let i = 0; i < 100 && one.got().length < 6; i++) await sleep(5);
    assert.deepEqual(one.got(), Buffer.concat([packet(1), packet(2)]));
    one.conn.compression = true;
    const watched: number[] = [];
    (one.conn as { send: (sent: Buffer) => void }).send = (sent) => void watched.push(sent[0]!);
    one.conn.share(new SharedPackets(packet(3), packet(4)), true);
    assert.deepEqual(watched, [3, 4]);
    one.close();
  });
});

/** Keeps what a mobile's client is sent from now on. */
function heard(mobile: Mobile): Buffer[] {
  const packets: Buffer[] = [];
  mobile.client = { version: undefined, send: (sent) => void packets.push(sent) };
  return packets;
}

describe('a crowd', () => {
  test('is told of a step in each one’s own colours', async () => {
    const s = await scene();
    s.world.setEra('ej', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const walker = s.person(1, 'Walker', 40, 40);
    const watchers = Array.from({ length: 30 }, (_, i) => s.person(i + 2, `Watcher ${i}`, 41, 41));
    const struck = watchers[3]!;
    // Whoever the walker attacked sees them grey, and nobody else does.
    struck.aggressors.set(walker.serial, {
      at: s.loop.now(),
      criminal: false,
      canReport: false,
      name: walker.name,
      player: true,
    });
    const sent = watchers.map(heard);
    announceUpdate(s.world, walker);
    for (const [i, one] of watchers.entries()) {
      const told = sent[i]!.filter((packet) => packet[0] === 0x77);
      assert.equal(told.length, 1);
      assert.equal(told[0]!.readUInt32BE(1), walker.serial);
      assert.equal(told[0]![16], one === struck ? 3 : 1, one.name);
      assert.equal(s.world.law.notoriety(one, walker), told[0]![16]);
    }
  });

  test('that arrives all at once is shown whole to everyone, but for those who have gone again', async () => {
    const s = await scene();
    s.world.setEra('ej', { by: 'a test', backup: null });
    const people = Array.from({ length: 60 }, (_, i) =>
      s.person(i + 1, `One ${i}`, 400 + i * 40, 400),
    );
    const sent = new Map(people.map((one) => [one, heard(one)]));
    for (const [i, one] of people.entries())
      teleport(s.world, one, { x: 40 + (i % 8), y: 40 + (i >> 3), z: 0 });
    const shown = (one: (typeof people)[number]): Set<number> =>
      new Set(
        sent
          .get(one)!
          .filter((packet) => packet[0] === 0x78)
          .map((told) => told.readUInt32BE(3)),
      );
    const before = people.reduce((sum, one) => sum + shown(one).size, 0);
    assert.ok(before < 60 * 59, 'not all of it in the one turn');
    // One leaves before the rest have been shown them.
    const gone = people[59]!;
    const knew = people.filter((one) => shown(one).has(gone.serial));
    announceDeparture(s.world, gone);
    s.world.relocate(gone, { x: 3000, y: 400, z: 0 });
    // One of them turns: only those who have been shown them are told of it.
    const turning = people[58]!;
    announceUpdate(s.world, turning);
    const told = (one: Mobile): boolean =>
      sent.get(one)!.some((sent) => sent[0] === 0x77 && sent.readUInt32BE(1) === turning.serial);
    for (const one of people)
      if (one !== gone && one !== turning)
        assert.equal(told(one), shown(one).has(turning.serial), one.name);
    const left = people.filter((one) => one !== gone);
    for (let i = 0; i < 200 && left.some((one) => shown(one).size < left.length); i++)
      await sleep(10);
    for (const one of people) {
      if (one === gone) continue;
      const seen = shown(one);
      for (const other of people)
        if (other !== one && other !== gone) assert.ok(seen.has(other.serial), other.name);
      assert.equal(seen.has(gone.serial), knew.includes(one), 'the one who has gone');
    }
  });

  test('sees someone’s new name at once', async () => {
    const s = await scene();
    s.world.setEra('ej', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const [one, other] = [s.person(1, 'Before', 40, 40), s.person(2, 'Other', 41, 40)];
    const revision = (): number => {
      const sent = heard(other);
      s.scripts.being(one).showTo(s.scripts.being(other));
      const told = sent.find(
        (packet) => packet[0] === 0xdc && packet.readUInt32BE(1) === one.serial,
      );
      return told!.readUInt32BE(5);
    };
    const first = revision();
    assert.equal(revision(), first);
    one.name = 'After';
    const renamed = revision();
    assert.notEqual(renamed, first);
    // What changes without a word, while its revision is remembered, is told once that time is up.
    assert.equal(revision(), renamed);
    const describe = s.world.describe!;
    const third = s.person(3, 'Third', 42, 40);
    const before = heard(other);
    for (let i = 0; i < 2; i++) s.scripts.being(third).showTo(s.scripts.being(other));
    const said = before.filter(
      (packet) => packet[0] === 0xdc && packet.readUInt32BE(1) === third.serial,
    );
    assert.equal(said.length, 2);
    const sent = heard(other);
    const about = (): Buffer | undefined =>
      sent.find((packet) => packet[0] === 0xdc && packet.readUInt32BE(1) === third.serial);
    s.world.describe = { ...describe, mobile: () => [{ cliloc: 1042971, args: 'changed' }] };
    for (let i = 0; i < 200 && !about(); i++) await sleep(20);
    assert.ok(about(), 'told of it');
    assert.notEqual(about()!.readUInt32BE(5), said[0]!.readUInt32BE(5));
    // And one whose tooltip cannot be worked out is shown all the same.
    s.world.describe = {
      ...describe,
      mobile: () => {
        throw new Error('no words for it');
      },
    };
    one.name = 'Again';
    const seen = heard(other);
    s.scripts.being(one).showTo(s.scripts.being(other));
    assert.equal(seen.filter((packet) => packet[0] === 0x78).length, 1);
  });
});
