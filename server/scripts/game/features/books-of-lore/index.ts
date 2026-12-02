import { system, type Being, type Thing, type TooltipLine } from '@uojs/server/scripting';
import type { Houses } from '../../housing/houses.ts';
import {
  Sheet,
  accessWindow,
  escapeMarkup,
  previews,
  windowKind,
  type Choice,
} from '../../_ui/index.ts';
import { LORE_STORIES, loreStoryOf, type LorePage, type LoreStory } from './_data.ts';

/**
 * Endless Journey's books of lore (Publishes 109 to 111).
 *
 * - A **page of lore** (1159634) is a page of one story. Used from the pack
 *   it asks which Book of Lore it goes in (1159629), which must be in the
 *   pack too (1060640): not a Book of Lore (1159630), a book of another
 *   story (1159631), one with that page already (1159632), or else it goes
 *   in, with the sound of a page and "*You insert the page into the book*"
 *   (1159633) over its user. Its tooltip: "The Tale of" the shard, its
 *   story and its page (1159635).
 * - A **Book of Lore** (1159520, Publish 110: "we now support multiple pages
 *   in the Book of Lore"), used from within two tiles (1019045), shows its
 *   story a page at a time, turned back and on, and opens at the page last
 *   read; with no pages, "This book contains no pages..." (1159628). Publish
 *   111: "more descriptive tooltips to indicate book title, author, and the
 *   number of pages": the shard's tale, the story and its pages (1159761).
 *   Locked down or secure in a house it is read by whom its level lets in
 *   (Set Access Level, by the house's owner: anyone at first).
 *
 * Its pages came from the game masters' dynamic events (Publish 109), which
 * this server leaves to its staff: they give pages and books from the panel
 * or the API (POST /api/world/books-of-lore). Not here: the lore books'
 * crafting by Inscription (Publish 111 says only that "Lorebooks can now be
 * crafted via Inscription", with no recipe), Publish 109's story scrolls
 * (no words of theirs are known), and the stories but Sherry the Mouse's.
 *
 * Offered as "books-of-lore"; told: books-of-lore.page (the character, `book`,
 * `story`, `page`), books-of-lore.given.
 */

export interface BooksOfLore {
  usePage(page: Thing, by: Being): void;
  useBook(book: Thing, by: Being): void;
  pageTooltip(page: Thing): readonly TooltipLine[];
  bookTooltip(book: Thing): readonly TooltipLine[];
  /** Staff: gives someone a page of a story (or every page, or a book). Why not, or what was given. */
  give(
    who: Being,
    what: { story: string; page?: number; all?: boolean; book?: boolean },
  ): string | { error: string };
  status(): BooksOfLoreStatus;
}

export interface BooksOfLoreStatus {
  stories: { key: string; name: string; pages: number }[];
  given: number;
}

type Level = 'owner' | 'co-owner' | 'friend' | 'guild' | 'anyone';
const WINDOW = windowKind(0x7e48, import.meta.url, 'a Book of Lore read'),
  ACCESS = windowKind(0x7e49, import.meta.url, "a Book of Lore's Set Access"); // 0x7e40-41 are the interior decorator's
const PAGE_SOUND = 585;

/** The levels a book kept in a house may be read at, in the client's words. */
const LEVELS: readonly Choice<Level>[] = [
  ['owner', 1061277], // Owner Only
  ['co-owner', 1061278], // Co-Owners
  ['friend', 1061279], // Friends
  ['guild', 1063455], // Guild Members
  ['anyone', 1061626], // Anyone
];

/** A page of a story as the book shows it: the shard's tale, the story, and the page (its number, two halves and pictures). */
type LorePageView = LorePage & { tale: string; story: string };

/** The book's words in their ink, centred where they head the page. */
const ink = (colour: string, words: string, centred = false): string =>
  `<BASEFONT COLOR=#${colour}>${centred ? `<DIV ALIGN=CENTER>${words}</DIV>` : words}</BASEFONT>`;

/** A Book of Lore open at a page: the book, the words on the left (the tale and the story in blue, centred), the page's picture framed on the right, turned back and on. */
function lorePage(view: LorePageView): Sheet<'back' | 'on'> {
  const sheet = new Sheet<'back' | 'on'>({
    width: 700,
    height: 470,
    frame: 0,
    kind: WINDOW,
    at: [100, 100],
  })
    .picture(0, 0, 0xa9c)
    .picture(85, 18, 0xa9d)
    .html(163, 45, 150, 70, ink('000080', escapeMarkup(view.tale), true))
    .html(100, 120, 270, 20, ink('15156A', view.story, true))
    .html(115, 145, 250, 126, ink('1F1F1F', view.first))
    .html(115, 275, 250, 126, ink('1F1F1F', view.second))
    .button(200, 420, 'back', [0x15e3, 0x15e7])
    .html(110, 419, 250, 18, ink('1F1F1F', String(view.page), true))
    .button(250, 420, 'on', [0x15e1, 0x15e5])
    .picture(435, 52, view.background)
    .picture(426, 42, 0xa9e);
  if (view.upperLeft) sheet.picture(418, 35, view.upperLeft).picture(409, 25, 0xaa1);
  if (view.lowerRight) sheet.picture(591, 363, view.lowerRight).picture(582, 353, 0xaa1);
  return sheet;
}

