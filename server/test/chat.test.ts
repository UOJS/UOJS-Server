import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { PacketReader, PacketWriter } from '@uojs/protocol';
import { buildHandlers } from '../src/network/handlers/index.ts';
import { incomingPacketLength } from '../src/network/packet-lengths.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';

const handlers = buildHandlers();

interface Chat {
  channels(): { name: string; always: boolean; users: { serial: number; name: string }[] }[];
  idle(): { serial: number; name: string }[];
  create(name: string, always: boolean): string | undefined;
  remove(name: string): string | undefined;
  kick(serial: number): boolean;
}

/** UTF-16 big-endian with a NUL after it, as the client writes its strings. */
const unicode = (w: PacketWriter, text: string): PacketWriter => {
  for (const c of text) w.u16(c.charCodeAt(0));
  return w.u16(0);
};

async function setUp() {
  const s = scene();
  await s.scripts.load(null);
  const chat = (): Chat => s.world.services.get('chat') as unknown as Chat;
  const fromClient = (mobile: Mobile, packet: Buffer): void => {
    const entry = handlers.get(packet[0]!)!;
    const variable = incomingPacketLength(packet[0]!, undefined) === 0;
    void entry.handle(
      { mobile, ctx: { world: s.world, scripts: s.scripts } } as never,
      new PacketReader(packet, variable ? 3 : 1),
    );
  };
  /** The Chat button, as ClassicUO sends it. */
  const open = (mobile: Mobile): void => {
    const w = new PacketWriter(0xb5, 64).u8(0);
    for (const c of mobile.name) w.u16(c.charCodeAt(0));
    fromClient(mobile, w.finish());
  };
  /** Something done in the chat window: the language, the action, and its words. */
  const act = (mobile: Mobile, action: number, param = ''): void =>
    fromClient(
      mobile,
      unicode(
        new PacketWriter(0xb3).bytes(Buffer.from('ENU\0', 'latin1')).u16(action),
        param,
      ).finish(),
    );
  /** What the chat window has been sent: each 0xB2 as its number and two strings. */
  const sent = (mobile: Mobile): { number: number; a: string; b: string }[] =>
    s.packets(mobile, 0xb2).map((p) => {
      const r = new PacketReader(p, 3);
      const number = r.u16();
      r.skip(4);
      return { number, a: r.unicodeNull(), b: r.unicodeNull() };
    });
  return { s, chat, open, act, sent };
}

