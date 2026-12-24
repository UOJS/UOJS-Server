import { item, type Being, type Thing } from '@uojs/server/scripting';
import type { Addons } from '../../housing/addons.ts';
import {
  button,
  list,
  live,
  previews,
  sample,
  text,
  window,
  windowKind,
  type Words,
} from '../../_ui/index.ts';

/**
 * The 2014 holiday gift's things (Publish 88, 19 November 2014: "2014 Holiday
 * Items"), which features/holiday-gifts/index.ts gives in a gift box:
 *
 * - The steam powered beverage maker (0x9A96, 1123598, blessed): "can be used
 *   in conjunction with the cooking system" to make the Beverage section's
 *   mugs of coffee, green tea and hot cocoa, by a cook within two paces of it
 *   (game/crafting/crafting.ts; 1155732 if not).
 * - The grinder (0x9A97, 1123599, blessed), "for grinding various plant
 *   products": locked down in a house (1114298 if not) and used within two
 *   paces, it grinds the coffee pods in its user's pack (1042001 if not in
 *   it) into as many coffee grounds (0x573B, 1155735); anything else "is not
 *   something that can be ground" (1155729).
 * - A marble fireplace, green, blue or gold (1155698, 1155696, 1155697): a
 *   deed of three pieces facing south or east (housing/addons.ts). Used from
 *   within three paces (1019045 if not) by the house's owner or whoever
 *   placed it (502092 if not), its fire is lit or doused (sound 958).
 * - The power scroll book (0x9A95 or 0x9AA7, 1155684, hue 1153, blessed),
 *   which "holds up to 300 scrolls, with no more than 99 of any one scroll":
 *   a power scroll dropped on it within two paces goes in (1155692) while it
 *   is locked down in a house (1151765), a stat scroll or anything else not
 *   (1155691); used within two paces, it lists what it holds by skill and
 *   level ("Power Scrolls", 1155689), and one taken goes to the pack
 *   (1155690). Its tooltip says how many it holds (1151797).
 *
 * Of High Seas.
 */

const GROUNDS = 0x573b;

const named = (cliloc: number) => (thing: Thing) => {
  if (thing.data['cliloc'] === undefined) thing.set('cliloc', cliloc);
};
const blessed = (cliloc: number) => (thing: Thing) => {
  named(cliloc)(thing);
  thing.set('blessed', true);
};

/** Where a thing is, for reach: its holder's spot, or its own on the ground. */
function reach(thing: Thing, by: Being): number {
  const holder = thing.holder;
  if (holder) return holder.is(by) ? 0 : by.distanceTo(holder);
  const spot = thing.spot;
  return spot && thing.map === by.map ? by.distanceTo({ ...spot, map: by.map }) : Infinity;
}

/** The house a thing lies in, if it lies on the floor of one. */
const houseOf = (thing: Thing): { owner: number } | undefined =>
  thing.spot && thing.map !== undefined
    ? thing.engine.houseAt({ map: thing.map, ...thing.spot })
    : undefined;

