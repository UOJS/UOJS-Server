import type { CanvasPart } from '@uojs/server/scripting';
import { Sheet, type Answer, type Art, type SheetOptions } from './sheet.ts';
import { escapeMarkup, type Words } from './layout.ts';

/**
 * The game's own windows that recur across its scripts, each placed part
 * for part as the game sends it: the confirmations (the stone one, the
 * question, the offer, quitting a quest), the readers (a scroll or a book,
 * a picture alone, an item's lore), the selection grid, the small "Select"
 * list, the rewards list and the classic facing windows. Each is a Sheet
 * whose buttons stand for values, built from the numbers the game's window
 * has; a window moved onto one is sent exactly as before (the tests compare
 * each with the window it was by hand).
 */

/** Words placed by hand, as a canvas has them: the client's by number, markup, or a line of words. */
export type WordsPart = Extract<
  CanvasPart,
  { cliloc: number } | { words: string } | { text: string }
>;

/** Where and what the window is: a Sheet's options without its size, which each look says. */
export type ClassicPlace = Pick<SheetOptions, 'kind' | 'at' | 'closable' | 'closeAfter'>;

const placeOf = (o: ClassicPlace): ClassicPlace => ({
  ...(o.kind !== undefined ? { kind: o.kind } : {}),
  ...(o.at !== undefined ? { at: o.at } : {}),
  ...(o.closable !== undefined ? { closable: o.closable } : {}),
  ...(o.closeAfter !== undefined ? { closeAfter: o.closeAfter } : {}),
});

/** Words as a part at a place: the client's (in a colour), or the script's markup, in a box. */
function wordsAt(
  x: number,
  y: number,
  width: number,
  height: number,
  said: Words,
  color?: number,
): WordsPart {
  return typeof said === 'string'
    ? { x, y, words: said, width, height }
    : {
        x,
        y,
        cliloc: said.cliloc,
        width,
        height,
        ...(said.args !== undefined ? { args: said.args } : {}),
        ...(color !== undefined ? { color } : {}),
      };
}

// ---- a confirmation, as the game placed it ---------------------------------------------------

/** One of a confirmation's two buttons, placed: `agree` true for its yes. */
export interface ConfirmButton {
  x: number;
  y: number;
  agree: boolean;
  art: Art;
  id?: number;
  tooltip?: number;
}

const isConfirmButton = (part: CanvasPart | ConfirmButton): part is ConfirmButton =>
  'agree' in part;

export interface ClassicConfirmOptions extends ClassicPlace {
  width: number;
  height: number;
  /** The canvas's own frame: 5054 if not said, 0 for none (a frame drawn as a part instead). */
  frame?: number;
  /** What is drawn, in the order sent: the canvas's own parts (frames, pictures, words) and the two buttons. */
  parts: readonly (CanvasPart | ConfirmButton)[];
}

/**
 * A confirmation of the game's placed part for part: its frames, pictures
 * and words as the canvas has them, and its two buttons standing for true
 * (agreed) and false. For a confirmation no look below has; read it with
 * `answer?.pressed === true`.
 */
export function classicConfirm(options: ClassicConfirmOptions): Sheet<boolean> {
  const sheet = new Sheet<boolean>({
    width: options.width,
    height: options.height,
    ...(options.frame !== undefined ? { frame: options.frame } : {}),
    ...placeOf(options),
  });
  for (const part of options.parts)
    if (isConfirmButton(part))
      sheet.button(part.x, part.y, part.agree, part.art, {
        ...(part.id !== undefined ? { id: part.id } : {}),
        ...(part.tooltip !== undefined ? { tooltip: part.tooltip } : {}),
      });
    else sheet.add(part);
  return sheet.component('classicConfirm');
}

/** An offer's one button, placed: what it stands for is taking what is offered. */
export interface OfferButton {
  x: number;
  y: number;
  take: true;
  art: Art;
  id?: number;
  tooltip?: number;
}

export interface ClassicOfferOptions extends ClassicPlace {
  width: number;
  height: number;
  /** The canvas's own frame: 5054 if not said, 0 for none. */
  frame?: number;
  /** What is drawn, in the order sent: the canvas's own parts and the one button. */
  parts: readonly (CanvasPart | OfferButton)[];
}

/**
 * An offer of the game's placed part for part, with one button to take it
 * (a plot's writ of lease to claim): its frames, pictures and words as the
 * canvas has them, and the button standing for true. Closed, it is not
 * taken; read it with `answer?.pressed === true`.
 */
export function classicOffer(options: ClassicOfferOptions): Sheet<true> {
  const sheet = new Sheet<true>({
    width: options.width,
    height: options.height,
    ...(options.frame !== undefined ? { frame: options.frame } : {}),
    ...placeOf(options),
  });
  for (const part of options.parts)
    if ('take' in part)
      sheet.button(part.x, part.y, true, part.art, {
        ...(part.id !== undefined ? { id: part.id } : {}),
        ...(part.tooltip !== undefined ? { tooltip: part.tooltip } : {}),
      });
    else sheet.add(part);
  return sheet.component('classicOffer');
}

/**
 * The stone confirmation (the Underworld's Puzzle Room and its gem): 297 by
 * 115 on 9200, a title and words in white, CANCEL at the left and OK at the
 * right.
 */
export function stoneConfirm(
  options: ClassicPlace & { title: Words; text: Words },
): Sheet<boolean> {
  return classicConfirm({
    width: 297,
    height: 115,
    frame: 9200,
    ...placeOf(options),
    parts: [
      wordsAt(10, 15, 275, 25, options.title, 0x7fff),
      wordsAt(10, 40, 275, 40, options.text, 0x7fff),
      { x: 5, y: 85, agree: false, art: [4017, 4018] },
      { x: 40, y: 87, cliloc: 1011012, width: 80, height: 25, color: 0x7fff }, // CANCEL
      { x: 215, y: 85, agree: true, art: [4023, 4024] },
      { x: 250, y: 87, cliloc: 1006044, width: 80, height: 25, color: 0x7fff }, // OK
    ],
  }).component('stoneConfirm');
}

/**
 * The small question (Embrace Honor's, a peerless master key's): 245 by 145
 * on 9250, the words, and the round OKAY and CANCEL of the client's art
 * (247 and 241). Its buttons are the client's 1 and 2 unless `ids` say.
 */
export function questionConfirm(
  options: ClassicPlace & { text: Words; ids?: readonly [yes: number, no: number] },
): Sheet<boolean> {
  const [yes, no] = options.ids ?? [];
  return classicConfirm({
    width: 245,
    height: 145,
    frame: 9250,
    ...placeOf(options),
    parts: [
      wordsAt(21, 20, 203, 70, options.text),
      { x: 157, y: 101, agree: true, art: [247, 248], ...(yes !== undefined ? { id: yes } : {}) },
      { x: 81, y: 100, agree: false, art: [241, 248], ...(no !== undefined ? { id: no } : {}) },
    ],
  }).component('questionConfirm');
}

