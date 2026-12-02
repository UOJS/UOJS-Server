/**
 * The Underworld's puzzles as rules alone, for the "underworld" system
 * (index.ts) and its tests: the Maze of Death's safe path, the puzzle
 * board beyond it, the Puzzle Room's circuit and its five cylinders, and the
 * Experimental Room's gem. Nothing here touches the world.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

// ---- the Maze of Death ------------------------------------------------------------------

/** The two halves of the maze. */
export const MAZE_BOUNDS = [
  [1057, 1028, 16, 40],
  [1057, 990, 16, 38],
] as const;
/** Where its traps lie: everywhere in here but the path. */
export const TRAP_BOUNDS = [1057, 990, 7, 71] as const;
/** Its mouth, where those it kills are put. */
export const MAZE_ENTRANCE = [1057, 1062, 7, 5] as const;
/** The one safe way through, tile by tile. */
export const MAZE_PATH: readonly (readonly [number, number])[] = [
  [1062, 1060],
  [1062, 1059],
  [1062, 1058],
  [1061, 1058],
  [1060, 1058],
  [1060, 1057],
  [1059, 1057],
  [1059, 1056],
  [1059, 1055],
  [1060, 1055],
  [1060, 1054],
  [1060, 1053],
  [1059, 1053],
  [1059, 1052],
  [1059, 1051],
  [1059, 1050],
  [1058, 1050],
  [1058, 1049],
  [1057, 1049],
  [1057, 1048],
  [1057, 1047],
  [1057, 1046],
  [1058, 1047],
  [1059, 1047],
  [1059, 1046],
  [1059, 1045],
  [1059, 1044],
  [1060, 1044],
  [1061, 1044],
  [1061, 1043],
  [1060, 1042],
  [1059, 1042],
  [1058, 1042],
  [1057, 1042],
  [1061, 1042],
  [1061, 1041],
  [1062, 1042],
  [1062, 1041],
  [1062, 1040],
  [1063, 1040],
  [1063, 1041],
  [1063, 1039],
  [1062, 1039],
  [1062, 1038],
  [1061, 1038],
  [1061, 1037],
  [1060, 1037],
  [1059, 1037],
  [1058, 1037],
  [1057, 1037],
  [1057, 1036],
  [1057, 1035],
  [1058, 1035],
  [1059, 1035],
  [1057, 1034],
  [1057, 1033],
  [1057, 1032],
  [1058, 1032],
  [1059, 1032],
  [1060, 1032],
  [1060, 1031],
  [1060, 1030],
  [1060, 1029],
  [1061, 1029],
  [1061, 1028],
  [1061, 1027],
  [1062, 1027],
  [1063, 1027],
  [1064, 1027],
  [1061, 1026],
  [1062, 1026],
  [1063, 1026],
  [1064, 1026],
  [1061, 1025],
  [1061, 1024],
  [1061, 1023],
  [1061, 1022],
  [1060, 1026],
  [1059, 1026],
  [1058, 1026],
  [1058, 1025],
  [1058, 1024],
  [1058, 1023],
  [1058, 1022],
  [1058, 1021],
  [1057, 1021],
  [1057, 1020],
  [1057, 1019],
  [1057, 1018],
  [1058, 1018],
  [1059, 1018],
  [1060, 1018],
  [1061, 1018],
  [1061, 1017],
  [1061, 1016],
  [1061, 1015],
  [1061, 1014],
  [1061, 1013],
  [1061, 1012],
  [1061, 1011],
  [1061, 1010],
  [1060, 1010],
  [1059, 1010],
  [1059, 1009],
  [1059, 1008],
  [1059, 1007],
  [1059, 1006],
  [1059, 1005],
  [1059, 1004],
  [1058, 1004],
  [1057, 1004],
  [1057, 1003],
  [1057, 1002],
  [1057, 1001],
  [1057, 1000],
  [1057, 999],
  [1058, 999],
  [1059, 999],
  [1060, 999],
  [1061, 999],
  [1062, 999],
  [1063, 999],
  [1063, 998],
  [1063, 997],
  [1063, 996],
  [1063, 995],
  [1063, 994],
  [1062, 994],
  [1061, 994],
  [1061, 993],
  [1061, 992],
  [1061, 991],
  [1061, 990],
];
const PATH_SET = new Set(MAZE_PATH.map(([x, y]) => `${x} ${y}`));
const within = (rect: readonly [number, number, number, number], x: number, y: number): boolean =>
  x >= rect[0] && x < rect[0] + rect[2] && y >= rect[1] && y < rect[1] + rect[3];
