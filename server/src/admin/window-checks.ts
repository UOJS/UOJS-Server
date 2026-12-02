import {
  color16To32,
  measureText,
  renderGump,
  translate,
  type GumpAssets,
} from '@uojs/protocol/gump-render';
import { ProtocolChange, type ClientVersion } from '@uojs/protocol';
import { clientDataDir } from '../config.ts';
import type { ServerContext } from '../network/connection.ts';
import { compressedGumpLength, plainGumpLength } from '../network/outgoing/gumps.ts';
import type { Canvas, CanvasPart } from '../scripting/api.ts';
import { canvasLayout } from '../scripting/runtime.ts';
import { clientArtOf } from '../world/client-art.ts';
import { HttpError, type Read } from './admin-api.ts';

/**
 * The layout checker, from the server's side: the checks the scripts make of
 * a window (scripts/game/_ui/checker.ts, reached through the object `_ui`
 * puts on `globalThis`, as the previews are), with what only the server
 * has handed in:
 * - the sizes of the packets the window would be sent in, plain (0xB0) and
 *   compressed (0xDD), so a window too big for a client is found;
 * - with the client's art (the shard's client folder): the colour the client
 *   draws each hue's words in, so a theme's tone whose hue and colour differ
 *   is found; the window drawn as ClassicUO draws it with its words left out,
 *   so each line's contrast is against the pixels under it; the client's
 *   words by number measured, so ones cut off by their box are found; what
 *   the client would refuse or pass over; and pictures it does not have.
 *
 * `checkWindowPreview` is the function (the panel's read and the tests use
 * it); `/api/windows/checks` is the read.
 */

/** A finding, as the scripts' checker gives it (Finding in checker.ts). */
export interface WindowFinding {
  rule: string;
  severity: 'error' | 'warning';
  message: string;
  hint: string;
  part?: number;
  other?: number;
  box?: number;
  node?: string;
  /** The library's components of the game's own windows that drew its part, the innermost first. */
  components?: readonly string[];
  at?: { x: number; y: number; width: number; height: number };
  page?: number;
}

/** A preview drawn, as the scripts give it (RenderedPreview). */
interface Drawn {
  window: string;
  preview: string;
  theme?: string;
  canvas: Canvas;
  boxes: readonly Record<string, unknown>[];
  pages: number;
  /** The library's components it is drawn with, and the parts each drew. */
  components?: readonly { name: string; parts: readonly [number, number] }[];
}

type Rgb = `#${string}`;
type Rect = { x: number; y: number; width: number; height: number };

interface CheckOptions {
  sent?: { plain: number; compressed: number };
  hueRgb?: (hue: number) => Rgb | undefined;
  backdrop?: (at: Rect, page: number) => Rgb | undefined;
}

/** The scripts' side: the previews (WindowsBridge in previews.ts) and the checker beside them. */
interface CheckerBridge {
  catalogue(): {
    windows: { window: string; previews: { name: string }[] }[];
    themes: { name: string }[];
  };
  render(window: string, preview: string, options?: { theme?: string }): Drawn;
  check?(
    drawn: Drawn,
    options?: CheckOptions,
  ): { findings: WindowFinding[]; errors: number; warnings: number };
  checkTheme?(theme: string, options?: Pick<CheckOptions, 'hueRgb'>): WindowFinding[];
}

const BRIDGE = Symbol.for('uojs.windows');

const bridgeOf = (): CheckerBridge | undefined =>
  (globalThis as { [BRIDGE]?: CheckerBridge })[BRIDGE];

/** A window as big as any client takes: the compressed packet's (from 5.0.0a). */
const LARGEST: ClientVersion = ProtocolChange.compressedGumps;

