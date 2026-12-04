import type { Being, SystemTools } from '@uojs/server/scripting';
import { live, type LiveWindow, type Sheet } from '../_ui/index.ts';
import type { Game, GameHolder, GameRun } from './_api.ts';

/**
 * The run's own window (its HUD): open for each one on a run while it runs, drawn again every
 * second and whenever the game says something on it has changed, and taken away as they leave the
 * run or it ends. Its Give up button asks them to give up (`g.giveUp`), unless the game answers its
 * buttons itself.
 *
 * The window itself is the game's (`hudFrame` lays one out): this block keeps it open, one for
 * each holder, and lets it go with them.
 */

export interface HudsSpec<R, H, T> {
  /** The window for one on a run, from the game's view of it. Never asked for one who has left. */
  draw(run: R, holder: H): Sheet<T> | undefined;
  /**
   * A button pressed on it, by one still on the run: the game's own (a build menu, a power, its own
   * way of giving up). Asks them to give up (`g.giveUp`) if not said, whatever was pressed.
   */
  answer?(run: R, holder: H, pressed: T, who: Being): void;
  /** Opened again while it is open: drawn again in place (true), or closed and opened anew (false, the default). */
  reuse?: boolean;
  /** Still drawn once the run's end has begun (`run.ending`), until they are sent home: false if not said. */
  whileEnding?: boolean;
  /** Seconds between its drawings by itself: 1 if not said. */
  every?: number;
}

export interface Huds<R, H> {
  /** Opens it for one on a run: as they join, as they come back, as they ask for it again. */
  open(run: R, holder: H): void;
  /**
   * Draws every one open on a run again, now: something on it has changed. With `reopen`, one
   * closed by its holder is opened again too.
   */
  redraw(run: R, options?: { reopen?: boolean }): void;
  /** Takes theirs away, and lets it go. (Done by itself as they leave the run, or it ends.) */
  close(holder: H): void;
  /** Whether theirs is open on their screen. */
  isOpen(holder: H): boolean;
}

export function huds<R extends GameRun<H>, H extends GameHolder, T, O extends string = string>(
  g: Game<R, H, O>,
  spec: HudsSpec<R, H, T>,
): Huds<R, H> {
  /** Each holder's window, from its opening until they leave or the run ends. */
  const windows = new Map<H, LiveWindow<null>>();
  const shown = (run: R, holder: H): boolean =>
    !holder.left && (spec.whileEnding === true || !run.ending);

  function open(run: R, holder: H): void {
    const who = g.tools.shard.being(holder.serial);
    if (!who) return;
    const before = windows.get(holder);
    if (spec.reuse && before?.open) return before.show();
    before?.close();
    windows.set(
      holder,
      live<null, T>(who, {
        state: null,
        every: spec.every ?? 1,
        draw: () => (shown(run, holder) ? spec.draw(run, holder) : undefined),
        answer: ({ pressed }) => {
          if (!shown(run, holder)) return undefined;
          if (spec.answer) spec.answer(run, holder, pressed, who);
          else g.giveUp(run, holder);
          return null;
        },
      }),
    );
  }

  function redraw(run: R, options: { reopen?: boolean } = {}): void {
    for (const holder of g.present(run)) {
      const window = windows.get(holder);
      if (window && (window.open || options.reopen)) window.show();
    }
  }

  function close(holder: H): void {
    windows.get(holder)?.close();
    windows.delete(holder);
  }

  g.part({
    name: 'huds',
    left: (_run, holder) => close(holder),
    ended: (run) => {
      for (const holder of run.holders) close(holder);
    },
  });

  return { open, redraw, close, isOpen: (holder) => windows.get(holder)?.open ?? false };
}

/**
 * The reckoning of a run, shown to one sent home from it once they are back where they came from
 * (the moment after): it stays until they press its button or close it. With `redraw`, their
 * paperdoll and what they carry are drawn again too, as something new was handed over.
 */
export function showResult<T>(
  g: { readonly tools: Pick<SystemTools, 'after' | 'shard'> },
  serial: number,
  draw: () => Sheet<T> | undefined,
  redraw = false,
): void {
  g.tools.after(0, () => {
    const one = g.tools.shard.being(serial);
    if (!one) return;
    live<null, T>(one, {
      state: null,
      draw,
      answer: () => undefined,
    });
    if (redraw) one.redraw();
  });
}
