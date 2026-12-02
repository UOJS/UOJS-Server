import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { deflateSync, inflateSync } from 'node:zlib';
import { UoClient } from '@uojs/client';
import { PacketReader, PacketWriter, clientVersion, readGump } from '@uojs/protocol';
import { defaultConfig } from '../src/config.ts';
import type { Connection } from '../src/network/connection.ts';
import { magicHandlers } from '../src/network/handlers/magic.ts';
import { gump } from '../src/network/outgoing/effects.ts';
import {
  COMPRESSED_GUMP_LIMITS,
  PLAIN_GUMP_LIMITS,
  WindowTooLarge,
  compressedGump,
  gumpLimits,
  gumpPacket,
} from '../src/network/outgoing/gumps.ts';
import type { Canvas, CanvasPart } from '../src/scripting/index.ts';
import { UoServer } from '../src/server.ts';
import { GumpLayout, showGump, type GumpAnswer } from '../src/world/interaction.ts';
import { scene } from './support/scene.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

/**
 * Gumps go plain (0xB0) to clients before 5.0.0a and to one that has not
 * said its version, compressed (0xDD) from 5.0.0a: the same layout and lines
 * either way, each window held to what its packet allows and refused whole
 * when it is bigger.
 */

const OLD = clientVersion(5, 0, 0, 0);
const NEW = clientVersion(5, 0, 0, 1);
const CURRENT = clientVersion(7, 0, 95, 0);

const u16 = (n: number): number[] => [(n >> 8) & 0xff, n & 0xff];
const u32 = (n: number): number[] => [
  (n >>> 24) & 0xff,
  (n >> 16) & 0xff,
  (n >> 8) & 0xff,
  n & 0xff,
];
const utf16 = (text: string): number[] => [...text].flatMap((c) => u16(c.charCodeAt(0)));