export const inMaze = (x: number, y: number): boolean => MAZE_BOUNDS.some((r) => within(r, x, y));
export const onPath = (x: number, y: number): boolean => PATH_SET.has(`${x} ${y}`);
/** Whether a tile springs a trap: in the trapped ground and off the path. */
export const isTrapped = (x: number, y: number): boolean =>
  within(TRAP_BOUNDS, x, y) && !onPath(x, y);
/** Which ways from a tile the path goes on: north, east, south, west. */
export function compassFrom(
  x: number,
  y: number,
): { n: boolean; e: boolean; s: boolean; w: boolean } {
  return {
    n: onPath(x, y - 1),
    e: onPath(x + 1, y),
    s: onPath(x, y + 1),
    w: onPath(x - 1, y),
  };
}

// ---- the maze's puzzle board -------------------------------------------------------------

export type Colour = 'red' | 'blue' | 'green';
/** A row of the board: a colour and how many crystals (four is a bar), or nothing. */
export type Piece = { colour: Colour; count: 1 | 2 | 3 | 4 } | null;
export type Board = readonly [Piece, Piece, Piece, Piece];

const P = (colour: Colour, count: 1 | 2 | 3 | 4): Piece => ({ colour, count });
const R = (n: 1 | 2 | 3 | 4) => P('red', n);
const B = (n: 1 | 2 | 3 | 4) => P('blue', n);
const G = (n: 1 | 2 | 3 | 4) => P('green', n);
const _ = null;

/** The sixteen puzzles: what the board must come to, how it starts, and the moves allowed. */
export const MAZE_PUZZLES: readonly { goal: Board; start: Board; moves: number }[] = [
  { goal: [R(1), B(1), R(1), G(1)], start: [R(1), R(1), R(1), R(1)], moves: 6 },
  { goal: [G(2), R(4), _, B(3)], start: [B(4), R(2), R(4), B(1)], moves: 6 },
  { goal: [_, _, R(4), R(3)], start: [G(4), B(2), R(3), R(4)], moves: 4 },
  { goal: [B(2), _, G(2), G(2)], start: [R(1), G(2), B(3), R(4)], moves: 7 },
  { goal: [B(1), G(1), G(2), R(4)], start: [G(1), R(4), R(2), G(1)], moves: 7 },
  { goal: [G(2), B(4), R(1), B(1)], start: [R(4), G(4), R(4), B(4)], moves: 8 },
  { goal: [G(1), R(1), B(2), G(4)], start: [R(4), G(2), G(2), R(4)], moves: 5 },
  { goal: [B(2), _, B(3), _], start: [G(4), B(1), B(3), R(1)], moves: 4 },
  { goal: [G(1), G(4), R(2), R(1)], start: [G(4), _, G(3), G(1)], moves: 7 },
  { goal: [B(1), G(2), _, G(3)], start: [R(4), R(4), R(4), R(4)], moves: 6 },
  { goal: [B(1), R(1), R(3), _], start: [R(1), _, B(2), R(4)], moves: 6 },
  { goal: [G(1), _, G(3), G(2)], start: [R(2), G(2), R(2), B(2)], moves: 5 },
  { goal: [R(3), _, _, R(3)], start: [G(3), B(4), G(3), R(4)], moves: 6 },
  { goal: [_, B(3), G(1), B(2)], start: [R(1), G(4), G(4), R(1)], moves: 7 },
  { goal: [B(3), _, B(3), _], start: [G(3), G(4), B(4), G(1)], moves: 6 },
  { goal: [R(1), B(2), R(2), G(1)], start: [B(3), G(2), B(1), R(2)], moves: 6 },
];

/** The two colours a piece is not, in order. */
const others = (colour: Colour): [Colour, Colour] =>
  colour === 'red' ? ['blue', 'green'] : colour === 'blue' ? ['green', 'red'] : ['red', 'blue'];
/** Two pieces of a size joined: the same colour stays, two colours make the third. */
const mixed = (a: Colour, b: Colour): Colour =>
  a === b ? a : (['red', 'blue', 'green'] as const).find((c) => c !== a && c !== b)!;

