import {
  item,
  system,
  type Being,
  type EraKey,
  type Spot,
  type Thing,
} from '@uojs/server/scripting';
import {
  Sheet,
  accessWindow,
  noticeSheet,
  noticeThen,
  previews,
  sample,
  windowKind,
  type Choice,
  type NoticeOptions,
} from '../_ui/index.ts';
import { foundationOf, isBuildingPiece, isStairMulti } from './_foundations.ts';
import { bankBalance, payFromBank, payIntoBank } from '../economy/_bank.ts';

/**
 * Houses built to their owner's own design, from Age of Shadows on, with
 * house teleporters and the Customize page of the house's sign.
 *
 * A foundation is bought with the architect's placement tool (houses.ts),
 * a bare plot of two or three storeys with a row of steps along its south
 * edge, its sign hanging from a post at its south-west corner. Its owner opens
 * the design tool from the sign ("Customize This House"): whatever is locked
 * down, secured or added on is put out of the way, everyone else and
 * everything loose is put out of doors, and the owner walks the plot hidden,
 * through walls, one floor at a time, while the client's own tool places
 * walls, floors, doors, windows, stairs and teleporters. What may be placed
 * is what the era allows (_foundations.ts): before Samurai
 * Empire no roofs (the client's roof commands are refused), from it on also
 * its pieces, roofs among them, and its Japanese and sliding doors. Staff may
 * place anything, roofs in any era.
 *
 * The design being worked on is kept apart from the house as it stands: the
 * client may back it up and restore the backup, clear it to the bare plot,
 * revert it to the house as it stands, or commit it. Committing costs 500
 * gold from the bank for every piece more than the house has now (and gives
 * 500 back for every piece fewer), shown first in a window to confirm; then the
 * doors and teleporters of the design become real doors and teleporters, the
 * house stands as designed for everyone, and what was put away comes back
 * where it was, or, where the new walls leave it no room, into the house's
 * moving crate (houses.ts; an add-on as its deed). Closing the tool without
 * committing leaves the house as it was. Leaving the game (or the server
 * stopping) closes it the same way, and the designer is put out of doors,
 * below the sign, as they come back.
 *
 * While designing, the owner cannot speak (1061925), cast, use things, or
 * harm or help anyone, nor be harmed or helped (1062206).
 *
 * From the sign the owner also changes the foundation's style, the hanger
 * the sign hangs from, and the post that holds it, which stands only where no
 * wall does, each from a page of the sign's own window (houses.ts). Five
 * styles and thirty posts from Age of Shadows; from Mondain's Legacy seven
 * styles and five posts more (elven, marble, crystal and shadow), from
 * Stygian Abyss three and six more (gargish and gothic), from Time of
 * Legends two and two more (the Jungle and Shadowguard bricks).
 *
 * Teleporters built into a design come in pairs of the same tile: stepping
 * onto one and staying on it for a second carries you, and your pets, to the
 * other, if the house lets you in and the teleporter's access level does
 * (1115577); the owner sets that level from its menu (Set Secure Level).
 *
 * What is ours, or left out:
 * - Doors of a pair (a double door) open and shut together.
 * - A player vendor standing where a new wall goes is moved to the nearest
 *   open floor of the house, or out of doors, rather than taken into the
 *   house's keeping to be had back from the owner's "Get Vendor" menu.
 * - Only this house's doors, sign and post are hidden from the designer,
 *   not other houses.
 * - The "heat of battle" check on teleporters is the later one: whoever is
 *   fighting someone cannot use one (1071514).
 * - The house teleporter tiles sold in the Ultima Store and the custom house
 *   contest's foundations are left out.
 *
 * Offered as "house-design".
 */

/** A piece of a design: a graphic, placed from the house's centre. */
interface Piece {
  graphic: number;
  x: number;
  y: number;
  z: number;
}
/** One state of a design: its pieces, the doors and teleporters taken out of them (in the house as it stands), and its revision. */
interface State {
  pieces: Piece[];
  fixtures: Piece[];
  revision: number;
}
type Style =
  | 'darkwood'
  | 'lightwood'
  | 'dungeon'
  | 'brick'
  | 'stone'
  | 'elvengrey'
  | 'elvennatural'
  | 'simplemarble'
  | 'plainmarble'
  | 'ornatemarble'
  | 'crystal'
  | 'shadow'
  | 'gargishgreen'
  | 'gargishtwotone'
  | 'gothic'
  | 'jungle'
  | 'shadowguard';
/** What is put out of the way while a house is designed: by serial, where it was from the house's centre, and who had it locked down. */
interface Put {
  serial: number;
  dx: number;
  dy: number;
  z: number;
  kind: 'item' | 'addon' | 'vendor';
}
/** What is kept of each foundation, by the house's serial. */
interface FoundationRecord {
  style: Style;
  lastRevision: number;
  current: State;
  design: State;
  backup: State;
  /** The sign's hanger and post, statics of the house's; the post only where no wall stands. */
  hanger: number;
  post?: number;
  postGraphic: number;
  /** The doors and teleporters of the house as it stands, by serial. */
  fixtures: number[];
  /** Who is designing it now, and what was put away for them. */
  designer?: number;
  put?: Put[];
}

/** The pieces of each style's border. */
const STYLES: Readonly<
  Record<Style, { east: number; south: number; post: number; corner: number }>
> = {
  darkwood: { corner: 0x0014, east: 0x0015, south: 0x0016, post: 0x0017 },
  lightwood: { corner: 0x00bd, east: 0x00be, south: 0x00bf, post: 0x00c0 },
  dungeon: { corner: 0x02fd, east: 0x02ff, south: 0x02fe, post: 0x0300 },
  brick: { corner: 0x0041, east: 0x0043, south: 0x0042, post: 0x0044 },
  stone: { corner: 0x0065, east: 0x0064, south: 0x0063, post: 0x0066 },
  elvengrey: { corner: 0x2df7, east: 0x2df9, south: 0x2dfa, post: 0x2df8 },
  elvennatural: { corner: 0x2dfb, east: 0x2dfd, south: 0x2dfe, post: 0x2dfc },
  simplemarble: { corner: 0x2bc7, east: 0x2cef, south: 0x2cf0, post: 0x2bc8 },
  plainmarble: { corner: 0x2dc3, east: 0x2dcf, south: 0x2dd0, post: 0x2dc6 },
  ornatemarble: { corner: 0x2bad, east: 0x2bb9, south: 0x2bba, post: 0x2bb0 },
  crystal: { corner: 0x3672, east: 0x3671, south: 0x3670, post: 0x3673 },
  shadow: { corner: 0x3676, east: 0x3675, south: 0x3674, post: 0x3677 },
  gargishgreen: { corner: 0x41a6, east: 0x41a8, south: 0x41a7, post: 0x419e },
  gargishtwotone: { corner: 0x415c, east: 0x4166, south: 0x4167, post: 0x415f },
  gothic: { corner: 0x4b08, east: 0x4b00, south: 0x4afa, post: 0x4b06 },
  jungle: { corner: 0x9abe, east: 0x9ac0, south: 0x9abf, post: 0x9ac1 },
  shadowguard: { corner: 0x9bd0, east: 0x9bd2, south: 0x9bd1, post: 0x9bd3 },
};
/**
 * The styles in the order of the sign's Change Foundation Style page, with the picture of each (its corner) and the
 * expansion that brought it. Each later one's pieces are of the client's building sets of its expansion (the
 * feature each needs in the client's walls.txt): the elven and marble ones and Crystal and Shadow of Mondain's Legacy,
 * the gargish ones and Gothic of Stygian Abyss, the Jungle and Shadowguard bricks of Time of Legends.
 */
