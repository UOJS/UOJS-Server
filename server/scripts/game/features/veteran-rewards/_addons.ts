import type { EraKey } from '@uojs/server/scripting';

/**
 * The veterans' house add-ons that do something, or that are laid out from a
 * choice (addons.ts places and works them): what each deed is, the
 * looks it offers, the pieces of each look from the tile aimed at, and what
 * it does. The plainer ones (the minotaur statue, the second contest mini
 * house, the bloody pentagram) are ordinary add-ons (game/housing/addons.ts).
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

/** What a reward add-on does once placed. */
export type Behaviour =
  | 'decor'
  | 'cannon'
  | 'stump'
  | 'banner'
  | 'cart'
  | 'ankh'
  | 'lighthouse'
  | 'sheep'
  | 'station'
  | 'locker'
  | 'gadgetry'
  | 'rug'
  | 'shed'
  | 'repair'
  | 'totem';

/** One piece: its graphic, where it stands from the tile aimed at, and what it is to the add-on. */
export interface Piece {
  readonly graphic: number;
  readonly dx: number;
  readonly dy: number;
  readonly dz?: number;
  /** A station's tool, which crafts (its look lit while on), and its stool or crates, which take tools for charges; a garden shed's two containers. */
  readonly role?: 'tool' | 'drop' | 'shed' | 'barrel';
  /** A station's tool lit: its look while turned on. */
  readonly active?: number;
  /** The client's words it is called by, where they are not its graphic's own. */
  readonly cliloc?: number;
}

/** One of the looks a deed offers: its name in the chooser (the client's words by number, or text), its pieces, and the wall it hangs on (a wall banner's). */
export interface Look {
  readonly name: number | string;
  readonly pieces: readonly Piece[];
  readonly wall?: { readonly dx: number; readonly dy: number };
  /** A mining cart's sort; a rug's size; a cannon's facing. */
  readonly sort?: 'ore' | 'gems' | 'granite';
  readonly facing?: 'north' | 'east' | 'south' | 'west';
}

export interface RewardAddonType {
  /** The deed's kind. */
  readonly deed: string;
  /** The deed's name, by the client's words. */
  readonly cliloc: number;
  readonly since: EraKey;
  readonly behaviour: Behaviour;
  /** The looks to choose from; one is placed without asking. */
  readonly looks: readonly Look[];
  /** What the chooser asks (the client's words), where it is not "which way". */
  readonly question?: number;
  /** A picture chooser of the looks (a wall banner's), in place of a list of names. */
  readonly pictures?: boolean;
  /** What every piece is called, where it is not its graphic's own name. */
  readonly pieceCliloc?: number;
  /** A craft station's trade (game/crafting/crafting.ts's name for it). */
  readonly trade?: string;
  /** A rug's gift: a treasure map, a seed or a message in a bottle. */
  readonly gives?: 'map' | 'seed' | 'bottle';
  /** May stand on the water of a house's water feature (a koi pond's), as the water wheel may. */
  readonly onWater?: boolean;
  /** Dyed whole by a dye tub, by a co-owner of its house: the granite cart and the totem of essence. */
  readonly dyeable?: boolean;
}

const at = (graphic: number, dx = 0, dy = 0, dz = 0, more: Partial<Piece> = {}): Piece => ({
  graphic,
  dx,
  dy,
  ...(dz ? { dz } : {}),
  ...more,
});
const rows = (list: readonly (readonly [number, number, number, number?])[]): Piece[] =>
  list.map(([graphic, dx, dy, dz]) => at(graphic, dx, dy, dz ?? 0));

// ---- Mondain's Legacy: Publish 42 (23 August 2006) and Publish 55 (10 September 2008) -----------

/** The decorative cannon: three pieces facing each way, muzzle first. */
const CANNON: RewardAddonType = {
  deed: 'decorative cannon deed',
  cliloc: 1076195, // A deed for a cannon
  since: 'ml',
  behaviour: 'cannon',
  pieceCliloc: 1076157, // Decorative Cannon
  looks: [
    {
      name: 1075386, // South
      facing: 'south',
      pieces: [at(0xe91), at(0xe92, 0, -1), at(0xe93, 0, -2)],
    },
    {
      name: 1075387, // East
      facing: 'east',
      pieces: [at(0xe96), at(0xe95, -1, 0), at(0xe94, -2, 0)],
    },
    {
      name: 1075389, // North
      facing: 'north',
      pieces: [at(0xe8d), at(0xe8c, 0, 1), at(0xe8b, 0, 2)],
    },
    {
      name: 1075390, // West
      facing: 'west',
      pieces: [at(0xe8e), at(0xe8f, 1, 0), at(0xe90, 2, 0)],
    },
  ],
};

/** The tree stumps, one piece of four looks. */
const STUMP: RewardAddonType = {
  deed: 'tree stump deed',
  cliloc: 1080406, // a deed for a tree stump decoration
  since: 'ml',
  behaviour: 'stump',
  looks: [
    { name: 1080403, pieces: [at(0xe56)] }, // Tree Stump with Axe West
    { name: 1080404, pieces: [at(0xe58)] }, // Tree Stump with Axe North
    { name: 1080401, pieces: [at(0xe57)] }, // Tree Stump East
    { name: 1080402, pieces: [at(0xe59)] }, // Tree Stump South
  ],
};

