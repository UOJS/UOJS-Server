import type { Being, Canvas, CanvasPart, Thing, WindowAnswer } from '@uojs/server/scripting';

/**
 * A sheet: a window being laid out part by part, each placed by x and y
 * from its top left corner in the order it is drawn, whose buttons stand for
 * values of the script's own. It is what every window of `_ui` comes to in
 * the end (`window(...)` lays its tree out onto one), and the way down to
 * the client's parts for what a layout will not do.
 *
 * ```ts
 * const sheet = new Sheet<'north' | 'south'>({ width: 200, height: 120 });
 * sheet.text(20, 20, 'Which way?').button(20, 60, 'north').button(100, 60, 'south');
 * const answer = await sheet.show(who); // or sheet.showThen(who, (answer) => ...)
 * if (answer?.pressed === 'north') ...
 * ```
 */

/** A button's pictures, up and pressed, or a round button's, off and on. */
export type Art = readonly [number, number];

/** Where it opens and what it is, as a Canvas has them. */
export interface SheetOptions {
  width: number;
  height: number;
  /** The client's art for the window's frame: 5054 (the standard frame) if not said; 0 for none. */
  frame?: number;
  /** Which kind of window it is: one of a kind is open at a time, and a new one takes its place. */
  kind?: number;
  at?: readonly [x: number, y: number];
  closable?: boolean;
  /**
   * Taken away after so many seconds by the game's clock, if it is not
   * answered first, as if they had closed it (an offer that lapses). Never
   * sent to the client.
   */
  closeAfter?: number;
}

/** A component of the library's drawn on a sheet: its name, and the parts it drew (`parts.slice(...parts)`). */
export interface SheetComponent {
  name: string;
  parts: readonly [first: number, end: number];
}

/** What a player did with a sheet: what the button they pressed stands for, what they typed and ticked. */
export interface Answer<T> {
  readonly pressed: T;
  readonly text: Readonly<Record<string, string>>;
  readonly checked: readonly string[];
  /** What was typed in a box, by its name: '' for nothing (cut to the box's `limit`, where it has one). */
  typed(name: string): string;
  /** Whether a box, or a round button, was on. */
  on(name: string): boolean;
  /** What the choice on in a group of options stands for (`option(group, value)`): nothing if none was on. */
  choice<V = unknown>(group: string): V | undefined;
}

/** The names its buttons are known to the server by: never seen by the client, which numbers them. */
const NAME = '\u0001';
/** The names its options are known by: the group's, and the option's place among them. */
const OPTION = '\u0002';
/** The numbers of the client's groups of round buttons given to groups of options, from here up: far past any a script gives its own. */
const OPTION_GROUPS = 0x4000;

/** How tall the client fills a markup box's backing colour: its lines, 18 each, and 4 more. */
export const colourFilled = (lines: number): number => lines * 18 + 4;

/** The markup of a box of one colour, with lines enough for the client to fill it `height` tall. */
export function colourMarkup(rgb: `#${string}`, height: number): string {
  const lines = Math.max(1, Math.ceil((height - 4) / 18));
  return `<BODY BGCOLOR=${rgb}> ${'<BR> '.repeat(lines - 1)}</BODY>`;
}

/**
 * A window being laid out: parts placed by x and y from its top left
 * corner, in the order they are drawn. Each button stands for a value of the
 * script's own (a word, a number, an object), which is what the answer says
 * was pressed: no names to make up and pull apart again.
 */
export class Sheet<T> {
  readonly options: SheetOptions;
  readonly parts: CanvasPart[] = [];
  /**
   * The library's components of the game's own windows drawn on it, each
   * with the parts it drew (`parts.slice(...parts)`): never sent. The
   * checker names them on what it finds there, so what the game's own
   * window does is known once, by its component.
   */
  readonly components: SheetComponent[] = [];
  private readonly values: T[] = [];
  /** Each group of options: its number to the client, and what each of its options stands for. */
  private readonly groups = new Map<string, { number: number; values: unknown[] }>();
  /** The most that may be typed in a box, by its name. */
  private readonly limits = new Map<string, number>();

  constructor(options: SheetOptions) {
    this.options = options;
  }

  /** Parts as a Canvas has them. A button put in this way is not answered: give buttons with `button`. */
  add(...parts: readonly CanvasPart[]): this {
    this.parts.push(...parts);
    return this;
  }

  /** One line of words, in a colour of the client's. */
  text(x: number, y: number, text: string, hue?: number): this {
    return this.add({ x, y, text, ...(hue !== undefined ? { hue } : {}) });
  }

