import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { PacketWriter } from '@uojs/protocol';
import { skillUpdate } from '../src/network/outgoing/combat.ts';
import { GumpLayout, showGump } from '../src/world/interaction.ts';
import {
  TestClient,
  accountLogin,
  bareSeed,
  createCharacter,
  gameLogin,
  loginForKey,
  moveRequest,
  openGame,
  playCharacter,
  readWorldEntry,
  seedPacket,
  startTestServer,
  type TestServer,
} from './support/client.ts';

// No client data here: this suite covers login and the world-entry sequence without terrain.
describe('login flow', () => {
  let ts: TestServer;
  let port: number;

  before(async () => {
    ts = await startTestServer();
    port = ts.port;
  });

  after(() => ts.stop());

  test('login server lists the shard and relays to the game server', async () => {
    const login = await TestClient.open(port, false);
    login.send(seedPacket());
    login.send(accountLogin('relay', 'secret'));

    const list = (await login.expect(0xa8)).reader;
    assert.equal(list.u8(), 0x5d);
    assert.equal(list.u16(), 1);
    assert.equal(list.u16(), 0);
    assert.equal(list.ascii(32), 'UOJS');

    login.send(new PacketWriter(0xa0, 3).u16(0).finish());
    const relay = (await login.expect(0x8c)).reader;
    assert.deepEqual([relay.u8(), relay.u8(), relay.u8(), relay.u8()], [127, 0, 0, 1]);
    assert.equal(relay.u16(), port);
    assert.notEqual(relay.u32(), 0);
    login.close();
  });

  test('new account creates a character, enters the world, moves and comes back', async () => {
    const game = await openGame(port, 'tester', 'secret');
    const { packet, reader } = await game.expect(0xa9);
    assert.equal(packet.length, 3 + 1 + 5 * 60 + 1 + 10 * 89 + 4 + 2);
    assert.equal(reader.u8(), 5);
    assert.equal(reader.ascii(30), '');
    reader.skip(30 + 4 * 60);
    // The nine cities and Haven.
    assert.equal(reader.u8(), 10);
    assert.equal(reader.u8(), 0);
    assert.equal(reader.ascii(32), 'Yew');

    game.send(createCharacter('Tester', 2));
    const confirm = (await game.expect(0x1b)).reader;
    const serial = confirm.u32();
    assert.ok(serial > 0);
    confirm.skip(4);
    assert.equal(confirm.u16(), 401);
    // A new young character before Age of Shadows begins in Haven (Buckler's Hideaway) whatever city was chosen.
    assert.deepEqual([confirm.u16(), confirm.u16(), confirm.i16()], [3667, 2625, 0]);

    // Which map, then its patches: none, the test's client data having no patch files.
    await game.expect(0xbf);
    const patches = (await game.expect(0xbf)).packet;
    assert.equal(patches.subarray(3).toString('hex'), `001800000004${'00000000'.repeat(8)}`);
    for (const id of [0xbc, 0xb9, 0x20, 0x4f, 0x4e, 0x78]) await game.expect(id);
    const status = (await game.expect(0x11)).reader;
    assert.equal(status.u32(), serial);
    assert.equal(status.ascii(30), 'Tester');
    for (const id of [0x72, 0x55, 0x5b]) await game.expect(id);
    // How the status window shows the stats locked.
    await game.expect(0xbf);
    // Their skills as they are, before anything the game changes as they come in.
    await game.expect(0x3a);
    const welcome = (await game.expect(0x1c)).packet;
    assert.match(welcome.toString('latin1'), /Welcome to UOJS, Tester\./);
    // A new character is young, and told for how long, once in the world.
    const young = (await game.expect(0x1c)).packet;
    assert.match(young.toString('latin1'), /young player for 40 more hours\./);

    game.send(new PacketWriter(0x73, 2).u8(9).finish());
    assert.equal((await game.expect(0x73)).reader.u8(), 9);

    // Facing south already, so this is a step; the next request only turns east.
    game.send(moveRequest(4, 0));
    assert.equal((await game.expect(0x22)).reader.u8(), 0);
    game.send(moveRequest(2, 1));
    assert.equal((await game.expect(0x22)).reader.u8(), 1);

    game.send(new PacketWriter(0x22, 3).finish());
    const update = (await game.expect(0x20)).reader;
    update.skip(4 + 2 + 1 + 2 + 1);
    assert.deepEqual([update.u16(), update.u16()], [3667, 2626]);
    update.skip(2);
    assert.equal(update.u8(), 2);
    game.close();

    // Logging in again replaces the old session and finds the character where it stopped.
    const again = await openGame(port, 'tester', 'secret');
    const list = (await again.expect(0xa9)).reader;
    list.skip(1);
    assert.equal(list.ascii(30), 'Tester');
    again.send(playCharacter(0));
    const back = (await again.expect(0x1b)).reader;
    assert.equal(back.u32(), serial);
    back.skip(4 + 2);
    assert.deepEqual([back.u16(), back.u16()], [3667, 2626]);
    again.close();
  });

  test('wrong password is rejected', async () => {
    await loginForKey(port, 'locked', 'right');
    const login = await TestClient.open(port, false);
    login.send(seedPacket());
    login.send(accountLogin('locked', 'wrong'));
    assert.equal((await login.expect(0x82)).reader.u8(), 3);
    await login.expectClosed();
  });

  test('game login needs a key issued by the login server', async () => {
    await loginForKey(port, 'keyless', 'secret');
    const game = await TestClient.open(port, true);
    game.send(bareSeed(0x12345678));
    game.send(gameLogin(0x12345678, 'keyless', 'secret'));
    assert.equal((await game.expect(0x82)).reader.u8(), 0);
    await game.expectClosed();
  });

  test('a key cannot be used twice or for another account', async () => {
    const key = await loginForKey(port, 'alice', 'secret');
    await loginForKey(port, 'mallory', 'secret');
    const wrongAccount = await TestClient.open(port, true);
    wrongAccount.send(bareSeed(key));
    wrongAccount.send(gameLogin(key, 'mallory', 'secret'));
    assert.equal((await wrongAccount.expect(0x82)).reader.u8(), 0);

    const replay = await TestClient.open(port, true);
    replay.send(bareSeed(key));
    replay.send(gameLogin(key, 'alice', 'secret'));
    assert.equal((await replay.expect(0x82)).reader.u8(), 0);
  });

  test('in-game packets are refused before a character is chosen', async () => {
    const game = await openGame(port, 'early', 'secret');
    await game.expect(0xa9);
    game.send(moveRequest(4, 0));
    await game.expectClosed();
  });

  test('gumps opened during player.enter arrive after LoginComplete (0x55)', async () => {
    const off = ts.server.ctx.world.events.subscribe((event) => {
      if (event.type !== 'player.enter') return;
      const mobile = ts.server.ctx.world.mobiles.get(Number(event.data['serial']));
      if (!mobile || mobile.name !== 'Gumpcheck') return;
      showGump(mobile, 0x193, new GumpLayout().page(0), () => undefined);
    });
    try {
      const game = await openGame(port, 'gumpuser', 'secret');
      await game.expect(0xa9);
      game.send(createCharacter('Gumpcheck', 0));
      // readWorldEntry asserts the exact world-entry sequence starting at 0x1B through 0x55 and 0x1C.
      await readWorldEntry(game);
      // The gump opened by the player.enter listener must arrive after LoginComplete.
      const gump = (await game.expect(0xdd)).reader;
      gump.skip(4); // serial
      assert.equal(gump.u32(), 0x193);
      game.close();
    } finally {
      off();
    }
  });

  test('a skill changed during player.enter is in the skill list, not told again as a rise', async () => {
    const off = ts.server.ctx.world.events.subscribe((event) => {
      if (event.type !== 'player.enter') return;
      const mobile = ts.server.ctx.world.mobiles.get(Number(event.data['serial']));
      if (!mobile || mobile.name !== 'Skillcheck') return;
      mobile.skills[0] = 500;
      mobile.client?.send(skillUpdate(mobile, 0));
      showGump(mobile, 0x194, new GumpLayout().page(0), () => undefined);
    });
    try {
      const game = await openGame(port, 'skilluser', 'secret');
      await game.expect(0xa9);
      game.send(createCharacter('Skillcheck', 0));
      await game.expect(0x1b);
      for (const id of [0xbf, 0xbf, 0xbc, 0xb9, 0x20, 0x4f, 0x4e, 0x78, 0x11, 0x72, 0x55, 0x5b])
        await game.expect(id);
      await game.expect(0xbf);
      // The whole list, with Alchemy (sent as 1) at 50 already.
      const list = (await game.expect(0x3a)).reader;
      assert.equal(list.u8(), 0x02);
      assert.deepEqual([list.u16(), list.u16(), list.u16()], [1, 500, 500]);
      await game.expect(0x1c);
      // What the listener sent goes on after it, without its single skill's change.
      const gump = (await game.expect(0xdd)).reader;
      gump.skip(4); // serial
      assert.equal(gump.u32(), 0x194);
      game.close();
    } finally {
      off();
    }
  });

  test('a first packet that is neither a login nor encrypted as any client encrypts closes the connection', async () => {
    const client = await TestClient.open(port, false);
    client.send(seedPacket());
    // As long as an account login: too little to tell would be waited on, as encrypted it may yet be.
    client.send(Buffer.alloc(62, 0x4a));
    await client.expectClosed();
  });
});