/** The thirty wall banners: the odd ones hang on a west wall, running south; the even ones on a north wall, running east. */
const BANNER_PIECES: readonly (readonly number[])[] = [
  [0x161f, 0x161e, 0x161d],
  [0x1586, 0x1587, 0x1588],
  [0x1622, 0x1621, 0x1620],
  [0x1589, 0x158a, 0x158b],
  [0x1625, 0x1624, 0x1623],
  [0x158c, 0x158d, 0x158e],
  [0x1628, 0x1627, 0x1626],
  [0x1590, 0x1591, 0x158f],
  [0x162a, 0x1629, 0x1626],
  [0x1592, 0x1593, 0x158f],
  [0x162d, 0x162c, 0x162b],
  [0x1594, 0x1595, 0x1596],
  [0x1632, 0x1631, 0x162e],
  [0x1598, 0x159b, 0x159c],
  [0x1633, 0x1630, 0x162f],
  [0x1599, 0x159a, 0x159d],
  [0x1610, 0x160f],
  [0x15a0, 0x15a1],
  [0x1612, 0x1611],
  [0x15a2, 0x15a3],
  [0x1614, 0x1613],
  [0x15a4, 0x15a5],
  [0x1616, 0x1615],
  [0x15a6, 0x15a7],
  [0x1618, 0x1617],
  [0x15a8, 0x15a9],
  [0x161a, 0x1619],
  [0x15aa, 0x15ab],
  [0x161c, 0x161b],
  [0x15ac, 0x15ad],
];
const BANNER: RewardAddonType = {
  deed: 'wall banner deed',
  cliloc: 1080549, // Wall Banner Deed
  since: 'ml',
  behaviour: 'banner',
  pictures: true,
  looks: BANNER_PIECES.map((graphics, i) => {
    const west = i % 2 === 0;
    return {
      name: `Wall banner ${i + 1}`,
      wall: west ? { dx: -1, dy: 0 } : { dx: 0, dy: -1 },
      pieces: graphics.map((graphic, n) => at(graphic, west ? 0 : n, west ? n : 0)),
    };
  }),
};

/** The mining carts: of ore or of gems, facing south or east; the gem carts heaped with gems. */
const CART_SOUTH = [at(0x1a83), at(0x1a82, 0, 1), at(0x1a86, 0, -1)];
const CART_EAST = [at(0x1a88), at(0x1a87, 1, 0), at(0x1a8b, -1, 0)];
const CART: RewardAddonType = {
  deed: 'mining cart deed',
  cliloc: 1080385, // deed for a mining cart decoration
  since: 'ml',
  behaviour: 'cart',
  looks: [
    { name: 1080391, sort: 'ore', pieces: CART_SOUTH.map((one) => ({ ...one, cliloc: 1026786 })) },
    { name: 1080390, sort: 'ore', pieces: CART_EAST.map((one) => ({ ...one, cliloc: 1026786 })) },
    {
      name: 1080500,
      sort: 'gems',
      pieces: [
        ...CART_SOUTH.map((one) => ({ ...one, cliloc: 1080388 })),
        ...rows([
          [0xf2c, 0, 0, 6],
          [0xf1d, 0, 0, 5],
          [0xf2b, 0, 0, 2],
          [0xf21, 0, 0, 1],
          [0xf22, 0, 0, 4],
          [0xf2f, 0, 0, 5],
          [0xf26, 0, 0, 6],
          [0xf27, 0, 0, 3],
          [0xf29, 0, 0, 0],
        ]),
      ],
    },
    {
      name: 1080499,
      sort: 'gems',
      pieces: [
        ...CART_EAST.map((one) => ({ ...one, cliloc: 1080388 })),
        ...rows([
          [0xf2e, 0, 0, 6],
          [0xf12, 0, 0, 3],
          [0xf29, 0, 0, 1],
          [0xf24, 0, 0, 5],
          [0xf21, 0, 0, 1],
          [0xf2b, 0, 0, 3],
          [0xf2f, 0, 0, 4],
          [0xf23, 0, 0, 3],
          [0xf27, 0, 0, 3],
        ]),
      ],
    },
  ],
};

/** The ankh of sacrifice, facing south or east. */
const ANKH: RewardAddonType = {
  deed: 'ankh of sacrifice deed',
  cliloc: 1080397, // Deed For An Ankh Of Sacrifice
  since: 'ml',
  behaviour: 'ankh',
  pieceCliloc: 1027772, // Ankh of Sacrifice
  looks: [
    {
      name: 1080398, // Ankh of Sacrifice South
      pieces: rows([
        [0x1e5d, 0, 0],
        [0x1e5c, 1, 0],
        [0x1cd2, 0, 1],
        [0x1cd8, 1, 1],
        [0x1ccd, 0, 2],
        [0x1cce, 1, 2],
      ]),
    },
    {
      name: 1080399, // Ankh of Sacrifice East
      pieces: rows([
        [0x1d98, 0, 0],
        [0x1d97, 0, 1],
        [0x1cd6, 1, 0],
        [0x1cd4, 1, 1],
        [0x1cd0, 2, 0],
        [0x1cce, 2, 1],
      ]),
    },
  ],
};

// ---- High Seas -------------------------------------------------------------------------------

/** The lighthouse (Publish 85), two pieces, under no roof. */
const LIGHTHOUSE: RewardAddonType = {
  deed: 'lighthouse deed',
  cliloc: 1154582, // Deed for a Lighthouse
  since: 'hs',
  behaviour: 'lighthouse',
  looks: [{ name: 1154582, pieces: [at(18212), at(18223, -1, 0)] }],
};

