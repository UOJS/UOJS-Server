import { item, type Being, type Thing } from '@uojs/server/scripting';
import { Sheet, askSheet, askThen, previews, sample, windowKind } from '../_ui/index.ts';

/**
 * A runebook.
 *
 * Up to sixteen marked runes are dropped into it, each kept inside it as the
 * rune it was; recall scrolls dropped on it are its charges, up to the most
 * it holds (six for one bought or found, five to ten for one an Inscription
 * makes, by the scribe's skill and the book's quality). Opened from the pack
 * or within a step (three from Mondain's Legacy on), it is the game's own
 * runebook: its charges, an index of its sixteen places (each rune in its
 * facet's colour, used on a charge by its button) and a page for each two
 * runes, where each rune's place is read as a sextant reads it, with:
 *
 * - Recall, on a charge: no reagents, and the spell read as from a scroll.
 * - Recall and Gate Travel, cast by the reader from their own spellbook.
 * - Drop rune: the rune back into the pack.
 * - Set default: the rune the charges go to first.
 * - From Age of Shadows, Sacred Journey, cast by a paladin from their own
 *   book of chivalry.
 *
 * and the book may be renamed. Its tooltip says its charges. A rune goes in
 * with a sound of its own (0x42), heard by whoever dropped it; not while
 * they have the book open before them ("You cannot place objects in the book
 * while viewing the contents.", 1005571).
 *
 * Locked down in a house, it is used only by those the house lets: before
 * Age of Shadows its owner, co-owners and friends (the lockdown rule of 23
 * November 1999: "Only the owner, co-owner, and friends of the house may use
 * or take items from a locked down stack"); from Age of Shadows anyone the
 * house lets in (not one banned from a public house, nor one off a private
 * one's lists) at the book's own access level, co-owners at first, which the
 * house's owner, or whoever locked it down, sets with Set Access (6203;
 * game/housing/houses-items.ts). Locked down, it is not renamed (502416), its runes are not
 * dropped out (502413), nor are runes dropped in (502413); Set default asks
 * for access. Staff use it anyway. Refused, it says it is not accessible
 * (502436).
 *
 * Before Stygian Abyss, travelling by it (by a charge or a spell read from
 * it) leaves it to recharge for seven seconds before it opens again ("This
 * book needs time to recharge.", 502406): the reference server's number, as
 * no publish note gives one, and its end with Stygian Abyss is the reference
 * server's too.
 *
 * Before Age of Shadows a runebook is drawn as a spellbook is (0xEFA), in its
 * own colour: the runebook's look is of Age of Shadows' art. It is a
 * runebook still, by its kind kept in its data, and no spellbook to cast from.
 */

const RUNEBOOK = 0x22c5;
/** Its look before Age of Shadows: a spellbook's. */
export const OLD_RUNEBOOK = 0x0efa;
export const RECALL = 32;
export const GATE = 52;
/** Sacred Journey, in a paladin's book. */
export const SACRED_JOURNEY = 210;
const MAX_RUNES = 16;
export const MAP_NAMES = ['Felucca', 'Trammel', 'Ilshenar', 'Malas', 'Tokuno', 'Ter Mur'];

export const runesIn = (book: Thing): Thing[] =>
  book
    .contents()
    .filter((one) => book.engine.isRune(one))
    .sort((a, b) => a.serial - b.serial);
export const charges = (book: Thing): number => Number(book.data['charges'] ?? 0);
/** The most charges a book holds: a scribe's book its own; any other six, and from Samurai Empire on twelve. */
export const maxCharges = (book: Thing): number =>
  Number(book.data['maxCharges'] ?? (book.engine.era.atLeast('se') ? 12 : 6));

/** How long a runebook rests after it has been travelled by, before Stygian Abyss, in seconds. */
const RECHARGE_SECONDS = 7;
/** Until when each book rests, by serial, by the game's clock: each world's own. */
const resting = new WeakMap<object, Map<number, number>>();
const restsOf = (book: Thing): Map<number, number> => {
  let kept = resting.get(book.engine);
  if (!kept) resting.set(book.engine, (kept = new Map()));
  return kept;
};