/**
 * The offer (a race changed, a peerless lair entered): 240 by 135 on 9250,
 * the client's words, and OKAY (0xF7) at the right of CANCEL (0xF2). `color`
 * is the words' (none if not said); `ids` the buttons' numbers.
 */
export function offerConfirm(
  options: ClassicPlace & {
    text: Words;
    color?: number;
    ids?: readonly [yes: number, no: number];
  },
): Sheet<boolean> {
  const [yes, no] = options.ids ?? [];
  return classicConfirm({
    width: 240,
    height: 135,
    frame: 0x2422,
    ...placeOf(options),
    parts: [
      wordsAt(15, 15, 210, 75, options.text, options.color),
      { x: 160, y: 95, agree: true, art: [0xf7, 0xf8], ...(yes !== undefined ? { id: yes } : {}) },
      { x: 90, y: 95, agree: false, art: [0xf2, 0xf1], ...(no !== undefined ? { id: no } : {}) },
    ],
  }).component('offerConfirm');
}

/**
 * The titled confirmation (the anniversary furniture's): 291 by 159 on the
 * standard frame, "Confirm" (1049004) unless another `title`, the words, and
 * CANCEL (0xFB1) at the left, OK (0xFB7) at the right, in white.
 */
export function titledConfirm(
  options: ClassicPlace & { title?: Words; text: Words },
): Sheet<boolean> {
  return classicConfirm({
    width: 291,
    height: 159,
    frame: 0,
    ...placeOf(options),
    parts: [
      { x: 0, y: 0, panel: [291, 159], art: 0x13be },
      wordsAt(9, 8, 280, 20, options.title ?? { cliloc: 1049004 }, 0x7fff), // Confirm
      wordsAt(9, 35, 272, 100, options.text, 0x7fff),
      { x: 190, y: 133, agree: true, art: [0xfb7, 0xfb8] },
      { x: 225, y: 135, cliloc: 1006044, width: 90, height: 20, color: 0x7fff }, // OK
      { x: 5, y: 133, agree: false, art: [0xfb1, 0xfb2] },
      { x: 40, y: 135, cliloc: 1060051, width: 100, height: 20, color: 0x7fff }, // CANCEL
    ],
  }).component('titledConfirm');
}

// ---- quitting a quest ------------------------------------------------------------------------

/** The quest windows' dark see-through backing and its border of the client's pictures, 348 by 262. */
export const QUEST_FRAME: readonly CanvasPart[] = [
  { x: 0, y: 0, tiled: 0xa8e, width: 348, height: 262 },
  { x: 0, y: 0, alpha: [348, 262] },
  { x: 0, y: 15, picture: 0x27a8 },
  { x: 0, y: 30, tiled: 0x27a7, width: 17, height: 200 },
  { x: 0, y: 230, picture: 0x27aa },
  { x: 15, y: 0, picture: 0x280c },
  { x: 30, y: 0, tiled: 0x280a, width: 300, height: 17 },
  { x: 315, y: 0, picture: 0x280e },
  { x: 15, y: 244, picture: 0x280c },
  { x: 30, y: 244, tiled: 0x280a, width: 300, height: 17 },
  { x: 315, y: 244, picture: 0x280e },
  { x: 330, y: 15, picture: 0x27a8 },
  { x: 330, y: 30, tiled: 0x27a7, width: 17, height: 200 },
  { x: 330, y: 230, picture: 0x27aa },
  { x: 333, y: 2, picture: 0x2716 },
  { x: 333, y: 248, picture: 0x2716 },
  { x: 2, y: 248, picture: 0x2716 },
  { x: 2, y: 2, picture: 0x2716 },
];

/** One answer to the quitting window: a round button by its name, the client's words beside it, at its y. */
export interface QuitChoice {
  name: string;
  cliloc: number;
  y: number;
  on?: boolean;
}

/**
 * The window asking whether to quit a quest (the quest engine's Cancel, a
 * Mondain's Legacy quest's Resign): the quest frame, "Confirm Quest
 * Cancellation" (1049000), what is given up (`body`, parts as the canvas has
 * them), a round button for each answer, and OKAY. Its one button stands for
 * `'okay'`; which answer was on is `answer.on(name)` (`quitChosen`).
 */
export function quitConfirm(
  options: ClassicPlace & { body: readonly CanvasPart[]; choices: readonly QuitChoice[] },
): Sheet<'okay'> {
  const sheet = new Sheet<'okay'>({
    width: 350,
    height: 265,
    frame: 0,
    at: [120, 50],
    closable: false,
    ...placeOf(options),
  });
  sheet.add(
    ...QUEST_FRAME,
    { x: 25, y: 22, cliloc: 1049000, width: 200, height: 20, color: 0x7d00 }, // Confirm Quest Cancellation
    { x: 25, y: 40, picture: 0xbbf },
    ...options.body,
  );
  for (const choice of options.choices)
    sheet
      .radio(25, choice.y, choice.name, {
        art: [0x25f8, 0x25fb],
        ...(choice.on !== undefined ? { on: choice.on } : {}),
      })
      .cliloc(60, choice.y + 5, 280, 20, choice.cliloc, 0x7fff);
  return sheet.button(265, 220, 'okay', [0xf7, 0xf8]).component('quitConfirm');
}

/** The answer chosen in the quitting window, by its name: nothing if it was closed. */
export const quitChosen = (
  answer: Pick<Answer<'okay'>, 'on'> | undefined,
  choices: readonly QuitChoice[],
): string | undefined => choices.find((one) => answer?.on(one.name))?.name;

// ---- readers ---------------------------------------------------------------------------------

/** A page of a reader: its words, the buttons that turn to another page with words beside each, and a button of its own. */
export interface ReaderPage<T = never> {
  body: WordsPart;
  turns?: readonly { page: number; x: number; y: number; art: Art; label?: WordsPart }[];
  /** A button on this page, standing for a value (the game puts one on each page: the Arch Zealot's OKAY). */
  button?: { value: T; x: number; y: number; art?: Art; id?: number };
}

