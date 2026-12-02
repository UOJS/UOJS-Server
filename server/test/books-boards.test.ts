import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { PacketReader, PacketWriter } from '@uojs/protocol';
import { buildHandlers } from '../src/network/handlers/index.ts';
import { incomingPacketLength } from '../src/network/packet-lengths.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';

const RED_BOOK = 0x0ff1,
  BLUE_BOOK = 0x0ff2,
  BOARD = 0x1e5e,
  POST = 0x0eb0;
const handlers = buildHandlers();

async function library() {
  const s = scene();
  await s.scripts.load(null);
  /** A packet from a player's client, handled as the server handles it. */
  const fromClient = (mobile: Mobile, packet: Buffer): void => {
    const entry = handlers.get(packet[0]!);
    assert.ok(entry, `no handler for 0x${packet[0]!.toString(16)}`);
    const variable = incomingPacketLength(packet[0]!, undefined) === 0;
    void entry.handle(
      { mobile, ctx: { world: s.world, scripts: s.scripts } } as never,
      new PacketReader(packet, variable ? 3 : 1),
    );
  };
  const utf8z = (w: PacketWriter, text: string): PacketWriter =>
    w.bytes(Buffer.from(text, 'utf8')).u8(0);
  return { s, fromClient, utf8z };
}

/** The lines of each page a 0x66 packet carries. */
function pagesIn(packet: Buffer): { page: number; lines: string[] }[] {
  const r = new PacketReader(packet, 3);
  r.u32();
  const count = r.u16();
  const pages: { page: number; lines: string[] }[] = [];
  for (let i = 0; i < count; i++) {
    const page = r.u16();
    const lines: string[] = [];
    for (let j = r.u16(); j > 0; j--) {
      const bytes: number[] = [];
      for (let b = r.u8(); b !== 0; b = r.u8()) bytes.push(b);
      lines.push(Buffer.from(bytes).toString('utf8'));
    }
    pages.push({ page, lines });
  }
  return pages;
}