/** It has been travelled by: before Stygian Abyss it rests a while. */
export function travelled(book: Thing): void {
  if (!book.engine.era.atLeast('sa'))
    restsOf(book).set(book.serial, book.engine.now() + RECHARGE_SECONDS);
}
/** Whether it is resting still, and so will not open. */
export const recharging = (book: Thing): boolean =>
  (restsOf(book).get(book.serial) ?? 0) > book.engine.now();

/** Whether it is locked down in a house (itself, or in a container that is). */
export const lockedDown = (book: Thing): boolean => book.data['lockedDown'] !== undefined;

type HouseRules = {
  hasAccess(by: Being, house: number): boolean;
  befriends(by: Being, house: number): boolean;
  secureAccess(
    by: Being,
    house: number,
    level: 'owner' | 'co-owner' | 'friend' | 'guild' | 'anyone',
  ): boolean;
};
/** The access level of a locked-down book of runes, from Age of Shadows: co-owners at first. */
export const accessOf = (book: Thing): 'owner' | 'co-owner' | 'friend' | 'guild' | 'anyone' => {
  const level = book.data['access'];
  return level === 'owner' || level === 'friend' || level === 'guild' || level === 'anyone'
    ? level
    : 'co-owner';
};

/** Whether someone may use a book of runes: anyone, unless it is locked down in a house that does not let them. */
export function mayUse(book: Thing, by: Being): boolean {
  if (by.isStaff || !lockedDown(book)) return true;
  let root: Thing = book;
  while (root.container) root = root.container;
  const at = root.spot && root.map !== undefined ? { map: root.map, ...root.spot } : undefined;
  const house = at ? book.engine.houseAt(at)?.serial : undefined;
  const rules = book.engine.service<HouseRules>('houses');
  if (house === undefined || !rules) return false;
  if (!book.engine.era.atLeast('aos')) return rules.befriends(by, house);
  return rules.hasAccess(by, house) && rules.secureAccess(by, house, accessOf(book));
}

function within(book: Thing, by: Being): boolean {
  if (book.holder?.is(by)) return true;
  const spot = book.spot;
  const reach = book.engine.era.atLeast('ml') ? 3 : 1;
  return (
    spot !== undefined && book.map === by.map && by.distanceTo({ map: by.map, ...spot }) <= reach
  );
}

/** Where a rune leads, as a sextant reads it: "Nowhere" for one that leads nowhere. */
function placeOf(by: Being, rune: Thing): string {
  const mark = by.engine.runeMark(rune);
  if (!mark) return 'Nowhere';
  return (
    by.engine
      .service<{
        coordinates(at: { map: number; x: number; y: number }): string | undefined;
      }>('fishing')
      ?.coordinates(mark) ?? `${MAP_NAMES[mark.map] ?? 'Unknown'} ${mark.x}, ${mark.y}`
  );
}

/**
 * Marks a book of runes as open before someone, for as long as its window
 * is: kept with them while they are in the game. Returns what takes the mark
 * away again, if it is still this opening's.
 */
export function reading(book: Thing, by: Being): () => void {
  const mark = { book: book.serial };
  by.data[READING] = mark;
  return () => {
    if (by.data[READING] === mark) delete by.data[READING];
  };
}
const READING = 'reading runes';
/** Whether someone has a book of runes open before them. */
export const isReading = (book: Thing, by: Being): boolean =>
  (by.data[READING] as { book?: number } | undefined)?.book === book.serial;

