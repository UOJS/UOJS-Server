import { untilScriptsRead } from '@uojs/server/scripting';
import type { Child, Node } from './layout.ts';
import { layer } from './layout.ts';

/**
 * Slots: a place in one script's window where other scripts put boxes of
 * their own, in place of handing it canvas parts. The window's script makes
 * the slot and draws what is in it; another script fills it with a function
 * of the window's view, and is told what its own buttons were pressed for.
 *
 * ```ts
 * // In the guild window's script:
 * export const guildPage = windowSlot<{ who: Being; resigning: boolean }>('guild page');
 * window<Press | SlotPress>({ ... }, ..., guildPage.draw({ who, resigning }));
 * // and, on its answer:
 * if (guildPage.answer(answer.pressed, { who, resigning })) return;
 * // In Vice vs Virtue's:
 * guildPage.fill('vice vs virtue', {
 *   draw: (view, press) => button(press('leave'), { label: 'Leave Vice vs Virtue' }),
 *   answer: (value, view) => value === 'leave' && leave(view.who),
 * });
 * ```
 */

/** What a button put in a slot stands for: the slot's, the filler's and the filler's own value. */
export interface SlotPress {
  readonly slot: string;
  readonly by: string;
  readonly value: unknown;
}

/** What a script puts in a slot: boxes drawn from the window's view, and what to do with its buttons. */
export interface SlotFill<V> {
  /** Its boxes: their buttons stand for `press(value)`, a value of its own. */
  draw(view: V, press: (value: unknown) => SlotPress): Child<SlotPress>;
  /** One of its buttons pressed. */
  answer?(value: unknown, view: V): void;
  /** Drawn before (lower) or after (higher) the other fillers: 0 if not said. */
  order?: number;
}

/** A place in a window that other scripts fill. */
export interface WindowSlot<V> {
  readonly name: string;
  /**
   * Fills it for a script, in place of what that script put in it before.
   * Filled as a system is set up, it is the system's while it runs: taken
   * out the next time the scripts are read, so a system no longer set up
   * (out of era, switched off) leaves nothing in it.
   */
  fill(by: string, fill: SlotFill<V>): void;
  /** Takes a script's boxes out of it. */
  clear(by: string): void;
  /** Who fills it, in the order drawn. */
  readonly fillers: readonly string[];
  /** What is in it for a view: each filler's boxes, one over the other in a layer. Nothing if it is empty. */
  draw(view: V): Node<SlotPress> | undefined;
  /**
   * One filler's boxes alone, for a window with a place of each script's
   * own (a quest line's progress in the quest log): nothing if that script
   * has not filled it, or drew nothing for the view.
   */
  drawBy(by: string, view: V): Node<SlotPress> | undefined;
  /** If what was pressed is a button of the slot's, tells its filler and is true. */
  answer(pressed: unknown, view: V): boolean;
}

const slots = new Map<string, Map<string, SlotFill<never>>>();

/** Whether boxes drawn are nothing at all: nothing, false, or lists of nothing. */
const empty = (child: Child<SlotPress>): boolean =>
  child === undefined ||
  child === null ||
  child === false ||
  (Array.isArray(child) && (child as readonly Child<SlotPress>[]).every(empty));

/** Whether a value pressed is a slot's. */
export const isSlotPress = (pressed: unknown): pressed is SlotPress =>
  typeof pressed === 'object' &&
  pressed !== null &&
  typeof (pressed as SlotPress).slot === 'string' &&
  typeof (pressed as SlotPress).by === 'string';

/**
 * The slot of a name, made if it is not yet: every script naming it has the
 * same one (and its fillers), however often each is read.
 */
export function windowSlot<V>(name: string): WindowSlot<V> {
  const fills = (): Map<string, SlotFill<V>> => {
    let had = slots.get(name) as Map<string, SlotFill<V>> | undefined;
    if (!had) slots.set(name, (had = new Map()) as Map<string, SlotFill<never>>);
    return had;
  };
  const inOrder = (): [string, SlotFill<V>][] =>
    [...fills().entries()].sort((a, b) => (a[1].order ?? 0) - (b[1].order ?? 0));
  return {
    name,
    fill(by, fill) {
      fills().set(by, fill);
      // Taken out at the next reading, unless filled again since.
      untilScriptsRead(() => {
        if (fills().get(by) === fill) fills().delete(by);
      });
    },
    clear: (by) => void fills().delete(by),
    get fillers() {
      return inOrder().map(([by]) => by);
    },
    draw(view) {
      const drawn = inOrder().map(([by, fill]) =>
        fill.draw(view, (value) => ({ slot: name, by, value })),
      );
      return drawn.length > 0 ? layer<SlotPress>({ name: `slot ${name}` }, drawn) : undefined;
    },
    drawBy(by, view) {
      const fill = fills().get(by);
      const drawn = fill?.draw(view, (value) => ({ slot: name, by, value }));
      return drawn !== undefined && !empty(drawn)
        ? layer<SlotPress>({ name: `slot ${name} by ${by}` }, drawn)
        : undefined;
    },
    answer(pressed, view) {
      if (!isSlotPress(pressed) || pressed.slot !== name) return false;
      fills().get(pressed.by)?.answer?.(pressed.value, view);
      return true;
    },
  };
}
