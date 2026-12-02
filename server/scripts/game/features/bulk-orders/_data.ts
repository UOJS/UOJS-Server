/**
 * Time of Legends' bulk orders (Publish 95, 17 November 2016, with Publish
 * 96's additions): the eight trades, what each order is worth in points and
 * gold, and each trade's rewards with what they cost (index.ts uses
 * them).
 *
 * - **The trades.** Blacksmithy and Tailoring as before, and six more, each
 *   of its own shopkeepers: Alchemy (alchemists, and Ter Mur's Thepem and
 *   Zosilem), Carpentry (carpenters), Cooking (cooks), Bowcraft and Fletching
 *   (bowyers), Inscription (scribes) and Tinkering (tinkers).
 * - **Materials.** A smith's and a tinker's order may ask for a coloured
 *   metal, a tailor's for a coloured leather, a carpenter's and a bowyer's for
 *   a coloured wood (oak, ash, yew, heartwood, bloodwood, frostwood). An
 *   alchemist's, a scribe's and a cook's take none, and an alchemist's and a
 *   scribe's are never exceptional. Some things are never exceptional and
 *   never of a material: the arrows, bolts, kindling and shafts; the
 *   enchanted apples, tribal paint, grapes of wrath and egg bombs; the cooked
 *   birds, fish steaks, fried eggs, legs of lamb and ribs; the gears, axles,
 *   springs, axle with gears, clock parts and frames, clocks, potion kegs,
 *   metal container engravers, hinges and sextant parts. A tinker's tools and
 *   jewels take no metal; a tinker's jewel asks for a gem.
 * - **Points.** An order is worth 10, 25 or 50 for ten, fifteen or twenty
 *   things, and more for what it asks: being exceptional, a material, and a
 *   large order's set (each trade's own figures below). Handed in, it is
 *   either claimed at once (a reward of up to its worth, the rest lost) or
 *   banked: a small order banks a fiftieth of its worth, a large one a fifth
 *   (uo.com: "2% of the full value for small bods, 20% for large bods").
 * - **Gold.** A small order pays half of what a shopkeeper asks for the
 *   thing, times how many it asked for (uo.com: "a 200-gold item requested 10
 *   times yields 1,000 gold"), where a shopkeeper sells it; a large one, or a
 *   small one of something nobody sells, by its trade's table, a tenth either
 *   way.
 *
 * What is done differently from the reference server, and why:
 * - Its tables have slips that cannot be meant, and here are mended: a
 *   tinker's three-part order paid as a single one, and its five- and
 *   six-part ones a part lower; a carpenter's two-part order paid as a
 *   single one; gold of 60,000 among 5,000s and of 1,250, 1,350 and 1,750
 *   among 12,500s, 13,500s and 17,500s. A bowyer's two- and three-part
 *   orders (the ammunition and the human bows) have no row of their own and
 *   are paid by the single order's, as there.
 * - Its cooking and bowyer's reward title deeds give a scribe's titles, and
 *   its alchemist's first title is shown as a tailor's; here each gives its
 *   own (the deed's words are 1157181 onward, one for each title, in order).
 * - Its tinker's Mechanic title costs 225, between the 310 and the 350 of a
 *   list kept in order of cost; uo.com's list has it at 325, and so here.
 * - A Nexus core's small order is worth 100 more (uo.com's alchemy table:
 *   110, 125 and 150), which the reference server leaves out.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

import { materialNamed } from '../../crafting/_materials.ts';

export type Trade =
  | 'Blacksmith'
  | 'Tailoring'
  | 'Alchemy'
  | 'Carpentry'
  | 'Cooking'
  | 'Fletching'
  | 'Inscription'
  | 'Tinkering';

/** Every trade, the two of every era first. */
export const TRADES: readonly Trade[] = [
  'Blacksmith',
  'Tailoring',
  'Alchemy',
  'Carpentry',
  'Cooking',
  'Fletching',
  'Inscription',
  'Tinkering',
];
/** Time of Legends' six. */
export const TOL_TRADES: readonly Trade[] = TRADES.slice(2);

export type MaterialSort = 'metal' | 'leather' | 'wood';

export interface TradeInfo {
  /** The skill it is of. */
  readonly skill: string;
  /** Its crafting trade, by the name game/crafting/crafting.ts has it under. */
  readonly craft: string;
  /** The kinds of shopkeepers that offer its orders. */
  readonly vendors: readonly string[];
  /** The deed's colour. */
  readonly hue: number;
  /** What a material it may ask for is of. */
  readonly sort?: MaterialSort;
  /** Whether its orders may be exceptional. */
  readonly exceptional: boolean;
  /** The client's word for the trade, as the bulk order book's filter shows it. */
  readonly cliloc: number;
}

