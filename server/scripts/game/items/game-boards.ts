import { item, system, type Being, type Thing } from '@uojs/server/scripting';

/**
 * Game boards (the chessboard, the checker board and backgammon), in every
 * era: a board opens as the client's own board window,
 * its pieces set out on it, and the pieces are moved about on it by hand. A
 * piece stays with its board: it may be lifted only from its board, put down
 * only on it, never on the ground, on someone or in a pack; and it weighs
 * nothing. Put down, it clicks (sound 0x127).
 *
 * The board's menu has Reset Board for whoever may: staff; the one who
 * carries it; or, where it lies within a pace, the owner of the house it is
 * in. A chessboard and a checker board look alike (graphic 0xFA6), and are
 * known by what they were made as; backgammon has its own look.
 */

const CHESS_GRAPHIC = 0x0fa6;
const BACKGAMMON = [0x0e1c, 0x0fad];
const CLICK = 0x127;
const RESET = 3006162; // Reset Board
const WHITE_CHECKER = 0x3584,
  BLACK_CHECKER = 0x358b;
const WHITE = {
  bishop: 0x3585,
  rook: 0x3586,
  king: 0x3587,
  knight: 0x3588,
  pawn: 0x3589,
  queen: 0x358a,
} as const;
const BLACK = {
  bishop: 0x358c,
  rook: 0x358d,
  king: 0x358e,
  knight: 0x358f,
  pawn: 0x3590,
  queen: 0x3591,
} as const;
const PIECES = new Set([
  WHITE_CHECKER,
  BLACK_CHECKER,
  ...Object.values(WHITE),
  ...Object.values(BLACK),
]);

type Layout = readonly (readonly [graphic: number, x: number, y: number])[];

/** Where each piece starts. */
const LAYOUTS: Readonly<Record<string, Layout>> = {
  chessboard: [
    ...Array.from({ length: 8 }, (_, i) => [BLACK.pawn, 67, 25 * i + 17] as const),
    ...Array.from({ length: 8 }, (_, i) => [WHITE.pawn, 192, 25 * i + 17] as const),
    [BLACK.rook, 42, 5],
    [BLACK.rook, 42, 180],
    [WHITE.rook, 216, 5],
    [WHITE.rook, 216, 180],
    [BLACK.knight, 42, 30],
    [BLACK.knight, 42, 155],
    [WHITE.knight, 216, 30],
    [WHITE.knight, 216, 155],
    [BLACK.bishop, 42, 55],
    [BLACK.bishop, 42, 130],
    [WHITE.bishop, 216, 55],
    [WHITE.bishop, 216, 130],
    [BLACK.queen, 42, 105],
    [WHITE.queen, 216, 105],
    [BLACK.king, 42, 80],
    [WHITE.king, 216, 80],
  ],
  checkerboard: Array.from(
    { length: 4 },
    (_, i) =>
      [
        [WHITE_CHECKER, 50 * i + 45, 25],
        [WHITE_CHECKER, 50 * i + 70, 50],
        [WHITE_CHECKER, 50 * i + 45, 75],
        [BLACK_CHECKER, 50 * i + 70, 150],
        [BLACK_CHECKER, 50 * i + 45, 175],
        [BLACK_CHECKER, 50 * i + 70, 200],
      ] as const,
  ).flat(),
  backgammon: [
    ...Array.from(
      { length: 5 },
      (_, i) =>
        [
          [WHITE_CHECKER, 42, 17 * i + 6],
          [BLACK_CHECKER, 42, 17 * i + 119],
          [BLACK_CHECKER, 142, 17 * i + 6],
          [WHITE_CHECKER, 142, 17 * i + 119],
        ] as const,
    ).flat(),
    ...Array.from(
      { length: 3 },
      (_, i) =>
        [
          [BLACK_CHECKER, 108, 17 * i + 6],
          [WHITE_CHECKER, 108, 17 * i + 153],
        ] as const,
    ).flat(),
    ...Array.from(
      { length: 2 },
      (_, i) =>
        [
          [WHITE_CHECKER, 223, 17 * i + 6],
          [BLACK_CHECKER, 223, 17 * i + 170],
        ] as const,
    ).flat(),
  ],
};

/** Which game a board is: by what it was made as, and backgammon by its look. */
function gameOf(board: Thing): keyof typeof LAYOUTS | undefined {
  if (board.kind === 'chessboard' || board.kind === 'checkerboard') return board.kind;
  return BACKGAMMON.includes(board.graphic) ? 'backgammon' : undefined;
}

