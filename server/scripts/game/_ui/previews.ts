import { client, type Canvas } from '@uojs/server/scripting';
import { Laid, type LaidBox } from './layout.ts';
import type { Sheet, SheetComponent } from './sheet.ts';
import {
  themeData,
  themeOf,
  themes,
  themesVersion,
  withTheme,
  type ThemeData,
  type ThemeRef,
} from './theme.ts';

/**
 * Previews: a window drawn from sample state, declared beside it in its
 * script, so the panel can show every window as the client will draw it
 * (and in each theme), and the layout checker and the tests can lay every
 * one out. A preview is a function of nothing that returns the window (a
 * laid-out one or a Sheet) for a state made up for it; it touches nothing
 * in the world.
 *
 * ```ts
 * previews('vendor list', {
 *   'three goods': () => vendorList(sample.goods(3), 0),
 *   'thirty goods, page 2': () => vendorList(sample.goods(30), 1),
 *   'in stone': { draw: () => vendorList(sample.goods(3), 0), theme: 'stone' },
 * });
 * ```
 *
 * A step of a flow says where its buttons lead, so the panel's Windows page
 * (and "Show me in the game") goes on to the next window as the script
 * would, without running anything of the script's:
 *
 * ```ts
 * const quest = { name: 'The Lost Ring', giver: sample.name(0) }; // a made-up view of a quest
 * previews('quest', {
 *   offer: { draw: () => offer(quest), leads: { accept: 'under way' } },
 *   'under way': { draw: () => progress(quest, 2), leads: { done: 'reward' } },
 *   reward: () => reward(quest),
 * });
 * ```
 *
 * `leads` names, by what a button stands for, a preview of the same window
 * or `{ window, preview }` of another; for buttons standing for things that
 * are not words or numbers, it is a function of what was pressed.
 *
 * A script declares its previews when it is read (at its top, or as its
 * system starts), and again each time it is read again: a window's previews
 * are those last declared under its name. The catalogue's `version` goes up
 * with every declaration and every theme made known, which is how the panel
 * knows to draw them again.
 */

/** How a preview is drawn: the window for its sample state. Nothing is a mistake in the preview. */
export type PreviewDraw = () => Sheet<unknown> | undefined;

/** A preview a button leads to: one of the same window by its name, or one of another window. */
export type PreviewTarget = string | { window: string; preview: string };

/**
 * Where a preview's buttons lead: by what each stands for (a word, a number
 * or true and false, a confirmation's, as the button was given it, keyed
 * `'true'` and `'false'`), or a function of what was pressed.
 * A button leading nowhere is answered and the flow stops there.
 */
export type PreviewLeads =
  Readonly<Record<string, PreviewTarget>> | ((pressed: unknown) => PreviewTarget | undefined);

/** A preview as declared: its drawing alone, or with the theme it is shown in, a line about it, and where its buttons lead. */
export type PreviewSpec =
  PreviewDraw | { draw: PreviewDraw; theme?: ThemeRef; description?: string; leads?: PreviewLeads };

/** One preview of a window. */
export interface Preview {
  name: string;
  draw: PreviewDraw;
  /** Shown in this theme, unless the one asking says another; the shard's (or the window's own) if not said. */
  theme?: ThemeRef;
  description?: string;
  leads?: PreviewLeads;
}

/** A window's previews. */
export interface PreviewSet {
  window: string;
  description?: string;
  /** The script it is declared in, as `import.meta.url` gives it, for the inspector. */
  file?: string;
  previews: readonly Preview[];
}

const sets = new Map<string, PreviewSet>();
let version = 0;

/**
 * Declares the previews of a window, in place of any it had: each named, a
 * function drawing the window from sample state.
 */
export function previews(
  window: string,
  set: Readonly<Record<string, PreviewSpec>>,
  options: { description?: string; file?: string } = {},
): void {
  sets.set(window, {
    window,
    ...(options.description !== undefined ? { description: options.description } : {}),
    ...(options.file !== undefined ? { file: options.file } : {}),
    previews: Object.entries(set).map(([name, spec]) =>
      typeof spec === 'function'
        ? { name, draw: spec }
        : {
            name,
            draw: spec.draw,
            ...(spec.theme !== undefined ? { theme: spec.theme } : {}),
            ...(spec.description !== undefined ? { description: spec.description } : {}),
            ...(spec.leads !== undefined ? { leads: spec.leads } : {}),
          },
    ),
  });
  version++;
}

/** Every window with previews, in the order they were first declared. */
export const previewSets = (): readonly PreviewSet[] => [...sets.values()];

