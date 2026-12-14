import { color16To32, measureText, renderGump, translate } from '@uojs/protocol/gump-render';
import type { GumpAssets } from '@uojs/protocol/gump-render';
import type { Canvas } from '../scripting/api.ts';
import type { WindowFinding } from './window-checks.ts';

/**
 * The part of the layout checker that needs the client's art (window-checks.ts says what it
 * finds): the window drawn and its words measured. It is asked with plain things and answers with
 * them, so that it can be done on the pictures' own thread, where that art is read.
 */

export type Rgb = `#${string}`;
export type Rect = { x: number; y: number; width: number; height: number };

/** A window as the client is sent it. */
export interface Laid {
  layout: string;
  lines: readonly string[];
}

export interface WindowArtAsk {
  canvas: Canvas;
  laid: Laid;
  /** The window with its words left out, to see what is under them. */
  bare: Laid;
  /** The colours asked for: of these hues' words, and the mean under these boxes. */
  hues: readonly number[];
  under: readonly { at: Rect; page: number }[];
  /** Whether the findings are wanted: once is enough. */
  findings: boolean;
}

export interface WindowArt {
  /** Whether the client has hues at all. */
  hasHues: boolean;
  /** In the order they were asked for. */
  hues: (Rgb | undefined)[];
  under: (Rgb | undefined)[];
  findings: WindowFinding[];
}

const toRgb = (argb: number): Rgb =>
  `#${[argb & 255, (argb >>> 8) & 255, (argb >>> 16) & 255].map((c) => c.toString(16).padStart(2, '0')).join('')}`;

/** The colour the client draws a line of words in a hue: its hue numbered one more, the 31st shade (ClassicUO's labels). */
export function hueColour(hues: Uint16Array | undefined, hue: number): Rgb | undefined {
  if (!hues) return undefined;
  const at = (hue & 0xffff) * 32 + 30;
  if (hue < 0 || at >= hues.length) return undefined;
  return toRgb(color16To32(hues[at] as number));
}

/**
 * The window drawn as the client draws it with its words left out (but the
 * backings words have of their own drawn), page by page: the mean colour
 * under a box.
 */
function backdropOf(
  canvas: Canvas,
  bare: Laid,
  assets: GumpAssets,
): (at: Rect, page: number) => Rgb | undefined {
  const width = Math.max(1, Math.round(canvas.width));
  const height = Math.max(1, Math.round(canvas.height));
  const pages = new Map<number, Uint8ClampedArray>();
  return (at, page) => {
    let data = pages.get(page);
    if (!data)
      pages.set(
        page,
        (data = renderGump(bare.layout, bare.lines, assets, {
          page: Math.max(1, page),
          width,
          height,
          caret: false,
        }).data),
      );
    let [r, g, b, n, all] = [0, 0, 0, 0, 0];
    for (let y = Math.max(0, at.y); y < Math.min(height, at.y + at.height); y++)
      for (let x = Math.max(0, at.x); x < Math.min(width, at.x + at.width); x++) {
        const i = (y * width + x) * 4;
        all++;
        const alpha = (data[i + 3] as number) / 255;
        if (alpha === 0) continue;
        r += (data[i] as number) * alpha;
        g += (data[i + 1] as number) * alpha;
        b += (data[i + 2] as number) * alpha;
        n += alpha;
      }
    // Mostly what is behind the window: the client's world, not the window's.
    if (all === 0 || n < all / 2) return undefined;
    return `#${[r, g, b]
      .map((c) =>
        Math.round(c / n)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')}`;
  };
}

/** The checks only the client's art makes: what the client refuses, pictures it has not, its words cut off. */
function artFindings(
  canvas: Canvas,
  layout: string,
  lines: readonly string[],
  assets: GumpAssets,
): WindowFinding[] {
  const findings: WindowFinding[] = [];
  const drawn = renderGump(layout, lines, assets, { caret: false });
  for (const problem of drawn.problems)
    findings.push({
      rule: 'client',
      severity: 'error',
      message: `The client would not read it as meant: ${problem}.`,
      hint: 'Send only the commands and numbers the client reads.',
    });
  const missing = new Set<number>();
  const want = (id: number | undefined, index?: number): void => {
    if (id === undefined || missing.has(id) || assets.gump(id)) return;
    missing.add(id);
    findings.push({
      rule: 'missing-art',
      severity: 'warning',
      message: `The client's files have no picture ${id} (0x${id.toString(16)}): it draws nothing there.`,
      hint: 'Use a picture the client has (the art browser lists them).',
      ...(index !== undefined ? { part: index } : {}),
    });
  };
  if (canvas.frame !== 0) for (let i = 0; i < 9; i++) want((canvas.frame ?? 5054) + i);
  let page = 0;
  canvas.parts.forEach((part, index) => {
    if (!('x' in part)) {
      page = part.page;
      return;
    }
    if ('picture' in part) want(part.picture, index);
    else if ('tiled' in part) want(part.tiled, index);
    else if ('panel' in part) for (let i = 0; i < 9; i++) want((part.art ?? 3000) + i, index);
    else if ('button' in part || 'turn' in part || 'check' in part || 'radio' in part) {
      const art =
        part.art ?? ('check' in part ? [210, 211] : 'radio' in part ? [208, 209] : [4005, 4007]);
      want(art[0], index);
      want(art[1], index);
    } else if ('cliloc' in part && !part.scroll) {
      const words = translate(assets, part.cliloc, part.args ?? '');
      const across = part.back ? 17 : 0;
      const down = part.back ? 8 : 0;
      // The empty lines after the last words (the one a closing </CENTER> ends with) show nothing: cutting them cuts nothing.
      const lines = measureText(assets, words, {
        html: true,
        maxWidth: Math.max(1, part.width - across),
      }).lines;
      let count = lines.length;
      while (count > 0 && (lines[count - 1]?.text.trim() ?? '') === '') count--;
      if (
        count * 18 + down > part.height &&
        count > Math.max(1, Math.floor((part.height - down) / 18))
      )
        findings.push({
          rule: 'cut-off',
          severity: 'error',
          message: `The client's words ${part.cliloc} ("${words.replace(/<[^>]*>/g, '').slice(0, 40)}") take ${count} lines in a box ${part.height} tall: the client cuts the rest.`,
          hint: "Give the box the client's words' lines (`lines: n`), or let it scroll.",
          part: index,
          at: { x: part.x, y: part.y, width: part.width, height: part.height },
          page,
        });
    }
  });
  return findings;
}

/** All that is asked of a window, with the client's art. */
export function windowArt(ask: WindowArtAsk, assets: GumpAssets): WindowArt {
  const hues = assets.hues();
  const backdrop = backdropOf(ask.canvas, ask.bare, assets);
  return {
    hasHues: hues !== undefined,
    hues: ask.hues.map((hue) => hueColour(hues, hue)),
    under: ask.under.map(({ at, page }) => backdrop(at, page)),
    findings: ask.findings ? artFindings(ask.canvas, ask.laid.layout, ask.laid.lines, assets) : [],
  };
}