export const TRADE_INFO: Readonly<Record<Trade, TradeInfo>> = {
  Blacksmith: {
    skill: 'Blacksmithy',
    craft: 'Blacksmithy',
    vendors: ['blacksmith', 'armourer', 'armorer', 'weaponsmith', 'blacksmithguildmaster'],
    hue: 0x44e,
    sort: 'metal',
    exceptional: true,
    cliloc: 1044067,
  },
  Tailoring: {
    skill: 'Tailoring',
    craft: 'Tailoring',
    vendors: ['tailor', 'weaver'],
    hue: 0x483,
    sort: 'leather',
    exceptional: true,
    cliloc: 1044094,
  },
  Alchemy: {
    skill: 'Alchemy',
    craft: 'Alchemy',
    vendors: ['alchemist', 'thepem', 'zosilem'],
    hue: 2505,
    exceptional: false,
    cliloc: 1044060,
  },
  Carpentry: {
    skill: 'Carpentry',
    craft: 'Carpentry',
    vendors: ['carpenter'],
    hue: 1512,
    sort: 'wood',
    exceptional: true,
    cliloc: 1044071,
  },
  Cooking: {
    skill: 'Cooking',
    craft: 'Cooking',
    vendors: ['cook'],
    hue: 1169,
    exceptional: true,
    cliloc: 1044073,
  },
  Fletching: {
    skill: 'Bowcraft and Fletching',
    craft: 'BowFletching',
    vendors: ['bowyer'],
    hue: 1425,
    sort: 'wood',
    exceptional: true,
    cliloc: 1044068,
  },
  Inscription: {
    skill: 'Inscription',
    craft: 'Inscription',
    vendors: ['scribe'],
    hue: 2598,
    exceptional: false,
    cliloc: 1044083,
  },
  Tinkering: {
    skill: 'Tinkering',
    craft: 'Tinkering',
    vendors: ['tinker'],
    hue: 1109,
    sort: 'metal',
    exceptional: true,
    cliloc: 1044097,
  },
};

/** The trade a shopkeeper's orders are of, by its kind: from Time of Legends every trade's, before it only a smith's or a tailor's. */
export function tradeOfKind(kind: string | undefined, tol: boolean): Trade | undefined {
  if (!kind) return undefined;
  return (tol ? TRADES : TRADES.slice(0, 2)).find((trade) =>
    TRADE_INFO[trade].vendors.includes(kind),
  );
}

/** The coloured materials of each sort, in order, with the skill each takes and how likely each is (the rest is none). */
export const METALS = [
  'dull copper',
  'shadow iron',
  'copper',
  'bronze',
  'golden',
  'agapite',
  'verite',
  'valorite',
] as const;
export const LEATHERS = ['spined', 'horned', 'barbed'] as const;
export const WOODS = ['oak', 'ash', 'yew', 'heartwood', 'bloodwood', 'frostwood'] as const;
export const MATERIALS_OF: Readonly<Record<MaterialSort, readonly string[]>> = {
  metal: METALS,
  leather: LEATHERS,
  wood: WOODS,
};
/** The skill a material of an order takes. */
export const MATERIAL_SKILL: Readonly<Record<string, number>> = {
  'dull copper': 65,
  'shadow iron': 70,
  copper: 75,
  bronze: 80,
  golden: 85,
  agapite: 90,
  verite: 95,
  valorite: 100,
  spined: 65,
  horned: 80,
  barbed: 99,
  oak: 65,
  ash: 75,
  yew: 85,
  heartwood: 95,
  bloodwood: 95,
  frostwood: 95,
};
/** How likely each material is, by sort: none first, then each in order. */
export const MATERIAL_CHANCES: Readonly<Record<MaterialSort, readonly number[]>> = {
  metal: [0.501953125, 0.25, 0.125, 0.0625, 0.03125, 0.015625, 0.0078125, 0.00390625, 0.001953125],
  leather: [0.857421875, 0.125, 0.015625, 0.001953125],
  wood: [0.51371875, 0.29296875, 0.1171875, 0.046875, 0.01875, 0.0075, 0.003],
};
export const sortOfMaterial = (material: string | undefined): MaterialSort | undefined =>
  material === undefined
    ? undefined
    : (Object.keys(MATERIALS_OF) as MaterialSort[]).find((sort) =>
        MATERIALS_OF[sort].includes(material),
      );

/** The things that are never exceptional and never of a material, in an order of a later trade, by their kind's name run together. */
export const NEVER_EXCEPTIONAL = new Set([
  'arrow',
  'bolt',
  'kindling',
  'shaft',
  'enchantedapple',
  'tribalpaint',
  'grapesofwrath',
  'wrathgrapes',
  'eggbomb',
  'cookedbird',
  'fishsteak',
  'friedeggs',
  'lambleg',
  'ribs',
  'gears',
  'axle',
  'springs',
  'axlegears',
  'clockparts',
  'clock',
  'potionkeg',
  'clockframe',
  'metalcontainerengraver',
  'hinge',
  'sextantparts',
]);
/** A tinker's things that take no metal: its tools and its jewels. */
export const TINKER_NO_METAL = new Set([
  'mortarpestle',
  'smithyhammer',
  'skillet',
  'sewingkit',
  'fletchertools',
  'tongs',
  'sledgehammer',
  'saw',
  'froe',
  'floursifter',
  'clippers',
  'hatchet',
  'pickaxe',
  'goldring',
  'goldbracelet',
  'goldearrings',
]);
/** A tinker's jewels, which ask for a gem. */
export const JEWELS = new Set(['goldring', 'goldbracelet', 'goldearrings']);

/** A class name or a kind, run together and in small letters, to compare one with another. */
export const bare = (name: string): string => name.toLowerCase().replace(/[^a-z]/g, '');

