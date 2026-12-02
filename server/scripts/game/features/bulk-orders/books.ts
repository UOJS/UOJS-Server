import {
  item,
  system,
  type Being,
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
} from '../../_ui/index.ts';
import type { Order } from './index.ts';
import type { Houses } from '../../housing/houses.ts';

/**
 * The bulk order book, from Age of Shadows on, for the bulk orders this
 * server has (index.ts: small and large, for Blacksmithy and
 * Tailoring, and from Time of Legends for Alchemy, Carpentry, Cooking,
 * Fletching, Inscription and Tinkering too). A scribe makes one (game/crafting/crafting.ts,
 * by Inscription).
 *
 * Deeds are dropped on it, in its owner's pack (1062385) if the pack could
 * hold the deed, up to 500 of them (1062387); anything else is refused
 * (1062388). Each is kept as the order it was, and taken out again as that
 * order. Toward what a pack holds, the book counts as one thing more for every
 * five deeds in it. Double-clicked within two paces
 * (1019045), it lists its deeds ten lines to a page, a large order a line
 * for each thing it asks for: Small or Large, the item, its quality, its
 * material and how many are done of how many. In the pack, each has a button
 * to take it out into the pack (1045152; 503204 when there is no room) and
 * one to price it (1062383, and "Price all"); prices go up to 250,000,000
 * (1062390). The book is empty: 1062381.
 *
 * Set Filter shows only some deeds: small or large, normal or exceptional, a
 * trade or a material, an amount. The filter is the book's, or with Set Your
 * Filter the reader's own for every book they read, kept with them.
 *
 * Its menu, in the pack, names it (1062479), shown on its tooltip with its
 * count of deeds (1062344, 1062481). Locked down in a house, it is
 * securable: the house's owner, or whoever locked it down, sets who may read
 * it (Set Access Level, co-owners at first); anyone else is told 1061637.
 *
 * On a player vendor, not for sale (a book may be), customers may open it
 * and buy its priced deeds one by one: from the gold in their pack, or failing that their bank;
 * the gold is held for the vendor's owner.
 *
 * What is different here, and why:
 * - From Time of Legends (Publish 95: "New skills were added to the BOD book
 *   interface") the filter's list of materials is the newer one: each trade
 *   with its materials (a smith's and a tinker's iron and coloured metals, a
 *   tailor's cloth and leathers, a carpenter's and a bowyer's wood and
 *   coloured woods, and the alchemist's, scribe's and cook's), in a taller
 *   window. A filter chosen before carries over as the same choice. Before
 *   it the filter is the older one, laid out to fit its shorter list.
 * - Who may read a locked-down book is as for anything secured in a house
 *   (game/housing/houses.ts): Guild Members from Samurai Empire on, offered to an owner
 *   ranked above ronin in a guild, and nobody who has lately attacked
 *   another player, from Age of Shadows on.
 * - Closing the filter with a right-click does nothing, rather than counting
 *   as APPLY and opening the book. (A window put in place of another is
 *   closed in the same way here, which must not open the book again.)
 * - A book in a secure trade is not shown to the other trader: the script
 *   cannot see the trade from here.
 * - A commission vendor keeps its cut of a deed sold from a book, as of any
 *   other sale, rather than holding the whole price, and the sale is
 *   told as any other ("player-vendor.sold").
 *
 * The deeds, the filter, the name and the access level are kept on the book.
 * Offered as "bulk-order-books".
 */

const BOOK = 0x2259;
/** A bulk order deed's look from Age of Shadows on, for whether a pack has room for one. */
const DEED = 0x2258;
const MOST_DEEDS = 500;
const MOST_PRICE = 250_000_000;
/** Lines to a page of the book. */
const LINES = 10;
const LABEL = 0x7fff;
const PICKED = 16927;
/** The book's window and its filter's, which take each other's place, and the buying and access windows. */
const BOOK_WINDOW = windowKind(0x2259, import.meta.url, 'the bulk order book and its filter');
const BUY_WINDOW = windowKind(0x225a, import.meta.url, 'buying a deed from a vendor');
const ACCESS_WINDOW = windowKind(0x225b, import.meta.url, "the bulk order book's Set Access");

/** A book's filter: each 0 for all; `tol` where its material is of Time of Legends' list. */
interface Filter {
  type: number;
  quality: number;
  material: number;
  quantity: number;
  tol?: true;
}
const NO_FILTER: Filter = { type: 0, quality: 0, material: 0, quantity: 0 };
/** The filter's rows, by what each keeps. */
type FilterKey = 'type' | 'quality' | 'material' | 'quantity';

/** A deed in the book: the order it was, and its price on a vendor. */
export interface BookEntry {
  id: number;
  order: Order;
  price: number;
}

type Level = 'owner' | 'co-owner' | 'friend' | 'guild' | 'anyone';

/** A guild's rank, as the guilds of Samurai Empire keep it (game/social/guilds-se.ts): above ronin may offer Guild Members. */
interface GuildRanks {
  rankOf?(serial: number): number | undefined;
}