function open(book: Thing, by: Being): void {
  if (!within(book, by)) return by.tellCliloc(500446); // That is too far away.
  if (!mayUse(book, by)) return by.tellCliloc(502436); // That is not accessible.
  if (recharging(book)) return by.tellCliloc(502406); // This book needs time to recharge.
  const runes = runesIn(book);
  const fallback = Number(book.data['default'] ?? 0);
  const view: RunebookView = {
    charges: charges(book),
    maxCharges: maxCharges(book),
    runes: runes.map((rune) => ({
      name: book.engine.markOf(rune)?.trim() || '(indescript)',
      hue: MAP_HUES[book.engine.runeMark(rune)?.map ?? 0] ?? 0,
      place: placeOf(by, rune),
    })),
    default: runes.findIndex((rune) => rune.serial === fallback),
    journey: book.engine.era.atLeast('aos'),
  };
  const closed = reading(book, by);
  runebookSheet(view).showThen(by, (answer) => {
    closed();
    if (!answer || !book.exists || !within(book, by) || !mayUse(book, by)) return;
    const pressed = answer.pressed;
    if (pressed === 'rename') {
      if (lockedDown(book) && !by.isStaff) return by.tellCliloc(502416); // That cannot be done while the book is locked down.
      askTitle(by, (title) => {
        if (title === undefined) return by.tellCliloc(502415); // Request cancelled.
        if (!book.exists) return;
        book.rename(title.trim().slice(0, 40));
        by.tellCliloc(1041531); // You have changed the title of the rune book.
      });
      return;
    }
    const [what, index] = Object.entries(pressed)[0] as [string, number];
    const rune = runesIn(book)[index];
    if (!rune) return by.tellCliloc(502423); // This place in the book is empty.
    if (what === 'charge') {
      if (charges(book) <= 0) {
        by.tellCliloc(502412); // There are no charges left on that item.
        return open(book, by);
      }
      travelled(book);
      by.cast('Recall', { at: rune, charged: book });
    } else if (what === 'recall' || what === 'gate' || what === 'journey') {
      const [id, spell] =
        what === 'recall'
          ? [RECALL, 'Recall']
          : what === 'gate'
            ? [GATE, 'Gate Travel']
            : [SACRED_JOURNEY, 'Sacred Journey'];
      if (!by.isStaff && !by.engine.inSpellbook(by, id)) return by.tellCliloc(500015); // You do not have that spell!
      travelled(book);
      by.cast(spell, { at: rune });
    } else if (what === 'drop') {
      if (lockedDown(book) && !by.isStaff) return by.tellCliloc(502413); // That cannot be done while the book is locked down.
      const pack = by.pack;
      if (!pack || !rune.putIn(pack)) return;
      if (Number(book.data['default'] ?? 0) === rune.serial) book.set('default', undefined);
      by.tellCliloc(502421); // You have removed the rune.
      open(book, by);
    } else if (what === 'default') {
      book.set('default', rune.serial);
      by.tellCliloc(502417); // New default location set.
      open(book, by);
    }
  });
}

// ---- the window -------------------------------------------------------------------

const RUNEBOOK_WINDOW = windowKind(0x7d4d, import.meta.url, 'a runebook');
const RENAME_WINDOW = windowKind(0x7d4e, import.meta.url, 'a book of runes renamed');

/** A rune's name in the book in the game's colour for its facet: Felucca's, Trammel's, Ilshenar's, Malas's, Tokuno's, Ter Mur's. */
const MAP_HUES = [81, 10, 1102, 1102, 1154, 1645];
/** A rune's name's box on a page: the client cuts off what runs past it, as the game's window has it. */
const NAME_BOX = [115, 17] as const;

/** What the runebook's window shows: its charges, its runes, the default, and whether Sacred Journey is offered. */
export interface RunebookView {
  charges: number;
  maxCharges: number;
  /** Each rune, in order: its name, its facet's colour, and where it leads as a sextant reads it. */
  runes: readonly { name: string; hue: number; place: string }[];
  /** The index of the default rune; -1 for none. */
  default: number;
  /** From Age of Shadows: a paladin's way. */
  journey: boolean;
}

/** What its buttons stand for: the book renamed, or something done with a rune, by its place in the book. */
export type RunebookPress =
  | 'rename'
  | { charge: number }
  | { recall: number }
  | { gate: number }
  | { journey: number }
  | { drop: number }
  | { default: number };

/**
 * The runebook, as the game draws it: an index of its sixteen places, then a
 * page for each two runes with what may be done with them, turned by the
 * tabs at its foot and the corners. Its buttons keep the numbers they have
 * always had here, for players' macros: Rename 1, then for each rune (from
 * the first) Recall on a charge, Recall, Gate Travel, Drop rune, Set default
 * and, from Age of Shadows, Sacred Journey; the index's runes from 120.
 */