describe('the gump packets', () => {
  const LAYOUT = '{ page 0 }{ text 10 10 0 0 }{ textentry 10 30 100 20 0 1 1 }';
  const LINES = ['Hi', ''];

  test('0xB0, byte for byte: lengths of 16 bits, the layout one byte a letter, then the lines', () => {
    const body = [
      ...u32(0x40000001),
      ...u32(0x1234),
      ...u32(120),
      ...u32(80),
      ...u16(LAYOUT.length),
      ...Buffer.from(LAYOUT, 'latin1'),
      ...u16(2),
      ...u16(2),
      ...utf16('Hi'),
      ...u16(0),
    ];
    assert.deepEqual(
      gump(0x40000001, 0x1234, 120, 80, LAYOUT, LINES),
      Buffer.from([0xb0, ...u16(3 + body.length), ...body]),
    );
  });

  test('0xDD, byte for byte: each block its packed length and four, its length once inflated, then zlib at the default level', () => {
    const layout = Buffer.from(LAYOUT + '\0', 'latin1');
    const text = Buffer.from([...u16(2), ...utf16('Hi'), ...u16(0)]);
    const packedLayout = deflateSync(layout);
    const packedText = deflateSync(text);
    const body = [
      ...u32(0x40000001),
      ...u32(0x1234),
      ...u32(120),
      ...u32(80),
      ...u32(packedLayout.length + 4),
      ...u32(layout.length),
      ...packedLayout,
      ...u32(2),
      ...u32(packedText.length + 4),
      ...u32(text.length),
      ...packedText,
    ];
    const packet = compressedGump(0x40000001, 0x1234, 120, 80, LAYOUT, LINES);
    assert.deepEqual(packet, Buffer.from([0xdd, ...u16(3 + body.length), ...body]));
    // A zlib stream (its header 78 9C, the default level) that inflates to the layout and its closing NUL.
    const at = 3 + 16 + 8;
    assert.deepEqual([...packet.subarray(at, at + 2)], [0x78, 0x9c]);
    assert.deepEqual(inflateSync(packet.subarray(at, at + packedLayout.length)), layout);
  });

  test('0xDD with no lines: a count of 0 and an empty block, as RunUO sends it', () => {
    const layout = Buffer.from('{ page 0 }\0', 'latin1');
    const packedLayout = deflateSync(layout);
    const body = [
      ...u32(7),
      ...u32(461),
      ...u32(0),
      ...u32(0),
      ...u32(packedLayout.length + 4),
      ...u32(layout.length),
      ...packedLayout,
      ...u32(0),
      ...u32(0),
    ];
    assert.deepEqual(
      compressedGump(7, 461, 0, 0, '{ page 0 }', []),
      Buffer.from([0xdd, ...u16(3 + body.length), ...body]),
    );
  });

  test('either packet reads back as the same window; the layout of 0xDD is UTF-8, as ClassicUO reads it', () => {
    const layout = LAYOUT + '{ xmfhtmltok 0 0 10 10 0 0 0 1060658 @Café@ }';
    const plain = readGump(gump(9, 0x5001, 1, 2, layout, LINES));
    const packed = readGump(compressedGump(9, 0x5001, 1, 2, layout, LINES));
    assert.equal(plain.id, 0xb0);
    assert.equal(packed.id, 0xdd);
    assert.deepEqual({ ...packed, id: 0xb0 }, plain);
    assert.equal(packed.layout, layout);
    assert.deepEqual(packed.lines, LINES);
  });

  test('0xDD from 5.0.0a, as RunUO gates it; 0xB0 before and for a client that has not said its version', () => {
    for (const [version, id] of [
      [undefined, 0xb0],
      [clientVersion(4, 0, 11, 2), 0xb0],
      [OLD, 0xb0],
      [NEW, 0xdd],
      [CURRENT, 0xdd],
    ] as const) {
      assert.equal(gumpPacket(version, 1, 2, 3, 4, LAYOUT, LINES)[0], id, String(version?.patch));
      assert.equal(gumpLimits(version), id === 0xdd ? COMPRESSED_GUMP_LIMITS : PLAIN_GUMP_LIMITS);
    }
    // The plain packet is held only to its own length, as the compressed one is.
    assert.deepEqual(PLAIN_GUMP_LIMITS, {
      packet: 0xb0,
      parts: Infinity,
      entries: Infinity,
      width: 0x7fff,
      height: 0x7fff,
    });
    assert.deepEqual({ ...COMPRESSED_GUMP_LIMITS, packet: 0xb0 }, PLAIN_GUMP_LIMITS);
  });

  test('a window of 100 KB in the plain packet goes compressed; too big for either packet is refused, not cut', () => {
    // A long list: some 120 KB as 0xB0 would be, far past its 64 KB.
    const lines = Array.from(
      { length: 1500 },
      (_, i) => `Entry ${i}: a dagger of the vanquishing kind`,
    );
    const layout = lines.map((_, i) => `{ text 20 ${20 + i * 20} 0 ${i} }`).join('');
    const plainLength =
      3 + 16 + 2 + layout.length + 2 + lines.reduce((n, l) => n + 2 + l.length * 2, 0);
    assert.ok(plainLength > 100_000, `${plainLength} bytes plain`);
    const packet = gumpPacket(CURRENT, 1, 2, 0, 0, layout, lines);
    assert.ok(packet.length < 0xffff, `${packet.length} bytes compressed`);
    const read = readGump(packet);
    assert.equal(read.layout, layout);
    assert.deepEqual(read.lines, lines);

    assert.throws(
      () => gumpPacket(OLD, 1, 2, 0, 0, layout, lines),
      (error: unknown) =>
        error instanceof WindowTooLarge &&
        error.message ===
          `a window of ${plainLength} bytes cannot be sent to a client 5.0.0.0: at most 65535 in the plain gump packet (0xB0); clients from 5.0.0a are sent 0xDD, which holds more`,
    );
    assert.throws(
      () => gumpPacket(undefined, 1, 2, 0, 0, layout, lines),
      /client that has not said its version/,
    );
    // What deflate cannot shrink is still held to the packet's 64 KB.
    const noise = Array.from({ length: 2 }, () =>
      Array.from({ length: 20_000 }, () => String.fromCharCode(randomInt(0x20, 0xd800))).join(''),
    );
    assert.throws(
      () => gumpPacket(CURRENT, 1, 2, 0, 0, '{ text 0 0 0 0 }', noise),
      /^WindowTooLarge: a window of \d+ bytes compressed cannot be sent: at most 65535 in the compressed gump packet \(0xDD\)$/,
    );
    // A line's letters are counted in 16 bits in both packets.
    assert.throws(
      () => gumpPacket(CURRENT, 1, 2, 0, 0, '{ text 0 0 0 0 }', ['a'.repeat(70_000)]),
      /a window with a line of 70000 letters cannot be sent: at most 65535 in either gump packet/,
    );
  });
});

