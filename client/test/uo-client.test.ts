import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createServer, type Server, type Socket } from 'node:net';
import { after, before, describe, test } from 'node:test';
import { PacketWriter, clientVersion, compress } from '@uojs/protocol';
import { packetLength } from '../src/packet-stream.ts';
import { LoginRejectedError, UoClient } from '../src/uo-client.ts';

/** Lengths of what this client sends, for the stand-in server to split its stream: 0 where the packet carries its own. */
const FROM_CLIENT: Readonly<Record<number, number>> = {
  0x02: 7,
  0x06: 5,
  0x07: 7,
  0x08: 15,
  0x22: 3,
  0x3b: 0,
  0x66: 0,
  0x6f: 0,
  0x71: 0,
  0x73: 2,
  0x91: 65,
  0x95: 9,
  0x9f: 0,
  0xad: 0,
  0xb3: 0,
  0xb5: 64,
  0xb8: 0,
  0xbf: 0,
  0xc2: 0,
  0xd4: 0,
  0xd6: 0,
  0xd7: 0,
};

/**
 * A stand-in for the server: it lets a client through the login and into the
 * world, answers pings, and otherwise says only what a test has it say.
 */
class StandIn {
  /** Whole packets the client has sent on the game connection, oldest first. */
  readonly got: Buffer[] = [];
  /** Called with each packet as it comes, for a test that answers some of them. */
  onPacket: ((packet: Buffer) => void) | undefined;
  port = 0;
  /** The shards the login server lists, by name. */
  shardNames: string[] = ['Stand-in'];
  characterName = 'Pat';
  refuseLogin = false;
  /** The shard each login chose, by its index in the list. */
  readonly picked: number[] = [];
  private game: Socket | undefined;

  /** A login begins with the client's version (0xEF); the game server is opened with a bare key. */
  private readonly server: Server = createServer((socket) => {
    socket.on('error', () => undefined);
    socket.once('data', (first: Buffer) => {
      if (first[0] === 0xef) this.login(socket, first);
      else this.play(socket, first);
    });
  });

  listen(): Promise<void> {
    return new Promise((resolve) =>
      this.server.listen(0, '127.0.0.1', () => {
        const address = this.server.address();
        this.port = typeof address === 'object' && address ? address.port : 0;
        resolve();
      }),
    );
  }

  close(): void {
    this.game?.destroy();
    this.server.close();
  }

  /** Says a packet to the client in the world. */
  say(packet: Buffer): void {
    this.game?.write(compress(packet));
  }

  /** Hangs up on the client in the world. */
  hangUp(): void {
    this.game?.destroy();
  }

  /** The login server: its shards, and the way to whichever is chosen (they are all this one). */
  private login(socket: Socket, first: Buffer): void {
    if (this.refuseLogin) {
      socket.write(Buffer.from([0x82, 0]));
      return;
    }
    const shards = new PacketWriter(0xa8).u8(0x5d).u16(this.shardNames.length);
    this.shardNames.forEach((name, index) =>
      shards.u16(index).ascii(name, 32).u8(0).i8(0).u32(0x0100007f),
    );
    socket.write(shards.finish());
    // The version (21 bytes) and the account (62) come first, then the shard chosen (0xA0).
    let input: Buffer = Buffer.alloc(0);
    const read = (chunk: Buffer): void => {
      input = Buffer.concat([input, chunk]);
      if (input.length < 21 + 62 + 3 || input[21 + 62] !== 0xa0) return;
      socket.off('data', read);
      this.picked.push(input.readUInt16BE(21 + 62 + 1));
      const relay = new PacketWriter(0x8c, 11).u8(127).u8(0).u8(0).u8(1).u16(this.port).u32(7);
      socket.write(relay.finish());
    };
    socket.on('data', read);
    read(first);
  }

  /** The game server: a character list, the player placed, and the world entered. */
  private play(socket: Socket, first: Buffer): void {
    this.game = socket;
    const list = new PacketWriter(0xa9)
      .u8(1)
      .ascii(this.characterName, 30)
      .fill(30)
      .u8(0)
      .u32(0)
      .i16(-1);
    this.say(list.finish());
    const placed = new PacketWriter(0x1b, 37).u32(1).u32(0).u16(400).u16(100).u16(100).i16(0);
    this.say(placed.u8(0).u8(0).i32(-1).u16(0).u16(0).u16(6144).u16(4096).finish());
    this.say(new PacketWriter(0x55, 1).finish());

    let input: Buffer = Buffer.alloc(0);
    let seeded = false;
    const read = (chunk: Buffer): void => {
      input = Buffer.concat([input, chunk]);
      if (!seeded) {
        if (input.length < 4) return;
        input = input.subarray(4);
        seeded = true;
      }
      while (input.length > 0) {
        const id = input.readUInt8(0);
        let length = FROM_CLIENT[id];
        if (length === undefined)
          throw new Error(`the stand-in does not know 0x${id.toString(16)}`);
        if (length === 0) {
          if (input.length < 3) return;
          length = input.readUInt16BE(1);
        }
        if (input.length < length) return;
        const packet = input.subarray(0, length);
        input = input.subarray(length);
        this.got.push(packet);
        this.onPacket?.(packet);
        if (id === 0x73) this.say(new PacketWriter(0x73, 2).u8(packet.readUInt8(1)).finish());
      }
    };
    socket.on('data', read);
    read(first);
  }
}

/**
 * Every `new PacketWriter(...)` in a source file, gathered into `lengths`: for
 * each packet id it may make, the lengths it may give it (0 where the packet
 * carries its own).
 */