/**
 * Moves a row's crystals up (`up`, to the row above, the top to the bottom)
 * or down onto the next. Into an empty row an even piece splits into halves
 * of the other two colours, one left behind, and an odd one will not go.
 * Up, they join: a piece of another size adds its crystals to the other's
 * (in that one's colour), one of the same size mixes into the colour the two
 * make and doubles; more than four between them, the two change places.
 * Down, they wear each other away: what is left is the difference, in the
 * colour of the one moved onto, and two alike leave nothing. A board that
 * does not change is no move. Returns the board after, or nothing.
 */
export function movePiece(board: Board, row: number, up: boolean): Board | undefined {
  const moving = board[row];
  if (!moving) return undefined;
  const to = up ? (row + 3) % 4 : (row + 1) % 4;
  const onto = board[to];
  const next = [...board] as Piece[];
  if (!onto) {
    if (moving.count % 2 === 1) return undefined;
    const half = (moving.count / 2) as 1 | 2;
    const [first, second] = others(moving.colour);
    next[to] = P(first, half);
    next[row] = P(second, half);
    return next as unknown as Board;
  }
  if (up) {
    const sum = moving.count + onto.count;
    if (sum > 4) {
      next[to] = moving;
      next[row] = onto;
    } else if (moving.count !== onto.count) {
      next[to] = P(onto.colour, sum as 1 | 2 | 3 | 4);
      next[row] = null;
    } else {
      next[to] = P(mixed(moving.colour, onto.colour), sum as 1 | 2 | 3 | 4);
      next[row] = null;
    }
  } else {
    const left = Math.abs(moving.count - onto.count);
    next[to] = left === 0 ? null : P(onto.colour, left as 1 | 2 | 3);
    next[row] = null;
  }
  return next as unknown as Board;
}
const same = (a: Piece, b: Piece): boolean =>
  a === b || (a !== null && b !== null && a.colour === b.colour && a.count === b.count);
/** How many rows are as they should be. */
export const rowsRight = (board: Board, goal: Board): number =>
  board.filter((piece, i) => same(piece, goal[i]!)).length;
export const solved = (board: Board, goal: Board): boolean => rowsRight(board, goal) === 4;

// ---- the Puzzle Room's circuit ---------------------------------------------------------------

export const CIRCUIT_SIDE = 6;
const CELLS = CIRCUIT_SIDE * CIRCUIT_SIDE;
/**
 * A circuit through a six by six grid from its first cell (top left) to its
 * last (bottom right), cell by cell, never crossing itself: a random walk
 * that keeps on until it gets there, begun again if it walls itself in.
 */
export function randomCircuit(random: () => number = Math.random): number[] {
  for (;;) {
    const path = [0];
    const seen = new Set(path);
    while (path[path.length - 1] !== CELLS - 1) {
      const at = path[path.length - 1]!;
      const x = at % CIRCUIT_SIDE;
      const steps = [
        x > 0 ? at - 1 : -1,
        x < CIRCUIT_SIDE - 1 ? at + 1 : -1,
        at - CIRCUIT_SIDE,
        at + CIRCUIT_SIDE,
      ].filter((n) => n >= 0 && n < CELLS && !seen.has(n));
      if (steps.length === 0) break;
      const next = steps[Math.floor(random() * steps.length)]!;
      path.push(next);
      seen.add(next);
    }
    if (path[path.length - 1] === CELLS - 1) return path;
  }
}
/** The cell a direction leads to from one (north, east, south, west), or nothing off the grid. */
export function stepCircuit(at: number, way: 'n' | 'e' | 's' | 'w'): number | undefined {
  const x = at % CIRCUIT_SIDE;
  if (way === 'n') return at >= CIRCUIT_SIDE ? at - CIRCUIT_SIDE : undefined;
  if (way === 's') return at + CIRCUIT_SIDE < CELLS ? at + CIRCUIT_SIDE : undefined;
  if (way === 'w') return x > 0 ? at - 1 : undefined;
  return x < CIRCUIT_SIDE - 1 ? at + 1 : undefined;
}

// ---- the five cylinders -----------------------------------------------------------------------

/** How a guess at the five cylinders stands: in the right place, and right but elsewhere. */
export function scoreGuess(
  solution: readonly number[],
  guess: readonly number[],
): { placed: number; misplaced: number } {
  let placed = 0;
  const left: number[] = [];
  const asked: number[] = [];
  solution.forEach((one, i) => {
    if (guess[i] === one) placed++;
    else {
      left.push(one);
      asked.push(guess[i]!);
    }
  });
  let misplaced = 0;
  for (const one of asked) {
    const at = left.indexOf(one);
    if (at >= 0) {
      misplaced++;
      left.splice(at, 1);
    }
  }
  return { placed, misplaced };
}

