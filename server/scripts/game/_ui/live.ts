import type { Being } from '@uojs/server/scripting';
import type { Answer, Sheet } from './sheet.ts';

/** A window kept open by its state: drawn again each time it is answered, or asked to be. */
export interface LiveWindow<S> {
  readonly state: S;
  /** Whether it is on their screen. */
  readonly open: boolean;
  /** Draws it again, from a new state or the one it has, in place of the one open (or opens it again). */
  show(state?: S): void;
  /** Takes it away. They are not told `closed`. */
  close(): void;
  /** Called once it is no longer open, however it came to be closed: by them, by `close()`, by an answer that leaves it closed, or by a drawing of nothing. */
  whenClosed(then: () => void): void;
}

export interface LiveOptions<S, T> {
  state: S;
  /** The window for a state; nothing to show none, as where they may no longer see it (say why). */
  draw(state: S, window: LiveWindow<S>): Sheet<T> | undefined;
  /** A button pressed: the state to show it again with, or nothing to leave it closed. */
  answer(answer: Answer<T>, state: S, window: LiveWindow<S>): S | undefined | void;
  /** They closed it themselves. */
  closed?(state: S): void;
  /** Drawn again from its state every so many seconds while it is open (a clock, a count that moves on its own). */
  every?: number;
  /**
   * Taken away so many seconds after it is first shown, however often it is
   * drawn again, if it is still open then: as if they had closed it
   * (`closed` is told). An offer that lapses.
   */
  closeAfter?: number;
}

/**
 * A window that stays: shown from its state, and shown again from the state
 * its answer gives, in place of the one before (one of a kind is open at a
 * time, and the client puts the new one where the old was). `show()` draws it
 * again whenever what it shows has changed, and `every` does so on the
 * game's clock while it is open. Its answers come in the same step of the
 * game as the click.
 */
export function live<S, T>(who: Being, options: LiveOptions<S, T>): LiveWindow<S> {
  let state = options.state;
  /** Each drawing's number: an answer to one drawn over is not this window's any more. */
  let drawn = 0;
  let shown: { kind: number | undefined; take: () => void } | undefined;
  const listeners: (() => void)[] = [];
  /** Tells those waiting that it is closed, once a drawing has left it so. */
  const ended = (): void => {
    if (shown) return;
    for (const then of listeners.splice(0)) then();
  };
  const tick = (mine: number): void => {
    const every = options.every;
    if (every === undefined || every <= 0) return;
    who.engine.later(every, () => {
      if (mine === drawn && shown) window.show();
    });
  };
  const window: LiveWindow<S> = {
    get state() {
      return state;
    },
    get open() {
      return shown !== undefined;
    },
    show(next?: S) {
      if (next !== undefined) state = next;
      const mine = ++drawn;
      const before = shown;
      shown = undefined;
      const sheet = options.draw(state, window);
      if (mine !== drawn) return; // drawn again while drawing
      // The client takes one of a kind away for the next; one of another kind is taken away here.
      if (before && (!sheet || before.kind !== sheet.options.kind)) before.take();
      if (!sheet) return ended();
      // A window shown to a creature, or to one gone, is answered at once: it is not open then.
      let answered = false;
      const take = sheet.showThen(who, (answer) => {
        answered = true;
        if (mine !== drawn) return;
        shown = undefined;
        if (!answer) {
          options.closed?.(state);
          return ended();
        }
        const after = options.answer(answer, state, window);
        if (after !== undefined && mine === drawn) window.show(after);
        else if (mine === drawn) ended();
      });
      if (mine === drawn && !answered) {
        shown = { kind: sheet.options.kind, take };
        tick(mine);
      }
    },
    close() {
      drawn++;
      const before = shown;
      shown = undefined;
      before?.take();
      ended();
    },
    whenClosed(then) {
      // One already closed is told at once.
      if (shown) listeners.push(then);
      else then();
    },
  };
  window.show();
  const lapse = options.closeAfter;
  if (lapse !== undefined && lapse > 0 && shown)
    who.engine.later(lapse, () => {
      if (!shown) return;
      window.close();
      options.closed?.(state);
    });
  return window;
}

/**
 * Windows that close together: once any one of them is closed (by the
 * player, by `close()`, by an answer that leaves it closed), the others are
 * taken away. A window shown with tools beside it, a list with its details.
 */
export function link(...windows: readonly LiveWindow<unknown>[]): void {
  for (const one of windows)
    one.whenClosed(() => {
      for (const other of windows) if (other !== one && other.open) other.close();
    });
}

/** What a window shown to many players is drawn from: each viewer's state, and who they are. */
export interface LiveGroupOptions<S, T> {
  /** The window for one viewer's state; nothing to show them none (say why). */
  draw(state: S, who: Being, window: LiveWindow<S>): Sheet<T> | undefined;
  /** A button one of them pressed: the state to show theirs again with, or nothing to leave it closed. */
  answer(answer: Answer<T>, state: S, who: Being, window: LiveWindow<S>): S | undefined | void;
  /** One of them closed theirs. */
  closed?(state: S, who: Being): void;
  every?: number;
  closeAfter?: number;
}

/** A window of a kind open for many players at once: a match's status for each fighter, a battle's for each in the city. */
export interface LiveGroup<S> {
  /** Shows it to one, from a state, or draws theirs again in place of the one they have open. */
  show(who: Being, state: S): LiveWindow<S>;
  /** Draws every one open again: from the state each has, or from the state `change` makes of it. */
  refresh(change?: (state: S, who: Being) => S): void;
  /** Takes one's away (one who has left the game too, by serial, as `onLogout` tells), or everyone's. They are not told `closed`. */
  close(who?: Pick<Being, 'serial'>): void;
  /** Theirs, if it is open. */
  windowOf(who: Pick<Being, 'serial'>): LiveWindow<S> | undefined;
  /** Who has it open, in the order they were shown it. */
  readonly viewers: readonly Being[];
}

/**
 * The same window kept open for many players, each with a state of their
 * own: `refresh` draws every one open again whenever what they show has
 * changed (a fighter joined, a score moved), and each is answered as `live`
 * answers one. A viewer is forgotten once theirs is closed.
 */
export function liveGroup<S, T>(options: LiveGroupOptions<S, T>): LiveGroup<S> {
  const open = new Map<number, { who: Being; window: LiveWindow<S> }>();
  const group: LiveGroup<S> = {
    show(who, state) {
      const had = open.get(who.serial);
      if (had?.window.open) {
        had.window.show(state);
        return had.window;
      }
      const window = live<S, T>(who, {
        state,
        draw: (now, w) => options.draw(now, who, w),
        answer: (answer, now, w) => options.answer(answer, now, who, w),
        closed: (now) => options.closed?.(now, who),
        ...(options.every !== undefined ? { every: options.every } : {}),
        ...(options.closeAfter !== undefined ? { closeAfter: options.closeAfter } : {}),
      });
      if (window.open) {
        const mine = { who, window };
        open.set(who.serial, mine);
        window.whenClosed(() => {
          if (open.get(who.serial) === mine) open.delete(who.serial);
        });
      }
      return window;
    },
    refresh(change) {
      for (const { who, window } of [...open.values()])
        if (window.open) window.show(change ? change(window.state, who) : undefined);
    },
    close(who) {
      const shut = who ? [open.get(who.serial)] : [...open.values()];
      for (const one of shut) one?.window.close();
    },
    windowOf(who) {
      const one = open.get(who.serial);
      return one?.window.open ? one.window : undefined;
    },
    get viewers() {
      return [...open.values()].filter((one) => one.window.open).map((one) => one.who);
    },
  };
  return group;
}
