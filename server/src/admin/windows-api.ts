import { ProtocolChange, type ClientVersion } from '@uojs/protocol';
import type { ServerContext } from '../network/connection.ts';
import { WindowTooLarge } from '../network/outgoing/gumps.ts';
import type { Canvas } from '../scripting/api.ts';
import { canvasLayout } from '../scripting/runtime.ts';
import { showGump } from '../world/interaction.ts';
import type { Mobile } from '../world/mobile.ts';
import { sendLists } from '../world/tooltips.ts';
import { HttpError, type Action, type Body, type Read } from './admin-api.ts';

/**
 * The windows scripts declare previews of (scripts/game/_ui/previews.ts),
 * for the panel's Windows page: the catalogue of them, one drawn as the
 * client is sent it (its layout and lines, which the panel draws with
 * gump-render.js, and the boxes it was laid out as, for the inspector), and
 * one shown to the admin's own character in the game, to be seen in the real
 * client. What is pressed in a window shown so is told back to the panel and
 * never acted on. Admins only, and the panel's own: the art they are drawn
 * with is the panel's too.
 *
 * The previews are the scripts'; the server reaches them through the object
 * `_ui` puts on `globalThis` (`Symbol.for('uojs.windows')`) as it is read,
 * the server never importing scripts.
 */

/** The kind of window a preview is shown as: its own, so it closes no real window of the player's. */
export const PREVIEW_GUMP = 0x2fff;

/** What the panel is told of a theme in the catalogue: the theme as plain data. */
type ThemeData = { name: string; description: string } & Record<string, unknown>;

/** The catalogue as the scripts give it (PreviewCatalogue). */
interface Catalogue {
  version: number;
  windows: {
    window: string;
    description?: string;
    file?: string;
    previews: { name: string; theme?: string; description?: string; leads?: string[] }[];
  }[];
  themes: ThemeData[];
}

/** A preview a button leads to (PreviewLead): `missing` where no such preview is declared. */
interface Lead {
  window: string;
  preview: string;
  missing?: true;
}

/** A preview drawn, as the scripts give it (RenderedPreview). */
interface Rendered {
  window: string;
  preview: string;
  theme?: string;
  canvas: Canvas;
  boxes: readonly ({ kind: string; name?: string; depth: number; theme?: string } & Record<
    string,
    unknown
  >)[];
  pages: number;
  /** What each button stands for in the script, in words, by its name (absent from scripts read before it was). */
  stands?: Readonly<Record<string, string>>;
  /** The preview each button leads to, by its name (absent from scripts read before it was). */
  leads?: Readonly<Record<string, Lead>>;
}

/** The scripts' side (WindowsBridge in previews.ts). */
interface Bridge {
  catalogue(): Catalogue;
  render(window: string, preview: string, options?: { theme?: string }): Rendered;
}

const BRIDGE = Symbol.for('uojs.windows');

/** The previews, where any script has made them known; nothing before the scripts are read. */
export function windowsBridge(): Bridge | undefined {
  return (globalThis as { [BRIDGE]?: Bridge })[BRIDGE];
}

/** What was pressed in a preview shown in the game, as the panel is told it. */
export interface PreviewAnswer {
  window: string;
  preview: string;
  /** When it was answered, ISO. */
  at: string;
  /** Closed without a button that answers. */
  closed: boolean;
  /** The button's number, its name as the server is given it, and what it stands for in the script, in words. */
  button?: number;
  value?: string;
  stands?: string;
  /** The preview the button leads to, shown next in the game (where it is declared). */
  leads?: Lead;
  /** What was typed, by the box's name, and the ticks and round buttons on. */
  text: Record<string, string>;
  checked: string[];
}

/** A window as big as any client takes: the compressed packet's (from 5.0.0a). */
const LARGEST: ClientVersion = ProtocolChange.compressedGumps;