/** The catalogue as plain data: every window's previews by name, and every theme. */
export interface PreviewCatalogue {
  /** Goes up whenever a window's previews are declared or a theme is made known. */
  version: number;
  windows: {
    window: string;
    description?: string;
    file?: string;
    /** `leads`: the previews its buttons lead to by name (`window: preview` for another window's), where a record says them. */
    previews: { name: string; theme?: string; description?: string; leads?: string[] }[];
  }[];
  themes: ThemeData[];
}

export function previewCatalogue(): PreviewCatalogue {
  return {
    version: version + themesVersion(),
    windows: previewSets().map((set) => ({
      window: set.window,
      ...(set.description !== undefined ? { description: set.description } : {}),
      ...(set.file !== undefined ? { file: set.file } : {}),
      previews: set.previews.map((one) => ({
        name: one.name,
        ...(one.theme !== undefined ? { theme: themeOf(one.theme).name } : {}),
        ...(one.description !== undefined ? { description: one.description } : {}),
        ...(one.leads !== undefined ? { leads: leadNames(set.window, one) } : {}),
      })),
    })),
    themes: themes().map(themeData),
  };
}

/** A preview drawn: the canvas exactly as the window would be given to the server, and the boxes it was laid out as. */
export interface RenderedPreview {
  window: string;
  preview: string;
  /** The theme it was laid out in (a window naming its own keeps it); nothing for a Sheet drawn by hand. */
  theme?: string;
  canvas: Canvas;
  /** The laid-out boxes (empty for a Sheet drawn by hand), for the inspector and the checker: never sent. */
  boxes: readonly LaidBox[];
  /** How many pages the client turns it has. */
  pages: number;
  /** The library's components of the game's own windows it is drawn with, and the parts each drew (`Sheet.components`). */
  components: readonly SheetComponent[];
  /** What each button stands for in the script, in words (JSON where it can be), by the name the server is given it as. */
  stands: Readonly<Record<string, string>>;
  /** The preview each button leads to, by the name the server is given it as; `missing` where no such preview is declared. */
  leads: Readonly<Record<string, PreviewLead>>;
}

/** A preview a button leads to, found. */
export interface PreviewLead {
  window: string;
  preview: string;
  /** No preview of that name is declared (yet): the checker says so. */
  missing?: true;
}

/** Where one button leads, from what it stands for: nothing if it leads nowhere (or the function asked throws). */
function leadOf(window: string, leads: PreviewLeads, pressed: unknown): PreviewLead | undefined {
  let target: PreviewTarget | undefined;
  if (typeof leads === 'function') {
    try {
      target = leads(pressed);
    } catch {
      return undefined;
    }
  } else if (
    typeof pressed === 'string' ||
    typeof pressed === 'number' ||
    typeof pressed === 'boolean'
  )
    target = Object.hasOwn(leads, String(pressed)) ? leads[String(pressed)] : undefined;
  if (target === undefined) return undefined;
  const to = typeof target === 'string' ? { window, preview: target } : target;
  const declared = sets.get(to.window)?.previews.some((p) => p.name === to.preview) === true;
  return {
    window: to.window,
    preview: to.preview,
    ...(declared ? {} : { missing: true as const }),
  };
}

/** The previews a preview's buttons lead to by a record, by name, for the catalogue: a function's are known only once drawn. */
function leadNames(window: string, one: Preview): string[] {
  if (!one.leads || typeof one.leads === 'function') return [];
  return [
    ...new Set(
      Object.values(one.leads).map((target) =>
        typeof target === 'string'
          ? target
          : target.window === window
            ? target.preview
            : `${target.window}: ${target.preview}`,
      ),
    ),
  ];
}