/** A book's Set Access Level: the levels alone, untitled, the one in force in gold. */
const accessSheet = (now: Level) =>
  accessWindow<Level>({ look: 'plain', kind: ACCESS, choices: LEVELS, now });

const sherry = LORE_STORIES[0]!;
previews(
  'book of lore',
  Object.fromEntries(
    sherry.pages.map((one, i) => [
      `page ${one.page}`,
      {
        draw: () => lorePage({ tale: 'The Tale of Britannia', story: sherry.name, ...one }),
        leads: {
          back: `page ${sherry.pages[Math.max(0, i - 1)]!.page}`,
          on: `page ${sherry.pages[Math.min(sherry.pages.length - 1, i + 1)]!.page}`,
        },
      },
    ]),
  ),
  {
    description: "Endless Journey's Book of Lore, read a page at a time: Sherry the Mouse.",
    file: import.meta.url,
  },
);
previews(
  'book of lore set access',
  {
    'anyone, at first': () => accessSheet('anyone'),
    'owner only': () => accessSheet('owner'),
  },
  {
    description:
      "A Book of Lore locked down in a house, its access level set by the house's owner.",
    file: import.meta.url,
  },
);

export default system(
  'books-of-lore',
  ({ engine, shard, store, provide, use }) => {
    const houses = (): Houses | undefined => use<Houses>('houses');
    const inPack = (thing: Thing, by: Being): boolean =>
      by.pack !== undefined && thing.isWithin(by.pack);
    const pagesOf = (book: Thing): number[] =>
      [...((book.data['pages'] as number[] | undefined) ?? [])].sort((a, b) => a - b);
    const storyOf = (thing: Thing): LoreStory | undefined => loreStoryOf(thing.data['story']);
    const tale = (): string => `The Tale of ${engine.shardName}`;

    function usePage(page: Thing, by: Being): void {
      if (!inPack(page, by)) return by.tellCliloc(1060640); // The item must be in your backpack to use it.
      by.tellCliloc(1159629); // Which Book of Lore do you wish to place this page?
      by.pickThen(
        (picked) => {
          const book = picked?.thing;
          if (!book || !page.exists) return;
          if (!inPack(book, by) || !inPack(page, by)) return by.tellCliloc(1060640);
          if (book.kind !== 'book of lore') return by.tellCliloc(1159630); // That is not a valid Book of Lore.
          const story = page.data['story'];
          const number = Number(page.data['page']);
          // A page of no story, or of a page its story has not, goes in no book.
          if (!loreStoryOf(story)?.pages.some((one) => one.page === number))
            return by.tellCliloc(1159631); // This page is not part of that story...
          const pages = pagesOf(book);
          if (pages.length > 0 && book.data['story'] !== story) return by.tellCliloc(1159631); // This page is not part of that story...
          if (pages.includes(number)) return by.tellCliloc(1159632); // This page is already part of that story...
          book.set('story', story);
          book.set(
            'pages',
            [...pages, number].sort((a, b) => a - b),
          );
          page.remove();
          by.sound(PAGE_SOUND);
          by.tellCliloc(1159633, by, { hue: 0x47e }); // *You insert the page into the book*
          engine.announce('books-of-lore.page', {
            ...engine.describe(by),
            book: book.serial,
            story: String(story),
            page: number,
          });
        },
        undefined,
        { ground: false },
      );
    }

    /** Where a book lies in a house, locked down or secure: that house; nothing for one carried or loose. */
    const keptIn = (book: Thing): number | undefined =>
      book.spot &&
      book.map !== undefined &&
      (book.data['lockedDown'] !== undefined || book.data['secure'] !== undefined)
        ? engine.houseAt({ map: book.map, ...book.spot })?.serial
        : undefined;
    const levelOf = (book: Thing): Level => (book.data['level'] as Level | undefined) ?? 'anyone';

    function useBook(book: Thing, by: Being): void {
      const at = book.spot && book.map !== undefined ? { map: book.map, ...book.spot } : undefined;
      if (!book.holder?.is(by) && (!at || at.map !== by.map || by.distanceTo(at) > 2))
        return by.tellCliloc(1019045, book); // I can't reach that.
      const house = keptIn(book);
      if (
        house !== undefined &&
        !by.isStaff &&
        !(houses()?.secureAccess(by, house, levelOf(book)) ?? false)
      )
        return by.tellCliloc(1061637); // You are not allowed to access this.
      const pages = pagesOf(book);
      if (pages.length === 0) return by.tellCliloc(1159628); // This book contains no pages...
      read(book, by, Number(book.data['readAt'] ?? 0));
    }

    function read(book: Thing, by: Being, wanted: number): void {
      const pages = pagesOf(book);
      const story = storyOf(book);
      if (pages.length === 0 || !story) return;
      const page = pages.includes(wanted) ? wanted : wanted < pages[0]! ? pages[0]! : pages.at(-1)!;
      book.set('readAt', page);
      const words = story.pages.find((one) => one.page === page);
      if (!words) return;
      lorePage({ tale: tale(), story: story.name, ...words }).showThen(by, (answer) => {
        if (!book.exists) return;
        const pressed = answer?.pressed;
        if (pressed === undefined) return;
        const now = pagesOf(book);
        const at = now.indexOf(page);
        const next = now[Math.max(0, Math.min(now.length - 1, at + (pressed === 'on' ? 1 : -1)))];
        if (next !== undefined) read(book, by, next);
      });
    }

    function pageTooltip(page: Thing): readonly TooltipLine[] {
      const story = storyOf(page);
      return [
        { cliloc: 1157254, args: tale() }, // ~1_VAL~
        ...(story
          ? [
              { cliloc: 1114778, args: story.name }, // ~1_VAL~
              { cliloc: 1159635, args: String(Number(page.data['page'] ?? 0)) }, // Page ~1_VAL~
            ]
          : []),
      ];
    }
    function bookTooltip(book: Thing): readonly TooltipLine[] {
      const story = storyOf(book);
      const pages = pagesOf(book);
      if (!story || pages.length === 0) return [];
      return [
        { cliloc: 1157254, args: tale() },
        { cliloc: 1114778, args: story.name },
        { cliloc: 1159761, args: String(pages.length) }, // Pages: ~1_COUNT~
      ];
    }

    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (thing.kind !== 'book of lore') return [];
      const house = keptIn(thing);
      if (house === undefined || !(viewer.isStaff || (houses()?.owns(viewer, house) ?? false)))
        return [];
      return [{ cliloc: 3006203, range: 6, run: () => setLevel(viewer, thing) }]; // Set Access Level
    }
    function setLevel(by: Being, book: Thing): void {
      const now = levelOf(book);
      accessSheet(now).showThen(by, (answer) => {
        const level = answer?.pressed;
        if (!level || !book.exists || level === now) return by.tellCliloc(1061281); // Access level unchanged.
        book.set('level', level);
        by.tellCliloc(1061280); // New access level set.
      });
    }
    function give(
      who: Being,
      what: { story: string; page?: number; all?: boolean; book?: boolean },
    ): string | { error: string } {
      const story = loreStoryOf(what.story);
      if (!story)
        return {
          error: `There is no story "${what.story}": ${LORE_STORIES.map((one) => one.key).join(', ')}.`,
        };
      if (what.book) {
        const book = who.give('book of lore', 1);
        if (!book) return { error: 'It could not be given: their pack is full.' };
        count();
        engine.announce('books-of-lore.given', {
          ...engine.describe(who),
          story: story.key,
          book: true,
        });
        return 'Gave a Book of Lore.';
      }
      const numbers = what.all ? story.pages.map((one) => one.page) : [Number(what.page)];
      if (numbers.some((n) => !story.pages.some((one) => one.page === n)))
        return { error: `${story.name} has pages 1 to ${story.pages.length}.` };
      for (const number of numbers) {
        const page = who.give('page of lore', 1);
        if (!page) return { error: 'It could not be given: their pack is full.' };
        page.set('story', story.key);
        page.set('page', number);
        count();
      }
      engine.announce('books-of-lore.given', {
        ...engine.describe(who),
        story: story.key,
        pages: numbers,
      });
      return numbers.length === 1
        ? `Gave page ${numbers[0]} of ${story.name}.`
        : `Gave the ${numbers.length} pages of ${story.name}.`;
    }
    const count = (): void => store.set('given', (store.get<number>('given') ?? 0) + 1);

    const status = (): BooksOfLoreStatus => ({
      stories: LORE_STORIES.map((one) => ({
        key: one.key,
        name: one.name,
        pages: one.pages.length,
      })),
      given: store.get<number>('given') ?? 0,
    });

    void shard;
    provide('books-of-lore', {
      usePage,
      useBook,
      pageTooltip,
      bookTooltip,
      thingMenu,
      give,
      status,
    } satisfies BooksOfLore & Record<string, unknown>);
  },
  {
    about:
      "Endless Journey's books of lore (Publishes 109 to 111): pages of a story put into a Book of Lore, read a page at a time; given by staff, as the game masters' events gave them.",
    since: 'ej',
  },
);