export function buildWindowsApi(deps: { ctx: ServerContext }): {
  reads: Record<string, Read>;
  actions: Record<string, Action>;
} {
  const { ctx } = deps;
  /** The last answer to a preview shown in the game, by the account it was shown to. */
  const answers = new Map<string, PreviewAnswer>();

  const bridge = (): Bridge => {
    const found = windowsBridge();
    if (!found)
      throw new HttpError(404, 'No script has declared any windows with previews (none are read).');
    return found;
  };
  const words = (value: unknown, what: string): string => {
    if (typeof value !== 'string' || value.trim() === '')
      throw new HttpError(400, `Say which ${what}.`);
    return value;
  };

  /** One preview drawn and laid out for a client of `version`, or why it cannot be. */
  const draw = (
    window: string,
    preview: string,
    theme: string | undefined,
    version: ClientVersion | undefined,
  ) => {
    const windows = bridge();
    const catalogue = windows.catalogue();
    const set = catalogue.windows.find((one) => one.window === window);
    if (!set) throw new HttpError(404, `There is no window "${window}" with previews.`);
    const one = set.previews.find((p) => p.name === preview);
    if (!one) throw new HttpError(404, `The window "${window}" has no preview "${preview}".`);
    if (theme !== undefined && !catalogue.themes.some((t) => t.name === theme))
      throw new HttpError(400, `There is no theme "${theme}".`);
    let rendered: Rendered;
    try {
      rendered = windows.render(window, preview, theme !== undefined ? { theme } : {});
    } catch (error) {
      // The preview is the script's: its going wrong is told as it is, for the one writing it.
      throw new HttpError(
        422,
        `The preview could not be drawn: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    try {
      return {
        set,
        one,
        rendered,
        laid: canvasLayout(rendered.canvas, version),
        version: catalogue.version,
      };
    } catch (error) {
      if (error instanceof WindowTooLarge)
        throw new HttpError(422, `The window is too big: ${error.message}.`);
      throw error;
    }
  };

  /** The character of an account in the world now, if one is. */
  const inGame = (account: string): Mobile | undefined => {
    const name = account.toLowerCase();
    return [...ctx.sessions.values()].find(
      (conn) => conn.mobile && conn.account?.username.toLowerCase() === name,
    )?.mobile;
  };

  const reads: Record<string, Read> = {
    '/api/windows': (admin) => {
      const windows = windowsBridge();
      const catalogue = windows?.catalogue();
      return {
        available: windows !== undefined,
        version: catalogue?.version ?? 0,
        windows: catalogue?.windows ?? [],
        themes: catalogue?.themes ?? [],
        answer: answers.get(admin.toLowerCase()) ?? null,
      };
    },

    '/api/windows/preview': (_admin, query) => {
      const theme = query.get('theme');
      const { set, one, rendered, laid, version } = draw(
        words(query.get('window'), 'window'),
        words(query.get('preview'), 'preview'),
        theme === null || theme === '' ? undefined : theme,
        LARGEST,
      );
      const { canvas } = rendered;
      return {
        window: set.window,
        preview: one.name,
        ...(set.file !== undefined ? { file: set.file } : {}),
        ...(one.description !== undefined ? { description: one.description } : {}),
        theme: rendered.theme ?? null,
        version,
        width: Math.round(canvas.width),
        height: Math.round(canvas.height),
        kind: canvas.kind ?? null,
        at: canvas.at ? [Math.round(canvas.at[0]), Math.round(canvas.at[1])] : [120, 120],
        closable: canvas.closable !== false,
        layout: laid.layout.toString(),
        lines: laid.layout.lines,
        pages: rendered.pages,
        buttons: [...laid.buttons].map(([id, value]) => ({
          id,
          value,
          ...(rendered.stands?.[value] !== undefined ? { stands: rendered.stands[value] } : {}),
          ...(rendered.leads?.[value] !== undefined ? { leads: rendered.leads[value] } : {}),
        })),
        entries: laid.entries,
        checks: laid.checks,
        switches: laid.switches,
        boxes: rendered.boxes,
      };
    },
  };

  const actions: Record<string, Action> = {
    '/api/windows/show': {
      adminOnly: true,
      run: (body: Body, admin) => {
        const window = words(body['window'], 'window');
        const preview = words(body['preview'], 'preview');
        const theme =
          typeof body['theme'] === 'string' && body['theme'] !== '' ? body['theme'] : undefined;
        const me = inGame(admin);
        if (!me?.client)
          throw new HttpError(
            409,
            'Log a character of this account in to the game first: the window is shown to them.',
          );
        const shown = showPreview(me, admin, window, preview, theme);
        return {
          message: `Shown "${shown.window}: ${shown.preview}" to ${me.name} in the game.`,
          data: { shownTo: me.name },
        };
      },
    },
  };

  /**
   * Shows a preview to a character, as a window of its own kind. Its answer
   * is recorded for the panel and never acted on; a button the preview says
   * leads on shows the preview it leads to next, as the script would.
   */
  function showPreview(
    me: Mobile,
    admin: string,
    window: string,
    preview: string,
    theme: string | undefined,
  ): { window: string; preview: string } {
    const { set, one, rendered, laid } = draw(window, preview, theme, me.client?.version);
    if (laid.properties.length > 0) sendLists(ctx.world, me, laid.properties);
    const { canvas } = rendered;
    showGump(
      me,
      PREVIEW_GUMP,
      laid.layout,
      (answer) => {
        const text: Record<string, string> = {};
        laid.entries.forEach((key, i) => void (text[key] = answer.text.get(i + 1) ?? ''));
        const value = laid.buttons.get(answer.button);
        const lead = value !== undefined ? rendered.leads?.[value] : undefined;
        answers.set(admin.toLowerCase(), {
          window: set.window,
          preview: one.name,
          at: new Date().toISOString(),
          closed: answer.button === 0,
          ...(answer.button !== 0 ? { button: answer.button } : {}),
          ...(value !== undefined ? { value } : {}),
          ...(value !== undefined && rendered.stands?.[value] !== undefined
            ? { stands: rendered.stands[value] }
            : {}),
          ...(lead ? { leads: lead } : {}),
          text,
          checked: laid.checks.filter((_key, i) => answer.switches.includes(laid.switches[i]!)),
        });
        // The next step of the flow, if the character is still in the world to see it.
        if (lead && !lead.missing && me.client)
          try {
            showPreview(me, admin, lead.window, lead.preview, theme);
          } catch {
            // A next step that cannot be drawn is told on the page, where the checker lists it.
          }
      },
      canvas.at ? { x: Math.round(canvas.at[0]), y: Math.round(canvas.at[1]) } : undefined,
    );
    return { window: set.window, preview: one.name };
  }

  return { reads, actions };
}