describe('books', () => {
  test('a blank book opens to its first reader as its author, is written in from within a pace, and keeps what was written', async () => {
    const { s, fromClient, utf8z } = await library();
    const pat = s.person(1, 'Pat', 30, 30);
    const book = s.give(pat, RED_BOOK);
    s.scripts.use(pat, book);
    const header = s.packets(pat, 0xd4).at(-1)!;
    const r = new PacketReader(header, 3);
    assert.deepEqual(
      [r.u32(), r.u8(), r.u8(), r.u16()],
      [book.serial, 1, 1, 20],
      'writable, twenty pages',
    );
    assert.equal(r.bytes(r.u16()).toString('utf8'), 'a book\0');
    assert.equal(r.bytes(r.u16()).toString('utf8'), 'Pat\0');
    assert.equal(pagesIn(s.packets(pat, 0x66).at(-1)!).length, 20);
    // A blue book has forty pages.
    s.scripts.use(pat, s.give(pat, BLUE_BOOK));
    assert.equal(new PacketReader(s.packets(pat, 0xd4).at(-1)!, 3).bytes(8).readUInt16BE(6), 40);

    // The client writes the cover (0xD4) and a page (0x66).
    const cover = new PacketWriter(0xd4).u32(book.serial).u8(0).u8(0).u16(0);
    const title = Buffer.from('Of Dragons', 'utf8');
    cover.u16(title.length).bytes(title);
    const author = Buffer.from('Pat the Bold', 'utf8');
    cover.u16(author.length).bytes(author);
    fromClient(pat, cover.finish());
    const page = new PacketWriter(0x66).u32(book.serial).u16(1).u16(2).u16(2);
    utf8z(page, 'Here be');
    utf8z(page, 'dragons.');
    fromClient(pat, page.finish());
    assert.equal(s.scripts.looks(book), 'Of Dragons by Pat the Bold [20 pages]');
    // Asked for, the page is sent back as written (0xFFFF lines asks for a page).
    fromClient(pat, new PacketWriter(0x66).u32(book.serial).u16(1).u16(2).u16(0xffff).finish());
    assert.deepEqual(pagesIn(s.packets(pat, 0x66).at(-1)!), [
      { page: 2, lines: ['Here be', 'dragons.'] },
    ]);
    // The older client's cover, in fixed widths (0x93).
    const old = new PacketWriter(0x93, 99)
      .u32(book.serial)
      .u8(0)
      .u8(1)
      .u16(0)
      .ascii('Of Wyrms', 60)
      .ascii('Pat', 30);
    fromClient(pat, old.finish());
    assert.equal(s.scripts.looks(book), 'Of Wyrms by Pat [20 pages]');

    // Too far off, nothing is written; nor in a book staff have sealed.
    const far = s.person(2, 'Far', 40, 40);
    fromClient(
      far,
      new PacketWriter(0x66)
        .u32(book.serial)
        .u16(1)
        .u16(1)
        .u16(1)
        .bytes(Buffer.from('Scrawl\0'))
        .finish(),
    );
    const books = s.world.services.get('books') as unknown as {
      read(book: unknown): { pages: string[][]; writable: boolean };
      write(book: unknown, c: unknown): void;
    };
    assert.deepEqual(books.read(s.scripts.thing(book)).pages[0], []);
    books.write(s.scripts.thing(book), { writable: false });
    fromClient(
      pat,
      new PacketWriter(0x66)
        .u32(book.serial)
        .u16(1)
        .u16(1)
        .u16(1)
        .bytes(Buffer.from('Scrawl\0'))
        .finish(),
    );
    assert.deepEqual(books.read(s.scripts.thing(book)).pages[0], []);
    s.scripts.use(pat, book);
    assert.equal(s.packets(pat, 0xd4).at(-1)![3 + 4 + 1], 0, 'shown as not to be written in');
    // A line of eighty characters or more spoils the packet, as in ServUO.
    books.write(s.scripts.thing(book), { writable: true });
    fromClient(
      pat,
      new PacketWriter(0x66)
        .u32(book.serial)
        .u16(1)
        .u16(1)
        .u16(1)
        .bytes(Buffer.from('x'.repeat(80) + '\0'))
        .finish(),
    );
    assert.deepEqual(books.read(s.scripts.thing(book)).pages[0], []);
  });

  test('staff seal a book with a command', async () => {
    const { s } = await library();
    const gm = s.person(1, 'Gm', 30, 30);
    gm.accessLevel = 2;
    const book = s.give(gm, RED_BOOK);
    assert.equal(s.scripts.command(gm, '[book seal'), true);
    await new Promise((resolve) => setImmediate(resolve));
    s.pick(gm, book);
    await new Promise((resolve) => setImmediate(resolve));
    s.scripts.use(gm, book);
    assert.equal(s.packets(gm, 0xd4).at(-1)![3 + 4 + 1], 0);
  });
});

