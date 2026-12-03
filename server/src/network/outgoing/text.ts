import { PacketWriter } from '@uojs/protocol';

/**
 * Packets for what players read and write: prompts, the hue picker, books
 * and bulletin boards, and words of the client's own with something before
 * or after them. Layouts are ServUO's (Server/Network/Packets.cs,
 * Items/Books/BaseBook.cs, Items/Functional/BulletinBoards.cs), checked
 * against how ClassicUO reads them (PacketHandlers.cs: UnicodePrompt,
 * DyeData, OpenBook, BookData, BulletinBoardData, DisplayClilocString).
 */

/** 0xC2: asks for a line in the speech bar. The client echoes the serial and the id with what is typed. */
export function unicodePrompt(serial: number, id: number): Buffer {
  return new PacketWriter(0xc2).u32(serial).u32(id).u32(0).u32(0).u16(0).finish();
}

/** 0x95: opens the client's hue picker, showing an item of the graphic. */
export function huePicker(id: number, graphic: number): Buffer {
  return new PacketWriter(0x95, 9).u32(id).u16(0).u16(graphic).finish();
}

const utf8 = (text: string): Buffer => Buffer.from(text, 'utf8');

/**
 * 0xD4: a book's cover, which opens it: whether it may be written in, how
 * many pages it has, its title and its author. The client then asks for its
 * pages (0x66).
 */
export function bookHeader(
  serial: number,
  writable: boolean,
  pages: number,
  title: string,
  author: string,
): Buffer {
  const t = utf8(title);
  const a = utf8(author);
  return new PacketWriter(0xd4)
    .u32(serial)
    .u8(1)
    .u8(writable ? 1 : 0)
    .u16(pages)
    .u16(t.length + 1)
    .bytes(t)
    .u8(0)
    .u16(a.length + 1)
    .bytes(a)
    .u8(0)
    .finish();
}

/** 0x66: some of a book's pages, each by its number from 1 and its lines. */
export function bookPages(
  serial: number,
  pages: readonly { page: number; lines: readonly string[] }[],
): Buffer {
  const w = new PacketWriter(0x66).u32(serial).u16(pages.length);
  for (const { page, lines } of pages) {
    w.u16(page).u16(lines.length);
    for (const line of lines) w.bytes(utf8(line)).u8(0);
  }
  return w.finish();
}

/** A length-prefixed, NUL-terminated UTF-8 string of a bulletin board's, cut to what a byte can count. */
function boardString(w: PacketWriter, text: string, padding = false): void {
  const tail = padding ? 2 : 1;
  const bytes = utf8(text);
  const length = Math.min(255, bytes.length + tail);
  w.u8(length).bytes(bytes.subarray(0, length - tail));
  if (padding) w.u16(0);
  else w.u8(0);
}

/** 0x71 sub 0: opens a bulletin board's window, with its name (up to 29 bytes). Its messages are then sent as its contents. */
export function boardDisplay(board: number, name: string): Buffer {
  const bytes = utf8(name).subarray(0, 29);
  return new PacketWriter(0x71)
    .u8(0)
    .u32(board)
    .bytes(bytes)
    .fill(30 - bytes.length)
    .finish();
}

/** 0x71 sub 1: a message's line in a board's list: who posted it, its subject, when, and the message it answers (0 for none). */
export function boardSummary(
  board: number,
  message: number,
  thread: number,
  poster: string,
  subject: string,
  time: string,
): Buffer {
  const w = new PacketWriter(0x71).u8(1).u32(board).u32(message).u32(thread);
  boardString(w, poster);
  boardString(w, subject);
  boardString(w, time);
  return w.finish();
}

/**
 * 0x71 sub 2: a message itself, with its poster drawn as they were when they
 * posted it (body, hue and what they wore) and its lines. Each line carries
 * two zero bytes after it, as ServUO sends them for a fault in the client.
 */
export function boardMessage(
  board: number,
  message: number,
  poster: string,
  subject: string,
  time: string,
  look: { body: number; hue: number; worn: readonly { graphic: number; hue: number }[] },
  lines: readonly string[],
): Buffer {
  const w = new PacketWriter(0x71).u8(2).u32(board).u32(message);
  boardString(w, poster);
  boardString(w, subject);
  boardString(w, time);
  w.u16(look.body).u16(look.hue);
  const worn = look.worn.slice(0, 255);
  w.u8(worn.length);
  for (const piece of worn) w.u16(piece.graphic).u16(piece.hue);
  const shown = lines.slice(0, 255);
  w.u8(shown.length);
  for (const line of shown) boardString(w, line, true);
  return w.finish();
}

/** Where an affix goes on a line of the client's own words. */
export const Affix = { append: 0, prepend: 1 } as const;

/**
 * 0xCC: a line of the client's own words with something put before or after
 * it ("Trammel : " before a moon's phase), over someone or something or in
 * the journal. Its blanks are filled from `args`, in big-endian UTF-16.
 */
export function clilocAffix(
  cliloc: number,
  affix: string,
  where: number,
  options: { serial?: number; graphic?: number; hue?: number; args?: string; type?: number } = {},
): Buffer {
  const w = new PacketWriter(0xcc);
  w.u32(options.serial ?? 0xffffffff)
    .u16(options.graphic ?? 0xffff)
    .u8(options.type ?? 0)
    .u16(options.hue ?? 0x3b2)
    .u16(3)
    .u32(cliloc)
    .u8(where)
    .ascii('System', 30)
    .asciiNull(affix);
  return w.unicodeNull(options.args ?? '').finish();
}
