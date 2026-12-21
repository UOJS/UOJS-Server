import {
  client,
  system,
  type Being,
  type Creature,
  type Spot,
  type Thing,
} from '@uojs/server/scripting';
import {
  Sheet,
  button,
  circuitPad,
  column,
  divider,
  drawCircuit,
  item,
  option,
  pictureButton,
  pictureWindow,
  previews,
  row,
  stoneConfirm,
  text,
  window,
  windowKind,
  type CircuitWay,
} from '../../_ui/index.ts';
import { buffIcons, hideBuffs } from '../../combat/_buff-icons.ts';
import type { MlQuests } from '../../quests/_ml-quests.ts';
import type { SacredQuest } from '../../quests/sacred-quest.ts';
import {
  CIRCUIT_SIDE,
  EXTREME,
  HUES,
  MAZE_ENTRANCE,
  MAZE_PUZZLES,
  ROOM_HUES,
  ROOM_TASKS,
  compassFrom,
  floorHueAt,
  inMaze,
  isExtreme,
  isTrapped,
  movePiece,
  randomCircuit,
  revertedBy,
  roomAt,
  rowsRight,
  scoreGuess,
  solved,
  stepCircuit,
  type Board,
} from './_data.ts';
import { EXPERIMENTAL_PRIZES, MAZE_LIFESPAN } from './items.ts';

/**
 * The Underworld's secrets and puzzles, from Stygian Abyss on, as the
 * expansion's publish brought them (things in game/features/underworld/items.ts),
 * placed by staff with the rest of Ter Mur ("[underworld", or the panel):
 *
 * - The secret rooms of the Tripartite Key. Two walls stand covered in magic
 *   vines (the blue key's room off the south-west, the red key's off the
 *   north-west): one who comes near from outside notices something odd
 *   about them (1111665), and cannot get at the wall for the vines
 *   (1111659). An acid sac, which acid slugs carry, thrown on the vines
 *   burns them away (1111662) and leaves a secret wall that slides aside to
 *   a touch for five seconds; fifteen seconds later the vines grow back
 *   (1111663). From inside the wall slides aside for fifteen seconds. A
 *   sac thrown at anything else is wasted (1111657). Two more secret walls
 *   (the shadow wall and the dungeon wall of the stairs east of Garamon)
 *   slide aside to anyone for five seconds. Each room's switch stirs its
 *   globe of Sosaria (1042901).
 * - The Tripartite Key: in each room lies a key fragment, blue and red, of
 *   which a seeker takes a copy (one at a time); Tyball's Shadow, in the
 *   Shrine beyond the void, gives one of those with a right to its body the
 *   yellow one. Each lasts six hours (1072515 as it goes). With all three in
 *   the pack, using one joins them into the Tripartite Key (1111649), which
 *   used lets its bearer past the stone guardians into the Abyss, as the
 *   Sacred Quest does (game/quests/sacred-quest.ts), and is gone.
 * - Quest hints: Elder Dugan's lost company's remains (1094954), the smell of
 *   Flint's barley (1094963) and his logbook where it lies (1094974), told
 *   to one on that quest who comes within eight (five) tiles, once in three
 *   minutes. Flint's four barrels of barley and his logbook lie where the
 *   Underworld's spawn file keeps them, each back five to ten minutes after
 *   it is taken. Six goblin floor traps, nobody's, lie hidden in the passage
 *   north of the undead room (game/quests/sa-quests.ts takes them apart for their
 *   components), each laid again ten minutes after it is gone.
 * - The Maze of Death: entering it holds one two seconds (1113580, 1113581).
 *   Off its one safe path a trap springs at every step, 75 to 150 of fire,
 *   a blade, lightning, or poison with a deadly poisoning, by chance
 *   (1010524, 1010525, 1010526, 1010523); one who dies in it is put back at
 *   its mouth three seconds later, with their corpse. No magic carries in or
 *   out (game/magic/magic.ts). The golden compass at its mouth lends a copy of itself
 *   for half an hour (1113584, one at a time): carried in the maze, it shows
 *   which ways the path goes on from where one stands (its window, kept up
 *   to date with every step), and tells of the end (1113585). The rolled
 *   map beside it shows the Underworld. Beyond the maze a puzzle box gives a
 *   puzzle board, once a day (1113413, kept across a restart), lasting half
 *   an hour: four rows of crystals, each moved up or down onto the next, in
 *   so many moves, to match the pattern shown (a Lockpicker of 100 sees how
 *   many rows are right). Solved (1113579), it gives one of its prizes: 30
 *   void essence, silver serpent venom or toxic venom sacs, a scouring
 *   toxin, a moulding board, a dough bowl, a horned totem pole, a pillow or a
 *   statue pedestal.
 * - Navrey Night-Eyes' lair: three stone ruins, each made hot by a touch
 *   (within three tiles) for three, six or nine seconds by turns that move on
 *   once a day. All three hot at once bring the roof down about Navrey for
 *   thirty seconds (100 to 150 to her and whoever stands beside her each
 *   quarter second, and she cannot move), and the ruins cool for five
 *   minutes. Slain, the ruins go cold and she comes back ten minutes later.
 *   She webs those about her now and then (game/creatures/_stygian-creatures.ts): a web
 *   holds whoever it falls on, and whoever steps on it, ten seconds (1113247,
 *   1113248), unless an acid popper burns it away first. One on "Green with
 *   Envy" with a right to her body is given one of her eyes (1095155). The
 *   world's spawn point for her is left out: the lair keeps her.
 * - The Puzzle Room (Sir Wilber's): the magic key, taken after a word of
 *   warning (1113390, 1113391; 1113389), opens its teleporter (1113393) for
 *   half an hour; a puzzle box without it puts one out of the room. The
 *   west and east boxes give a circuit board (1113379, ten minutes): from the
 *   grid's first cell to its last, one step at a time; a wrong step shocks
 *   (1114443) and begins the circuit again. Solved (1113382), a copper key,
 *   then a gold one. The north box, with the gold key, gives five cylinders
 *   to guess, as Khaldun's puzzle chests have them; solved, an experimental
 *   gem, and the magic key goes. When the magic key goes, whoever is in the
 *   room is put out of it, and their boards and keys go too.
 * - The Experimental Room (Sir Wilber's second): its gem, used at the door
 *   (1113407, 1113391), comes alive for half an hour (1113405): its doors let
 *   its bearer through room by room (1113410, 1113411). The gem turns a
 *   colour every few seconds; standing on the floor of the colour that puts
 *   it right in time brings it back (a worse colour first to its milder one),
 *   else it turns worse (1113401), and worse still expels its bearer
 *   (1113400) to start again. So many put right opens the next room
 *   (1113402) and at the last (1113403) the chest beyond, where the gem is
 *   given up for a prize: a stalagmite or flowstone, a canvasless easel,
 *   hanging armour, a plucked chicken, a tapestry or a banner. A day before
 *   its owner may try again (1113413, kept across a restart). Pets, and
 *   anyone without a gem, are put out of the rooms (1113472).
 *
 * Told: underworld.key (the Tripartite Key joined or used), .maze (a puzzle
 * board solved), .navrey (the ruins' rain, or Navrey slain), .puzzle (a
 * Puzzle Room board solved), .gem (an experimental gem's last room reached).
 */

const MAP = 5;
const at = (x: number, y: number, z: number): Required<Spot> => ({ map: MAP, x, y, z });
const roll = (min: number, max: number): number =>
  min + Math.floor(Math.random() * (max - min + 1));
const oneOf = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
const here = (who: Being): Required<Spot> => ({ map: who.map, x: who.x, y: who.y, z: who.z });
const inRect = (r: readonly [number, number, number, number], x: number, y: number): boolean =>
  x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3];
const randomIn = (r: readonly [number, number, number, number]): { x: number; y: number } => ({
  x: roll(r[0], r[0] + r[2] - 1),
  y: roll(r[1], r[1] + r[3] - 1),
});

// ---- where everything is ---------------------------------------------------------------

/** The vine-covered walls: the wall, its look and colour; the vines are a tile east. */
const VINE_WALLS = [
  { spot: at(1064, 1184, -42), graphic: 0x03c9, hue: 744, opened: 0x03ca },
  { spot: at(1012, 1049, -32), graphic: 0x0242, hue: 0, opened: 0x0244 },
] as const;
/** The secret walls anyone may slide aside: the shadow wall, and the dungeon wall of the stairs below it. */
const SECRET_WALLS = [
  { spot: at(1136, 1166, -12), graphic: 0x363a, opened: 0x3619 },
  { spot: at(1140, 1165, -32), graphic: 0x0242, opened: 0x0244 },
] as const;
const SWITCHES = [at(1069, 1193, -36), at(1005, 1044, -21)] as const;
/** The globe of Sosaria the decoration sets in each room, which a switch stirs. */
const GLOBE = { graphic: 0x3660, hue: 1000 } as const;
const FRAGMENTS = [
  { kind: 'blue key fragment', copy: 'blue key', spot: at(1069, 1196, -42) },
  { kind: 'red key fragment', copy: 'red key', spot: at(1004, 1051, -30) },
] as const;
const KEY_COPIES = ['blue key', 'red key', 'yellow key'] as const;
const HINTS = [
  { spot: at(1038, 1182, -52), cliloc: 1094954, quest: 'missing', range: 8 },
  {
    spot: at(1044, 976, -30),
    cliloc: 1094974,
    quest: 'bibliophile',
    range: 5,
    near: 'flints logbook',
  },
  {
    spot: at(1043, 1003, -43),
    cliloc: 1094963,
    quest: 'thieves be afoot',
    range: 5,
    near: 'barrel of barley',
  },
  {
    spot: at(1048, 1027, -32),
    cliloc: 1094963,
    quest: 'thieves be afoot',
    range: 5,
    near: 'barrel of barley',
  },
] as const;
const HINT_EVERY = 180;
/** What the Underworld's spawn file keeps in place that is a thing, not a creature: by its kind there, and ours. */
const KEPT_THINGS: Readonly<Record<string, string>> = {
  barrelofbarley: 'barrel of barley',
  flintslogbook: 'flints logbook',
};
/** Where the passage north of the undead room runs, along which its goblin traps lie. */
const TRAP_PASSAGE: readonly (readonly [number, number, number])[] = [
  [1020, 1098, -42],
  [1019, 1090, -42],
  [1018, 1082, -42],
  [1017, 1074, -42],
  [1016, 1066, -42],
  [1015, 1058, -42],
];

const COMPASS_STAND = at(1070, 1055, -34);
const MAP_SPOT = at(1072, 1055, -36);
const PUZZLE_BOX = at(1068, 1026, -37);

const LAIR = at(1054, 861, -31);
const PILLARS = [at(1071, 847, 0), at(1039, 879, 0), at(1039, 850, 0)] as const;
const PILLAR_OFF = 0x456;
const PILLAR_HOT = [0x461, 0x462] as const;