/** The coloured metals and leathers: the cliloc that names each, and the filter that picks it. */
const MATERIALS: Readonly<Record<string, readonly [cliloc: number, filter: number]>> = {
  'dull copper': [1018332, 4],
  'shadow iron': [1018333, 5],
  copper: [1018334, 6],
  bronze: [1018335, 7],
  golden: [1018336, 8],
  agapite: [1018337, 9],
  verite: [1018338, 10],
  valorite: [1018339, 11],
  spined: [1062236, 14],
  horned: [1062237, 15],
  barbed: [1062238, 16],
};
/** From Time of Legends: the woods' clilocs. */
const WOOD_WORDS: Readonly<Record<string, number>> = {
  oak: 1071428,
  ash: 1071429,
  yew: 1071430,
  heartwood: 1071432,
  bloodwood: 1071431,
  frostwood: 1071433,
};
/** From Time of Legends: the filter's materials, each trade's from its own number. */
const TOL_MATERIAL_FILTERS: readonly (readonly [number, number])[] = [
  [1044067, 1], // Blacksmithy
  [1062226, 9], // Iron
  [1018332, 10], // Dull Copper
  [1018333, 11], // Shadow Iron
  [1018334, 12], // Copper
  [1018335, 13], // Bronze
  [0, 0],
  [1018336, 14], // Golden
  [1018337, 15], // Agapite
  [1018338, 16], // Verite
  [1018339, 17], // Valorite
  [0, 0],
  [1044094, 2], // Tailoring
  [1044286, 18], // Cloth
  [1062235, 19], // Leather
  [1062236, 20], // Spined
  [1062237, 21], // Horned
  [1062238, 22], // Barbed
  [1044097, 3], // Tinkering
  [1062226, 23], // Iron
  [1018332, 24], // Dull Copper
  [1018333, 25], // Shadow Iron
  [1018334, 26], // Copper
  [1018335, 27], // Bronze
  [0, 0],
  [1018336, 28], // Golden
  [1018337, 29], // Agapite
  [1018338, 30], // Verite
  [1018339, 31], // Valorite
  [0, 0],
  [1044071, 4], // Carpentry
  [1079435, 32], // Wood
  [1071428, 33], // Oak
  [1071429, 34], // Ash
  [1071430, 35], // Yew
  [0, 0],
  [0, 0],
  [1071431, 36], // Bloodwood
  [1071432, 37], // Heartwood
  [1071433, 38], // Frostwood
  [0, 0],
  [0, 0],
  [1044068, 5], // Fletching
  [1079435, 39], // Wood
  [1071428, 40], // Oak
  [1071429, 41], // Ash
  [1071430, 42], // Yew
  [0, 0],
  [0, 0],
  [1071431, 43], // Bloodwood
  [1071432, 44], // Heartwood
  [1071433, 45], // Frostwood
  [0, 0],
  [0, 0],
  [1044060, 6], // Alchemy
  [0, 0],
  [0, 0],
  [0, 0],
  [0, 0],
  [0, 0],
  [1044083, 7], // Inscription
  [0, 0],
  [0, 0],
  [0, 0],
  [0, 0],
  [0, 0],
  [1044073, 8], // Cooking
];
/** The old list's material numbers, as Time of Legends' list has them. */
const OLD_TO_TOL: Readonly<Record<number, number>> = {
  1: 1,
  2: 2,
  3: 9,
  4: 10,
  5: 11,
  6: 12,
  7: 13,
  8: 14,
  9: 15,
  10: 16,
  11: 17,
  12: 18,
  13: 19,
  14: 20,
  15: 21,
  16: 22,
};
/** From Time of Legends: each trade's filter, and the numbers of its materials: plain (iron or wood), then the first coloured one. */
const TOL_TRADE_FILTERS: Readonly<
  Record<string, { trade: number; plain?: number; first?: number }>
> = {
  Blacksmith: { trade: 1, plain: 9, first: 10 },
  Tailoring: { trade: 2 },
  Tinkering: { trade: 3, plain: 23, first: 24 },
  Carpentry: { trade: 4, plain: 32, first: 33 },
  Fletching: { trade: 5, plain: 39, first: 40 },
  Alchemy: { trade: 6 },
  Inscription: { trade: 7 },
  Cooking: { trade: 8 },
};
const TOL_METALS = [
  'dull copper',
  'shadow iron',
  'copper',
  'bronze',
  'golden',
  'agapite',
  'verite',
  'valorite',
];
/** The woods in the filter's order (bloodwood before heartwood, as the list has them). */
const TOL_WOODS = ['oak', 'ash', 'yew', 'bloodwood', 'heartwood', 'frostwood'];

/** The filter's lists, before the newer system: the cliloc of each choice and its value; 0 is a blank. */
const TYPE_FILTERS: readonly (readonly [number, number])[] = [
  [1062229, 0], // All
  [1062224, 1], // Small
  [1062225, 2], // Large
];
const QUALITY_FILTERS: readonly (readonly [number, number])[] = [
  [1062229, 0], // All
  [1011542, 1], // Normal
  [1060636, 2], // Exceptional
];
const MATERIAL_FILTERS: readonly (readonly [number, number])[] = [
  [1044067, 1], // Blacksmithy
  [1062226, 3], // Iron
  [1018332, 4], // Dull Copper
  [1018333, 5], // Shadow Iron
  [1018334, 6], // Copper
  [1018335, 7], // Bronze
  [0, 0],
  [1018336, 8], // Golden
  [1018337, 9], // Agapite
  [1018338, 10], // Verite
  [1018339, 11], // Valorite
  [0, 0],
  [1044094, 2], // Tailoring
  [1044286, 12], // Cloth
  [1062235, 13], // Leather
  [1062236, 14], // Spined
  [1062237, 15], // Horned
  [1062238, 16], // Barbed
];
const AMOUNT_FILTERS: readonly (readonly [number, number])[] = [
  [1062229, 0], // All
  [1049706, 1], // 10
  [1016007, 2], // 15
  [1062239, 3], // 20
];
const TYPE_X = [0, 75, 170];
const AMOUNT_X = [0, 75, 180, 275];
const MATERIAL_X = [0, 108, 212, 307, 392, 487];
const SMALL_WIDTHS = [50, 50, 70, 50];
const LARGE_WIDTHS = [80, 60, 60, 60, 60, 60];

interface BulkOrders {
  orderOf(deed: Thing): Order | undefined;
  deedFor(who: Being, order: Order): Thing | undefined;
}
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
type Menu = { cliloc: number; range: number; run: () => void }[];

export interface BulkOrderBooks {
  /** Double-clicked: its deeds, if it has any and may be read. */
  open(book: Thing, by: Being): void;
  /** Something dropped on it: whether it took it. */
  receive(book: Thing, given: Thing, by: Being): boolean;
  tooltip(book: Thing): TooltipLine[];
  thingMenu(viewer: Being, thing: Thing): Menu;
  /** The deeds in a book, in order. */
  entriesOf(book: Thing): readonly BookEntry[];
}

// ---- parts of a window -----------------------------------------------------------------

/** What the book's buttons stand for. */
type BookPress =
  'filter' | 'exit' | 'all' | { page: number } | { drop: number } | { price: number };
/** What the filter's buttons stand for: a choice of one of its rows, or one of its own. */
type FilterPress = 'book' | 'own' | 'clear' | 'apply' | { key: FilterKey; choice: number };

/** The flourishes in the corners of the book's windows. */
function corners<T>(sheet: Sheet<T>, right: number, bottom: number): void {
  for (const [x, y] of [
    [5, 5],
    [right, 5],
    [5, bottom],
    [right, bottom],
  ] as const)
    sheet.picture(x, y, 10460);
}

