import { Sheet, previews, windowKind } from '../../_ui/index.ts';

/**
 * The jewelry box's window (Publish 98.2's holiday gift of 2017), as the
 * client draws it: 600 by 481 on its own picture (0x9CCA), "Jewelry Box"
 * (1157694) across its top, "Select Filter:" (1157695) and the six filters
 * beside it (Ring 1154607, Bracelet 1079905, Earrings 1079903, Necklace
 * 1157697, Talisman 1071023, All 1062229), the one in force lit; below, what
 * it holds, fifty to a page, ten across and five down, each on its own
 * square (0x92F) that gives it back to the pack when clicked; at the foot
 * "Items: ~1_NUM~ of ~2_MAX~" (1157698), "Page ~1_CUR~ of ~2_MAX~"
 * (1153561), the first, previous, next and last page buttons about PAGE
 * (1153562), and ADD JEWELRY (1157696).
 *
 * The buttons keep the client's numbers (players' macros press them by
 * number): previous 1, next 2, ADD JEWELRY 3, first 11, last 12, the
 * filters 101, 102, 104, 108, 116 and 132, and each piece its own serial.
 */

/** What the box's filter shows: one sort of jewellery, or all of them. */
export type JewelSort = 'ring' | 'bracelet' | 'earrings' | 'necklace' | 'talisman';
export type JewelFilter = JewelSort | 'all';

/** A button of the window: a page, ADD JEWELRY, a filter, or a piece taken out. */
export type JewelryPress =
  'previous' | 'next' | 'first' | 'last' | 'add' | { filter: JewelFilter } | { take: number };

/** One piece on show: its look, and the thing whose tooltip it shows. */
export interface ShownJewel {
  serial: number;
  graphic: number;
  hue: number;
}

/** What the window shows, as plain values. */
export interface JewelryBoxView {
  filter: JewelFilter;
  /** How many pieces the filter lets through, and the most the box holds. */
  count: number;
  most: number;
  /** The page shown, from 0, and how many there are. */
  page: number;
  pages: number;
  /** The pieces on the page, in order. */
  shown: readonly ShownJewel[];
}

export const JEWELRY_WINDOW = windowKind(0x7c56, import.meta.url, 'the jewelry box');
/** Fifty pieces to a page. */
export const JEWELS_PER_PAGE = 50;

/** The filters in the window's order: their words, their buttons' numbers and where they stand. */
const FILTERS: readonly (readonly [JewelFilter, number, number, number, number])[] = [
  ['ring', 1154607, 101, 160, 30],
  ['bracelet', 1079905, 102, 285, 30],
  ['earrings', 1079903, 104, 410, 30],
  ['necklace', 1157697, 108, 160, 55],
  ['talisman', 1071023, 116, 285, 55],
  ['all', 1062229, 132, 410, 55],
];
const LABEL = 0x7fff;
const LIT = 0x421f;
const TITLE = 0x7ff0;

/** How many pages a count of pieces fills. */
export const jewelPages = (count: number): number => Math.ceil(count / JEWELS_PER_PAGE);

export function jewelryBoxSheet(view: JewelryBoxView): Sheet<JewelryPress> {
  const sheet = new Sheet<JewelryPress>({
    width: 600,
    height: 481,
    frame: 0,
    kind: JEWELRY_WINDOW,
    at: [100, 100],
  })
    .picture(0, 0, 0x9cca)
    .cliloc(40, 2, 500, 20, 1114513, { args: '#1157694', color: TITLE }) // Jewelry Box
    .cliloc(50, 30, 100, 20, 1157695, TITLE) // Select Filter:
    .cliloc(41, 350, 123, 20, 1157698, { args: `${view.count}\t${view.most}`, color: TITLE }) // Items: ~1_NUM~ of ~2_MAX~
    .cliloc(212, 350, 123, 20, 1153561, {
      args: `${view.pages > 0 ? view.page + 1 : 0}\t${view.pages}`,
      color: TITLE,
    }) // Page ~1_CUR~ of ~2_MAX~
    .cliloc(416, 350, 100, 20, 1153562, TITLE); // PAGE
  for (const [filter, words, id, x, y] of FILTERS)
    sheet
      .cliloc(x + 40, y, 90, 20, words, view.filter === filter ? LIT : LABEL)
      .button(x, y, { filter }, [0xfa5, 0xfa7], { id });
  sheet
    .button(356, 353, 'first', [0x15e3, 0x15e7], { id: 11 })
    .button(376, 350, 'previous', [0xfae, 0xfb0], { id: 1 })
    .button(526, 350, 'next', [0xfa5, 0xfa7], { id: 2 })
    .button(560, 353, 'last', [0x15e1, 0x15e5], { id: 12 })
    .cliloc(270, 385, 100, 20, 1157696, LABEL) // ADD JEWELRY
    .button(225, 385, 'add', [0xfab, 0xfad], { id: 3 });
  view.shown.forEach((one, i) => {
    const x = Math.floor(i / 5) * 50;
    const y = (i % 5) * 50;
    sheet
      .button(50 + x, 90 + y, { take: one.serial }, [0x92f, 0x92f], {
        id: one.serial,
      })
      .item(57 + x, 108 + y, one.graphic, { hue: one.hue, properties: one.serial });
  });
  return sheet;
}

const RINGS = [0x108a, 0x1f09, 0x4212];
const sampleJewels = (count: number): ShownJewel[] =>
  Array.from({ length: count }, (_, i) => ({
    serial: 0x40002000 + i,
    graphic: RINGS[i % RINGS.length]!,
    hue: i % 7 === 0 ? 0x47e : 0,
  }));
previews(
  'jewelry box',
  {
    empty: () =>
      jewelryBoxSheet({ filter: 'all', count: 0, most: 500, page: 0, pages: 0, shown: [] }),
    'a few rings': () =>
      jewelryBoxSheet({
        filter: 'ring',
        count: 7,
        most: 500,
        page: 0,
        pages: 1,
        shown: sampleJewels(7),
      }),
    'a full page of three': () =>
      jewelryBoxSheet({
        filter: 'all',
        count: 120,
        most: 500,
        page: 1,
        pages: 3,
        shown: sampleJewels(50),
      }),
  },
  {
    description:
      'A jewelry box locked down in a house: its pieces by the filter in force, fifty to a page, each given back when clicked, and ADD JEWELRY.',
    file: import.meta.url,
  },
);