const MAGIC_KEY_STAND = at(1109, 1150, -12);
const PUZZLE_BOOK = at(1109, 1153, -17);
const PUZZLE_ROOM = [1089, 1162, 16, 12] as const;
const PUZZLE_BOXES = [
  { spot: at(1090, 1171, 11), board: 'maze puzzle board', needs: 'magic key' },
  { spot: at(1104, 1171, 11), board: 'maze puzzle board', needs: 'magic key' },
  { spot: at(1097, 1163, 11), board: 'mastermind puzzle board', needs: 'gold puzzle key' },
] as const;
/** The way in over the locked doors, and the way out. */
const PUZZLE_WAYS = [
  { spot: at(1097, 1175, 0), to: at(1097, 1173, 1), keyed: true },
  { spot: at(1098, 1175, 0), to: at(1098, 1173, 1), keyed: true },
  { spot: at(1097, 1173, 1), to: at(1097, 1175, 0), keyed: false },
  { spot: at(1098, 1173, 1), to: at(1098, 1175, 0), keyed: false },
] as const;
const PUZZLE_DOORS = [
  { spot: at(1097, 1174, 1), graphic: 0x06c9 },
  { spot: at(1098, 1174, 1), graphic: 0x06cb },
] as const;
const PUZZLE_OUT = [1095, 1178, 5, 2] as const;

const GEM_ENTRANCE = [980, 1117, 17, 3] as const;
const GEM_EXPELLED = [994, 1114, 4, 4] as const;
/** The Experimental Room's doors, by the room each leads out of: a door's two leaves at its row. */
const GEM_DOORS = [1116, 1102, 1090, 1072].flatMap((y, room) => [
  { room, spot: at(984, y, -42), graphic: 0x06c9 },
  { room, spot: at(985, y, -42), graphic: 0x06cb },
]);
const GEM_CHEST = at(984, 1064, -37);
const GEM_BOOK = at(995, 1114, -36);
const GEM_SECRET_DOOR = at(1007, 1119, -42);
const GEM_SIGN = at(980, 1119, -37);
const GEM_TELEPORTER = { spot: at(980, 1064, -42), to: at(996, 1117, -42) } as const;
const GEM_ROOMS_AREA = [977, 1074, 15, 40] as const;

/** Windows, by kind. */
// Kinds of their own: 0x7a01-03 are the bank's (economy/account-gold.ts).
const COMPASS_WINDOW = windowKind(0x7a40, import.meta.url, 'the underworld compass');
const BOARD_WINDOW = windowKind(0x7a41, import.meta.url, 'the crystal board');
const CONFIRM_WINDOW = windowKind(0x7a42, import.meta.url, 'the underworld timers');
const CIRCUIT_WINDOW = windowKind(0x7a43, import.meta.url, 'the underworld circuit');
const CYLINDER_WINDOW = windowKind(0x7a44, import.meta.url, 'the pedestals');

/** The puzzle board's crystals, by colour: one's picture, and a bar's. */
const CRYSTALS = {
  red: [0x2a62, 0x2a58],
  blue: [0x2a3a, 0x2a30],
  green: [0x2a4e, 0x2a44],
} as const;
/** The puzzle board's prizes, one drawn: how many of it, or between how few and how many. */
const MAZE_PRIZES: readonly (readonly [
  kind: string,
  amount: number | readonly [number, number],
])[] = [
  ['void essence', 30],
  ['silver serpent venom', 30],
  ['scouring toxin', 1],
  ['toxic venom sac', 30],
  ['moulding board', 1],
  ['dough bowl', 1],
  ['horned totem pole', 1],
  ['large square pillow', 1],
  ['large diamond pillow', 1],
  ['dusty pillow', 1],
  ['statue pedestal', 1],
  ['lucky coin', [2, 6]],
];
/** The five cylinders' eight colours, by graphic: Khaldun's chests'. */
const CYLINDERS = [0x186f, 0x186a, 0x186b, 0x186c, 0x186d, 0x186e, 0x1869, 0x1870] as const;

// ---- the windows ---------------------------------------------------------------------------

/** Which ways the maze's path goes on from where its bearer stands. */
export interface CompassView {
  n: boolean;
  e: boolean;
  s: boolean;
  w: boolean;
}

/** The golden compass: its face, and an arrow for each way the path goes on. */
const compassSheet = (ways: CompassView) => {
  const sheet = new Sheet<never>({
    width: 200,
    height: 200,
    frame: 0,
    kind: COMPASS_WINDOW,
    at: [120, 50],
  });
  sheet.picture(0, 0, 9007);
  if (ways.n) sheet.picture(100, 50, 4501);
  if (ways.e) sheet.picture(100, 100, 4503);
  if (ways.s) sheet.picture(50, 100, 4505);
  if (ways.w) sheet.picture(50, 50, 4507);
  return sheet;
};

/** The rolled map beside the maze: the Underworld drawn. */
const mapSheet = () => pictureWindow({ picture: 0x7739, width: 600, height: 600, at: [75, 75] });

/** The maze's puzzle board, as plain values: the rows now, the pattern to match, the moves, the row chosen. */
export interface CrystalView {
  now: Board;
  goal: Board;
  moves: number;
  most: number;
  row: number;
  /** How many rows are right, for a Lockpicker of 100; nothing for others. */
  locked?: number;
}
type CrystalPress = { row: number } | 'up' | 'down' | 'submit' | 'reset';

/**
 * The puzzle board: the rows of crystals now (at the left) and the pattern
 * to match (at the right), a button to choose each row (the one chosen
 * pressed in) with up and down beside it while moves are left, the moves
 * made of so many, and SUBMIT and RESET.
 */
function crystalSheet(view: CrystalView): Sheet<CrystalPress> {
  const sheet = new Sheet<CrystalPress>({
    width: 600,
    height: 420,
    frame: 0,
    kind: BOARD_WINDOW,
    at: [45, 45],
  });
  sheet
    .panel(50, 50, 500, 200, 9250)
    .panel(70, 70, 90, 155, 9250)
    .panel(200, 70, 140, 155, 9250)
    .panel(390, 70, 140, 155, 9250)
    .panel(50, 280, 200, 120, 9250);
  const pieces = (board: Board, left: number): void =>
    board.forEach((piece, i) => {
      if (!piece) return;
      const [one, bar] = CRYSTALS[piece.colour];
      const y = 82 + 35 * i;
      if (piece.count === 4) sheet.picture(left, y, bar);
      else
        for (let n = 0; n < piece.count; n++)
          sheet.picture(
            left + (piece.count === 1 ? 40 : n * (piece.count === 2 ? 80 : 40)),
            y,
            one,
          );
    });
  pieces(view.now, 215);
  pieces(view.goal, 405);
  for (let i = 0; i < 4; i++) {
    sheet.button(105, 87 + 35 * i, { row: i }, i === view.row ? [208, 209] : [209, 208]);
    if (i === view.row && view.now[i] && view.moves < view.most) {
      sheet.button(85, 87 + 35 * i, 'up', [2650, 2650]);
      sheet.button(125, 87 + 35 * i, 'down', [2648, 2648]);
    }
  }
  sheet.cliloc(65, 295, 130, 16, 1150180); // Command Functions:
  sheet.text(200, 295, `${view.moves}/${view.most}`);
  if (view.locked !== undefined) {
    sheet.cliloc(65, 310, 120, 16, 1150179); // Crystals Locked  :
    sheet.text(190, 310, String(view.locked));
  }
  sheet.button(80, 335, 'submit', [2124, 2123]);
  sheet.button(160, 335, 'reset', [2073, 2072]);
  return sheet;
}

/** The Puzzle Room's circuit board, as plain values: the cells stepped, and the next shown. */
export interface CircuitView {
  stepped: readonly number[];
  /** The next cell of the path, shown once deciphered. */
  hint?: number;
  /** Whether its bearer may try to decipher the path (a Lockpicker of 100). */
  decipher: boolean;
}

/**
 * The generator control panel: the six by six grid of the circuit puzzle,
 * its four direction buttons, and for a Lockpicker the button that shows
 * the next cell.
 */
function circuitSheet(view: CircuitView): Sheet<CircuitWay | 'decipher'> {
  const sheet = new Sheet<CircuitWay | 'decipher'>({
    width: 600,
    height: 420,
    frame: 0,
    kind: CIRCUIT_WINDOW,
    at: [5, 30],
  });
  sheet
    .panel(50, 0, 530, 410, 0xa28)
    .panel(90, 115, 270, 270, 0xa28)
    .html(140, 40, 380, 40, 'Generator control panel: close the grid circuit, a step at a time.');
  drawCircuit(sheet, {
    look: 'generator',
    side: CIRCUIT_SIDE,
    x: 110,
    y: 135,
    stepped: view.stepped,
    ...(view.hint !== undefined ? { hint: view.hint } : {}),
  });
  circuitPad(sheet, { look: 'trap', x: 408, y: 185, stands: (way) => way });
  if (view.decipher)
    sheet
      .button(365, 355, 'decipher', [4005, 4005])
      .html(405, 355, 150, 40, 'Attempt to decipher the circuit path');
  return sheet;
}

/** The Puzzle Room's cylinders, as plain values: the guess on each pedestal (-1 for none), the one chosen, the colours hinted. */
export interface CylinderView {
  guess: readonly number[];
  slot: number;
  /** The colours a Lockpicker is shown are in it. */
  hints: readonly number[];
}
type CylinderPress = { colour: number } | 'submit';

/** The circuit's ways, as the board's rules name them. */
const COMPASS_POINTS: Readonly<Record<CircuitWay, 'n' | 'e' | 's' | 'w'>> = {
  up: 'n',
  right: 'e',
  down: 's',
  left: 'w',
};

/**
 * The cylinders to guess: a pedestal for each of the five, the one to fill
 * chosen, a button under each colour that puts it there, what Lockpicking
 * shows is in it, and Submit.
 */
const cylinderWindow = (view: CylinderView) =>
  window<CylinderPress>(
    { title: 'The pedestals', kind: CYLINDER_WINDOW, at: [80, 80], gap: 'm' },
    text('Choose a cylinder for each pedestal, then submit.'),
    row(
      { gap: 'm' },
      view.guess.map((colour, i) =>
        column(
          { gap: 's', align: 'center' },
          item(colour >= 0 ? CYLINDERS[colour]! : 0x0e73, { box: [44, 44] }),
          option('slot', i, { on: i === view.slot }),
        ),
      ),
    ),
    divider(),
    text('Put on the pedestal chosen:', { tone: 'muted' }),
    row(
      { gap: 's' },
      CYLINDERS.map((graphic, c) =>
        pictureButton<CylinderPress>({ colour: c }, { item: graphic, box: [32, 44] }),
      ),
    ),
    view.hints.length > 0 &&
      row(
        { gap: 'm', align: 'center' },
        text('In it:', { tone: 'muted' }),
        view.hints.map((colour) => item(CYLINDERS[colour]!, { box: [32, 44] })),
      ),
    row(
      { justify: 'end', width: 'grow' },
      button<CylinderPress>('submit', { look: 'okay', label: 'Submit' }),
    ),
  );