/** The sheep statue (Publish 73): shorn-looking while it has nothing to give. */
export const SHEEP_FULL = 0x4a94,
  SHEEP_BARE = 0x4a95;
const SHEEP: RewardAddonType = {
  deed: 'sheep statue deed',
  cliloc: 1151835, // Sheep Statue Deed
  since: 'hs',
  behaviour: 'sheep',
  looks: [{ name: 1151835, pieces: [at(SHEEP_BARE)] }],
};

/** A craft station: its tool, lit while turned on, and the stool or crates beside it that take tools for charges, facing south or east. */
const station = (
  deed: string,
  cliloc: number,
  since: EraKey,
  trade: string,
  tool: { cliloc: number; south: [number, number]; east: [number, number] },
  drop: { cliloc: number; south: [number, number, number]; east: [number, number, number] },
): RewardAddonType => ({
  deed,
  cliloc,
  since,
  behaviour: 'station',
  trade,
  looks: [
    {
      name: 1075386, // South
      pieces: [
        at(tool.south[0], 0, 0, 0, { role: 'tool', active: tool.south[1], cliloc: tool.cliloc }),
        at(drop.south[0], drop.south[1], drop.south[2], 0, { role: 'drop', cliloc: drop.cliloc }),
      ],
    },
    {
      name: 1075387, // East
      pieces: [
        at(tool.east[0], 0, 0, 0, { role: 'tool', active: tool.east[1], cliloc: tool.cliloc }),
        at(drop.east[0], drop.east[1], drop.east[2], 0, { role: 'drop', cliloc: drop.cliloc }),
      ],
    },
  ],
});

/** The most charges a station holds (Publish 88: "The machines will hold 5000 charges of their respective tools"). */
export const STATION_CHARGES = 5000;

const STATIONS: readonly RewardAddonType[] = [
  // Publish 88 (19 November 2014).
  station(
    'sewing machine deed',
    1123504,
    'hs',
    'Tailoring',
    { cliloc: 1123504, south: [39496, 39480], east: [39497, 39488] },
    { cliloc: 1123522, south: [39498, -1, 0], east: [39498, 0, 1] },
  ),
  station(
    'smithing press deed',
    1123577,
    'hs',
    'Blacksmithy',
    { cliloc: 1123577, south: [39592, 39553], east: [39593, 39561] },
    { cliloc: 1123593, south: [39569, -1, 0], east: [39569, 0, 1] },
  ),
  // Publish 91 (17 November 2015).
  station(
    'spinning lathe deed',
    1156369,
    'tol',
    'Carpentry',
    { cliloc: 1156369, south: [39962, 39963], east: [39972, 39973] },
    { cliloc: 1024014, south: [40006, -1, 0], east: [40007, 0, 1] },
  ),
  station(
    'fletching station deed',
    1156370,
    'tol',
    'BowFletching',
    { cliloc: 1124006, south: [39982, 39983], east: [39992, 39993] },
    { cliloc: 1124006, south: [40004, -1, 0], east: [40003, 1, 0] },
  ),
  // Publish 95 (17 November 2016).
  station(
    'bbq smoker deed',
    1157071,
    'tol',
    'Cooking',
    { cliloc: 1157071, south: [40344, 40345], east: [40350, 40351] },
    { cliloc: 1157071, south: [40349, -1, 0], east: [40355, 0, -1] },
  ),
  station(
    'alchemy station deed',
    1157070,
    'tol',
    'Alchemy',
    { cliloc: 1157070, south: [40323, 40324], east: [40334, 40335] },
    { cliloc: 1157070, south: [40332, 1, 0], east: [40343, 0, -1] },
  ),
  // Publish 98.2 (17 October 2017).
  station(
    'writing desk deed',
    1157989,
    'tol',
    'Inscription',
    { cliloc: 1124962, south: [40938, 40939], east: [40945, 40946] },
    { cliloc: 1124962, south: [40953, 1, 0], east: [40952, 0, -1] },
  ),
  // Endless Journey. Publish 104 (19 March 2019): "Tinker Bench (7th Year): A power tool for
  // tinkering that stores up to 5000 charges", its stool beside it.
  station(
    'tinker bench deed',
    1125529,
    'ej',
    'Tinkering',
    { cliloc: 1125529, south: [0xa213, 0xa212], east: [0xa21b, 0xa21a] },
    { cliloc: 1015078, south: [0xa211, 0, 1], east: [0xa211, 1, 0] }, // Stool
  ),
  // Publish 108 (24 March 2020): the glass kiln ("power tool with heat source function": it is its
  // own forge, so a glassblower needs none beside it) and the enchanted sculpting tool (Masonry),
  // both of the seventh year. Each faces as the client's art is named: the kiln's bench for the
  // south is "glassblowing_table_s", the sculpting tool's "masonry_tool_off_Sou".
  station(
    'glass kiln deed',
    1159420,
    'ej',
    'Glassblowing',
    { cliloc: 1126312, south: [0xa530, 0xa531], east: [0xa534, 0xa535] }, // kiln
    { cliloc: 1015081, south: [0xa52f, 0, 1], east: [0xa52e, 1, 0] }, // Bench
  ),
  station(
    'enchanted sculpting tool deed',
    1159421,
    'ej',
    'Masonry',
    { cliloc: 1029241, south: [0xa540, 0xa539], east: [0xa538, 0xa541] }, // sculpture
    { cliloc: 1029241, south: [0xa549, 0, 1], east: [0xa548, 1, 0] },
  ),
];

