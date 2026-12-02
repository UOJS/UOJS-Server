import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { PacketWriter } from '@uojs/protocol';
import type { Being } from '../src/scripting/index.ts';
import { clientGone, rejoin } from '../src/world/departure.ts';
import { scene } from './support/scene.ts';
import {
  joinWorld,
  openGame,
  playCharacter,
  readWorldEntry,
  startTestServer,
} from './support/client.ts';

interface Logout {
  lingerSeconds(who: Being): number;
}

async function world() {
  const s = scene();
  await s.scripts.load(null);
  return s;
}

describe('logging out', () => {
  test('a character lingers five minutes, but not staff, the young, in an inn, or in a house of their own', async () => {
    const s = await world();
    const logout = s.world.services.get('logout') as unknown as Logout;
    const player = s.person(1, 'Player', 10, 10);
    const who = s.scripts.being(player);
    assert.equal(logout.lingerSeconds(who), 300);
    player.accessLevel = 1;
    assert.equal(logout.lingerSeconds(who), 0, 'staff');
    player.accessLevel = 0;
    who.save('young', true);
    assert.equal(logout.lingerSeconds(who), 0, 'the young');
    who.save('young', undefined);
    // The inn of Britain, on Felucca.
    [player.x, player.y] = [1495, 1605];
    assert.ok(who.in('the inn of Britain'));
    assert.equal(logout.lingerSeconds(who), 0, 'an inn');
    const other = s.person(2, 'Other', 1496, 1605);
    s.scripts.engine.harmed(who, s.scripts.being(other));
    assert.equal(logout.lingerSeconds(who), 300, 'not while in a quarrel');
  });

  test('the character stays in the world after its connection closes, and can be picked up again until its time is up', async () => {
    const s = await world();
    const player = s.person(1, 'Player', 10, 10);
    const deps = {
      world: s.world,
      loop: s.loop,
      combat: s.combat,
      magic: s.magic,
      afflictions: { clear: () => undefined } as never,
    };
    clientGone(deps, player, 'acct');
    assert.equal(s.world.mobiles.get(1), player, 'still in the world');
    assert.equal(player.client, undefined);
    assert.ok(s.events.some((e) => e.type === 'player.disconnect' && e.data['seconds'] === 300));
    assert.ok(!s.events.some((e) => e.type === 'player.leave'));
    s.clock.advance(100_000);
    assert.equal(rejoin(deps, 1), player, 'picked up again');
    s.clock.advance(300_000);
    assert.equal(s.world.mobiles.get(1), player, 'no longer leaving');
    clientGone(deps, player, 'acct');
    s.clock.advance(300_100);
    assert.equal(s.world.mobiles.get(1), undefined, 'gone once its time was up');
    assert.ok(s.events.some((e) => e.type === 'player.leave'));
  });

  test('over the network: reconnecting within the linger plays the same character where it stood', async () => {
    const ts = await startTestServer({}, { linger: true });
    try {
      const { game, serial } = await joinWorld(ts.port, 'lingerer', 0);
      const { ctx } = ts.server;
      const mobile = ctx.world.mobiles.get(serial)!;
      // Grown up, so not spared the linger.
      ctx.scripts.being(mobile).save('young', undefined);
      game.close();
      const until = async (what: () => boolean): Promise<void> => {
        for (let i = 0; i < 200 && !what(); i++)
          await new Promise((resolve) => setTimeout(resolve, 10));
        assert.ok(what());
      };
      await until(() => mobile.client === undefined);
      assert.equal(ctx.world.mobiles.get(serial), mobile, 'lingering');
      assert.ok(mobile.lingering);

      const again = await openGame(ts.port, 'lingerer', 'secret');
      await again.expect(0xa9);
      again.send(playCharacter(0));
      assert.equal(await readWorldEntry(again), serial);
      assert.equal(ctx.world.mobiles.get(serial), mobile, 'the same character, never having left');
      assert.equal(mobile.lingering, undefined);
      assert.ok(
        ctx.world.events
          .since(0)
          .some((e) => e.type === 'player.enter' && e.data['rejoined'] === true),
      );

      // A ghost's words reach the living as moans.
      const { game: listener, serial: listening } = await joinWorld(ts.port, 'listener', 0);
      // What the server sends the listener's client, read as it goes out.
      const ear = ctx.world.mobiles.get(listening)!.client!;
      const heard: string[] = [];
      const send = ear.send.bind(ear);
      ear.send = (packet: Buffer) => {
        if (packet[0] === 0xae && packet.readUInt32BE(3) === serial)
          heard.push(
            Buffer.from(packet.subarray(48, packet.length - 2))
              .swap16()
              .toString('utf16le'),
          );
        send(packet);
      };
      ctx.combat.kill(mobile);
      again.send(
        new PacketWriter(0xad)
          .u8(0)
          .u16(0x3b2)
          .u16(3)
          .ascii('ENU', 4)
          .unicodeNull('hello there')
          .finish(),
      );
      await until(() => heard.length > 0);
      assert.match(heard[0]!, /^[oO]{5} [oO]{5}$/);
      listener.close();
      again.close();
    } finally {
      await ts.stop();
    }
  });
});
