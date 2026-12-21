import type { AddonType } from '../../housing/addons.ts';

/**
 * Endless Journey's Ultima Store items that this server keeps as things its
 * staff hand out (the store itself it leaves out): what each is, by the
 * client's words and art. index.ts says what they do.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

/** A decoration: blessed, one stone, turned through its looks; a container where it has a window. */
export interface StoreDecoration {
  readonly key: string;
  readonly cliloc: number;
  readonly graphics: readonly number[];
  /** The window it opens with, if it holds things. */
  readonly gump?: number;
  /** What it does, where it does more than stand: index.ts. */
  readonly does?: 'cow' | 'chicken' | 'milk' | 'well' | 'guildstone';
}

export const STORE_DECORATIONS: readonly StoreDecoration[] = [
  // The Decorative Dungeon Set (Publish 108's store).
  { key: 'decorative dungeon wall hook', cliloc: 1159469, graphics: [0xa4e8, 0xa4e9] },
  { key: 'decorative dungeon chair', cliloc: 1159470, graphics: [0xa4ea, 0xa4eb] },
  { key: 'decorative dungeon stool', cliloc: 1159471, graphics: [0xa4ec] },
  { key: 'decorative dungeon stocks', cliloc: 1159472, graphics: [0xa4ed, 0xa4ee] },
  { key: 'decorative dungeon mask', cliloc: 1159473, graphics: [0xa4ef, 0xa4f0] },
  // The Decorative Farm Set: the well fills a drink's vessel with water, the pail gives milk.
  { key: 'decorative butter churn', cliloc: 1125749, graphics: [0xa2fd] },
  { key: 'decorative feeding trough', cliloc: 1125750, graphics: [0xa2fe, 0xa2ff] },
  { key: 'decorative plough', cliloc: 1125783, graphics: [0xa31f, 0xa320] },
  { key: 'decorative wishing well', cliloc: 1125752, graphics: [0xa300, 0xa301], does: 'well' },
  { key: 'magic milk pail', cliloc: 1159047, graphics: [0xa323, 0xa324], does: 'milk' },
  // The Decorative Mage Set (Publish 109).
  { key: 'decorative mage throne', cliloc: 1098456, graphics: [0xa586, 0xa587] },
  { key: 'decorative magic book stand', cliloc: 1072874, graphics: [0xa588, 0xa58e] },
  { key: 'decorative specimen shelves', cliloc: 1126496, graphics: [0xa5e8, 0xa5e9], gump: 0x4d },
  { key: 'decorative mages crystal ball', cliloc: 1126487, graphics: [0xa5db] },
  // The Decorative Stable Set (Publish 107): the cow and chicken give ribs and eggs.
  { key: 'cow statue', cliloc: 1072494, graphics: [0xa50f, 0xa510], does: 'cow' },
  { key: 'chicken statue', cliloc: 1126283, graphics: [0xa513, 0xa514], does: 'chicken' },
  { key: 'feedbag', cliloc: 1126235, graphics: [0xa4e3, 0xa4e4], gump: 0x3e },
  { key: 'cow pie', cliloc: 1126237, graphics: [0xa4e5] },
  { key: 'decorative stable fence', cliloc: 1126197, graphics: [42172, 42173] },
  { key: 'decorative stable fence corner', cliloc: 1126197, graphics: [42174] },
  { key: 'decorative stable fence northwest corner', cliloc: 1126197, graphics: [42171] },
  { key: 'decorative stable gate south', cliloc: 1126211, graphics: [42176] },
  { key: 'decorative stable gate east', cliloc: 1126211, graphics: [42187] },
  { key: 'decorative stable arch', cliloc: 1126213, graphics: [42189, 42190] },
  // The Decorative Kitchen Set (Publish 104).
  { key: 'pie safe', cliloc: 1158973, graphics: [0xa29b, 0xa29d], gump: 0x4f },
  { key: 'china cabinet', cliloc: 1158974, graphics: [0xa29f, 0xa2a1], gump: 0x4f },
  { key: 'butcher block', cliloc: 1125659, graphics: [0xa2a3] },
  { key: 'countertop', cliloc: 1125714, graphics: [0xa2da] },
  // The decorative guildstones (Publish 109).
  {
    key: 'knight decorative guildstone',
    cliloc: 1159490,
    graphics: [0xa581, 0xa582],
    does: 'guildstone',
  },
  {
    key: 'rook decorative guildstone',
    cliloc: 1159490,
    graphics: [0xa583, 0xa584],
    does: 'guildstone',
  },
  {
    key: 'legacy decorative guildstone',
    cliloc: 1159490,
    graphics: [0xed4, 0xed5],
    does: 'guildstone',
  },
];

const at = (what: number, dx = 0, dy = 0) => ({ what, dx, dy });

