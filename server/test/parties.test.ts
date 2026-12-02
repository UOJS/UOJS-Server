import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';

/** 0xBF 6 and what follows, as the client sends it. */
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
const unicode = (text: string): number[] =>
  [...text].flatMap((c) => [0, c.charCodeAt(0)]).concat([0, 0]);

interface Parties {
  membersOf(who: Being): Being[];
  together(who: Being, other: number): boolean;
  mayLoot(looter: Being, owner: number): boolean;
}

async function gathering() {
  const s = scene();
  await s.scripts.load(null);
  const leader = s.person(1, 'Leader', 30, 30);
  const friend = s.person(2, 'Friend', 31, 30);
  const send = (who: Mobile, packet: Buffer): boolean => s.scripts.packet(who, 0xbf, packet);
  const parties = s.world.services.get('parties') as unknown as Parties;
  const partyPackets = (who: Mobile, sub: number): Buffer[] =>
    s.packets(who, 0xbf).filter((p) => p.readUInt16BE(3) === 6 && p[5] === sub);
  return { s, leader, friend, send, parties, partyPackets };
}

describe('parties', () => {
  test('a leader invites, the one asked accepts, and both are told who is in it; party chat reaches every member', async () => {
    const { s, leader, friend, send, parties, partyPackets } = await gathering();
    assert.equal(send(leader, party(0x01)), true);
    assert.equal(s.clilocs(leader).at(-1), 1005454, 'Who would you like to add to your party?');
    s.pick(leader, friend);
    assert.equal(partyPackets(friend, 0x07).length, 1, 'the invitation');
    send(friend, party(0x08, ...u32(leader.serial)));
    assert.equal(s.clilocs(friend).at(-1), 1005445, 'You have been added to the party.');
    const list = partyPackets(leader, 0x01).at(-1)!;
    assert.deepEqual(
      [list[6], list.readUInt32BE(7), list.readUInt32BE(11)],
      [2, leader.serial, friend.serial],
    );
    assert.ok(parties.together(s.scripts.being(leader), friend.serial));
    assert.equal(parties.membersOf(s.scripts.being(friend)).length, 2);
    send(friend, party(0x04, ...unicode('hello')));
    const said = partyPackets(leader, 0x04).at(-1)!;
    assert.equal(said.readUInt32BE(6), friend.serial);
    assert.equal(said.subarray(10, 20).swap16().toString('utf16le'), 'hello');
  });

  test('an invitation not answered in thirty seconds is declined; a member who logs out leaves, which ends a party of two', async () => {
    const { s, leader, friend, send, parties } = await gathering();
    send(leader, party(0x01));
    s.pick(leader, friend);
    s.clock.advance(31_000);
    assert.ok(
      s.clilocs(friend).includes(1008092),
      'You notify them that you do not wish to join the party.',
    );
    send(friend, party(0x08, ...u32(leader.serial)));
    assert.equal(s.clilocs(friend).at(-1), 3000222, 'No one has invited you to be in a party.');
    send(leader, party(0x01));
    s.pick(leader, friend);
    send(friend, party(0x08, ...u32(leader.serial)));
    // The friend lets the party loot their corpse.
    send(friend, party(0x06, 1));
    assert.ok(parties.mayLoot(s.scripts.being(leader), friend.serial));
    send(friend, party(0x02, ...u32(friend.serial)));
    assert.ok(s.clilocs(leader).includes(1005449), 'Your party has disbanded.');
    assert.equal(parties.together(s.scripts.being(leader), friend.serial), false);
  });

  test("a creature's fame is shared among the party", async () => {
    const { s, leader, friend, send } = await gathering();
    send(leader, party(0x01));
    s.pick(leader, friend);
    send(friend, party(0x08, ...u32(leader.serial)));
    const fame = s.world.services.get('fame') as unknown as { fameOf(who: Being): number };
    const before = [fame.fameOf(s.scripts.being(leader)), fame.fameOf(s.scripts.being(friend))];
    s.world.content = {
      ...s.world.content,
      creatures: {
        ...s.world.content.creatures,
        skeleton: { ...s.world.content.creatures['skeleton']!, fame: 2000, karma: -2000 },
      },
    };
    const victim = s.npcs.spawn('skeleton', { map: 0, x: 32, y: 30, z: 0 }, 0)!;
    s.combat.kill(victim, leader);
    const after = [fame.fameOf(s.scripts.being(leader)), fame.fameOf(s.scripts.being(friend))];
    assert.ok(after[1]! > before[1]!, 'the friend gains fame from the kill');
    assert.equal(after[0]! - before[0]!, after[1]! - before[1]!, 'as much as the leader');
  });

  test('one asked into a party who starts a party of their own has declined the first', async () => {
    const { s, leader, friend, send, parties, partyPackets } = await gathering();
    const third = s.person(3, 'Third', 32, 30);
    send(leader, party(0x01));
    s.pick(leader, friend);
    assert.equal(partyPackets(friend, 0x07).length, 1, 'asked');
    // Asked, and not yet answered, the friend asks a third into a party of their own.
    send(friend, party(0x01));
    s.pick(friend, third);
    assert.ok(
      s.clilocs(leader).includes(1008091),
      '~1_val~ has declined your invitation to join the party.',
    );
    send(third, party(0x08, ...u32(friend.serial)));
    assert.ok(parties.together(s.scripts.being(friend), third.serial));
    assert.equal(parties.together(s.scripts.being(leader), friend.serial), false);
    // The first invitation is no more: accepting it now is accepting nothing, and the friend stays where they are.
    send(friend, party(0x08, ...u32(leader.serial)));
    assert.equal(s.clilocs(friend).at(-1), 3000222, 'No one has invited you to be in a party.');
    assert.equal(parties.membersOf(s.scripts.being(friend)).length, 2);
    assert.equal(parties.membersOf(s.scripts.being(leader)).length, 1);
  });
});