export interface ReaderOptions<T = never> extends ClassicPlace {
  width: number;
  height: number;
  /** The canvas's own frame: 5054 if not said, 0 for none. */
  frame?: number;
  /** A frame stretched over a box of the window (a scroll, a parchment), drawn first. */
  panel?: { art: number; x?: number; y?: number; width?: number; height?: number };
  /** A picture tiled over a box under a see-through patch (2624, the dark page, if not said): the dark page words are read on. */
  backing?: { x: number; y: number; width: number; height: number; tiled?: number };
  /** A picture of the client's (a portrait, a page), then an item's. */
  picture?: { picture: number; x: number; y: number; hue?: number };
  item?: {
    graphic: number;
    x: number;
    y: number;
    hue?: number;
    /** The thing, by serial, whose tooltip it shows. */
    properties?: number;
  };
  title?: WordsPart;
  subtitle?: WordsPart;
  /** What is read: one body, or pages the client turns (each after its page mark). */
  body?: WordsPart;
  pages?: readonly ReaderPage<T>[];
}

/**
 * Something to read, as the game's readers are placed: a frame (the canvas's
 * own, or one stretched over a box), the dark see-through backing, a
 * picture, an item, a title and a subtitle, and the words, or pages of them
 * the client turns, each with a button of its own if said. With no buttons
 * there is nothing to press: a right-click closes it.
 */
export function reader<T = never>(options: ReaderOptions<T>): Sheet<T> {
  const sheet = new Sheet<T>({
    width: options.width,
    height: options.height,
    ...(options.frame !== undefined ? { frame: options.frame } : {}),
    ...placeOf(options),
  });
  const p = options.panel;
  if (p)
    sheet.panel(
      p.x ?? 0,
      p.y ?? 0,
      p.width ?? options.width - (p.x ?? 0),
      p.height ?? options.height - (p.y ?? 0),
      p.art,
    );
  const back = options.backing;
  if (back)
    sheet
      .tiled(back.x, back.y, back.width, back.height, back.tiled ?? 2624)
      .alpha(back.x, back.y, back.width, back.height);
  const pic = options.picture;
  if (pic) sheet.picture(pic.x, pic.y, pic.picture, pic.hue);
  const it = options.item;
  if (it)
    sheet.item(it.x, it.y, it.graphic, {
      ...(it.hue !== undefined ? { hue: it.hue } : {}),
      ...(it.properties !== undefined ? { properties: it.properties } : {}),
    });
  for (const words of [options.title, options.subtitle, options.body]) if (words) sheet.add(words);
  options.pages?.forEach((one, i) => {
    sheet.page(i + 1).add(one.body);
    for (const turn of one.turns ?? []) {
      sheet.turn(turn.x, turn.y, turn.page, turn.art);
      if (turn.label) sheet.add(turn.label);
    }
    const press = one.button;
    if (press)
      sheet.button(press.x, press.y, press.value, press.art, {
        ...(press.id !== undefined ? { id: press.id } : {}),
      });
  });
  return sheet.component('reader');
}

/** A picture alone (a painting, a map, a sign): on the window's frame, or none. */
export function pictureWindow(
  options: ClassicPlace & {
    picture: number;
    width: number;
    height: number;
    x?: number;
    y?: number;
    hue?: number;
    /** The canvas's own frame: 0 (none) if not said. */
    frame?: number;
  },
): Sheet<never> {
  return reader({
    width: options.width,
    height: options.height,
    frame: options.frame ?? 0,
    ...placeOf(options),
    picture: {
      picture: options.picture,
      x: options.x ?? 0,
      y: options.y ?? 0,
      ...(options.hue !== undefined ? { hue: options.hue } : {}),
    },
  }).component('pictureWindow');
}

/**
 * A line of an item's lore: the client's words (in a colour), the script's
 * markup, a line of the script's in a hue, or the script's words wrapped in
 * a colour of red, green and blue (`{ text, color: '#6b1010' }`).
 */
export type LoreLine =
  Words | { text: string; hue?: number } | { text: string; color: `#${string}` };

/**
 * An item's lore, on the scroll (454 by 400, 0x24A4): the item at the left,
 * a title and a subtitle, and what it tells, in the jolly roger's and the
 * gumshoe's evidence windows' places. Words of the client's are in `color`
 * (the titles') and the body's `color`; lines of the script's in their hue.
 * A subtitle of the script's own (its markup, or words in a colour) wraps
 * in the 40 the game gives it; the client's words have 36.
 * `look: 'panel'` draws the scroll as a frame over a window with none.
 */
export function itemLore(
  options: ClassicPlace & {
    item: { graphic: number; hue?: number; x?: number; properties?: number };
    title: LoreLine;
    subtitle?: LoreLine;
    /** The titles' colour, for the client's words: 0x3442 if not said. */
    color?: number;
    body: { cliloc: number; args?: string; color?: number; back?: boolean; scroll?: boolean };
    look?: 'frame' | 'panel';
  },
): Sheet<never> {
  const color = options.color ?? 0x3442;
  /** A line: the client's words in `height`; the script's markup, or words wrapped in a colour, in `wrapped` (the game's box for them). */
  const line = (y: number, height: number, said: LoreLine, wrapped = height): WordsPart =>
    typeof said === 'object' && 'text' in said
      ? 'color' in said
        ? {
            x: 177,
            y,
            words: `<BASEFONT COLOR=${said.color.toUpperCase()}>${escapeMarkup(
              said.text,
            )}</BASEFONT>`,
            width: 250,
            height: wrapped,
          }
        : { x: 177, y, text: said.text, ...(said.hue !== undefined ? { hue: said.hue } : {}) }
      : wordsAt(177, y, 250, typeof said === 'string' ? wrapped : height, said, color);
  const sub = options.subtitle !== undefined;
  const b = options.body;
  const it = options.item;
  return reader({
    width: 454,
    height: 400,
    ...(options.look === 'panel' ? { frame: 0, panel: { art: 9380 } } : { frame: 0x24a4 }),
    ...placeOf(options),
    item: {
      graphic: it.graphic,
      x: it.x ?? 75,
      y: 120,
      ...(it.hue !== undefined ? { hue: it.hue } : {}),
      ...(it.properties !== undefined ? { properties: it.properties } : {}),
    },
    title: line(50, 18, options.title),
    // The script's own second line wraps in the 40 the game gives it; the client's words have 36.
    ...(options.subtitle !== undefined ? { subtitle: line(77, 36, options.subtitle, 40) } : {}),
    body: {
      x: 177,
      y: sub ? 122 : 77,
      cliloc: b.cliloc,
      width: 250,
      height: sub ? 228 : 273,
      ...(b.args !== undefined ? { args: b.args } : {}),
      ...(b.color !== undefined ? { color: b.color } : {}),
      ...(b.back !== undefined ? { back: b.back } : {}),
      ...(b.scroll !== undefined ? { scroll: b.scroll } : {}),
    },
  }).component('itemLore');
}

// ---- the selection grid ----------------------------------------------------------------------