/** A number, as the price prompt reads one (decimal, or hex after 0x): 0 for anything else. */
function toInt32(text: string): number {
  if (text.startsWith('0x')) {
    const hex = /^\s*([0-9a-f]+)\s*$/i.exec(text.slice(2))?.[1];
    const value = hex === undefined ? NaN : parseInt(hex, 16);
    return Number.isFinite(value) && value <= 0xffffffff ? value | 0 : 0;
  }
  const digits = /^\s*([+-]?\d+)\s*$/.exec(text)?.[1];
  const value = digits === undefined ? NaN : Number(digits);
  return Number.isFinite(value) && value >= -0x80000000 && value <= 0x7fffffff ? value : 0;
}
/** No markup in a name. */
const fixHtml = (text: string): string =>
  text.replaceAll('<', '(').replaceAll('>', ')').replaceAll('#', '-');

// ---- the windows, each drawn from what it shows -------------------------------------------

/** A deed on the book's page: where it is in the list shown, Large or Small, its price, the lines it takes, and a line for each thing it asks for. */
export interface DeedView {
  index: number;
  large: boolean;
  price: number;
  /** The lines it takes on the page (a rule is drawn under it). */
  height: number;
  /** Each thing it asks for: the thing's words, its quality, its material's words, and how many are done of how many. */
  items: readonly {
    cliloc: number;
    exceptional: boolean;
    material?: number;
    done: number;
    amount: number;
  }[];
}

/** What the book's window shows: whose filter is in force, what may be done, the page and the deeds on it. */
export interface BookView {
  /** No filter, the book's, or the reader's own. */
  using: 'none' | 'book' | 'own';
  /** In the pack: each deed may be taken out and priced. */
  canDrop: boolean;
  /** The price column is shown: in the pack, or on a vendor. */
  canPrice: boolean;
  /** On a vendor not for sale: priced deeds are bought. */
  canBuy: boolean;
  page: number;
  hasNext: boolean;
  /** The deeds on the page that pass the filter. */
  deeds: readonly DeedView[];
}