describe('bulletin boards', () => {
  async function hall() {
    const lib = await library();
    const board = lib.s.world.items.create(BOARD, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    lib.s.scripts.thing(board).setFixed(true);
    const posts = (): ItemRecord[] =>
      lib.s.world.items.childrenOf(board.serial).filter((item) => item.itemId === POST);
    /** A post or reply, as the client sends it (0x71 sub 5). */
    const post = (who: Mobile, subject: string, lines: string[], thread = 0): void => {
      const w = new PacketWriter(0x71)
        .u8(5)
        .u32(board.serial)
        .u32(thread)
        .u8(subject.length + 1)
        .bytes(Buffer.from(subject + '\0'))
        .u8(lines.length);
      for (const line of lines) w.u8(line.length + 1).bytes(Buffer.from(line + '\0'));
      lib.fromClient(who, w.finish());
    };
    return { ...lib, board, posts, post };
  }

  test('a board opens within two paces; posts are made, listed and read; replies are threaded; posters wait between posts', async () => {
    const { s, fromClient, board, posts, post } = await hall();
    const pat = s.person(1, 'Pat', 30, 30);
    s.scripts.use(pat, board);
    const display = s.packets(pat, 0x71).at(-1)!;
    assert.deepEqual(
      [display[3], display.readUInt32BE(4), display.subarray(8, 22).toString('utf8')],
      [0, board.serial, 'bulletin board'],
    );
    assert.ok(s.packets(pat, 0x3c).length > 0, 'its posts are sent as what it holds');

    post(pat, 'Wanted', ['A good blacksmith.', 'Ask at the inn.']);
    const [thread] = posts();
    assert.ok(thread);
    // Listed (sub 4 asks for a post's line; the answer is sub 1) and read whole (3, answered by 2).
    fromClient(pat, new PacketWriter(0x71).u8(4).u32(board.serial).u32(thread.serial).finish());
    const summary = s.packets(pat, 0x71).at(-1)!;
    assert.equal(summary[3], 1);
    assert.match(summary.toString('utf8'), /Pat.*Wanted/s);
    fromClient(pat, new PacketWriter(0x71).u8(3).u32(board.serial).u32(thread.serial).finish());
    const whole = s.packets(pat, 0x71).at(-1)!;
    assert.equal(whole[3], 2);
    assert.match(whole.toString('utf8'), /A good blacksmith\..*Ask at the inn\./s);

    // A second thread so soon is refused; a reply waits thirty seconds after the last post.
    post(pat, 'Again', ['Too soon.']);
    assert.match(s.told(pat).at(-1)!, /wait 2 minutes before creating a new thread/);
    const lee = s.person(2, 'Lee', 31, 31);
    post(lee, 'Re: Wanted', ['I am one.'], thread.serial);
    assert.equal(posts().length, 2);
    const reply = posts().find((p) => p.serial !== thread.serial)!;
    assert.equal((s.scripts.thing(reply).data['post'] as { thread: number }).thread, thread.serial);
    // A reply to a reply belongs to the thread.
    s.clock.advance(31_000);
    const real = Date.now;
    const then = real() + 31_000;
    Date.now = () => then;
    try {
      post(lee, 'Re: Re: Wanted', ['Me too.'], reply.serial);
    } finally {
      Date.now = real;
    }
    assert.equal(posts().length, 3);
    assert.ok(
      posts().every(
        (p) =>
          p.serial === thread.serial ||
          (s.scripts.thing(p).data['post'] as { thread: number }).thread === thread.serial,
      ),
    );

    // Too far away, nothing.
    const far = s.person(3, 'Far', 40, 40);
    s.scripts.use(far, board);
    assert.equal(s.told(far).at(-1), 'That is too far away.');
    post(far, 'Hello', ['From afar.']);
    assert.equal(posts().length, 3);
  });

  test("a poster takes down their own posts, with their replies, and only staff take down anyone's; old threads go", async () => {
    const { s, fromClient, board, posts, post } = await hall();
    const pat = s.person(1, 'Pat', 30, 30);
    const lee = s.person(2, 'Lee', 31, 31);
    post(pat, 'Sale', ['Cheap reagents.']);
    const thread = posts()[0]!;
    post(lee, 'Re: Sale', ['How cheap?'], thread.serial);
    const remove = (who: Mobile, serial: number): void =>
      fromClient(who, new PacketWriter(0x71).u8(6).u32(board.serial).u32(serial).finish());
    remove(lee, thread.serial);
    assert.equal(posts().length, 2, 'not hers to take down');
    remove(pat, thread.serial);
    assert.equal(posts().length, 0, 'gone, and its reply with it');

    post(lee, 'Old news', ['Long ago.']);
    const real = Date.now;
    const then = real() + 6 * 3600_000 + 1000;
    Date.now = () => then;
    try {
      s.scripts.use(pat, board);
    } finally {
      Date.now = real;
    }
    assert.equal(posts().length, 0, 'six hours on, the thread is gone');
  });
});