/** A button's value in words, for the inspector: as JSON where it can be. */
function inWords(value: unknown): string {
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

/**
 * Draws one preview: in `theme` if said (every window in it that names no
 * theme of its own), else in the preview's, else in the shard's. Throws if
 * there is no such preview, or it draws nothing.
 */
export function renderPreview(
  window: string,
  preview: string,
  options: { theme?: ThemeRef } = {},
): RenderedPreview {
  const set = sets.get(window);
  const one = set?.previews.find((p) => p.name === preview);
  if (!set || !one) throw new Error(`there is no preview "${preview}" of the window "${window}"`);
  const ref = options.theme ?? one.theme;
  const sheet = ref !== undefined ? withTheme(ref, one.draw) : one.draw();
  if (!sheet) throw new Error(`the preview "${preview}" of the window "${window}" drew nothing`);
  const laid = sheet instanceof Laid ? sheet : undefined;
  const values = sheet.buttonValues();
  const leads: Record<string, PreviewLead> = {};
  if (one.leads)
    for (const [name, value] of values) {
      const lead = leadOf(window, one.leads, value);
      if (lead) leads[name] = lead;
    }
  return {
    window,
    preview,
    ...(laid ? { theme: laid.theme } : {}),
    canvas: sheet.canvas(),
    boxes: laid?.boxes ?? [],
    pages: laid?.pages ?? 0,
    components: [...sheet.components],
    stands: Object.fromEntries([...values].map(([name, value]) => [name, inWords(value)])),
    leads,
  };
}

/** Every preview of every window drawn, each in its own theme or the one said: for the checker, and the tests. */
export function renderAll(options: { theme?: ThemeRef } = {}): RenderedPreview[] {
  return previewSets().flatMap((set) =>
    set.previews.map((one) => renderPreview(set.window, one.name, options)),
  );
}

/**
 * The way to the previews from outside the scripts (the panel's endpoints,
 * which are the server's own and do not import scripts): this object, on
 * `globalThis` under `Symbol.for('uojs.windows')`, once any script has
 * imported `_ui`.
 */
export interface WindowsBridge {
  catalogue(): PreviewCatalogue;
  render(window: string, preview: string, options?: { theme?: string }): RenderedPreview;
  renderAll(options?: { theme?: string }): RenderedPreview[];
}

export const WINDOWS_BRIDGE = Symbol.for('uojs.windows');

(globalThis as { [WINDOWS_BRIDGE]?: WindowsBridge })[WINDOWS_BRIDGE] = {
  catalogue: previewCatalogue,
  render: renderPreview,
  renderAll,
};

// ---- sample state -----------------------------------------------------------------------------

/** A good of a sample shop. */
export interface SampleGood {
  name: string;
  price: number;
  graphic: number;
  hue: number;
}

const NAMES = [
  'Lyra',
  'Bram',
  'Odessa',
  'Tamsin',
  'Corwin',
  'Isolde',
  'Hale',
  'Merrit',
  'Wenna',
  'Aldous',
];
const GOODS: readonly Omit<SampleGood, 'price'>[] = [
  { name: 'a dagger', graphic: 0x0f52, hue: 0 },
  { name: 'a lantern', graphic: 0x0a25, hue: 0 },
  { name: 'a spool of thread', graphic: 0x0fa0, hue: 0 },
  { name: 'a dye tub', graphic: 0x0fab, hue: 0 },
  { name: 'a bolt of cloth', graphic: 0x0f95, hue: 0x21 },
  { name: 'a pitcher of water', graphic: 0x1f9d, hue: 0 },
  { name: 'a ruby', graphic: 0x0f13, hue: 0 },
  { name: 'a crystal ball', graphic: 0x0e2e, hue: 0x480 },
];
const SENTENCES = [
  'The road north is closed until the bridge is mended.',
  'A traveller left this here and has not come back for it.',
  'Lamps are lit at dusk and put out at dawn.',
  'Three coins buy a night by the fire and a bowl of stew.',
  'The ferryman asks no questions, and gives no answers.',
  'Rain has kept the miners from the hills all week.',
];

/**
 * Sample state for previews: made up, the same every time it is asked for
 * (no dice), and touching nothing in the world.
 */
export const sample = {
  /** A name, the nth. */
  name: (n = 0): string => NAMES[n % NAMES.length] as string,
  names: (count: number): string[] => Array.from({ length: count }, (_, i) => sample.name(i)),
  /** So many sentences of plain words. */
  words: (sentences = 1): string =>
    Array.from({ length: sentences }, (_, i) => SENTENCES[i % SENTENCES.length]).join(' '),
  /** A shop's goods, so many, each with a name, a price, a graphic and a hue. */
  goods: (count: number): SampleGood[] =>
    Array.from({ length: count }, (_, i) => {
      const good = GOODS[i % GOODS.length] as Omit<SampleGood, 'price'>;
      const round = Math.floor(i / GOODS.length);
      return {
        ...good,
        name: round ? `${good.name} (${round + 1})` : good.name,
        price: 5 + ((i * 37) % 400),
      };
    }),
  /** A good with what is said of it changed: a long name, a great price. */
  good: (changes: Partial<SampleGood> = {}): SampleGood => ({
    ...(sample.goods(1)[0] as SampleGood),
    ...changes,
  }),
  /** So many hues from one on. */
  hues: (count: number, from = 2): number[] => Array.from({ length: count }, (_, i) => from + i),
  /** The client's skills. */
  skills: (): readonly string[] => client.skills,
};
