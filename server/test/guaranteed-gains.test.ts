import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { guaranteedWait } from '../scripts/game/skills/guaranteed-gains.ts';
import { checkSkill, guaranteedGainAt } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

const TACTICS = 27;
const SYSTEM = 'system:guaranteed-gains';

/** Moves the world's own clock on by some minutes for as long as `run` runs. */
function later<T>(minutes: number, run: () => T): T {
  const real = Date.now;
  const then = real() + minutes * 60_000;
  Date.now = () => then;
  try {
    return run();
  } finally {
    Date.now = real;
  }
}

/** A use at even odds whose roll for a gain never comes off by chance. */
const unluckyUse = (s: ReturnType<typeof scene>, p: Parameters<typeof checkSkill>[1]): void =>
  void withLuck(0.99, () => checkSkill(s.world, p, TACTICS, 0.5));

describe('guaranteed gains', () => {
  test('the waits: by the skill in steps of five and the total under 350, under 700, or more', () => {
    assert.equal(guaranteedWait(0, 0), 60);
    assert.equal(guaranteedWait(50.1, 349.9), 27 * 60);
    assert.equal(guaranteedWait(50.1, 350), 72 * 60);
    assert.equal(guaranteedWait(99.9, 700), 1620 * 60);
    assert.equal(guaranteedWait(100, 700), 1920 * 60);
    assert.equal(guaranteedWait(120, 720), 3060 * 60);
  });

  test('a skill rises once its wait is over, and the wait outlasts a restart', () => {
    let s = scene();
    s.world.setEra('aos', { by: 'a test', backup: null });
    let p = s.person(1, 'P', 30, 30, { [TACTICS]: 50 });

    // Never risen before: the first use that could teach does.
    unluckyUse(s, p);
    assert.equal(p.skills[TACTICS], 501);
    const at = guaranteedGainAt(p, TACTICS);
    assert.ok(at !== undefined);
    assert.ok(
      Math.abs(at - (Date.now() / 1000 + 27 * 60)) <= 2,
      'the wait after 50.1, with 50.1 in all',
    );

    // Before the wait is over, the roll is all there is.
    for (let i = 0; i < 20; i++) unluckyUse(s, p);
    later(26, () => unluckyUse(s, p));
    assert.equal(p.skills[TACTICS], 501);
    // Once it is over, the next use is certain to teach, and the wait begins again.
    later(28, () => unluckyUse(s, p));
    assert.equal(p.skills[TACTICS], 502);
    later(28, () => unluckyUse(s, p));
    assert.equal(p.skills[TACTICS], 502);

    // A restart: the time is kept with the character, by the world's clock.
    const kept = guaranteedGainAt(p, TACTICS);
    s = s.restart();
    p = s.enter(1);
    assert.equal(guaranteedGainAt(p, TACTICS), kept);
    later(28 + 26, () => unluckyUse(s, p));
    assert.equal(p.skills[TACTICS], 502);
    later(28 + 28, () => unluckyUse(s, p));
    assert.equal(p.skills[TACTICS], 503);
  });

  test('a time kept some other way is read as none', () => {
    const s = scene();
    s.world.setEra('aos', { by: 'a test', backup: null });
    const p = s.person(1, 'P', 30, 30, { [TACTICS]: 50 });
    // Milliseconds, and a word: neither is a time since 1970 in seconds.
    p.record.props = { ...p.record.props, guaranteedGains: { [TACTICS]: Date.now() + 60_000 } };
    unluckyUse(s, p);
    assert.equal(p.skills[TACTICS], 501);
    p.record.props = { ...p.record.props, guaranteedGains: { [TACTICS]: 'soon' } };
    unluckyUse(s, p);
    assert.equal(p.skills[TACTICS], 502);
  });

  test('off before Age of Shadows unless staff turn it on, and a setting from it on', () => {
    const s = scene();
    const p = s.person(1, 'P', 30, 30, { [TACTICS]: 50 });
    unluckyUse(s, p);
    assert.equal(p.skills[TACTICS], 500, 'pre-AOS keeps the classic pace');
    s.scripts.setSetting(SYSTEM, 'on', true);
    unluckyUse(s, p);
    assert.equal(p.skills[TACTICS], 501);

    s.scripts.setSetting(SYSTEM, 'on', undefined);
    s.world.setEra('aos', { by: 'a test', backup: null });
    const q = s.person(2, 'Q', 31, 30, { [TACTICS]: 50 });
    s.scripts.setSetting(SYSTEM, 'on', false);
    unluckyUse(s, q);
    assert.equal(q.skills[TACTICS], 500, 'turned off, as Siege had it');
    s.scripts.setSetting(SYSTEM, 'on', undefined);
    unluckyUse(s, q);
    assert.equal(q.skills[TACTICS], 501);
  });

  test('nothing certain for a skill with no room to rise, nor for one not set to rise', () => {
    const s = scene();
    s.world.setEra('aos', { by: 'a test', backup: null });
    // Every point spent and nothing set to fall.
    const full = s.person(1, 'Full', 30, 30, {
      [TACTICS]: 50,
      2: 100,
      3: 100,
      4: 100,
      5: 100,
      6: 100,
      7: 100,
      8: 50,
    });
    unluckyUse(s, full);
    assert.equal(full.skills[TACTICS], 500);
    assert.equal(guaranteedGainAt(full, TACTICS), undefined);
    // A skill not set to rise.
    const locked = s.person(2, 'Locked', 31, 30, { [TACTICS]: 50 });
    locked.skillLocks[TACTICS] = 2;
    unluckyUse(s, locked);
    assert.equal(locked.skills[TACTICS], 500);
  });
});