/** The nine gems a tinker's jewel may be set with, in the client's order. */
export const GEMS = [
  'star sapphire',
  'emerald',
  'sapphire',
  'ruby',
  'citrine',
  'amethyst',
  'tourmaline',
  'amber',
  'diamond',
] as const;

// ---- points -------------------------------------------------------------------------------

/** What an order is, for its worth. */
export interface OrderFacts {
  readonly trade: Trade;
  readonly amount: number;
  readonly exceptional: boolean;
  readonly material?: string;
  readonly set?: string;
  /** How many things it asks for: one for a small order. */
  readonly parts: number;
  /** A small order's thing, by its class name. */
  readonly type?: string;
}

const amountPoints = (amount: number): number =>
  amount >= 20 ? 50 : amount >= 15 ? 25 : amount >= 10 ? 10 : 0;
const metalPoints = (material: string | undefined): number => {
  const at = METALS.indexOf(material as (typeof METALS)[number]);
  return at < 0 ? 0 : 200 + 50 * at;
};
const woodPoints = (material: string | undefined): number => {
  const at = WOODS.indexOf(material as (typeof WOODS)[number]);
  return at < 0 ? 0 : 300 + 50 * at;
};

/** What each trade's large sets add, by the set's name. */
export const SET_POINTS: Readonly<Partial<Record<Trade, Readonly<Record<string, number>>>>> = {
  Blacksmith: {
    ring: 200,
    chain: 300,
    plate: 400,
    polearms: 200,
    fencing: 300,
    axes: 350,
    swords: 350,
    maces: 350,
  },
  Carpentry: {
    cabinets: 250,
    armoire: 250,
    chests: 300,
    elvenweapons: 350,
    instruments: 250,
    weapons: 200,
    woodfurniture: 300,
  },
  Fletching: {
    ammunition: 200,
    humanbows1: 300,
    humanbows2: 300,
    elvenbows1: 350,
    elvenbows2: 250,
  },
  Inscription: {
    circle1: 200,
    circle4: 300,
    necromancy3: 300,
    necromancy2: 250,
    circle1and2: 200,
    necromancy1: 250,
    circle5: 300,
    circle7: 350,
    circle8: 400,
    books: 450,
  },
  Cooking: {
    dough: 200,
    unbakedpies: 250,
    barbeque: 300,
    sweets: 350,
    fruits: 400,
    miso: 450,
    sushi: 500,
  },
  Alchemy: { lesser: 200, regular: 250, greater: 300, explosive: 350, toxic: 400 },
  Tinkering: { jewelry: 200, keyglobe: 300, tools: 350, dining: 400 },
};

/** What an order is worth in points, from Time of Legends on (the earlier eras' smith's and tailor's are the same figures). */
export function pointsOf(o: OrderFacts): number {
  let p = amountPoints(o.amount);
  const set = o.set ? (SET_POINTS[o.trade]?.[o.set] ?? 0) : 0;
  switch (o.trade) {
    case 'Blacksmith':
      return p + (o.exceptional ? 200 : 0) + set + metalPoints(o.material);
    case 'Tailoring':
      p += o.exceptional ? 100 : 0;
      if (o.set) p += o.parts === 4 ? 300 : o.parts === 5 ? 400 : o.parts >= 6 ? 500 : 0;
      return (
        p +
        (o.material === 'spined'
          ? 50
          : o.material === 'horned'
            ? 100
            : o.material === 'barbed'
              ? 150
              : 0)
      );
    case 'Tinkering':
      return p + set + metalPoints(o.material) + (o.exceptional ? 200 : 0);
    case 'Carpentry':
    case 'Fletching':
      return p + (o.exceptional ? 200 : 0) + woodPoints(o.material) + set;
    case 'Inscription':
      return p + set;
    case 'Cooking':
      return p + (o.exceptional ? 200 : 0) + set;
    case 'Alchemy':
      // A Nexus core is worth a hundred more than another small order.
      return p + set + (!o.set && o.type && bare(o.type) === 'nexuscore' ? 100 : 0);
  }
}

/** The share of an order's worth banked: a fiftieth of a small order's, a fifth of a large one's. */
export const bankedOf = (points: number, large: boolean): number =>
  Math.round(points * (large ? 0.2 : 0.02) * 1e6) / 1e6;

/** The fame an order gives: its points over fifty, squared. */
export const fameOf = (points: number): number => Math.trunc(points / 50) ** 2;

// ---- gold ---------------------------------------------------------------------------------

/** A large order's gold, by the row of its parts and exceptional (normal, exceptional), then amount (10, 15, 20), then material (none and each in order). */
type GoldTable = readonly (readonly (readonly number[])[])[];