export function runebookSheet(view: RunebookView): Sheet<RunebookPress> {
  const sheet = new Sheet<RunebookPress>({
    width: 452,
    height: 236,
    frame: 0,
    kind: RUNEBOOK_WINDOW,
    at: [150, 200],
  });
  const per = view.journey ? 6 : 5;
  const id = (rune: number, nth: number): { id: number } => ({ id: 2 + per * rune + nth });
  const { runes } = view;
  const name = (i: number): string => runes[i]?.name ?? 'Empty';
  // The book, and its two lines of ornament.
  sheet.picture(100, 10, 2200);
  for (let i = 0; i < 2; i++) {
    let x = 125 + i * 165;
    sheet.picture(x, 50, 57);
    x += 20;
    for (let j = 0; j < 6; j++, x += 15) sheet.picture(x, 50, 58);
    sheet.picture(x - 5, 50, 59);
  }
  // The tabs to the pages of runes, where there are any.
  if (runes.length > 0) {
    for (let i = 0; i < 4; i++) sheet.turn(130 + i * 35, 187, 2 + i, [2225 + i, 2225 + i]);
    for (let i = 0; i < 4; i++) sheet.turn(300 + i * 35, 187, 6 + i, [2229 + i, 2229 + i]);
  }
  sheet
    .html(140, 40, 80, 18, 'Charges:')
    .html(300, 40, 100, 18, 'Max Charges:')
    .html(220, 40, 30, 18, String(view.charges))
    .html(400, 40, 30, 18, String(view.maxCharges));

  // The index: Rename, and each of its sixteen places, a rune's used on a charge.
  sheet
    .page(1)
    .button(125, 15, 'rename', [2472, 2473], { id: 1 })
    .cliloc(158, 22, 100, 18, 1011299); // Rename book
  for (let i = 0; i < MAX_RUNES; i++) {
    const [x, y] = [Math.floor(i / 8) * 160, (i % 8) * 15];
    sheet
      .button(130 + x, 65 + y, { charge: i }, [2103, 2104], { id: 120 + i })
      .cropped(145 + x, 60 + y, ...NAME_BOX, name(i), runes[i]?.hue ?? 0);
  }
  if (runes.length > 0) sheet.turn(393, 14, 2, [2206, 2206]);

  // A page for each two runes.
  if (runes.length > 0)
    for (let page = 0; page < MAX_RUNES / 2; page++) {
      sheet.page(2 + page).turn(125, 14, 1 + page, [2205, 2205]);
      if (page < MAX_RUNES / 2 - 1) sheet.turn(393, 14, 3 + page, [2206, 2206]);
      for (let half = 0; half < 2; half++) {
        const i = page * 2 + half;
        const x = half * 160;
        sheet.button(130 + x, 65, { charge: i }, [2103, 2104], id(i, 0));
        const rune = runes[i];
        if (rune) {
          const art = i === view.default ? 2360 : 2361;
          sheet
            .cropped(145 + x, 60, ...NAME_BOX, name(i), rune.hue)
            .html(135 + x, 80, 130, 38, rune.place)
            .button(135 + x, 115, { drop: i }, [2437, 2438], id(i, 3))
            .cliloc(150 + x, 115, 100, 18, 1011298) // Drop rune
            .button(160 + half * 140, 20, { default: i }, [art, art], id(i, 4))
            .cliloc(175 + half * 140, 15, 100, 18, 1011300); // Set default
        } else sheet.text(145 + x, 60, 'Empty', 0);
        sheet
          .button(135 + x, 140, { recall: i }, [2103, 2104], id(i, 1))
          .html(150 + x, 136, 110, 20, 'Recall')
          .button(135 + x, 158, { gate: i }, [2103, 2104], id(i, 2))
          .html(150 + x, 154, 110, 20, 'Gate Travel');
        if (view.journey)
          sheet
            .button(135 + x, 176, { journey: i }, [2103, 2104], id(i, 5))
            .html(150 + x, 172, 110, 20, 'Sacred Journey');
      }
    }
  return sheet;
}

/** Asks for a book of runes' new title (a runebook's, a runic atlas's): what was typed, or nothing if they cancelled. */
export function askTitle(by: Being, then: (title: string | undefined) => void): void {
  askThen(
    by,
    {
      title: 'Rename book',
      text: 'Please enter a title for the runebook:',
      limit: 40,
      kind: RENAME_WINDOW,
    },
    then,
  );
}