/** Davies' Locker (Publish 79), facing south or east. */
const LOCKER: RewardAddonType = {
  deed: 'davies locker deed',
  cliloc: 1153535, // deed to davies' locker
  since: 'hs',
  behaviour: 'locker',
  pieceCliloc: 1153534, // Davies' Locker
  looks: [
    {
      name: 1116332, // South
      pieces: rows([
        [19455, 0, 0],
        [19456, 1, 0],
        [19457, 2, 0],
        [19453, 0, 1],
        [19452, 1, 1],
        [19454, 2, 1],
      ]),
    },
    {
      name: 1116333, // East
      pieces: rows([
        [19449, 0, 0],
        [19448, 1, 0],
        [19450, 0, 1],
        [19447, 1, 1],
        [19451, 0, 2],
        [19446, 1, 2],
      ]),
    },
  ],
};
/** How many maps and messages Davies' Locker holds. */
export const LOCKER_HOLDS = 500;

/** The gadgetry table (Publish 85), facing south or east. */
const GADGETRY: RewardAddonType = {
  deed: 'gadgetry table deed',
  cliloc: 1154583, // Deed for a Gadgetry Table
  since: 'hs',
  behaviour: 'gadgetry',
  pieceCliloc: 1098558, // gadgetry table
  question: 1154194, // Choose a Facing:
  looks: [
    {
      name: 1075386,
      pieces: rows([
        [20372, 1, 0],
        [20362, 0, 0],
        [20352, -1, 0],
        [19687, -1, 1],
      ]),
    },
    {
      name: 1075387,
      pieces: rows([
        [19692, 1, 1],
        [20382, 0, 1],
        [20392, 0, 0],
        [20402, 0, -1],
      ]),
    },
  ],
};

/** A rug of the tenth year (Publish 69; the smaller size Publish 69.3), large or small, east or south: each a gift a week. */
const rug = (
  deed: string,
  cliloc: number,
  pieceCliloc: number,
  gives: 'map' | 'seed' | 'bottle',
  names: readonly [string, string, string, string],
  tables: readonly [Piece[], Piece[], Piece[], Piece[]],
): RewardAddonType => ({
  deed,
  cliloc,
  since: 'hs',
  behaviour: 'rug',
  pieceCliloc,
  gives,
  question: 1076583, // Please select your rug size
  looks: tables.map((pieces, i) => ({ name: names[i]!, pieces })),
});