function writersIn(source: string, lengths: Map<number, Set<number>>): void {
  const opening = 'new PacketWriter(';
  for (let at = source.indexOf(opening); at !== -1; at = source.indexOf(opening, at + 1)) {
    const args: string[] = [];
    let arg = '';
    let depth = 0;
    for (let i = at + opening.length; i < source.length; i++) {
      const c = source.charAt(i);
      if (c === ')' && depth === 0) break;
      if (c === '(') depth++;
      if (c === ')') depth--;
      if (c === ',' && depth === 0) {
        args.push(arg);
        arg = '';
      } else arg += c;
    }
    args.push(arg);
    const said = (args[1]?.match(/\b\d+\b/g) ?? ['0']).map(Number);
    for (const hex of args[0]?.match(/0x[0-9a-f]+/gi) ?? []) {
      const id = parseInt(hex, 16);
      const known = lengths.get(id) ?? new Set<number>();
      for (const length of said) known.add(length);
      lengths.set(id, known);
    }
  }
}

describe('the headless client', () => {
  const server = new StandIn();
  let client: UoClient;

  before(async () => {
    await server.listen();
    client = new UoClient({ port: server.port, timeoutMs: 2000 });
    await client.login('pat', 'secret');
    await client.until(() => client.inWorld, 'entering the world');
  });

  after(() => {
    client.disconnect();
    server.close();
  });

  test('knows the length of every packet the server writes, for a new client and an old', () => {
    const folder = new URL('../../server/src/network/outgoing/', import.meta.url);
    const versions = [clientVersion(7, 0, 95, 0), clientVersion(4, 0, 0, 0)];
    const written = new Map<number, Set<number>>();
    for (const name of readdirSync(folder))
      if (name.endsWith('.ts')) writersIn(readFileSync(new URL(name, folder), 'utf8'), written);
    assert.ok(written.size > 60, `only ${written.size} packets were found in the server's source`);
    for (const [id, lengths] of written) {
      const hex = `0x${id.toString(16)}`;
      for (const version of versions) {
        const known = packetLength(id, version);
        assert.notEqual(known, undefined, `the client does not know ${hex}`);
        assert.ok(
          lengths.has(known ?? -1),
          `${hex} is written ${[...lengths].join(' or ')} bytes long, and read as ${known}`,
        );
      }
    }
  });

  test('packets it keeps nothing of pass without closing the connection', async () => {
    server.say(new PacketWriter(0x99, 30).u8(1).u32(9).finish());
    server.say(new PacketWriter(0xa5).asciiNull('https://example.test/').finish());
    // What is said of a trade, a map or a book it was never shown is passed over.
    server.say(new PacketWriter(0x6f).u8(1).u32(0x40000002).finish());
    server.say(new PacketWriter(0x56, 11).u32(0x40000001).u8(1).u8(0).u16(5).u16(5).finish());
    server.say(new PacketWriter(0x66).u32(0x40000004).u16(1).u16(1).u16(1).u8(0x41).u8(0).finish());
    await client.ping();
    for (const id of [0x99, 0xa5, 0x6f, 0x56, 0x66])
      assert.equal(client.received.get(id), 1, `0x${id.toString(16)} was read as one packet`);
    assert.equal(client.trades.size + client.maps.size + client.books.size, 0);
  });

  test('keeps who sent a numbered message and the words filled into it, and hands every packet to a tap', async () => {
    const tapped: number[] = [];
    client.packetTap = (id) => tapped.push(id);
    const name = Buffer.alloc(30);
    name.write('Guard', 'latin1');
    const message = new PacketWriter(0xc1).u32(0x00000777).u16(0x190).u8(0).u16(0x3b2).u16(3);
    message.u32(1042_045).bytes(name);
    server.say(message.bytes(Buffer.from('a\tb\0', 'utf16le')).finish());
    // A party member's bars (0x2D) and a mahjong table's packet (0xDA) pass without closing the connection.
    server.say(
      new PacketWriter(0x2d, 17)
        .u32(0x00000777)
        .u16(50)
        .u16(40)
        .u16(30)
        .u16(20)
        .u16(10)
        .u16(5)
        .finish(),
    );
    server.say(new PacketWriter(0xda).u32(0x40000020).u8(0).u8(1).finish());
    await client.ping();
    client.packetTap = undefined;
    assert.deepEqual(client.clilocMessages.at(-1), {
      serial: 0x777,
      cliloc: 1042_045,
      type: 0,
      args: 'a\tb',
    });
    assert.equal(client.clilocs.at(-1), 1042_045);
    assert.deepEqual(tapped, [0xc1, 0x2d, 0xda, 0x73]);
  });

  test('chooses a weapon special move as the ability icons do (0xD7 0x19)', async () => {
    const from = server.got.length;
    await client.chooseMove(5);
    // Taken back out of what was sent, for the tests after this that read all of it.
    const sent = server.got.splice(from).find((packet) => packet[0] === 0xd7);
    assert.ok(sent, 'no 0xD7 was sent');
    assert.equal(sent.length, 3 + 4 + 2 + 1 + 4);
    assert.equal(sent.readUInt32BE(3), client.player?.serial);
    assert.equal(sent.readUInt16BE(7), 0x19);
    assert.equal(sent.readUInt8(9), 0);
    assert.equal(sent.readUInt32BE(10), 5);
  });

  test('an old ground-item packet with a multi in it is a house, not an item', async () => {
    const house = new PacketWriter(0x1a)
      .u32(0x40000010)
      .u16(0x4064)
      .u16(120)
      .u16(0x8000 | 130);
    server.say(house.i8(5).u16(0x21).finish());
    const item = new PacketWriter(0x1a)
      .u32(0x80000000 | 0x40000011)
      .u16(0x0eed)
      .u16(250);
    server.say(item.u16(121).u16(131).i8(-3).finish());
    await client.ping();
    assert.deepEqual(client.houses.get(0x40000010), { multiId: 0x64, x: 120, y: 130, z: 5 });
    assert.equal(client.items.has(0x40000010), false);
    assert.deepEqual(client.items.get(0x40000011), {
      serial: 0x40000011,
      itemId: 0x0eed,
      hue: 0,
      amount: 250,
      where: { kind: 'world', x: 121, y: 131, z: -3 },
    });
  });

  test('a health bar turned yellow is not taken for poison, nor does its clearing cure', async () => {
    const bar = (serial: number, colour: number, on: number): Buffer =>
      new PacketWriter(0x17).u32(serial).u16(1).u16(colour).u8(on).finish();
    server.say(bar(50, 1, 2));
    server.say(bar(51, 2, 1));
    server.say(bar(50, 2, 0));
    await client.ping();
    assert.deepEqual([...client.poisoned], [50]);
    assert.deepEqual([...client.yellowed], [51]);
    server.say(bar(50, 1, 0));
    await client.ping();
    assert.deepEqual([...client.poisoned], []);
  });

  test('a ghost of any race is still dead when the server places it', async () => {
    const placed = (body: number): Buffer =>
      new PacketWriter(0x20, 19).u32(1).u16(body).u8(0).u16(0).u8(0).u16(100).u16(100).finish();
    server.say(new PacketWriter(0x2c, 2).finish());
    for (const body of [403, 607, 695]) server.say(placed(body));
    await client.ping();
    assert.equal(client.dead, true);
    server.say(placed(400));
    await client.ping();
    assert.equal(client.dead, false);
  });

  test('selling and buying end with the round trip when the vendor says nothing', async () => {
    const ended = client.tradesEnded;
    await client.sell([{ serial: 0x40000020, amount: 1 }]);
    await client.buy([]);
    assert.equal(client.tradesEnded, ended);
    assert.deepEqual(await client.offers('nobody sell'), []);
    assert.deepEqual(
      server.got.filter((p) => p[0] !== 0x73).map((p) => p[0]),
      [0x91, 0x9f, 0x3b, 0xad],
    );
  });

  test('more tooltips than a request holds are asked for in as many requests as it takes', async () => {
    const serials = Array.from({ length: 20 }, (_, i) => 0x40000100 + i);
    const asked: number[] = [];
    server.onPacket = (packet) => {
      if (packet[0] !== 0xd6) return;
      for (let at = 3; at + 4 <= packet.length; at += 4) {
        const serial = packet.readUInt32BE(at);
        asked.push(serial);
        const list = new PacketWriter(0xd6).u16(1).u32(serial).u16(0).u32(serial);
        server.say(list.u32(1042971).u16(0).u32(0).finish());
      }
    };
    await client.askTooltips(serials);
    server.onPacket = undefined;
    assert.deepEqual(asked, serials);
    assert.equal(server.got.filter((p) => p[0] === 0xd6).length, 2);
    assert.deepEqual(client.tooltips.get(0x40000113)?.lines, [{ cliloc: 1042971, args: '' }]);
  });

  /** What the client has sent since `from`, pings apart. */
  const sentSince = (from: number): Buffer[] => server.got.slice(from).filter((p) => p[0] !== 0x73);
  /** 0x25, or one entry of 0x3C: an item in a container, as a 7.0.95 client is sent it. */
  const contained = (w: PacketWriter, serial: number, parent: number, amount = 1): PacketWriter =>
    w.u32(serial).u16(0x0eed).u8(0).u16(amount).u16(10).u16(20).u8(0).u32(parent).u16(0);
  const inBox = (serial: number, parent: number): Buffer =>
    contained(new PacketWriter(0x25, 21), serial, parent).finish();
  const opened = (serial: number, gump: number): Buffer =>
    new PacketWriter(0x24, 9).u32(serial).u16(gump).u16(0x7d).finish();
  const contents = (
    parent: number,
    serials: readonly number[],
    amounts?: readonly number[],
  ): Buffer => {
    const w = new PacketWriter(0x3c).u16(serials.length);
    serials.forEach((serial, i) => contained(w, serial, parent, amounts?.[i]));
    return w.finish();
  };

  test('a secure trade is kept as the server describes it, and answered as a client answers', async () => {
    const [them, mine, theirs] = [0x30, 0x40000030, 0x40000031];
    const from = server.got.length;
    server.onPacket = (packet) => {
      if (packet[0] === 0x08) server.say(new PacketWriter(0x29, 1).finish());
    };
    // Before a trade is open, what is offered is dropped on whoever it is for.
    server.say(inBox(0x40000040, 0x40000001));
    server.say(inBox(0x40000041, 0x40000001));
    await client.ping();
    assert.equal(await client.offer(0x40000040, them), true);
    assert.equal(sentSince(from)[1]?.readUInt32BE(11), them);

    const display = new PacketWriter(0x6f).u8(0).u32(them).u32(mine).u32(theirs).u8(1);
    server.say(display.ascii('Benet', 30).finish());
    server.say(new PacketWriter(0x6f).u8(2).u32(mine).u32(0).u32(0).finish());
    server.say(inBox(0x40000040, mine));
    server.say(inBox(0x40000042, theirs));
    const trade = await client.waitForTrade(them);
    await client.ping();
    assert.deepEqual(trade, {
      with: them,
      name: 'Benet',
      mine,
      theirs,
      accepted: false,
      theirsAccepted: false,
      offered: undefined,
      ledger: undefined,
    });
    assert.deepEqual(
      [mine, theirs].map((box) => client.contentsOf(box).map((item) => item.serial)),
      [[0x40000040], [0x40000042]],
    );

    // With the trade open, more goes into our box in it.
    assert.equal(await client.offer(0x40000041, them), true);
    assert.equal(sentSince(from)[3]?.readUInt32BE(11), mine);

    await client.acceptTrade();
    await client.offerTradeGold(500, 2);
    await client.acceptTrade(false, mine);
    assert.deepEqual(
      sentSince(from)
        .slice(4)
        .map((p) => p.toString('hex')),
      [
        '6f000c02400000300000' + '0001',
        '6f00100340000030000001f400000002',
        '6f000c02400000300000' + '0000',
      ],
    );

    server.say(new PacketWriter(0x6f).u8(2).u32(mine).u32(1).u32(0).finish());
    server.say(new PacketWriter(0x6f).u8(3).u32(mine).u32(75).u32(1).finish());
    server.say(new PacketWriter(0x6f).u8(4).u32(mine).u32(9000).u32(3).finish());
    await client.ping();
    assert.deepEqual(
      [trade.accepted, trade.theirsAccepted, trade.offered, trade.ledger],
      [true, false, { gold: 75, platinum: 1 }, { gold: 9000, platinum: 3 }],
    );

    await client.cancelTrade();
    assert.equal(sentSince(from)[7]?.toString('hex'), '6f00080140000030');
    server.say(new PacketWriter(0x6f).u8(1).u32(mine).finish());
    await client.ping();
    server.onPacket = undefined;
    assert.equal(client.trades.size, 0);
    assert.deepEqual(client.contentsOf(mine).concat(client.contentsOf(theirs)), []);
    await assert.rejects(client.acceptTrade(), /0 secure trades are open/);
  });

  test('a prompt and the hue picker are kept until answered, and answered as a client answers', async () => {
    const from = server.got.length;
    const asked = new PacketWriter(0xc2).u32(1).u32(77).u32(0).u32(0).u16(0).finish();
    server.say(asked);
    await client.waitForPrompt();
    assert.deepEqual(client.prompt, { serial: 1, id: 77 });
    client.answerPrompt('Fluffy');
    assert.equal(client.prompt, undefined);
    assert.throws(() => client.answerPrompt('again'), /no prompt/);
    server.say(asked);
    await client.waitForPrompt();
    client.cancelPrompt();

    server.say(new PacketWriter(0x95, 9).u32(5).u16(0).u16(0x0fab).finish());
    await client.waitForHuePicker();
    assert.deepEqual(client.huePicker, { id: 5, graphic: 0x0fab });
    client.pickHue(0x21);
    assert.equal(client.huePicker, undefined);
    assert.throws(() => client.pickHue(1), /not open/);
    await client.ping();

    const [answer, cancel, hue] = sentSince(from);
    // The serial, the id, a 1 for an answer, the language, and the words in little-endian UTF-16.
    assert.equal(
      answer?.toString('hex'),
      'c2001f' + '00000001' + '0000004d' + '00000001' + '454e5500' + '46006c007500660066007900',
    );
    assert.equal(
      cancel?.toString('hex'),
      'c20013' + '00000001' + '0000004d' + '00000000' + '454e5500',
    );
    assert.equal(hue?.toString('hex'), '95' + '00000005' + '0fab' + '0021');
  });

  test('a book is kept with its cover and the pages sent, which are asked for and written as a client does', async () => {
    const book = 0x40000050;
    const from = server.got.length;
    const page = (number: number, lines: readonly string[]): PacketWriter => {
      const w = new PacketWriter(0x66).u32(book).u16(1).u16(number).u16(lines.length);
      for (const line of lines) w.bytes(Buffer.from(line, 'utf8')).u8(0);
      return w;
    };
    server.onPacket = (packet) => {
      if (packet[0] === 0x06) {
        const cover = new PacketWriter(0xd4).u32(book).u8(1).u8(1).u16(3);
        cover.u16(9).bytes(Buffer.from('Café log', 'utf8').subarray(0, 8)).u8(0);
        server.say(cover.u16(4).bytes(Buffer.from('Pat')).u8(0).finish());
      }
      // A page asked for comes with 0xFFFF where its lines would be counted.
      if (packet[0] === 0x66 && packet.readUInt16BE(11) === 0xffff)
        for (let at = 9; at < packet.length; at += 4) {
          const number = packet.readUInt16BE(at);
          server.say(page(number, number === 1 ? ['First line', 'Zweite Zeile ü'] : []).finish());
        }
    };
    const cover = await client.openBook(book);
    assert.deepEqual(
      [cover.writable, cover.pageCount, cover.title, cover.author, cover.pages.size],
      [true, 3, 'Café lo', 'Pat', 0],
    );
    assert.deepEqual(await client.bookPages(book, [1, 2]), [['First line', 'Zweite Zeile ü'], []]);
    assert.deepEqual([...(client.books.get(book)?.pages.keys() ?? [])], [1, 2]);

    client.writeBookPage(book, 3, ['a', 'b']);
    client.writeBookCover(book, 'Log', 'Pat');
    await client.ping();
    server.onPacket = undefined;
    const sent = sentSince(from).map((p) => p.toString('hex'));
    assert.deepEqual(sent.slice(1), [
      '660011' + '40000050' + '0002' + '0001ffff' + '0002ffff',
      '660011' + '40000050' + '0001' + '00030002' + '6100' + '6200',
      'd40017' + '40000050' + '00000000' + '0004' + '4c6f6700' + '0004' + '50617400',
    ]);
  });

  test('a bulletin board is kept with its messages, by their lines in the list and whole', async () => {
    const [board, first, reply] = [0x40000060, 0x40000061, 0x40000062];
    const from = server.got.length;
    const text = (w: PacketWriter, value: string, padded = false): PacketWriter => {
      const bytes = Buffer.from(value, 'utf8');
      w.u8(bytes.length + (padded ? 2 : 1)).bytes(bytes);
      return padded ? w.u16(0) : w.u8(0);
    };
    const summary = (message: number, thread: number, subject: string): Buffer => {
      const w = new PacketWriter(0x71).u8(1).u32(board).u32(message).u32(thread);
      return text(text(text(w, 'Alys'), subject), 'Day 1 @ 11:28').finish();
    };
    server.onPacket = (packet) => {
      if (packet[0] === 0x06) {
        server.say(new PacketWriter(0x71).u8(0).u32(board).ascii('notice board', 30).finish());
        server.say(contents(board, [first, reply]));
      }
      if (packet[0] !== 0x71) return;
      const message = packet.readUInt32BE(8);
      if (packet[3] === 4) server.say(summary(message, message === reply ? first : 0, 'Lost cat'));
      if (packet[3] === 3 && message === first) {
        const w = new PacketWriter(0x71).u8(2).u32(board).u32(message);
        text(text(text(w, 'Alys'), 'Lost cat'), 'Day 1 @ 11:28');
        w.u16(401).u16(0x83ea).u8(1).u16(0x1f03).u16(0x21).u8(2);
        server.say(text(text(w, 'Grey, answers to Ash.', true), 'Reward.', true).finish());
      }
    };
    const shown = await client.openBoard(board);
    assert.equal(shown.name, 'notice board');
    assert.deepEqual(
      client.contentsOf(board).map((item) => item.serial),
      [first, reply],
    );
    assert.deepEqual(await client.boardSummary(board, reply), {
      thread: first,
      poster: 'Alys',
      subject: 'Lost cat',
      time: 'Day 1 @ 11:28',
      lines: undefined,
      look: undefined,
    });
    await client.boardSummary(board, first);
    assert.deepEqual(await client.readBoardMessage(board, first), {
      thread: 0,
      poster: 'Alys',
      subject: 'Lost cat',
      time: 'Day 1 @ 11:28',
      lines: ['Grey, answers to Ash.', 'Reward.'],
      look: { body: 401, hue: 0x83ea, worn: [{ graphic: 0x1f03, hue: 0x21 }] },
    });
    assert.equal(await client.readBoardMessage(board, reply), undefined, 'the server sent none');

    await client.postToBoard(board, 'Re', ['Seen it'], first);
    await client.removeFromBoard(board, reply);
    server.onPacket = undefined;
    assert.deepEqual(
      sentSince(from)
        .slice(-2)
        .map((p) => p.toString('hex')),
      [
        '71001a' + '05' + '40000060' + '40000061' + '03526500' + '01' + '085365656e20697400',
        '71000c' + '06' + '40000060' + '40000062',
      ],
    );
  });

  test('a map shown is kept with its pins, with its facet where the client is told it', async () => {
    const shown = (id: number, serial: number): PacketWriter => {
      const w = new PacketWriter(id, id === 0xf5 ? 21 : 19).u32(serial).u16(0x139d);
      return w.u16(1000).u16(1100).u16(1400).u16(1500).u16(200).u16(200);
    };
    const pin = (serial: number, command: number, number: number, x = 0, y = 0): Buffer =>
      new PacketWriter(0x56, 11).u32(serial).u8(command).u8(number).u16(x).u16(y).finish();
    server.say(shown(0xf5, 0x40000070).u16(1).finish());
    server.say(pin(0x40000070, 1, 0, 9, 9));
    server.say(pin(0x40000070, 5, 0));
    server.say(pin(0x40000070, 1, 0, 50, 60));
    server.say(pin(0x40000070, 1, 0, 70, 80));
    server.say(pin(0x40000070, 7, 1));
    server.say(shown(0x90, 0x40000071).finish());
    await client.ping();
    assert.deepEqual(client.maps.get(0x40000070), {
      bounds: [1000, 1100, 1400, 1500],
      width: 200,
      height: 200,
      facet: 1,
      pins: [
        { x: 50, y: 60 },
        { x: 70, y: 80 },
      ],
      editable: true,
    });
    assert.deepEqual(
      [client.maps.get(0x40000071)?.facet, client.maps.get(0x40000071)?.editable],
      [undefined, false],
    );
  });

  test('the chat window and profiles are kept, and asked for as a client asks', async () => {
    const from = server.got.length;
    const line = new PacketWriter(0xb2).u16(0x25).bytes(Buffer.from('ENU\0', 'latin1'));
    server.onPacket = (packet) => {
      if (packet[0] === 0xb5) server.say(line.unicodeNull('Pat').unicodeNull('hello').finish());
      if (packet[0] !== 0xb8 || packet[3] !== 0) return;
      const whose = packet.readUInt32BE(4);
      // Our own is sent as ours; another's with no serial, as one not to be written in.
      const w = new PacketWriter(0xb8).u32(whose === 1 ? 1 : 0).asciiNull('Pat the Smith');
      server.say(w.unicodeNull('This account is 3 days old.').unicodeNull('I mend.').finish());
    };
    await client.openChat('Pat');
    await client.chatAction(0x61, 'hi all');
    assert.deepEqual(client.chat, [
      { number: 0x25, language: 'ENU', param1: 'Pat', param2: 'hello' },
    ]);
    const mine = {
      header: 'Pat the Smith',
      footer: 'This account is 3 days old.',
      body: 'I mend.',
    };
    assert.deepEqual(await client.profile(), mine);
    assert.deepEqual(await client.profile(0x30), mine);
    assert.equal(client.profiles.has(0x30), false);
    await client.writeProfile('I forge.');
    server.onPacket = undefined;

    const sent = sentSince(from);
    assert.deepEqual(
      [sent[0]?.length, sent[0]?.subarray(0, 8).toString('hex')],
      [64, 'b500005000610074'],
    );
    assert.equal(
      sent[1]?.toString('hex'),
      'b30017' + '454e5500' + '0061' + '0068006900200061006c006c' + '0000',
    );
    assert.equal(sent[2]?.toString('hex'), 'b80008' + '00' + '00000001');
    assert.equal(
      sent[4]?.toString('hex'),
      'b8001c' + '01' + '00000001' + '0001' + '0008' + '004900200066006f007200670065002e',
    );
  });

  test('the icons by the status bar are kept as they are added and taken away', async () => {
    const added = (icon: number, seconds: number, args?: string): Buffer => {
      const w = new PacketWriter(0xdf).u32(1);
      w.u16(icon).u16(1).fill(4).u16(icon).u16(1).fill(4);
      w.u16(seconds).fill(3).u32(1075655).u32(1075656);
      if (args === undefined) return w.fill(10).finish();
      w.fill(4)
        .u16(1)
        .fill(2)
        .bytes(Buffer.from(`\t${args}\0`, 'utf16le'));
      return w.u16(1).fill(2).finish();
    };
    server.say(added(1021, 120, '10\t5'));
    server.say(added(1005, 0));
    server.say(added(1033, 30));
    server.say(new PacketWriter(0xdf).u32(1).u16(1033).u16(0).fill(4).finish());
    await client.ping();
    assert.deepEqual(
      [...client.buffs.values()],
      [
        { icon: 1021, title: 1075655, secondary: 1075656, seconds: 120, args: '10\t5' },
        { icon: 1005, title: 1075655, secondary: 1075656, seconds: 0, args: undefined },
      ],
    );
  });

  test('words of the client with something before or after them are among its messages, the affix kept', async () => {
    const affixed = (cliloc: number, affix: string, where: number, type = 0): PacketWriter => {
      const w = new PacketWriter(0xcc).u32(0xffffffff).u16(0xffff).u8(type).u16(0x3b2).u16(3);
      return w.u32(cliloc).u8(where).ascii('System', 30).asciiNull(affix);
    };
    const before = client.clilocs.length;
    server.say(affixed(1008146, 'Trammel : ', 1).unicodeNull('').finish());
    server.say(affixed(1042971, ' gold', 0).unicodeNull('15\tPat').finish());
    await client.ping();
    assert.deepEqual(client.clilocs.slice(before), [1008146, 1042971]);
    assert.deepEqual(client.affixed, [
      { serial: 0xffffffff, cliloc: 1008146, affix: 'Trammel : ', prepend: true, args: '' },
      { serial: 0xffffffff, cliloc: 1042971, affix: ' gold', prepend: false, args: '15\tPat' },
    ]);
  });

  test('weather, music and the arrow to a quarry are kept as last told', async () => {
    server.say(
      new PacketWriter(0x65, 4)
        .u8(2)
        .u8(40)
        .u8(-5 & 0xff)
        .finish(),
    );
    server.say(new PacketWriter(0x6d, 3).u16(12).finish());
    server.say(new PacketWriter(0xba, 10).u8(1).u16(1400).u16(1600).u32(0x30).finish());
    await client.ping();
    assert.deepEqual(client.weather, { type: 2, density: 40, temperature: -5 });
    assert.equal(client.music, 12);
    assert.deepEqual(client.questArrow, { x: 1400, y: 1600, serial: 0x30 });

    server.say(new PacketWriter(0x65, 4).u8(0xff).finish());
    server.say(new PacketWriter(0x6d, 3).u16(0x1fff).finish());
    server.say(new PacketWriter(0xba, 10).u8(0).u16(0xffff).u16(0xffff).finish());
    await client.ping();
    assert.deepEqual(client.weather, { type: 0xff, density: 0, temperature: 0 });
    assert.equal(client.music, undefined);
    assert.deepEqual(client.musicPlayed, [12]);
    assert.equal(client.questArrow, undefined);
  });

  test("a house's design is kept by its revision, and asked for as a client asks", async () => {
    const house = 0x40000080;
    const from = server.got.length;
    const tool = (what: number): Buffer => {
      const w = new PacketWriter(0xbf).u16(0x20).u32(house).u8(what).u16(0);
      return w.u16(0xffff).u16(0xffff).u8(0xff).finish();
    };
    server.say(new PacketWriter(0xbf).u16(0x1d).u32(house).u32(6).finish());
    server.say(tool(4));
    await client.ping();
    assert.equal(client.houseRevisions.get(house), 6);
    assert.equal(client.designing, house);

    server.onPacket = (packet) => {
      if (packet[0] !== 0xbf || packet.readUInt16BE(3) !== 0x1e) return;
      const w = new PacketWriter(0xd8).u8(3).u8(0).u32(packet.readUInt32BE(5)).u32(7);
      server.say(w.u16(42).u16(9).u8(2).fill(8).finish());
    };
    assert.deepEqual(await client.houseDesign(house), { revision: 7, pieces: 42, blocks: 2 });
    server.onPacket = undefined;
    assert.equal(client.houseRevisions.get(house), 7);
    assert.equal(sentSince(from)[0]?.toString('hex'), 'bf0009' + '001e' + '40000080');
    server.say(tool(5));
    await client.ping();
    assert.equal(client.designing, undefined);
  });

  test('a ship under way carries what is aboard, ourselves among them, without our steps starting again', async () => {
    const ship = 0x40000090;
    const multi = new PacketWriter(0xf3, 26).u16(1).u8(2).u32(ship).u16(0x10).u8(0).u16(1).u16(1);
    server.say(multi.u16(100).u16(102).i8(-5).finish());
    const item = new PacketWriter(0xf3, 26).u16(1).u8(0).u32(0x40000091).u16(0x0e3f).u8(0);
    server.say(item.u16(1).u16(1).u16(101).u16(101).i8(0).finish());
    const sailor = new PacketWriter(0x77, 17).u32(0x31).u16(400).u16(99).u16(101).i8(0);
    server.say(sailor.u8(0).u16(0).u8(0).u8(1).finish());
    await client.ping();

    // A step is under way when the ship moves: it is carried too, and still answered by its number.
    server.onPacket = (packet) => {
      if (packet[0] === 0x02)
        server.say(new PacketWriter(0x22, 3).u8(packet.readUInt8(2)).u8(1).finish());
    };
    assert.equal(await client.step(0), 'confirmed');
    assert.deepEqual([client.position.x, client.walker.confirmed.y], [100, 99]);
    const moved = new PacketWriter(0xf6).u32(ship).u8(4).u8(2).u8(0).u16(101).u16(102);
    moved.u16(-5 & 0xffff).u16(3);
    moved.u32(1).u16(101).u16(99).u16(0);
    moved.u32(0x31).u16(100).u16(101).u16(0);
    moved.u32(0x40000091).u16(102).u16(101).u16(0);
    server.say(moved.finish());
    await client.ping();
    assert.deepEqual(client.houses.get(ship), { multiId: 0x10, x: 101, y: 102, z: -5 });
    assert.deepEqual(client.shipMoves, [{ serial: ship, speed: 4, moving: 2, facing: 0 }]);
    assert.deepEqual(client.walker.confirmed, { x: 101, y: 99, z: 0 });
    const mate = client.mobiles.get(0x31);
    assert.deepEqual([mate?.x, mate?.y, mate?.z], [100, 101, 0]);
    assert.deepEqual(client.items.get(0x40000091)?.where, { kind: 'world', x: 102, y: 101, z: 0 });

    // The next step goes on from the last one's number: nothing was started again.
    const from = server.got.length;
    assert.equal(await client.step(0), 'confirmed');
    server.onPacket = undefined;
    assert.equal(sentSince(from)[0]?.readUInt8(2), 1);
    await new Promise((resolve) => setTimeout(resolve, 450));
    assert.deepEqual(client.position, { x: 101, y: 98, z: 0, direction: 0 });
    server.say(
      new PacketWriter(0x20, 19).u32(1).u16(400).u8(0).u16(0).u8(0).u16(100).u16(100).finish(),
    );
    await client.ping();
  });

  test('two spellbooks open at once each keep their own spells, which are not things', async () => {
    const [mage, other] = [0x400000a0, 0x400000a1];
    const before = client.items.size;
    // To an older client a spell is sent as a made-up item: its serial by the spell alone, its amount the spell.
    const spells = (book: number, numbers: readonly number[]): Buffer =>
      contents(
        book,
        numbers.map((n) => 0x7fffffff - (n - 1)),
        numbers,
      );
    server.say(opened(mage, 0xffff));
    server.say(spells(mage, [1, 5, 18]));
    server.say(opened(other, 0xffff));
    server.say(spells(other, [5, 29]));
    await client.ping();
    assert.deepEqual(client.spellbooks.get(mage), [1, 5, 18]);
    assert.deepEqual(client.spellbooks.get(other), [5, 29]);
    assert.equal(client.items.size, before);
    // Asked for as contents, each book lists its own: an entry for each spell, its amount the spell.
    assert.deepEqual(
      [mage, other].map((book) => client.contentsOf(book).map((entry) => entry.amount)),
      [
        [1, 5, 18],
        [5, 29],
      ],
    );

    // Opened again with a spell more, and a book of another school as a set of bits.
    server.onPacket = (packet) => {
      if (packet[0] !== 0x06) return;
      server.say(opened(mage, 0xffff));
      server.say(spells(mage, [1, 5, 18, 64]));
    };
    assert.deepEqual(await client.openSpellbook(mage), [1, 5, 18, 64]);
    server.onPacket = undefined;
    const necro = 0x400000a2;
    server.say(opened(necro, 0xffff));
    const bits = new PacketWriter(0xbf).u16(0x1b).u16(1).u32(necro).u16(0x2253).u16(101);
    server.say(bits.u8(0b00000101).u8(0b10000000).fill(6).finish());
    // An empty book sent the older way lists nothing, and has no spells.
    server.say(opened(other, 0xffff));
    server.say(contents(other, []));
    await client.ping();
    assert.deepEqual(client.spellbooks.get(necro), [101, 103, 116]);
    assert.deepEqual(client.spellbooks.get(other), []);
    assert.deepEqual(client.spellbooks.get(mage), [1, 5, 18, 64]);
  });

  test('a container opened empty is empty, whatever it held when last opened', async () => {
    const [chest, bag] = [0x400000b0, 0x400000b1];
    const holds = new Map([
      [chest, [0x400000b2, 0x400000b3]],
      [bag, [0x400000b4, 0x400000b5]],
    ]);
    server.onPacket = (packet) => {
      if (packet[0] !== 0x06) return;
      server.say(opened(packet.readUInt32BE(1), 0x3c));
      server.say(contents(packet.readUInt32BE(1), holds.get(packet.readUInt32BE(1)) ?? []));
    };
    assert.equal((await client.openContainer(chest)).length, 2);
    assert.equal((await client.openContainer(bag)).length, 2);
    holds.set(chest, []);
    assert.deepEqual(await client.openContainer(chest), []);
    server.onPacket = undefined;
    assert.equal(client.items.has(0x400000b2), false);
    assert.equal(client.contentsOf(bag).length, 2, 'the bag still holds what it was shown to');

    // A list of nothing that follows no window opening is of nothing we know.
    server.say(contents(0, []));
    await client.ping();
    assert.equal(client.contentsOf(bag).length, 2);
  });

  test('a mount, flight and the speed the server allows are read, and the walker paces by them', async () => {
    const placed = (flags: number): Buffer =>
      new PacketWriter(0x20, 19).u32(1).u16(400).u8(0).u16(0).u8(flags).u16(100).u16(100).finish();
    const worn = (serial: number, layer: number, who: number): Buffer =>
      new PacketWriter(0x2e, 15).u32(serial).u16(0x3ea2).u8(0).u8(layer).u32(who).u16(0).finish();
    const speed = (mode: number): Buffer => new PacketWriter(0xbf).u16(0x26).u8(mode).finish();
    assert.equal(client.walker.stepDelay(true), 200);

    // Another's mount is not ours; nor is what we wear elsewhere.
    server.say(worn(0x400000c0, 25, 0x31));
    server.say(worn(0x400000c1, 20, 1));
    await client.ping();
    assert.equal(client.mounted, false);
    server.say(worn(0x400000c2, 25, 1));
    await client.ping();
    assert.equal(client.mounted, true);
    assert.deepEqual([client.walker.stepDelay(false), client.walker.stepDelay(true)], [200, 100]);
    server.say(new PacketWriter(0x1d, 5).u32(0x400000c2).finish());
    await client.ping();
    assert.equal(client.mounted, false);
    assert.equal(client.walker.stepDelay(true), 200);

    server.say(placed(0x04));
    await client.ping();
    assert.equal(client.walker.flying, true);
    assert.equal(client.walker.stepDelay(true), 100);
    server.say(placed(0));
    server.say(speed(2));
    await client.ping();
    assert.deepEqual([client.walker.flying, client.walker.speedMode], [false, 2]);

    // Kept to a walk, a run asked for goes out as a walk.
    const from = server.got.length;
    server.onPacket = (packet) => {
      if (packet[0] === 0x02)
        server.say(new PacketWriter(0x22, 3).u8(packet.readUInt8(2)).u8(1).finish());
    };
    assert.equal(await client.walk([0], true), 1);
    assert.equal(sentSince(from)[0]?.readUInt8(1), 0);
    server.say(speed(3));
    await client.ping();
    assert.deepEqual([client.walker.stepDelay(false), client.walker.stepDelay(true)], [200, 200]);
    server.say(speed(1));
    await client.ping();
    assert.deepEqual([client.walker.stepDelay(false), client.walker.stepDelay(true)], [200, 100]);
    server.say(speed(0));
    server.say(placed(0));
    await client.ping();
    server.onPacket = undefined;
    assert.deepEqual([client.walker.stepDelay(false), client.walker.stepDelay(true)], [400, 200]);
  });

  test('a step the server never answers fails, and one taken after the connection is gone is dropped', async () => {
    await assert.rejects(client.step(0), /timed out waiting for the server to answer a step/);
    server.hangUp();
    await client.untilClosed();
    assert.equal(await client.step(0), 'dropped');
  });
});

