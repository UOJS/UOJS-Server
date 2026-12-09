import assert from 'node:assert/strict';
import { connect } from 'node:net';
import { test } from 'node:test';
import type { Connection } from '../src/network/connection.ts';
import { startTestServer } from './support/client.ts';

test('a connection ended a moment ago does not hold up the server going down', async (t) => {
  const ts = await startTestServer();
  // A client that keeps its side open after the server ends the connection.
  const socket = connect({ port: ts.port, host: '127.0.0.1', allowHalfOpen: true });
  let stopped = false;
  t.after(async () => {
    socket.destroy();
    if (!stopped) await ts.stop();
  });
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', () => resolve());
    socket.once('error', reject);
  });
  socket.on('error', () => undefined);
  const connections = (ts.server as unknown as { connections: Set<Connection> }).connections;
  const waited = performance.now();
  while (connections.size === 0) {
    assert.ok(performance.now() - waited < 3_000, 'the server takes the connection');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  // Ended as a bedroll or a kick ends it: it leaves the server's list of connections at once.
  for (const conn of [...connections]) conn.closeAfterSend();
  assert.equal(connections.size, 0);
  const started = performance.now();
  stopped = true;
  await ts.stop();
  assert.ok(performance.now() - started < 3_000, 'the server stops without waiting on the client');
});