// ---- the Experimental Room's gem --------------------------------------------------------------

export const HUES = {
  neutral: 0x356,
  red: 0x26,
  white: 0x481,
  blue: 0x4,
  pink: 0x4b2,
  orange: 0x30,
  lightGreen: 0x3d,
  darkGreen: 0x557,
  brown: 0x747,
} as const;
const H = HUES;
/** A state's worse one: pink to red, white to blue, orange to brown, light green to dark green. */
export const EXTREME: Readonly<Record<number, number>> = {
  [H.pink]: H.red,
  [H.white]: H.blue,
  [H.orange]: H.brown,
  [H.lightGreen]: H.darkGreen,
};
export const isExtreme = (hue: number): boolean => Object.values(EXTREME).includes(hue);
/** The colours a gem may turn in each room. */
export const ROOM_HUES: readonly (readonly number[])[] = [
  [H.white, H.pink, H.red, H.blue],
  [H.pink, H.blue, H.red, H.orange, H.lightGreen, H.white],
  [H.blue, H.pink, H.darkGreen, H.orange, H.brown, H.lightGreen, H.red, H.white],
];
/** Each room's floor: where each colour is, as [x, y, width, height]. */
export const ROOM_FLOORS: readonly (readonly (readonly [
  number,
  number,
  number,
  number,
  number,
])[])[] = [
  [
    [977, 1104, 5, 5, H.white],
    [987, 1104, 5, 5, H.pink],
    [977, 1109, 5, 5, H.red],
    [987, 1109, 5, 5, H.blue],
  ],
  [
    [977, 1092, 6, 3, H.white],
    [986, 1092, 6, 3, H.red],
    [977, 1095, 6, 3, H.blue],
    [986, 1095, 6, 3, H.lightGreen],
    [977, 1098, 6, 3, H.orange],
    [986, 1098, 6, 3, H.pink],
  ],
  [
    [977, 1074, 3, 5, H.red],
    [980, 1074, 3, 5, H.white],
    [986, 1074, 3, 5, H.brown],
    [989, 1074, 3, 5, H.lightGreen],
    [977, 1079, 3, 5, H.darkGreen],
    [980, 1079, 3, 5, H.orange],
    [986, 1079, 3, 5, H.blue],
    [989, 1079, 3, 5, H.pink],
  ],
];
/** The three rooms, as [x, y, width, height]. */
export const ROOMS: readonly (readonly [number, number, number, number])[] = [
  [977, 1104, 15, 10],
  [977, 1092, 15, 9],
  [977, 1074, 15, 10],
];
/** How many colours must be put right in each room: anywhere between these. */
export const ROOM_TASKS: readonly (readonly [number, number])[] = [
  [5, 8],
  [10, 15],
  [15, 25],
];
export const roomAt = (x: number, y: number): number => ROOMS.findIndex((r) => within(r, x, y));
export function floorHueAt(room: number, x: number, y: number): number | undefined {
  return ROOM_FLOORS[room]?.find(([fx, fy, w, h]) => within([fx, fy, w, h], x, y))?.[4];
}

/**
 * Where a gem of a colour must be taken to come right: the colour it comes
 * to by standing on a floor, or nothing for the wrong floor. A mild state is
 * put right on either of its opposite's floors (white on pink or red, pink
 * on white or blue, orange on either green, light green on orange or
 * brown); a worse one only on its opposite's worse floor, and on the mild
 * one it comes back to its own mild state first.
 */
export function revertedBy(gem: number, floor: number | undefined): number | undefined {
  if (floor === undefined) return undefined;
  switch (gem) {
    case H.white:
      return floor === H.pink || floor === H.red ? H.neutral : undefined;
    case H.pink:
      return floor === H.white || floor === H.blue ? H.neutral : undefined;
    case H.orange:
      return floor === H.lightGreen || floor === H.darkGreen ? H.neutral : undefined;
    case H.lightGreen:
      return floor === H.orange || floor === H.brown ? H.neutral : undefined;
    case H.red:
      return floor === H.white ? H.pink : floor === H.blue ? H.neutral : undefined;
    case H.blue:
      return floor === H.pink ? H.white : floor === H.red ? H.neutral : undefined;
    case H.darkGreen:
      return floor === H.orange ? H.lightGreen : floor === H.brown ? H.neutral : undefined;
    case H.brown:
      return floor === H.lightGreen ? H.orange : floor === H.darkGreen ? H.neutral : undefined;
  }
  return undefined;
}
