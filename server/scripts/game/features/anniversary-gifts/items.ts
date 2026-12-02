import { item, type Being, type ItemScript, type Thing } from '@uojs/server/scripting';
import type { AnniversaryGifts } from './index.ts';
import { gameTime, timeOfDay } from '../../items/clocks.ts';
import { previews, windowKind, type Words } from '../../_ui/index.ts';
import {
  groupScrolls,
  sampleScrolls,
  scrollBookSheet,
  showScrollBook,
  type ScrollBookView,
  type ScrollGroup,
} from '../holiday-gifts/items.ts';

/**
 * The anniversary gifts' things of Time of Legends' years
 * (game/features/anniversary-gifts/index.ts gives them):
 *
 * - The 18th (Publish 90, 2015): the anniversary plate, "An Ornately
 *   Decorated Commemorative Plate" (1156149), engraved with one of eight
 *   events of Britannia's history (1156150 to 1156157), or one time in a
 *   hundred with its owner's own first adventure; the enchanted timepiece, a
 *   Sun Dial (1123890) by day and a Moon Dial (1156199) by night (after
 *   eight in the evening and before four in the morning), which used tells
 *   the time as a clock does, and locked down shows the hour; and the
 *   personally written anniversary card, "from ~1_name~ to ~2_name~"
 *   (1156145), with the year's line (1156146).
 * - The 19th (Publish 94, 2016) and the 20th (Publish 98.1, 2017): their gift
 *   tokens (1156887, 1157670), used from the pack, each asking which gift
 *   (1156888: "Happy Anniversary! Please choose a gift:"); the 19th's card
 *   has its own line (1156889).
 * - What the 20th's token may give that is not had elsewhere: the Confetti
 *   Cannon (1157672), fired from within two paces ("You fire the cannon!",
 *   1157675) in a shower of confetti; the Platinum Dragon Statue (1157673),
 *   turned between its two ways; the Ultima Banner (1113926), turned; the
 *   Scrolls of Alacrity Book (1154321) and the Scrolls of Transcendence Book
 *   (1151679), which, locked down in a house, hold three hundred of their
 *   scrolls dropped on them (1151765 if not), each taken out again from the
 *   book's list, as the power scroll book holds power scrolls.
 */

const gifts = (thing: Thing): AnniversaryGifts | undefined =>
  thing.engine.service<AnniversaryGifts>('anniversary-gifts');

function named(
  key: string,
  graphic: number,
  cliloc: number,
  more: Partial<ItemScript> & { blessed?: boolean } = {},
) {
  const { blessed, ...script } = more;
  return item(key, {
    graphic,
    since: 'tol',
    ...script,
    onCreate(thing) {
      thing.set('cliloc', cliloc);
      if (blessed) thing.set('blessed', true);
      if (script.hue !== undefined) thing.setHue(script.hue);
      script.onCreate?.(thing);
    },
    onLook: (thing) => ({ cliloc: Number(thing.data['cliloc'] ?? cliloc) }),
  });
}

function reach(thing: Thing, by: Being): number {
  const holder = thing.holder;
  if (holder) return holder.is(by) ? 0 : by.distanceTo(holder);
  const spot = thing.spot;
  return spot && thing.map === by.map ? by.distanceTo({ ...spot, map: by.map }) : Infinity;
}
const houseOf = (thing: Thing): { owner: number } | undefined =>
  thing.spot && thing.map !== undefined && !thing.holder
    ? thing.engine.houseAt({ map: thing.map, ...thing.spot })
    : undefined;

// ---- the enchanted timepiece -----------------------------------------------------------------

export const TIMEPIECE = 0x9bc6;
/** Its look locked down at each hour, one o'clock to twelve. */
export const TIMEPIECE_HOURS = Array.from({ length: 12 }, (_, i) => 0x9bba + i);
/** Its name and look by the game's hour where it is: a sun dial by day, a moon dial by night, and the hour when locked down. */
export function timepieceLook(
  hours: number,
  lockedDown: boolean,
): { graphic: number; cliloc: number } {
  const twelve = hours % 12 === 0 ? 12 : hours % 12;
  return {
    graphic: lockedDown ? TIMEPIECE_HOURS[twelve - 1]! : TIMEPIECE,
    cliloc: hours > 20 || hours < 4 ? 1156199 : 1123890, // Moon Dial / Sun Dial
  };
}
/** Sets a timepiece's look and name by the hour where it is. */
export function showTime(piece: Thing): void {
  const at = piece.holder ?? piece.spot;
  const { hours } = gameTime(piece.map ?? 0, at?.x ?? 0);
  const look = timepieceLook(
    hours,
    typeof piece.data['lockedDown'] === 'number' && !piece.holder && !piece.container,
  );
  if (piece.graphic !== look.graphic) piece.engine.setGraphic(piece, look.graphic);
  if (piece.data['cliloc'] !== look.cliloc) piece.set('cliloc', look.cliloc);
}