/** One choice of the selection grid: what it stands for, the item on its button, and its words. */
export interface GridEntry<V> {
  value: V;
  /** The item on the button, placed so far right and down of the button's corner. */
  item: { graphic: number; hue?: number; at: readonly [dx: number, dy: number] };
  /** The client's words, white; or a name, as white markup. */
  label: Words;
  /** The words' box: 250 wide if not said, 60 tall. */
  labelWidth?: number;
  tooltip?: number;
  id?: number;
}

/**
 * The selection grid (Polymorph Selection, the ninja's animal forms, Spell
 * Trigger, Ihara Soko's treasures): 520 by 404 on the standard frame, a
 * title, two columns of five buttons (0x918) each with an item and its
 * words, ten to a page the client turns with Next and Back, and CANCEL.
 * `look: 'tiled'` lays the three dark bands under the see-through patch and
 * puts CANCEL after the title, Back turning to the first page; `'plain'`
 * (Spell Trigger's) the bands with CANCEL first; `'tokuno'` (Ihara
 * Soko's image tile buttons) the bands with CANCEL first, Back turning to
 * the page before.
 */
export function selectionGrid<V, C>(
  options: ClassicPlace & {
    title: number;
    entries: readonly GridEntry<V>[];
    cancel: { value: C; cliloc: number; id?: number };
    look?: 'tiled' | 'plain' | 'tokuno';
  },
): Sheet<V | C> {
  const sheet = new Sheet<V | C>({
    width: 520,
    height: 404,
    frame: 0x13be,
    at: [50, 50],
    ...placeOf(options),
  });
  const cancel = (): void => {
    sheet.button(10, 374, options.cancel.value, [0xfb1, 0xfb2], {
      ...(options.cancel.id !== undefined ? { id: options.cancel.id } : {}),
    });
    sheet.cliloc(45, 376, 450, 20, options.cancel.cliloc, 0x7fff);
  };
  const title = (): void => void sheet.cliloc(14, 12, 500, 20, options.title, 0x7fff);
  const bands = (): void =>
    void sheet
      .tiled(10, 10, 500, 20, 0xa40)
      .tiled(10, 40, 500, 324, 0xa40)
      .tiled(10, 374, 500, 20, 0xa40)
      .alpha(10, 10, 500, 384);
  if (options.look === 'plain') {
    bands();
    cancel();
    title();
  } else if (options.look === 'tokuno') {
    // Its first page begins with the window, whether or not there is anything on it.
    bands();
    cancel();
    title();
    sheet.page(1);
  } else {
    bands();
    title();
    cancel();
  }
  options.entries.forEach((entry, i) => {
    const [page, pos] = [Math.floor(i / 10) + 1, i % 10];
    if (pos === 0) {
      // Next turns from the page before to this one; Back, from this one to the first (to the page before, Ihara Soko's).
      if (page > 1)
        sheet.turn(400, 374, page, [0xfa5, 0xfa7]).cliloc(440, 376, 60, 20, 1043353, 0x7fff); // Next
      if (page > 1 || options.look !== 'tokuno') sheet.page(page);
      const back = options.look === 'tokuno' ? page - 1 : 1;
      if (page > 1)
        sheet.turn(300, 374, back, [0xfae, 0xfb0]).cliloc(340, 376, 60, 20, 1011393, 0x7fff); // Back
    }
    const x = pos % 2 === 0 ? 14 : 264;
    const y = Math.floor(pos / 2) * 64 + 44;
    sheet.button(x, y, entry.value, [0x918, 0x919], {
      ...(entry.id !== undefined ? { id: entry.id } : {}),
      ...(entry.tooltip !== undefined ? { tooltip: entry.tooltip } : {}),
    });
    sheet.item(x + entry.item.at[0], y + entry.item.at[1], entry.item.graphic, {
      ...(entry.item.hue ? { hue: entry.item.hue } : {}),
    });
    const width = entry.labelWidth ?? 250;
    if (typeof entry.label === 'string')
      sheet.html(x + 84, y, width, 60, `<BASEFONT COLOR=#FFFFFF>${entry.label}</BASEFONT>`);
    else
      sheet.add({
        x: x + 84,
        y,
        cliloc: entry.label.cliloc,
        width,
        height: 60,
        color: 0x7fff,
        ...(entry.label.args !== undefined ? { args: entry.label.args } : {}),
      });
  });
  return sheet.component('selectionGrid');
}

// ---- the menu of options ---------------------------------------------------------------------

/** One choice of the menu of options: what it stands for, its words (the client's, or the script's in white), its number. */
export interface MenuOption<V> {
  value: V;
  label: Words;
  id?: number;
}

/**
 * The game's menu of options (a veteran reward's "Select your choice from
 * the menu below.", Dawn's Music Box's tracks): 273 by 324 on the standard
 * frame, three dark bands under a see-through patch, CANCEL, the title, and
 * a small button (0x845) beside each choice's words, 24 apart. With
 * `perPage`, so many to a page the client turns, the arrows to the page
 * before and after at its foot; without, all on its one page.
 */
export function optionMenu<V, C>(
  options: ClassicPlace & {
    title: number;
    options: readonly MenuOption<V>[];
    cancel: { value: C; id?: number };
    perPage?: number;
  },
): Sheet<V | C> {
  const sheet = new Sheet<V | C>({ width: 273, height: 324, at: [60, 36], ...placeOf(options) })
    .tiled(10, 10, 253, 20, 0xa40)
    .tiled(10, 40, 253, 244, 0xa40)
    .tiled(10, 294, 253, 20, 0xa40)
    .alpha(10, 10, 253, 304)
    .button(10, 294, options.cancel.value, [0xfb1, 0xfb2], idOf(options.cancel))
    .cliloc(45, 296, 450, 20, 1060051, 0x7fff) // CANCEL
    .cliloc(14, 12, 273, 20, options.title, 0x7fff);
  const per = options.perPage;
  const pages = per ? Math.ceil(options.options.length / per) : 1;
  if (!per) sheet.page(1);
  options.options.forEach((one, i) => {
    const [page, pos] = per ? [Math.floor(i / per) + 1, i % per] : [1, i];
    if (per && pos === 0) {
      sheet.page(page);
      if (page > 1) sheet.turn(193, 294, page - 1, [0xfae, 0xfaf]);
      if (page < pages) sheet.turn(228, 294, page + 1, [0xfa5, 0xfa6]);
    }
    const y = 49 + pos * 24;
    sheet.button(19, y, one.value, [0x845, 0x846], idOf(one));
    if (typeof one.label === 'string')
      sheet.html(44, y - 2, 213, 20, `<BASEFONT COLOR=#FFFFFF>${one.label}</BASEFONT>`);
    else
      sheet.cliloc(44, y - 2, 213, 20, one.label.cliloc, {
        color: 0x7fff,
        ...(one.label.args !== undefined ? { args: one.label.args } : {}),
      });
  });
  return sheet.component('optionMenu');
}