/** A preview checked. */
export interface WindowCheck {
  window: string;
  preview: string;
  /** The theme it was laid out in; null for a window placed by hand. */
  theme: string | null;
  /** Whether it was checked with the client's art (pixels, hues, the client's words). */
  withArt: boolean;
  /** Its packets' sizes, in bytes. */
  bytes: { plain: number; compressed: number };
  findings: WindowFinding[];
  errors: number;
  warnings: number;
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

/** What a line of words is: what the backdrop leaves out. */
const isWords = (part: CanvasPart): boolean =>
  'text' in part ||
  'cliloc' in part ||
  'entry' in part ||
  ('words' in part && !/^<BODY BGCOLOR=#[0-9a-f]{6}>[\s]*(?:<BR>\s*)*<\/BODY>$/i.test(part.words));

/**
 * A part as it is drawn under words: words on a backing of their own (`back`)
 * are that backing alone, the same box with nothing in it; other words are
 * nothing; anything else is itself.
 */
function bareOf(part: CanvasPart): CanvasPart | undefined {
  if (!isWords(part)) return part;
  if ('x' in part && ('cliloc' in part || 'words' in part) && part.back)
    return {
      x: part.x,
      y: part.y,
      words: '',
      width: part.width,
      height: part.height,
      back: true,
      ...(part.scroll ? { scroll: true } : {}),
    };
  return undefined;
}

/**
 * The window drawn as the client draws it with its words left out (but the
 * backings words have of their own drawn), page by page: the mean colour
 * under a box.
 */
function backdropOf(
  canvas: Canvas,
  assets: GumpAssets,
): (at: Rect, page: number) => Rgb | undefined {
  const bare: Canvas = {
    ...canvas,
    parts: canvas.parts.flatMap((part) => {
      const drawn = bareOf(part);
      return drawn ? [drawn] : [];
    }),
  };
  const laid = canvasLayout(bare, LARGEST);
  const layout = laid.layout.toString();
  const width = Math.max(1, Math.round(canvas.width));
  const height = Math.max(1, Math.round(canvas.height));
  const pages = new Map<number, Uint8ClampedArray>();
  return (at, page) => {
    let data = pages.get(page);
    if (!data)
      pages.set(
        page,
        (data = renderGump(layout, laid.layout.lines, assets, {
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

/**
 * Checks one preview, in a theme (as the panel draws it), with the client's
 * art if given. Throws where there are no previews, or no such preview.
 */
export function checkWindowPreview(
  window: string,
  preview: string,
  options: { theme?: string; assets?: GumpAssets } = {},
): WindowCheck {
  const bridge = bridgeOf();
  if (!bridge?.check) throw new Error('no script has made the windows and their checker known');
  const drawn = bridge.render(
    window,
    preview,
    options.theme !== undefined ? { theme: options.theme } : {},
  );
  const laid = canvasLayout(drawn.canvas, LARGEST);
  const layout = laid.layout.toString();
  const bytes = {
    plain: plainGumpLength(layout, laid.layout.lines),
    compressed: compressedGumpLength(layout, laid.layout.lines),
  };
  const { assets } = options;
  const hues = assets?.hues();
  const checked = bridge.check(drawn, {
    sent: bytes,
    ...(hues ? { hueRgb: (hue: number) => hueColour(hues, hue) } : {}),
    ...(assets ? { backdrop: backdropOf(drawn.canvas, assets) } : {}),
  });
  // What is found with the client's art, named by the components that drew its part as the checker's are.
  const drewIt = (part: number): string[] =>
    (drawn.components ?? [])
      .filter((one) => part >= one.parts[0] && part < one.parts[1])
      .sort((a, b) => a.parts[1] - a.parts[0] - (b.parts[1] - b.parts[0]))
      .map((one) => one.name);
  const withComponents = (found: WindowFinding): WindowFinding => {
    const named = found.part !== undefined ? drewIt(found.part) : [];
    return named.length > 0 && found.components === undefined
      ? { ...found, components: named }
      : found;
  };
  const findings = [
    ...checked.findings,
    ...(assets
      ? artFindings(drawn.canvas, layout, laid.layout.lines, assets).map(withComponents)
      : []),
    ...(hues && drawn.theme !== undefined && bridge.checkTheme
      ? bridge.checkTheme(drawn.theme, { hueRgb: (hue) => hueColour(hues, hue) })
      : []),
  ];
  return {
    window: drawn.window,
    preview: drawn.preview,
    theme: drawn.theme ?? null,
    withArt: assets !== undefined,
    bytes,
    findings,
    errors: findings.filter((f) => f.severity === 'error').length,
    warnings: findings.filter((f) => f.severity === 'warning').length,
  };
}

/** Every preview of every window checked, in a theme if said. */
export function checkAllPreviews(
  options: { theme?: string; assets?: GumpAssets } = {},
): WindowCheck[] {
  const bridge = bridgeOf();
  if (!bridge) return [];
  return bridge
    .catalogue()
    .windows.flatMap((set) =>
      set.previews.map((one) => checkWindowPreview(set.window, one.name, options)),
    );
}

/** The read: `/api/windows/checks`. */
export function buildWindowChecksApi(deps: { ctx: ServerContext }): {
  reads: Record<string, Read>;
} {
  const { ctx } = deps;
  const assets = (): GumpAssets | undefined => {
    const folder = clientDataDir(ctx.config, ctx.world.era).dir;
    return folder ? clientArtOf(folder) : undefined;
  };
  const optional = (value: string | null): string | undefined =>
    value === null || value.trim() === '' ? undefined : value;
  return {
    reads: {
      '/api/windows/checks': (_admin, query) => {
        const bridge = bridgeOf();
        if (!bridge?.check)
          throw new HttpError(
            404,
            'No script has declared any windows with previews (none are read).',
          );
        const catalogue = bridge.catalogue();
        const theme = optional(query.get('theme'));
        if (theme !== undefined && !catalogue.themes.some((t) => t.name === theme))
          throw new HttpError(400, `There is no theme "${theme}".`);
        const art = query.get('art') === '0' ? undefined : assets();
        const window = optional(query.get('window'));
        const preview = optional(query.get('preview'));
        const run = (w: string, p: string): WindowCheck => {
          try {
            return checkWindowPreview(w, p, {
              ...(theme !== undefined ? { theme } : {}),
              ...(art ? { assets: art } : {}),
            });
          } catch (error) {
            throw new HttpError(
              422,
              `The preview could not be checked: ${error instanceof Error ? error.message : String(error)}`,
            );
          }
        };
        if (window === undefined) {
          const checks = catalogue.windows.flatMap((set) =>
            set.previews.map((one) => run(set.window, one.name)),
          );
          return {
            withArt: art !== undefined,
            errors: checks.reduce((sum, c) => sum + c.errors, 0),
            warnings: checks.reduce((sum, c) => sum + c.warnings, 0),
            checks,
          };
        }
        const set = catalogue.windows.find((one) => one.window === window);
        if (!set) throw new HttpError(404, `There is no window "${window}" with previews.`);
        if (preview === undefined) throw new HttpError(400, 'Say which preview.');
        if (!set.previews.some((one) => one.name === preview))
          throw new HttpError(404, `The window "${window}" has no preview "${preview}".`);
        return run(window, preview);
      },
    },
  };
}