// ---- the special scroll books ------------------------------------------------------------------

const BOOK_MOST = 300;
type Kept = { skill: string; value?: number };
const keptIn = (book: Thing): Kept[] =>
  Array.isArray(book.data['scrolls']) ? (book.data['scrolls'] as Kept[]) : [];
interface BookWords {
  scroll: string;
  bad: number;
  added: number;
  removed: number;
  title: Words;
}

/** The scrolls of alacrity and of transcendence books' window, which takes the place of either's. */
const SCROLL_BOOK_WINDOW = windowKind(0x7f42, import.meta.url, 'a scroll book');

const bookView = (words: BookWords, groups: readonly ScrollGroup[]): ScrollBookView => ({
  title: words.title,
  kept: groups.reduce((sum, one) => sum + one.count, 0),
  most: BOOK_MOST,
  groups,
});

function receiveScroll(book: Thing, scroll: Thing, by: Being, words: BookWords): boolean {
  if (reach(book, by) > 2) return false;
  const skill = String(scroll.data['skill'] ?? '');
  if (scroll.kind !== words.scroll || !skill) {
    by.tellCliloc(words.bad);
    return false;
  }
  if (book.data['lockedDown'] === undefined || !houseOf(book)) {
    by.tellCliloc(1151765); // You must lock this book down in a house to add scrolls to it.
    return false;
  }
  const kept = keptIn(book);
  if (kept.length >= BOOK_MOST) return false;
  const value = scroll.data['value'];
  book.set('scrolls', [...kept, typeof value === 'number' ? { skill, value } : { skill }]);
  scroll.consume(1);
  by.tellCliloc(words.added);
  return true;
}

function openBook(book: Thing, by: Being, words: BookWords): void {
  if (reach(book, by) > 2) return;
  showScrollBook(
    by,
    SCROLL_BOOK_WINDOW,
    () =>
      book.exists && reach(book, by) <= 2 ? bookView(words, groupScrolls(keptIn(book))) : undefined,
    (group) => {
      const now = keptIn(book);
      const at = now.findIndex((one) => one.skill === group.skill && one.value === group.value);
      if (at < 0) return false;
      const scroll = by.give(words.scroll, 1);
      if (!scroll) {
        by.tellCliloc(502868); // Your backpack is too full.
        return false;
      }
      scroll.set('skill', group.skill);
      if (group.value !== undefined) scroll.set('value', group.value);
      book.set(
        'scrolls',
        now.filter((_, i) => i !== at),
      );
      by.tellCliloc(words.removed);
      return true;
    },
  );
}

const book = (key: string, graphic: number, hue: number, cliloc: number, words: BookWords) =>
  named(key, graphic, cliloc, {
    hue,
    blessed: true,
    alsoGraphics: [graphic + 1],
    since: 'hs',
    onUse: (one, by) => openBook(one, by, words),
    onReceive: (one, given, by) => receiveScroll(one, given, by, words),
    tooltip: (one) => [
      { cliloc: 1151797, args: `${keptIn(one).length}\t${BOOK_MOST}` }, // Scrolls in book: ~1_val~/~2_val~
    ],
  });

// ---- the things -----------------------------------------------------------------------------

const ALACRITY: BookWords = {
  scroll: 'scroll of alacrity',
  bad: 1154323, // This book only holds Scrolls of Alacrity.
  added: 1154326, // You add the scroll to your Scrolls of Alacrity book.
  removed: 1154322, // You remove a Scroll of Alacrity and put it in your pack.
  title: { cliloc: 1154324 }, // Alacrity Scrolls
};
const TRANSCENDENCE: BookWords = {
  scroll: 'scroll of transcendence',
  bad: 1151677, // This book only holds Scrolls of Transcendence.
  added: 1151674, // You add the scroll to your Scrolls of Transcendence book.
  removed: 1151658, // You remove a Scroll of Transcendence and put it in your pack.
  title: { cliloc: 1151675 }, // Scrolls of Transcendence
};

