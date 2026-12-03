import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';

/**
 * Parties: members see each other's mana and stamina, and players of
 * opposing factions are not in one party.
 */

function party(sub: number, ...rest: number[]): Buffer {
  const body = [0x00, 0x06, sub, ...rest];
  return Buffer.from([0xbf, (body.length + 3) >> 8, (body.length + 3) & 0xff, ...body]);
}
const u32 = (n: number): number[] => [
  (n >>> 24) & 0xff,
  (n >>> 16) & 0xff,
  (n >>> 8) & 0xff,
  n & 0xff,
];

async function gathering() {
  const s = scene();
  await s.scripts.load(null);
  const leader = s.person(1, 'Leader', 30, 30);
  const friend = s.person(2, 'Friend', 31, 30);
  const send = (who: Mobile, packet: Buffer): boolean => s.scripts.packet(who, packet[0]!, packet);
  const join = (): void => {
    send(leader, party(0x01));
    s.pick(leader, friend);
    send(friend, party(0x08, ...u32(leader.serial)));
  };
  return { s, leader, friend, send, join };
}

describe('parties: one another’s bars', () => {
  test('a newcomer’s bar is sent whole to the others; mana and stamina as they change, a share of 25', async () => {
    const { s, leader, friend, join } = await gathering();
    join();
    const whole = s.packets(leader, 0x2d).at(-1);
    assert.ok(whole, 'the leader is sent the newcomer’s bar');
    assert.equal(whole.readUInt32BE(1), friend.serial);
    assert.deepEqual(
      [5, 9, 13].map((at) => whole.readUInt16BE(at)),
      [25, 25, 25],
      'each out of 25',
    );
    // The friend spends half their mana; the leader is told within a second.
    const being = s.scripts.being(friend);
    being.setMana(Math.trunc(friend.manaMax / 2));
    being.setStam(0);
    s.clock.advance(1100);
    const mana = s.packets(leader, 0xa2).at(-1);
    assert.ok(mana, 'mana told');
    assert.equal(mana.readUInt32BE(1), friend.serial);
    assert.deepEqual([mana.readUInt16BE(5), mana.readUInt16BE(7)], [25, 12]);
    const stam = s.packets(leader, 0xa3).at(-1);
    assert.ok(stam, 'stamina told');
    assert.deepEqual([stam.readUInt16BE(5), stam.readUInt16BE(7)], [25, 0]);
    // Not told again while nothing changes (full, so nothing comes back of itself).
    being.setMana(friend.manaMax);
    being.setStam(friend.stamMax);
    s.clock.advance(1100);
    const told = s.packets(leader, 0xa2).length;
    s.clock.advance(3000);
    assert.equal(s.packets(leader, 0xa2).length, told);
  });

  test('asking for a member’s status sends their bar whole; not a stranger’s', async () => {
    const { s, leader, friend, send, join } = await gathering();
    const stranger = s.person(3, 'Stranger', 32, 30);
    const query = (serial: number): Buffer =>
      Buffer.from([0x34, 0xed, 0xed, 0xed, 0xed, 4, ...u32(serial)]);
    join();
    const before = s.packets(friend, 0x2d).length;
    assert.equal(send(friend, query(leader.serial)), false, 'the server answers the rest');
    s.clock.advance(100);
    assert.equal(s.packets(friend, 0x2d).length, before + 1);
    assert.equal(s.packets(friend, 0x2d).at(-1)!.readUInt32BE(1), leader.serial);
    send(friend, query(stranger.serial));
    s.clock.advance(100);
    assert.equal(s.packets(friend, 0x2d).length, before + 1, 'nothing of a stranger');
  });
});

describe('parties: factions', () => {
  test('a player of an opposing faction is not asked in; of the same faction, or none, they are', async () => {
    const { s, leader, friend, send } = await gathering();
    s.world.setScriptData('factions', `member:${leader.serial}`, { faction: 'minax' });
    s.world.setScriptData('factions', `member:${friend.serial}`, { faction: 'true' });
    send(leader, party(0x01));
    s.pick(leader, friend);
    assert.ok(
      s.clilocs(leader).includes(1008088),
      'You cannot have players from opposing factions in the same party!',
    );
    assert.ok(
      s.clilocs(friend).includes(1008093),
      'The party cannot have members from opposing factions.',
    );
    send(friend, party(0x08, ...u32(leader.serial)));
    assert.ok(!s.clilocs(friend).includes(1005445), 'not added');
    // Of one faction, they may.
    s.world.setScriptData('factions', `member:${friend.serial}`, { faction: 'minax' });
    send(leader, party(0x01));
    s.pick(leader, friend);
    send(friend, party(0x08, ...u32(leader.serial)));
    assert.ok(s.clilocs(friend).includes(1005445), 'You have been added to the party.');
  });

  test('one who joins an opposing faction after being asked is not let in by accepting', async () => {
    const { s, leader, friend, send } = await gathering();
    s.world.setScriptData('factions', `member:${leader.serial}`, { faction: 'minax' });
    send(leader, party(0x01));
    s.pick(leader, friend);
    s.world.setScriptData('factions', `member:${friend.serial}`, { faction: 'council' });
    send(friend, party(0x08, ...u32(leader.serial)));
    assert.ok(!s.clilocs(friend).includes(1005445), 'not added');
  });
});