/** A tinker's, by parts: one, three, four, five, six. */
const TINKER_GOLD: GoldTable = [
  [
    [150, 150, 225, 225, 300, 300, 350, 350, 400],
    [225, 225, 325, 325, 450, 450, 450, 500, 500],
    [300, 400, 500, 500, 600, 750, 750, 900, 900],
  ],
  [
    [300, 300, 400, 500, 600, 600, 600, 700, 700],
    [450, 450, 650, 750, 900, 900, 900, 1000, 1000],
    [600, 750, 850, 1000, 1200, 1800, 1800, 1800, 2000],
  ],
  [
    [2500, 2500, 2500, 3500, 3500, 3500, 4500, 4500, 4500],
    [4000, 4000, 4000, 5500, 5500, 5500, 7000, 7000, 7000],
    [6000, 7000, 7500, 8000, 8000, 9000, 9000, 10000, 10000],
  ],
  [
    [4000, 4000, 5000, 5750, 6500, 6500, 6500, 7500, 8500],
    [6500, 6500, 7500, 8500, 10000, 10000, 10000, 12500, 12500],
    [8000, 10000, 10000, 12500, 12500, 15000, 15000, 20000, 20000],
  ],
  [
    [4000, 4000, 4000, 5000, 5000, 5000, 6000, 6000, 6000],
    [6000, 6000, 6000, 7500, 7500, 7500, 9000, 9000, 9000],
    [8000, 9000, 9500, 10000, 10000, 15000, 17500, 17500, 17500],
  ],
  [
    [5000, 5000, 6000, 6750, 7500, 7500, 8500, 8500, 9500],
    [7500, 7500, 8500, 9500, 11250, 11250, 11250, 15000, 15000],
    [10000, 12500, 12500, 15000, 15000, 20000, 20000, 25000, 25000],
  ],
  [
    [4000, 4000, 4000, 5000, 5000, 5000, 7000, 7000, 7000],
    [6000, 6000, 6000, 7500, 7500, 7500, 9000, 9000, 9000],
    [8000, 9000, 9500, 10000, 10000, 15000, 15000, 20000, 20000],
  ],
  [
    [5000, 5000, 6000, 6750, 7500, 7500, 9000, 9000, 15000],
    [7500, 7500, 8500, 9500, 11250, 11250, 15000, 15000, 15000],
    [10000, 12500, 12500, 15000, 15000, 20000, 20000, 25000, 25000],
  ],
  [
    [5000, 5000, 6000, 6000, 7500, 7500, 9000, 9000, 10500],
    [7500, 7500, 7500, 11250, 11250, 11250, 15000, 15000, 15000],
    [10000, 10000, 12500, 15000, 15000, 20000, 20000, 25000, 25000],
  ],
  [
    [7500, 7500, 8500, 9500, 10000, 10000, 12500, 12500, 15000],
    [11250, 11250, 12500, 13500, 15000, 15000, 20000, 20000, 25000],
    [15000, 17500, 17500, 20000, 20000, 30000, 30000, 40000, 50000],
  ],
];
/** The woods' rows, shared by a carpenter's (one, two, four, five parts) and a bowyer's (one, four, five): the single, then the large. */
const WOOD_SINGLE: GoldTable = [
  [
    [150, 150, 225, 225, 300, 300],
    [225, 225, 325, 325, 450, 450],
    [300, 400, 500, 500, 600, 750],
  ],
  [
    [300, 300, 400, 500, 600, 600],
    [450, 450, 650, 750, 900, 900],
    [600, 750, 850, 1000, 1200, 1800],
  ],
];
const WOOD_TWO: GoldTable = [
  [
    [2000, 2000, 2000, 2500, 2500, 2500],
    [3000, 3000, 3000, 3750, 3750, 3750],
    [4000, 4500, 4500, 5000, 5000, 7500],
  ],
  [
    [2500, 2500, 3000, 3350, 3350, 4000],
    [3750, 3750, 4250, 4750, 5200, 5200],
    [5000, 6100, 6100, 7000, 7000, 10000],
  ],
];
const WOOD_FOUR: GoldTable = [
  [
    [4000, 4000, 4000, 5000, 5000, 5000],
    [6000, 6000, 6000, 7500, 7500, 7500],
    [8000, 9000, 9500, 10000, 10000, 15000],
  ],
  [
    [5000, 5000, 6000, 6750, 7500, 7500],
    [7500, 7500, 8500, 9500, 11250, 11250],
    [10000, 12500, 12500, 15000, 15000, 20000],
  ],
];
const WOOD_FIVE: GoldTable = [
  [
    [5000, 5000, 6000, 6000, 7500, 7500],
    [7500, 7500, 7500, 11250, 11250, 11250],
    [10000, 10000, 12500, 15000, 15000, 20000],
  ],
  [
    [7500, 7500, 8500, 9500, 10000, 10000],
    [11250, 11250, 12500, 13500, 15000, 15000],
    [15000, 17500, 17500, 20000, 20000, 30000],
  ],
];
/** A scribe's, a cook's and an alchemist's, by parts (one, three, four, five, six), then amount. */
const PLAIN_GOLD: Readonly<Record<number, readonly number[]>> = {
  1: [150, 225, 300],
  3: [4000, 6000, 8000],
  4: [5000, 7500, 10000],
  5: [7500, 11250, 15000],
  6: [7500, 11250, 15000],
};