// ---- the small "Select" list -----------------------------------------------------------------

/** One choice of the small list: what it stands for, the client's words, its number. */
export interface SelectEntry<V> {
  value: V;
  cliloc: number;
  id?: number;
}

/** Where the small list's parts go, by look. */
const SELECT_LOOKS = {
  /** Select Enchant: 9702 buttons 25 apart, at 20, 20, an item at each corner. */
  enchant: {
    at: [20, 20] as const,
    alpha: [5, 15, 242, 170],
    corners: [
      [0, 3, 6882],
      [-8, 170, 6880],
      [185, 3, 6883],
      [192, 170, 6881],
    ],
    title: [20, 22],
    first: 50,
    step: 25,
    art: [9702, 9703] as Art,
    labelX: 45,
    labelWidth: 200,
  },
  /** Select Training: 9762 buttons 20 apart, at 100, 100. */
  training: {
    at: [100, 100] as const,
    alpha: [10, 10, 240, 167],
    corners: [],
    title: [20, 20],
    first: 40,
    step: 20,
    art: [9762, 9763] as Art,
    labelX: 43,
    labelWidth: 150,
  },
} as const;

/**
 * The small list to select one from (Select Enchant, Select Training): 260
 * by 187 on 3600 under a see-through patch, a strip of 10464 down its right,
 * a title and a button beside the client's words for each, in light blue
 * (0x07FF); Select Enchant has an item at each corner. A button numbered by
 * its entry's `id` keeps that number whichever entries are offered (Select
 * Training's are 1 to 4, Empowerment to As One).
 */
export function selectList<V>(
  options: ClassicPlace & {
    title: number;
    entries: readonly SelectEntry<V>[];
    look?: keyof typeof SELECT_LOOKS;
  },
): Sheet<V> {
  const look = SELECT_LOOKS[options.look ?? 'enchant'];
  const sheet = new Sheet<V>({
    width: 260,
    height: 187,
    frame: 3600,
    at: look.at,
    ...placeOf(options),
  });
  const [ax, ay, aw, ah] = look.alpha;
  sheet.alpha(ax, ay, aw, ah).tiled(220, 15, 30, 162, 10464);
  for (const [x, y, graphic] of look.corners) sheet.item(x, y, graphic);
  sheet.cliloc(look.title[0], look.title[1], 150, 16, options.title, 0x07ff);
  options.entries.forEach((entry, i) => {
    const y = look.first + i * look.step;
    sheet
      .button(20, y, entry.value, look.art, entry.id !== undefined ? { id: entry.id } : {})
      .cliloc(look.labelX, y, look.labelWidth, 16, entry.cliloc, 0x07ff);
  });
  return sheet.component('selectList');
}

// ---- the rewards list ------------------------------------------------------------------------

/** A reward of the list: what it stands for, its item, what it costs, and its words when the pointer rests on it. */
export interface RewardEntry<V> {
  value: V;
  graphic: number;
  hue?: number;
  points: number;
  tooltip?: number;
  /** The button's number, for players' macros. */
  id?: number;
}

/** Where the rewards list's parts go, by look. */
const REWARD_LOOKS = {
  /** The community collections': six to a page, the points on each. */
  collection: {
    height: 370,
    perPage: 6,
    row: 30,
    buttonDy: 5,
    itemX: 55,
    pointsX: 115,
    pointsDy: 5,
    foot: 335,
    headerEach: true,
  },
  /** Clean Up Britannia's: ten to a page, 22 apart, the points on each, what each costs further right. */
  cleanup: {
    height: 370,
    perPage: 10,
    row: 22,
    buttonDy: 5,
    itemX: 55,
    pointsX: 150,
    pointsDy: 5,
    foot: 335,
    headerEach: true,
  },
  /** The Huntmaster's: five to a page, 42 apart, the points once at the top. */
  huntmaster: {
    height: 360,
    perPage: 5,
    row: 42,
    buttonDy: 10,
    itemX: 60,
    pointsX: 130,
    pointsDy: 10,
    foot: 325,
    headerEach: false,
  },
} as const;

/**
 * The rewards list (the community collections', Clean Up Britannia's
 * (`cleanup`), the Huntmaster's): the scroll of the collections (340
 * wide), a title, "Your Reward Points:", and a row for each reward over
 * pages the client turns,
 * its button (where it can be afforded), its item (grey where it cannot)
 * and what it costs. `status`, the collections' button back to the
 * collection. Each reward's button stands for its value; follow it with
 * `confirmSheet({ look: 'reward' })`.
 */
export function rewardsList<V, S = never>(
  options: ClassicPlace & {
    title: number;
    points: number;
    /** How the points they have are written, and what each reward costs: as they are if not said. */
    pointsText?: (points: number) => string;
    costText?: (points: number) => string;
    rewards: readonly RewardEntry<V>[];
    /** Whether one can be afforded: as many points as it costs, if not said. */
    affords?: (reward: RewardEntry<V>) => boolean;
    look?: keyof typeof REWARD_LOOKS;
    /** Where its points go across, in place of the look's. */
    pointsX?: number;
    status?: { value: S; id?: number };
  },
): Sheet<V | S> {
  const look = REWARD_LOOKS[options.look ?? 'collection'];
  const sheet = new Sheet<V | S>({
    width: 340,
    height: look.height,
    frame: 0,
    at: [50, 50],
    ...placeOf(options),
  });
  const write = options.pointsText ?? ((n: number) => String(n));
  const cost = options.costText ?? ((n: number) => String(n));
  const affords = options.affords ?? ((one: RewardEntry<V>) => options.points >= one.points);
  sheet
    .picture(0, 0, 0x1f40)
    .tiled(20, 37, 300, 308, 0x1f42)
    .picture(20, 325, 0x1f43)
    .picture(35, 8, 0x39)
    .tiled(65, 8, 257, 10, 0x3a)
    .picture(290, 8, 0x3b)
    .picture(32, 33, 0x2635)
    .tiled(70, 55, 230, 2, 0x23c5)
    .cliloc(70, 35, 270, 20, options.title, 0x1);
  const header = (): void =>
    void sheet
      .cliloc(50, 65, 150, 20, 1072843, 0x1) // Your Reward Points:
      .text(230, 65, write(options.points), 0x64)
      .tiled(35, 85, 270, 2, 0x23c5)
      .cliloc(35, 90, 270, 20, 1072844, 0x1); // Please Choose a Reward:
  if (!look.headerEach) header();
  const pages = Math.max(1, Math.ceil(options.rewards.length / look.perPage));
  for (let page = 0; page < pages; page++) {
    if (look.headerEach || pages > 1) sheet.page(page + 1);
    if (look.headerEach) header();
    options.rewards.slice(page * look.perPage, (page + 1) * look.perPage).forEach((one, row) => {
      const y = 110 + row * look.row;
      const enough = affords(one);
      if (enough)
        sheet.button(35, y + look.buttonDy, one.value, [0x837, 0x838], {
          ...(one.id !== undefined ? { id: one.id } : {}),
          ...(one.tooltip !== undefined ? { tooltip: one.tooltip } : {}),
        });
      sheet
        .item(look.itemX, y, one.graphic, { hue: enough ? (one.hue ?? 0) : 0x3e9 })
        .text(
          options.pointsX ?? look.pointsX,
          y + look.pointsDy,
          cost(one.points),
          enough ? 0x64 : 0x21,
        );
    });
    if (options.status)
      sheet
        .button(50, look.foot, options.status.value, [0x15e3, 0x15e7], {
          ...(options.status.id !== undefined ? { id: options.status.id } : {}),
        })
        .cliloc(75, look.foot, 100, 20, 1072845, 0x1); // Status
    if (page > 0)
      sheet
        .turn(150, look.foot, page, [0x15e3, 0x15e7])
        .cliloc(170, look.foot, 60, 20, 1074880, 0x1); // Previous
    if (page < pages - 1)
      sheet
        .turn(300, look.foot, page + 2, [0x15e1, 0x15e5])
        .cliloc(240, look.foot, 60, 20, 1072854, 0x1); // Next
  }
  return sheet.component('rewardsList');
}