describe('windows held to the packet their client is sent', () => {
  function setup(version: ReturnType<typeof clientVersion> | undefined) {
    const s = scene();
    const pat = s.person(1, 'Pat', 30, 30);
    pat.client = { ...pat.client!, version };
    const sent = (): Buffer[] => [...s.packets(pat, 0xb0), ...s.packets(pat, 0xdd)];
    return { s, pat, who: s.scripts.being(pat), sent };
  }
  const many = (count: number, part: (i: number) => CanvasPart): CanvasPart[] =>
    Array.from({ length: count }, (_, i) => part(i));

  test('the same window sends the same layout and lines either way, so nothing looks different', () => {
    const canvas: Canvas = {
      width: 300,
      height: 200,
      parts: [
        { x: 20, y: 14, text: 'Standing', hue: 0x35 },
        { x: 20, y: 40, entry: 'name', width: 100, value: 'Pat' },
        { x: 20, y: 70, check: 'agree', on: true },
        { x: 20, y: 100, words: 'A long word\nor two', width: 200, height: 40 },
        { x: 24, y: 150, button: 'ok' },
      ],
    };
    const old = setup(OLD);
    const now = setup(CURRENT);
    void old.who.show(canvas);
    void now.who.show(canvas);
    const plain = old.sent().map((p) => readGump(p));
    const packed = now.sent().map((p) => readGump(p));
    assert.deepEqual(
      plain.map((g) => g.id),
      [0xb0],
    );
    assert.deepEqual(
      packed.map((g) => g.id),
      [0xdd],
    );
    const same = (g: ReturnType<typeof readGump>) => [g.typeId, g.x, g.y, g.layout, g.lines];
    assert.deepEqual(packed.map(same), plain.map(same));
  });

  test('a canvas of many parts, boxes or pixels goes whole to an old client when it fits 0xB0', () => {
    const big: Canvas[] = [
      { width: 400, height: 400, parts: many(450, (i) => ({ x: i % 300, y: 10, text: `${i}` })) },
      {
        width: 400,
        height: 400,
        parts: many(40, (i) => ({ x: 10, y: i * 9, entry: `e${i}`, width: 100 })),
      },
      { width: 1200, height: 400, parts: [{ x: 10, y: 10, text: 'Wide' }] },
      { width: 400, height: 900, parts: [{ x: 10, y: 10, text: 'Tall' }] },
    ];
    for (const version of [OLD, undefined, CURRENT]) {
      const { who, sent } = setup(version);
      for (const canvas of big) void who.show(canvas);
      const shown = sent().map((p) => readGump(p));
      assert.deepEqual(
        shown.map((g) => g.id),
        Array(4).fill(version === CURRENT ? 0xdd : 0xb0),
      );
      const [parts, boxes, wide, tall] = shown;
      assert.equal(parts!.layout.split('{ text ').length - 1, 450);
      assert.equal(boxes!.layout.split('{ textentry ').length - 1, 40);
      assert.ok(
        boxes!.layout.includes('{ textentry 10 351 100 20 0 40 '),
        'the fortieth box, numbered 40',
      );
      assert.ok(wide!.layout.startsWith('{ resizepic 0 0 5054 1200 400 }'));
      assert.ok(tall!.layout.startsWith('{ resizepic 0 0 5054 400 900 }'));
    }
  });

  test('a window too long for the 64 KB of 0xB0 is refused whole for an old client, and sent whole as 0xDD', async () => {
    // A very long list: well past 64 KB plain, far under it deflated.
    const list: Canvas = {
      width: 400,
      height: 0x7fff,
      parts: many(1500, (i) => ({
        x: 20,
        y: 20 + i * 20,
        text: `Entry ${i}: a dagger of the vanquishing kind`,
      })),
    };
    for (const [version, client] of [
      [OLD, 'a client 5.0.0.0'],
      [undefined, 'a client that has not said its version'],
    ] as const) {
      const old = setup(version);
      await assert.rejects(old.who.show(list), (error: unknown) => {
        assert.ok(error instanceof WindowTooLarge);
        assert.match(
          error.message,
          new RegExp(
            `^a window of (\\d+) bytes cannot be sent to ${client}: at most 65535 in the plain gump packet \\(0xB0\\)`,
          ),
        );
        assert.ok(Number(/of (\d+) bytes/.exec(error.message)![1]) > 100_000, error.message);
        return true;
      });
      assert.equal(old.sent().length, 0, 'nothing is sent');
      assert.equal(old.pat.gumps.size, 0, 'nothing is open');
    }

    const now = setup(CURRENT);
    void now.who.show(list);
    const [packet] = now.sent();
    assert.equal(packet![0], 0xdd);
    assert.ok(packet!.length < 0xffff, `${packet!.length} bytes compressed`);
    const shown = readGump(packet!);
    assert.equal(shown.layout.split('{ text ').length - 1, 1500);
    assert.ok(shown.lines.includes('Entry 1499: a dagger of the vanquishing kind'));
  });

  test('a window past the old 32 boxes is answered through the reply packet with every box, and a button past 65535 by its number', async () => {
    const boxes: Canvas = {
      width: 400,
      height: 400,
      parts: [
        ...many(40, (i) => ({ x: 10, y: i * 9, entry: `e${i}`, width: 100 })),
        // The game's telescope numbers its View Coordinate 70000: the reply carries a button's number in four bytes.
        { x: 300, y: 10, button: 'done', id: 70000 },
      ],
    };
    const now = setup(undefined);
    const answer = now.who.show(boxes);
    const [serial, open] = [...now.pat.gumps.entries()].at(-1)!;
    const window = readGump(now.sent().at(-1)!);
    assert.equal(window.id, 0xb0);
    assert.equal(window.layout.split('{ textentry ').length - 1, 40);
    assert.ok(window.layout.includes('{ button 300 10 4005 4007 1 0 70000 }'), window.layout);
    // Answered as the client answers, through the reply packet: forty boxes, more than the 64 the server once took.
    const reply = new PacketWriter(0xb1).u32(serial).u32(open.typeId).u32(70000).u32(0).u32(40);
    for (let i = 1; i <= 40; i++)
      reply
        .u16(i)
        .u16(3)
        .u16(0x41)
        .u16(0x42)
        .u16(0x30 + (i % 10));
    const handle = new Map(magicHandlers).get(0xb1)!.handle;
    void handle({ mobile: now.pat } as unknown as Connection, new PacketReader(reply.finish(), 3));
    const given = await answer;
    assert.equal(given?.button, 'done');
    assert.equal(Object.keys(given.text).length, 40);
    assert.equal(given.text['e39'], 'AB0');
  });

  test('the reply takes as many switches and boxes as its packet holds, and no count it cannot hold', () => {
    const { pat } = setup(CURRENT);
    const answers: GumpAnswer[] = [];
    const serial = showGump(pat, 0x5099, new GumpLayout().text(0, 0, 'x'), (a) => answers.push(a))!;
    const handle = new Map(magicHandlers).get(0xb1)!.handle;
    const conn = { mobile: pat } as unknown as Connection;
    const switches = new PacketWriter(0xb1).u32(serial).u32(0x5099).u32(1).u32(300);
    for (let i = 1; i <= 300; i++) switches.u32(i);
    void handle(conn, new PacketReader(switches.u32(0).finish(), 3));
    assert.equal(answers[0]?.switches.length, 300);

    const lying = new PacketWriter(0xb1).u32(serial).u32(0x5099).u32(1).u32(1_000_000_000).u32(0);
    assert.throws(() => handle(conn, new PacketReader(lying.finish(), 3)), /too many switches/);
    const boxes = new PacketWriter(0xb1).u32(serial).u32(0x5099).u32(1).u32(0).u32(5000);
    assert.throws(() => handle(conn, new PacketReader(boxes.finish(), 3)), /too many text entries/);
  });
});