describe('the chat window', () => {
  test('opening the window lists the channels; joining one tells who is there, and what is said reaches everyone in it', async () => {
    const { s, chat, open, act, sent } = await setUp();
    const pat = s.person(1, 'Pat', 30, 30);
    const kim = s.person(2, 'Kim', 90, 90);
    open(pat);
    assert.deepEqual(
      sent(pat)[0],
      { number: 0x3ed, a: 'Pat', b: '' },
      'the window opens under their own name',
    );
    assert.deepEqual(
      sent(pat)
        .filter((m) => m.number === 0x3e8)
        .map((m) => m.a),
      ['Help', 'General', 'Trade', 'Looking For Group'],
    );
    // ClassicUO joins General as it opens: the name in quotes.
    act(pat, 0x62, '"General"');
    assert.ok(
      sent(pat).some((m) => m.number === 0x3f1 && m.a === 'General'),
      'you have joined',
    );
    assert.ok(
      sent(pat).some((m) => m.number === 0x3ee && m.a === '0<1>Pat' && m.b === '{General}'),
      'and you are in the list',
    );
    open(kim);
    act(kim, 0x62, '"General"');
    assert.ok(
      sent(pat).some((m) => m.number === 0x3ee && m.a === '0<2>Kim'),
      'the others are told who joined',
    );
    act(kim, 0x61, 'Hello all');
    for (const who of [pat, kim])
      assert.ok(
        sent(who).some(
          (m) => m.number === 0x25 && m.a === '0<2>Kim' && m.b === '{General} Hello all',
        ),
      );
    assert.ok(
      s.events.some(
        (e) =>
          e.type === 'chat.message' &&
          e.data['text'] === 'Hello all' &&
          e.data['channel'] === 'General',
      ),
    );
    assert.deepEqual(
      chat()
        .channels()
        .find((c) => c.name === 'General')
        ?.users.map((u) => u.name),
      ['Pat', 'Kim'],
    );
    // Joining again: the client's line 26.
    act(kim, 0x62, '"General"');
    assert.ok(sent(kim).some((m) => m.number === 26 && m.a === 'General'));
  });

  test('a channel a player names is made, and goes when its last user leaves; speaking in none is refused', async () => {
    const { s, chat, open, act, sent } = await setUp();
    const pat = s.person(1, 'Pat', 30, 30);
    const kim = s.person(2, 'Kim', 31, 30);
    open(pat);
    open(kim);
    act(pat, 0x61, 'Anyone?');
    assert.ok(
      sent(pat).some((m) => m.number === 11),
      'You must be in a conference to do this.',
    );
    act(pat, 0x63, 'Smiths');
    assert.ok(s.told(pat).includes('You have created the channel Smiths'));
    assert.ok(
      sent(kim).some((m) => m.number === 0x3e8 && m.a === 'Smiths'),
      'every open window is told of it',
    );
    act(pat, 0x43);
    assert.ok(sent(pat).some((m) => m.number === 0x3f4 && m.a === 'Smiths'));
    assert.equal(
      chat()
        .channels()
        .some((c) => c.name === 'Smiths'),
      false,
    );
    assert.ok(
      sent(kim).some((m) => m.number === 0x3e9 && m.a === 'Smiths'),
      'and of its going',
    );
    // The four always stay.
    act(pat, 0x62, 'Trade');
    act(pat, 0x43);
    assert.ok(
      chat()
        .channels()
        .some((c) => c.name === 'Trade'),
    );
  });

  test('with making channels switched off a player is put in Help; with chat off the button says so', async () => {
    const { s, chat, open, act } = await setUp();
    const pat = s.person(1, 'Pat', 30, 30);
    s.scripts.setSetting('system:chat', 'allowCreate', false);
    open(pat);
    act(pat, 0x63, 'Mine');
    assert.ok(
      s
        .told(pat)
        .includes('Channel creation is not allowed right now. Switching to default channel...'),
    );
    assert.deepEqual(
      chat()
        .channels()
        .find((c) => c.name === 'Help')
        ?.users.map((u) => u.name),
      ['Pat'],
    );
    s.scripts.setSetting('system:chat', 'enabled', false);
    const kim = s.person(2, 'Kim', 31, 30);
    open(kim);
    assert.ok(s.told(kim).includes('The chat system has been disabled.'));
  });

  test('leaving the game leaves the chat; staff make a channel that stays, take one away and put someone out', async () => {
    const { s, chat, open, act, sent } = await setUp();
    const pat = s.person(1, 'Pat', 30, 30);
    const kim = s.person(2, 'Kim', 31, 30);
    open(pat);
    open(kim);
    act(pat, 0x62, 'General');
    act(kim, 0x62, 'General');
    s.world.events.emit('player.leave', { serial: 2, name: 'Kim' });
    assert.deepEqual(
      chat()
        .channels()
        .find((c) => c.name === 'General')
        ?.users.map((u) => u.name),
      ['Pat'],
    );
    assert.equal(chat().create('Events', true), undefined);
    assert.ok(sent(pat).some((m) => m.number === 0x3e8 && m.a === 'Events'));
    act(pat, 0x62, 'Events');
    act(pat, 0x43);
    assert.ok(
      chat()
        .channels()
        .some((c) => c.name === 'Events'),
      'it stays when empty',
    );
    act(pat, 0x62, 'Events');
    assert.equal(chat().remove('General'), 'General is one of the channels that are always there.');
    assert.equal(chat().remove('Events'), undefined);
    assert.equal(
      chat()
        .channels()
        .some((c) => c.name === 'Events'),
      false,
    );
    assert.ok(
      sent(pat).some((m) => m.number === 0x3f4 && m.a === 'Events'),
      'its users are put out first',
    );
    assert.equal(chat().kick(1), true);
    assert.ok(
      sent(pat).some((m) => m.number === 0x3ec),
      'their window closes',
    );
    assert.equal(chat().kick(1), false);
  });
});