// ---- which way it faces ----------------------------------------------------------------------

/** A facing of the classic windows: what it stands for, and the client's words for it (`direction`). */
export interface FacingWords<V> {
  value: V;
  cliloc: number;
}

/** A facing shown by its pictures (`pictures`): its button, and the items that show it. */
export interface FacingPictures<V> {
  value: V;
  button: readonly [x: number, y: number];
  art?: Art;
  items: readonly { graphic: number; x: number; y: number; hue?: number }[];
}

/**
 * The classic windows asking which way something is to face.
 *
 * - `direction` (a store deed's "Choose Direction", "Choose a Facing:"): 273
 *   by 120 on the standard frame, the title, and a small button (0x845)
 *   beside the client's words for each way, 24 apart.
 * - `pictures` (a veteran reward's wall decoration and stone ankh): 300 by
 *   150 on 0xA28, each way a button (0x868) and the items it would be; the
 *   items are drawn first, then the buttons, unless `inTurn` (each way's
 *   items before its own button).
 */
export function facingSheet<V>(
  options: ClassicPlace &
    (
      | { look: 'direction'; title: number; facings: readonly FacingWords<V>[] }
      | { look: 'pictures'; facings: readonly FacingPictures<V>[]; inTurn?: boolean }
    ),
): Sheet<V> {
  if (options.look === 'direction') {
    const sheet = new Sheet<V>({
      width: 273,
      height: 120,
      frame: 0,
      at: [60, 36],
      ...placeOf(options),
    });
    sheet.panel(0, 0, 273, 120, 0x13be).cliloc(14, 12, 250, 20, options.title, 0x7fff);
    options.facings.forEach((one, i) =>
      sheet
        .button(19, 49 + i * 24, one.value, [0x845, 0x846])
        .cliloc(44, 47 + i * 24, 213, 20, one.cliloc, 0x7fff),
    );
    return sheet.component('facingSheet');
  }
  const sheet = new Sheet<V>({
    width: 300,
    height: 150,
    frame: 0xa28,
    at: [150, 50],
    ...placeOf(options),
  });
  const items = (one: FacingPictures<V>): void => {
    for (const it of one.items)
      sheet.item(it.x, it.y, it.graphic, it.hue !== undefined ? { hue: it.hue } : {});
  };
  const button = (one: FacingPictures<V>): void =>
    void sheet.button(one.button[0], one.button[1], one.value, one.art ?? [0x868, 0x869]);
  if (options.inTurn)
    for (const one of options.facings) {
      items(one);
      button(one);
    }
  else {
    options.facings.forEach(items);
    options.facings.forEach(button);
  }
  return sheet.component('facingSheet');
}

// ---- the categories and their selections ---------------------------------------------------------

/** One choice of the two-column window: what it stands for, the client's words, and its number (players' macros press it). */
export interface ColumnChoice<V> {
  value: V;
  cliloc: number;
  id?: number;
}

/** A button at a window's foot: what it stands for, its words (the client's, or the script's), its number. */
export interface FootButton<V> {
  value: V;
  label: Words;
  id?: number;
}

/**
 * The looks of the two-column window and of its confirmation: Stygian
 * Abyss's imbuing (white words on the dark see-through backing, its lines
 * across) and Time of Legends' animal training (black words on the scroll,
 * over dark insets).
 */
export type ColumnsLook = 'imbuing' | 'training';

/** Imbuing's white, and the training windows' wide button with its words over it. */
const IMBUING_WHITE = 0x7fff;
const IMBUING_ICE = 0x481;
const WIDE_BUTTON: Art = [0x9cc8, 0x9cc7];
const ROUND_PICK: Art = [4005, 4007];
const ARROW_ART: Art = [0x1464, 0x1464];

/** A button's number, where it is given one. */
const idOf = (one: { id?: number }): { id?: number } =>
  one.id !== undefined ? { id: one.id } : {};

/** Imbuing's dark see-through backing, with its dividing lines across. */
function darkBacking<T>(sheet: Sheet<T>, lines: readonly number[]): Sheet<T> {
  const { width, height } = sheet.options;
  sheet.tiled(10, 10, width - 20, height - 20, 2624);
  for (const y of lines) sheet.tiled(10, y, width - 20, 10, 5058);
  return sheet.alpha(10, 10, width - 20, height - 20);
}

/** The training windows' dark inset, its paler inside two in. */
const inset = <T>(sheet: Sheet<T>, x: number, y: number, width: number, height: number): Sheet<T> =>
  sheet.tiled(x, y, width, height, 2624).tiled(x + 2, y + 2, width - 4, height - 4, 3004);

/** Words of the client's in imbuing's white, a line tall (20). */
const white = <T>(
  sheet: Sheet<T>,
  x: number,
  y: number,
  width: number,
  cliloc: number,
  args?: string,
): Sheet<T> =>
  sheet.cliloc(x, y, width, 20, cliloc, {
    color: IMBUING_WHITE,
    ...(args !== undefined ? { args } : {}),
  });