/** The pieces of a garden bed, by where each stands in it: raised, and laid in the field. */
const bed = (graphics: readonly number[], columns: readonly number[], rows: readonly number[]) =>
  rows.flatMap((row, y) => columns.map((column, x) => at(graphics[row * 3 + column]!, x, y)));
const bedSizes = (graphics: readonly number[]) => [
  { name: 'South', parts: bed(graphics, [0, 1, 2], [0, 2]) },
  { name: 'East', parts: bed(graphics, [0, 2], [0, 1, 2]) },
  { name: 'Large', parts: bed(graphics, [0, 1, 2], [0, 1, 2]) },
  { name: 'Small', parts: bed(graphics, [0, 2], [0, 2]) },
];
/** North-west to south-east, a row at a time. */
const RAISED_BED = [19234, 19240, 19235, 19236, 19241, 19237, 19238, 19242, 19239];
const FIELD_BED = [41741, 41747, 41742, 41743, 41748, 41744, 41745, 41749, 41746];
/** How far above its floor a piece of a garden bed holds a plant; nothing for what is not one. */
export const bedHeight = (graphic: number): number | undefined =>
  RAISED_BED.includes(graphic) ? 5 : FIELD_BED.includes(graphic) ? 1 : undefined;

/** The sets' add-ons: blessed deeds named by the client's words; each a house's add-on as any other (game/housing/addons.ts). */
export const STORE_ADDONS: readonly AddonType[] = [
  // The Rustic Theme Pack's (Publish 70.0.4), and later the store's: what grows in one is game/features/plants/index.ts's.
  {
    deed: 'raised garden bed deed',
    name: 'Raised Garden Bed',
    cliloc: 1150359,
    since: 'hs',
    parts: [],
    facings: bedSizes(RAISED_BED),
  },
  {
    deed: 'field garden bed deed',
    name: 'Field Garden Bed',
    cliloc: 1159056,
    since: 'ej',
    parts: [],
    facings: bedSizes(FIELD_BED),
  },
  {
    deed: 'dungeon fountain deed',
    name: 'Dungeon Fountain',
    cliloc: 1159474,
    since: 'ej',
    parts: [at(42226), at(42227, 1, 0), at(42225, 0, 1), at(42228, 1, 1)],
  },
  {
    deed: 'dungeon bull deed',
    name: 'Dungeon Bull',
    cliloc: 1159467,
    since: 'ej',
    parts: [],
    facings: [
      {
        name: 'South',
        parts: [at(42237), at(42236, 1, 0), at(42235, 1, 1), at(42239, 0, 1), at(42238, -1, 1)],
      },
      {
        name: 'East',
        parts: [at(42247), at(42246, 0, 1), at(42245, 1, 1), at(42249, 1, 0), at(42248, 1, -1)],
      },
    ],
  },
  {
    deed: 'hanging farm tools deed',
    name: 'hanging farm tools',
    cliloc: 1159045,
    since: 'ej',
    parts: [],
    facings: [
      { name: 'South', parts: [at(0xa32a), at(0xa329, 1, 0)] },
      { name: 'East', parts: [at(0xa302), at(0xa303, 0, -1)] },
    ],
  },
  {
    deed: 'decorative mages rug deed',
    name: "Decorative Mage's Rug",
    cliloc: 1159522,
    since: 'ej',
    parts: [],
    facings: [
      {
        name: 'Small',
        parts: [
          [42417, 1, 0],
          [42414, 1, 1],
          [42456, 1, -1],
          [42454, 0, 0],
          [42458, -1, -1],
          [42457, 0, -1],
          [42455, -1, 0],
          [42416, -1, 1],
          [42415, 0, 1],
        ].map(([g, x, y]) => at(g!, x, y)),
      },
      {
        name: 'Large',
        parts: [
          [42400, 2, 0],
          [42395, 2, 1],
          [42410, 2, -2],
          [42405, 2, -1],
          [42399, 1, 0],
          [42398, 0, 0],
          [42393, 0, 1],
          [42390, 1, 2],
          [42394, 1, 1],
          [42402, -1, 0],
          [42397, -1, 1],
          [42411, -2, 2],
          [42401, -2, 0],
          [42396, -2, 1],
          [42392, -1, 2],
          [42389, 0, 2],
          [42409, -1, -2],
          [42408, 0, -2],
          [42391, 1, -2],
          [42404, 1, -1],
          [42403, 0, -1],
          [42407, -1, -1],
          [42406, -2, -1],
        ].map(([g, x, y]) => at(g!, x, y)),
      },
    ],
  },
  // A water source and a fire to cook over, by their looks (game/crafting/crafting.ts, game/items/beverages.ts).
  {
    deed: 'wash basin deed',
    name: 'Wash Basin',
    cliloc: 1158966,
    since: 'ej',
    parts: [],
    facings: [
      { name: 'South', parts: [at(41646, 1, 0), at(41645), at(41644, -1, 0)] },
      { name: 'East', parts: [at(41653, 0, -1), at(41652), at(41651, 0, 1)] },
    ],
  },
  {
    deed: 'wood stove deed',
    name: 'Wood Stove',
    cliloc: 1158967,
    since: 'ej',
    parts: [],
    facings: [
      { name: 'South', parts: [at(0xa2a8)] },
      { name: 'East', parts: [at(0xa2a4)] },
    ],
  },
  {
    deed: 'metal tub deed',
    name: 'metal tub',
    cliloc: 1126234,
    since: 'ej',
    parts: [],
    facings: [
      { name: 'South', parts: [at(0xa4e0)] },
      { name: 'East', parts: [at(0xa4e2)] },
    ],
  },
];