describe('the test client', () => {
  test('reads 0xDD as it reads 0xB0: the same layout and lines either way', async () => {
    const uoDataDir = await writeClientData();
    const dataDir = await mkdtemp(join(tmpdir(), 'uojs-gumps-'));
    const server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
    });
    await server.listen();
    const clients: UoClient[] = [];
    try {
      const seen: Record<string, { id: number; layout: string; lines: string[] }> = {};
      for (const [account, version] of [
        ['older', OLD],
        ['newer', CURRENT],
      ] as const) {
        const client = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000, version });
        clients.push(client);
        await client.login(account, 'secret');
        await client.createCharacter({ name: account, cityIndex: 1 });
        const mobile = server.ctx.world.mobiles.get(client.player?.serial ?? 0);
        assert.ok(mobile?.client);
        const ids: number[] = [];
        const send = mobile.client.send.bind(mobile.client);
        mobile.client.send = (packet) => {
          ids.push(packet[0]!);
          send(packet);
        };
        const layout = new GumpLayout()
          .background(0, 0, 200, 100)
          .text(20, 20, 'Hello, Café')
          .entry(20, 50, 100, 20, 1, 'typed');
        showGump(mobile, 0x5077, layout, () => undefined);
        const shown = await client.waitForGump(0x5077);
        seen[account] = {
          id: ids.find((id) => id === 0xb0 || id === 0xdd)!,
          layout: shown.layout,
          lines: shown.lines,
        };
      }
      assert.equal(seen['older']?.id, 0xb0);
      assert.equal(seen['newer']?.id, 0xdd);
      assert.deepEqual(seen['newer']?.lines, ['Hello, Café', 'typed']);
      assert.equal(seen['newer']?.layout, seen['older']?.layout);
      assert.deepEqual(seen['newer']?.lines, seen['older']?.lines);
    } finally {
      for (const client of clients) client.disconnect();
      await server.stop();
      await rm(uoDataDir, { recursive: true, force: true });
      await rm(dataDir, { recursive: true, force: true });
    }
  });
});