const SKULL_RUG = rug(
  'skull rug deed',
  1150120,
  1150120, // Skull Rug
  'map',
  ['Skull Rug East 7x7', 'Skull Rug South 7x7', 'Skull Rug East 3x5', 'Skull Rug South 3x5'],
  [
    rows([
      [14495, -1, -3],
      [14494, 0, -3],
      [14493, 1, -3],
      [14496, 2, -3],
      [14486, 0, -1],
      [14487, -1, -1],
      [14480, 2, 1],
      [14471, 0, 3],
      [14474, 0, 2],
      [14481, 1, 0],
      [14479, -1, 1],
      [14488, 2, -1],
      [14476, 2, 2],
      [14473, 1, 2],
      [14485, 1, -1],
      [14491, -1, -2],
      [14492, 2, -2],
      [14470, 1, 3],
      [14475, -1, 2],
      [14490, 0, -2],
      [14484, 2, 0],
      [14472, -1, 3],
      [14478, 0, 1],
      [14469, 2, 3],
      [14477, 1, 1],
      [14489, 1, -2],
      [14483, -1, 0],
      [14482, 0, 0],
    ]),
    rows([
      [14456, 0, 2],
      [14455, 0, -1],
      [14441, -3, 2],
      [14451, -1, -1],
      [14466, 3, 0],
      [14442, -3, 1],
      [14445, -2, 1],
      [14468, 3, 2],
      [14453, 0, 1],
      [14444, -3, -1],
      [14460, 1, 2],
      [14467, 3, -1],
      [14461, 2, 1],
      [14462, 2, 0],
      [14459, 1, -1],
      [14447, -2, -1],
      [14450, -1, 0],
      [14454, 0, 0],
      [14452, -1, 2],
      [14448, -2, 2],
      [14446, -2, 0],
      [14449, -1, 1],
      [14463, 2, -1],
      [14458, 1, 0],
      [14464, 2, 2],
      [14465, 3, 1],
      [14457, 1, 1],
      [14443, -3, 0],
    ]),
    rows([
      [18198, 1, 2],
      [18199, 0, 2],
      [18200, -1, 2],
      [18209, 1, 1],
      [18210, 0, 1],
      [18211, -1, 1],
      [18244, -1, -2],
      [18243, 0, -2],
      [18242, 1, -2],
      [18241, -1, -1],
      [18240, 0, -1],
      [18239, 1, -1],
      [18238, -1, 0],
      [18236, 1, 0],
      [18237, 0, 0],
    ]),
    rows([
      [18197, 1, 1],
      [18196, -2, 1],
      [18195, -1, 1],
      [18194, 2, 1],
      [18193, 0, 1],
      [18192, 1, 0],
      [18191, 0, -1],
      [18190, 2, -1],
      [18189, 1, -1],
      [18188, -1, -1],
      [18187, -1, 0],
      [18186, 2, 0],
      [18185, -2, -1],
      [18184, -2, 0],
      [18183, 0, 0],
    ]),
  ],
);
const ROSE_RUG = rug(
  'rose rug deed',
  1150121,
  1150121, // Rose Rug
  'seed',
  ['Rose Rug East 7x7', 'Rose Rug South 7x7', 'Rose Rug East 3x5', 'Rose Rug South 3x5'],
  [
    rows([
      [14551, 2, -3],
      [14550, 0, -3],
      [14549, 1, -3],
      [14552, -1, -3],
      [14542, 0, -1],
      [14543, 2, -1],
      [14536, -1, 1],
      [14527, 0, 3],
      [14530, 0, 2],
      [14537, 1, 0],
      [14535, 2, 1],
      [14544, -1, -1],
      [14532, -1, 2],
      [14529, 1, 2],
      [14541, 1, -1],
      [14547, 2, -2],
      [14548, -1, -2],
      [14526, 1, 3],
      [14531, 2, 2],
      [14546, 0, -2],
      [14540, -1, 0],
      [14528, -1, 3],
      [14534, 0, 1],
      [14525, 2, 3],
      [14533, 1, 1],
      [14545, 1, -2],
      [14539, 2, 0],
      [14538, 0, 0],
    ]),
    rows([
      [14512, 0, -1],
      [14511, 0, 2],
      [14497, -3, 2],
      [14507, -1, 2],
      [14498, -3, 1],
      [14501, -2, 1],
      [14509, 0, 1],
      [14500, -3, -1],
      [14516, 1, -1],
      [14517, 2, 1],
      [14518, 2, 0],
      [14515, 1, 2],
      [14503, -2, 2],
      [14506, -1, 0],
      [14510, 0, 0],
      [14508, -1, -1],
      [14504, -2, -1],
      [14502, -2, 0],
      [14505, -1, 1],
      [14519, 2, 2],
      [14514, 1, 0],
      [14520, 2, -1],
      [14513, 1, 1],
      [14499, -3, 0],
      [14522, 3, 0],
      [14521, 3, 1],
      [14523, 3, 2],
      [14524, 3, -1],
    ]),
    rows([
      [18249, 0, -1],
      [18248, -1, -1],
      [18250, 1, -1],
      [18251, -1, 0],
      [18252, 1, 2],
      [18253, 1, 0],
      [18246, 0, -2],
      [18254, -1, 1],
      [18255, 0, 1],
      [18256, 1, 1],
      [18257, -1, 2],
      [18258, 0, 2],
      [18259, -1, -2],
      [18245, 0, 0],
      [18247, 1, -2],
    ]),
    rows([
      [18269, 1, 1],
      [18270, 1, 0],
      [18271, 1, -1],
      [18272, -2, 0],
      [18273, -2, 1],
      [18274, -2, -1],
      [18268, 0, -1],
      [18260, 0, 0],
      [18261, 2, 0],
      [18264, -1, 0],
      [18265, -1, -1],
      [18266, 0, 1],
      [18267, 2, 1],
      [18262, 2, -1],
      [18263, -1, 1],
    ]),
  ],
);
const DOLPHIN_RUG = rug(
  'dolphin rug deed',
  1150122,
  1150122, // Dolphin Rug
  'bottle',
  [
    'Dolphin Rug East 7x7',
    'Dolphin Rug South 7x7',
    'Dolphin Rug East 3x5',
    'Dolphin Rug South 3x5',
  ],
  [
    rows([
      [14590, 1, -1],
      [14586, 1, -2],
      [14589, 0, -1],
      [14592, -1, -1],
      [14593, 0, 0],
      [14597, 0, 1],
      [14596, -1, 0],
      [14600, -1, 1],
      [14604, -1, 2],
      [14585, 0, -2],
      [14587, 2, -2],
      [14591, 2, -1],
      [14601, 0, 2],
      [14588, -1, -2],
      [14581, -1, -3],
      [14582, 0, -3],
      [14583, 1, -3],
      [14584, 2, -3],
      [14605, 0, 3],
      [14606, 1, 3],
      [14595, 2, 0],
      [14599, 2, 1],
      [14603, 2, 2],
      [14608, -1, 3],
      [14607, 2, 3],
      [14594, 1, 0],
      [14602, 1, 1],
      [14598, 1, 2],
    ]),
    rows([
      [14553, -3, 2],
      [14554, -3, 1],
      [14555, -3, 0],
      [14556, -3, -1],
      [14557, -2, 1],
      [14558, -2, 0],
      [14559, -2, -1],
      [14560, -2, 2],
      [14561, -1, 1],
      [14562, -1, 0],
      [14564, -1, 2],
      [14565, 0, 1],
      [14568, 0, 2],
      [14563, -1, -1],
      [14567, 0, -1],
      [14566, 0, 0],
      [14571, 1, -1],
      [14578, 3, 0],
      [14572, 1, 2],
      [14569, 1, 1],
      [14576, 2, 2],
      [14580, 3, 2],
      [14573, 2, 1],
      [14577, 3, 1],
      [14579, 3, -1],
      [14575, 2, -1],
      [14570, 1, 0],
      [14574, 2, 0],
    ]),
    rows([
      [18283, 1, 0],
      [18276, 1, 1],
      [18289, 1, 2],
      [18288, 0, 2],
      [18287, -1, -2],
      [18286, 1, -2],
      [18285, 0, -2],
      [18284, -1, 2],
      [18282, -1, 1],
      [18281, -1, 0],
      [18280, 1, -1],
      [18279, 0, -1],
      [18278, -1, -1],
      [18277, 0, 1],
      [18275, 0, 0],
    ]),
    rows([
      [18393, 2, -1],
      [18392, -2, -1],
      [18391, -2, 1],
      [18390, 1, -1],
      [18300, 1, 0],
      [18299, 1, 1],
      [18298, 0, -1],
      [18297, 2, 0],
      [18296, 0, 1],
      [18295, -1, -1],
      [18294, -1, 0],
      [18293, -1, 1],
      [18292, 2, 1],
      [18291, -2, 0],
      [18290, 0, 0],
    ]),
  ],
);