  /**
   * One line of words cut off by the client where it runs past a box (the
   * game's cropped label: a rune's name in a runebook): none of it past the
   * box's edge is drawn, and nothing is measured here.
   */
  cropped(x: number, y: number, width: number, height: number, text: string, hue?: number): this {
    return this.add({ x, y, text, crop: [width, height], ...(hue !== undefined ? { hue } : {}) });
  }

  /** The client's own words by number, wrapped into a box: in a colour (a 15-bit one), or with more said. */
  cliloc(
    x: number,
    y: number,
    width: number,
    height: number,
    cliloc: number,
    options: number | { color?: number; args?: string; back?: boolean; scroll?: boolean } = {},
  ): this {
    const more = typeof options === 'number' ? { color: options } : options;
    return this.add({ x, y, cliloc, width, height, ...more });
  }

  /** Words of the script's own (the client's markup and all) wrapped into a box. */
  html(
    x: number,
    y: number,
    width: number,
    height: number,
    words: string,
    options: { back?: boolean; scroll?: boolean } = {},
  ): this {
    return this.add({ x, y, words, width, height, ...options });
  }

  /** One of the client's pictures for windows. */
  picture(x: number, y: number, picture: number, hue?: number): this {
    return this.add({ x, y, picture, ...(hue !== undefined ? { hue } : {}) });
  }

  /** One of the client's pictures for windows, repeated to fill a box. */
  tiled(x: number, y: number, width: number, height: number, tiled: number): this {
    return this.add({ x, y, tiled, width, height });
  }

  /** A see-through patch over what is under it. */
  alpha(x: number, y: number, width: number, height: number): this {
    return this.add({ x, y, alpha: [width, height] });
  }

  /** A framed panel stretched to a size: 3000, a plain inset, if no art is said. */
  panel(x: number, y: number, width: number, height: number, art?: number): this {
    return this.add({ x, y, panel: [width, height], ...(art !== undefined ? { art } : {}) });
  }

  /** The picture of an item, with the tooltip of a thing if `properties`: the thing, or its serial (for a window drawn from a plain view). */
  item(
    x: number,
    y: number,
    graphic: number,
    options: { hue?: number; properties?: Thing | number } = {},
  ): this {
    return this.add({ x, y, item: graphic, ...options });
  }

  /** A button standing for a value, which closes the window. */
  button(
    x: number,
    y: number,
    value: T,
    art?: Art,
    options: { id?: number; tooltip?: number } = {},
  ): this {
    this.values.push(value);
    return this.add({
      x,
      y,
      button: `${NAME}${this.values.length - 1}`,
      ...(art ? { art } : {}),
      ...options,
    });
  }

  /** A button that turns to a page without closing the window. */
  turn(x: number, y: number, page: number, art?: Art): this {
    return this.add({ x, y, turn: page, ...(art ? { art } : {}) });
  }

  /** What follows is on this page alone; what comes before the first is on every page. */
  page(page: number): this {
    return this.add({ page });
  }

  /**
   * A box to type in, its words coming back under its name: what is typed in
   * a `hue`, and no more than `limit` letters (the client stops there; the
   * answer is cut to it too).
   */
  entry(
    x: number,
    y: number,
    width: number,
    name: string,
    value?: string,
    options: { hue?: number; limit?: number; height?: number } = {},
  ): this {
    if (options.limit !== undefined) this.limits.set(name, Math.max(0, Math.trunc(options.limit)));
    return this.add({
      x,
      y,
      entry: name,
      width,
      ...(options.height !== undefined ? { height: options.height } : {}),
      ...(value !== undefined ? { value } : {}),
      ...(options.hue !== undefined ? { hue: options.hue } : {}),
      ...(options.limit !== undefined ? { limit: Math.max(0, Math.trunc(options.limit)) } : {}),
    });
  }

  /**
   * A box to tick, in the client's pictures for one (210, 211) unless `art`
   * says. `id` keeps the number the client is told it by (its switch), as a
   * button's: the lowest not yet given to a tick or round button, if not said.
   */
  check(
    x: number,
    y: number,
    name: string,
    on?: boolean,
    art?: Art,
    options: { id?: number } = {},
  ): this {
    return this.add({
      x,
      y,
      check: name,
      ...(on !== undefined ? { on } : {}),
      ...(art ? { art } : {}),
      ...(options.id !== undefined ? { id: options.id } : {}),
    });
  }

