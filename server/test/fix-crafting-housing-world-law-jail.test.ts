import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { scene } from './support/scene.ts';

/**
 * A player released from jail while logged out is owed the release: let out
 * to where they were taken from as they next come into the game, after a
 * restart too, and the owed release is shown to staff until then.
 */

/** Felucca as large as the game's, so the jail (at 5271, 1159) is on it. */
const BRITANNIA = [{ id: 0, name: 'Felucca', fileIndex: 0, width: 7168, height: 4096 }] as const;

interface Jail {
  jail(who: unknown, by: string): string | undefined;
  release(serial: number, by: string): string | undefined;
  jailed(): Record<string, unknown>;
  owed(): Record<string, { name: string; by: string; from: { x: number; y: number } }>;
}
const jailOf = (s: ReturnType<typeof scene>): Jail =>
  s.world.services.get('jail') as unknown as Jail;

const logOut = (s: ReturnType<typeof scene>, serial: number): void => {
  const mobile = s.world.mobiles.get(serial)!;
  s.world.remove(mobile);
  s.world.events.emit('player.leave', { serial, name: mobile.name });
};

describe('the jail: a release owed to one logged out', () => {
  test('released while logged out, they are let out as they next log in', async () => {
    const s = scene(BRITANNIA);
    await s.scripts.load(null);
    const who = s.person(1, 'Rogue', 30, 30);
    assert.equal(jailOf(s).jail(s.scripts.being(who), 'a test'), undefined);
    assert.deepEqual([who.x, who.y], [5275, 1163]);
    logOut(s, who.serial);
    assert.equal(jailOf(s).release(who.serial, 'Warden'), undefined);
    assert.deepEqual(Object.keys(jailOf(s).jailed()), [], 'no longer jailed');
    assert.equal(jailOf(s).owed()[who.serial]?.by, 'Warden', 'the release is owed');
    assert.ok(s.events.some((e) => e.type === 'jail.released' && e.data['owed'] === true));
    const back = s.enter(who.serial);
    assert.deepEqual([back.x, back.y], [30, 30], 'let out where they were taken from');
    assert.ok(s.told(back).includes('You have been released from jail.'));
    assert.deepEqual(Object.keys(jailOf(s).owed()), [], 'settled');
    assert.equal(s.world.forbidden?.('cast', back, 'Recall'), undefined, 'free to cast');
  });

  test('the release owed holds over a restart', async () => {
    const s = scene(BRITANNIA);
    await s.scripts.load(null);
    const who = s.person(1, 'Rogue', 40, 41);
    jailOf(s).jail(s.scripts.being(who), 'a test');
    logOut(s, who.serial);
    jailOf(s).release(who.serial, 'Warden');
    const again = s.restart();
    await again.scripts.load(null);
    assert.equal(jailOf(again).owed()[who.serial]?.name, 'Rogue', 'still owed after the restart');
    const back = again.enter(who.serial);
    assert.deepEqual([back.x, back.y], [40, 41]);
    assert.deepEqual(Object.keys(jailOf(again).owed()), []);
    // Settled once: logging out and in again is told nothing of it.
    logOut(again, back.serial);
    const later = again.enter(who.serial);
    assert.ok(!again.told(later).includes('You have been released from jail.'));
  });

  test('one jailed who is moved out of it, not by a step of their own, is taken back at once', async () => {
    const s = scene(BRITANNIA);
    await s.scripts.load(null);
    const who = s.person(1, 'Rogue', 30, 30);
    const being = s.scripts.being(who);
    jailOf(s).jail(being, 'a test');
    s.scripts.engine.teleport(being, { map: 0, x: 60, y: 60, z: 0 });
    s.clock.advance(100);
    assert.deepEqual([who.x, who.y], [5275, 1163], 'back in the jail');
    // Let go, they stay where they are put.
    jailOf(s).release(who.serial, 'Warden');
    s.scripts.engine.teleport(being, { map: 0, x: 60, y: 60, z: 0 });
    s.clock.advance(100);
    assert.deepEqual([who.x, who.y], [60, 60]);
  });

  test('staff are told the release waits for the login, and "[jail list" shows it', async () => {
    const s = scene(BRITANNIA);
    await s.scripts.load(null);
    const gm = s.person(1, 'Warden', 5, 5);
    gm.accessLevel = 2;
    const who = s.person(2, 'Rogue', 30, 30);
    s.scripts.command(gm, '[jail Rogue');
    logOut(s, who.serial);
    s.scripts.command(gm, '[jail release rogue');
    assert.ok(s.told(gm).some((line) => /let out of the jail as they next log in/.test(line)));
    s.scripts.command(gm, '[jail list');
    assert.ok(s.told(gm).includes('Nobody is jailed.'));
    assert.ok(
      s.told(gm).some((line) => /to be let out as they log in: Rogue \(by Warden\)/.test(line)),
    );
    // One in the game is let out at once, as before.
    const other = s.person(3, 'Cutpurse', 20, 20);
    s.scripts.command(gm, '[jail Cutpurse');
    s.scripts.command(gm, '[jail release cutpurse');
    assert.deepEqual([other.x, other.y], [20, 20]);
    assert.equal(jailOf(s).owed()[other.serial], undefined);
  });
});