/** A button's words over the training windows' wide button: the script's centred, or the client's in black. */
const overWide = <T>(sheet: Sheet<T>, x: number, y: number, label: Words): Sheet<T> =>
  typeof label === 'string'
    ? sheet.html(x, y, 126, 18, `<CENTER>${label}</CENTER>`)
    : sheet.cliloc(x, y, 126, 18, label.cliloc, {
        color: 0,
        ...(label.args !== undefined ? { args: label.args } : {}),
      });

/** A button's words beside it in imbuing's white: the client's, or the script's as white markup. */
const besideWhite = <T>(
  sheet: Sheet<T>,
  x: number,
  y: number,
  width: number,
  label: Words,
): Sheet<T> =>
  typeof label === 'string'
    ? sheet.html(x, y, width, 20, `<BASEFONT COLOR=#FFFFFF>${label}</BASEFONT>`)
    : white(sheet, x, y, width, label.cliloc, label.args);

export interface ColumnsOptions<V> extends ClassicPlace {
  look: ColumnsLook;
  /** The window's title, the client's words: IMBUING MENU (1079588), ANIMAL TRAINING MENU (1157485). */
  title: number;
  /** Down the left, under CATEGORIES: each a button beside its words. */
  categories: readonly ColumnChoice<V>[];
  /** Down the right, under SELECTIONS: what the category open offers. */
  selections: readonly ColumnChoice<V>[];
  /** The buttons at its foot, from the left: imbuing's CANCEL; training's CANCEL, PLAN and INFO. */
  foot: readonly FootButton<V>[];
}

/**
 * The game's two-column window of categories and their selections
 * (imbuing's properties, animal training's menu): CATEGORIES down the left
 * and SELECTIONS down the right, each a button beside the client's words,
 * and the buttons at its foot. Its `look`:
 *
 * - `imbuing`: 520 by 520 on the standard frame, white words on the dark
 *   see-through backing with a line down between the columns, the
 *   categories 25 apart and the selections 20, and a foot button (200
 *   apart) beside its words;
 * - `training`: 574 by 560 on the scroll, black words over two dark insets,
 *   the categories 24 apart and the selections 22, and up to three wide
 *   buttons at the foot (at 35, 220 and 410) with their words over them.
 *
 * Each button stands for its choice's value: drawn again with a category
 * pressed, the window shows that category's selections.
 */
export function categoriesWindow<V>(options: ColumnsOptions<V>): Sheet<V> {
  if (options.look === 'imbuing') {
    const sheet = new Sheet<V>({ width: 520, height: 520, at: [50, 50], ...placeOf(options) });
    darkBacking(sheet, [30, 480]).tiled(230, 40, 10, 440, 5058);
    white(sheet, 10, 12, 520, options.title);
    white(sheet, 10, 60, 220, 1044010); // CATEGORIES
    white(sheet, 240, 60, 270, 1044011); // SELECTIONS
    options.categories.forEach((one, i) => {
      sheet.button(15, 90 + i * 25, one.value, ROUND_PICK, idOf(one));
      white(sheet, 50, 90 + i * 25, 150, one.cliloc);
    });
    options.selections.forEach((one, i) => {
      sheet.button(250, 90 + i * 20, one.value, ROUND_PICK, idOf(one));
      white(sheet, 295, 90 + i * 20, 150, one.cliloc);
    });
    options.foot.forEach((one, i) => {
      sheet.button(15 + i * 200, 490, one.value, ROUND_PICK, idOf(one));
      besideWhite(sheet, 50 + i * 200, 490, 150, one.label);
    });
    return sheet.component('categoriesWindow');
  }
  const sheet = new Sheet<V>({
    width: 574,
    height: 560,
    frame: 0,
    at: [40, 200],
    ...placeOf(options),
  })
    .panel(0, 0, 574, 560, 0x24a4)
    .cliloc(0, 11, 574, 18, options.title, 0);
  inset(sheet, 35, 40, 220, 440);
  inset(sheet, 265, 40, 270, 440)
    .cliloc(35, 63, 220, 20, 1044010, 0) // CATEGORIES
    .cliloc(265, 63, 270, 20, 1044011, 0); // SELECTIONS
  const footX = [35, 220, 410];
  options.foot.forEach((one, i) => {
    const x = footX[i] ?? 410;
    sheet.button(x, 490, one.value, WIDE_BUTTON, idOf(one));
    overWide(sheet, x, 493, one.label);
  });
  options.categories.forEach((one, i) =>
    sheet
      .button(40, 90 + i * 24, one.value, ROUND_PICK, idOf(one))
      .cliloc(75, 92 + i * 24, 180, 16, one.cliloc, 0),
  );
  options.selections.forEach((one, i) =>
    sheet
      .button(275, 90 + i * 22, one.value, ROUND_PICK, idOf(one))
      .cliloc(320, 92 + i * 22, 215, 20, one.cliloc, 0),
  );
  return sheet.component('categoriesWindow');
}

// ---- a property confirmed, its value set with < and > --------------------------------------------

/** A line of what a property takes or comes to: the client's words, and the number beside them in a hue. */
export interface ValueLine {
  cliloc: number;
  args?: string;
  value: string;
  hue: number;
}

/** One of the value's six arrows, from `<<<` (to the least) to `>>>` (to the most): what it stands for, its number. */
export interface ValueStep<V> {
  value: V;
  id?: number;
}

export interface ValueConfirmOptions<V> extends ClassicPlace {
  look: ColumnsLook;
  /** The property, the client's words for it. */
  property: number;
  /** For `imbuing`: the property it would replace, if any. */
  replaces?: number;
  /** Its weight and (for `imbuing`) its intensity, as shown. */
  weight: string;
  intensity?: string;
  /** What it is, the client's words: beside the information. */
  description: number;
  /** What it takes (imbuing's MATERIALS, training's REQUIREMENTS): each the client's words and how many. */
  needs: readonly ValueLine[];
  /** For `training`, where it takes nothing listed: a line of the client's in their place (the power scroll a skill's cap asks). */
  needsNote?: { cliloc: number; args?: string };
  /** What it would come to, under RESULTS. */
  results: readonly ValueLine[];
  /** For `imbuing`: the chance of success, below the results. */
  chance?: { value: string; hue: number };
  /** The value it would be set to, as shown. */
  value: string;
  /** The six arrows, `<<<` to `>>>`, where the value may be set; none where it may not. */
  steps?: readonly ValueStep<V>[];
  /** Back to the window before, and the button that does it (Imbue Item, Train Pet). */
  back: FootButton<V>;
  go: FootButton<V>;
}

/** The arrows' words, from the least to the most. */
const ARROW_WORDS = ['<<<', '<<', '<', '>', '>>', '>>>'] as const;