/** A large order's gold (or a small one's where nobody sells its thing), before the tenth either way; the smith's and tailor's are index.ts's. */
export function tableGold(o: OrderFacts): number | undefined {
  const quantity = o.amount >= 20 ? 2 : o.amount >= 15 ? 1 : 0;
  const ex = o.exceptional ? 1 : 0;
  switch (o.trade) {
    case 'Tinkering': {
      const row = { 1: 0, 3: 1, 4: 2, 5: 3, 6: 4 }[o.parts] ?? 0;
      const metal = METALS.indexOf(o.material as (typeof METALS)[number]) + 1;
      return TINKER_GOLD[row * 2 + ex]?.[quantity]?.[metal];
    }
    case 'Carpentry':
    case 'Fletching': {
      const rows =
        o.trade === 'Carpentry'
          ? { 1: WOOD_SINGLE, 2: WOOD_TWO, 4: WOOD_FOUR, 5: WOOD_FIVE }
          : { 1: WOOD_SINGLE, 4: WOOD_FOUR, 5: WOOD_FIVE };
      const table = rows[o.parts as keyof typeof rows] ?? WOOD_SINGLE;
      // Oak pays as plain wood.
      const wood = Math.max(0, WOODS.indexOf(o.material as (typeof WOODS)[number]));
      return table[ex]?.[quantity]?.[wood];
    }
    case 'Inscription':
    case 'Cooking':
    case 'Alchemy':
      return PLAIN_GOLD[o.parts]?.[quantity];
    default:
      return undefined;
  }
}

/** What the vendor bribed asks, before its greed: exceptional 400; the material; 100 for ten or fifteen, 250 for twenty; a large order's times its parts, at most four. */
export function bribeWorth(o: OrderFacts): number {
  let p = o.exceptional ? 400 : 0;
  const sort = sortOfMaterial(o.material);
  if (sort === 'metal')
    p +=
      [25, 50, 100, 200, 300, 400, 500, 600][
        METALS.indexOf(o.material as (typeof METALS)[number])
      ] ?? 0;
  else if (sort === 'leather') p += { spined: 100, horned: 250, barbed: 500 }[o.material!] ?? 0;
  else if (sort === 'wood') p += 100 * (WOODS.indexOf(o.material as (typeof WOODS)[number]) + 1);
  p += o.amount >= 20 ? 250 : 100;
  if (o.set) p *= Math.min(4, o.parts);
  return p;
}

// ---- the rewards --------------------------------------------------------------------------

/** What a reward is, to be made. */
export type RewardMake =
  /** A crafting tool of its trade with so many uses. */
  | { readonly tool: string; readonly uses: number }
  /** A reward title deed, of the title by the client's word. */
  | { readonly title: number }
  /** A thing by its kind or graphic, perhaps coloured (or of one of some colours, at random), named, with skill bonuses, with uses (or so many between two numbers). */
  | {
      readonly item: string | number;
      readonly hue?: number;
      readonly hues?: readonly number[];
      readonly name?: string;
      readonly skills?: Readonly<Record<string, number>>;
      readonly uses?: number | readonly [least: number, most: number];
    }
  /** A power scroll of the trade's skill. */
  | { readonly scroll: number }
  /** One of the Void Pool's things of a material: a cauldron of transmutation deed, a harvest map, a smelter's or woodsman's talisman. */
  | { readonly voidPool: string; readonly material: string }
  /** A master craftsman talisman of the trade, of so many charges. */
  | { readonly craftsman: number }
  /** The guaranteed spellbook improvement talisman. */
  | { readonly improvement: number }
  /** A recipe scroll. */
  | { readonly recipe: number }
  /** A special natural dye, of a colour, perhaps for spellbooks only. */
  | { readonly dye: string; readonly booksOnly?: boolean }
  /** A hundred of cloth of one of a set's colours. */
  | { readonly cloth: readonly number[] }
  /** Coloured sandals, of one of the colours. */
  | { readonly sandals: readonly number[] }
  /** One of some deeds, at random. */
  | { readonly oneOf: readonly string[] };

export interface ShopReward {
  /** The client's word for it, as the reward list shows it. */
  readonly cliloc: number;
  /** How it looks in the list. */
  readonly graphic: number;
  readonly hue?: number;
  /** What it costs. */
  readonly points: number;
  readonly make: RewardMake;
}

/** The special cloth's colours, by set: the first five as before, the sixth Time of Legends'. */
export const CLOTH_HUES: readonly (readonly number[])[] = [
  [0x483, 0x48c, 0x488, 0x48a],
  [0x495, 0x48b, 0x486, 0x485],
  [0x48d, 0x490, 0x48e, 0x491],
  [0x48f, 0x494, 0x484, 0x497],
  [0x489, 0x47f, 0x482, 0x47e],
  [0xaac, 0xab4, 0xaaf, 0xab5, 0xaab],
];
/** The coloured sandals' colours. */
export const SANDAL_HUES: readonly number[] = [
  0x489, 0x47f, 0x482, 0x47e, 0x48f, 0x494, 0x484, 0x497,
];

/** The special natural dyes: each colour's hue and its word. */
export const DYES: Readonly<Record<string, { hue: number; cliloc: number }>> = {
  'wind azul': { hue: 2741, cliloc: 1157277 },
  'dull ruby': { hue: 2731, cliloc: 1157267 },
  'poppie white': { hue: 2735, cliloc: 1157271 },
  'zento orchid': { hue: 2732, cliloc: 1157268 },
  'umbran violet': { hue: 2740, cliloc: 1157276 },
};

/** The metals', leathers' and woods' colours, for how a reward looks in the list. */
const HUE: Readonly<Record<string, number>> = Object.fromEntries(
  [...METALS, ...LEATHERS, ...WOODS].map((name) => [name, materialNamed(name)?.hue ?? 0]),
);

