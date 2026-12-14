import type { GumpAssets } from '@uojs/protocol/gump-render';
import { ProtocolChange, type ClientVersion } from '@uojs/protocol';
import { clientDataDir } from '../config.ts';
import type { ServerContext } from '../network/connection.ts';
import { compressedGumpLength, plainGumpLength } from '../network/outgoing/gumps.ts';
import type { Canvas, CanvasPart } from '../scripting/api.ts';
import { canvasLayout } from '../scripting/runtime.ts';
import { HttpError, type Read } from './admin-api.ts';
import { pictureOf } from './pictures-thread.ts';
import {
  windowArt,
  type Laid,
  type Rect,
  type Rgb,
  type WindowArt,
  type WindowArtAsk,
} from './window-art.ts';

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
 * What needs the client's art is window-art.ts. `checkWindowPreview` is the
 * function with the art at hand (the tests use it); `/api/windows/checks` is
 * the read, which has that part done on the pictures' own thread.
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

/** A window's layout and words, as the client is sent them. */
const laidOut = (canvas: Canvas): Laid => {
  const { layout } = canvasLayout(canvas, LARGEST);
  return { layout: layout.toString(), lines: layout.lines };
};

/** The window with its words left out (but the backings words have of their own drawn). */
const bareCanvas = (canvas: Canvas): Canvas => ({
  ...canvas,
  parts: canvas.parts.flatMap((part) => {
    const drawn = bareOf(part);
    return drawn ? [drawn] : [];
  }),
});

/**
 * One preview's check, a step at a time: it yields what it would know of the client's art, is
 * handed that, and returns what it found. Which colours the scripts' checker wants is known by
 * running it, so it is run again with them, until it asks for no more; without `art` it yields
 * nothing.
 */
function* checking(
  window: string,
  preview: string,
  options: { theme?: string; art: boolean },
): Generator<WindowArtAsk, WindowCheck, WindowArt> {
  const bridge = bridgeOf();
  if (!bridge?.check) throw new Error('no script has made the windows and their checker known');
  const drawn = bridge.render(
    window,
    preview,
    options.theme !== undefined ? { theme: options.theme } : {},
  );
  const laid = laidOut(drawn.canvas);
  const bytes = {
    plain: plainGumpLength(laid.layout, laid.lines),
    compressed: compressedGumpLength(laid.layout, laid.lines),
  };
  // What is known of the art so far, and what was asked for and is not.
  const hues = new Map<number, Rgb | undefined>();
  const under = new Map<string, Rgb | undefined>();
  const wantedHues = new Set<number>();
  const wantedUnder = new Map<string, { at: Rect; page: number }>();
  let hasHues = options.art;
  const hueRgb = (hue: number): Rgb | undefined => {
    if (!hues.has(hue)) wantedHues.add(hue);
    return hues.get(hue);
  };
  const backdrop = ({ x, y, width, height }: Rect, page: number): Rgb | undefined => {
    const key = [x, y, width, height, page].join();
    if (!under.has(key)) wantedUnder.set(key, { at: { x, y, width, height }, page });
    return under.get(key);
  };
  let checked: { findings: WindowFinding[] };
  let tones: WindowFinding[];
  let ofArt: WindowFinding[] | undefined;
  const bare = options.art ? laidOut(bareCanvas(drawn.canvas)) : undefined;
  for (;;) {
    checked = bridge.check(drawn, {
      sent: bytes,
      ...(hasHues ? { hueRgb } : {}),
      ...(options.art ? { backdrop } : {}),
    });
    tones =
      hasHues && drawn.theme !== undefined && bridge.checkTheme
        ? bridge.checkTheme(drawn.theme, { hueRgb })
        : [];
    if (!bare || (ofArt && wantedHues.size === 0 && wantedUnder.size === 0)) break;
    const asked = [...wantedHues];
    const boxes = [...wantedUnder];
    wantedHues.clear();
    wantedUnder.clear();
    const answer = yield {
      canvas: drawn.canvas,
      laid,
      bare,
      hues: asked,
      under: boxes.map(([, box]) => box),
      findings: ofArt === undefined,
    };
    ofArt ??= answer.findings;
    hasHues = answer.hasHues;
    asked.forEach((hue, i) => hues.set(hue, answer.hues[i]));
    boxes.forEach(([key], i) => under.set(key, answer.under[i]));
  }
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
  const findings = [...checked.findings, ...(ofArt ?? []).map(withComponents), ...tones];
  return {
    window: drawn.window,
    preview: drawn.preview,
    theme: drawn.theme ?? null,
    withArt: options.art,
    bytes,
    findings,
    errors: findings.filter((f) => f.severity === 'error').length,
    warnings: findings.filter((f) => f.severity === 'warning').length,
  };
}

const optionsOf = (theme: string | undefined, art: boolean): { theme?: string; art: boolean } => ({
  ...(theme !== undefined ? { theme } : {}),
  art,
});

/**
 * Checks one preview, in a theme (as the panel draws it), with the client's
 * art if given. Throws where there are no previews, or no such preview.
 */
export function checkWindowPreview(
  window: string,
  preview: string,
  options: { theme?: string; assets?: GumpAssets } = {},
): WindowCheck {
  const { assets } = options;
  const steps = checking(window, preview, optionsOf(options.theme, assets !== undefined));
  let step = steps.next();
  while (!step.done) step = steps.next(windowArt(step.value, assets as GumpAssets));
  return step.value;
}

/** The same with the art of a client folder, read and drawn on the pictures' own thread. */
export async function checkWindowPreviewAside(
  window: string,
  preview: string,
  options: { theme?: string; folder?: string } = {},
): Promise<WindowCheck> {
  const { folder } = options;
  const steps = checking(window, preview, optionsOf(options.theme, folder !== undefined));
  let step = steps.next();
  while (!step.done) {
    // Plain data alone can be sent: a script's part may have more to it, which is not drawn.
    const canvas = JSON.parse(JSON.stringify(step.value.canvas)) as Canvas;
    const answer = await pictureOf({
      kind: 'window',
      folder: folder as string,
      window: { ...step.value, canvas },
    });
    if (!('window' in answer)) throw new Error('the window was not drawn');
    step = steps.next(answer.window);
  }
  return step.value;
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
  const optional = (value: string | null): string | undefined =>
    value === null || value.trim() === '' ? undefined : value;
  return {
    reads: {
      '/api/windows/checks': async (_admin, query) => {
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
        const folder =
          query.get('art') === '0'
            ? undefined
            : clientDataDir(ctx.config, ctx.world.era).dir || undefined;
        const window = optional(query.get('window'));
        const preview = optional(query.get('preview'));
        const run = async (w: string, p: string): Promise<WindowCheck> => {
          try {
            return await checkWindowPreviewAside(w, p, {
              ...(theme !== undefined ? { theme } : {}),
              ...(folder !== undefined ? { folder } : {}),
            });
          } catch (error) {
            if (error instanceof HttpError) throw error;
            throw new HttpError(
              422,
              `The preview could not be checked: ${error instanceof Error ? error.message : String(error)}`,
            );
          }
        };
        if (window === undefined) {
          // One at a time, with the game's own work between them.
          const checks: WindowCheck[] = [];
          for (const set of catalogue.windows)
            for (const one of set.previews) {
              checks.push(await run(set.window, one.name));
              await new Promise((resolve) => setImmediate(resolve));
            }
          return {
            withArt: folder !== undefined,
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
