import {
  clientMetrics,
  type FontOptions,
  type Insets,
  type MeasuredLine,
} from '../world/client-metrics.ts';

export type { FontOptions, Insets, MeasuredLine } from '../world/client-metrics.ts';

/**
 * The client's fonts, measured as it draws them (ClassicUO's rules), from the
 * shard's client folder: for a script laying a window out to size boxes to
 * their words. `estimated` where there is no client folder, when widths are
 * a guess.
 *
 *     import { fonts } from '@uojs/server/scripting';
 *     fonts.measure('Runebook');                      // { width, height } in unicode font 1
 *     fonts.wrap('A long line of words', 120, { html: true }); // [{ text, width }, ...]
 */
export const fonts = {
  /** How wide words are on one line (their widest line), and how tall. */
  measure(text: string, options?: FontOptions): { width: number; height: number } {
    return clientMetrics().measure(text, options);
  },
  /** Words broken into lines no wider than `width`, as the client breaks them. */
  wrap(text: string, width: number, options?: FontOptions): MeasuredLine[] {
    return clientMetrics().wrap(text, width, options);
  },
  /** How tall lines are as the client draws them: 18 a line of markup, as tall as its letters a line of plain words. */
  heightOf(lines: readonly MeasuredLine[], options?: FontOptions): number {
    return clientMetrics().heightOf(lines, options);
  },
  /** How far a letter moves the next on in a unicode font. */
  advance(char: string, font?: number): number {
    return clientMetrics().advance(char, font);
  },
  /** How wide words are in one of the client's ASCII fonts. */
  asciiWidth(text: string, font?: number): number {
    return clientMetrics().asciiWidth(text, font);
  },
  /** True where the client's fonts were not read, and widths are a guess. */
  get estimated(): boolean {
    return clientMetrics().estimated;
  },
};

/**
 * The sizes of the client's pictures, from the shard's client folder: its
 * pictures for windows ("gump art"), the room a frame of them leaves inside,
 * and item art with the box its pixels fill. Nothing for a picture not known
 * (or with no client folder).
 */
export const art = {
  /** A picture for windows: its width and height. */
  gumpSize(id: number): readonly [width: number, height: number] | undefined {
    return clientMetrics().gumpSize(id);
  },
  /** How far in a frame stretched from nine pictures (a `panel`'s art, a window's `frame`) leaves room: its corners' sizes. */
  frameInsets(base: number): Insets | undefined {
    return clientMetrics().frameInsets(base);
  },
  /** An item's picture: its size, and the box its drawn pixels fill. */
  itemBounds(graphic: number):
    | {
        width: number;
        height: number;
        drawn: { x: number; y: number; width: number; height: number };
      }
    | undefined {
    return clientMetrics().itemBounds(graphic);
  },
  get estimated(): boolean {
    return clientMetrics().estimated;
  },
};