/** A coloured anvil's colours: one of the eight coloured metals'. */
export const ANVIL_HUES: readonly number[] = METALS.map((name) => HUE[name] ?? 0).filter(
  (hue) => hue > 0,
);
/** What a sturdy shovel or pickaxe and an ancient smithy hammer are good for, in uses. */
export const STURDY_USES = 180;
export const ANCIENT_HAMMER_USES = 600;

const r = (
  cliloc: number,
  graphic: number,
  points: number,
  make: RewardMake,
  hue?: number,
): ShopReward => ({ cliloc, graphic, points, make, ...(hue ? { hue } : {}) });
const smelter = (metal: string, cliloc: number, points: number) =>
  r(cliloc, 0x2f5b, points, { voidPool: 'smelters talisman', material: metal }, HUE[metal]);
const woodsman = (wood: string, cliloc: number, points: number) =>
  r(cliloc, 0x2f5a, points, { voidPool: 'woodsmans talisman', material: wood }, HUE[wood]);
const map = (material: string, cliloc: number, points: number) =>
  r(cliloc, 0x14ec, points, { voidPool: 'harvest map', material }, HUE[material]);
const cauldron = (material: string, cliloc: number, points: number) =>
  r(
    cliloc,
    0x0975,
    points,
    { voidPool: 'cauldron of transmutation deed', material },
    HUE[material],
  );
const title = (cliloc: number, points: number) => r(cliloc, 0x14f0, points, { title: cliloc });
const craftsman = (graphic: number, charges: number, points: number) =>
  r(charges === 10 ? 1157264 : charges === 25 ? 1157218 : 1157265, graphic, points, {
    craftsman: charges,
  });
const recipe = (id: number, cliloc: number, points: number) =>
  r(cliloc, 0x2831, points, { recipe: id });
const naturalDye = (dye: string, points: number, booksOnly = false) =>
  r(booksOnly ? 1157205 : 1157278, 0x182b, points, { dye, booksOnly }, DYES[dye]!.hue);
const runicHammer = (metal: string, at: number, points: number) =>
  r(
    1157092 + at,
    0x13e3,
    points,
    { item: `${metal} runic hammer`, uses: 55 - (at + 1) * 5 },
    HUE[metal],
  );
const ancientHammer = (bonus: number, cliloc: number, points: number) =>
  r(
    cliloc,
    0x13e4,
    points,
    {
      item: 0x13e4,
      hue: 0x482,
      name: 'an ancient smithy hammer',
      skills: { Blacksmithy: bonus },
      uses: ANCIENT_HAMMER_USES,
    },
    0x482,
  );
const powerScroll = (bonus: number, cliloc: number, points: number) =>
  r(cliloc, 0x14f0, points, { scroll: 100 + bonus }, 0x481);

