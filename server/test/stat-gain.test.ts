import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { statLocks } from '../src/network/outgoing/world.ts';
import { scene } from './support/scene.ts';

const MINING = 45;

describe('stat gain', () => {
  test('Mining exercised raises strength; at the stat cap a stat set to fall gives way; a stat held does not rise', async () => {
    const s = scene();
    await s.scripts.load(null);
    const miner = s.person(1, 'Miner', 30, 30);
    const being = s.scripts.being(miner);
    const gain = (): void => s.world.skillExercised?.(miner, MINING);
    const before = being.rawStats.str;
    for (let i = 0; i < 400; i++) {
      s.clock.advance(600);
      gain();
      await new Promise((resolve) => setImmediate(resolve));
    }
    assert.ok(being.rawStats.str > before, `strength rose from ${before} to ${being.rawStats.str}`);
    // At the cap, intelligence set to fall gives way.
    being.setRawStat('str', 60);
    being.setRawStat('dex', 65);
    being.setRawStat('int', 100);
    miner.record.props = { ...miner.record.props, statLocks: [0, 2, 1] };
    for (let i = 0; i < 400; i++) {
      s.clock.advance(600);
      gain();
      await new Promise((resolve) => setImmediate(resolve));
    }
    const raw = being.rawStats;
    assert.equal(raw.str + raw.dex + raw.int, 225, 'still at the cap');
    assert.ok(raw.str > 60 && raw.int < 100, 'strength took from intelligence');
    assert.equal(raw.dex, 65, 'dexterity, held, did not change');
  });

  test('the client sets a lock with 0xBF 0x1A, and the status bar says the stat cap', async () => {
    const s = scene();
    await s.scripts.load(null);
    const who = s.person(1, 'Who', 30, 30);
    s.scripts.being(who).setStatCap(240);
    assert.equal(s.scripts.being(who).statCap, 240);
    const status = s.packets(who, 0x11).at(-1)!;
    assert.equal(status.readUInt16BE(66), 240, 'the stat cap on the status bar');
    // Locks as the status window sets them, and as they are sent back at login.
    who.record.props = { ...who.record.props, statLocks: [1, 2, 0] };
    assert.deepEqual(s.scripts.being(who).statLocks, { str: 'down', dex: 'locked', int: 'up' });
    const locks = statLocks(who);
    assert.deepEqual(
      [locks[0], locks.readUInt16BE(3), locks[5], locks[11]],
      [0xbf, 0x19, 2, (1 << 4) | (2 << 2)],
    );
  });
});
