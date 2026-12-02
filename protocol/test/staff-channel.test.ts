import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STAFF_MAX_AGE_MS, StaffAssembler, staffFrames } from '../src/staff-channel.ts';

/** What follows the subcommand in a frame. */
const body = (frame: Buffer): Buffer => frame.subarray(5);
/** A first part of a message that says more is to come. */
const unfinished = (id: number): Buffer => Buffer.from([1, 0, 0, 0, id, 0, 0x7b]);

test('a message never finished is forgotten in time, and does not keep new ones out', () => {
  let now = 1000;
  const assembler = new StaffAssembler(1000, 2, 5000, () => now);
  assembler.add(unfinished(1));
  now += 3000;
  assembler.add(unfinished(2));
  assert.equal(assembler.pending, 2);
  assert.throws(() => assembler.add(unfinished(3)), /too many/);

  // The first has had nothing for five seconds; the second for two.
  now += 2000;
  assert.equal(assembler.add(unfinished(3)), undefined);
  assert.equal(assembler.pending, 2);
  assert.throws(() => assembler.add(unfinished(4)), /too many/);

  // A whole message of one part needs no place for longer than its reading.
  now += 5000;
  const [only] = staffFrames(9, { op: 'hello' });
  assert.deepEqual(assembler.add(body(only as Buffer)), { id: 9, message: { op: 'hello' } });
  assert.equal(assembler.pending, 0);
});

test('a message whose parts keep coming is not forgotten, however long it takes', () => {
  let now = 0;
  const assembler = new StaffAssembler(1000, 2, 5000, () => now);
  const text = Buffer.from(JSON.stringify({ op: 'you' }), 'utf8');
  const part = (bytes: Buffer, last: boolean): Buffer =>
    Buffer.concat([Buffer.from([1, 0, 0, 0, 7, last ? 1 : 0]), bytes]);
  for (let i = 0; i < text.length - 1; i++) {
    assert.equal(assembler.add(part(text.subarray(i, i + 1), false)), undefined);
    now += 4000;
  }
  assert.deepEqual(assembler.add(part(text.subarray(text.length - 1), true)), {
    id: 7,
    message: { op: 'you' },
  });
});

test('a stale message that begins again starts from nothing', () => {
  let now = 0;
  const assembler = new StaffAssembler(1000, 2, 5000, () => now);
  assembler.add(Buffer.concat([Buffer.from([1, 0, 0, 0, 5, 0]), Buffer.from('garbage')]));
  now += 5000;
  const [only] = staffFrames(5, { op: 'target' });
  assert.deepEqual(assembler.add(body(only as Buffer)), { id: 5, message: { op: 'target' } });
});

test('by default an unfinished message is kept half a minute', () => {
  assert.equal(STAFF_MAX_AGE_MS, 30_000);
  const assembler = new StaffAssembler();
  assembler.add(unfinished(1));
  assert.equal(assembler.pending, 1);
});