const STYLE_CHOICES: readonly (readonly [Style, number, EraKey])[] = [
  ['darkwood', 20, 'aos'],
  ['lightwood', 189, 'aos'],
  ['dungeon', 765, 'aos'],
  ['brick', 65, 'aos'],
  ['stone', 101, 'aos'],
  ['elvengrey', 11767, 'ml'],
  ['elvennatural', 11771, 'ml'],
  ['simplemarble', 11207, 'ml'],
  ['plainmarble', 11715, 'ml'],
  ['ornatemarble', 11181, 'ml'],
  ['crystal', 13938, 'ml'],
  ['shadow', 13942, 'ml'],
  ['gargishgreen', 16806, 'sa'],
  ['gargishtwotone', 16732, 'sa'],
  ['gothic', 19208, 'sa'],
  ['jungle', 39614, 'tol'],
  ['shadowguard', 39888, 'tol'],
];
const HANGERS = [2968, 2970, 2972, 2974, 2976, 2978];
/** The signposts, in the order of the sign's Change Signpost page, with the expansion that brought each (as the styles). */
const POSTS: readonly (readonly [number, EraKey])[] = [
  ...[
    9, 29, 54, 90, 147, 169, 177, 204, 251, 257, 263, 298, 347, 353, 424, 441, 466, 514, 553, 600,
    601, 602, 603, 660, 666, 672, 898, 970, 974, 982,
  ].map((graphic) => [graphic, 'aos'] as const),
  ...[11212, 11720, 11186, 13788, 13849].map((graphic) => [graphic, 'ml'] as const),
  ...[17190, 16796, 16733, 16663, 20758, 19214].map((graphic) => [graphic, 'sa'] as const),
  ...[39603, 39809].map((graphic) => [graphic, 'tol'] as const),
];
/** What the sign's Customize page offers to choose from: a hanger, a signpost, a foundation style, by their pictures. */
export type DesignPick = 'hangers' | 'posts' | 'styles';
const SIGN = 0x0bd2;
const STEP = 0x0751;
const DIRT = 0x31f4;
/** What committing costs for each piece more than the house has now (there is no other charge for customizing from Age of Shadows on). */
const PER_PIECE = 500;

/** The stair blocks, the stairs in north, west, south, east order from a first, and its other stairs (in that order, four by four). */
const STAIR_BLOCKS = new Set([
  0x3ee, 0x709, 0x71e, 0x721, 0x738, 0x750, 0x76c, 0x788, 0x7a3, 0x7ba, 0x35d2, 0x3609, 0x4317,
  0x4318, 0x4b07, 0x7807, 0x9aea, 0x9b4f,
]);
const STAIR_SEQUENCES = [0x3ef, 0x70a, 0x722, 0x739, 0x751, 0x76d, 0x789, 0x7a4, 0x9b50, 0x9aeb];
const STAIR_IDS = [
  0x71f, 0x736, 0x737, 0x749, 0x35d4, 0x35d3, 0x35d6, 0x35d5, 0x360b, 0x360a, 0x360d, 0x360c,
  0x4360, 0x435e, 0x435f, 0x4361, 0x435c, 0x435a, 0x435b, 0x435d, 0x4364, 0x4362, 0x4363, 0x4365,
  0x4b05, 0x4b04, 0x4b34, 0x4b33, 0x7809, 0x7808, 0x780a, 0x780b, 0x7bb, 0x7bc, 0x9aeb, 0x9aec,
  0x9aed, 0x9b50, 0x9aee, 0x9b51, 0x9b52, 0x9b53,
];

/** The fixtures: the graphics that become doors and teleporters when a design is committed. */
const FIXTURE_RANGES: readonly [number, number][] = [
  [0x675, 0x6f5],
  [0x314, 0x364],
  [0x824, 0x834],
  [0x839, 0x849],
  [0x84c, 0x85c],
  [0x866, 0x876],
  [0x0e8, 0x0f8],
  [0x1fed, 0x1ffd],
  [0x181d, 0x1829],
  // Samurai Empire's doors.
  [0x241f, 0x2421],
  [0x2423, 0x2425],
  [0x2a05, 0x2a1d],
];
const isFixture = (graphic: number): boolean =>
  FIXTURE_RANGES.some(([low, high]) => graphic >= low && graphic < high);
const isTeleporter = (graphic: number): boolean => graphic >= 0x181d && graphic < 0x1829;
/** Which door faces which across a double door, and where: by facing, the facing of its other half and how far off it is. */
const DOOR_LINKS: readonly [facing: number, dx: number, dy: number][] = [
  [1, 1, 0],
  [0, -1, 0],
  [3, 1, 0],
  [2, -1, 0],
  [5, 0, -1],
  [4, 0, 1],
  [7, 0, -1],
  [6, 0, 1],
  // Samurai Empire's sliding doors: south-west and south-east, west-south and west-north.
  [9, 1, 0],
  [8, -1, 0],
  [11, 0, -1],
  [10, 0, 1],
];
const doorFacing = (graphic: number): number | undefined => {
  const base = [
    0x675, 0x685, 0x695, 0x6a5, 0x6b5, 0x6c5, 0x6d5, 0x6e5, 0x84c, 0x824, 0x839, 0x866, 0x1fed,
    0x0e8, 0x314, 0x324, 0x334, 0x344, 0x354,
  ].find((one) => graphic >= one && graphic < one + 16);
  if (base !== undefined) return ((graphic - base) >> 1) % 8;
  // Samurai Empire's: two Japanese doors of one facing each, and sliding doors.
  if (graphic >= 0x241f && graphic < 0x2421) return 5;
  if (graphic >= 0x2423 && graphic < 0x2425) return 0;
  if (graphic >= 0x2a05 && graphic < 0x2a1d) return (((graphic - 0x2a05) >> 1) % 4) + 8;
  return undefined;
};

type SecureLevel = 'owner' | 'co-owner' | 'friend' | 'anyone';
/** A teleporter's levels, in the client's words. */
const LEVELS: readonly Choice<SecureLevel>[] = [
  ['owner', 1061277], // Owner Only
  ['co-owner', 1061278], // Co-Owners
  ['friend', 1061279], // Friends
  ['anyone', 1061626], // Anyone
];

const ACCESS_WINDOW = windowKind(0x6f42, import.meta.url, "a house teleporter's Set Access");
const NOTICE_WINDOW = windowKind(0x6f44, import.meta.url, 'customizing refused: vendors rented');

// ---- the windows, drawn from what they show ------------------------------------------

/** What committing a design comes to: the bank balance, what the house is worth now, and after. */
interface CommitView {
  balance: number;
  old: number;
  now: number;
}

/** The window that asks to confirm a commit, with its cost, as the game draws it. */
function commitSheet({ balance, old, now }: CommitView): Sheet<'okay' | 'cancel'> {
  const sheet = new Sheet<'okay' | 'cancel'>({ width: 320, height: 320, frame: 5054, at: [50, 50] })
    .tiled(10, 10, 300, 20, 2624)
    .tiled(10, 40, 300, 240, 2624)
    .tiled(10, 290, 300, 20, 2624)
    .alpha(10, 10, 300, 300)
    .cliloc(10, 10, 300, 20, 1062060, 32736) // <CENTER>COMMIT DESIGN</CENTER>
    // What committing does, or that the bank cannot pay for it.
    .cliloc(10, 40, 300, 140, now - old <= balance ? 1061898 : 1061903, {
      color: 1023,
      scroll: true,
    })
    .cliloc(10, 190, 150, 20, 1061902, 32736) // Bank Balance:
    .text(170, 190, String(balance), 55)
    .cliloc(10, 215, 150, 20, 1061899, 1023) // Old Value:
    .text(170, 215, String(old), 90)
    .cliloc(10, 235, 150, 20, 1061900, 1023) // Cost To Commit:
    .text(170, 235, String(now), 90);
  if (now - old < 0)
    sheet
      .cliloc(10, 260, 150, 20, 1062059, 992) // Your Refund:
      .text(170, 260, String(old - now), 70);
  else
    sheet
      .cliloc(10, 260, 150, 20, 1061901, 31744) // Your Cost:
      .text(170, 260, String(now - old), 40);
  return sheet
    .button(10, 290, 'okay', [4005, 4007])
    .cliloc(45, 290, 55, 20, 1011036, 32767) // OKAY
    .button(170, 290, 'cancel', [4005, 4007])
    .cliloc(195, 290, 55, 20, 1011012, 32767); // CANCEL
}