/** A sample runebook for its previews: so many runes, on facets in turn, the third the default. */
const sampleBook = (count: number, journey = true): RunebookView => ({
  charges: count > 0 ? 4 : 0,
  maxCharges: 6,
  runes: sample.names(count).map((name, i) => ({
    name: `${name}'s house`,
    hue: MAP_HUES[i % MAP_HUES.length] ?? 0,
    place: i % 5 === 4 ? 'Nowhere' : `${10 + i}o ${i * 3}'N, ${40 + i}o ${i * 2}'W`,
  })),
  default: count > 2 ? 2 : -1,
  journey,
});

previews(
  'runebook',
  {
    empty: () => runebookSheet(sampleBook(0)),
    'three runes': () => runebookSheet(sampleBook(3)),
    'full, before Age of Shadows': () => runebookSheet(sampleBook(16, false)),
    'a long name': () =>
      runebookSheet({
        ...sampleBook(1),
        runes: [{ name: 'The Lighthouse at the End of the World', hue: 10, place: 'Nowhere' }],
      }),
  },
  {
    description:
      "A runebook opened: its sixteen places, and a page for each two runes (the pages and tabs are the client's to turn).",
    file: import.meta.url,
  },
);
previews(
  'rename a book of runes',
  {
    asked: () =>
      askSheet({
        title: 'Rename book',
        text: 'Please enter a title for the runebook:',
        limit: 40,
        kind: RENAME_WINDOW,
      }),
  },
  { description: "A runebook's or a runic atlas's Rename book.", file: import.meta.url },
);

export default item('runebook', {
  name: 'a runebook',
  graphic: RUNEBOOK,
  hue: 0x461,
  everyOne: true,
  // Three tiles from Mondain's Legacy on; `within` holds it to one before.
  reach: 3,
  onCreate(book) {
    if (!book.engine.era.atLeast('aos')) book.engine.setGraphic(book, OLD_RUNEBOOK);
    // Every runebook is blessed, kept by its owner through death; it weighs three stones, and one from Samurai Empire on.
    book.set('blessed', true);
    book.set('weight', book.engine.era.atLeast('se') ? 1 : 3);
  },
  onUse: (book, by) => open(book, by),
  onReceive: (book, given, by) => receive(book, given, by, MAX_RUNES),
  tooltip: (book) => [{ cliloc: 1060741, args: String(charges(book)) }], // charges: ~1_val~
});

/**
 * Something dropped on a book of runes (a runebook, a runic atlas): a marked
 * rune kept inside as it was, up to the most it holds, or recall scrolls
 * taken as its charges. Undefined for anything else.
 */
export function receive(book: Thing, given: Thing, by: Being, most: number): boolean | undefined {
  if (given.engine.isRune(given)) {
    if (lockedDown(book) && !by.isStaff) {
      by.tellCliloc(502413, undefined, { hue: 0x35 }); // That cannot be done while the book is locked down.
      return false;
    }
    if (isReading(book, by)) {
      by.tellCliloc(1005571); // You cannot place objects in the book while viewing the contents.
      return false;
    }
    if (runesIn(book).length >= most) {
      by.tellCliloc(502401); // This runebook is full.
      return false;
    }
    if (!given.engine.runeMark(given)) {
      by.tellCliloc(502409); // This rune does not have a marked location.
      return false;
    }
    // The rune is kept inside, as it was: its mark and its name.
    const mark = given.engine.runeMark(given);
    const name = given.engine.markOf(given);
    const before = new Set(book.contents().map((one) => one.serial));
    book.add('recall rune', 1);
    const kept = book.contents().find((one) => !before.has(one.serial));
    if (!kept || !mark) return false;
    given.engine.markRune(kept, mark, name ?? `${mark.x}, ${mark.y}`);
    // A ship's rune still leads to its ship, wherever it sails (High Seas).
    if (given.data['shipRune'] !== undefined) kept.set('shipRune', given.data['shipRune']);
    by.hear(0x42);
    return true;
  }
  if (given.engine.scrollSpell(given) === RECALL) {
    const room = maxCharges(book) - charges(book);
    if (room <= 0) {
      by.tellCliloc(502410); // This book already has the maximum amount of charges.
      return false;
    }
    const used = Math.min(room, given.amount);
    book.set('charges', charges(book) + used);
    by.sound(0x249);
    // One of them is used up by the taking; the rest here.
    if (used > 1) given.consume(used - 1);
    return true;
  }
  return undefined;
}