/**
 * What is water to draw from among them, and what is a fire: the metal tub; the wood stove. The wash basin is
 * water only while it holds some, and its full looks (41647, 41654) are among crafting's own; empty (41645, 41652)
 * it is not.
 */
export const STORE_WATER = [0xa4e0, 0xa4e2];
export const STORE_HEAT = [0xa2a8, 0xa2a4];

/** The sets: each a container of its pieces, as the store sent them. */
export interface StoreSet {
  readonly key: string;
  readonly cliloc: number;
  readonly graphic: number;
  readonly contents: readonly (readonly [kind: string, count: number])[];
  /** A box inside it, of more pieces (the stable set's fencing, the kitchen set's countertops). */
  readonly box?: {
    readonly graphic: number;
    readonly contents: readonly (readonly [string, number])[];
  };
}
export const STORE_SETS: readonly StoreSet[] = [
  {
    key: 'decorative kitchen set',
    cliloc: 1158970,
    graphic: 0x0e75,
    contents: [
      ['pie safe', 1],
      ['china cabinet', 1],
      ['butcher block', 1],
      ['wash basin deed', 1],
      ['wood stove deed', 1],
    ],
    box: { graphic: 0x0e76, contents: [['countertop', 4]] },
  },
  {
    key: 'decorative stable set',
    cliloc: 1159272,
    graphic: 0x0e75,
    contents: [
      ['cow statue', 1],
      ['horse statuette', 1],
      ['chicken statue', 1],
      ['metal tub deed', 1],
      ['feedbag', 1],
      ['cow pie', 1],
    ],
    box: {
      graphic: 0x0e7d,
      contents: [
        ['decorative stable fence corner', 1],
        ['decorative stable fence', 18],
        ['decorative stable gate south', 2],
        ['decorative stable gate east', 2],
        ['decorative stable fence northwest corner', 2],
        ['decorative stable arch', 1],
      ],
    },
  },
  {
    key: 'decorative dungeon set',
    cliloc: 1159468,
    graphic: 0x0e75,
    contents: [
      ['decorative dungeon wall hook', 1],
      ['decorative dungeon chair', 1],
      ['decorative dungeon stool', 1],
      ['decorative dungeon stocks', 1],
      ['decorative dungeon mask', 1],
      ['dungeon fountain deed', 1],
      ['dungeon bull deed', 1],
    ],
  },
  {
    key: 'decorative farm set',
    cliloc: 1159046,
    graphic: 0x0e3c,
    contents: [
      ['decorative butter churn', 1],
      ['decorative feeding trough', 1],
      ['decorative plough', 1],
      ['decorative wishing well', 1],
      ['hanging farm tools deed', 1],
      ['magic milk pail', 1],
    ],
  },
  {
    key: 'decorative mage set',
    cliloc: 1159521,
    graphic: 0x0e42,
    contents: [
      ['decorative mage throne', 2],
      ['decorative magic book stand', 1],
      ['decorative specimen shelves', 2],
      ['decorative mages crystal ball', 1],
      ['decorative mages rug deed', 1],
    ],
  },
];

/** The soulstone vessel's most stones (Publish 110: "Can store up to 20 large soulstones"). */
export const VESSEL_HOLDS = 20;
/** How long a pet whistle keeps to its pet before it may be linked to another. */
export const WHISTLE_RELINK_MS = 7 * 86_400_000;
/** The pet whistle's window's movements, by the client's words. */
export const WHISTLE_MOVES: readonly [
  cliloc: number,
  move: 'attack' | 'block' | 'die' | 'impact' | 'fidget' | 'eat' | 'alert',
][] = [
  [1159405, 'attack'], // Attack
  [1159407, 'block'], // Block
  [1159375, 'die'], // Play Dead
  [1159378, 'impact'], // Settle Down
  [1159377, 'fidget'], // Wait
  [1159406, 'eat'], // Eat
  [1159388, 'alert'], // What's that?
];