function grind(grinder: Thing, by: Being): void {
  if (grinder.data['lockedDown'] === undefined || !houseOf(grinder)) return by.tellCliloc(1114298); // This must be locked down in order to use it.
  if (reach(grinder, by) > 2) return;
  by.pickThen((picked) => {
    const pod = picked?.thing;
    if (!pod || pod.kind !== 'coffee pod') return by.tellCliloc(1155729); // That is not something that can be ground.
    if (!pod.holder?.is(by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
    const amount = pod.amount;
    pod.remove();
    by.give('coffee grounds', amount);
  });
}

/** Each marble fireplace's centre pieces, unlit and lit, facing south and east. */
const LIT: ReadonlyMap<number, number> = new Map(
  [
    [0x9a5b, 0x9a7b],
    [0x9a58, 0x9a75],
    [0x9a55, 0x9a6f],
    [0x9a52, 0x9a69],
    [0x9a4f, 0x9a63],
    [0x9a4c, 0x9a5d],
  ].flatMap(([unlit, lit]) => [
    [unlit!, lit!],
    [lit!, unlit!],
  ]),
);
/** Every piece of the three marble fireplaces, either way they face, and their centres lit. */
const FIREPLACE_PIECES = [
  ...Array.from({ length: 0x9a5c - 0x9a4b + 1 }, (_, i) => 0x9a4b + i),
  0x9a5d,
  0x9a63,
  0x9a69,
  0x9a6f,
  0x9a75,
  0x9a7b,
].filter((graphic, at, all) => all.indexOf(graphic) === at);

function lightFireplace(piece: Thing, by: Being): void {
  const spot = piece.spot;
  if (!spot || piece.map !== by.map || by.distanceTo({ ...spot, map: by.map }) > 3)
    return by.tellCliloc(1019045, by); // I can't reach that.
  const addons = by.engine.service<Addons>('addons');
  const house = houseOf(piece);
  if (!house || (house.owner !== by.serial && addons?.placedBy(piece) !== by.serial))
    return by.tellCliloc(502092); // You must be in your house to do this.
  for (const one of addons?.piecesOf(piece) ?? [piece]) {
    const other = LIT.get(one.graphic);
    if (other !== undefined) by.engine.setGraphic(one, other);
  }
  by.sound(958);
}

const BOOK_MOST = 300;
const OF_ONE_MOST = 99;
type Kept = { skill: string; value: number };
const keptIn = (book: Thing): Kept[] =>
  Array.isArray(book.data['scrolls']) ? (book.data['scrolls'] as Kept[]) : [];

function receiveScroll(book: Thing, scroll: Thing, by: Being): boolean {
  if (reach(book, by) > 2) return false;
  const skill = String(scroll.data['skill'] ?? '');
  const value = Number(scroll.data['value'] ?? 0);
  if (scroll.kind !== 'power scroll' || !skill || !value) {
    by.tellCliloc(1155691); // This book only holds Power Scrolls.
    return false;
  }
  // From Endless Journey, Khal Ankur's spawn's scrolls are shard bound and "cannot be placed in a scroll book" (game/features/champion-spawns/index.ts).
  if (scroll.data['shardBound'] === true) {
    by.tell('That scroll is shard bound and cannot be placed in a scroll book.');
    return false;
  }
  if (book.data['lockedDown'] === undefined || !houseOf(book)) {
    by.tellCliloc(1151765); // You must lock this book down in a house to add scrolls to it.
    return false;
  }
  const kept = keptIn(book);
  if (kept.length >= BOOK_MOST) return false;
  if (kept.filter((one) => one.skill === skill && one.value === value).length >= OF_ONE_MOST)
    return false;
  book.set('scrolls', [...kept, { skill, value }]);
  scroll.remove();
  by.tellCliloc(1155692); // You add the scroll to your Power Scroll book.
  return true;
}

// ---- the scroll books' window -------------------------------------------------------------------

/** One sort of scroll a book holds: its skill, its level (none for a scroll of alacrity), and how many. */
export interface ScrollGroup {
  readonly skill: string;
  readonly value?: number;
  readonly count: number;
}

/** What a scroll book's window shows: its title, how many it holds of how many, and each sort. */
export interface ScrollBookView {
  readonly title: Words;
  readonly kept: number;
  readonly most: number;
  readonly groups: readonly ScrollGroup[];
}

/** What a scroll book's window answers with: a sort taken out, or a page turned to. */
export type ScrollPress = { take: ScrollGroup } | { page: number };

/** The scrolls a book holds, by skill and level, the skills in order and the least level first. */
export function groupScrolls(kept: readonly { skill: string; value?: number }[]): ScrollGroup[] {
  const groups = new Map<string, { skill: string; value?: number; count: number }>();
  for (const one of kept) {
    const key = `${one.skill} ${one.value ?? ''}`;
    const group = groups.get(key);
    if (group) group.count++;
    else
      groups.set(key, {
        skill: one.skill,
        ...(one.value !== undefined ? { value: one.value } : {}),
        count: 1,
      });
  }
  return [...groups.values()].sort((a, b) =>
    a.skill === b.skill ? (a.value ?? 0) - (b.value ?? 0) : a.skill < b.skill ? -1 : 1,
  );
}

/**
 * A scroll book's window: how many it holds, then each sort of scroll with
 * how many there are and a button to take one out, over pages the server
 * turns.
 */
export function scrollBookSheet(view: ScrollBookView, page: number, kind: number) {
  return window<ScrollPress>(
    { title: view.title, width: 320, height: 420, kind, gap: 'm' },
    text(`${view.kept} of ${view.most} scrolls`, { tone: 'muted' }),
    list<ScrollGroup, ScrollPress>({
      items: view.groups,
      page,
      height: 'grow',
      pager: { turn: (to) => ({ page: to }) },
      row: (group) => [
        text(`${group.skill}${group.value !== undefined ? ` ${group.value}` : ''}`, {
          crop: true,
          width: 'grow',
        }),
        text(`${group.count}`, { tone: 'muted' }),
        button<ScrollPress>({ take: group }, { label: 'Take' }),
      ],
      empty: text('There are no scrolls in it.', { tone: 'muted' }),
    }),
  );
}

/**
 * Shows a scroll book's window until it is closed: `view` is what it shows,
 * or nothing once it may not be (they are too far); `take` takes a scroll
 * of a sort out, and is false where none was, which closes it.
 */
export function showScrollBook(
  by: Being,
  kind: number,
  view: () => ScrollBookView | undefined,
  take: (group: ScrollGroup) => boolean,
): void {
  live<number, ScrollPress>(by, {
    state: 0,
    draw: (page) => {
      const now = view();
      return now ? scrollBookSheet(now, page, kind) : undefined;
    },
    answer: ({ pressed }, page) => {
      if ('page' in pressed) return pressed.page;
      return view() && take(pressed.take) ? page : undefined;
    },
  });
}

/** Sample books: of a few sorts, and of more than fit a page. */
export const sampleScrolls = (sorts: number, values?: readonly number[]): ScrollGroup[] =>
  sample
    .skills()
    .slice(0, sorts)
    .map((skill, i) => ({
      skill,
      ...(values ? { value: values[i % values.length]! } : {}),
      count: 1 + (i % 4),
    }));

const POWER_BOOK_WINDOW = windowKind(0x7f41, import.meta.url, 'the power scroll book');

const powerView = (groups: readonly ScrollGroup[]): ScrollBookView => ({
  title: { cliloc: 1155689 }, // Power Scrolls
  kept: groups.reduce((sum, one) => sum + one.count, 0),
  most: BOOK_MOST,
  groups,
});

previews(
  'power scroll book',
  {
    empty: () => scrollBookSheet(powerView([]), 0, POWER_BOOK_WINDOW),
    'a few scrolls': () =>
      scrollBookSheet(powerView(sampleScrolls(5, [105, 110, 115, 120])), 0, POWER_BOOK_WINDOW),
    'many, the last page': () =>
      scrollBookSheet(powerView(sampleScrolls(40, [105, 110, 115, 120])), 99, POWER_BOOK_WINDOW),
  },
  {
    description:
      "The 2014 holiday gift's power scroll book, used within two paces: its scrolls by skill and level, each taken out one at a time.",
    file: import.meta.url,
  },
);

function openBook(book: Thing, by: Being): void {
  if (reach(book, by) > 2) return;
  showScrollBook(
    by,
    POWER_BOOK_WINDOW,
    () => (book.exists && reach(book, by) <= 2 ? powerView(groupScrolls(keptIn(book))) : undefined),
    (group) => {
      const now = keptIn(book);
      const at = now.findIndex((one) => one.skill === group.skill && one.value === group.value);
      if (at < 0) return false;
      const scroll = by.give('power scroll', 1);
      if (!scroll) {
        by.tellCliloc(502868); // Your backpack is too full.
        return false;
      }
      scroll.set('skill', group.skill);
      scroll.set('value', group.value);
      book.set(
        'scrolls',
        now.filter((_, i) => i !== at),
      );
      by.tellCliloc(1155690); // You remove a Power Scroll and put it in your pack.
      return true;
    },
  );
}

export default [
  item('steam powered beverage maker', {
    graphic: 0x9a96,
    since: 'hs',
    onCreate: blessed(1123598),
    onLook: () => ({ cliloc: 1123598 }),
  }),
  item('grinder', {
    graphic: 0x9a97,
    since: 'hs',
    onCreate: blessed(1123599),
    onLook: () => ({ cliloc: 1123599 }),
    onUse: (grinder, by) => grind(grinder, by),
  }),
  item('marble fireplace', {
    graphic: FIREPLACE_PIECES[0]!,
    alsoGraphics: FIREPLACE_PIECES.slice(1),
    everyOne: true,
    since: 'hs',
    onLook: () => ({ cliloc: 1021117 }),
    reach: 3,
    onUse: (piece, by) => lightFireplace(piece, by),
  }),
  item('power scroll book', {
    graphic: 0x9a95,
    alsoGraphics: [0x9aa7],
    hue: 1153,
    since: 'hs',
    onCreate: blessed(1155684),
    onLook: () => ({ cliloc: 1155684 }),
    onUse: (book, by) => openBook(book, by),
    onReceive: (book, given, by) => receiveScroll(book, given, by),
    tooltip: (book) => [
      { cliloc: 1151797, args: `${keptIn(book).length}\t${BOOK_MOST}` }, // Scrolls in book: ~1_val~/~2_val~
    ],
  }),
  item('coffee grounds', {
    graphic: GROUNDS,
    since: 'hs',
    onCreate: named(1155735),
    onLook: () => ({ cliloc: 1155735 }),
  }),
];