previews(
  'scroll books',
  {
    'alacrity, a few': () =>
      scrollBookSheet(bookView(ALACRITY, sampleScrolls(4)), 0, SCROLL_BOOK_WINDOW),
    'transcendence, the last page': () =>
      scrollBookSheet(
        bookView(TRANSCENDENCE, sampleScrolls(30, [0.5, 1, 2.5])),
        99,
        SCROLL_BOOK_WINDOW,
      ),
    empty: () => scrollBookSheet(bookView(ALACRITY, []), 0, SCROLL_BOOK_WINDOW),
  },
  {
    description:
      "The 20th anniversary's Scrolls of Alacrity and Scrolls of Transcendence books, used within two paces: their scrolls by skill, each taken out one at a time.",
    file: import.meta.url,
  },
);

const CONFETTI = 0x9f88;

export default [
  named('anniversary plate', 0x9bc8, 1156149, {
    alsoGraphics: [0x9bc9],
    tooltip(plate) {
      const engraving = plate.data['engraving'];
      return typeof engraving === 'number'
        ? [{ cliloc: 1062613, args: `#${engraving}` }] // "~1_NAME~"
        : typeof engraving === 'string'
          ? [{ cliloc: 1062613, args: engraving }]
          : [];
    },
  }),
  item('enchanted timepiece', {
    graphic: TIMEPIECE,
    alsoGraphics: TIMEPIECE_HOURS,
    since: 'tol',
    onCreate(piece) {
      piece.set('cliloc', 1123890);
      gifts(piece)?.track(piece);
    },
    onLook: (piece) => ({ cliloc: Number(piece.data['cliloc'] ?? 1123890) }),
    onUse(piece, by) {
      if (reach(piece, by) > 2) return void by.tellCliloc(1019045); // I can't reach that.
      showTime(piece);
      const { hours, minutes } = gameTime(by.map, by.x);
      by.tellCliloc(timeOfDay(hours), piece);
      by.tellCliloc(1042958, piece, {
        args: `${hours % 12 === 0 ? 12 : hours % 12}:${String(minutes).padStart(2, '0')}`,
      }); // ~1_TIME~ to be exact
    },
  }),
  item('anniversary card', {
    graphic: 0x9c14,
    alsoGraphics: [0x9c15],
    since: 'tol',
    tooltip(card) {
      const line = Number(card.data['line'] ?? 1156146);
      return [{ cliloc: 1062613, args: `#${line}` }];
    },
  }),
  named('nineteenth anniversary gift token', 0x4bc6, 1156887, {
    blessed: true,
    onUse: (token, by) => gifts(token)?.useToken(token, by),
  }),
  named('twentieth anniversary gift token', 0x4bc6, 1157670, {
    blessed: true,
    onUse: (token, by) => gifts(token)?.useToken(token, by),
  }),
  // Endless Journey's (Publish 101): for a brass orrery or a telescope.
  named('twenty-first anniversary gift token', 0x4bc6, 1158485, {
    hue: 2113,
    since: 'ej',
    blessed: true,
    onUse: (token, by) => gifts(token)?.useToken(token, by),
  }),
  named('confetti cannon', 0x9f93, 1157672, {
    onUse(cannon, by) {
      if (reach(cannon, by) > 2) return void by.tellCliloc(1019045); // I can't reach that.
      const at = cannon.holder ?? cannon.spot;
      const spot = {
        map: cannon.map ?? by.map,
        x: at?.x ?? by.x,
        y: at?.y ?? by.y,
        z: at?.z ?? by.z,
      };
      by.tellCliloc(1157675, cannon); // You fire the cannon!
      cannon.engine.sparkle(spot, CONFETTI, 0x11d);
    },
  }),
  named('platinum dragon statue', 0x9f41, 1157673, { alsoGraphics: [0x9f42] }),
  named('ultima banner', 0x42c9, 1113926, { alsoGraphics: [0x42ca], since: 'sa' }),
  book('scrolls of alacrity book', 0x9981, 1195, 1154321, ALACRITY),
  book('scrolls of transcendence book', 0x577e, 0x490, 1151679, TRANSCENDENCE),
];