/** A teleporter's Set Access, as the game's houses set what is secured: 20 taller from Samurai Empire on. */
const accessSheet = (now: SecureLevel, owner: string, se: boolean) =>
  accessWindow<SecureLevel>({
    look: 'house',
    kind: ACCESS_WINDOW,
    // Anyone 20 lower from Samurai Empire on, where the game's window leaves room for Guild Members.
    choices: LEVELS.map(([level, cliloc], i): Choice<SecureLevel> =>
      level === 'anyone' && se ? [level, cliloc, 70 + (i + 1) * 20] : [level, cliloc],
    ),
    now,
    owner,
    extra: se ? 20 : 0,
  });

/** Customizing refused while vendors are rented out in the house. */
const VENDORS_NOTICE: NoticeOptions = {
  title: { cliloc: 1060637 }, // <CENTER>NOTICE</CENTER>
  text: { cliloc: 1062395 }, // You cannot perform this action while you still have vendors rented out in this house.
  kind: NOTICE_WINDOW,
};

previews(
  'house design commit',
  {
    'a cost, paid from the bank': () => commitSheet({ balance: 60_000, old: 33_000, now: 37_500 }),
    'too little in the bank': () => commitSheet({ balance: 0, old: 0, now: 1000 }),
    'a refund': () => commitSheet({ balance: 4000, old: 1000, now: 0 }),
  },
  {
    description:
      'Committing a design from the design tool: 500 gold for each piece more than the house has now, and 500 back for each fewer.',
    file: import.meta.url,
  },
);

previews(
  'house teleporter set access',
  {
    'before Samurai Empire': () => accessSheet('anyone', sample.name(0), false),
    'from Samurai Empire': () => accessSheet('friend', sample.name(0), true),
  },
  {
    description: "Who may use a house teleporter, set by the house's owner from its menu.",
    file: import.meta.url,
  },
);

previews(
  'customize refused',
  { 'vendors rented out': () => noticeSheet(VENDORS_NOTICE) },
  {
    description: 'Customize This House, refused while the house has vendors rented out in it.',
    file: import.meta.url,
  },
);

/** What the houses system answers this one. */
interface Houses {
  owns(by: Being, house: number): boolean;
  coOwns(by: Being, house: number): boolean;
  befriends(by: Being, house: number): boolean;
  isPublic(house: number): boolean;
  bans(by: Being, house: number): boolean;
  hasAccess(by: Being, house: number): boolean;
  priceOf(house: number): number;
  setPrice(house: number, price: number): void;
  /** What is locked down or secure in a house and lies on its floor, and its trash barrel. */
  keptIn(house: number): Thing[];
  /** Lets something locked down or secure go, and puts it in the house's moving crate. */
  toCrate(house: number, thing: Thing): void;
  banSpotOf(house: number): Required<Spot> | undefined;
}
interface Addons {
  /** The pieces of each add-on of a house. */
  ofHouse(house: number): Thing[][];
  takeOff(
    piece: Thing,
    settle?: boolean,
  ): { deed: string; hue: number; deedData?: Record<string, unknown> } | undefined;
}
interface Vendors {
  /** The player vendors and barkeepers standing in a house. */
  standingIn(house: number): Being[];
  /** Whether a house has vendors rented out in it. */
  rentedIn(house: number): boolean;
  /** Rental contracts standing in a house. */
  contractsIn(house: number): Thing[];
}

/** A design's pieces, with the rules for adding and taking away, within the grid of its foundation and its row of steps. */
class Plan {
  pieces: Piece[];
  readonly bounds: { minX: number; minY: number; maxX: number; maxY: number };
  private readonly info: (graphic: number) => { height: number; roof: boolean };
  constructor(
    pieces: readonly Piece[],
    bounds: { minX: number; minY: number; maxX: number; maxY: number },
    info: (graphic: number) => { height: number; roof: boolean },
  ) {
    this.pieces = pieces.map((piece) => ({ ...piece }));
    this.bounds = bounds;
    this.info = info;
  }
  get width(): number {
    return this.bounds.maxX - this.bounds.minX + 1;
  }
  get height(): number {
    return this.bounds.maxY - this.bounds.minY + 1;
  }
  inGrid(x: number, y: number): boolean {
    const ax = x - this.bounds.minX;
    const ay = y - this.bounds.minY;
    return ax >= 0 && ax < this.width && ay >= 0 && ay < this.height;
  }
  at(x: number, y: number): Piece[] {
    return this.pieces.filter((piece) => piece.x === x && piece.y === y);
  }
  /** Adds a piece in place of what stands at the same height and is of its sort (a floor for a floor, a wall for a wall, a roof for a roof). */
  add(graphic: number, x: number, y: number, z: number): void {
    if (!this.inGrid(x, y)) return;
    const mine = this.info(graphic);
    for (const old of this.at(x, y).reverse()) {
      const theirs = this.info(old.graphic);
      if (old.z === z && theirs.height > 0 === mine.height > 0 && theirs.roof === mine.roof)
        this.remove(old.graphic, x, y, z);
    }
    this.pieces.push({ graphic, x, y, z });
  }
  remove(graphic: number, x: number, y: number, z: number): void {
    const at = this.pieces.findIndex(
      (piece) => piece.graphic === graphic && piece.x === x && piece.y === y && piece.z === z,
    );
    if (at >= 0) this.pieces.splice(at, 1);
  }
  /** Takes away the first piece at a height that stands at least so tall. */
  removeTall(x: number, y: number, z: number, minHeight: number): void {
    const at = this.pieces.findIndex(
      (piece) =>
        piece.x === x &&
        piece.y === y &&
        piece.z === z &&
        this.info(piece.graphic).height >= minHeight,
    );
    if (at >= 0) this.pieces.splice(at, 1);
  }
}

