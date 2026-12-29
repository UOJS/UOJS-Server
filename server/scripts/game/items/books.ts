import { item, system, type Being, type Thing } from '@uojs/server/scripting';
import { withinReach } from './_reach.ts';

/**
 * Books to read and write in, in every era: the blank books sold by
 * provisioners, gypsy maidens and scribes (red, blue, tan and brown), and any
 * book a script writes (a library's).
 *
 * Opened (double-clicked), a book shows its cover and pages in the client's
 * own book window. A blank one that has never been opened is called "a book"
 * and its author is whoever first opens it (of a book locked down in a house,
 * the first the house lets write in it). One that may be
 * written in may be written in by whoever has it within a pace of them (and,
 * locked down in a house, has the access its Set Access gives: its owner's
 * until set otherwise; and before Age of Shadows, from Publishes 6 and 7 of
 * 2000 on, a purple one its owner, co-owners and friends alone): the
 * cover's title (up to 60 bytes) and author (30), and its pages, eight lines
 * each, under 80 characters a line (packets 0x93 and 0xD4 for the cover, 0x66
 * for the pages, which also asks for a page to be shown: only of a book
 * carried, or within eighteen paces and nobody else's). A blue book has 40
 * pages, the others 20; from Stygian Abyss on a scribe makes gargoyle books of
 * 100 and of 200.
 *
 * Whether a book may be written in is its own: staff seal one, or open it to
 * writing again, with "[book seal" and "[book unseal" (which only staff
 * may do); a book a script writes says for itself. Clicked
 * before Age of Shadows it says "<title> by <author> [<pages> pages]"; from
 * Age of Shadows on its tooltip is its title.
 *
 * Offered as "books": what a book holds, and to write one whole.
 */

/** The blank books there are, by graphic, with how many pages each has. */
export const BLANK_BOOKS: Readonly<Record<number, { name: string; pages: number }>> = {
  0x0ff1: { name: 'red book', pages: 20 },
  0x0ff2: { name: 'blue book', pages: 40 },
  0x0ff0: { name: 'tan book', pages: 20 },
  0x0fef: { name: 'brown book', pages: 20 },
  // Stygian Abyss's gargoyle books, which scribes make (game/crafting/crafting.ts): of a hundred pages and of two hundred.
  0x42b7: { name: 'gargoyle book', pages: 100 },
  0x42b8: { name: 'gargoyle book', pages: 200 },
};
const LINES = 8;

/** What a book holds. */
export interface Book {
  title: string | undefined;
  author: string | undefined;
  writable: boolean;
  /** Each page's lines, up to eight. */
  pages: string[][];
}

export interface Books {
  /** What a book holds; nothing for what is not a book. */
  read(book: Thing): Book | undefined;
  /** Writes a book whole: its cover, its pages, and whether it may be written in. */
  write(book: Thing, contents: Partial<Book> & { pages?: readonly (readonly string[])[] }): void;
  /** Whether a thing is a book. */
  isBook(thing: Thing): boolean;
  /** Whether someone may write in a book as far as the house it is locked down in goes: true of one locked down in none. */
  letsWrite(by: Being, book: Thing): boolean;
  open(book: Thing, by: Being): void;
  request(
    by: Being,
    book: Thing,
    request:
      | { kind: 'header'; title: string; author: string }
      | { kind: 'pages'; pages: { page: number; lines: string[] | undefined }[] },
  ): void;
}

const isBook = (thing: Thing): boolean =>
  thing.kind === 'book' ||
  thing.data['book'] !== undefined ||
  BLANK_BOOKS[thing.graphic] !== undefined;

function read(book: Thing): Book | undefined {
  if (!isBook(book)) return undefined;
  const kept = book.data['book'] as Partial<Book> | undefined;
  const count = BLANK_BOOKS[book.graphic]?.pages ?? 20;
  const pages = Array.isArray(kept?.pages)
    ? kept.pages.map((page) => (Array.isArray(page) ? page.map(String) : []))
    : Array.from({ length: count }, () => []);
  return {
    title: kept?.title ?? undefined,
    author: kept?.author ?? undefined,
    writable: kept?.writable ?? true,
    pages,
  };
}

function write(
  book: Thing,
  contents: Partial<Book> & { pages?: readonly (readonly string[])[] },
): void {
  const now = read(book) ?? { title: undefined, author: undefined, writable: true, pages: [] };
  const next: Book = {
    title: contents.title !== undefined ? contents.title : now.title,
    author: contents.author !== undefined ? contents.author : now.author,
    writable: contents.writable ?? now.writable,
    pages: contents.pages
      ? contents.pages.map((page) => page.slice(0, LINES).map((line) => line.slice(0, 79)))
      : now.pages,
  };
  book.set('book', next);
  // Its title is what it is called.
  if (next.title) book.rename(next.title);
  else book.set('name', undefined);
}