/** The book's window: its heads and filter, a page of deeds (a line for each thing asked for), and the paging. */
function bookSheet(view: BookView): Sheet<BookPress> {
  const { canDrop, canPrice, canBuy, page } = view;
  const width = canPrice ? 600 : 516;
  const sheet = new Sheet<BookPress>({
    width: width + 20,
    height: 460,
    frame: 0,
    kind: BOOK_WINDOW,
    at: [Math.trunc((624 - width) / 2), 24],
  })
    .panel(10, 10, width, 439, 5054)
    .tiled(18, 20, width - 17, 420, 2624);
  // The columns' backings.
  if (canPrice) sheet.tiled(573, 64, 24, 352, 200).tiled(493, 64, 78, 352, 1416);
  if (canDrop) sheet.tiled(24, 64, 32, 352, 1416);
  sheet
    .tiled(58, 64, 36, 352, 200)
    .tiled(96, 64, 133, 352, 1416)
    .tiled(231, 64, 80, 352, 200)
    .tiled(313, 64, 100, 352, 1416)
    .tiled(415, 64, 76, 352, 200);
  // A rule under each deed.
  let line = 0;
  for (const deed of view.deeds) {
    sheet.tiled(24, 94 + line * 32, canPrice ? 573 : 489, 2, 2624);
    line += deed.height;
  }
  sheet.alpha(18, 20, width - 17, 420);
  corners(sheet, width - 15, 424);
  sheet
    .cliloc(canPrice ? 266 : 224, 32, 200, 32, 1062220, LABEL) // Bulk Order Book
    .cliloc(63, 64, 70, 32, 1062213, LABEL) // Type
    .cliloc(147, 64, 70, 32, 1062214, LABEL) // Item
    .cliloc(246, 64, 70, 32, 1062215, LABEL) // Quality
    .cliloc(336, 64, 70, 32, 1062216, LABEL) // Material
    .cliloc(429, 64, 70, 32, 1062217, LABEL) // Amount
    .button(35, 32, 'filter', [4005, 4007])
    .cliloc(70, 32, 200, 32, 1062476, LABEL) // Set Filter
    .cliloc(
      canPrice ? 470 : 386,
      32,
      120,
      32,
      view.using === 'none' ? 1062475 : view.using === 'own' ? 1062451 : 1062230,
      PICKED,
    ) // Using No Filter / Using Your Filter / Using Book Filter
    .button(375, 416, 'exit', [4017, 4018])
    .cliloc(410, 416, 120, 20, 1011441, LABEL); // EXIT
  if (canDrop) sheet.cliloc(26, 64, 50, 32, 1062212, LABEL); // Drop
  if (canPrice) {
    sheet.cliloc(516, 64, 200, 32, 1062218, LABEL); // Price
    if (canBuy)
      sheet.cliloc(576, 64, 200, 32, 1062219, LABEL); // Buy
    else
      sheet
        .cliloc(576, 64, 200, 32, 1062227, LABEL) // Set
        .button(450, 416, 'all', [4005, 4007])
        .text(485, 416, 'Price all', 1152);
  }
  pageButtons(
    sheet,
    { page, hasPrevious: page > 0, hasNext: view.hasNext },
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

  line = 0;
  for (const deed of view.deeds) {
    const i = deed.index;
    let y = 96 + line * 32;
    if (canDrop) sheet.button(35, y + 2, { drop: i }, [5602, 5606]);
    if (canDrop || (canBuy && deed.price > 0))
      sheet.button(579, y + 2, { price: i }, [2117, 2118]).text(495, y, String(deed.price), 1152);
    sheet.cliloc(61, y, 50, 32, deed.large ? 1062225 : 1062224, LABEL); // Large / Small
    for (const one of deed.items) {
      sheet
        .cliloc(103, y, 130, 32, one.cliloc, LABEL)
        .cliloc(235, y, 80, 20, one.exceptional ? 1060636 : 1011542, LABEL); // exceptional / normal
      if (one.material !== undefined) sheet.cliloc(316, y, 100, 20, one.material, LABEL);
      sheet.text(421, y, `${one.done} / ${one.amount}`, 1152);
      ++line;
      y += 32;
    }
  }
  return sheet;
}

/** A row of the filter: a choice in each place, the one chosen lit, and the first of each row when nothing is. */
function filterList(
  sheet: Sheet<FilterPress>,
  x: number,
  y: number,
  xOffsets: readonly number[],
  yOffset: number,
  filters: readonly (readonly [number, number])[],
  widths: readonly number[],
  value: number,
  key: FilterKey,
): void {
  filters.forEach(([number, choice], i) => {
    if (number === 0) return;
    const column = i % xOffsets.length;
    const at = y + Math.floor(i / xOffsets.length) * yOffset;
    const lit = choice === value || (column === 0 && value === 0);
    sheet
      .cliloc(x + 35 + xOffsets[column]!, at, widths[column]!, 32, number, lit ? PICKED : LABEL)
      .button(x + xOffsets[column]!, at, { key, choice }, [4005, 4007]);
  });
}

/** What the filter's window shows: the filter in force, whether it is the reader's own, and whether it has Time of Legends' list. */
export interface FilterView {
  filter: Filter;
  own: boolean;
  /** Time of Legends' newer list of materials, in a taller window. */
  newer: boolean;
}

/** The filter's window: from Time of Legends of the newer list of materials, taller to hold it. */
function filterSheet({ filter: f, own, newer }: FilterView): Sheet<FilterPress> {
  // How tall it is, and where its rows are: the newer taller, its materials closer together.
  const [height, panel, bottom, material, amount, foot] = newer
    ? [715, 695, 690, 130, 608, 670]
    : [460, 439, 424, 160, 320, 416];
  const sheet = new Sheet<FilterPress>({
    width: 620,
    height,
    frame: 0,
    kind: BOOK_WINDOW,
    at: [12, 24],
  })
    .panel(10, 10, 600, panel, 5054)
    .tiled(18, 20, 583, panel - 19, 2624)
    .alpha(18, 20, 583, panel - 19);
  corners(sheet, 585, bottom);
  sheet
    .cliloc(270, 32, 200, 32, 1062223, LABEL) // Filter Preference
    .cliloc(26, 64, 120, 32, 1062228, LABEL); // Bulk Order Type
  filterList(sheet, 25, 96, TYPE_X, 40, TYPE_FILTERS, SMALL_WIDTHS, f.type, 'type');
  sheet.cliloc(320, 64, 50, 32, 1062215, LABEL); // Quality
  filterList(sheet, 320, 96, TYPE_X, 40, QUALITY_FILTERS, SMALL_WIDTHS, f.quality, 'quality');
  sheet.cliloc(26, material, 120, 32, 1062232, LABEL); // Material Type
  filterList(
    sheet,
    25,
    material + 32,
    MATERIAL_X,
    newer ? 35 : 40,
    newer ? TOL_MATERIAL_FILTERS : MATERIAL_FILTERS,
    LARGE_WIDTHS,
    f.material,
    'material',
  );
  sheet.cliloc(26, amount, 120, 32, 1062217, LABEL); // Amount
  filterList(
    sheet,
    25,
    amount + 32,
    AMOUNT_X,
    40,
    AMOUNT_FILTERS,
    SMALL_WIDTHS,
    f.quantity,
    'quantity',
  );
  return sheet
    .cliloc(75, foot, 120, 32, 1062477, own ? LABEL : PICKED) // Set Book Filter
    .button(40, foot, 'book', [4005, 4007])
    .cliloc(235, foot, 120, 32, 1062478, own ? PICKED : LABEL) // Set Your Filter
    .button(200, foot, 'own', [4005, 4007])
    .cliloc(405, foot, 120, 32, 1062231, LABEL) // Clear Filter
    .button(370, foot, 'clear', [4005, 4007])
    .cliloc(540, foot, 50, 32, 1011046, LABEL) // APPLY
    .button(505, foot, 'apply', [4017, 4018]);
}

/** The offer to buy a deed: the price, and OKAY or CANCEL. */
function buySheet(price: number): Sheet<boolean> {
  return new Sheet<boolean>({ width: 410, height: 170, frame: 0, kind: BUY_WINDOW, at: [100, 200] })
    .panel(100, 10, 300, 150, 5054)
    .cliloc(125, 20, 250, 24, 1019070) // You have agreed to purchase:
    .cliloc(125, 45, 250, 24, 1045151) // a bulk order deed
    .cliloc(125, 70, 250, 24, 1019071) // for the amount of:
    .text(125, 95, String(price), 0)
    .button(250, 130, false, [4005, 4007])
    .cliloc(282, 130, 100, 24, 1011012) // CANCEL
    .button(120, 130, true, [4005, 4007])
    .cliloc(152, 130, 100, 24, 1011036); // OKAY
}

/** The book's Set Access window, the level in force lit, the house's owner named; Guild Members where offered. */
const accessSheet = (now: Level, owner: string, guildOffered: boolean) =>
  accessWindow({
    look: 'house',
    kind: ACCESS_WINDOW,
    choices: [
      ['owner', 1061277], // Owner Only
      ['co-owner', 1061278], // Co-Owners
      ['friend', 1061279], // Friends
      ...(guildOffered ? [['guild', 1063455] as const] : []), // Guild Members
      ['anyone', 1061626], // Anyone
    ] satisfies readonly Choice<Level>[],
    now,
    owner,
    extra: guildOffered ? 20 : 0,
  });

// ---- previews ------------------------------------------------------------------------------

/** Sample deeds: a smith's of a coloured metal, a tailor's set of four (two done), a carpenter's of a wood, and plain ones. */
const sampleDeeds = (count: number): DeedView[] => {
  const deeds: DeedView[] = [];
  let line = 0;
  for (let i = 0; line < count; i++) {
    const kind = i % 4;
    const deed: DeedView =
      kind === 1
        ? {
            index: i,
            large: true,
            price: 0,
            height: 4,
            items: [0x171a, 0x1fa1, 0x1539, 0x170b].map((graphic, n) => ({
              cliloc: 1020000 + graphic,
              exceptional: true,
              material: n === 3 ? 1062235 : 1044286, // Leather / Cloth
              done: n < 2 ? 15 : 0,
              amount: 15,
            })),
          }
        : {
            index: i,
            large: false,
            price: i % 3 === 0 ? 1500 * (i + 1) : 0,
            height: 1,
            items: [
              {
                cliloc: 1020000 + (kind === 2 ? 0x09aa : 0x0f52),
                exceptional: kind === 3,
                material: kind === 2 ? 1071432 : kind === 0 ? 1018336 : 1062226, // Heartwood / Golden / Iron
                done: i % 11,
                amount: 10 + 5 * (i % 3),
              },
            ],
          };
    if (line + deed.height > LINES) break;
    deeds.push(deed);
    line += deed.height;
  }
  return deeds;
};
const sampleBook = (more: Partial<BookView> = {}): BookView => ({
  using: 'none',
  canDrop: true,
  canPrice: true,
  canBuy: false,
  page: 0,
  hasNext: true,
  deeds: sampleDeeds(LINES),
  ...more,
});
const bookLeads = (pressed: unknown) => {
  if (pressed === 'filter') return { window: 'bulk order book filter', preview: 'Age of Shadows' };
  if (typeof pressed !== 'object' || pressed === null) return undefined;
  if ('page' in pressed)
    return (pressed as { page: number }).page === 0 ? 'in the pack' : 'the last page';
  if ('price' in pressed) return { window: 'bulk order book purchase', preview: 'a deed' };
  return undefined;
};

previews(
  'bulk order book',
  {
    'in the pack': { draw: () => bookSheet(sampleBook()), leads: bookLeads },
    'the last page': {
      draw: () => bookSheet(sampleBook({ page: 3, hasNext: false, deeds: sampleDeeds(3) })),
      leads: bookLeads,
    },
    "the reader's filter": {
      draw: () => bookSheet(sampleBook({ using: 'own', hasNext: false, deeds: sampleDeeds(2) })),
      leads: bookLeads,
    },
    'locked down in a house': {
      draw: () => bookSheet(sampleBook({ using: 'book', canDrop: false, canPrice: false })),
      leads: bookLeads,
    },
    'on a vendor': {
      draw: () => bookSheet(sampleBook({ canDrop: false, canBuy: true })),
      leads: bookLeads,
    },
  },
  {
    description:
      'The bulk order book double-clicked: its deeds ten lines to a page (a large order a line for each thing it asks for), taken out and priced in the pack, or bought from a vendor.',
    file: import.meta.url,
  },
);

const filterLeads = (newer: boolean) => (pressed: unknown) =>
  pressed === 'apply'
    ? { window: 'bulk order book', preview: 'in the pack' }
    : pressed === 'own' || pressed === 'book' || pressed === 'clear' || typeof pressed === 'object'
      ? newer
        ? 'Time of Legends'
        : 'Age of Shadows'
      : undefined;

previews(
  'bulk order book filter',
  {
    'Age of Shadows': {
      draw: () =>
        filterSheet({
          filter: { type: 1, quality: 2, material: 4, quantity: 3 },
          own: false,
          newer: false,
        }),
      leads: filterLeads(false),
    },
    'Time of Legends': {
      draw: () =>
        filterSheet({
          filter: { type: 0, quality: 0, material: 37, quantity: 0, tol: true },
          own: true,
          newer: true,
        }),
      leads: filterLeads(true),
    },
  },
  {
    description:
      "The bulk order book's Set Filter: small or large, quality, material and amount, the book's filter or the reader's own; from Time of Legends the newer list of each trade's materials.",
    file: import.meta.url,
  },
);

previews(
  'bulk order book purchase',
  { 'a deed': () => buySheet(2000) },
  {
    description: 'A priced deed chosen in a bulk order book on a player vendor: OKAY buys it.',
    file: import.meta.url,
  },
);

previews(
  'bulk order book access',
  {
    'co-owners': () => accessSheet('co-owner', sample.name(0), false),
    'guild members offered': () => accessSheet('guild', sample.name(1), true),
  },
  {
    description:
      "A locked-down bulk order book's Set Access Level, set by the house's owner or whoever locked it down.",
    file: import.meta.url,
  },
);

const books = system(
  'bulk-order-books',
  ({ engine, shard, provide, use }) => {
    const orders = (): BulkOrders | undefined => use<BulkOrders>('bulk-orders');
    const vendors = (): Vendors | undefined => use<Vendors>('player-vendors');
    const houses = (): Houses | undefined => use<Houses>('houses');
    const bank = (): Bank | undefined => use<Bank>('trade');

    // ---- what the book keeps --------------------------------------------------------

    const entriesOf = (book: Thing): BookEntry[] =>
      Array.isArray(book.data['entries']) ? (book.data['entries'] as BookEntry[]) : [];
    /** Keeps its deeds, and what it counts as toward what a pack holds: one thing more for every five deeds. */
    const keep = (book: Thing, entries: BookEntry[]): void => {
      book.set('entries', entries);
      const extra = Math.floor(entries.length / 5);
      if (Number(book.data['items'] ?? 1) !== 1 + extra)
        book.set('items', extra > 0 ? 1 + extra : undefined);
    };
    const entryIn = (book: Thing, id: number): BookEntry | undefined =>
      entriesOf(book).find((one) => one.id === id);
    const inPack = (book: Thing, by: Being): boolean =>
      by.pack !== undefined && book.isWithin(by.pack);
    const isLarge = (entry: BookEntry): boolean => entry.order.set !== undefined;
    /** The lines it takes on a page. */
    const linesOf = (entry: BookEntry): number => (isLarge(entry) ? entry.order.entries.length : 1);
    const levelOf = (book: Thing): Level => (book.data['level'] as Level | undefined) ?? 'co-owner';

    // ---- the filter -----------------------------------------------------------------

    const ownFilter = (by: Being): boolean => by.saved['bobOwnFilter'] === true;
    const tol = (): boolean => engine.era.atLeast('tol');
    /** The filter, its material read in this era's list: from Time of Legends one chosen before is the same choice in the newer list. */
    const filterOf = (book: Thing, by: Being): Filter => {
      const f: Filter = {
        ...NO_FILTER,
        ...((ownFilter(by) ? by.saved['bobFilter'] : book.data['filter']) as
          Partial<Filter> | undefined),
      };
      if (tol() && !f.tol) return { ...f, material: OLD_TO_TOL[f.material] ?? 0, tol: true };
      if (!tol() && f.tol) {
        const old = Object.entries(OLD_TO_TOL).find(([, now]) => now === f.material)?.[0];
        const plain: Filter = { ...f, material: old ? Number(old) : 0 };
        delete plain.tol;
        return plain;
      }
      return f;
    };
    const setFilter = (book: Thing, by: Being, filter: Filter): void => {
      const kept: Filter = { ...filter };
      if (tol()) kept.tol = true;
      else delete kept.tol;
      if (ownFilter(by)) by.save('bobFilter', kept);
      else book.set('filter', kept);
    };
    const isDefault = (f: Filter): boolean =>
      f.type === 0 && f.quality === 0 && f.material === 0 && f.quantity === 0;

    /** What a tailor's order is made of, by its thing (leather armour and shoes, or cloth); a smith's and a tinker's is iron, a carpenter's and a bowyer's wood. */
    function generic(
      order: Order,
      type: string | undefined,
    ): 'iron' | 'cloth' | 'leather' | 'wood' | undefined {
      if (order.trade === 'Blacksmith' || order.trade === 'Tinkering') return 'iron';
      if (order.trade === 'Carpentry' || order.trade === 'Fletching') return 'wood';
      if (order.trade !== 'Tailoring') return undefined;
      const leather = engine.bulkOrderLists('Tailoring')?.small['leather'] ?? [];
      return type === undefined || leather.some((one) => one.type === type) ? 'leather' : 'cloth';
    }

    /** Whether a deed passes the filter, before the newer system. */
    function passes(f: Filter, entry: BookEntry): boolean {
      if (isDefault(f)) return true;
      const o = entry.order;
      if ((f.quality === 1 && o.exceptional) || (f.quality === 2 && !o.exceptional)) return false;
      if (
        (f.quantity === 1 && o.amount !== 10) ||
        (f.quantity === 2 && o.amount !== 15) ||
        (f.quantity === 3 && o.amount !== 20)
      )
        return false;
      if ((f.type === 1 && isLarge(entry)) || (f.type === 2 && !isLarge(entry))) return false;
      const first = o.entries[0]?.type;
      if (f.tol) return passesTol(f.material, o, first);
      switch (f.material) {
        case 0:
          return true;
        case 1:
          return o.trade === 'Blacksmith';
        case 2:
          return o.trade === 'Tailoring';
        case 3:
          return o.material === undefined && generic(o, first) === 'iron';
        case 12:
          return o.material === undefined && generic(o, first) === 'cloth';
        case 13:
          return o.material === undefined && generic(o, first) === 'leather';
        default:
          return o.material !== undefined && MATERIALS[o.material]?.[1] === f.material;
      }
    }

    /** From Time of Legends: whether an order passes the newer list's material. */
    function passesTol(material: number, o: Order, first: string | undefined): boolean {
      if (material === 0) return true;
      const mine = TOL_TRADE_FILTERS[o.trade];
      if (!mine) return false;
      if (material <= 8) return material === mine.trade;
      if (o.trade === 'Tailoring') {
        if (material === 18) return o.material === undefined && generic(o, first) === 'cloth';
        if (material === 19) return o.material === undefined && generic(o, first) === 'leather';
        return (
          o.material !== undefined &&
          20 + ['spined', 'horned', 'barbed'].indexOf(o.material) === material
        );
      }
      if (mine.plain === undefined || mine.first === undefined) return false;
      if (material === mine.plain) return o.material === undefined;
      const list = o.trade === 'Carpentry' || o.trade === 'Fletching' ? TOL_WOODS : TOL_METALS;
      return o.material !== undefined && mine.first + list.indexOf(o.material) === material;
    }

    /** The cliloc of what a line is to be made of. */
    function materialName(order: Order, type: string): number | undefined {
      if (order.material) return MATERIALS[order.material]?.[0] ?? WOOD_WORDS[order.material];
      const sort = generic(order, type);
      return sort === 'iron'
        ? 1062226 // Iron
        : sort === 'leather'
          ? 1062235 // Leather
          : sort === 'cloth'
            ? 1044286 // Cloth
            : sort === 'wood'
              ? 1079435 // Wood
              : undefined;
    }

    // ---- pages ----------------------------------------------------------------------

    /** How many of the list from an index go on one page. */
    function countForIndex(list: readonly BookEntry[], f: Filter, index: number): number {
      let lines = 0;
      let count = 0;
      for (let i = index; i >= 0 && i < list.length; ++i) {
        const entry = list[i]!;
        if (passes(f, entry)) {
          const add = linesOf(entry);
          if (lines + add > LINES) break;
          lines += add;
        }
        ++count;
      }
      return count;
    }
    function indexForPage(list: readonly BookEntry[], f: Filter, page: number): number {
      let index = 0;
      while (page-- > 0) index += countForIndex(list, f, index);
      return index;
    }
    /** The page to show once the deed at an index has gone, of so many lines. */
    function pageForIndex(
      list: readonly BookEntry[],
      f: Filter,
      index: number,
      linesGone: number,
    ): number {
      if (index <= 0) return 0;
      let count = 0;
      let page = 0;
      let i: number;
      for (i = 0; i < index && i < list.length; i++) {
        const entry = list[i]!;
        if (!passes(f, entry)) continue;
        const add = linesOf(entry);
        count += add;
        if (count > LINES) {
          page++;
          count = add;
        }
      }
      // The deed taken is still in the list: what follows it may fall back onto this page.
      i++;
      if (count + linesGone > LINES) {
        while (i < list.length && count <= LINES) {
          const entry = list[i]!;
          if (passes(f, entry)) count += linesOf(entry);
          i++;
        }
        if (count > LINES) page++;
      }
      return page;
    }

    // ---- who may read it ------------------------------------------------------------

    /** Where it stands, at the top of whatever holds it, if that is on the ground. */
    function groundOf(book: Thing): Required<Pick<Spot, 'map' | 'x' | 'y'>> | undefined {
      let at: Thing = book;
      while (at.container) at = at.container;
      return at.spot && at.map !== undefined && !at.holder
        ? { map: at.map, x: at.spot.x, y: at.spot.y }
        : undefined;
    }
    /** The house it is locked down in, if it is. */
    function lockedIn(book: Thing): { serial: number; owner: number } | undefined {
      const ground = groundOf(book);
      return typeof book.data['lockedDown'] === 'number' && ground
        ? engine.houseAt(ground)
        : undefined;
    }
    /** Who owns a lockdown: the house's owner, or a character of whoever locked it down. */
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
    /** Who may use it, locked down, by its access level. */
    function mayRead(book: Thing, by: Being): boolean {
      const house = lockedIn(book);
      if (!house || by.isStaff || ownsLockdown(by, book, house.serial)) return true;
      // The house's rules for what is secured: kept out by a fight, then by the level (game/housing/houses.ts).
      return houses()?.secureAccess(by, house.serial, levelOf(book)) === true;
    }
    /** Within two paces of where it is: on the ground, or with whoever carries it. */
    function within(book: Thing, by: Being): boolean {
      const holder = book.holder;
      if (holder) return holder.is(by) || (holder.map === by.map && by.distanceTo(holder) <= 2);
      const ground = groundOf(book);
      return ground !== undefined && ground.map === by.map && by.distanceTo(ground) <= 2;
    }

    function open(book: Thing, by: Being): void {
      if (!mayRead(book, by)) return by.tellCliloc(1061637, book); // You are not allowed to access this.
      if (!within(book, by)) return by.tellCliloc(1019045, by); // I can't reach that.
      if (entriesOf(book).length === 0) return by.tellCliloc(1062381); // The book is empty.
      if (by.isPlayer) show(book, by);
    }

    // ---- deeds in ------------------------------------------------------------------

    function receive(book: Thing, given: Thing, by: Being): boolean {
      const order = orders()?.orderOf(given);
      if (!order) {
        by.tellCliloc(1062388); // That is not a bulk order deed.
        return false;
      }
      if (!inPack(book, by)) {
        by.tellCliloc(1062385); // You must have the book in your backpack to add deeds to it.
        return false;
      }
      // Room in the pack for the deed.
      const pack = by.pack;
      if (!pack || !pack.fits(given.graphic, 1)) {
        if (pack) by.tellCliloc(pack.weight + given.weight > 400 ? 1080016 : 1080017); // That container cannot hold more weight. / items.
        return false;
      }
      const entries = entriesOf(book);
      if (entries.length >= MOST_DEEDS) {
        by.tellCliloc(1062387); // The book is full of deeds.
        return false;
      }
      const id = Number(book.data['nextEntry'] ?? 1);
      book.set('nextEntry', id + 1);
      keep(book, [...entries, { id, order: structuredClone(order), price: 0 }]);
      by.hear(0x42);
      by.tellCliloc(1062386); // Deed added to book.
      if (by.isPlayer) show(book, by);
      return true;
    }

    // ---- the book's window ----------------------------------------------------------------

    /** The book's window: a page of the deeds that pass the filter, or of a list already shown. */
    function show(book: Thing, by: Being, page = 0, shown?: readonly BookEntry[]): void {
      const f = filterOf(book, by);
      // Each deed of a list already shown as the book has it now, if it still has it.
      const list = shown
        ? shown.map((one) => entryIn(book, one.id) ?? one)
        : entriesOf(book).filter((one) => passes(f, one));
      const index = indexForPage(list, f, page);
      const count = countForIndex(list, f, index);
      const wares = vendors()?.wares(book);
      const canDrop = inPack(book, by);
      const canPrice = canDrop || wares !== undefined;
      const canBuy = wares?.price !== undefined && wares.price < 0;
      const deeds: DeedView[] = [];
      list.slice(Math.max(0, index), index + count).forEach((entry, offset) => {
        if (!passes(f, entry)) return;
        const o = entry.order;
        deeds.push({
          index: index + offset,
          large: isLarge(entry),
          price: entry.price,
          height: linesOf(entry),
          items: o.entries.map((one) => {
            const material = materialName(o, one.type);
            return {
              cliloc: one.cliloc ?? (one.graphic < 0x4000 ? 1020000 : 1078872) + one.graphic,
              exceptional: o.exceptional,
              ...(material !== undefined ? { material } : {}),
              done: one.done,
              amount: o.amount,
            };
          }),
        });
      });
      const sheet = bookSheet({
        using: isDefault(f) ? 'none' : ownFilter(by) ? 'own' : 'book',
        canDrop,
        canPrice,
        canBuy,
        page,
        hasNext: indexForPage(list, f, page + 1) < list.length,
        deeds,
      });
      sheet.showThen(by, (answer) => {
        if (!answer || !book.exists) return;
        answered(book, by, page, list, answer.pressed);
      });
    }

    /** A button of the book's window. */
    function answered(
      book: Thing,
      by: Being,
      page: number,
      list: readonly BookEntry[],
      pressed: BookPress,
    ): void {
      const f = filterOf(book, by);
      switch (pressed) {
        case 'exit':
          return;
        case 'filter':
          return showFilter(book, by);
        case 'all':
          if (inPack(book, by)) {
            by.tell('Type in a price for all deeds in the book:');
            askPrice(book, by, undefined, page, list);
          }
          return;
      }
      if ('page' in pressed) {
        // The page before, if there is one, or the next, if there is one still.
        const turns =
          pressed.page < page ? page > 0 : indexForPage(list, f, page + 1) < list.length;
        if (turns) show(book, by, pressed.page, list);
        return;
      }
      const index = 'drop' in pressed ? pressed.drop : pressed.price;
      const chosen = list[index];
      if (!chosen) return;
      const entry = entryIn(book, chosen.id);
      if (!entry) return by.tellCliloc(1062382); // The deed selected is not available.
      if ('drop' in pressed)
        return takeOut(book, by, entry, page, pageForIndex(list, f, index, linesOf(entry)));
      if (inPack(book, by)) {
        by.tellCliloc(1062383); // Type in a price for the deed:
        return askPrice(book, by, entry, page, list);
      }
      const wares = vendors()?.wares(book);
      if (!wares || wares.price === undefined || wares.price >= 0) return;
      if (entry.price === 0) return by.tellCliloc(1062382); // The deed selected is not available.
      offer(book, by, entry, pageForIndex(list, f, index, linesOf(entry)), entry.price);
    }

    /** A deed out of the book, into the pack, as the order it went in. */
    function takeOut(book: Thing, by: Being, entry: BookEntry, page: number, after: number): void {
      if (!inPack(book, by)) return;
      if (!orders())
        return by.tell('Internal error. The bulk order deed could not be reconstructed.');
      if (!by.pack?.fits(DEED, 1)) {
        by.tellCliloc(503204); // You do not have room in your backpack for this
        return show(book, by, page);
      }
      if (!orders()?.deedFor(by, entry.order))
        return by.tell('Internal error. The bulk order deed could not be reconstructed.');
      by.tellCliloc(1045152); // The bulk order deed has been placed in your backpack.
      const left = entriesOf(book).filter((one) => one.id !== entry.id);
      keep(book, left);
      if (left.length > 0) show(book, by, after);
      else by.tellCliloc(1062381); // The book is empty.
    }

    /** Asks a price for one deed, or for every deed of the list shown. */
    function askPrice(
      book: Thing,
      by: Being,
      entry: BookEntry | undefined,
      page: number,
      list: readonly BookEntry[],
    ): void {
      by.promptThen((text) => {
        if (text === undefined || !book.exists) return;
        if (entry && !entryIn(book, entry.id)) return by.tellCliloc(1062382); // The deed selected is not available.
        const price = toInt32(text);
        if (price < 0 || price > MOST_PRICE) return by.tellCliloc(1062390); // The price you requested is outrageous!
        const priced = new Set((entry ? [entry] : list).map((one) => one.id));
        keep(
          book,
          entriesOf(book).map((one) => (priced.has(one.id) ? { ...one, price } : one)),
        );
        if (entry)
          by.tellCliloc(1062384); // Deed price set.
        else by.tell('Deed prices set.');
        if (by.isPlayer) show(book, by, page, list);
      });
    }

    // ---- buying from a vendor ----------------------------------------------------------

    /** The offer to buy: the price, and OKAY or CANCEL. */
    function offer(book: Thing, by: Being, entry: BookEntry, page: number, price: number): void {
      buySheet(price).showThen(by, (answer) => {
        if (answer?.pressed !== true) return by.tellCliloc(503207); // Cancelled purchase.
        buy(book, by, entry, page, price);
      });
    }

    function buy(book: Thing, by: Being, chosen: BookEntry, page: number, offered: number): void {
      const wares = book.exists ? vendors()?.wares(book) : undefined;
      const vendor = wares?.vendor;
      const entry = vendor ? entryIn(book, chosen.id) : undefined;
      if (!vendor || !entry) return by.tellCliloc(1062382, vendor); // The deed selected is not available.
      const price = wares?.price !== undefined && wares.price < 0 ? entry.price : 0;
      if (price !== offered)
        return by.tell(
          'The price has been changed. If you like, you may offer to purchase the item again.',
        );
      if (price === 0) return by.tellCliloc(1062382, vendor);
      if (!orders())
        return by.tell('Internal error. The bulk order deed could not be reconstructed.');
      vendor.say(by.name);
      const pack = by.pack;
      if (!pack || !pack.fits(DEED, 1)) {
        by.tellCliloc(503204, vendor); // You do not have room in your backpack for this
        return show(book, by, page);
      }
      // All from the pack, or else all from the bank.
      const paid =
        (pack.gold >= price && pack.takeGold(price)) ||
        ((bank()?.balance(by) ?? 0) >= price && bank()?.takeFromBank(by, price) === true);
      if (!paid) return by.tellCliloc(503205, vendor); // You cannot afford this item.
      keep(
        book,
        entriesOf(book).filter((one) => one.id !== entry.id),
      );
      const deed = orders()?.deedFor(by, entry.order);
      vendors()?.sold(vendor, by, price, {
        serial: deed?.serial ?? 0,
        itemId: deed?.graphic ?? DEED,
        amount: 1,
      });
      by.refreshStatus();
      by.tellCliloc(1045152); // The bulk order deed has been placed in your backpack.
      if (entriesOf(book).length > 0) show(book, by, page);
      else by.tellCliloc(1062381); // The book is empty.
    }

    // ---- the filter's window ------------------------------------------------------------

    /** The filter's window: from Time of Legends of the newer list of materials, taller to hold it. */
    function showFilter(book: Thing, by: Being): void {
      filterWindow(book, by, tol());
    }

    function filterWindow(book: Thing, by: Being, newer: boolean): void {
      const view = { filter: filterOf(book, by), own: ownFilter(by), newer };
      filterSheet(view).showThen(by, (answer) => {
        if (!answer || !book.exists) return;
        const pressed = answer.pressed;
        switch (pressed) {
          case 'apply':
            return show(book, by);
          case 'book':
            by.save('bobOwnFilter', undefined);
            return filterWindow(book, by, newer);
          case 'own':
            by.save('bobOwnFilter', true);
            return filterWindow(book, by, newer);
          case 'clear':
            setFilter(book, by, { ...NO_FILTER });
            return filterWindow(book, by, newer);
        }
        setFilter(book, by, { ...filterOf(book, by), [pressed.key]: pressed.choice });
        filterWindow(book, by, newer);
      });
    }

    // ---- its menu: its name, and who may read it ---------------------------------------------

    function nameBook(book: Thing, by: Being): void {
      if (by.dead) return by.tellCliloc(1019048, by); // I am dead and cannot do that.
      if (!inPack(book, by)) return;
      by.tellCliloc(1062479); // Type in the new name of the book:
      by.promptThen((text) => {
        if (text === undefined || !book.exists) return;
        if (by.dead) return by.tellCliloc(1019048, by);
        if (!inPack(book, by)) return;
        const name = fixHtml(text.slice(0, 40).trim());
        book.set('bookName', name.length > 0 ? name : undefined);
        by.tellCliloc(1062480); // The bulk order book's name has been changed.
      });
    }

    /** The menu's Set Access Level: for the house's owner, or whoever locked it down, from Age of Shadows on. */
    function securable(viewer: Being, book: Thing): { serial: number; owner: number } | undefined {
      const house = lockedIn(book);
      return house && engine.era.atLeast('aos') && ownsLockdown(viewer, book, house.serial)
        ? house
        : undefined;
    }

    /** The access level's window: Guild Members from Samurai Empire on, for an owner ranked above ronin in a guild. */
    function setLevel(by: Being, book: Thing): void {
      const house = securable(by, book);
      if (!house) return;
      const now = levelOf(book);
      const owner = shard.nameOf(house.owner) ?? '';
      const guildOffered =
        engine.era.atLeast('se') &&
        house.owner === by.serial &&
        (use<GuildRanks>('guilds')?.rankOf?.(by.serial) ?? 0) >= 1;
      accessSheet(now, owner, guildOffered).showThen(by, (answer) => {
        const level = answer?.pressed ?? levelOf(book);
        if (!book.exists || level === levelOf(book)) return by.tellCliloc(1061281); // Access level unchanged.
        book.set('level', level);
        by.tellCliloc(1061280); // New access level set.
      });
    }

    function thingMenu(viewer: Being, thing: Thing): Menu {
      if (thing.kind !== 'bulk order book') return [];
      const menu: Menu = [];
      if (!viewer.dead && inPack(thing, viewer))
        menu.push({ cliloc: 3006216, range: 18, run: () => nameBook(thing, viewer) }); // Name Book
      if (securable(viewer, thing) !== undefined)
        menu.push({ cliloc: 3006203, range: 6, run: () => setLevel(viewer, thing) }); // Set Access Level
      return menu;
    }

    function tooltip(book: Thing): TooltipLine[] {
      const name = book.data['bookName'];
      return [
        { cliloc: 1062344, args: String(entriesOf(book).length) }, // Deeds in book: ~1_val~
        ...(typeof name === 'string' && name.length > 0 ? [{ cliloc: 1062481, args: name }] : []), // Book Name: ~1_val~
      ];
    }

    provide('bulk-order-books', {
      open,
      receive,
      tooltip,
      thingMenu,
      entriesOf,
    } satisfies BulkOrderBooks);
  },
  'Bulk order books, from Age of Shadows on: deeds kept, filtered, named, secured in a house, and sold from a player vendor.',
);

const service = (thing: Thing): BulkOrderBooks | undefined =>
  thing.engine.service<BulkOrderBooks>('bulk-order-books');

export default [
  books,
  item('bulk order book', {
    graphic: BOOK,
    since: 'aos',
    // Blessed, and a stone in weight.
    onCreate(book) {
      book.set('blessed', true);
      book.set('weight', 1);
    },
    onUse: (book, by) => service(book)?.open(book, by),
    onReceive: (book, given, by) => service(book)?.receive(book, given, by) ?? false,
    tooltip: (book) => service(book)?.tooltip(book) ?? [],
  }),
];