/**
 * The game's confirmation of a property before it is put on (imbuing's
 * IMBUING CONFIRMATION, animal training's TRAINING CONFIRMATION): PROPERTY
 * INFORMATION and its description, what it takes, RESULTS (what the thing or
 * the pet would come to), the value it would be set to with its six arrows
 * (`<<<` `<<` `<` and `>` `>>` `>>>`), Back and the button that does it. Its
 * `look`:
 *
 * - `imbuing`: 520 by 440 on the standard frame and the dark see-through
 *   backing, MATERIALS, the chance of success, and the value under "New
 *   Value:" only where it may be set (`steps`);
 * - `training`: 574 by 470 on the scroll over four dark insets,
 *   REQUIREMENTS, and the property's weight under "Property Weight:", its
 *   arrows always drawn and pressed only where it may be set.
 *
 * Each button stands for its value.
 */
export function valueConfirm<V>(options: ValueConfirmOptions<V>): Sheet<V> {
  return (
    options.look === 'imbuing' ? imbuingConfirm(options) : trainingConfirm(options)
  ).component('valueConfirm');
}

function imbuingConfirm<V>(options: ValueConfirmOptions<V>): Sheet<V> {
  const sheet = new Sheet<V>({ width: 520, height: 440, at: [50, 50], ...placeOf(options) });
  darkBacking(sheet, [30, 180, 330, 400]).tiled(250, 40, 10, 290, 5058);
  white(sheet, 10, 12, 520, 1079717); // IMBUING CONFIRMATION
  white(sheet, 50, 50, 200, 1114269); // PROPERTY INFORMATION
  white(sheet, 25, 80, 80, 1114270); // Property:
  white(sheet, 95, 80, 150, 1114057, `#${options.property}`);
  white(sheet, 25, 100, 80, 1114271); // Replaces:
  if (options.replaces !== undefined) white(sheet, 95, 100, 150, 1114057, `#${options.replaces}`);
  white(sheet, 25, 120, 80, 1114272).text(95, 120, options.weight, IMBUING_ICE); // Weight:
  white(sheet, 25, 140, 80, 1114273).text(95, 140, options.intensity ?? '', IMBUING_ICE); // Intensity:
  sheet.cliloc(280, 55, 200, 110, options.description, IMBUING_WHITE);
  white(sheet, 10, 200, 245, 1044055); // MATERIALS
  options.needs.forEach((one, i) =>
    white(sheet, 40, 230 + i * 25, 180, one.cliloc, one.args).text(
      210,
      230 + i * 25,
      one.value,
      one.hue,
    ),
  );
  white(sheet, 350, 200, 150, 1113650); // RESULTS
  options.results.forEach((one, i) =>
    white(sheet, 280, 220 + i * 20, 150, one.cliloc, one.args).text(
      430,
      220 + i * 20,
      one.value,
      one.hue,
    ),
  );
  if (options.chance)
    white(sheet, 300, 300, 150, 1044057).text(420, 300, options.chance.value, options.chance.hue); // Success Chance:
  if (options.steps) {
    white(sheet, 235, 350, 100, 1062300).text(256, 370, options.value, IMBUING_ICE); // New Value:
    const xs = [179, 199, 221, 280, 300, 320];
    options.steps.forEach((step, i) =>
      sheet
        .button(xs[i] ?? 320, 372, step.value, ARROW_ART, idOf(step))
        .text((xs[i] ?? 320) + 2, 370, ARROW_WORDS[i] ?? '', 0),
    );
  }
  sheet.button(15, 410, options.back.value, ROUND_PICK, idOf(options.back));
  besideWhite(sheet, 50, 410, 100, options.back.label);
  sheet.button(390, 410, options.go.value, ROUND_PICK, idOf(options.go));
  return besideWhite(sheet, 425, 410, 120, options.go.label);
}

function trainingConfirm<V>(options: ValueConfirmOptions<V>): Sheet<V> {
  const sheet = new Sheet<V>({
    width: 574,
    height: 470,
    frame: 0,
    at: [50, 200],
    ...placeOf(options),
  })
    .panel(0, 0, 574, 470, 0x24a4)
    .cliloc(0, 12, 574, 16, 1157486, 0); // TRAINING CONFIRMATION
  for (const [x, y] of [
    [35, 40],
    [290, 40],
    [35, 190],
    [290, 190],
  ] as const)
    inset(sheet, x, y, 245, 140);
  inset(sheet, 35, 340, 500, 60);
  sheet.button(40, 410, options.back.value, WIDE_BUTTON, idOf(options.back));
  overWide(sheet, 40, 413, options.back.label);
  sheet.button(415, 410, options.go.value, WIDE_BUTTON, idOf(options.go));
  overWide(sheet, 415, 413, options.go.label)
    .cliloc(35, 55, 245, 20, 1114513, { args: '#1114269' }) // PROPERTY INFORMATION
    .cliloc(50, 85, 60, 16, 1114270, 0) // Property:
    .cliloc(50, 105, 60, 16, 1114272, 0) // Weight:
    .cliloc(120, 85, 200, 16, options.property, 0)
    .text(120, 105, options.weight, 0)
    .cliloc(305, 55, 215, 115, options.description, { back: true, scroll: true })
    .cliloc(290, 205, 245, 20, 1114513, { args: '#1113650' }) // RESULTS
    .cliloc(35, 205, 245, 20, 1114513, { args: '#1157493' }); // REQUIREMENTS
  if (options.needs.length > 0)
    options.needs.forEach((one, i) =>
      sheet
        .cliloc(45, 225 + i * 20, 190, 18, one.cliloc, {
          color: 0,
          ...(one.args !== undefined ? { args: one.args } : {}),
        })
        .text(245, 225 + i * 20, one.value, one.hue),
    );
  else if (options.needsNote)
    sheet.cliloc(45, 225, 225, 60, options.needsNote.cliloc, {
      ...(options.needsNote.args !== undefined ? { args: options.needsNote.args } : {}),
      color: 0,
    });
  options.results.forEach((one, i) =>
    sheet
      .cliloc(305, 225 + i * 20, 145, 18, one.cliloc, {
        color: 0,
        ...(one.args !== undefined ? { args: one.args } : {}),
      })
      .text(455, 225 + i * 20, one.value, one.hue),
  );
  sheet
    .cliloc(230, 352, 150, 18, 1113586, 0) // Property Weight:
    .html(267, 373, 40, 18, `<CENTER>${options.value}</CENTER>`);
  const xs = [205, 225, 245, 305, 325, 345];
  ARROW_WORDS.forEach((words, i) => {
    const x = xs[i] ?? 345;
    const step = options.steps?.[i];
    if (step) sheet.button(x, 375, step.value, ARROW_ART, idOf(step));
    else sheet.picture(x, 375, 0x1464);
    sheet.text(x + 2, 373, words, 0);
  });
  return sheet;
}