/** How far off a book's pages may be asked for: as far as it can be seen to be opened. */
const READING_REACH = 18;

/** The book the client draws purple, and calls a blue book. */
const PURPLE = 0x0ff2;

/**
 * Whether a book locked down in a house lets someone write in it. From Age of Shadows on, by the
 * access its Set Access gives (its owner's alone, until set otherwise). Before it any does, but
 * that from Publish 6 (August 2000: "Purple Books will only be able to be read from when locked
 * down. All others will be able to be edited by visitors") and Publish 7 a purple one does not
 * let the house's visitors.
 */
function letsWrite(by: Being, book: Thing): boolean {
  const { engine } = by;
  const houses = engine.service<{
    lockedAccess(by: Being, thing: Thing, atFirst?: 'owner'): boolean;
    befriends(by: Being, house: number): boolean;
  }>('houses');
  if (!houses || book.data['lockedDown'] === undefined) return true;
  if (engine.era.atLeast('aos')) return houses.lockedAccess(by, book, 'owner');
  if (book.graphic !== PURPLE || !engine.era.atLeast('uor')) return true;
  // It may lie in a locked-down container: the house is where the outermost stands.
  let outer = book;
  while (outer.container) outer = outer.container;
  const house = outer.spot && engine.houseAt({ map: outer.map, ...outer.spot });
  return house === undefined || houses.befriends(by, house.serial);
}

/**
 * Whether someone may write in a book: within a pace of it (carrying it, or beside where it lies, a
 * chest beside them as well as the ground), and let to by the house it is locked down in.
 */
const within = (by: Being, book: Thing): boolean => withinReach(by, book, 1) && letsWrite(by, book);

function open(book: Thing, by: Being): void {
  const contents = read(book);
  if (!contents) return;
  // A blank book's first reader is its author, if the house it is locked down in lets them write in it.
  if (contents.title === undefined && contents.author === undefined && contents.writable) {
    contents.title = 'a book';
    if (letsWrite(by, book)) {
      contents.author = by.name;
      write(book, { title: contents.title, author: contents.author });
    }
  }
  by.showBook(book, {
    title: contents.title ?? '',
    author: contents.author ?? '',
    writable: contents.writable && within(by, book),
    pages: contents.pages,
  });
}

function request(by: Being, book: Thing, asked: Parameters<Books['request']>[2]): void {
  const contents = read(book);
  if (!contents) return;
  if (asked.kind === 'pages') {
    // Nothing is shown of a book out of their sight's reach, or another's (one in someone else's pack or bank).
    if (!withinReach(by, book, READING_REACH)) return;
    // A page asked for is shown; pages written are kept, if it may be written in and is near.
    const written = asked.pages.filter((page) => page.lines !== undefined);
    for (const { page, lines } of asked.pages)
      if (lines === undefined && page >= 1 && page <= contents.pages.length)
        by.showBookPage(book, page, contents.pages[page - 1] ?? []);
    if (written.length === 0 || !contents.writable || !within(by, book)) return;
    if (written.some(({ page }) => page < 1 || page > contents.pages.length)) return;
    const pages = contents.pages.map((lines) => [...lines]);
    for (const { page, lines } of written) pages[page - 1] = (lines ?? []).slice(0, LINES);
    write(book, { pages });
    return;
  }
  if (!contents.writable || !within(by, book)) return;
  write(book, { title: asked.title, author: asked.author });
}

const books = system(
  'books',
  ({ provide, command }) => {
    provide('books', { read, write, isBook, letsWrite, open, request } satisfies Books);

    command('book', {
      help: 'seals a book against writing, or opens it to writing again',
      usage: 'book seal|unseal',
      access: 'gm',
      async run(by, [what]) {
        if (what !== 'seal' && what !== 'unseal')
          return by.tell('Say "[book seal" or "[book unseal".');
        const picked = await by.pick('Which book?', { ground: false });
        const book = picked?.thing;
        if (!book || !isBook(book)) return by.tell('That is not a book.');
        write(book, { writable: what === 'unseal' });
        by.tell(
          what === 'seal'
            ? 'The book may no longer be written in.'
            : 'The book may be written in again.',
        );
      },
    });
  },
  'Books to read and write in: the blank books of every colour, their covers and their pages.',
);

const [first = 0x0ff1, ...rest] = Object.keys(BLANK_BOOKS).map(Number);
const book = item('book', {
  graphic: first,
  alsoGraphics: rest,
  everyOne: true,
  onUse: (thing, by) => open(thing, by),
  onLook(thing) {
    const contents = read(thing);
    return contents?.title
      ? `${contents.title} by ${contents.author ?? ''} [${contents.pages.length} pages]`
      : undefined;
  },
});

export default [books, book];