  /**
   * One of a group of options, standing for a value of the script's own: a
   * round button of a group of the client's of its own, of which only one is
   * on. The answer says what the one on stands for (`answer.choice(group)`).
   */
  option<V>(
    x: number,
    y: number,
    group: string,
    value: V,
    options: { on?: boolean; art?: Art; id?: number } = {},
  ): this {
    let known = this.groups.get(group);
    if (!known)
      this.groups.set(group, (known = { number: OPTION_GROUPS + this.groups.size, values: [] }));
    known.values.push(value);
    return this.radio(x, y, `${OPTION}${known.number}:${known.values.length - 1}`, {
      group: known.number,
      ...options,
    });
  }

  /**
   * A box of one colour, of red, green and blue: a markup box whose backing
   * is that colour. For stripes, highlights, bars and lines in any colour
   * without art.
   *
   * The client (ClassicUO's FontsLoader) fills the backing behind the words
   * only, not the whole box: as wide as the box and 4 more, and as tall as
   * the words' lines, 18 each, and 4 more. So the box is given as many empty
   * lines as it needs to be filled to its foot (one for a box up to 22 tall).
   */
  colour(x: number, y: number, width: number, height: number, rgb: `#${string}`): this {
    return this.add({ x, y, words: colourMarkup(rgb, height), width, height });
  }

  /** A round button: of those of one group only one is on. `id` is its number, as a tick's. */
  radio(
    x: number,
    y: number,
    name: string,
    options: { group?: number; on?: boolean; art?: Art; id?: number } = {},
  ): this {
    return this.add({ x, y, radio: name, ...options });
  }

  /** Marks the parts from `first` (the first part, if not said) to the last given as drawn by a component of the library's (`classicConfirm`). */
  component(name: string, first = 0): this {
    this.components.push({ name, parts: [Math.max(0, first), this.parts.length] });
    return this;
  }

  /** Has a component draw on it: `sheet.with((s) => darkPanel(s, 10, 10, 200, 20))`. */
  with(draw: (sheet: this) => void): this {
    draw(this);
    return this;
  }

  /** The window as the server is given it. */
  canvas(): Canvas {
    const { width, height, frame, kind, at, closable } = this.options;
    return {
      width,
      height,
      parts: this.parts,
      ...(frame !== undefined ? { frame } : {}),
      ...(kind !== undefined ? { kind } : {}),
      ...(at !== undefined ? { at } : {}),
      ...(closable !== undefined ? { closable } : {}),
    };
  }

  /** What each button stands for, by the name the server is given it as: for the panel's inspector. */
  buttonValues(): Map<string, T> {
    return new Map(this.values.map((value, i) => [`${NAME}${i}`, value]));
  }

  /** What an answer to it was, by what its button stands for: nothing for a close. */
  read(answer: WindowAnswer | undefined): Answer<T> | undefined {
    if (!answer?.button.startsWith(NAME)) return undefined;
    const index = Number(answer.button.slice(NAME.length));
    if (!Number.isInteger(index) || index < 0 || index >= this.values.length) return undefined;
    const checked = answer.checked;
    // What was typed past a box's limit is cut off: the client's limit is the client's word, not the server's.
    const text: Record<string, string> = { ...answer.text };
    for (const [name, limit] of this.limits)
      if (text[name] !== undefined)
        text[name] = [...(text[name] as string)].slice(0, limit).join('');
    return {
      pressed: this.values[index] as T,
      text,
      checked,
      typed: (name) => text[name] ?? '',
      on: (name) => checked.includes(name),
      choice: <V>(group: string): V | undefined => {
        const known = this.groups.get(group);
        if (!known) return undefined;
        const prefix = `${OPTION}${known.number}:`;
        const on = checked.find((name) => name.startsWith(prefix));
        if (on === undefined) return undefined;
        const at = Number(on.slice(prefix.length));
        return Number.isInteger(at) && at >= 0 && at < known.values.length
          ? (known.values[at] as V)
          : undefined;
      },
    };
  }

  /** Shows it and waits for the answer: nothing if it is closed. */
  show(who: Being): Promise<Answer<T> | undefined> {
    return new Promise((resolve) => this.showThen(who, resolve));
  }

  /** Shows it and is called back with the answer in the same step it comes. Returns a way to take it away, told as a close. */
  showThen(who: Being, then: (answer: Answer<T> | undefined) => void): () => void {
    const after = this.options.closeAfter;
    if (after === undefined || !(after > 0))
      return who.showThen(this.canvas(), (answer) => then(this.read(answer)));
    let answered = false;
    const take = who.showThen(this.canvas(), (answer) => {
      answered = true;
      then(this.read(answer));
    });
    // Unanswered when the time is up, it is taken away: told as a close.
    if (!answered)
      who.engine.later(after, () => {
        if (!answered) take();
      });
    return take;
  }
}