/** Each trade's rewards, from Time of Legends on, in the order the list shows them. */
export const SHOP: Readonly<Record<Trade, readonly ShopReward[]>> = {
  Blacksmith: [
    r(1157219, 0x13e3, 10, { tool: 'smith hammer', uses: 250 }),
    r(
      1157084,
      0x0f39,
      10,
      { item: 0x0f39, hue: 0x973, name: 'sturdy shovel', uses: STURDY_USES },
      0x973,
    ),
    r(
      1157085,
      0x0e86,
      25,
      { item: 0x0e86, hue: 0x973, name: 'sturdy pickaxe', uses: STURDY_USES },
      0x973,
    ),
    title(1157181, 25),
    title(1157182, 100),
    r(1157086, 0x13c6, 100, {
      item: 0x13c6,
      name: 'leather gloves of mining',
      skills: { Mining: 1 },
    }),
    r(1157087, 0x13d5, 200, {
      item: 0x13d5,
      name: 'studded leather gloves of mining',
      skills: { Mining: 3 },
    }),
    r(1157090, 0x0fb4, 200, { item: "prospector's tool" }),
    r(1157089, 0x0e86, 200, { item: "gargoyle's pickaxe", hue: 0x76c }),
    smelter('golden', 1152674, 350),
    craftsman(0x9e2a, 10, 400),
    r(1157088, 0x13eb, 450, {
      item: 0x13eb,
      name: 'ringmail gloves of mining',
      skills: { Mining: 5 },
    }),
    r(1157091, 4102, 450, { item: 'powder of fortifying' }),
    smelter('agapite', 1152675, 475),
    r(1157216, 0x9e7e, 500, { item: 'rock hammer' }),
    runicHammer('dull copper', 0, 500),
    smelter('verite', 1152676, 525),
    runicHammer('shadow iron', 1, 550),
    craftsman(0x9e2a, 25, 550),
    smelter('valorite', 1152677, 575),
    map('golden', 1152665, 600),
    r(1157100, 0x0faf, 625, { item: 0x0faf, hues: ANVIL_HUES, name: 'a colored anvil' }),
    powerScroll(5, 1157105, 625),
    runicHammer('copper', 2, 650),
    powerScroll(10, 1157106, 675),
    runicHammer('bronze', 3, 700),
    ancientHammer(10, 1157101, 750),
    powerScroll(15, 1157107, 800),
    ancientHammer(15, 1157102, 850),
    map('agapite', 1152666, 850),
    powerScroll(20, 1157108, 900),
    craftsman(0x9e2a, 50, 900),
    runicHammer('golden', 4, 950),
    map('verite', 1152667, 950),
    ancientHammer(30, 1157103, 1000),
    runicHammer('agapite', 5, 1050),
    map('valorite', 1152668, 1050),
    ancientHammer(60, 1157104, 1100),
    runicHammer('verite', 6, 1150),
    runicHammer('valorite', 7, 1200),
  ],
  Tailoring: [
    r(1157219, 0x0f9d, 10, { tool: 'sewing kit', uses: 250 }),
    title(1157183, 10),
    r(1157109, 0x1765, 10, { cloth: CLOTH_HUES[0]! }),
    title(1157184, 25),
    r(1157109, 0x1761, 50, { cloth: CLOTH_HUES[1]! }),
    title(1157185, 100),
    r(1157109, 0x1765, 100, { cloth: CLOTH_HUES[2]! }),
    r(1157109, 0x1765, 150, { cloth: CLOTH_HUES[3]! }),
    r(1157110, 0x170d, 150, { sandals: SANDAL_HUES }),
    r(1157109, 0x1765, 200, { cloth: CLOTH_HUES[4]! }),
    craftsman(0x9e25, 10, 200),
    r(1157111, 0x14f0, 300, {
      oneOf: [
        'small stretched hide east deed',
        'small stretched hide south deed',
        'medium stretched hide east deed',
        'medium stretched hide south deed',
      ],
    }),
    r(1157109, 0x1765, 300, { cloth: CLOTH_HUES[5]! }),
    craftsman(0x9e25, 25, 300),
    r(1157115, 0x0f9d, 350, { item: 'spined runic sewing kit', uses: 45 }, HUE['spined']),
    craftsman(0x9e25, 50, 350),
    powerScroll(5, 1157118, 400),
    r(1157112, 0x14f0, 400, {
      oneOf: [
        'light flower tapestry east deed',
        'light flower tapestry south deed',
        'dark flower tapestry east deed',
        'dark flower tapestry south deed',
      ],
    }),
    r(1157113, 0x14f0, 450, {
      oneOf: [
        'brown bear rug east deed',
        'brown bear rug south deed',
        'polar bear rug east deed',
        'polar bear rug south deed',
      ],
    }),
    powerScroll(10, 1157119, 500),
    r(1157114, 0x14f0, 550, { item: 'clothing bless deed' }),
    powerScroll(15, 1157120, 575),
    r(1157116, 0x0f9d, 600, { item: 'horned runic sewing kit', uses: 30 }, HUE['horned']),
    powerScroll(20, 1157121, 650),
    r(1157117, 0x0f9d, 700, { item: 'barbed runic sewing kit', uses: 15 }, HUE['barbed']),
  ],
  Tinkering: [
    r(1157219, 0x1ebc, 10, { tool: 'tinkers tools', uses: 250 }),
    title(1157186, 25),
    title(1157187, 50),
    title(1157190, 210),
    recipe(170, 1157288, 225),
    title(1157188, 250),
    recipe(457, 1157287, 310),
    title(1157189, 325),
    recipe(458, 1157289, 350),
    craftsman(0x9e2b, 10, 400),
    smelter('golden', 1152674, 450),
    map('golden', 1152665, 500),
    craftsman(0x9e2b, 25, 550),
    smelter('agapite', 1152675, 600),
    map('agapite', 1152666, 650),
    r(1157221, 0x1940, 700, { item: 'powder of fortifying keg' }),
    r(1157290, 0x9ce9, 750, { item: 'automaton actuator' }),
    smelter('verite', 1152676, 800),
    map('verite', 1152667, 850),
    craftsman(0x9e2b, 50, 900),
    r(1157216, 0x9e7e, 950, { item: 'rock hammer' }),
    r(1157286, 0x9caa, 1000, { item: 'blackrock moonstone' }, 1175),
    smelter('valorite', 1152677, 1050),
    map('valorite', 1152668, 1100),
    r(1157220, 0x9db1, 1200, { item: 'blackrock automaton head' }, 1175),
  ],
  Carpentry: [
    r(1157219, 0x1028, 10, { tool: 'dovetail saw', uses: 250 }),
    title(1157191, 25),
    title(1157192, 50),
    title(1157193, 250),
    craftsman(0x9e2c, 10, 300),
    woodsman('yew', 1152678, 350),
    craftsman(0x9e2c, 25, 450),
    r(
      1157293,
      0x12b3,
      450,
      { item: 'dull copper runic mallet and chisel', uses: 50 },
      HUE['dull copper'],
    ),
    r(
      1157294,
      0x12b3,
      450,
      { item: 'shadow iron runic mallet and chisel', uses: 45 },
      HUE['shadow iron'],
    ),
    map('yew', 1152669, 500),
    r(1157223, 0x1029, 550, { item: 'oak runic dovetail saw', uses: 45 }, HUE['oak']),
    r(1157295, 0x12b3, 600, { item: 'copper runic mallet and chisel', uses: 40 }, HUE['copper']),
    r(1157296, 0x12b3, 650, { item: 'bronze runic mallet and chisel', uses: 35 }, HUE['bronze']),
    woodsman('heartwood', 1152679, 650),
    map('heartwood', 1152670, 700),
    r(1157224, 0x1029, 750, { item: 'ash runic dovetail saw', uses: 35 }, HUE['ash']),
    craftsman(0x9e2c, 50, 800),
    woodsman('bloodwood', 1152680, 850),
    map('bloodwood', 1152671, 900),
    r(1157297, 0x12b3, 900, { item: 'golden runic mallet and chisel', uses: 30 }, HUE['golden']),
    r(1157225, 0x1029, 950, { item: 'yew runic dovetail saw', uses: 25 }, HUE['yew']),
    woodsman('frostwood', 1152681, 1000),
    r(1157298, 0x12b3, 1000, { item: 'agapite runic mallet and chisel', uses: 25 }, HUE['agapite']),
    map('frostwood', 1152672, 1050),
    r(1157299, 0x12b3, 1100, { item: 'verite runic mallet and chisel', uses: 20 }, HUE['verite']),
    r(1157226, 0x1029, 1150, { item: 'heartwood runic dovetail saw', uses: 15 }, HUE['heartwood']),
    r(
      1157300,
      0x12b3,
      1150,
      { item: 'valorite runic mallet and chisel', uses: 15 },
      HUE['valorite'],
    ),
  ],
  Inscription: [
    r(1157219, 0x0fbf, 10, { tool: 'scribes pen', uses: 250 }),
    title(1157194, 25),
    title(1157195, 50),
    title(1157196, 210),
    recipe(800, 1156443, 210),
    naturalDye('wind azul', 250, true),
    craftsman(0x9e28, 10, 275),
    naturalDye('umbran violet', 310, true),
    craftsman(0x9e28, 25, 350),
    naturalDye('zento orchid', 375, true),
    craftsman(0x9e28, 50, 410),
    naturalDye('dull ruby', 450, true),
    naturalDye('poppie white', 475, true),
    r(1157291, 0x9e28, 500, { improvement: 10 }),
  ],
  Cooking: [
    r(1157219, 0x097f, 10, { tool: 'skillet', uses: 250 }),
    title(1157197, 25),
    recipe(599, 1031233, 25),
    title(1157198, 50),
    title(1157199, 210),
    craftsman(0x9e27, 10, 250),
    craftsman(0x9e27, 25, 300),
    craftsman(0x9e27, 50, 350),
    r(1157227, 0x153d, 410, { item: "master chef's apron" }, 1990),
    r(1076605, 0x14f0, 475, { item: 'plum tree deed' }),
    naturalDye('umbran violet', 525),
    naturalDye('zento orchid', 625),
    r(1157229, 0x9e36, 625, { item: 'fermentation barrel' }),
  ],
  Fletching: [
    r(1157219, 0x1022, 10, { tool: 'fletcher tools', uses: 250 }),
    title(1157200, 25),
    craftsman(0x9e29, 10, 210),
    woodsman('yew', 1152678, 225),
    map('yew', 1152669, 310),
    craftsman(0x9e29, 25, 325),
    woodsman('heartwood', 1152679, 360),
    map('heartwood', 1152670, 375),
    craftsman(0x9e29, 50, 410),
    r(1157223, 0x1022, 425, { item: 'oak runic fletcher tool', uses: 45 }, HUE['oak']),
    woodsman('bloodwood', 1152680, 510),
    map('bloodwood', 1152671, 525),
    r(1157224, 0x1022, 650, { item: 'ash runic fletcher tool', uses: 35 }, HUE['ash']),
    woodsman('frostwood', 1152681, 750),
    map('frostwood', 1152672, 950),
    r(1157225, 0x1022, 1000, { item: 'yew runic fletcher tool', uses: 25 }, HUE['yew']),
    r(1157226, 0x1022, 1100, { item: 'heartwood runic fletcher tool', uses: 15 }, HUE['heartwood']),
  ],
  Alchemy: [
    r(1157219, 0x0e9b, 10, { tool: 'mortar pestle', uses: 250 }),
    title(1157201, 25),
    title(1157202, 50),
    title(1157203, 210),
    naturalDye('wind azul', 225),
    cauldron('ash', 1152660, 250),
    cauldron('bronze', 1152656, 260),
    craftsman(0x9e26, 10, 275),
    cauldron('yew', 1152661, 300),
    cauldron('golden', 1152657, 310),
    craftsman(0x9e26, 25, 325),
    cauldron('agapite', 1152658, 350),
    cauldron('heartwood', 1152662, 360),
    craftsman(0x9e26, 50, 375),
    naturalDye('dull ruby', 400),
    cauldron('bloodwood', 1152663, 410),
    naturalDye('poppie white', 425),
    cauldron('verite', 1152659, 450),
  ],
};

/** The trade a master craftsman talisman of a trade's rewards is for, by the talismans' names (game/items/talismans.ts). */
export const TALISMAN_CRAFT: Readonly<Record<Trade, string>> = {
  Blacksmith: 'blacksmithy',
  Tailoring: 'tailoring',
  Alchemy: 'alchemy',
  Carpentry: 'carpentry',
  Cooking: 'cooking',
  Fletching: 'fletching',
  Inscription: 'inscription',
  Tinkering: 'tinkering',
};
