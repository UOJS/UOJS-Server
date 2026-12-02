import type { Sheet } from './sheet.ts';

/**
 * The circuit puzzle: a path through a square grid of cells from its first
 * (top left) to its last (bottom right), stepped one cell at a time with
 * four direction buttons. The trap training kit's Trap Disarm Mechanism,
 * the Underworld's generator panel and the Valley of One's Enclosure Locking
 * Mechanism are each one: their rules here (`stepCell`, `judgeStep`), their
 * boards and buttons drawn on their sheets as the game places them
 * (`drawCircuit`, `circuitPad`).
 */

/** A way to step. */
export type CircuitWay = 'up' | 'right' | 'down' | 'left';

/** The cell a way leads to from one on a grid `side` cells across, or nothing off its edge. */
export function stepCell(at: number, way: CircuitWay, side: number): number | undefined {
  const cells = side * side;
  const x = at % side;
  if (way === 'up') return at >= side ? at - side : undefined;
  if (way === 'down') return at + side < cells ? at + side : undefined;
  if (way === 'left') return x > 0 ? at - 1 : undefined;
  return x < side - 1 ? at + 1 : undefined;
}

/**
 * What a step comes to: `off` the grid (or onto a cell stepped already,
 * where that is not wrong), `on` the path, `done` (its last cell reached),
 * or `wrong`.
 */
export type CircuitStep =
  { result: 'off' } | { result: 'on' | 'done'; cell: number } | { result: 'wrong'; cell: number };

/**
 * Judges a step from the last cell stepped. `path` is the way through, from
 * its first cell; `stepped` the cells stepped so far, from the first.
 * `revisit`: a step back onto a cell stepped is `off` (the generator's and
 * the lock's), or `wrong` (the trap's, the default). `lastFromPath`: the last
 * cell may be stepped onto from any cell of the path (the generator's).
 */
export function judgeStep(
  state: { path: readonly number[]; stepped: readonly number[] },
  way: CircuitWay,
  side: number,
  options: { revisit?: 'off' | 'wrong'; lastFromPath?: boolean } = {},
): CircuitStep {
  const current = state.stepped[state.stepped.length - 1] ?? 0;
  const cell = stepCell(current, way, side);
  if (cell === undefined) return { result: 'off' };
  if (options.revisit === 'off' && state.stepped.includes(cell)) return { result: 'off' };
  const last = side * side - 1;
  const next = state.path[state.stepped.length];
  const right =
    cell === next ||
    (options.lastFromPath === true && cell === last && state.path.includes(current));
  if (!right) return { result: 'wrong', cell };
  return { result: cell === last ? 'done' : 'on', cell };
}

/** How each puzzle's board is drawn: its cells' pictures, the marks on them, and the lines between. */
const BOARDS = {
  /** The trap training kit's: lit cells 0x868, the last 0x9A8, with lines between, and the cursor 0x13A8. */
  trap: { cell: 0x25f8, lit: 0x868, last: 0x9a8, cursor: 0x13a8, hint: 2361, lines: true },
  /** The Underworld's generator: as the trap's, without the lines. */
  generator: { cell: 0x25f8, lit: 0x868, last: 0x9a8, cursor: 0x13a8, hint: 2361, lines: false },
  /** The Valley of One's lock: lit cells 2152 over 9720, the cursor 5032. */
  lock: { cell: 9720, lit: 2152, last: undefined, cursor: 5032, hint: 2361, lines: false },
} as const;

/**
 * Draws a board on a sheet: each cell from `x`, `y`, 40 apart, lit where it
 * has been stepped (the last cell as its own picture, where the look has
 * one), the cursor on the last stepped, and the next cell of the path
 * marked where `hint`.
 */
export function drawCircuit<T>(
  sheet: Sheet<T>,
  options: {
    look: keyof typeof BOARDS;
    side: number;
    x: number;
    y: number;
    stepped: readonly number[];
    /** The cell to mark as the next (a lock picked, a circuit deciphered). */
    hint?: number;
  },
): Sheet<T> {
  const look = BOARDS[options.look];
  const { side } = options;
  const cells = side * side;
  const current = options.stepped[options.stepped.length - 1];
  for (let i = 0; i < cells; i++) {
    const row = Math.floor(i / side);
    const column = i % side;
    const x = options.x + column * 40;
    const y = options.y + row * 40;
    const picture =
      look.last !== undefined && i === cells - 1
        ? look.last
        : options.stepped.includes(i)
          ? look.lit
          : look.cell;
    sheet.picture(x, y, picture);
    if (look.lines && row + 1 < side) sheet.picture(x + 10, y + 27, 0x13f9);
    if (look.lines && column + 1 < side) sheet.picture(x + 18, y + 12, 0x13fd);
    if (i === current) sheet.picture(x + 8, y + 8, look.cursor);
    if (options.hint !== undefined && i === options.hint) sheet.picture(x + 8, y + 8, look.hint);
  }
  return sheet;
}

/** Where each puzzle's four buttons go from the left one's x and the top one's y. */
const PADS = {
  /** The trap's and the generator's. */
  trap: { up: [40, 0], right: [65, 37], down: [40, 58], left: [0, 37] },
  /** The lock's. */
  lock: { up: [40, 0], right: [65, 36], down: [40, 60], left: [0, 36] },
} as const;

/** The client's arrows, up and pressed, for each way. */
const ARROWS: Readonly<Record<CircuitWay, readonly [number, number]>> = {
  up: [10700, 10701],
  right: [10710, 10711],
  down: [10720, 10721],
  left: [10730, 10731],
};

/**
 * The four direction buttons, up, right, down and left in that order, each
 * standing for its way (or what `stands` makes of it), from `x` (the left
 * one's) and `y` (the top one's); `ids` keeps the numbers players' macros
 * press.
 */
export function circuitPad<T>(
  sheet: Sheet<T>,
  options: {
    look: keyof typeof PADS;
    x: number;
    y: number;
    stands: (way: CircuitWay) => T;
    ids?: Readonly<Record<CircuitWay, number>>;
  },
): Sheet<T> {
  const pad = PADS[options.look];
  for (const way of ['up', 'right', 'down', 'left'] as const) {
    const [dx, dy] = pad[way];
    const id = options.ids?.[way];
    sheet.button(
      options.x + dx,
      options.y + dy,
      options.stands(way),
      ARROWS[way],
      id !== undefined ? { id } : {},
    );
  }
  return sheet;
}
