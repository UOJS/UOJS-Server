/**
 * The types of gump-render.js: draws a window from its layout and lines as
 * ClassicUO draws it, into RGBA pixels, in Node and in a browser alike.
 */

/** One of the client's pictures: 16-bit colours (five bits each of red, green and blue), 0 clear. */
export interface Picture {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint16Array;
}

/** Item art: a picture, hued only where it is grey when `partialHue` (tiledata's partial-hue flag). */
export interface ItemPicture extends Picture {
  readonly partialHue?: boolean;
}

/** A letter of a unicode font: where it sits, its size, and its pixels a bit each, each row a whole number of bytes. */
export interface Glyph {
  readonly offsetX: number;
  readonly offsetY: number;
  readonly width: number;
  readonly height: number;
  readonly bits: Uint8Array;
}

/** A unicode font (unifont.mul, unifont1.mul, ...): its letters by character code. */
export interface UnicodeFont {
  glyph(code: number): Glyph | undefined;
}

/** What a window is drawn from: the client's art, hues, fonts and words. Read as they are drawn, so all must be at hand. */
export interface GumpAssets {
  /** A picture for windows ("gump art"), as the client has it (gump.def's stand-ins included); nothing where it lacks one. */
  gump(id: number): Picture | undefined;
  /** An item's picture by its graphic. */
  item(graphic: number): ItemPicture | undefined;
  /** hues.mul: 32 colours a hue, the first hue first; nothing where there are none. */
  hues(): Uint16Array | undefined;
  /** A unicode font by number (0 is unifont.mul); nothing where the client lacks it. */
  font(font: number): UnicodeFont | undefined;
  /** Words of the client's table (Cliloc.enu) by number. */
  cliloc?(id: number): string | undefined;
}

export interface RenderOptions {
  /** The page shown: 1 if not said (what is before any `page` is on every page). */
  page?: number;
  /** A button drawn pressed, by its index in `parts`. */
  pressed?: number;
  /** Ticks and round buttons drawn on or off whatever the layout says, by their number. */
  checked?: Readonly<Record<number, boolean>>;
  /** False to leave out the caret the client puts in the first box to type in. */
  caret?: boolean;
  /** The size drawn, in place of as far as the window reaches. */
  width?: number;
  height?: number;
  /** A colour (red, green, blue, 0 to 255) under the window, in place of clear pixels. */
  background?: readonly [number, number, number];
  /** The font of `text` and `croppedtext`: 1, or 0 for a client before 3.0.5d. */
  labelFont?: number;
}

/** A control of the window as the client made it, for an inspector. */
export interface RenderedPart {
  /** Its place among the controls. */
  index: number;
  /** Its command's place in the layout. */
  command: number;
  kind: string;
  page: number;
  /** On the page drawn (or on every page). */
  shown: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Faded half see-through by a `checkertrans` after it. */
  faded: boolean;
  /** A button's or a box's number, as the answer gives it. */
  id?: number;
  /** A button's kind: `reply` closes the window and answers, `page` turns to `toPage`. */
  type?: 'reply' | 'page';
  toPage?: number;
  /** A tick or round button's state, and a round button's group. */
  on?: boolean;
  group?: number;
  /** What it says: words, markup, or what is in a box to type in. */
  text?: string;
}

/** Pixels as ImageData has them: RGBA, 4 bytes a pixel, row by row. */
export interface RenderedGump {
  width: number;
  height: number;
  data: Uint8ClampedArray;
  parts: RenderedPart[];
  /** What the client would refuse or pass over: commands it does not know, numbers it does not read. */
  problems: string[];
}

/** What a window needs of the client's files to be drawn. */
export interface GumpNeeds {
  gumps: number[];
  items: number[];
  clilocs: number[];
  /** The letters of its words (not those of its clilocs). */
  text: string;
}

/** The client's assets fetched from the server's art endpoints. */
export interface RemoteAssets extends GumpAssets {
  /** What the server has (`/api/art`), once asked. */
  readonly index: Record<string, unknown> | undefined;
  /** Fetches what a window needs, beyond what was fetched before. */
  prepare(layout: string, lines: readonly string[]): Promise<void>;
}

export const CLIENT_ART: {
  readonly htmlBackground: number;
  readonly scrollBar: readonly number[];
  readonly scrollFlag: readonly number[];
};

export function color16To32(color: number): number;
export function parseLayout(layout: string): string[][];
export function renderGump(
  layout: string,
  lines: readonly string[],
  assets: GumpAssets,
  options?: RenderOptions,
): RenderedGump;
export function gumpNeeds(layout: string, lines: readonly string[]): GumpNeeds;
export function translate(assets: GumpAssets, id: number, args?: string): string;
export function measureText(
  assets: GumpAssets,
  text: string,
  options?: { font?: number; html?: boolean; maxWidth?: number },
): { width: number; height: number; lines: { text: string; width: number }[] };
export function decodePictures(buffer: ArrayBuffer): Map<number, ItemPicture | undefined>;
export function decodeHues(buffer: ArrayBuffer): { colors: Uint16Array; names: string[] };
export function decodeFontBlock(buffer: ArrayBuffer, block: number): Map<number, Glyph>;
export function remoteAssets(
  get: {
    binary(path: string): Promise<ArrayBuffer | undefined>;
    json(path: string): Promise<Record<string, unknown> | undefined>;
  },
  base?: string,
): RemoteAssets;