/** The garden shed (Publish 79): the shed and its barrel hold things, with its other pieces about them. */
export const SHED_GRAPHICS = { south: [0x4be7, 0x4be9], east: [0x4beb, 0x4bed] } as const;
const SHED: RewardAddonType = {
  deed: 'garden shed deed',
  cliloc: 1153491, // Garden Shed Deed
  since: 'hs',
  behaviour: 'shed',
  pieceCliloc: 1153492, // garden shed
  question: 1071175, // Please select your vanity position.
  looks: [
    {
      name: 1153490, // Garden Shed (South)
      pieces: [
        at(0x4be7, 0, 0, 0, { role: 'shed' }),
        at(0x4be9, 2, 0, 0, { role: 'barrel' }),
        ...rows([
          [0x4be2, 2, -1],
          [0x4be5, -1, -1],
          [0x4bde, -1, -2],
          [0x4be1, 2, -2],
          [0x4be8, 1, 0],
          [0x4be3, 1, -1],
          [0x4be6, -1, 0],
          [0x4be0, 1, -2],
          [0x4be4, 0, -1],
        ]),
      ],
    },
    {
      name: 1153489, // Garden Shed (East)
      pieces: [
        at(0x4beb, 0, 0, 0, { role: 'shed' }),
        at(0x4bed, 0, -2, 0, { role: 'barrel' }),
        ...rows([
          [0x4bea, 0, 1],
          [0x4bec, 0, -1],
          [0x4bf1, -1, 1],
          [0x4bf0, -1, 0],
          [0x4bef, -2, -1],
          [0x4bee, -1, -2],
          [0x4bf5, -2, -2],
          [0x4bf3, -2, 0],
          [0x4bea, -2, 1],
        ]),
      ],
    },
  ],
};

// ---- Time of Legends: Publish 98.2 (17 October 2017) --------------------------------------------

/** The koi pond, animated, in three sizes; some pieces lie one above the floor. */
const KOI_POND: RewardAddonType = {
  deed: 'koi pond deed',
  cliloc: 1157996, // Koi Pond
  since: 'tol',
  behaviour: 'decor',
  question: 1071175, // Please select your item
  looks: [
    {
      name: 1158000, // Small Koi Pond
      pieces: rows([
        [40980, -1, 0],
        [40978, 0, 1],
        [40984, 1, 0],
        [40983, 1, -1],
        [40982, 0, -1],
        [40981, -1, -1],
        [40980, 1, 0],
        [40979, -1, 1],
        [40978, 1, -1],
        [40977, 1, 1],
        [40985, 1, 1, 1],
      ]),
    },
    {
      name: 1158001, // Medium Koi Pond
      pieces: rows([
        [41004, 2, -1],
        [40977, 2, 2],
        [41006, 2, 1],
        [41005, 2, 0],
        [41001, 1, -2],
        [41000, -1, -2],
        [40999, 0, -2],
        [40998, -2, -1],
        [40997, -2, 0],
        [40996, -2, 1],
        [40995, -2, 2],
        [40994, -1, 2],
        [40993, 0, 2],
        [40992, 1, 2],
        [41007, 2, 2, 1],
      ]),
    },
    {
      name: 1158002, // Large Koi Pond
      pieces: rows([
        [41037, 3, 0, 1],
        [41038, 3, 0, 1],
        [41035, 3, -2, 1],
        [41036, 3, -1, 1],
        [41038, 3, 1, 1],
        [41016, 3, 3, 1],
        [41039, 3, 2, 1],
        [41024, -3, 1],
        [41022, -3, 3, 1],
        [41021, -2, 3, 1],
        [41020, -1, 3, 1],
        [41019, 0, 3, 1],
        [41025, -3, 0, 1],
        [41018, 1, 3, 1],
        [41032, 1, -3, 1],
        [41031, 0, -3, 1],
        [41026, -3, -1, 1],
        [41027, -3, -2, 1],
        [41029, -2, -3, 1],
        [41030, -1, -3, 1],
        [41017, 2, 3, 1],
        [41040, 2, 2, 1],
      ]),
    },
  ],
};

// ---- Endless Journey: Publishes 104, 108 and 110 ----------------------------------------------

/**
 * The water wheel (Publish 104, the tenth year: "A house addon that can be placed on existing water
 * features like the koi pond. It functions as a water source"), facing south or east.
 */
