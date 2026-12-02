import {
  item,
  system,
  type Being,
  type EraKey,
  type Spot,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import {
  Sheet,
  accessWindow,
  pageButtons,
  previews,
  sample,
  windowKind,
  type Choice,
} from '../_ui/index.ts';
import { RECIPE_SCROLLS, type RecipeScrollKind } from './_recipes.ts';
import type { Houses } from '../housing/houses.ts';
import type { Recipes } from './recipes.ts';

/**
 * The recipe book, Endless Journey's (Publish 103, 4 December 2018: one of
 * the 2018 holiday gift's three, game/features/holiday-gifts/index.ts): "Functions similar to a
 * Bulk Order Deed book" and "Has a variety of sort functions and support for
 * selling recipes".
 *
 * - Recipe scrolls are dropped on it in its owner's pack, or on it locked
 *   down (1158823 otherwise); anything else is refused (1158825). Each is
 *   counted by its number (1158826), the scroll used up. It holds any number.
 * - Double-clicked within two paces (1019045), it lists every recipe scroll
 *   of the world's era, ten to a page (1158810): its number, what it teaches,
 *   its expansion (1158814), its trade (1158816) and how many it holds
 *   (1062217). Within reach, in the pack or locked down by one allowed to use
 *   it, a scroll held is taken out into the pack (1158820; 1158819 with no
 *   room, 1158821 for one it holds none of).
 * - In the pack each line may be priced (1062383; up to 250,000,000,
 *   1062390; 1158822). On a player vendor, a customer may buy a priced
 *   recipe of those it holds (1019070, 1074560, 1019071), from the gold in
 *   the pack or else the bank, the gold held for the vendor's owner as for
 *   any sale ("player-vendor.sold").
 * - Set Filter (1062476) sorts it by trade (Blacksmith, Tailor, Fletching,
 *   Carpentry with Masonry, Inscription, Cooking, Alchemy, Tinkering,
 *   Cartography), by expansion and by amount: Owned (1158815) for those it
 *   holds, Unknown (1074235) for those the reader has not learnt. The filter
 *   is the book's, or with Set Your Filter the reader's own.
 * - Its menu in the pack names it (1062479, 1158827), shown on its tooltip
 *   with its count (1158849, 1062481). Locked down, the house's owner or
 *   whoever locked it down sets who may use it (Set Access Level, co-owners
 *   at first; 1061637 for anyone else).
 *
 * What is done differently: the reference's filter for Unknown does nothing;
 * here it shows what the reader has not learnt (recipes.ts). The expansion
 * filter offers High Seas and Endless Journey besides the three the client's
 * window names, each scroll being of one of them (_recipes.ts). Offered as
 * "recipe-books".
 */

const LOOKS = [0xa266, 0xa267];
const SCROLL = 0x2831;
const MOST_PRICE = 250_000_000;
const LINES = 10;
const LABEL = 0x7fff;
const PICKED = 16927;
const BOOK_WINDOW = windowKind(0x7c50, import.meta.url, 'the recipe book and its filter'),
  BUY_WINDOW = windowKind(0x7c51, import.meta.url, 'buying a recipe from a vendor'),
  ACCESS_WINDOW = windowKind(0x7c52, import.meta.url, "the recipe book's Set Access");

/** Each trade's words, and the filter's choice that picks it. */
const TRADES: Readonly<Record<string, readonly [cliloc: number, filter: number]>> = {
  Blacksmithy: [1150187, 1],
  Tailoring: [1150188, 2],
  BowFletching: [1044068, 3],
  Carpentry: [1002054, 4],
  Masonry: [1072392, 4],
  Inscription: [1002090, 5],
  Cooking: [1002063, 6],
  Alchemy: [1002000, 7],
  Tinkering: [1002162, 8],
  Cartography: [1002057, 9],
};
const SKILL_FILTERS: readonly (readonly [number, number])[] = [
  [1062229, 0], // All
  [1150187, 1], // Blacksmith
  [1150188, 2], // Tailor
  [1044068, 3], // Fletching
  [1002054, 4], // Carpentry
  [1002090, 5], // Inscription
  [1002063, 6], // Cooking
  [1002000, 7], // Alchemy
  [1002162, 8], // Tinkering
  [1002057, 9], // Cartography
];
/** Each expansion's words in the window (Endless Journey's has none of the client's), and the filter's choice. */
const EXPANSIONS: readonly (readonly [EraKey, number | string, number])[] = [
  ['ml', 1158817, 1], // Mondain's Legacy
  ['sa', 1095190, 2], // Stygian Abyss
  ['hs', 1149819, 4], // High Seas
  ['tol', 1158818, 3], // Time of Legends
  ['ej', 'Endless Journey', 5],
];
const AMOUNT_FILTERS: readonly (readonly [number, number])[] = [
  [1062229, 0], // All
  [1158815, 1], // Owned
  [1074235, 2], // Unknown
];

interface Filter {
  skill: number;
  expansion: number;
  amount: number;
}
const NO_FILTER: Filter = { skill: 0, expansion: 0, amount: 0 };
type FilterKey = keyof Filter;
type Level = 'owner' | 'co-owner' | 'friend' | 'guild' | 'anyone';
type Menu = { cliloc: number; range: number; run: () => void }[];
type BookPress = 'filter' | 'exit' | { page: number } | { take: number } | { price: number };
type FilterPress = 'book' | 'own' | 'clear' | 'apply' | { key: FilterKey; choice: number };

interface Vendors {
  wares(thing: Thing): { vendor: Being; price?: number } | undefined;
  sold(
    vendor: Being,
    buyer: Being,
    price: number,
    thing: { serial: number; itemId: number; amount: number },
  ): void;
}
interface Bank {
  balance(owner: Being): number;
  takeFromBank(owner: Being, amount: number): boolean;
}
interface GuildRanks {
  rankOf?(serial: number): number | undefined;
}

export interface RecipeBooks {
  open(book: Thing, by: Being): void;
  receive(book: Thing, given: Thing, by: Being): boolean;
  tooltip(book: Thing): TooltipLine[];
  thingMenu(viewer: Being, thing: Thing): Menu;
  /** How many of each scroll a book holds, by number. */
  countsOf(book: Thing): Readonly<Record<string, number>>;
  /** Takes one scroll of a number out into someone's pack: what was made, or nothing. */
  takeOut(book: Thing, by: Being, id: number): Thing | undefined;
}

/** A number, as a price prompt reads one: 0 for anything else. */
function toInt(text: string): number {
  const digits = /^\s*([+-]?\d+)\s*$/.exec(text)?.[1];
  const value = digits === undefined ? NaN : Number(digits);
  return Number.isFinite(value) && Math.abs(value) <= 0x7fffffff ? value : 0;
}
const fixHtml = (text: string): string =>
  text.replaceAll('<', '(').replaceAll('>', ')').replaceAll('#', '-');

// ---- the windows, each drawn from what it shows ------------------------------------------

/** One line of the book: a scroll of the era, how many it holds and its price (0 for none). */
export interface BookLine {
  id: number;
  cliloc: number;
  since: EraKey;
  trade: string;
  count: number;
  price: number;
}

/** What the book's window shows: whose filter is in force, what may be done, and a page of its lines. */
export interface BookView {
  /** No filter, the book's, or the reader's own. */
  using: 'none' | 'book' | 'own';
  /** Each line has a Drop (in the pack, or locked down in a house). */
  canTake: boolean;
  /** Prices are set, in the pack. */
  canSetPrice: boolean;
  /** Recipes are bought, on a vendor not for sale. */
  canBuy: boolean;
  /** The page shown, from 0, of so many. */
  page: number;
  pages: number;
  /** The lines on the page shown. */
  lines: readonly BookLine[];
}

/** The book's window: its heads, its filter, a page of scrolls (each with a Drop and a price as it may), and the paging. */
function bookSheet(view: BookView): Sheet<BookPress> {
  const { canTake, canSetPrice, canBuy, page: at, pages } = view;
  const priced = canSetPrice || canBuy;
  const width = priced ? 600 : 516;
  const sheet = new Sheet<BookPress>({
    width: width + 20,
    height: 460,
    frame: 0,
    kind: BOOK_WINDOW,
    at: [12, 24],
  })
    .panel(10, 10, width, 439, 5054)
    .tiled(18, 20, width - 17, 420, 2624)
    .alpha(18, 20, width - 17, 420)
    .cliloc(266, 32, 200, 32, 1158810, LABEL) // Recipe Book
    .cliloc(147, 64, 200, 32, 1062214, LABEL) // Item
    .cliloc(246, 64, 200, 32, 1158814, LABEL) // Expansion
    .cliloc(336, 64, 200, 32, 1158816, LABEL) // Crafting
    .cliloc(429, 64, 100, 32, 1062217, LABEL) // Amount
    .cliloc(70, 32, 200, 32, 1062476, LABEL) // Set Filter
    .button(35, 32, 'filter', [4005, 4007])
    .cliloc(
      priced ? 470 : 386,
      32,
      120,
      32,
      view.using === 'none' ? 1062475 : view.using === 'own' ? 1062451 : 1062230,
      PICKED,
    ) // Using No Filter / Using Your Filter / Using Book Filter
    .button(375, 416, 'exit', [4017, 4018])
    .cliloc(410, 416, 120, 20, 1011441, LABEL); // EXIT
  if (canTake) sheet.cliloc(26, 64, 50, 32, 1062212, LABEL); // Drop
  if (priced) {
    sheet.cliloc(516, 64, 200, 32, 1062218, LABEL); // Price
    sheet.cliloc(576, 64, 200, 32, canBuy ? 1062219 : 1062227, LABEL); // Buy / Set
  }
  pageButtons(
    sheet,
    { page: at, hasPrevious: at > 0, hasNext: at < pages - 1 },
    {
      previous: {
        x: 75,
        y: 416,
        art: [4014, 4016],
        label: { x: 110, y: 416, cliloc: 1011067, width: 150, height: 20, color: LABEL }, // Previous page
      },
      next: {
        x: 225,
        y: 416,
        art: [4005, 4007],
        label: { x: 260, y: 416, cliloc: 1011066, width: 150, height: 20, color: LABEL }, // Next page
      },
    },
    (to) => ({ page: to }),
  );
  view.lines.forEach((scroll, line) => {
    const y = 96 + line * 32;
    if (canTake) sheet.button(35, y + 2, { take: scroll.id }, [5602, 5606]);
    sheet.text(61, y, String(scroll.id), 0x480).cliloc(103, y, 130, 32, scroll.cliloc, LABEL);
    const era = EXPANSIONS.find(([key]) => key === scroll.since)?.[1];
    if (typeof era === 'number') sheet.cliloc(235, y, 80, 32, era, LABEL);
    else if (era) sheet.text(235, y, era, 0x480);
    const trade = TRADES[scroll.trade]?.[0];
    if (trade) sheet.cliloc(316, y, 100, 20, trade, LABEL);
    sheet.text(421, y, String(scroll.count), 0x480);
    if (canSetPrice || (canBuy && scroll.price > 0 && scroll.count > 0))
      sheet
        .button(579, y + 2, { price: scroll.id }, [2117, 2118])
        .text(495, y, scroll.price.toLocaleString('en-US'), 1152);
  });
  return sheet;
}

/** What the filter's window shows: the filter in force, and whether it is the reader's own. */
export interface FilterView {
  filter: Filter;
  own: boolean;
}

/** The filter's window: a trade, an expansion and an amount to pick, whose filter it is, Clear and APPLY. */
function filterSheet({ filter: f, own }: FilterView): Sheet<FilterPress> {
  const sheet = new Sheet<FilterPress>({
    width: 620,
    height: 400,
    frame: 0,
    kind: BOOK_WINDOW,
    at: [12, 24],
  })
    .panel(10, 10, 600, 380, 5054)
    .tiled(18, 20, 583, 361, 2624)
    .alpha(18, 20, 583, 361)
    .cliloc(270, 32, 200, 32, 1062223, LABEL) // Filter Preference
    .cliloc(26, 64, 120, 32, 1158816, LABEL); // Crafting
  const row = (
    y: number,
    choices: readonly (readonly [number | string, number])[],
    key: FilterKey,
  ): void =>
    choices.forEach(([words, choice], i) => {
      const at = y + Math.floor(i / 4) * 32;
      const x = 25 + (i % 4) * 125;
      const lit = f[key] === choice;
      sheet.button(x, at, { key, choice }, [4005, 4007]);
      if (typeof words === 'number') sheet.cliloc(x + 35, at, 80, 32, words, lit ? PICKED : LABEL);
      else sheet.text(x + 35, at, words, lit ? 0x35 : 0x480);
    });
  row(96, SKILL_FILTERS, 'skill');
  sheet.cliloc(26, 192, 120, 42, 1158814, LABEL); // Expansion
  row(
    224,
    [[1062229, 0], ...EXPANSIONS.map(([, words, choice]) => [words, choice] as const)],
    'expansion',
  );
  sheet.cliloc(26, 288, 120, 32, 1062217, LABEL); // Amount
  row(320, AMOUNT_FILTERS, 'amount');
  return sheet
    .cliloc(75, 352, 120, 32, 1062477, own ? LABEL : PICKED) // Set Book Filter
    .button(40, 352, 'book', [4005, 4007])
    .cliloc(235, 352, 120, 32, 1062478, own ? PICKED : LABEL) // Set Your Filter
    .button(200, 352, 'own', [4005, 4007])
    .cliloc(405, 352, 120, 32, 1062231, LABEL) // Clear Filter
    .button(370, 352, 'clear', [4005, 4007])
    .cliloc(540, 352, 50, 32, 1011046, LABEL) // APPLY
    .button(505, 352, 'apply', [4017, 4018]);
}

/** Buying a recipe from a vendor: its price, OKAY or CANCEL. */
function buySheet(price: number): Sheet<boolean> {
  return new Sheet<boolean>({ width: 410, height: 170, frame: 0, kind: BUY_WINDOW, at: [100, 200] })
    .panel(100, 10, 300, 150, 5054)
    .cliloc(125, 20, 250, 24, 1019070) // You have agreed to purchase:
    .cliloc(125, 45, 250, 24, 1074560) // recipe scroll
    .cliloc(125, 70, 250, 24, 1019071) // for the amount of:
    .text(125, 95, String(price), 0)
    .button(250, 130, false, [4005, 4007])
    .cliloc(282, 130, 100, 24, 1011012) // CANCEL
    .button(120, 130, true, [4005, 4007])
    .cliloc(152, 130, 100, 24, 1011036); // OKAY
}

/** The levels a book's access may be set to: Guild Members offered to an owner who ranks in a guild. */
const accessChoices = (guildOffered: boolean): readonly Choice<Level>[] => [
  ['owner', 1061277], // Owner Only
  ['co-owner', 1061278], // Co-Owners
  ['friend', 1061279], // Friends
  ...(guildOffered ? [['guild', 1063455] as const] : []), // Guild Members
  ['anyone', 1061626], // Anyone
];

/** The book's Set Access window, the level in force lit, the house's owner named. */
const accessSheet = (now: Level, owner: string, guildOffered: boolean) =>
  accessWindow({
    look: 'house',
    kind: ACCESS_WINDOW,
    choices: accessChoices(guildOffered),
    now,
    owner,
    extra: guildOffered ? 20 : 0,
  });

// ---- previews ----------------------------------------------------------------------------

/** Every scroll there is, in order, as the book lists them. */
const ALL_SCROLLS = [...RECIPE_SCROLLS.values()].sort((a, b) => a.id - b.id);
/** A sample book's view: a page of every scroll, some held and some priced. */
const sampleBook = (more: Partial<BookView> & { page?: number } = {}): BookView => {
  const page = more.page ?? 0;
  const lines = ALL_SCROLLS.slice(page * LINES, page * LINES + LINES).map((one, i) => ({
    id: one.id,
    cliloc: one.cliloc,
    since: one.since,
    trade: one.trade,
    count: i % 3 === 0 ? 0 : i,
    price: i % 4 === 1 ? 1_250 * (i + 1) : 0,
  }));
  return {
    using: 'none',
    canTake: true,
    canSetPrice: true,
    canBuy: false,
    page,
    pages: Math.ceil(ALL_SCROLLS.length / LINES),
    lines,
    ...more,
  };
};
const LAST_PAGE = Math.ceil(ALL_SCROLLS.length / LINES) - 1;
/** Cooking's scrolls that a book holds: a book filtered to Cooking and Owned, its one page. */
const filtered = (): BookLine[] =>
  ALL_SCROLLS.filter((one) => one.trade === 'Cooking')
    .slice(0, 4)
    .map((one, i) => ({ ...one, count: i + 1, price: 0 }));
const bookLeads = (pressed: unknown) => {
  if (pressed === 'filter') return { window: 'recipe book filter', preview: "the book's" };
  if (typeof pressed !== 'object' || pressed === null) return undefined;
  if ('page' in pressed)
    return (pressed as { page: number }).page === 0 ? 'in the pack' : 'the last page';
  if ('price' in pressed) return { window: 'recipe book purchase', preview: 'a recipe' };
  return undefined;
};

previews(
  'recipe book',
  {
    'in the pack': { draw: () => bookSheet(sampleBook()), leads: bookLeads },
    'the last page': {
      draw: () => bookSheet(sampleBook({ page: LAST_PAGE })),
      leads: bookLeads,
    },
    "the book's filter": {
      draw: () => bookSheet(sampleBook({ using: 'book', pages: 1, lines: filtered() })),
      leads: bookLeads,
    },
    "the reader's filter, nothing left": {
      draw: () => bookSheet(sampleBook({ using: 'own', pages: 1, lines: [] })),
      leads: bookLeads,
    },
    'locked down in a house': {
      draw: () => bookSheet(sampleBook({ canSetPrice: false })),
      leads: bookLeads,
    },
    'on a vendor': {
      draw: () => bookSheet(sampleBook({ canTake: false, canSetPrice: false, canBuy: true })),
      leads: bookLeads,
    },
  },
  {
    description:
      "Endless Journey's recipe book double-clicked: every recipe scroll of the era, ten to a page, with how many it holds, taken out, priced in the pack, or bought from a vendor.",
    file: import.meta.url,
  },
);

const filterLeads = (pressed: unknown) =>
  pressed === 'apply'
    ? { window: 'recipe book', preview: "the book's filter" }
    : pressed === 'own'
      ? "the reader's own"
      : pressed === 'book' || pressed === 'clear'
        ? "the book's"
        : undefined;

previews(
  'recipe book filter',
  {
    "the book's": {
      draw: () => filterSheet({ filter: { skill: 6, expansion: 0, amount: 1 }, own: false }),
      leads: filterLeads,
    },
    "the reader's own": {
      draw: () => filterSheet({ filter: { skill: 0, expansion: 0, amount: 2 }, own: true }),
      leads: filterLeads,
    },
    none: { draw: () => filterSheet({ filter: { ...NO_FILTER }, own: false }), leads: filterLeads },
  },
  {
    description:
      "The recipe book's Set Filter: by trade, by expansion and by amount (Owned, or Unknown to the reader), the book's filter or the reader's own.",
    file: import.meta.url,
  },
);

previews(
  'recipe book purchase',
  { 'a recipe': () => buySheet(1_250_000) },
  {
    description: 'A priced recipe chosen in a recipe book on a player vendor: OKAY buys it.',
    file: import.meta.url,
  },
);

previews(
  'recipe book access',
  {
    'co-owners': () => accessSheet('co-owner', sample.name(0), false),
    'guild members offered': () => accessSheet('guild', sample.name(1), true),
  },
  {
    description: "A locked-down recipe book's Set Access Level, set by the house's owner.",
    file: import.meta.url,
  },
);

const books = system(
  'recipe-books',
  ({ engine, shard, provide, use }) => {
    const vendors = (): Vendors | undefined => use<Vendors>('player-vendors');
    const houses = (): Houses | undefined => use<Houses>('houses');
    const bank = (): Bank | undefined => use<Bank>('trade');
    const recipes = (): Recipes | undefined => use<Recipes>('recipes');

    const countsOf = (book: Thing): Record<string, number> =>
      (book.data['recipes'] as Record<string, number> | undefined) ?? {};
    const pricesOf = (book: Thing): Record<string, number> =>
      (book.data['prices'] as Record<string, number> | undefined) ?? {};
    const countOf = (book: Thing, id: number): number => countsOf(book)[String(id)] ?? 0;
    const setCount = (book: Thing, id: number, count: number): void => {
      const next = { ...countsOf(book) };
      if (count > 0) next[String(id)] = count;
      else delete next[String(id)];
      book.set('recipes', next);
    };
    const total = (book: Thing): number =>
      Object.values(countsOf(book)).reduce((sum, n) => sum + n, 0);
    /** The scrolls of the world's era, in order. */
    const scrolls = (): RecipeScrollKind[] =>
      [...RECIPE_SCROLLS.values()]
        .filter((one) => engine.era.atLeast(one.since))
        .sort((a, b) => a.id - b.id);
    const inPack = (book: Thing, by: Being): boolean =>
      by.pack !== undefined && book.isWithin(by.pack);
    const levelOf = (book: Thing): Level => (book.data['level'] as Level | undefined) ?? 'co-owner';

    // ---- where it is, and who may use it -----------------------------------------------

    function groundOf(book: Thing): Required<Pick<Spot, 'map' | 'x' | 'y'>> | undefined {
      let at: Thing = book;
      while (at.container) at = at.container;
      return at.spot && at.map !== undefined && !at.holder
        ? { map: at.map, x: at.spot.x, y: at.spot.y }
        : undefined;
    }
    function lockedIn(book: Thing): { serial: number; owner: number } | undefined {
      const ground = groundOf(book);
      return typeof book.data['lockedDown'] === 'number' && ground
        ? engine.houseAt(ground)
        : undefined;
    }
    function ownsLockdown(by: Being, book: Thing, house: number): boolean {
      if (houses()?.owns(by, house)) return true;
      const locker = book.data['lockedDown'];
      return (
        locker === by.serial ||
        (by.account !== undefined &&
          typeof locker === 'number' &&
          engine.charactersOf(by.account).includes(locker))
      );
    }
    function mayUse(book: Thing, by: Being): boolean {
      const house = lockedIn(book);
      if (!house || by.isStaff || ownsLockdown(by, book, house.serial)) return true;
      return houses()?.secureAccess(by, house.serial, levelOf(book)) === true;
    }
    function within(book: Thing, by: Being): boolean {
      const holder = book.holder;
      if (holder) return holder.is(by) || (holder.map === by.map && by.distanceTo(holder) <= 2);
      const ground = groundOf(book);
      return ground !== undefined && ground.map === by.map && by.distanceTo(ground) <= 2;
    }

    // ---- the filter -------------------------------------------------------------------

    const ownFilter = (by: Being): boolean => by.saved['recipeBookOwnFilter'] === true;
    const filterOf = (book: Thing, by: Being): Filter => ({
      ...NO_FILTER,
      ...((ownFilter(by) ? by.saved['recipeBookFilter'] : book.data['filter']) as
        Partial<Filter> | undefined),
    });
    const setFilter = (book: Thing, by: Being, f: Filter): void => {
      if (ownFilter(by)) by.save('recipeBookFilter', { ...f });
      else book.set('filter', { ...f });
    };
    const isDefault = (f: Filter): boolean => f.skill === 0 && f.expansion === 0 && f.amount === 0;
    function passes(f: Filter, book: Thing, by: Being, scroll: RecipeScrollKind): boolean {
      if (f.skill !== 0 && TRADES[scroll.trade]?.[1] !== f.skill) return false;
      if (
        f.expansion !== 0 &&
        EXPANSIONS.find(([era]) => era === scroll.since)?.[2] !== f.expansion
      )
        return false;
      if (f.amount === 1 && countOf(book, scroll.id) === 0) return false;
      if (f.amount === 2 && recipes()?.knows(by, scroll.label) === true) return false;
      return true;
    }

    // ---- scrolls in and out ------------------------------------------------------------

    function receive(book: Thing, given: Thing, by: Being): boolean {
      if (!inPack(book, by) && typeof book.data['lockedDown'] !== 'number') {
        by.tellCliloc(1158823); // You must have the book in your backpack to add recipes to it.
        return false;
      }
      const id = given.kind === 'recipe scroll' ? Number(given.data['recipe']) : NaN;
      if (!RECIPE_SCROLLS.has(id)) {
        by.tellCliloc(1158825); // That is not a recipe.
        return false;
      }
      if (!mayUse(book, by)) {
        by.tellCliloc(1061637); // You are not allowed to access this.
        return false;
      }
      setCount(book, id, countOf(book, id) + 1);
      by.tellCliloc(1158826); // Recipe added to the book.
      engine.announce('recipe-book.added', {
        ...engine.describe(by),
        book: book.serial,
        recipe: id,
      });
      if (by.isPlayer) show(book, by);
      return true;
    }

    function takeOut(book: Thing, by: Being, id: number): Thing | undefined {
      if (countOf(book, id) <= 0) return void by.tellCliloc(1158821); // The recipe selected is not available.
      if (!by.pack?.fits(SCROLL, 1)) return void by.tellCliloc(1158819); // There is not enough room in your backpack for the recipe.
      const scroll = by.pack.add('recipe scroll', 1, { apart: true });
      if (!scroll) return void by.tellCliloc(1158819);
      scroll.set('recipe', id);
      setCount(book, id, countOf(book, id) - 1);
      by.tellCliloc(1158820); // The recipe has been placed in your backpack.
      return scroll;
    }

    // ---- the book's window ---------------------------------------------------------------

    function open(book: Thing, by: Being): void {
      if (!mayUse(book, by)) return by.tellCliloc(1061637, book); // You are not allowed to access this.
      if (!within(book, by)) return by.tellCliloc(1019045, by); // I can't reach that.
      if (by.isPlayer) show(book, by);
    }

    function show(book: Thing, by: Being, page = 0): void {
      const f = filterOf(book, by);
      const list = scrolls().filter((one) => passes(f, book, by, one));
      const pages = Math.max(1, Math.ceil(list.length / LINES));
      const at = Math.min(page, pages - 1);
      const wares = vendors()?.wares(book);
      const canTake = inPack(book, by) || lockedIn(book) !== undefined;
      const canSetPrice = inPack(book, by);
      const canBuy = wares?.price !== undefined && wares.price < 0;
      const prices = pricesOf(book);
      const sheet = bookSheet({
        using: isDefault(f) ? 'none' : ownFilter(by) ? 'own' : 'book',
        canTake,
        canSetPrice,
        canBuy,
        page: at,
        pages,
        lines: list.slice(at * LINES, at * LINES + LINES).map((scroll) => ({
          id: scroll.id,
          cliloc: scroll.cliloc,
          since: scroll.since,
          trade: scroll.trade,
          count: countOf(book, scroll.id),
          price: prices[String(scroll.id)] ?? 0,
        })),
      });
      sheet.showThen(by, (answer) => {
        if (!answer || !book.exists) return;
        if (!within(book, by)) return by.tellCliloc(500446); // That is too far away.
        const pressed = answer.pressed;
        if (pressed === 'exit') return;
        if (pressed === 'filter') return showFilter(book, by);
        if ('page' in pressed) return show(book, by, pressed.page);
        if ('take' in pressed) {
          if (!mayUse(book, by)) return by.tellCliloc(1061637); // You are not allowed to access this.
          if (!inPack(book, by) && !lockedIn(book)) return;
          if (takeOut(book, by, pressed.take)) show(book, by, at);
          return;
        }
        if (inPack(book, by)) {
          by.tellCliloc(1062383); // Type in a price for the deed:
          return askPrice(book, by, pressed.price, at);
        }
        if (canBuy) offer(book, by, pressed.price, prices[String(pressed.price)] ?? 0, at);
      });
    }

    function askPrice(book: Thing, by: Being, id: number, page: number): void {
      by.promptThen((text) => {
        if (text === undefined || !book.exists || !inPack(book, by)) return;
        const price = toInt(text);
        if (price < 0 || price > MOST_PRICE) return by.tellCliloc(1062390); // The price you requested is outrageous!
        const next = { ...pricesOf(book) };
        if (price > 0) next[String(id)] = price;
        else delete next[String(id)];
        book.set('prices', next);
        by.tellCliloc(1158822); // Recipe price set.
        if (by.isPlayer) show(book, by, page);
      });
    }

    // ---- buying from a vendor ----------------------------------------------------------

    function offer(book: Thing, by: Being, id: number, price: number, page: number): void {
      if (price <= 0 || countOf(book, id) <= 0) return by.tellCliloc(1158821); // The recipe selected is not available.
      buySheet(price).showThen(by, (answer) => {
        if (answer?.pressed !== true) return by.tellCliloc(503207); // Cancelled purchase.
        buy(book, by, id, price, page);
      });
    }

    function buy(book: Thing, by: Being, id: number, offered: number, page: number): Thing | void {
      const wares = book.exists ? vendors()?.wares(book) : undefined;
      const vendor = wares?.vendor;
      if (!vendor || wares?.price === undefined || wares.price >= 0 || countOf(book, id) <= 0)
        return by.tellCliloc(1158821, vendor); // The recipe selected is not available.
      const price = pricesOf(book)[String(id)] ?? 0;
      if (price !== offered || price <= 0)
        return by.tell(
          'The price has been changed. If you like, you may offer to purchase the item again.',
        );
      const pack = by.pack;
      if (!pack?.fits(SCROLL, 1)) return by.tellCliloc(1158819); // There is not enough room in your backpack for the recipe.
      const paid =
        (pack.gold >= price && pack.takeGold(price)) ||
        ((bank()?.balance(by) ?? 0) >= price && bank()?.takeFromBank(by, price) === true);
      if (!paid) return by.tellCliloc(503205, vendor); // You cannot afford this item.
      const scroll = pack.add('recipe scroll', 1, { apart: true });
      scroll?.set('recipe', id);
      setCount(book, id, countOf(book, id) - 1);
      vendors()?.sold(vendor, by, price, {
        serial: scroll?.serial ?? 0,
        itemId: SCROLL,
        amount: 1,
      });
      by.refreshStatus();
      by.tellCliloc(1158820); // The recipe has been placed in your backpack.
      show(book, by, page);
      return scroll;
    }

    // ---- the filter's window -------------------------------------------------------------

    function showFilter(book: Thing, by: Being): void {
      const f = filterOf(book, by);
      filterSheet({ filter: f, own: ownFilter(by) }).showThen(by, (answer) => {
        if (!answer || !book.exists) return;
        const pressed = answer.pressed;
        switch (pressed) {
          case 'apply':
            return show(book, by);
          case 'book':
            by.save('recipeBookOwnFilter', undefined);
            return showFilter(book, by);
          case 'own':
            by.save('recipeBookOwnFilter', true);
            return showFilter(book, by);
          case 'clear':
            setFilter(book, by, { ...NO_FILTER });
            return showFilter(book, by);
        }
        setFilter(book, by, { ...f, [pressed.key]: pressed.choice });
        showFilter(book, by);
      });
    }

    // ---- its menu ------------------------------------------------------------------------

    function nameBook(book: Thing, by: Being): void {
      if (by.dead || !inPack(book, by)) return;
      by.tellCliloc(1062479); // Type in the new name of the book:
      by.promptThen((text) => {
        if (text === undefined || !book.exists || by.dead || !inPack(book, by)) return;
        const name = fixHtml(text.slice(0, 40).trim());
        book.set('bookName', name.length > 0 ? name : undefined);
        by.tellCliloc(1158827); // The recipe book's name has been changed.
      });
    }
    function securable(viewer: Being, book: Thing): { serial: number; owner: number } | undefined {
      const house = lockedIn(book);
      return house && ownsLockdown(viewer, book, house.serial) ? house : undefined;
    }
    function setLevel(by: Being, book: Thing): void {
      const house = securable(by, book);
      if (!house) return;
      const guildOffered =
        house.owner === by.serial && (use<GuildRanks>('guilds')?.rankOf?.(by.serial) ?? 0) >= 1;
      const owner = shard.nameOf(house.owner) ?? '';
      accessSheet(levelOf(book), owner, guildOffered).showThen(by, (answer) => {
        const level = answer?.pressed ?? levelOf(book);
        if (!book.exists || level === levelOf(book)) return by.tellCliloc(1061281); // Access level unchanged.
        book.set('level', level);
        by.tellCliloc(1061280); // New access level set.
      });
    }
    function thingMenu(viewer: Being, thing: Thing): Menu {
      if (thing.kind !== 'recipe book') return [];
      const menu: Menu = [];
      if (!viewer.dead && inPack(thing, viewer))
        menu.push({ cliloc: 3006216, range: 18, run: () => nameBook(thing, viewer) }); // Name Book
      if (securable(viewer, thing))
        menu.push({ cliloc: 3006203, range: 6, run: () => setLevel(viewer, thing) }); // Set Access Level
      return menu;
    }

    function tooltip(book: Thing): TooltipLine[] {
      const name = book.data['bookName'];
      return [
        { cliloc: 1158849, args: String(total(book)) }, // Recipes in book: ~1_val~
        ...(typeof name === 'string' && name.length > 0 ? [{ cliloc: 1062481, args: name }] : []), // Book Name: ~1_val~
      ];
    }

    provide('recipe-books', {
      open,
      receive,
      tooltip,
      thingMenu,
      countsOf,
      takeOut,
    } satisfies RecipeBooks);
  },
  {
    since: 'ej',
    about:
      "The recipe book, Endless Journey's (Publish 103): recipe scrolls kept by number, sorted by trade, expansion and amount, taken out, named, secured in a house and sold from a player vendor.",
  },
);

const service = (thing: Thing): RecipeBooks | undefined =>
  thing.engine.service<RecipeBooks>('recipe-books');

export default [
  books,
  item('recipe book', {
    graphic: LOOKS[0]!,
    alsoGraphics: [LOOKS[1]!],
    since: 'ej',
    onCreate(book) {
      book.set('cliloc', 1125598); // recipe book
      book.set('blessed', true);
      book.set('weight', 1);
    },
    onLook: () => ({ cliloc: 1125598 }),
    onUse: (book, by) => service(book)?.open(book, by),
    onReceive: (book, given, by) => service(book)?.receive(book, given, by) ?? false,
    tooltip: (book) => service(book)?.tooltip(book) ?? [],
  }),
];