export default [
  system(
    'house-design',
    ({ engine, shard, store, provide, use, forbid, onLogout, onLogin, after }) => {
      const houses = (): Houses | undefined => use<Houses>('houses');
      const recordOf = (house: number): FoundationRecord | undefined =>
        store.get<FoundationRecord>(`foundation:${house}`);
      const keep = (house: number, record: FoundationRecord | undefined): void =>
        record ? store.set(`foundation:${house}`, record) : store.delete(`foundation:${house}`);
      const houseRecord = (serial: number) =>
        engine.allHouses().find((house) => house.serial === serial);
      const info = (graphic: number): { height: number; roof: boolean } => engine.tileInfo(graphic);
      /** The grid of a foundation: its multi's bounds and one more row to the south, for its steps. */
      const gridOf = (
        multi: number,
      ): { minX: number; minY: number; maxX: number; maxY: number } | undefined => {
        const pieces = engine.multiPieces(multi);
        return (
          pieces && {
            minX: pieces.minX,
            minY: pieces.minY,
            maxX: pieces.maxX,
            maxY: pieces.maxY + 1,
          }
        );
      };
      const planOf = (multi: number, state: State): Plan | undefined => {
        const grid = gridOf(multi);
        return grid && new Plan(state.pieces, grid, info);
      };
      const copy = (state: State): State => ({
        pieces: state.pieces.map((piece) => ({ ...piece })),
        fixtures: state.fixtures.map((piece) => ({ ...piece })),
        revision: state.revision,
      });
      const revise = (record: FoundationRecord, state: State): void =>
        void (state.revision = ++record.lastRevision);

      // ---- the bare plot --------------------------------------------------------

      /** A style's border round a foundation. */
      function applyStyle(plan: Plan, style: Style): void {
        const { east, south, post, corner } = STYLES[style];
        const { minX, minY, maxX } = plan.bounds;
        const lastRow = plan.bounds.maxY - 1;
        plan.add(post, minX, minY, 0);
        plan.add(corner, maxX, lastRow, 0);
        for (let x = minX + 1; x <= maxX; x++) {
          plan.add(south, x, minY, 0);
          if (x < maxX) plan.add(south, x, lastRow, 0);
        }
        for (let y = minY + 1; y < lastRow; y++) {
          plan.add(east, minX, y, 0);
          if (y < lastRow - 1) plan.add(east, maxX, y, 0);
        }
      }

      /** The bare plot: the multi's own pieces, the style's border, and steps along the row to the south. */
      function emptyFoundation(multi: number, style: Style): Piece[] {
        const parts = engine.multiPieces(multi);
        const grid = gridOf(multi);
        if (!parts || !grid) return [];
        const plan = new Plan(
          parts.pieces.filter((piece) => piece.graphic !== 1),
          grid,
          info,
        );
        applyStyle(plan, style);
        for (let x = grid.minX + 1; x <= grid.maxX; x++) plan.add(STEP, x, grid.maxY, 0);
        return plan.pieces;
      }

      const isDesigned = (house: number): boolean => recordOf(house) !== undefined;
      const showAsItStands = (house: number, record: FoundationRecord): void =>
        engine.setHouseDesign(house, {
          revision: record.current.revision,
          pieces: record.current.pieces,
        });

      /** A foundation has just been raised (houses.ts): its bare plot, its sign on its hanger, and its post. */
      function founded(houseSerial: number, by: Being): void {
        const house = houseRecord(houseSerial);
        const grid = house && gridOf(house.multi);
        if (!house || !grid) return;
        const style: Style = 'stone';
        const pieces = emptyFoundation(house.multi, style);
        const current: State = { pieces, fixtures: [], revision: 1 };
        const at = {
          map: house.map,
          x: house.x + grid.minX,
          y: house.y + grid.maxY,
          z: house.z + 7,
        };
        const hanger = shard.create(HANGERS[0]!, at);
        const sign = shard.create(SIGN, at);
        if (!hanger || !sign) return;
        for (const one of [hanger, sign]) {
          // Made on the ground, then put at the height the house hangs them.
          one.place(at);
          one.setFixed(true);
          engine.setHouseFitting(houseSerial, one, true);
        }
        const record: FoundationRecord = {
          style,
          lastRevision: 1,
          current,
          design: copy(current),
          backup: copy(current),
          hanger: hanger.serial,
          postGraphic: POSTS[0]![0],
          fixtures: [],
        };
        keep(houseSerial, record);
        showAsItStands(houseSerial, record);
        checkSignpost(houseSerial);
        void by;
      }

      /** A post under the sign's hanger, unless a wall of the house stands there. */
      function checkSignpost(houseSerial: number): void {
        const house = houseRecord(houseSerial);
        const record = recordOf(houseSerial);
        const grid = house && gridOf(house.multi);
        if (!house || !record || !grid) return;
        const [x, y] = [grid.minX, grid.maxY - 1];
        const walled = record.current.pieces.some(
          (piece) =>
            piece.x === x && piece.y === y && piece.z === 7 && info(piece.graphic).height === 20,
        );
        const post = record.post !== undefined ? shard.thing(record.post) : undefined;
        if (walled) {
          if (post) {
            engine.setHouseFitting(houseSerial, post, false);
            post.remove();
          }
          keep(houseSerial, { ...record, post: undefined });
          return;
        }
        const at = { map: house.map, x: house.x + x, y: house.y + y, z: house.z + 7 };
        if (post?.exists) {
          if (post.graphic !== record.postGraphic) engine.setGraphic(post, record.postGraphic);
          post.place(at);
          return;
        }
        const made = shard.create(record.postGraphic, at);
        if (!made) return;
        made.place(at);
        made.setFixed(true);
        engine.setHouseFitting(houseSerial, made, true);
        keep(houseSerial, { ...recordOf(houseSerial)!, post: made.serial });
      }

      // ---- designing ------------------------------------------------------------

      /** Who designs which house, and on which floor. Not saved: a designer who is gone has closed the tool. */
      const designing = new Map<number, { house: number; level: number }>();
      const contextOf = (who: Being): { house: number; level: number } | undefined =>
        designing.get(who.serial);

      const maxLevels = (multi: number): number => {
        const grid = gridOf(multi);
        if (!grid) return 3;
        return grid.maxX - grid.minX + 1 >= 14 || grid.maxY - grid.minY + 1 >= 14 ? 4 : 3;
      };
      const levelZ = (level: number, multi: number): number =>
        ((level < 1 || level > maxLevels(multi) ? 1 : level) - 1) * 20 + 7;

      const sendDesign = (who: Being, houseSerial: number, state: State, asked = true): void =>
        engine.showHouseDesign(
          who,
          houseSerial,
          { revision: state.revision, pieces: state.pieces },
          asked,
        );
      const sendRevision = (who: Being, houseSerial: number, state: State): void =>
        engine.showHouseRevision(who, houseSerial, state.revision);
      /** The house's own things the designer does not see while designing: its doors and teleporters, its sign, hanger and post. */
      const hiddenWhileDesigning = (houseSerial: number): Thing[] => engine.fittingsOf(houseSerial);
      const setWalk = (who: Being, houseSerial: number, level: number): void => {
        const house = houseRecord(houseSerial);
        const grid = house && gridOf(house.multi);
        if (!house || !grid) return;
        engine.setWalkArea(who, {
          map: house.map,
          x1: house.x + grid.minX + 1,
          y1: house.y + grid.minY + 1,
          x2: house.x + grid.maxX,
          y2: house.y + grid.maxY - 1,
          z: house.z + levelZ(level, house.multi),
        });
      };

      /** Designing begins: everything put away or out of doors, and the tool opened. */
      function beginDesign(by: Being, houseSerial: number): void {
        const house = houseRecord(houseSerial);
        const record = recordOf(houseSerial);
        if (!house || !record || by.dead) return;
        if (by.fighting) return by.tellCliloc(1005564, undefined, { hue: 0x22 }); // Wouldst thou flee during the heat of battle??
        if (contextOf(by) || record.designer !== undefined) return by.tellCliloc(1062206); // You cannot do that while customizing a house.
        // Its mannequins go into the moving crate as their deeds, with what they wore (game/features/mannequins/index.ts).
        use<{ houseRedesigned(house: number): void }>('mannequins')?.houseRedesigned(houseSerial);
        const put = putAway(houseSerial);
        putOutOfDoors(houseSerial, by);
        keep(houseSerial, { ...recordOf(houseSerial)!, designer: by.serial, put });
        designing.set(by.serial, { house: houseSerial, level: 1 });
        by.hide();
        engine.teleport(by, { map: house.map, x: house.x, y: house.y, z: house.z + 7 });
        setWalk(by, houseSerial, 1);
        for (const thing of hiddenWhileDesigning(houseSerial)) engine.hideFrom(by, thing, true);
        engine.setHouseDesigning(by, houseSerial, true);
        const now = recordOf(houseSerial)!;
        sendRevision(by, houseSerial, now.design);
        sendDesign(by, houseSerial, now.design);
        engine.announce('house.design.begun', { ...engine.describe(by), house: houseSerial });
      }

      /** What is put away: what is locked down, secure or added on, and the vendors and rental contracts, kept by where they were. */
      function putAway(houseSerial: number): Put[] {
        const house = houseRecord(houseSerial);
        if (!house) return [];
        const put: Put[] = [];
        const record = (thing: Thing | Being, kind: Put['kind']): void => {
          const spot = 'spot' in thing ? thing.spot : thing;
          if (!spot) return;
          put.push({
            serial: thing.serial,
            dx: spot.x - house.x,
            dy: spot.y - house.y,
            z: (spot.z ?? 0) - house.z,
            kind,
          });
        };
        for (const thing of [
          ...(houses()?.keptIn(houseSerial) ?? []),
          ...(use<Vendors>('player-vendors')?.contractsIn(houseSerial) ?? []),
        ]) {
          if (!thing.spot) continue;
          record(thing, 'item');
          thing.setHidden(true);
        }
        for (const pieces of use<Addons>('addons')?.ofHouse(houseSerial) ?? []) {
          for (const piece of pieces) {
            record(piece, 'addon');
            piece.setHidden(true);
          }
        }
        for (const vendor of use<Vendors>('player-vendors')?.standingIn(houseSerial) ?? [])
          record(vendor, 'vendor');
        return put;
      }

      /** Everyone else, and everything loose, out of doors. */
      function putOutOfDoors(houseSerial: number, except?: Being): void {
        const spot = houses()?.banSpotOf(houseSerial);
        const house = houseRecord(houseSerial);
        if (!spot || !house) return;
        const vendors = new Set(
          (use<Vendors>('player-vendors')?.standingIn(houseSerial) ?? []).map((one) => one.serial),
        );
        for (const who of engine.beingsNear({ map: house.map, x: house.x, y: house.y }, 24)) {
          if (
            (except && who.is(except)) ||
            vendors.has(who.serial) ||
            engine.houseAt(who)?.serial !== houseSerial
          )
            continue;
          engine.teleport(who, spot);
        }
        const grid = gridOf(house.multi);
        if (!grid) return;
        for (let x = grid.minX; x <= grid.maxX; x++) {
          for (let y = grid.minY; y <= grid.maxY; y++) {
            for (const thing of shard.thingsAt({
              map: house.map,
              x: house.x + x,
              y: house.y + y,
            })) {
              if (thing.movable && !thing.hidden) thing.place(spot);
            }
          }
        }
      }

      /** Whether something put away still has room where it was, among a design's pieces: nothing of the house's that blocks stands in its way. */
      function fits(
        pieces: readonly Piece[],
        dx: number,
        dy: number,
        z: number,
        height: number,
      ): boolean {
        return !pieces.some((piece) => {
          if (piece.x !== dx || piece.y !== dy) return false;
          const tile = engine.tileInfo(piece.graphic);
          if (!tile.impassable && !tile.wall) return false;
          return piece.z < z + Math.max(height, 1) && piece.z + Math.max(tile.height, 1) > z;
        });
      }

      /** What was put away comes back: where it was, or into the moving crate where there is no room. */
      function restore(houseSerial: number): void {
        const house = houseRecord(houseSerial);
        const record = recordOf(houseSerial);
        if (!house || !record) return;
        const pieces = record.current.pieces;
        const addonsDone = new Set<number>();
        for (const one of record.put ?? []) {
          const at = {
            map: house.map,
            x: house.x + one.dx,
            y: house.y + one.dy,
            z: house.z + one.z,
          };
          if (one.kind === 'vendor') {
            const vendor = shard.being(one.serial);
            if (!vendor) continue;
            if (!fits(pieces, one.dx, one.dy, one.z, 16)) moveVendorOut(vendor, houseSerial);
            continue;
          }
          const thing = shard.thing(one.serial);
          if (!thing?.exists) continue;
          if (one.kind === 'addon') {
            if (addonsDone.has(thing.serial)) continue;
            const add = use<Addons>('addons');
            const all = add
              ?.ofHouse(houseSerial)
              .find((set) => set.some((piece) => piece.serial === thing.serial)) ?? [thing];
            for (const piece of all) addonsDone.add(piece.serial);
            const room = all.every((piece) => {
              const kept = record.put?.find((p) => p.serial === piece.serial);
              return (
                !kept ||
                fits(pieces, kept.dx, kept.dy, kept.z, engine.tileInfo(piece.graphic).height)
              );
            });
            if (room) for (const piece of all) piece.setHidden(false);
            else {
              // What it held is packed with its deed, and what its own system keeps in it is settled first.
              const held = all.flatMap((piece) => piece.contents());
              const taken = add?.takeOff(thing, true);
              for (const one of held) if (one.exists) houses()?.toCrate(houseSerial, one);
              const deed = taken ? shard.create(taken.deed, at) : undefined;
              if (deed) {
                if (taken?.hue) deed.setHue(taken.hue);
                for (const [key, value] of Object.entries(taken?.deedData ?? {}))
                  deed.set(key, value);
                houses()?.toCrate(houseSerial, deed);
              }
            }
            continue;
          }
          thing.setHidden(false);
          if (!fits(pieces, one.dx, one.dy, one.z, engine.tileInfo(thing.graphic).height)) {
            if (thing.data['trash'] === true) thing.remove();
            else houses()?.toCrate(houseSerial, thing);
          }
        }
        const now = recordOf(houseSerial);
        if (now) keep(houseSerial, { ...now, put: undefined, designer: undefined });
      }

      /** A vendor whose spot a wall now fills: to the nearest open floor of the house, or out of doors. */
      function moveVendorOut(vendor: Being, houseSerial: number): void {
        const house = houseRecord(houseSerial);
        const record = recordOf(houseSerial);
        const grid = house && gridOf(house.multi);
        if (!house || !record || !grid) return;
        let best: Required<Spot> | undefined;
        let bestDistance = Infinity;
        for (let x = grid.minX + 1; x <= grid.maxX - 1; x++) {
          for (let y = grid.minY + 1; y <= grid.maxY - 2; y++) {
            if (!fits(record.current.pieces, x, y, 7, 16)) continue;
            const distance = Math.max(
              Math.abs(house.x + x - vendor.x),
              Math.abs(house.y + y - vendor.y),
            );
            if (distance < bestDistance)
              [best, bestDistance] = [
                { map: house.map, x: house.x + x, y: house.y + y, z: house.z + 7 },
                distance,
              ];
          }
        }
        const spot = best ?? houses()?.banSpotOf(houseSerial);
        if (spot) engine.teleport(vendor, spot);
      }

      /** A designer not in the game when their design closed: to be put out of that house's doors as they come back (kept over a restart). */
      const owedOut = (designerSerial: number, houseSerial: number): void =>
        store.set(`evict:${designerSerial}`, houseSerial);

      /** Closes the tool: the designer, everyone and everything loose out of doors, and what was put away back. */
      function endDesign(
        designer: Being | undefined,
        designerSerial: number,
        houseSerial: number,
      ): void {
        designing.delete(designerSerial);
        if (designer) {
          engine.setWalkArea(designer, undefined);
          engine.setHouseDesigning(designer, houseSerial, false);
          const record = recordOf(houseSerial);
          if (record) {
            sendRevision(designer, houseSerial, record.current);
            sendDesign(designer, houseSerial, record.current, false);
          }
          for (const thing of hiddenWhileDesigning(houseSerial))
            engine.hideFrom(designer, thing, false);
          designer.reveal();
        }
        // One who left the game is put out of doors as they come back.
        if (!designer) owedOut(designerSerial, houseSerial);
        checkSignpost(houseSerial);
        putOutOfDoors(houseSerial);
        restore(houseSerial);
        engine.announce('house.design.ended', { house: houseSerial, by: designerSerial });
      }

      /** What committing would come to: what the house is worth now, and after. */
      function prices(houseSerial: number, record: FoundationRecord): { old: number; now: number } {
        const old = houses()?.priceOf(houseSerial) ?? 0;
        return {
          old,
          now:
            old +
            (record.design.pieces.length -
              (record.current.pieces.length + record.fixtures.length)) *
              PER_PIECE,
        };
      }

      /** The window that asks to confirm a commit, with its cost. */
      function confirmCommit(by: Being, houseSerial: number): void {
        const record = recordOf(houseSerial);
        if (!record) return;
        const { old, now } = prices(houseSerial, record);
        commitSheet({ balance: bankBalance(by), old, now }).showThen(by, (answer) => {
          if (answer?.pressed === 'okay' && contextOf(by)?.house === houseSerial)
            commit(by, houseSerial);
        });
      }

      /** A commit, confirmed. */
      function commit(by: Being, houseSerial: number): void {
        const record = recordOf(houseSerial);
        const house = houseRecord(houseSerial);
        if (!record || !house) return;
        const { old, now } = prices(houseSerial, record);
        const cost = now - old;
        if (by.isStaff && cost !== 0)
          by.tell(
            `${Math.abs(cost)} gold would have been ${cost > 0 ? 'withdrawn from' : 'deposited into'} your bank if you were not a GM.`,
          );
        else if (cost > 0) {
          if (!payFromBank(by, cost)) return by.tellCliloc(1061903); // You cannot commit this house design, because you do not have the necessary funds in your bank box...
          by.tellCliloc(1060398, undefined, { args: String(cost) }); // ~1_AMOUNT~ gold has been withdrawn from your bank box.
        } else if (cost < 0) {
          payIntoBank(by, -cost, 'house design');
          by.tellCliloc(1060397, undefined, { args: String(-cost) }); // ~1_AMOUNT~ gold has been deposited into your bank box.
        }
        // The doors and teleporters as they stand go; the design's are made.
        for (const serial of record.fixtures) {
          const fixture = shard.thing(serial);
          if (!fixture) continue;
          engine.setHouseFitting(houseSerial, fixture, false);
          fixture.remove();
        }
        const state = copy(record.design);
        revise(record, state);
        state.fixtures = state.pieces.filter((piece) => isFixture(piece.graphic));
        state.pieces = state.pieces.filter((piece) => !isFixture(piece.graphic));
        const fixtures = makeFixtures(houseSerial, state.fixtures);
        keep(houseSerial, {
          ...record,
          current: state,
          fixtures: fixtures.map((one) => one.serial),
        });
        houses()?.setPrice(houseSerial, now);
        showAsItStands(houseSerial, recordOf(houseSerial)!);
        engine.announce('house.design.committed', {
          ...engine.describe(by),
          house: houseSerial,
          pieces: state.pieces.length,
          doors: fixtures.length,
          cost,
        });
        endDesign(by, by.serial, houseSerial);
        const spot = houses()?.banSpotOf(houseSerial);
        if (spot) engine.teleport(by, spot);
      }

      /** A door for each door of the design, the two halves of a double door linked; a teleporter for each, linked to the next of its tile. */
      function makeFixtures(houseSerial: number, pieces: readonly Piece[]): Thing[] {
        const house = houseRecord(houseSerial);
        if (!house) return [];
        const made: Thing[] = [];
        for (const piece of pieces) {
          const at = {
            map: house.map,
            x: house.x + piece.x,
            y: house.y + piece.y,
            z: house.z + piece.z,
          };
          const thing = isTeleporter(piece.graphic)
            ? shard.create('house teleporter', at)
            : doorFacing(piece.graphic) !== undefined
              ? shard.create(piece.graphic, at)
              : undefined;
          if (!thing) continue;
          thing.place(at);
          if (isTeleporter(piece.graphic)) engine.setGraphic(thing, piece.graphic);
          thing.setFixed(true);
          engine.setHouseFitting(houseSerial, thing, true);
          made.push(thing);
        }
        made.forEach((fixture, i) => {
          if (isTeleporter(fixture.graphic)) {
            for (let j = 1; j <= made.length; j++) {
              const other = made[(i + j) % made.length]!;
              if (
                isTeleporter(other.graphic) &&
                other.graphic === fixture.graphic &&
                other.serial !== fixture.serial
              ) {
                fixture.set('target', other.serial);
                break;
              }
            }
            return;
          }
          const facing = doorFacing(fixture.graphic);
          if (facing === undefined || fixture.data['link'] !== undefined || !fixture.spot) return;
          const [linkFacing, dx, dy] = DOOR_LINKS[facing]!;
          const other = made
            .slice(i + 1)
            .find(
              (one) =>
                one.spot &&
                doorFacing(one.graphic) === linkFacing &&
                one.data['link'] === undefined &&
                one.spot.x - fixture.spot!.x === dx &&
                one.spot.y - fixture.spot!.y === dy &&
                one.spot.z === fixture.spot!.z,
            );
          if (!other) return;
          fixture.set('link', other.serial);
          other.set('link', fixture.serial);
        });
        return made;
      }

      // ---- the tool's commands ----------------------------------------------------

      const deleteStairs = (
        plan: Plan,
        graphic: number,
        x: number,
        y: number,
        z: number,
      ): boolean => {
        const ax = x - plan.bounds.minX;
        const ay = y - plan.bounds.minY;
        if (
          ax < 0 ||
          ay < 0 ||
          ax >= plan.width ||
          ay >= plan.height - 1 ||
          z < 7 ||
          (z - 7) % 5 !== 0
        )
          return false;
        let [id, top] = [graphic, z];
        if (STAIR_BLOCKS.has(id)) {
          for (const piece of plan.at(x, y)) {
            if (piece.z !== z + 5) continue;
            [id, top] = [piece.graphic, piece.z];
            if (!STAIR_BLOCKS.has(id)) break;
          }
        }
        let dir: number | undefined;
        const sequence = STAIR_SEQUENCES.find((first) => id >= first && id <= first + 3);
        if (sequence !== undefined) dir = id - sequence;
        else {
          const at = STAIR_IDS.indexOf(id);
          if (at >= 0) dir = at % 4;
        }
        if (dir === undefined) return false;
        const height = ((top - 7) % 20) / 5;
        const [xStart, yStart, xInc, yInc] = [
          [x, y + height, 0, -1],
          [x + height, y, -1, 0],
          [x, y - height, 0, 1],
          [x - height, y, 1, 0],
        ][dir]!;
        const zStart = top - height * 5;
        for (let i = 0; i < 4; i++) {
          const [sx, sy] = [xStart! + i * xInc!, yStart! + i * yInc!];
          for (let j = 0; j <= i; j++) plan.removeTall(sx, sy, zStart + j * 5, 5);
          const [bx, by] = [sx - plan.bounds.minX, sy - plan.bounds.minY];
          if (
            bx >= 1 &&
            bx < plan.width &&
            by >= 1 &&
            by < plan.height - 1 &&
            !plan.at(sx, sy).some((piece) => piece.z === 7 && piece.graphic !== 1)
          )
            plan.add(DIRT, sx, sy, 7);
        }
        return true;
      };

      const validPiece = (graphic: number, roof = false): boolean =>
        info(graphic).roof === roof && isBuildingPiece(graphic, engine.era.atLeast('se'));

      function command(by: Being, code: number, numbers: readonly number[]): void {
        const context = contextOf(by);
        if (!context) return;
        const houseSerial = context.house;
        const house = houseRecord(houseSerial);
        const record = recordOf(houseSerial);
        if (!house || !record) return;
        const design = record.design;
        const plan = planOf(house.multi, design);
        if (!plan) return;
        const save = (state: State, field: 'design' | 'backup' = 'design'): void =>
          keep(houseSerial, {
            ...recordOf(houseSerial)!,
            [field]: state,
            lastRevision: record.lastRevision,
          });
        const [a = 0, b = 0, c = 0, d = 0] = numbers;
        switch (code) {
          case 0x02: // back up
            return keep(houseSerial, { ...record, backup: copy(design) });
          case 0x03: {
            // restore the backup
            const state = copy(record.backup);
            revise(record, state);
            save(state);
            sendRevision(by, houseSerial, state);
            return sendDesign(by, houseSerial, state);
          }
          case 0x04:
            return confirmCommit(by, houseSerial);
          case 0x05: {
            // delete a piece: not the foundation's own
            const [ax, ay] = [b - plan.bounds.minX, c - plan.bounds.minY];
            if (d === 0 && ax >= 0 && ax < plan.width && ay >= 0 && ay < plan.height - 1)
              return sendDesign(by, houseSerial, design);
            const stairs = deleteStairs(plan, a, b, c, d);
            if (!stairs) plan.remove(a, b, c, d);
            if (
              ax >= 1 &&
              ax < plan.width &&
              ay >= 1 &&
              ay < plan.height - 1 &&
              !plan.at(b, c).some((piece) => piece.z === 7 && piece.graphic !== 1)
            )
              plan.add(DIRT, b, c, 7);
            const state = { ...design, pieces: plan.pieces };
            revise(record, state);
            save(state);
            if (stairs) sendDesign(by, houseSerial, state);
            return;
          }
          case 0x06: {
            // build a piece
            if (!by.isStaff && !validPiece(a)) return sendDesign(by, houseSerial, design);
            const z =
              c - plan.bounds.minY === plan.height - 1 ? 0 : levelZ(context.level, house.multi);
            plan.add(a, b, c, z);
            const state = { ...design, pieces: plan.pieces };
            revise(record, state);
            return save(state);
          }
          case 0x0c: // close
            return endDesign(by, by.serial, houseSerial);
          case 0x0d: {
            // stairs
            const stairs = isStairMulti(a) ? engine.multiPieces(a) : undefined;
            if (!stairs) return sendDesign(by, houseSerial, design);
            const z = levelZ(context.level, house.multi);
            for (const piece of stairs.pieces)
              if (piece.graphic !== 1)
                plan.add(piece.graphic, b + piece.x, c + piece.y, z + piece.z);
            const state = { ...design, pieces: plan.pieces };
            revise(record, state);
            return save(state);
          }
          case 0x0e: // send it again
            return sendDesign(by, houseSerial, design);
          case 0x10: {
            // clear to the bare plot
            const state: State = {
              pieces: emptyFoundation(house.multi, record.style),
              fixtures: [],
              revision: 0,
            };
            revise(record, state);
            save(state);
            sendRevision(by, houseSerial, state);
            return sendDesign(by, houseSerial, state);
          }
          case 0x12: {
            // another floor
            const level = a < 1 || a > maxLevels(house.multi) ? 1 : a;
            designing.set(by.serial, { ...context, level });
            setWalk(by, houseSerial, level);
            engine.teleport(by, {
              map: house.map,
              x: by.x,
              y: by.y,
              z: house.z + levelZ(level, house.multi),
            });
            return sendRevision(by, houseSerial, design);
          }
          case 0x13: {
            // a roof: from Samurai Empire on (staff in any era), one of its roof pieces
            if (!by.isStaff && !engine.era.atLeast('se')) return;
            if (!by.isStaff && !validPiece(a, true)) return sendDesign(by, houseSerial, design);
            let z = d < -3 || d > 12 || d % 3 !== 0 ? -3 : d;
            z += levelZ(context.level, house.multi);
            for (const piece of [...plan.pieces]) {
              const pieceLevel = Math.floor((piece.z - 7) / 20) + 1;
              if (
                piece.x === b &&
                piece.y === c &&
                (pieceLevel < 1 || pieceLevel > maxLevels(house.multi) ? 1 : pieceLevel) ===
                  context.level &&
                info(piece.graphic).roof
              )
                plan.remove(piece.graphic, b, c, piece.z);
            }
            plan.add(a, b, c, z);
            const state = { ...design, pieces: plan.pieces };
            revise(record, state);
            return save(state);
          }
          case 0x14: {
            // a roof taken away
            if (!info(a).roof) return sendDesign(by, houseSerial, design);
            plan.remove(a, b, c, d);
            const state = { ...design, pieces: plan.pieces };
            revise(record, state);
            return save(state);
          }
          case 0x1a: {
            // revert to the house as it stands, its doors and teleporters back among its pieces
            const state = copy(record.current);
            state.pieces = [...state.pieces, ...state.fixtures];
            state.fixtures = [];
            revise(record, state);
            save(state);
            checkSignpost(houseSerial);
            sendRevision(by, houseSerial, state);
            return sendDesign(by, houseSerial, state);
          }
        }
      }

      /** A client asking for a house's design: its designer is shown the one being worked on. */
      function query(by: Being, houseSerial: number): boolean {
        const context = contextOf(by);
        const record = recordOf(houseSerial);
        if (!record) return false;
        sendDesign(
          by,
          houseSerial,
          context?.house === houseSerial ? record.design : record.current,
        );
        return true;
      }

      // ---- what the designer may not do ---------------------------------------------

      const busy = (who: Being): boolean => designing.has(who.serial);
      forbid('speak', (speaker) => {
        if (!busy(speaker)) return undefined;
        speaker.tellCliloc(1061925); // You cannot speak while customizing your house.
        return ' ';
      });
      const refuse = (who: Being): string | undefined => {
        if (!busy(who)) return undefined;
        who.tellCliloc(1062206); // You cannot do that while customizing a house.
        return ' ';
      };
      forbid('cast', (caster) => refuse(caster));
      forbid('use', (by) => refuse(by));
      forbid('skill', (by) => refuse(by));
      forbid('harm', (by, target) => (busy(by) || busy(target) ? ' ' : undefined));
      forbid('help', (by, target) => (busy(by) || busy(target) ? ' ' : undefined));

      onLogout(({ serial }) => {
        const context = designing.get(serial);
        if (context) endDesign(undefined, serial, context.house);
      });
      // A designer whose design was cut short by leaving the game or by the server stopping: put out of doors, below
      // the sign, and seen again, as they come back.
      onLogin((player) => {
        const houseSerial = store.get<number>(`evict:${player.serial}`);
        if (houseSerial === undefined || busy(player)) return;
        store.delete(`evict:${player.serial}`);
        const spot = houseRecord(houseSerial) ? houses()?.banSpotOf(houseSerial) : undefined;
        if (spot) engine.teleport(player, spot);
        player.reveal();
      });

      // ---- the sign's Customize page -------------------------------------------------

      /** The sign's "Customize This House". */
      function customize(by: Being, houseSerial: number): void {
        if (!isDesigned(houseSerial) || !houses()?.owns(by, houseSerial)) return;
        if (use<Vendors>('player-vendors')?.rentedIn(houseSerial))
          return void noticeThen(by, VENDORS_NOTICE, () => undefined);
        beginDesign(by, houseSerial);
      }

      /** What the sign's pages offer of each, as this shard's expansion has them: the graphics, in order. */
      const offered = (which: DesignPick): readonly number[] =>
        which === 'hangers'
          ? HANGERS
          : which === 'posts'
            ? POSTS.filter(([, since]) => engine.era.atLeast(since)).map(([graphic]) => graphic)
            : STYLE_CHOICES.filter(([, , since]) => engine.era.atLeast(since)).map(
                ([, picture]) => picture,
              );

      /** Change House Sign Hanger: the hanger the sign hangs from, by its place on the page. */
      function changeHanger(by: Being, houseSerial: number, index: number): boolean {
        const graphic = offered('hangers')[index];
        const hanger = shard.thing(recordOf(houseSerial)?.hanger ?? 0);
        if (graphic === undefined || !hanger || !houses()?.owns(by, houseSerial)) return false;
        engine.setGraphic(hanger, graphic);
        return true;
      }

      /** Change Signpost: the post under the hanger, where no wall stands. */
      function changePost(by: Being, houseSerial: number, index: number): boolean {
        const graphic = offered('posts')[index];
        const now = recordOf(houseSerial);
        if (graphic === undefined || !now || !houses()?.owns(by, houseSerial)) return false;
        keep(houseSerial, { ...now, postGraphic: graphic });
        checkSignpost(houseSerial);
        return true;
      }

      /** Change Foundation Style: the border of the backup, the design and the house as it stands. */
      function changeStyle(by: Being, houseSerial: number, index: number): boolean {
        const style = STYLE_CHOICES.filter(([, , since]) => engine.era.atLeast(since))[index]?.[0];
        const house = houseRecord(houseSerial);
        const now = recordOf(houseSerial);
        if (!style || !house || !now || !houses()?.owns(by, houseSerial)) return false;
        const restyled = (state: State): State => {
          const plan = planOf(house.multi, state)!;
          applyStyle(plan, style);
          const next = { ...state, pieces: plan.pieces };
          revise(now, next);
          return next;
        };
        const updated = {
          ...now,
          style,
          backup: restyled(now.backup),
          design: restyled(now.design),
          current: restyled(now.current),
        };
        keep(houseSerial, updated);
        showAsItStands(houseSerial, updated);
        return true;
      }

      /**
       * For the sign's menu: the buttons of the Customize page this house and this person have. Customize This House
       * opens the design tool; the others turn the sign to a page of pictures (houses.ts), each choice then made by
       * its place on the page (`choose`).
       */
      function signButtons(
        by: Being,
        houseSerial: number,
      ): {
        label: string;
        run?: () => void;
        pick?: { which: DesignPick; pictures: readonly number[]; choose(index: number): boolean };
      }[] {
        if (
          !engine.era.atLeast('aos') ||
          !houses()?.owns(by, houseSerial) ||
          !isDesigned(houseSerial)
        )
          return [];
        const pick = (
          which: DesignPick,
          choose: (by: Being, house: number, index: number) => boolean,
        ) => ({
          which,
          pictures: offered(which),
          choose: (index: number) => choose(by, houseSerial, index),
        });
        return [
          { label: 'Customize This House', run: () => customize(by, houseSerial) },
          { label: 'Change House Sign Hanger', pick: pick('hangers', changeHanger) },
          ...(recordOf(houseSerial)?.post !== undefined
            ? [{ label: 'Change Signpost', pick: pick('posts', changePost) }]
            : []),
          { label: 'Change Foundation Style', pick: pick('styles', changeStyle) },
        ];
      }

      /** A house coming down: its record goes. */
      function houseFalling(houseSerial: number): void {
        const record = recordOf(houseSerial);
        if (!record) return;
        for (const [serial, context] of designing) {
          if (context.house !== houseSerial) continue;
          const designer = shard.being(serial);
          designing.delete(serial);
          if (designer) {
            engine.setWalkArea(designer, undefined);
            engine.setHouseDesigning(designer, houseSerial, false);
            designer.reveal();
          }
        }
        for (const one of record.put ?? []) shard.thing(one.serial)?.setHidden(false);
        keep(houseSerial, undefined);
      }

      // ---- teleporters ------------------------------------------------------------------

      const levelOf = (teleporter: Thing): SecureLevel =>
        (teleporter.data['level'] as SecureLevel | undefined) ?? 'anyone';
      function mayTeleport(who: Being, teleporter: Thing): boolean {
        const house = engine.houseOf(teleporter);
        const rules = houses();
        if (!house || !rules) return false;
        if (who.isStaff) return true;
        // Nor one carrying a trade order (game/features/city-loyalty/city-trades.ts).
        if (engine.service<{ carrying(who: Being): boolean }>('city-trades')?.carrying(who)) {
          who.tellCliloc(1151733); // You cannot do that while carrying a Trade Order.
          return false;
        }
        if (who.fighting) {
          who.tellCliloc(1071514); // You cannot use this item during the heat of battle.
          return false;
        }
        const level = levelOf(teleporter);
        const entry = rules.isPublic(house.serial)
          ? !rules.bans(who, house.serial)
          : rules.hasAccess(who, house.serial);
        const secure =
          level === 'anyone' ||
          (level === 'friend' && rules.befriends(who, house.serial)) ||
          (level === 'co-owner' && rules.coOwns(who, house.serial)) ||
          rules.owns(who, house.serial);
        if (!entry || !secure) {
          who.tellCliloc(1115577); // You cannot teleport from here to the destination because you do not have the correct house permissions.
          return false;
        }
        return true;
      }

      /** Stepping onto a house teleporter: a flash and a sound, and a second later, still standing on it, across to its other. */
      function stepOn(teleporter: Thing, who: Being): void {
        if (busy(who)) return;
        const target = shard.thing(Number(teleporter.data['target'] ?? 0));
        if (
          !target?.exists ||
          !target.spot ||
          target.map === undefined ||
          !teleporter.spot ||
          teleporter.map === undefined
        )
          return;
        if (!mayTeleport(who, teleporter)) return;
        const from = { map: teleporter.map, ...teleporter.spot };
        if (!who.hidden || who.isPlayer) after(0.4, () => engine.sparkle(from, 0x3728, 0x1f0));
        after(1, () => {
          const to = shard.thing(Number(teleporter.data['target'] ?? 0));
          if (
            !to?.spot ||
            to.map === undefined ||
            who.gone ||
            who.map !== from.map ||
            who.x !== from.x ||
            who.y !== from.y ||
            Math.abs(who.z - (from.z ?? 0)) > 1
          )
            return;
          const there = {
            map: to.map,
            x: to.spot.x,
            y: to.spot.y,
            z: (to.spot.z ?? 0) + engine.tileInfo(to.graphic).height,
          };
          const left = { map: who.map, x: who.x, y: who.y, z: who.z };
          engine.teleport(who, there);
          use<{ bringAlong(master: Being, from: Spot): void }>('pets')?.bringAlong(who, left);
          if (!who.hidden || who.isPlayer) {
            engine.sparkle(there, 0x3728, 0x1fe);
            engine.sparkle(from, 0x3728, 0);
          }
        });
      }

      /** Its menu, for the house's owner: Set Secure Level. */
      function thingMenu(
        viewer: Being,
        thing: Thing,
      ): { cliloc: number; range: number; run: () => void }[] {
        if (thing.kind !== 'house teleporter' || !engine.era.atLeast('aos')) return [];
        const house = engine.houseOf(thing);
        if (!house || !houses()?.owns(viewer, house.serial)) return [];
        return [{ cliloc: 6203, range: 6, run: () => setLevel(viewer, thing) }];
      }
      function setLevel(by: Being, teleporter: Thing): void {
        const owner = engine.houseOf(teleporter)?.owner;
        accessSheet(
          levelOf(teleporter),
          owner === undefined ? '' : (shard.nameOf(owner) ?? ''),
          engine.era.atLeast('se'),
        ).showThen(by, (answer) => {
          const level = answer?.pressed;
          const house = engine.houseOf(teleporter);
          if (!level || !house || !houses()?.owns(by, house.serial)) return;
          if (level === levelOf(teleporter)) return by.tellCliloc(1061281); // Access level unchanged.
          teleporter.set('level', level);
          by.tellCliloc(1061280); // New access level set.
        });
      }

      // ---- when the server starts ------------------------------------------------------

      for (const key of store.keys()) {
        if (!key.startsWith('foundation:')) continue;
        const houseSerial = Number(key.slice('foundation:'.length));
        const record = recordOf(houseSerial);
        if (!record) continue;
        if (!houseRecord(houseSerial)) {
          keep(houseSerial, undefined);
          continue;
        }
        showAsItStands(houseSerial, record);
        // A design cut short: what was put away comes back, and the designer is put out of doors as they come back.
        if (record.designer !== undefined) {
          owedOut(record.designer, houseSerial);
          restore(houseSerial);
        }
      }

      provide('house-design', {
        founded,
        isDesigned,
        command,
        query,
        signButtons,
        houseFalling,
        stepOn,
        thingMenu,
        designerOf: (house: number) => recordOf(house)?.designer,
        isDesigning: busy,
      });
    },
    'Houses built to their own design: foundations, the design tool, committing designs, doors and teleporters built in, and the sign hanger, post and foundation style.',
  ),
  item('house teleporter', {
    name: 'a house teleporter',
    graphic: 0x181d,
    since: 'aos',
    onStep: (teleporter, who) =>
      who.engine
        .service<{ stepOn(teleporter: Thing, who: Being): void }>('house-design')
        ?.stepOn(teleporter, who),
  }),
];

/** Whether a multi is a foundation, for a house built to its own design. */
export const isFoundation = (multi: number): boolean => foundationOf(multi) !== undefined;