/** Takes every piece off a board and sets them out afresh. */
function setOut(board: Thing): void {
  const game = gameOf(board);
  if (!game) return;
  for (const thing of board.contents()) thing.remove();
  for (const [graphic, x, y] of LAYOUTS[game]!) {
    const piece = board.add(graphic);
    if (!piece) continue;
    piece.putIn(board, { x, y });
    piece.set('board', board.serial);
    piece.set('weight', 0);
  }
  board.set('setOut', true);
}

/** The board a piece belongs to, if it is a piece. */
const boardOf = (piece: Thing): number | undefined =>
  PIECES.has(piece.graphic) && typeof piece.data['board'] === 'number'
    ? (piece.data['board'] as number)
    : undefined;

function open(board: Thing, by: Being): void {
  if (board.data['setOut'] !== true) setOut(board);
  by.lookIn(board);
}

/** Whether someone may set a board out afresh. */
function mayReset(by: Being, board: Thing): boolean {
  if (by.isStaff) return true;
  if (by.dead) return false;
  if (by.pack && board.isWithin(by.pack)) return true;
  if (board.holder && !board.holder.is(by)) return false;
  if (!board.spot || board.map !== by.map || by.distanceTo(board.spot) > 1) return false;
  const house = by.engine.houseAt({ map: board.map ?? 0, ...board.spot });
  return (
    house !== undefined &&
    (by.engine
      .service<{ owns(by: Being, house: number): boolean }>('houses')
      ?.owns(by, house.serial) ??
      false)
  );
}

const games = system(
  'game-boards',
  ({ forbid, provide, engine }) => {
    // A piece is lifted only from its own board...
    forbid('lift', (_by, thing) => {
      const board = boardOf(thing);
      return board !== undefined && thing.container?.serial !== board ? true : undefined;
    });
    // ...put down only on it...
    forbid('put', (_by, { thing, into }) => {
      const board = boardOf(thing);
      if (board === undefined) return undefined;
      return 'graphic' in into && into.serial === board ? undefined : true;
    });
    // ...and never on the ground.
    forbid('drop', (_by, thing) => (boardOf(thing) !== undefined ? true : undefined));

    provide('game-boards', {
      open,
      setOut,
      /** A board's menu: Reset Board, for whoever may. */
      thingMenu(viewer: Being, thing: Thing): { cliloc: number; range: number; run: () => void }[] {
        if (!gameOf(thing) || !mayReset(viewer, thing)) return [];
        return [
          {
            cliloc: RESET,
            range: viewer.isStaff ? 18 : 1,
            run: () => mayReset(viewer, thing) && setOut(thing),
          },
        ];
      },
      /** A piece has been put down on its board: it clicks. */
      clicked(piece: Thing): void {
        const board = piece.container;
        const holder = board?.holder;
        const at = holder
          ? { map: holder.map, x: holder.x, y: holder.y, z: holder.z }
          : board?.spot
            ? { ...board.spot, map: board.map ?? 0 }
            : undefined;
        if (at) engine.soundAt(at, CLICK);
      },
    });
  },
  {
    about:
      'Chess, checkers and backgammon: boards set out with their pieces, which stay on their boards.',
    // A piece put anywhere but its board is refused in the board's words, before a container's own rule speaks.
    before: ['account-vaults', 'battle-chickens', 'cannons', 'decoration'],
  },
);

const onReceive = (board: Thing, given: Thing): boolean | void => {
  // A piece of its own goes in as anything does; once it is down, it clicks.
  if (boardOf(given) === board.serial)
    board.engine.later(
      0,
      () =>
        given.exists &&
        board.engine.service<{ clicked(piece: Thing): void }>('game-boards')?.clicked(given),
    );
};

// Any board of the look that was not made as a checker board is a chessboard: chess is the board's default.
const chessboard = item('chessboard', {
  name: 'a chessboard',
  graphic: CHESS_GRAPHIC,
  everyOne: true,
  onCreate: setOut,
  onUse: open,
  onReceive,
});
const checkerboard = item('checkerboard', {
  name: 'a checker board',
  graphic: CHESS_GRAPHIC,
  onCreate: setOut,
  onUse: open,
  onReceive,
});
const backgammon = item('backgammon', {
  graphic: BACKGAMMON[0]!,
  alsoGraphics: BACKGAMMON.slice(1),
  everyOne: true,
  onUse: open,
  onReceive,
});

export default [games, chessboard, checkerboard, backgammon];