/** The Puzzle Room's magic key, and the Experimental Room's gem, asked before the timer starts. */
const timerConfirm = (title: number) =>
  stoneConfirm({
    kind: CONFIRM_WINDOW,
    at: [50, 50],
    title: { cliloc: title },
    text: { cliloc: 1113391 }, // Click CANCEL to read the instruction book or OK to start the timer now.
  });

previews(
  'golden compass',
  {
    'every way': () => compassSheet({ n: true, e: true, s: true, w: true }),
    'north and west': () => compassSheet({ n: true, e: false, s: false, w: true }),
    'the end of the path': () => compassSheet({ n: false, e: false, s: false, w: false }),
  },
  {
    description:
      "The golden compass carried in the Underworld's Maze of Death: which ways the path goes on from where its bearer stands.",
    file: import.meta.url,
  },
);
previews(
  'underworld map',
  { 'the map': mapSheet },
  {
    description: 'The rolled map beside the Maze of Death: the Underworld drawn.',
    file: import.meta.url,
  },
);
const SAMPLE_PUZZLE = MAZE_PUZZLES[1]!;
previews(
  'crystal puzzle board',
  {
    begun: {
      draw: () =>
        crystalSheet({
          now: SAMPLE_PUZZLE.start,
          goal: SAMPLE_PUZZLE.goal,
          moves: 0,
          most: SAMPLE_PUZZLE.moves,
          row: 0,
        }),
      leads: (pressed) => (typeof pressed === 'object' ? 'a row chosen' : undefined),
    },
    'a row chosen': () =>
      crystalSheet({
        now: SAMPLE_PUZZLE.start,
        goal: SAMPLE_PUZZLE.goal,
        moves: 2,
        most: SAMPLE_PUZZLE.moves,
        row: 2,
      }),
    'no moves left, with Lockpicking': () =>
      crystalSheet({
        now: SAMPLE_PUZZLE.start,
        goal: SAMPLE_PUZZLE.goal,
        moves: SAMPLE_PUZZLE.moves,
        most: SAMPLE_PUZZLE.moves,
        row: 1,
        locked: 2,
      }),
  },
  {
    description:
      'The puzzle board from beyond the Maze of Death: four rows of crystals moved up and down to match the pattern, in so many moves.',
    file: import.meta.url,
  },
);
previews(
  'puzzle room circuit',
  {
    begun: {
      draw: () => circuitSheet({ stepped: [0], decipher: true }),
      leads: { decipher: 'deciphered' },
    },
    deciphered: () => circuitSheet({ stepped: [0, 1, 7], hint: 8, decipher: true }),
    'without Lockpicking': () => circuitSheet({ stepped: [0, 6, 12, 13, 14], decipher: false }),
  },
  {
    description:
      "The Puzzle Room's circuit board: the grid's first cell to its last, one step at a time; a wrong step shocks.",
    file: import.meta.url,
  },
);
previews(
  'puzzle room cylinders',
  {
    begun: () => cylinderWindow({ guess: [-1, -1, -1, -1, -1], slot: 0, hints: [] }),
    'some chosen, with hints': () =>
      cylinderWindow({ guess: [2, 0, 5, -1, -1], slot: 3, hints: [4, 2, 7] }),
  },
  {
    description:
      "The Puzzle Room's five cylinders to guess, as Khaldun's chests have them: a colour for each pedestal, then submitted.",
    file: import.meta.url,
  },
);
previews(
  'underworld timer',
  {
    'the magic key': () => timerConfirm(1113390), // Puzzle Room Timer
    'the experimental gem': () => timerConfirm(1113407), // Experimental Room Access
  },
  {
    description:
      "The Puzzle Room's magic key taken, or the Experimental Room's gem used at its door: whether to start the timer now.",
    file: import.meta.url,
  },
);

export interface Underworld {
  generate(): number;
  remove(): number;
  status(): unknown;
  ownsKinds(): readonly string[];
  useAcid(thing: Thing, by: Being): void;
  useVineWall(thing: Thing, by: Being): void;
  useSecretWall(thing: Thing, by: Being): void;
  useSwitch(thing: Thing, by: Being): void;
  copyFragment(thing: Thing, by: Being): void;
  joinKey(thing: Thing, by: Being): void;
  useTripartiteKey(thing: Thing, by: Being): void;
  useCompass(thing: Thing, by: Being): void;
  readMap(thing: Thing, by: Being): void;
  usePuzzleBox(thing: Thing, by: Being): void;
  usePuzzleBoard(thing: Thing, by: Being): void;
  usePillar(thing: Thing, by: Being): void;
  stepWeb(thing: Thing, who: Being): void;
  /** Throws a web over someone: what Navrey does (game/creatures/_stygian-creatures.ts). */
  web(by: Being, target: Being): void;
  /** Burns a web away, freeing whoever it held: true if it was a web. */
  burnWeb(web: Thing, by: Being): boolean;
  takeMagicKey(thing: Thing, by: Being): void;
  usePuzzleRoomBox(thing: Thing, by: Being): void;
  useMazeBoard(thing: Thing, by: Being): void;
  useMastermindBoard(thing: Thing, by: Being): void;
  stepPuzzleTeleporter(thing: Thing, who: Being): void;
  useGem(thing: Thing, by: Being): void;
  useChest(thing: Thing, by: Being): void;
  giveToChest(chest: Thing, given: Thing, by: Being): boolean;
}

interface Built {
  /** Everything placed, to take away again. */
  all: number[];
  vineWalls: number[];
  vines: number[];
  pillars: number[];
  doors: number[];
  gemDoors: number[];
  traps: { spot: Required<Spot>; serial?: number; back?: number }[];
  kept: { spot: Required<Spot>; kind: string; serial?: number; back?: number }[];
}
interface Lair {
  navrey?: number;
  /** The start of the shard she was made in (`engine.run`), kept for one made before creatures were saved; one made since has none. */
  navreyRun?: number;
  /** When she comes back, by the real clock. */
  back?: number;
  /** Each pillar's turn: three, six or nine seconds hot; and when the turns move on. */
  turns: number[];
  turnsMove: number;
  /** When the ruins wake again after a rain, by the real clock. */
  coolUntil?: number;
}
interface GemState {
  owner: number;
  room: number;
  done: number;
  toDo: number;
  hue: number;
  extreme: boolean;
  /** When it must be put right, or turns worse (the engine's seconds). */
  due: number;
  holding: boolean;
  last: number;
  complete?: boolean;
}