const WATER_WHEEL: RewardAddonType = {
  deed: 'water wheel deed',
  cliloc: 1158881, // Water Wheel
  since: 'ej',
  behaviour: 'decor',
  pieceCliloc: 1125222, // water wheel
  question: 1154194, // Choose a Facing:
  onWater: true,
  looks: [
    { name: 1075386, pieces: [at(0xa0f8)] }, // South
    { name: 1075387, pieces: [at(0xa0ee)] }, // East
  ],
};
/** The water wheel's art, every frame of either way it faces: a water source to game/crafting/crafting.ts. */
export const WATER_WHEEL_GRAPHICS: readonly number[] = Array.from(
  { length: 20 },
  (_, i) => 0xa0ee + i,
);

/**
 * The repair bench (Publish 104, the fifth year: "stores and uses repair deeds from all crafting
 * systems, with up to 500 charges per skill"), facing south or east.
 */
const REPAIR_BENCH: RewardAddonType = {
  deed: 'repair bench deed',
  cliloc: 1158860, // Repair Bench
  since: 'ej',
  behaviour: 'repair',
  pieceCliloc: 1158860,
  question: 1154194,
  looks: [
    { name: 1075386, pieces: [at(0xa278)] },
    { name: 1075387, pieces: [at(0xa27f)] },
  ],
};
/** The most charges a repair bench holds of each trade. */
export const BENCH_CHARGES = 500;
/**
 * The trades a repair bench holds deeds of, each with the client's word for the skill and the
 * picture its window shows: those whose repair service contracts this server writes (game/crafting/crafting.ts).
 * A tinker's is not here: tinkers write no contracts, so the bench has none of theirs to hold.
 */
export const BENCH_TRADES: readonly { trade: string; cliloc: number; picture: number }[] = [
  { trade: 'Blacksmithy', cliloc: 1044067, picture: 0x0fb4 },
  { trade: 'Carpentry', cliloc: 1044071, picture: 0x1034 },
  { trade: 'Tailoring', cliloc: 1044094, picture: 0x0f9d },
  { trade: 'BowFletching', cliloc: 1015156, picture: 0x1022 },
  { trade: 'Masonry', cliloc: 1072392, picture: 0x12b3 },
  { trade: 'Glassblowing', cliloc: 1072393, picture: 0x182d },
];

/**
 * The enchanted granite cart (Publish 108, the sixth year: "It produces 2 granite every 24 hours,
 * holds up to 20 units, and can be hued"), facing south or east, its cargo beside it. Each way is
 * as the client's art is named ("granite_cart_south").
 */
const GRANITE_CART: RewardAddonType = {
  deed: 'enchanted granite cart deed',
  cliloc: 1159422, // Enchanted Granite Cart
  since: 'ej',
  behaviour: 'cart',
  question: 1154194,
  dyeable: true,
  looks: [
    {
      name: 1075386,
      sort: 'granite',
      pieces: [at(0xa54a, 0, 0, 0, { cliloc: 1126338 }), at(0xa54c, 1, 1, 0, { cliloc: 1126338 })], // cart
    },
    {
      name: 1075387,
      sort: 'granite',
      pieces: [at(0xa54b, 0, 0, 0, { cliloc: 1126338 }), at(0xa54d, 1, 1, 0, { cliloc: 1126338 })],
    },
  ],
};
/** The granite a cart gives, two of one sort at a time: plain, or of one of the eight metals' colours. */
export const CART_GRANITE: readonly string[] = [
  'granite',
  'dull copper granite',
  'shadow iron granite',
  'copper granite',
  'bronze granite',
  'golden granite',
  'agapite granite',
  'verite granite',
  'valorite granite',
];

/**
 * The Gargish Totem of Essence (Publish 110, the seventh year: "Produces Imbuing Essences at
 * 1/week up to 10"; "can be dyed with regular, pigment, and promotional dyes"), given to the
 * house's owner or whoever placed it, one at a time.
 */
const TOTEM: RewardAddonType = {
  deed: 'gargish totem of essence deed',
  cliloc: 1159556, // Gargish Totem of Essence
  since: 'ej',
  behaviour: 'totem',
  pieceCliloc: 1126813, // totem
  dyeable: true,
  looks: [{ name: 1159556, pieces: [at(0xa725)] }],
};
/** The essences a totem gives, one of ten at random. */
export const TOTEM_ESSENCES: readonly string[] = [
  'essence balance',
  'essence singularity',
  'essence diligence',
  'essence achievement',
  'essence precision',
  'essence passion',
  'essence feeling',
  'essence order',
  'essence control',
  'essence direction',
];

export const REWARD_ADDONS: readonly RewardAddonType[] = [
  CANNON,
  STUMP,
  BANNER,
  CART,
  ANKH,
  LIGHTHOUSE,
  SHEEP,
  ...STATIONS,
  LOCKER,
  GADGETRY,
  SKULL_RUG,
  ROSE_RUG,
  DOLPHIN_RUG,
  SHED,
  KOI_POND,
  WATER_WHEEL,
  REPAIR_BENCH,
  GRANITE_CART,
  TOTEM,
];
export const rewardAddonOf = (deed: string | undefined): RewardAddonType | undefined =>
  REWARD_ADDONS.find((type) => type.deed === deed);

// ---- what they give, and how fast --------------------------------------------------------------

const DAY = 86_400_000;

/**
 * What builds up in each and gives out, by Publish 55's words ("10 random
 * logs a day, storing up to 100"; the ore cart "10 ingots a day (max 100
 * stored)", the gem cart "5 gems a day (max 50 stored)"), the sheep's as the
 * stump's, and the rugs one a week, ten at most: how much comes each time,
 * how often, the most it keeps, and how much one use takes.
 */