describe('logging in where the login server lists several shards', () => {
  const server = new StandIn();
  server.shardNames = ['First', 'Second', 'Third'];
  const clients: UoClient[] = [];

  const login = async (shard?: number | string): Promise<UoClient> => {
    const client = new UoClient({ port: server.port, timeoutMs: 2000 });
    clients.push(client);
    await client.login('pat', 'secret', shard);
    return client;
  };

  before(() => server.listen());

  after(() => {
    for (const client of clients) client.disconnect();
    server.close();
  });

  test('the first shard is chosen unless another is, by its index or by its name', async () => {
    const one = await login();
    assert.deepEqual(
      one.shards.map((shard) => shard.name),
      ['First', 'Second', 'Third'],
    );
    await login('Third');
    await login(1);
    assert.deepEqual(server.picked, [0, 2, 1]);
    assert.deepEqual(one.characters, ['Pat']);
  });

  test('a shard the login server does not list fails the login, and nothing is chosen', async () => {
    await assert.rejects(
      login('Fourth'),
      /lists no shard "Fourth": 0 "First", 1 "Second", 2 "Third"/,
    );
    await assert.rejects(login(3), /lists no shard 3/);
    assert.equal(server.picked.length, 3);
  });

  test('a reused client waits for the new shard and character lists and recovers from a rejection', async () => {
    const client = await login('Third');
    server.refuseLogin = true;
    await assert.rejects(client.login('pat', 'wrong'), LoginRejectedError);
    assert.deepEqual(client.characters, []);
    server.refuseLogin = false;
    server.shardNames = ['New First', 'New Second'];
    server.characterName = 'New Pat';
    await client.login('pat', 'secret', 'New Second');
    assert.deepEqual(
      client.shards.map((shard) => shard.name),
      ['New First', 'New Second'],
    );
    assert.deepEqual(client.characters, ['New Pat']);
    assert.equal(server.picked.at(-1), 1);
  });
});

describe('a client set to keep its connection alive', () => {
  test('pings while in the world, and stops once disconnected', async () => {
    const server = new StandIn();
    await server.listen();
    const client = new UoClient({ port: server.port, timeoutMs: 2000, keepAliveMs: 40 });
    try {
      await client.login('pat', 'secret');
      await client.until(() => client.inWorld, 'entering the world');
      const pings = (): number => server.got.filter((p) => p[0] === 0x73 && p[1] === 0).length;
      // The stand-in does not answer these, so nothing wakes the client's own waits: look every few milliseconds.
      for (let waited = 0; pings() < 2 && waited < 1000; waited += 10)
        await new Promise((resolve) => setTimeout(resolve, 10));
      assert.ok(pings() >= 2, `${pings()} keep-alive pings were sent`);
      client.disconnect();
      const after = pings();
      await new Promise((resolve) => setTimeout(resolve, 150));
      assert.equal(pings(), after);
    } finally {
      client.disconnect();
      server.close();
    }
  });
});
