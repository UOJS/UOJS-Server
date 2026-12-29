import { skill, type Being, type Thing } from '@uojs/server/scripting';
import type { Books } from '../items/books.ts';

/**
 * Inscription used from the skill list, in every era: the copying of books.
 * "Target the book you wish to copy." (1046295): a book with something
 * written in it; then "Select a book to copy this to." (501612): another
 * book that may be written in, within three tiles. Checked from 0 to 50
 * points: its title, author and pages are copied onto the other ("You make
 * a copy of the book.", 501618), or not (501617). An empty book cannot be
 * copied (501611), nor a book onto itself (501616), nor onto one that may
 * not be written in (501614): a sealed one, one locked down in a house that
 * does not let them write in it (game/items/books.ts), and from Mondain's
 * Legacy any locked down (Publish 58, March 2009: "Players will no longer be
 * able to inscribe locked down books"); what is no book is not one (1046296). Writing
 * itself, with a scribe's pen, is a trade (game/crafting/crafting.ts).
 *
 * From Endless Journey, Going Gumshoe's mysterious books are copied onto a
 * rolled parchment by the skill alone, as the quest has it ("Inscription is
 * used from the skill menu without a pen or scroll": features/going-gumshoe/index.ts).
 */
const RANGE = 3;

const books = (by: Being): Books | undefined => by.engine.service<Books>('books');
const empty = (lines: readonly (readonly string[])[]): boolean =>
  lines.every((page) => page.every((line) => line.trim() === ''));
const lets = (library: Books, by: Being, into: Thing): boolean =>
  library.letsWrite(by, into) &&
  (by.isStaff || into.data['lockedDown'] === undefined || !by.engine.era.atLeast('ml'));
const near = (by: Being, thing: Thing): boolean => {
  if (thing.holder?.is(by) || (by.pack !== undefined && thing.isWithin(by.pack))) return true;
  const at = thing.spot;
  return at !== undefined && thing.map === by.map && by.distanceTo({ map: by.map, ...at }) <= RANGE;
};

export default skill('Inscription', {
  delay: 1,
  use(by) {
    by.tellCliloc(1046295); // Target the book you wish to copy.
    by.pickThen(
      (picked) => {
        const source = picked?.thing;
        if (!source || !near(by, source)) return;
        if (
          by.engine
            .service<{ inscribe(by: Being, thing: Thing): boolean }>('going-gumshoe')
            ?.inscribe(by, source)
        )
          return;
        const library = books(by);
        const from = library?.read(source);
        if (!library || !from) return by.tellCliloc(1046296); // That is not a book
        if (empty(from.pages)) return by.tellCliloc(501611); // Can't copy an empty book.
        by.tellCliloc(501612); // Select a book to copy this to.
        by.pickThen(
          (aimed) => {
            const into = aimed?.thing;
            if (!into || !near(by, into) || !source.exists) return;
            const to = library.read(into);
            if (!to) return by.tellCliloc(1046296); // That is not a book
            const now = library.read(source);
            if (!now || empty(now.pages)) return by.tellCliloc(501611);
            if (into.serial === source.serial) return by.tellCliloc(501616); // Cannot copy a book onto itself.
            if (!to.writable || !lets(library, by, into)) return by.tellCliloc(501614); // Cannot write into that book.
            if (!by.checkSkill('Inscription', by.skill('Inscription') / 50, source))
              return by.tellCliloc(501617); // You fail to make a copy of the book.
            library.write(into, {
              title: now.title,
              author: now.author,
              pages: to.pages.map((_, i) => now.pages[i] ?? []),
            });
            by.tellCliloc(501618); // You make a copy of the book.
            by.sound(0x249);
          },
          undefined,
          { ground: false },
        );
      },
      undefined,
      { ground: false },
    );
  },
});