export default system(
  'underworld',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    forbid,
    region,
    every,
    onArrive,
    onDeath,
    onLogin,
    onLogout,
    command,
  }) => {
    const sa = (): boolean => engine.era.atLeast('sa');
    const open = (): boolean => engine.maps().some((map) => map.id === MAP && map.open);
    const built = (): Built | undefined => store.get<Built>('built');
    const saveBuilt = (b: Built): void => store.set('built', b);
    const lair = (): Lair | undefined => store.get<Lair>('lair');
    const saveLair = (l: Lair): void => store.set('lair', l);
    const thing = (serial: number | undefined): Thing | undefined => {
      if (serial === undefined) return undefined;
      const one = shard.thing(serial);
      return one?.exists ? one : undefined;
    };
    const ml = (): MlQuests | undefined => use<MlQuests>('ml-quests');
    const deepIn = (container: Thing | undefined, kind: string): Thing | undefined => {
      for (const one of container?.contents() ?? []) {
        if (one.kind === kind) return one;
        if (one.isContainer) {
          const found = deepIn(one, kind);
          if (found) return found;
        }
      }
      return undefined;
    };
    const carries = (who: Being, kind: string): Thing | undefined => deepIn(who.pack, kind);

    /** What lies on the tiles within so many of a spot. */
    const thingsAround = (spot: Spot, range: number): Thing[] => {
      const found: Thing[] = [];
      for (let dx = -range; dx <= range; dx++)
        for (let dy = -range; dy <= range; dy++)
          found.push(
            ...shard.thingsAt({ map: spot.map, x: spot.x + dx, y: spot.y + dy, z: spot.z }),
          );
      return found;
    };
    /** Whether one of Flint's things lies within so many tiles of a spot. */
    const keptNear = (spot: Spot, kind: string, range: number): boolean =>
      (built()?.kept ?? []).some((one) => {
        const lying = one.kind === kind ? thing(one.serial)?.spot : undefined;
        return (
          lying !== undefined &&
          Math.max(Math.abs(lying.x - spot.x), Math.abs(lying.y - spot.y)) <= range
        );
      });

    function make(what: string | number, spot: Required<Spot>, hue?: number): Thing | undefined {
      const made = shard.create(what, spot);
      if (!made) return undefined;
      made.place(spot);
      made.setFixed(true);
      if (hue) made.setHue(hue);
      return made;
    }
    function standNear(spot: Required<Spot>, range: number): Required<Spot> | undefined {
      for (let tries = 0; tries < 12; tries++) {
        const x = spot.x + roll(-range, range);
        const y = spot.y + roll(-range, range);
        const z = engine.standableZ({ map: spot.map, x, y });
        if (z !== undefined && Math.abs(z - spot.z) <= 16) return { map: spot.map, x, y, z };
      }
      return engine.standableZ(spot) !== undefined ? spot : undefined;
    }

    // ---- placing it ------------------------------------------------------------------

    function generate(): number {
      if (!sa() || !open() || built()) return 0;
      const all: number[] = [];
      const keep = (one: Thing | undefined): Thing | undefined => {
        if (one) all.push(one.serial);
        return one;
      };
      const b: Built = {
        all,
        vineWalls: [],
        vines: [],
        pillars: [],
        doors: [],
        gemDoors: [],
        traps: [],
        kept: [],
      };
      for (const wall of VINE_WALLS) {
        const made = keep(make('vine covered wall', wall.spot, wall.hue));
        if (made && made.graphic !== wall.graphic) engine.setGraphic(made, wall.graphic);
        b.vineWalls.push(made?.serial ?? 0);
        const vines = keep(make('magic vines', { ...wall.spot, x: wall.spot.x + 1 }));
        b.vines.push(vines?.serial ?? 0);
      }
      for (const wall of SECRET_WALLS) {
        const made = keep(make('underworld secret wall', wall.spot));
        if (made && made.graphic !== wall.graphic) engine.setGraphic(made, wall.graphic);
      }
      for (const spot of SWITCHES) keep(make('underworld switch', spot));
      for (const fragment of FRAGMENTS) keep(make(fragment.kind, fragment.spot));
      // The Maze of Death.
      keep(make('golden compass stand', COMPASS_STAND));
      keep(make('rolled map of the underworld', MAP_SPOT));
      keep(make('underworld puzzle box', PUZZLE_BOX));
      // Navrey's lair.
      for (const spot of PILLARS) {
        const made = keep(make('navreys pillar', spot));
        b.pillars.push(made?.serial ?? 0);
      }
      // The Puzzle Room.
      keep(make('magic key stand', MAGIC_KEY_STAND));
      keep(writeBook(PUZZLE_BOOK, 0x0fbe, 'Instructions', 'Sir Wilber', PUZZLE_BOOK_PAGES));
      for (const box of PUZZLE_BOXES) keep(make('puzzle room box', box.spot));
      for (const way of PUZZLE_WAYS) {
        const pad = keep(make('puzzle room teleporter', way.spot));
        pad?.setHidden(true);
        pad?.set('to', way.to);
        pad?.set('keyed', way.keyed);
      }
      for (const door of PUZZLE_DOORS) {
        const made = keep(make(door.graphic, door.spot));
        made?.set('locked', true);
        if (made) b.doors.push(made.serial);
      }
      // The Experimental Room.
      for (const door of GEM_DOORS) {
        const made = keep(make(door.graphic, door.spot, 1109));
        if (!made) continue;
        made.set('gemRoom', door.room);
        b.gemDoors.push(made.serial);
      }
      keep(make('experimental room chest', GEM_CHEST));
      keep(writeBook(GEM_BOOK, 0x0fef, 'Read Me!', 'Sir Wilber', GEM_BOOK_PAGES));
      keep(make(0x031e, GEM_SECRET_DOOR)); // a dungeon secret door, facing north
      const sign = keep(make(3026, GEM_SIGN));
      sign?.set('cliloc', 1113407); // Experimental Room Access
      const pad = keep(make('puzzle room teleporter', GEM_TELEPORTER.spot));
      pad?.setHidden(true);
      pad?.set('to', GEM_TELEPORTER.to);
      keep(make(14138, GEM_TELEPORTER.spot)); // its sparkle
      // Flint's barrels and logbook, where the spawn file keeps them.
      for (const point of engine.spawnPoints()) {
        if (point.map !== MAP) continue;
        for (const entry of point.entries) {
          const kind = KEPT_THINGS[entry.kind.toLowerCase()];
          if (!kind) continue;
          b.kept.push({ spot: at(point.x, point.y, point.z), kind });
        }
      }
      // The passage's goblin traps.
      for (const [x, y, z] of TRAP_PASSAGE) {
        const spot = standNear(at(x, y, z), 2);
        if (spot) b.traps.push({ spot });
      }
      saveBuilt(b);
      for (const one of b.kept) layKept(b, one);
      for (const one of b.traps) layTrap(one);
      saveBuilt(b);
      saveLair({ turns: [1, 2, 3], turnsMove: Date.now() + 86_400_000 });
      raiseNavrey();
      return all.length + b.kept.length + b.traps.length;
    }

    function remove(): number {
      const b = built();
      if (!b) return 0;
      let taken = 0;
      for (const serial of [
        ...b.all,
        ...b.kept.map((one) => one.serial),
        ...b.traps.map((one) => one.serial),
      ]) {
        const one = thing(serial);
        if (one) {
          one.remove();
          taken++;
        }
      }
      const navrey = navreyNow();
      if (navrey) engine.remove(navrey);
      for (const serial of [...webs.keys()]) thing(serial)?.remove();
      webs.clear();
      store.delete('built');
      store.delete('lair');
      return taken;
    }

    interface BookWriter {
      write(
        book: Thing,
        contents: {
          title?: string;
          author?: string;
          writable?: boolean;
          pages?: readonly (readonly string[])[];
        },
      ): void;
    }
    function writeBook(
      spot: Required<Spot>,
      graphic: number,
      title: string,
      author: string,
      pages: readonly (readonly string[])[],
    ): Thing | undefined {
      const book = make(graphic, spot);
      if (book) use<BookWriter>('books')?.write(book, { title, author, writable: false, pages });
      return book;
    }

    // ---- things kept in place and the passage's traps ---------------------------------------

    function layKept(b: Built, one: Built['kept'][number]): void {
      const made = shard.create(one.kind, one.spot);
      if (!made) return;
      made.place(one.spot);
      one.serial = made.serial;
      delete one.back;
      void b;
    }
    function layTrap(one: Built['traps'][number]): void {
      const made = shard.create('goblin floor trap', one.spot);
      if (!made) return;
      made.place(one.spot);
      made.setFixed(true);
      made.setHidden(true);
      one.serial = made.serial;
      delete one.back;
    }
    every(30, () => {
      const b = built();
      if (!b || !sa()) return;
      let changed = false;
      const now = Date.now();
      for (const one of b.kept) {
        const was = thing(one.serial);
        const lying = was && was.spot && was.spot.x === one.spot.x && was.spot.y === one.spot.y;
        if (lying) continue;
        if (one.back === undefined) {
          one.back = now + roll(5, 10) * 60_000;
          delete one.serial;
          changed = true;
        } else if (one.back <= now) {
          layKept(b, one);
          changed = true;
        }
      }
      for (const one of b.traps) {
        if (thing(one.serial)) continue;
        if (one.back === undefined) {
          one.back = now + 10 * 60_000;
          delete one.serial;
          changed = true;
        } else if (one.back <= now) {
          layTrap(one);
          changed = true;
        }
      }
      if (changed) saveBuilt(b);
    });

    // ---- the secret rooms --------------------------------------------------------------------

    /** Each vine wall burnt bare, by its place in the list: when its vines come back (the engine's seconds). */
    const burnt = new Map<number, number>();
    /** Each sliding wall open, by serial. */
    const sliding = new Set<number>();

    function slide(wall: Thing, openGraphic: number, seconds: number): void {
      if (sliding.has(wall.serial)) return;
      sliding.add(wall.serial);
      const shut = wall.graphic;
      engine.setGraphic(wall, openGraphic);
      engine.soundAt(here2(wall), 0x2c);
      engine.later(1.6, () => {
        if (!wall.exists) return;
        wall.setHidden(true);
        engine.later(seconds, () => {
          sliding.delete(wall.serial);
          if (!wall.exists) return;
          wall.setHidden(false);
          engine.setGraphic(wall, shut);
        });
      });
    }
    const here2 = (one: Thing): Spot => one.spot ?? { map: MAP, x: 0, y: 0, z: 0 };

    function useVineWall(wall: Thing, by: Being): void {
      const b = built();
      const at2 = wall.spot;
      if (!b || !at2 || by.distanceTo(at2) > 2) return;
      const i = b.vineWalls.indexOf(wall.serial);
      if (i < 0) return;
      const outside = by.x > at2.x;
      if (outside && !burnt.has(i)) return by.tellCliloc(1111659); // You try to examine the strange wall but the vines get in your way.
      slide(wall, VINE_WALLS[i]!.opened, outside ? 5 : 15);
    }
    function useAcid(sac: Thing, by: Being): void {
      if (!by.pack || !sac.isWithin(by.pack)) return by.tellCliloc(1080063); // This must be in your backpack to use it.
      by.tellCliloc(1111656); // What do you wish to use the acid on?
      by.pickThen((picked) => {
        if (!sac.exists) return;
        const target = picked?.thing;
        const b = built();
        const spot = target?.spot;
        if (!target || !spot || by.distanceTo(spot) > 2) return;
        const i = b
          ? Math.max(b.vines.indexOf(target.serial), b.vineWalls.indexOf(target.serial))
          : -1;
        sac.consume(1);
        if (!b || i < 0) return by.tellCliloc(1111657); // The acid swiftly burn through it.
        if (burnt.has(i)) return;
        const vines = thing(b.vines[i]);
        const wall = thing(b.vineWalls[i]);
        vines?.setHidden(true);
        wall?.sayCliloc(1111662, undefined, 1358); // The acid quickly burns through the writhing wallvines, revealing the strange wall.
        const until = engine.now() + 15;
        burnt.set(i, until);
        engine.later(15, () => {
          if (burnt.get(i) !== until) return;
          burnt.delete(i);
          const back = thing(b.vines[i]);
          back?.setHidden(false);
          back?.sayCliloc(1111663, undefined, 1358); // The vines recover from the acid and, spreading like tentacles, reclaim their grip over the wall.
        });
      });
    }
    function useSecretWall(wall: Thing, by: Being): void {
      const spot = wall.spot;
      if (!spot || by.distanceTo(spot) > 2) return;
      const known = SECRET_WALLS.find((one) => one.spot.x === spot.x && one.spot.y === spot.y);
      if (known) slide(wall, known.opened, 5);
    }
    /** Each globe stirring, by serial. */
    const stirring = new Set<number>();
    function useSwitch(button: Thing, by: Being): void {
      const spot = button.spot;
      if (!spot || by.distanceTo(spot) > 2) return;
      engine.setGraphic(button, button.graphic === 0x1091 ? 0x1092 : 0x1091);
      by.sound(0x3e8);
      const globe = thingsAround(spot, 8).find(
        (one) => one.graphic === GLOBE.graphic && one.hue === GLOBE.hue,
      );
      if (!globe || stirring.has(globe.serial)) return by.tellCliloc(1042900); // There seems to be no further effect right now.
      by.tellCliloc(1042901); // You hear a deep rumbling as something seems to happen.
      stirring.add(globe.serial);
      const from = globe.spot!;
      // Up eight, a while still, down again: twenty-two steps a second and a half apart.
      for (let step = 1; step <= 22; step++)
        engine.later(step * 1.5, () => {
          if (!globe.exists) return;
          const rise = step <= 8 ? step : step <= 14 ? 8 : 22 - step;
          globe.place({ ...from, z: (from.z ?? 0) + rise });
          if (step === 22) stirring.delete(globe.serial);
        });
    }

    // ---- the Tripartite Key ----------------------------------------------------------------

    function copyFragment(fragment: Thing, by: Being): void {
      const spot = fragment.spot;
      if (!spot || by.distanceTo(spot) > 2) return;
      const copy = FRAGMENTS.find((one) => one.kind === fragment.kind)?.copy;
      if (!copy) return;
      if (carries(by, copy) || carries(by, 'tripartite key'))
        return by.tell('You already have a copy of that key.');
      if (!by.give(copy, 1)) return;
      by.tell('You make a copy of the key in your pack.');
    }
    function joinKey(key: Thing, by: Being): void {
      if (!by.pack || !key.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const parts = KEY_COPIES.map((kind) => carries(by, kind));
      if (parts.some((one) => !one)) return;
      for (const one of parts) one!.remove();
      by.give('tripartite key', 1);
      by.tellCliloc(1111649); // Tripartite Key
      shard.emit('key', { ...engine.describe(by), joined: true });
    }
    function useTripartiteKey(key: Thing, by: Being): void {
      if (!by.pack || !key.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const sacred = use<SacredQuest>('sacred-quest');
      if (!sacred) return;
      if (sacred.mayEnter(by)) {
        key.remove();
        return by.tell('You may already pass the guardians into the Abyss.');
      }
      sacred.setEntry(by, true, 'tripartite key');
      key.remove();
      by.tell('The Tripartite Key is whole: the stone guardians will let you pass into the Abyss.');
      shard.emit('key', { ...engine.describe(by), used: true });
    }
    // Tyball's Shadow gives the yellow key to one of those with a right to it.
    const lootersOf = (victim: Being): Being[] =>
      (
        use<{ lootingRights(victim: Being): number[] }>('corpses')?.lootingRights(victim) ?? []
      ).flatMap((serial) => {
        const one = shard.being(serial);
        return one?.isPlayer ? [one] : [];
      });

    // ---- the quest hints ---------------------------------------------------------------------

    const hinted = new Map<string, number>();
    function hints(who: Being): void {
      if (who.map !== MAP) return;
      for (const [i, hint] of HINTS.entries()) {
        if (who.distanceTo(hint.spot) > hint.range) continue;
        const key = `${who.serial} ${i}`;
        if ((hinted.get(key) ?? 0) > engine.now()) continue;
        if (!ml()?.holds(who, hint.quest)) continue;
        if ('near' in hint && !keptNear(hint.spot, hint.near, hint.range * 2)) continue;
        hinted.set(key, engine.now() + HINT_EVERY);
        who.tellCliloc(hint.cliloc);
      }
    }

    // ---- the Maze of Death ---------------------------------------------------------------------

    const mazeSeen = new Map<number, { x: number; y: number }>();
    region('underworld maze of death', [[1057, 990, 16, 78]], {
      map: MAP,
      onEnter(who) {
        if (!sa() || !who.isPlayer || who.isStaff) return;
        who.paralyze(2);
        who.tellCliloc(1113580, who, { hue: 33 }); // You are filled with a sense of dread and impending doom!
        who.tellCliloc(1113581, who); // I might need something to help me navigate through this.
        if (carries(who, 'golden compass')) showCompass(who);
      },
      onLeave(who, gone) {
        mazeSeen.delete(who.serial);
        // One who has left the game has no window to close.
        if (!gone) closeCompass.get(who.serial)?.();
        closeCompass.delete(who.serial);
      },
    });
    const closeCompass = new Map<number, () => void>();
    function showCompass(who: Being): void {
      closeCompass.get(who.serial)?.();
      closeCompass.set(
        who.serial,
        compassSheet(compassFrom(who.x, who.y)).showThen(who, () =>
          closeCompass.delete(who.serial),
        ),
      );
    }
    function inMazeNow(who: Being): boolean {
      return who.map === MAP && inMaze(who.x, who.y);
    }
    function mazeStep(who: Being): void {
      const before = mazeSeen.get(who.serial);
      mazeSeen.set(who.serial, { x: who.x, y: who.y });
      if (!inMazeNow(who) || who.dead) return;
      const compass = carries(who, 'golden compass');
      if (before && before.x > 1063 && who.x <= 1063)
        who.tellCliloc(compass ? 1113582 : 1113581); // I better proceed with caution. / I might need something to help me navigate through this.
      else if (before && before.y === 991 && who.y === 990 && compass) who.tellCliloc(1113585); // The compass' arrows flicker. You must be near the right location.
      if (isTrapped(who.x, who.y) && !who.isStaff) return springTrap(who);
      if (compass && closeCompass.has(who.serial)) showCompass(who);
    }
    function springTrap(who: Being): void {
      const damage = roll(75, 150);
      const combat = use<{
        harm(target: Being, amount: number, kinds: Record<string, number>, from?: Being): void;
      }>('combat');
      const harm = (kinds: Record<string, number>): void =>
        combat ? combat.harm(who, damage, kinds) : who.damage(damage);
      const kind = roll(0, 3);
      if (kind === 0) {
        engine.sparkle(here(who), 0x3709, 0x54);
        who.tellCliloc(1010524, who, { hue: 0xee }); // Searing heat scorches thy skin.
        harm({ fire: 100 });
      } else if (kind === 1) {
        who.sound(0x223);
        who.tellCliloc(1010525, who, { hue: 0xee }); // Pain lances through thee from a sharp metal blade.
        harm({ physical: 100 });
      } else if (kind === 2) {
        who.lightning();
        who.sound(0x29);
        who.tellCliloc(1010526, who, { hue: 0xee }); // Lightning arcs through thy body.
        harm({ energy: 100 });
      } else {
        engine.sparkle(here(who), 0x113a, 0x231);
        who.tellCliloc(1010523, who, { hue: 0xee }); // A toxic vapor envelops thee.
        who.poison(3); // deadly
        harm({ poison: 100 });
      }
    }
    function backToTheMouth(who: Being): void {
      const { x, y } = randomIn(MAZE_ENTRANCE);
      const z = engine.standableZ({ map: MAP, x, y }) ?? -42;
      const corpse = thingsAround(here(who), 1).find(
        (one) => one.graphic === client.corpse && engine.corpseOf(one)?.owner === who.serial,
      );
      engine.teleport(who, at(x, y, z));
      corpse?.place(at(x, y, z));
      who.tell('You have been teleported to the beginning of the maze.');
    }

    function useCompass(compass: Thing, by: Being): void {
      if (compass.kind === 'golden compass stand') {
        const spot = compass.spot;
        if (!spot || by.distanceTo(spot) > 3) return;
        if (carries(by, 'golden compass')) return;
        if (by.give('golden compass', 1)) by.tellCliloc(1113584); // Please return what you borrow!
        return;
      }
      if (by.pack && compass.isWithin(by.pack) && inMazeNow(by)) showCompass(by);
    }
    function readMap(map: Thing, by: Being): void {
      const spot = map.spot;
      if (!spot || by.distanceTo(spot) > 3) return;
      mapSheet().showThen(by, () => undefined);
    }

    // ---- the maze's puzzle board ----------------------------------------------------------

    const waits = (name: string): Record<string, number> =>
      store.get<Record<string, number>>(name) ?? {};
    const waiting = (name: string, who: Being): boolean =>
      !who.isStaff && (waits(name)[String(who.serial)] ?? 0) > Date.now();
    const wait = (name: string, who: Being): void => {
      if (who.isStaff) return;
      const all = waits(name);
      for (const [serial, until] of Object.entries(all))
        if (until <= Date.now()) delete all[serial];
      all[String(who.serial)] = Date.now() + 86_400_000;
      store.set(name, all);
    };

    function usePuzzleBox(box: Thing, by: Being): void {
      const spot = box.spot;
      if (!spot || by.distanceTo(spot) > 3) return;
      if (waiting('mazeWaits', by)) return by.tellCliloc(1113413); // You have recently participated in this challenge. You must wait 24 hours to try again.
      if (carries(by, 'underworld puzzle board'))
        return by.tell('You already have a puzzle board.');
      const board = by.give('underworld puzzle board', 1);
      if (!board) return;
      const index = roll(0, MAZE_PUZZLES.length - 1);
      board.set('puzzle', index);
      board.set('board', MAZE_PUZZLES[index]!.start);
      board.set('moves', 0);
      by.tell('You receive a puzzle board.');
      wait('mazeWaits', by);
    }
    function usePuzzleBoard(board: Thing, by: Being, row = 0): void {
      if (!by.pack || !board.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const puzzle = MAZE_PUZZLES[Number(board.data['puzzle'] ?? 0)];
      if (!puzzle) return;
      const now = (board.data['board'] as Board | undefined) ?? puzzle.start;
      const moves = Number(board.data['moves'] ?? 0);
      crystalSheet({
        now,
        goal: puzzle.goal,
        moves,
        most: puzzle.moves,
        row,
        ...(by.baseSkill('Lockpicking') >= 100 ? { locked: rowsRight(now, puzzle.goal) } : {}),
      }).showThen(by, (answer) => {
        if (!answer || !board.exists || by.dead) return;
        if (!board.isWithin(by.pack ?? board)) return by.tellCliloc(500446); // That is too far away.
        const button = answer.pressed;
        if (typeof button === 'object') return usePuzzleBoard(board, by, button.row);
        if (button === 'up' || button === 'down') {
          const next = moves < puzzle.moves ? movePiece(now, row, button === 'up') : undefined;
          if (next) {
            board.set('board', next);
            board.set('moves', moves + 1);
          }
          return usePuzzleBoard(board, by, row);
        }
        if (button === 'reset') {
          board.set('board', puzzle.start);
          board.set('moves', 0);
          return usePuzzleBoard(board, by, row);
        }
        if (button === 'submit') {
          if (!solved(now, puzzle.goal)) return usePuzzleBoard(board, by, row);
          const [kind, many] = oneOf(MAZE_PRIZES);
          const amount =
            typeof many === 'number'
              ? many
              : many[0] + Math.floor(Math.random() * (many[1] - many[0] + 1));
          // A pack too full sends it to the bank; only with no bank either is it set at their feet.
          by.give(kind, amount) ?? by.bankBox.add(kind, amount) ?? by.drop(kind, amount);
          by.sound(0x3d);
          by.tellCliloc(1113579); // Correct Code Entered. Crystal Lock Disengaged.
          board.remove();
          shard.emit('maze', { ...engine.describe(by), prize: kind });
        }
      });
    }

    // ---- Navrey's lair ----------------------------------------------------------------------

    const navreyNow = (): Creature | undefined => {
      const l = lair();
      // By her kind: she is saved, and there after a restart. One kept with the start she was made in is from before
      // creatures were saved, whose serials were handed out again: hers no longer.
      const one = shard.creature(l?.navrey, 'navrey', l?.navreyRun);
      return one && !one.dead ? one : undefined;
    };
    /** Each pillar's state: off (cool), on (ready), or hot until when (the engine's seconds). */
    const pillarHot = new Map<number, number>();
    let raining = false;
    function setPillars(state: 'off' | 'on'): void {
      const b = built();
      if (!b) return;
      for (const serial of b.pillars) {
        const one = thing(serial);
        if (!one) continue;
        pillarHot.delete(serial);
        one.setHue(state === 'off' ? PILLAR_OFF : 0);
        one.set('cool', state === 'off' ? true : undefined);
      }
    }
    function raiseNavrey(): void {
      const l = lair();
      if (!l || navreyNow() || !open()) return;
      const spot = standNear(LAIR, 10);
      const made = spot && engine.makeCreature('navrey', spot, 20);
      if (!made) return;
      l.navrey = made.serial;
      delete l.navreyRun;
      delete l.back;
      saveLair(l);
      setPillars('on');
    }
    function usePillar(pillar: Thing, by: Being): void {
      const b = built();
      const l = lair();
      const spot = pillar.spot;
      if (!b || !l || !spot || by.distanceTo(spot) > 3 || by.dead) return;
      const i = b.pillars.indexOf(pillar.serial);
      if (i < 0 || pillar.data['cool'] === true || raining || pillarHot.has(pillar.serial)) return;
      if (!navreyNow()) return;
      const seconds = 3 * (l.turns[i] ?? 1);
      const until = engine.now() + seconds;
      pillarHot.set(pillar.serial, until);
      for (let tick = 0; tick < seconds * 2; tick++)
        engine.later(tick / 2, () => {
          if (pillarHot.get(pillar.serial) === until && pillar.exists)
            pillar.setHue(PILLAR_HOT[tick % 2]!);
        });
      engine.later(seconds, () => {
        if (pillarHot.get(pillar.serial) !== until) return;
        pillarHot.delete(pillar.serial);
        if (pillar.exists && pillar.data['cool'] !== true) pillar.setHue(0);
      });
      if (b.pillars.every((serial) => pillarHot.has(serial))) rockRain();
    }
    function rockRain(): void {
      const navrey = navreyNow();
      if (!navrey) return;
      raining = true;
      setPillars('off');
      const l = lair()!;
      l.coolUntil = Date.now() + 5 * 60_000;
      saveLair(l);
      shard.emit('navrey', { rain: true, ...engine.describe(navrey) });
      navrey.setFrozen(true);
      for (let tick = 1; tick <= 120; tick++)
        engine.later(tick / 4, () => {
          const her = navreyNow();
          if (!her) return;
          engine.soundAt(here(her), 0x15e + roll(0, 2));
          for (const one of her.nearby(1)) {
            if (one.dead) continue;
            const amount = roll(100, 150);
            if (one.is(her)) one.damage(amount);
            else {
              one.unhide();
              const combat = use<{
                harm(target: Being, amount: number, kinds: Record<string, number>): void;
              }>('combat');
              if (combat) combat.harm(one, amount, { physical: 100 });
              else one.damage(amount);
            }
          }
          her.damage(roll(100, 150));
          if (tick === 120) {
            her.setFrozen(false);
            raining = false;
          }
        });
      engine.later(31, () => {
        raining = false;
        navreyNow()?.setFrozen(false);
      });
    }
    // The ruins wake after a rain; the turns move on once a day; Navrey comes back.
    every(10, () => {
      const l = lair();
      if (!l || !sa()) return;
      let changed = false;
      if (l.coolUntil !== undefined && l.coolUntil <= Date.now()) {
        delete l.coolUntil;
        if (navreyNow()) setPillars('on');
        changed = true;
      }
      if (l.turnsMove <= Date.now()) {
        l.turns = l.turns.map((turn) => (turn % 3) + 1);
        l.turnsMove = Date.now() + 86_400_000;
        changed = true;
      }
      if (changed) saveLair(l);
      if (l.back !== undefined && l.back <= Date.now()) raiseNavrey();
      else if (l.back === undefined && !navreyNow() && built()) raiseNavrey();
    });

    // ---- webs ----------------------------------------------------------------------------

    /** Each web, by serial: whom it holds. */
    const webs = new Map<number, Set<number>>();
    function hold(web: Thing, who: Being): void {
      if (who.isStaff || who.dead) return;
      const held = webs.get(web.serial);
      if (!held || held.has(who.serial)) return;
      held.add(who.serial);
      who.unhide();
      who.setFrozen(true);
      if (who.isPlayer) who.save('webbed', true);
      buffIcons(who)?.show(who, 'webbing');
      who.tellCliloc(1113247); // You are wrapped in spider webbing and cannot move!
    }
    function free(web: Thing): void {
      for (const serial of webs.get(web.serial) ?? []) {
        const who = shard.being(serial);
        if (!who || who.gone) continue;
        who.setFrozen(false);
        if (who.isPlayer) who.save('webbed', undefined);
        hideBuffs(who, 'webbing');
        if (!who.dead) who.tellCliloc(1113248); // You escape the spider's web!
      }
      webs.delete(web.serial);
      web.remove();
    }
    function web(by: Being, target: Being): void {
      const spot = here(target);
      // Ten seconds' worth: never saved.
      const made = shard.create('spider webbing', spot, 1, { passing: true });
      if (!made) return;
      made.setFixed(true);
      const look = 0x0ee3 + roll(0, 3);
      if (look !== made.graphic) engine.setGraphic(made, look);
      webs.set(made.serial, new Set());
      hold(made, target);
      void by;
      // Ten seconds, or sooner if whom it fell on dies.
      for (let second = 1; second <= 10; second++)
        engine.later(second, () => {
          if (!made.exists || !webs.has(made.serial)) return;
          if (second === 10 || target.dead || target.gone) free(made);
        });
    }
    function stepWeb(webThing: Thing, who: Being): void {
      if (!who.isPlayer || who.dead) return;
      hold(webThing, who);
      who.sound(0x204);
    }
    function burnWeb(webThing: Thing, by: Being): boolean {
      if (webThing.kind !== 'spider webbing') return false;
      engine.sparkle(here2(webThing), 0x374a, 0x22f);
      void by;
      free(webThing);
      return true;
    }
    // A web left when the server stopped holds nobody now.
    for (const one of shard.players())
      if (one.frozen && one.saved['webbed'] === true) {
        one.setFrozen(false);
        hideBuffs(one, 'webbing');
      }

    // ---- the Puzzle Room ------------------------------------------------------------------

    function takeMagicKey(stand: Thing, by: Being): void {
      const spot = stand.spot;
      if (!spot || by.distanceTo(spot) > 3 || carries(by, 'magic key')) return;
      // Puzzle Room Timer
      timerConfirm(1113390).showThen(by, (answer) => {
        if (answer?.pressed !== true || carries(by, 'magic key')) return;
        if (by.give('magic key', 1)) by.tellCliloc(1113389); // As long as you carry this key, you will be granted access to the Puzzle Room.
      });
    }
    const inPuzzleRoom = (who: Being): boolean =>
      who.map === MAP && inRect(PUZZLE_ROOM, who.x, who.y);
    function putOut(who: Being, rect: readonly [number, number, number, number]): void {
      const { x, y } = randomIn(rect);
      const z = engine.standableZ({ map: MAP, x, y }) ?? who.z;
      engine.sparkle(here(who), 0x3728, 0x1fe);
      engine.teleport(who, at(x, y, z));
      for (const pet of shard.everyone())
        if (!pet.isPlayer && pet.masterSerial === who.serial && pet.distanceTo(here(who)) <= 12)
          engine.teleport(pet, at(x, y, z));
    }
    function usePuzzleRoomBox(box: Thing, by: Being): void {
      const spot = box.spot;
      if (!spot || by.distanceTo(spot) > 3) return by.tellCliloc(3000268); // that is too far away.
      if (!carries(by, 'magic key') && !by.isStaff) return putOut(by, PUZZLE_OUT);
      if (carries(by, 'maze puzzle board') || carries(by, 'mastermind puzzle board'))
        return by.tell('You already have a puzzle board.');
      const which = PUZZLE_BOXES.find((one) => one.spot.x === spot.x && one.spot.y === spot.y);
      if (!which) return;
      if (!carries(by, which.needs) && !by.isStaff)
        return by.tell('You do not have the required key to get that puzzle board.');
      const board = by.give(which.board, 1);
      if (!board) return;
      if (which.board === 'maze puzzle board') {
        board.set('path', randomCircuit());
        board.set('progress', [0]);
      } else
        board.set(
          'solution',
          Array.from({ length: 5 }, () => roll(0, CYLINDERS.length - 1)),
        );
      by.tell('You receive a puzzle board.');
    }

    /** Shocks for a wrong step on the circuit: a burst now, then weaker ones, ten in all. */
    function shock(who: Being): void {
      let next = 0;
      for (let tick = 0; tick <= 10; tick++) {
        const delay = next;
        next += tick < 3 ? 2 : tick < 5 ? 4 : 6;
        engine.later(delay, () => {
          if (who.gone || who.dead) return;
          const amount = Math.floor(75 / Math.max(1, tick - 1)) + roll(1, 9);
          const combat = use<{
            harm(target: Being, amount: number, kinds: Record<string, number>): void;
          }>('combat');
          if (combat) combat.harm(who, amount, { energy: 100 });
          else who.damage(amount);
          who.lightning();
          who.sound(0x1dc);
          who.tellCliloc(1114443, who, { hue: 0x21 }); // * Your body convulses from electric shock *
        });
      }
    }
    function useMazeBoard(board: Thing, by: Being, showNext = false): void {
      if (!by.pack || !board.isWithin(by.pack)) return by.tellCliloc(500325); // I am too far away to do that.
      if (!inPuzzleRoom(by) && !by.isStaff) return;
      const path = (board.data['path'] as number[] | undefined) ?? randomCircuit();
      const progress = (board.data['progress'] as number[] | undefined) ?? [0];
      const current = progress[progress.length - 1]!;
      const hint = showNext ? path[progress.length] : undefined;
      circuitSheet({
        stepped: progress,
        ...(hint !== undefined ? { hint } : {}),
        decipher: by.baseSkill('Lockpicking') >= 100,
      }).showThen(by, (answer) => {
        if (!answer || !board.exists || by.dead) return;
        if (answer.pressed === 'decipher') return useMazeBoard(board, by, true);
        const way = COMPASS_POINTS[answer.pressed];
        const pick = stepCircuit(current, way);
        if (pick === undefined || progress.includes(pick)) {
          by.sound(0x5b6);
          return useMazeBoard(board, by);
        }
        const last = CIRCUIT_SIDE * CIRCUIT_SIDE - 1;
        if (pick === path[progress.length] || (pick === last && path.includes(current))) {
          by.sound(0x1f5);
          const now = [...progress, pick];
          board.set('progress', now);
          if (pick === last) return circuitDone(board, by);
          return useMazeBoard(board, by);
        }
        board.set('progress', [0]);
        shock(by);
      });
    }
    function circuitDone(board: Thing, by: Being): void {
      by.sound(0x3d);
      const prize = !carries(by, 'copper puzzle key')
        ? 'copper puzzle key'
        : !carries(by, 'gold puzzle key')
          ? 'gold puzzle key'
          : undefined;
      if (prize) {
        by.give(prize, 1);
        by.tellCliloc(1113382); // You've solved the puzzle!! An item has been placed in your bag.
        shard.emit('puzzle', { ...engine.describe(by), board: 'circuit', prize });
      }
      engine.later(3, () => board.exists && board.remove());
    }
    function useMastermindBoard(board: Thing, by: Being, guess?: number[], slot = 0): void {
      if (!by.pack || !board.isWithin(by.pack)) return by.tellCliloc(500325); // I am too far away to do that.
      if (!inPuzzleRoom(by) && !by.isStaff) return;
      const solution = (board.data['solution'] as number[] | undefined) ?? [0, 0, 0, 0, 0];
      const now = guess ?? (board.data['guess'] as number[] | undefined) ?? [-1, -1, -1, -1, -1];
      // Hints by Lockpicking, as Khaldun's chests give them: one of the colours used past the first pedestal from 60, and more above.
      const hints = Math.floor((by.baseSkill('Lockpicking') - 50) / 10);
      const shown =
        hints > 0
          ? [...new Set(solution.slice(hints >= 3 ? 0 : 1))].slice(0, Math.min(3, hints))
          : [];
      cylinderWindow({ guess: now, slot, hints: shown }).showThen(by, (answer) => {
        if (!answer || !board.exists || by.dead) return;
        const chosen = answer.choice<number>('slot') ?? slot;
        if (typeof answer.pressed === 'object') {
          const next = [...now];
          next[chosen] = answer.pressed.colour;
          board.set('guess', next);
          return useMastermindBoard(board, by, next, Math.min(4, chosen + 1));
        }
        if (now.some((one) => one < 0)) return useMastermindBoard(board, by, now, chosen);
        const { placed, misplaced } = scoreGuess(solution, now);
        if (placed === 5) return mastermindDone(board, by);
        by.tell(
          `${placed} in the right place, ${misplaced} of the right colour in the wrong place.`,
        );
        const combat = use<{
          harm(target: Being, amount: number, kinds: Record<string, number>): void;
        }>('combat');
        const amount = roll(10, 40);
        const kind = roll(0, 3);
        if (kind === 0)
          by.poison(1); // regular
        else if (combat)
          combat.harm(
            by,
            amount,
            kind === 1 ? { fire: 100 } : kind === 2 ? { physical: 100 } : { energy: 100 },
          );
        else by.damage(amount);
      });
    }
    function mastermindDone(board: Thing, by: Being): void {
      by.give('experimental gem', 1)?.set('owner', by.serial);
      by.tellCliloc(1113382); // You've solved the puzzle!! An item has been placed in your bag.
      shard.emit('puzzle', {
        ...engine.describe(by),
        board: 'cylinders',
        prize: 'experimental gem',
      });
      engine.later(3, () => board.exists && board.remove());
      const key = carries(by, 'magic key');
      if (key) expireMagicKey(key, by);
    }
    function expireMagicKey(key: Thing, who: Being | undefined): void {
      key.remove();
      if (!who) return;
      who.tellCliloc(1072515, undefined, { args: '#1024114' }); // The ~1_name~ expired...
      if (inPuzzleRoom(who)) putOut(who, [1096, 1175, 3, 3]);
      for (const kind of [
        'copper puzzle key',
        'gold puzzle key',
        'maze puzzle board',
        'mastermind puzzle board',
      ])
        for (let one = carries(who, kind); one; one = carries(who, kind)) one.remove();
    }
    function stepPuzzleTeleporter(pad: Thing, who: Being): void {
      const to = pad.data['to'] as Required<Spot> | undefined;
      if (!to || who.dead) return;
      if (pad.data['keyed'] === true && !carries(who, 'magic key') && !who.isStaff)
        return who.tellCliloc(1113393); // You must carry a magic key to enter this room.
      engine.later(0.5, () => {
        if (!who.gone && who.distanceTo(here2(pad)) === 0) engine.teleport(who, to);
      });
    }

    // ---- the Experimental Room -------------------------------------------------------------

    const gems = new Map<number, GemState>();
    const saveGems = (): void => store.set('gems', Object.fromEntries(gems));
    for (const [serial, state] of Object.entries(
      store.get<Record<string, GemState>>('gems') ?? {},
    )) {
      // Its moment's timers end with the shard: each gem kept begins its count afresh, five seconds on,
      // and one that was waiting to turn turns then.
      state.due = engine.now() + 5;
      gems.set(Number(serial), state);
    }

    function useGem(gem: Thing, by: Being): void {
      if (!by.pack || !gem.isWithin(by.pack)) return by.tellCliloc(1054107); // This item must be in your backpack.
      if (waiting('gemWaits', by)) return by.tellCliloc(1113413); // You have recently participated in this challenge. You must wait 24 hours to try again.
      if (gem.data['active'] === true) return by.tellCliloc(1113408); // The gem is already active. You must clear the rooms before it is destroyed!
      if (by.map !== MAP || !inRect(GEM_ENTRANCE, by.x, by.y)) return;
      // Experimental Room Access
      timerConfirm(1113407).showThen(by, (answer) => {
        if (answer?.pressed !== true || !gem.exists || gem.data['active'] === true) return;
        gem.set('active', true);
        gem.set('owner', gem.data['owner'] ?? by.serial);
        // Its half hour begins with its first use, and never again: expelled, the same count runs on.
        if (typeof gem.data['expires'] !== 'number')
          gem.set('expires', Date.now() + MAZE_LIFESPAN * 1000);
        const state: GemState = {
          owner: by.serial,
          room: 0,
          done: 0,
          toDo: roll(...ROOM_TASKS[0]!),
          hue: HUES.neutral,
          extreme: false,
          due: engine.now() + 5,
          holding: true,
          last: -1,
        };
        gems.set(gem.serial, state);
        saveGems();
        by.tellCliloc(1113405, by); // Your gem is now active. You may enter the Experimental Room.
      });
    }
    function newHue(gem: Thing): void {
      const state = gems.get(gem.serial);
      if (!state || state.complete || !gem.exists) return;
      const list = ROOM_HUES[state.room]!;
      // Never the same hue twice running: one of the others, drawn straight from them.
      const last = state.last;
      const index =
        list.length > 1 && last !== undefined && last >= 0 && last < list.length
          ? (last + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length
          : Math.floor(Math.random() * list.length);
      state.last = index;
      state.hue = list[index]!;
      state.extreme = isExtreme(state.hue);
      state.due = engine.now() + 4;
      state.holding = false;
      gem.setHue(state.hue);
      saveGems();
    }
    function expel(gem: Thing, who: Being): void {
      const state = gems.get(gem.serial);
      if (!state) return;
      who.tellCliloc(1113400, who, { hue: 0x21 }); // You fail to neutralize the gem in time and are expelled from the room!!
      putOut(who, GEM_ENTRANCE);
      gems.delete(gem.serial);
      saveGems();
      gem.set('active', undefined);
      gem.setHue(HUES.neutral);
    }
    every(0.5, () => {
      if (gems.size === 0) return;
      for (const [serial, state] of [...gems]) {
        const gem = thing(serial);
        if (!gem) {
          gems.delete(serial);
          saveGems();
          continue;
        }
        if (state.complete || state.due > engine.now()) continue;
        // Neutral and waiting: its moment come, it turns.
        if (state.holding) {
          newHue(gem);
          continue;
        }
        const who = gem.holder;
        if (!who) {
          // Set down, it is not put right: it turns worse, and worse still it goes out, to be begun again.
          const worse = EXTREME[state.hue];
          if (state.extreme || worse === undefined) {
            gems.delete(serial);
            gem.set('active', undefined);
            gem.setHue(HUES.neutral);
          } else {
            state.hue = worse;
            state.extreme = true;
            state.last = ROOM_HUES[state.room]!.indexOf(worse);
            state.due = engine.now() + 4;
            gem.setHue(worse);
          }
          saveGems();
          continue;
        }
        const room = who.map === MAP ? roomAt(who.x, who.y) : -1;
        const floor = room === state.room ? floorHueAt(room, who.x, who.y) : undefined;
        const next = revertedBy(state.hue, floor);
        if (next !== undefined) {
          if (state.extreme && next !== HUES.neutral) {
            // Brought back from its extreme colour: a whole step, as putting it right is.
            state.done += 1;
            state.hue = next;
            state.extreme = false;
            state.last = ROOM_HUES[state.room]!.indexOf(next);
            state.due = engine.now() + 4;
            gem.setHue(next);
            who.sound(0x51);
          } else {
            state.done += 1;
            state.extreme = false;
            state.holding = true;
            state.hue = HUES.neutral;
            gem.setHue(HUES.neutral);
            if (state.done < state.toDo) {
              state.due = engine.now() + 4;
              who.sound(0x51);
            }
          }
          if (state.done >= state.toDo) {
            if (state.room === 2) {
              state.complete = true;
              state.holding = true;
              gem.setHue(HUES.neutral);
              who.sound(0x1ff);
              who.tellCliloc(1113403, who, { hue: 0x21 }); // Congratulations!! The last room has been unlocked!! Hurry through to claim your reward!
              shard.emit('gem', { ...engine.describe(who) });
            } else {
              state.room++;
              state.done = 0;
              state.toDo = roll(...ROOM_TASKS[state.room]!);
              state.holding = true;
              state.last = -1;
              state.due = engine.now() + 20;
              who.sound(0x1ff);
              who.tellCliloc(1113402, who, { hue: 0x21 }); // The next room has been unlocked! Hurry through the door before your gem's state changes again!
            }
          }
          saveGems();
          continue;
        }
        if (state.extreme) {
          if (who.isStaff) {
            who.tell('As staff, you get another chance!');
            state.due = engine.now() + 4;
          } else expel(gem, who);
          saveGems();
          continue;
        }
        const worse = EXTREME[state.hue];
        if (worse !== undefined) {
          state.hue = worse;
          state.extreme = true;
          state.last = ROOM_HUES[state.room]!.indexOf(worse);
          gem.setHue(worse);
          who.tellCliloc(1113401, who, { hue: 0x21 }); // The state of your gem worsens!!
        }
        state.due = engine.now() + 4;
        saveGems();
      }
    });
    /** Which room a gem lets its bearer through the door out of, if any: the first always, the rest once reached. */
    function gemOpens(who: Being, room: number): boolean {
      if (who.isStaff) return true;
      for (const [serial, state] of gems) {
        const gem = thing(serial);
        if (!gem || gem.holder?.serial !== who.serial) continue;
        const reached = state.complete ? 3 : state.room;
        if (room === 0 || reached >= room) return true;
      }
      return false;
    }
    const gemDoorRoom = (door: Thing): number | undefined => {
      const room = door.data['gemRoom'];
      return typeof room === 'number' ? room : undefined;
    };
    forbid('use', (by, door) => {
      const room = gemDoorRoom(door);
      if (room === undefined || gemOpens(by, room)) return undefined;
      const hasGem = !!carries(by, 'experimental gem');
      return hasGem
        ? 'You have not yet earned access to that room!' // 1113411
        : 'You must have an active Experimental Gem to enter that room.'; // 1113410
    });
    forbid('step', (who, to) => {
      if (to.map !== MAP || who.isStaff) return undefined;
      const door = GEM_DOORS.find((one) => one.spot.x === to.x && one.spot.y === to.y);
      if (!door || gemOpens(who, door.room)) return undefined;
      return { quiet: true };
    });
    forbid('creatureStep', (who, to) => {
      if (to.map !== MAP || who.isPlayer || who.masterSerial === undefined) return undefined;
      return inRect(GEM_ROOMS_AREA, to.x, to.y) ? true : undefined;
    });
    function gemRoomsStep(who: Being): void {
      if (who.map !== MAP || who.isStaff || !inRect(GEM_ROOMS_AREA, who.x, who.y)) return;
      if (roomAt(who.x, who.y) < 0) return;
      if (!who.isPlayer) {
        if (who.masterSerial === undefined) return;
        putOut(who, GEM_EXPELLED);
        shard.being(who.masterSerial)?.tellCliloc(1113472); // Your pet has been kicked out of the room. This is not a stable!
        return;
      }
      if (!carries(who, 'experimental gem')) putOut(who, GEM_EXPELLED);
    }
    function useChest(chest: Thing, by: Being): void {
      const spot = chest.spot;
      if (!spot || by.distanceTo(spot) > 2) return;
      const gem = carries(by, 'experimental gem');
      const state = gem ? gems.get(gem.serial) : undefined;
      if (!gem || !state?.complete) return;
      claim(gem, by);
    }
    function giveToChest(chest: Thing, given: Thing, by: Being): boolean {
      const spot = chest.spot;
      if (given.kind !== 'experimental gem' || !spot || by.distanceTo(spot) > 2) return false;
      if (!gems.get(given.serial)?.complete) return false;
      claim(given, by);
      return true;
    }
    function claim(gem: Thing, by: Being): void {
      gems.delete(gem.serial);
      saveGems();
      const owner = shard.being(Number(gem.data['owner'] ?? by.serial)) ?? by;
      wait('gemWaits', owner);
      gem.remove();
      const total = EXPERIMENTAL_PRIZES.reduce((sum, [, weight]) => sum + weight, 0);
      let pick = Math.random() * total;
      const prize =
        EXPERIMENTAL_PRIZES.find(([, weight]) => (pick -= weight) < 0)?.[0] ?? 'stalagmite';
      by.give(prize, 1) ?? by.drop(prize, 1);
    }

    // ---- lifespans -----------------------------------------------------------------------

    const LASTING = new Set([
      ...KEY_COPIES,
      'golden compass',
      'underworld puzzle board',
      'magic key',
      'copper puzzle key',
      'gold puzzle key',
      'maze puzzle board',
      'mastermind puzzle board',
      'experimental gem',
    ]);
    const within = (container: Thing | undefined): Thing[] =>
      (container?.contents() ?? []).flatMap((one) => [
        one,
        ...(one.isContainer ? within(one) : []),
      ]);
    every(10, () => {
      const now = Date.now();
      for (const who of shard.players())
        for (const one of [...within(who.pack), ...within(who.bankBox)]) {
          if (!one.kind || !LASTING.has(one.kind)) continue;
          const expires = one.data['expires'];
          if (typeof expires !== 'number' || expires > now) continue;
          if (one.kind === 'magic key') {
            expireMagicKey(one, who);
            continue;
          }
          if (one.kind === 'experimental gem') {
            const owner = shard.being(Number(one.data['owner'] ?? who.serial)) ?? who;
            if (one.data['active'] === true) wait('gemWaits', owner);
            gems.delete(one.serial);
            saveGems();
          }
          who.tellCliloc(1072515, undefined, { args: `#${Number(one.data['cliloc'] ?? 1113380)}` }); // The ~1_name~ expired...
          one.remove();
          if (one.kind === 'golden compass') {
            closeCompass.get(who.serial)?.();
            closeCompass.delete(who.serial);
          }
        }
    });

    // ---- stepping about -------------------------------------------------------------------

    onArrive((who) => {
      if (!sa() || who.map !== MAP) return;
      if (who.isPlayer) {
        hints(who);
        mazeStep(who);
        // One who comes near a vine wall from outside notices something odd about it.
        const b = built();
        if (b)
          VINE_WALLS.forEach((wall, i) => {
            const spot = wall.spot;
            if (who.x <= spot.x || who.distanceTo(spot) > 3 || burnt.has(i)) return;
            const key = `${who.serial} vines ${i}`;
            if ((hinted.get(key) ?? 0) > engine.now()) return;
            hinted.set(key, engine.now() + 30);
            who.tellCliloc(1111665); // You notice something odd about the vines covering the wall.
          });
      }
      gemRoomsStep(who);
    });
    onDeath((victim, killer) => {
      if (!sa()) return;
      if (victim.isPlayer) {
        if (victim.map === MAP && inMaze(victim.x, victim.y) && !victim.isStaff)
          engine.later(3, () => !victim.gone && backToTheMouth(victim));
        return;
      }
      if (victim.kind === 'tyballsshadow' && victim.map === MAP) {
        const looters = lootersOf(victim);
        const pool = looters.length > 0 ? looters : killer?.isPlayer ? [killer] : [];
        if (pool.length > 0) oneOf(pool).give('yellow key', 1);
      }
      const l = lair();
      if (l && victim.serial === l.navrey && victim.kind === 'navrey') {
        setPillars('off');
        delete l.navrey;
        l.back = Date.now() + 10 * 60_000;
        saveLair(l);
        shard.emit('navrey', { slain: true, ...engine.describe(victim) });
        for (const who of lootersOf(victim)) {
          if (!ml()?.holds(who, 'green with envy')) continue;
          who.give('eye of navrey', 1) ?? who.drop('eye of navrey', 1);
          who.tellCliloc(1095155); // As Navrey Night-Eyes dies, you find and claim one of her eyes as proof of her demise.
        }
      }
    });
    onLogin((who) => {
      if (who.saved['webbed'] === true) {
        if (who.frozen) who.setFrozen(false);
        who.save('webbed', undefined);
        hideBuffs(who, 'webbing');
      }
      // Back in the maze with the compass, its window is before them again.
      if (sa() && inMazeNow(who) && carries(who, 'golden compass')) showCompass(who);
    });
    // What is kept of a player while they are about goes as they leave the game: a window shown them is never answered then.
    onLogout((who) => {
      closeCompass.delete(who.serial);
      mazeSeen.delete(who.serial);
      for (const key of [...hinted.keys()])
        if (key.startsWith(`${who.serial} `)) hinted.delete(key);
    });

    // After a restart, what waited on a moment of the game's own clock is put right: the vines are back over
    // their walls, and a wall caught slid aside stands shut. (A web is never saved.)
    engine.later(1, () => {
      const b = built();
      if (!b) return;
      const shut = (wall: Thing | undefined, graphic: number): void => {
        if (!wall || sliding.has(wall.serial)) return;
        if (wall.hidden) wall.setHidden(false);
        if (wall.graphic !== graphic) engine.setGraphic(wall, graphic);
      };
      b.vines.forEach((serial, i) => {
        const vines = thing(serial);
        if (vines?.hidden && !burnt.has(i)) vines.setHidden(false);
      });
      b.vineWalls.forEach((serial, i) => shut(thing(serial), VINE_WALLS[i]!.graphic));
      for (const wall of SECRET_WALLS)
        for (const one of shard.thingsAt({ map: MAP, x: wall.spot.x, y: wall.spot.y }))
          if (one.kind === 'underworld secret wall') shut(one, wall.graphic);
    });

    // ---- for staff -----------------------------------------------------------------------

    function status(): unknown {
      const b = built();
      const l = lair();
      const navrey = navreyNow();
      return {
        placed: b !== undefined,
        things: b ? b.all.filter((serial) => thing(serial)).length : 0,
        vinesBurnt: [...burnt.keys()],
        kept:
          b?.kept.map((one) => ({ kind: one.kind, lying: thing(one.serial) !== undefined })) ?? [],
        traps:
          b?.traps.map((one) => ({ ...one.spot, armed: thing(one.serial) !== undefined })) ?? [],
        navrey: {
          alive: navrey !== undefined,
          serial: navrey?.serial ?? null,
          back: l?.back ? new Date(l.back).toISOString() : null,
          pillars: (b?.pillars ?? []).map((serial, i) => ({
            seconds: 3 * (l?.turns[i] ?? 1),
            state:
              thing(serial)?.data['cool'] === true
                ? 'cool'
                : pillarHot.has(serial)
                  ? 'hot'
                  : 'ready',
          })),
          raining,
          webs: webs.size,
        },
        gems: [...gems].map(([serial, state]) => ({
          serial,
          owner: state.owner,
          room: state.room + 1,
          done: state.done,
          of: state.toDo,
          complete: state.complete === true,
        })),
        waiting: {
          mazePuzzle: Object.values(waits('mazeWaits')).filter((until) => until > Date.now())
            .length,
          experimentalRoom: Object.values(waits('gemWaits')).filter((until) => until > Date.now())
            .length,
        },
      };
    }

    command('underworld', {
      help: "places the Underworld's secret rooms, the Tripartite Key's fragments, the Maze of Death, Navrey's lair, the Puzzle Room and the Experimental Room; with remove takes them away; with status says how they stand",
      usage: 'underworld [remove | status]',
      access: 'gm',
      run(by, args) {
        if (args[0] === 'remove')
          return by.tell(`Took away ${remove()} of the Underworld's things.`);
        if (args[0] === 'status') return by.tell(JSON.stringify(status()));
        const made = generate();
        by.tell(
          made > 0
            ? `Placed ${made} of the Underworld's things.`
            : "The Underworld's things stand already, or Ter Mur is not open.",
        );
      },
    });

    provide('underworld', {
      generate,
      remove,
      status,
      ownsKinds: () => (sa() ? ['navrey'] : []),
      useAcid,
      useVineWall,
      useSecretWall,
      useSwitch,
      copyFragment,
      joinKey,
      useTripartiteKey,
      useCompass,
      readMap,
      usePuzzleBox,
      usePuzzleBoard: (board: Thing, by: Being) => usePuzzleBoard(board, by),
      usePillar,
      stepWeb,
      web,
      burnWeb,
      takeMagicKey,
      usePuzzleRoomBox,
      useMazeBoard: (board: Thing, by: Being) => useMazeBoard(board, by),
      useMastermindBoard: (board: Thing, by: Being) => useMastermindBoard(board, by),
      stepPuzzleTeleporter,
      useGem,
      useChest,
      giveToChest,
    } satisfies Underworld);
  },
  {
    since: 'sa',
    about:
      "The Underworld's secrets, from Stygian Abyss on: the Tripartite Key's secret rooms and fragments, quest hints, the Maze of Death and its puzzle, Navrey Night-Eyes' lair, the Puzzle Room and the Experimental Room.",
  },
);

/** Sir Wilber's instructions for the Puzzle Room. */
const PUZZLE_BOOK_PAGES: readonly (readonly string[])[] = [
  [
    'Greetings Traveler!',
    'I would like to invite',
    'you to a little game.',
    'See the magic key? It',
  ],
  [
    'will grant you access to',
    'the Puzzle Room. Be advised',
    'that once you take the key,',
    'you will have no more than',
    '30 minutes to enter the room',
  ],
  [
    'and solve the puzzles. If',
    'you fail, you will be',
    'expelled and all your',
    'progress will be lost!',
    'There are 3 puzzle chests.',
    'Two of them must be completed',
    'first to unlock the third.',
  ],
  [
    'If successful, you will get a',
    'special item required to enter',
    'my other playground should you',
    'discover its location within',
    'the underworld!!',
  ],
];
/** Sir Wilber's instructions for the Experimental Room. */
const GEM_BOOK_PAGES: readonly (readonly string[])[] = [
  [
    'Hello again!',
    'This is Part II of my',
    'experiment. Beyond these',
    'doors is a challenge for',
    'those carrying an',
    'Experimental Gem.',
  ],
  [
    'INSTRUCTIONS:',
    'Activate the Gem to start',
    'the self-destruct timer.',
    'You have 30 minutes to',
    'reach the final room.',
  ],
  [
    'Each room has colored',
    'areas matching various states:',
    'White = Cold',
    'Pink = Warm',
    'Blue = Freezing',
    'Red = Blazing',
  ],
  [
    'Green = Poison',
    'Orange = Cure',
    'Dark Green = Lethal',
    'Brown = Greater Cure',
    "Your gem's state will cycle",
    'randomly through these',
  ],
  [
    'colors. Each time the gem',
    'shifts, you must enter the',
    'colored region that will',
    'bring your gem back to neutral',
    'state (grey).',
  ],
  [
    'Failing when the gem reaches',
    'the extreme of any state gets you',
    'expelled from the room and you',
    'will have to start over. The',
    'self-destruct',
  ],
  [
    'timer will not reset. Once you',
    'reach the final room, place your',
    'gem in the box to receive',
    'your reward.',
  ],
];
