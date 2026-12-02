import type { PacketReader } from '@uojs/protocol';
import { answerHue, answerPrompt } from '../../world/interaction.ts';
import type { Mobile } from '../../world/mobile.ts';
import { ProtocolError, type Connection, type HandlerEntry } from '../connection.ts';

/**
 * What players type and pick that is not speech: the answer to a prompt, a
 * colour from the hue picker, what is written in a book, and what is done
 * at a bulletin board. Layouts are ServUO's readers (PacketHandlers.cs,
 * BaseBook.cs, BulletinBoards.cs), checked against what ClassicUO sends
 * (OutgoingPackets.cs). What a book or a board makes of it is a script's:
 * the world hands it on (`bookRequest`, `boardRequest`).
 */

function player(conn: Connection): Mobile {
  if (!conn.mobile) throw new ProtocolError('no character in the world');
  return conn.mobile;
}

/** Text the client sent as UTF-8 up to a NUL, from a slice of a packet. */
const utf8 = (bytes: Buffer): string => {
  const end = bytes.indexOf(0);
  return bytes.toString('utf8', 0, end === -1 ? bytes.length : end);
};

/** Control characters have no place in what is written. */
const clean = (text: string): string => text.replace(/[\u0000-\u001f\u007f]/g, '');

/** 0x9A: an answer to a prompt, in single bytes. */
function asciiPrompt(conn: Connection, reader: PacketReader): void {
  const mobile = player(conn);
  const serial = reader.u32();
  const id = reader.u32();
  const type = reader.u32();
  const text = clean(reader.bytes().toString('latin1').split('\0')[0] ?? '');
  answerPrompt(mobile, serial, id, type !== 0, text);
}

/** 0xC2: an answer to a prompt, in Unicode: little-endian UTF-16 after a language code. */
function unicodePrompt(conn: Connection, reader: PacketReader): void {
  const mobile = player(conn);
  const serial = reader.u32();
  const id = reader.u32();
  const type = reader.u32();
  reader.skip(Math.min(4, reader.remaining));
  const raw = reader.bytes();
  const text = clean(
    raw
      .subarray(0, raw.length & ~1)
      .toString('utf16le')
      .split('\0')[0] ?? '',
  );
  answerPrompt(mobile, serial, id, type !== 0, text);
}

/** 0x95: the colour picked in the hue picker. */
function hueChosen(conn: Connection, reader: PacketReader): void {
  const mobile = player(conn);
  const id = reader.u32();
  reader.skip(2); // the graphic it was shown with
  answerHue(mobile, id, reader.u16());
}

/** What is asked of a book: its cover rewritten, or its pages (or a page wanted, which `lines` undefined means). */
export type BookRequest =
  | { kind: 'header'; book: number; title: string; author: string }
  | { kind: 'pages'; book: number; pages: { page: number; lines: string[] | undefined }[] };

/** The most lines a client may write on a page: eight, as ServUO allows; each under 80 characters. */
const LINES_PER_PAGE = 8;
const MAX_LINE = 80;

/** 0x93: a book's cover rewritten, by an older client: title in 60 bytes, author in 30. */
function oldBookHeader(conn: Connection, reader: PacketReader): void {
  const mobile = player(conn);
  const book = reader.u32();
  reader.skip(4); // two flags and the page count
  const title = clean(utf8(reader.bytes(60)));
  const author = clean(utf8(reader.bytes(30)));
  conn.ctx.world.bookRequest?.(mobile, { kind: 'header', book, title, author });
}

/** 0xD4: a book's cover rewritten: each string with its length before it. ServUO turns away a title over 60 bytes or an author over 30. */
function bookHeader(conn: Connection, reader: PacketReader): void {
  const mobile = player(conn);
  const book = reader.u32();
  reader.skip(4);
  const titleLength = reader.u16();
  if (titleLength > 60) return;
  const title = clean(utf8(reader.bytes(titleLength)));
  const authorLength = reader.u16();
  if (authorLength > 30) return;
  const author = clean(utf8(reader.bytes(authorLength)));
  conn.ctx.world.bookRequest?.(mobile, { kind: 'header', book, title, author });
}

/** 0x66: pages written, or (with 0xFFFF for the count of lines) a page asked for. A page of more than eight lines, or a line of 80 characters or more, spoils the whole packet, as in ServUO. */
function bookPages(conn: Connection, reader: PacketReader): void {
  const mobile = player(conn);
  const book = reader.u32();
  const count = reader.u16();
  const pages: { page: number; lines: string[] | undefined }[] = [];
  for (let i = 0; i < count && i < 500; i++) {
    const page = reader.u16();
    const lineCount = reader.u16();
    if (lineCount === 0xffff) {
      pages.push({ page, lines: undefined });
      continue;
    }
    if (lineCount > LINES_PER_PAGE) return;
    const lines: string[] = [];
    for (let j = 0; j < lineCount; j++) {
      const line = clean(nulTerminated(reader));
      if (line.length >= MAX_LINE) return;
      lines.push(line);
    }
    pages.push({ page, lines });
  }
  conn.ctx.world.bookRequest?.(mobile, { kind: 'pages', book, pages });
}

/** UTF-8 up to and past a NUL, or to the end of the packet: each line of a page is as long as its NUL says. */
function nulTerminated(reader: PacketReader): string {
  const bytes: number[] = [];
  while (reader.remaining > 0) {
    const byte = reader.u8();
    if (byte === 0) break;
    bytes.push(byte);
  }
  return Buffer.from(bytes).toString('utf8');
}

/** What is asked at a bulletin board. */
export type BoardRequest =
  | { kind: 'read' | 'summary' | 'remove'; board: number; message: number }
  | { kind: 'post'; board: number; thread: number; subject: string; lines: string[] };

/** 0x71: a bulletin board's message asked for whole (3) or as its line in the list (4), a message posted (5), or one removed (6). */
function bulletinBoard(conn: Connection, reader: PacketReader): void {
  const mobile = player(conn);
  const sub = reader.u8();
  const board = reader.u32();
  const request = conn.ctx.world.boardRequest;
  if (sub === 3 || sub === 4 || sub === 6) {
    const message = reader.u32();
    request?.(mobile, {
      kind: sub === 3 ? 'read' : sub === 4 ? 'summary' : 'remove',
      board,
      message,
    });
    return;
  }
  if (sub !== 5) return;
  const thread = reader.u32();
  const subject = clean(utf8(reader.bytes(reader.u8())));
  const count = reader.u8();
  const lines: string[] = [];
  for (let i = 0; i < count; i++) lines.push(clean(utf8(reader.bytes(reader.u8()))));
  if (subject.length === 0 || lines.length === 0) return;
  request?.(mobile, { kind: 'post', board, thread, subject, lines });
}

export const textHandlers: readonly (readonly [number, HandlerEntry])[] = [
  [0x9a, { states: ['ingame'], handle: asciiPrompt }],
  [0xc2, { states: ['ingame'], handle: unicodePrompt }],
  [0x95, { states: ['ingame'], handle: hueChosen }],
  [0x93, { states: ['ingame'], handle: oldBookHeader }],
  [0xd4, { states: ['ingame'], handle: bookHeader }],
  [0x66, { states: ['ingame'], handle: bookPages }],
  [0x71, { states: ['ingame'], handle: bulletinBoard }],
];