export const STORES = {
  stump: { per: 10, every: DAY, most: 100, take: 10 },
  ore: { per: 10, every: DAY, most: 100, take: 10 },
  gems: { per: 5, every: DAY, most: 50, take: 5 },
  sheep: { per: 10, every: DAY, most: 100, take: 10 },
  rug: { per: 1, every: 7 * DAY, most: 10, take: 1 },
  granite: { per: 2, every: DAY, most: 20, take: 2 },
  totem: { per: 1, every: 7 * DAY, most: 10, take: 1 },
} as const;
export type StoreKind = keyof typeof STORES;

/**
 * A store brought up to a moment: what it holds then, and from when the next
 * share is counted. Every whole stretch since it was last counted adds its
 * share, up to the most it keeps; once full, the clock starts again from
 * the moment, so nothing is owed for the time it sat full.
 */
export function accrue(
  kind: StoreKind,
  held: number,
  since: number,
  now: number,
): { held: number; since: number } {
  const store = STORES[kind];
  const stretches = Math.max(0, Math.floor((now - since) / store.every));
  if (stretches === 0) return { held, since };
  const total = held + stretches * store.per;
  if (total >= store.most) return { held: store.most, since: now };
  return { held: total, since: since + stretches * store.every };
}

/** The logs a stump gives, one sort at a time: plain, or of one of the six woods. */
export const STUMP_LOGS: readonly string[] = [
  'log',
  'ash log',
  'oak log',
  'yew log',
  'heartwood log',
  'bloodwood log',
  'frostwood log',
];
/** The ingots an ore cart gives: iron, or of one of the eight coloured metals. */
export const CART_INGOTS: readonly string[] = [
  'iron ingot',
  'dull copper ingots',
  'shadow iron ingots',
  'copper ingots',
  'bronze ingots',
  'golden ingots',
  'agapite ingots',
  'verite ingots',
  'valorite ingots',
];
/** The gems a gem cart gives: the nine of old and Mondain's Legacy's six. */
export const CART_GEMS: readonly string[] = [
  'amber',
  'amethyst',
  'citrine',
  'diamond',
  'emerald',
  'ruby',
  'sapphire',
  'star sapphire',
  'tourmaline',
  'perfect emerald',
  'dark sapphire',
  'turquoise',
  'ecru citrine',
  'fire ruby',
  'blue diamond',
];
/** What a sheep statue gives: wool, or leather of one of the four sorts. */
export const SHEEP_GIVES: readonly string[] = [
  'wool',
  'leather',
  'spined leather',
  'horned leather',
  'barbed leather',
];
/** The facets a skull rug's map is for: Trammel, Ilshenar, Malas, Felucca, Tokuno and Ter Mur. */
export const RUG_FACETS: readonly number[] = [1, 2, 3, 0, 4, 5];

// ---- the decorative cannon ---------------------------------------------------------------------

/** What a full keg of explosion potions charges a cannon with, by the potion. */
export const CANNON_CHARGES: Readonly<Record<string, number>> = {
  'lesser explosion potion': 5,
  'explosion potion': 10,
  'greater explosion potion': 15,
};
/** How far a cannon fires, and how near it may not. */
export const CANNON_REACH = 14,
  CANNON_NEAREST = 2;
/** The bursts where a shot lands, and its sounds. */
export const CANNON_BURSTS = [0x36b0, 0x3728, 0x3709, 0x36fe],
  CANNON_SOUNDS = [0x11b, 0x11c, 0x11d];

/**
 * Whether a cannon facing a way may fire at a spot so far from it: ahead of
 * it, no more than a third of the way to one side as it is ahead, farther
 * than two tiles and no farther than fourteen. 'near' for one too close,
 * 'off' for one outside its sweep or reach.
 */
export function cannonAim(
  facing: 'north' | 'east' | 'south' | 'west',
  dx: number,
  dy: number,
): 'ok' | 'near' | 'off' {
  if (Math.max(Math.abs(dx), Math.abs(dy)) <= CANNON_NEAREST) return 'near';
  const [ahead, aside] =
    facing === 'north'
      ? [-dy, dx]
      : facing === 'south'
        ? [dy, dx]
        : facing === 'east'
          ? [dx, dy]
          : [-dx, dy];
  const swept = ahead > 0 && Math.abs(aside) <= ahead / 3;
  return swept && Math.max(Math.abs(dx), Math.abs(dy)) <= CANNON_REACH ? 'ok' : 'off';
}

// ---- the gadgetry table's golem -----------------------------------------------------------------

/** How strong the golem is built, by its builder's Tinkering: all of it from 100, less by tenths below, three fifths at the least. */
export function golemScalar(tinkering: number): number {
  if (tinkering >= 100) return 1;
  if (tinkering >= 90) return 0.9;
  if (tinkering >= 80) return 0.8;
  if (tinkering >= 70) return 0.7;
  return 0.6;
}
/** One golem a day from a table, and the hands it takes (Publish 85: "Takes 3 slots", "Can claim one every 24 hours"). */
export const GOLEM_EVERY = DAY,
  GOLEM_SLOTS = 3;

/** The ankh of sacrifice: an hour before it raises the same one again. */
export const ANKH_EVERY = 3_600_000;
