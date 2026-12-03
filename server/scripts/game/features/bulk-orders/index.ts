import {
  system,
  type Being,
  type Recipe,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import { Sheet, previews, windowKind } from '../../_ui/index.ts';
import {
  ANCIENT_HAMMER_USES,
  ANVIL_HUES,
  CLOTH_HUES,
  GEMS,
  JEWELS,
  LEATHERS,
  MATERIALS_OF,
  MATERIAL_CHANCES,
  MATERIAL_SKILL,
  METALS,
  NEVER_EXCEPTIONAL,
  SANDAL_HUES,
  SHOP,
  STURDY_USES,
  TALISMAN_CRAFT,
  TINKER_NO_METAL,
  TRADES,
  TRADE_INFO,
  bankedOf,
  bare,
  bribeWorth,
  fameOf,
  pointsOf,
  tableGold,
  tradeOfKind,
  type OrderFacts,
  type ShopReward,
  type Trade,
} from './_data.ts';
import { payIntoBank } from '../../economy/_bank.ts';
import type { EndlessAccounts } from '../../social/endless-accounts.ts';
import type { Guards } from '../../law/guards.ts';

/**
 * Bulk order deeds: for Blacksmithy and Tailoring in every era this server
 * offers, and from Time of Legends on (Publish 95, 17 November 2016) for six
 * trades more, with banked points and a reward list for each trade.
 *
 * A smith (a blacksmith, armourer, weaponsmith or blacksmith guildmaster) or
 * a tailor (or weaver) may offer one who knows the trade a bulk order: one
 * time in five when they sell the vendor something, if their wait is over;
 * and from Age of Shadows on when they ask from the vendor's menu ("Bulk
 * Order Info"), which before it only says how long the wait is. The wait is
 * six hours at above 70 points, two above 50, one below. Above 70 points an
 * order may be a large one, a set. From Samurai Empire on the wait is told in
 * minutes rather than hours (1072058), is over when no whole minute is left
 * rather than no whole hour, and handing a finished order back to a vendor
 * ends it at once. From Mondain's Legacy on a vendor takes two seconds over
 * each order handed in before taking the next (1079976).
 *
 * A small order asks for ten, fifteen or twenty of one thing the trade
 * makes, which its taker can make, perhaps exceptional, perhaps of a
 * coloured metal or leather; a large one for a set, each piece of it filled
 * with a small order of the same amount and quality. An order is filled by
 * targeting what it asks for (or the small orders), from the backpack (a
 * pile of it all at once, if it is not more than the order still wants:
 * 1157222), and handed back to a vendor of its trade for a reward. Before
 * Time of Legends the reward is a thing by the order's worth in points
 * (runic tools, scrolls of power, tools and cloth and deeds), gold into the
 * bank, and fame.
 *
 * The orders are kept on their deeds; each player's wait with them. From Age
 * of Shadows on, deeds may be kept in a bulk order book (books.ts),
 * which gives back the order that went in, as a deed (`deedFor`).
 *
 * From High Seas on (Publish 74, 31 January 2012):
 * - Caching. The wait no longer depends on skill: a vendor keeps up to three
 *   orders of its trade for each player, one more every six hours, and all
 *   three may be had one after another. A player new to a trade finds three
 *   waiting. Handing a finished order back adds one, up to the three. With
 *   none kept, "Bulk Order Info" says in how many minutes the next will be.
 * - Bribery. "Bribe" on the vendor's menu (1152294, within two tiles): it asks
 *   for a deed of its trade that has nothing put into it yet and that can be
 *   made better (1152291 if it cannot), and names its price (1152292). Handed
 *   that deed, it takes the gold from the bank (1152302 if it is not there) and
 *   makes the order better in one way at random of those still open: all
 *   exceptional, five more to make (up to twenty), or the next metal or leather
 *   (dull copper or spined first), where the order is of the kind that takes
 *   one. A new deed shown replaces one shown before. The price is the order's
 *   worth (400 for exceptional; 25 to 600 for a metal, 100, 250 or 500 for a
 *   leather; 100 for ten or fifteen, 250 for twenty; a large order's times its
 *   pieces, at most four) times the vendor's greed, which starts at one to ten,
 *   grows by one with every bribe, and halves every twenty-five to thirty
 *   days. From its third bribe since it was last watched, a vendor may come
 *   under the Guild's scrutiny (a chance of its bribes in six) and takes none
 *   for two to three hours (1152293).
 * - Every order handed in is told with the gold it gave, for City Loyalty's
 *   love (from Publish 77) to be added by whoever keeps that.
 *
 * From Time of Legends on (Publish 95, and Publish 96's additions; the
 * numbers are _data.ts's):
 * - Six trades more: Alchemy (alchemists, and Ter Mur's Thepem and Zosilem),
 *   Carpentry (carpenters), Cooking (cooks), Bowcraft and Fletching (bowyers),
 *   Inscription (scribes) and Tinkering (tinkers), each kept and waited for
 *   as a smith's is, bribed as a smith's is (a wood from oak to frostwood,
 *   100 to 600), each with its large sets. A carpenter's and a bowyer's may
 *   ask for a coloured wood, a tinker's for a coloured metal, a tinker's
 *   jewel for one of the nine gems; an alchemist's and a scribe's are never
 *   exceptional, and some things never are (1157310 for the wrong resource,
 *   1157311 for orders of different ones).
 * - Handing an order in: "Ho! Ho! Thank ye ~1_PLAYER~ for giving me a Bulk
 *   Order Deed!" (1157204), gold into the bank (a small order half the
 *   vendor's price of its thing times its amount, where a vendor sells it)
 *   and fame at once, and then the points: by the player's choice of
 *   banking, set from any deed's window (Banking Points Enabled, Disabled or
 *   Automatic: 1157302, 1157303, 1157309), the points are offered to bank
 *   (1157076, 1157077: a fiftieth of a small order's, a fifth of a large
 *   one's), banked without asking, or claimed. Claimed, the trade's reward
 *   list (1157082) offers anything of up to the order's worth, the rest
 *   lost; banked, the list offers what the trade's banked points buy, and
 *   they are spent. A reward of an order not yet claimed (the list closed)
 *   stays owed, and no vendor takes another order until it is claimed
 *   (1157083), by "Claim Rewards" on a vendor of its trade's menu (1155593),
 *   which otherwise opens the list for the banked points.
 * - A deed's window says what it is worth (1157301), and a deed may be
 *   filled from a container in the pack (1157304): a small one with what it
 *   holds, a large one with the small deeds it holds.
 *
 * From Endless Journey an Endless Journey account (Publish 99;
 * game/social/endless-accounts.ts) "cannot bribe up" (1158189), and "May only receive one
 * BOD per day": a day from the last it was given, of any trade, for every
 * character of the account.
 *
 * What is done differently: a vendor's greed is never nothing (a greed of
 * nothing would make a bribe free); the turn-in's gold and fame are paid
 * when the deed is taken, whether the reward is claimed then or later.
 * Offered as "bulk-orders".
 */

export type { Trade } from './_data.ts';
/** One thing an order asks for: its kind's name, in words run together ('PlateChest'), its graphic, the client's word for it where its graphic is shared, its colour, and how many are done. */
export interface Entry {
  type: string;
  graphic: number;
  cliloc?: number;
  hue?: number;
  done: number;
}
/** An order, as its deed keeps it (`order` in its data), and as a bulk order book keeps it (books.ts). */
export interface Order {
  trade: Trade;
  amount: number;
  exceptional: boolean;
  material?: string;
  /** A small order's one thing, or a large order's set. */
  entries: Entry[];
  set?: string;
  /** From Time of Legends, a tinker's jewel's: the gem it must be set with. */
  gem?: string;
}

/** How someone banks the points of an order handed in, from Time of Legends: asked, never, or without asking. */
export type PointsMode = 'enabled' | 'disabled' | 'automatic';

/** From Mondain's Legacy on: how long a vendor inspects an order handed in, in seconds, before taking another. */
const TURN_IN_SECONDS = 2;
const SKILL = (trade: Trade): string => TRADE_INFO[trade].skill;
const CRAFT = (trade: Trade): string => TRADE_INFO[trade].craft;

/** The materials an order may ask for and how likely each is, with the skill each takes. */
const SMITH_MATERIALS: readonly [string | undefined, number, number][] = [
  [undefined, 0.502, 0],
  ['dull copper', 0.25, 65],
  ['shadow iron', 0.125, 70],
  ['copper', 0.0625, 75],
  ['bronze', 0.03125, 80],
  ['golden', 0.0156, 85],
  ['agapite', 0.0078, 90],
  ['verite', 0.0039, 95],
  ['valorite', 0.00195, 100],
];
const TAILOR_MATERIALS: readonly [string | undefined, number, number][] = [
  [undefined, 0.857, 0],
  ['spined', 0.125, 65],
  ['horned', 0.0156, 80],
  ['barbed', 0.00195, 99],
];
/** The large smith sets that take a metal. */
const METAL_SETS = ['ring', 'chain', 'plate'];
const LEATHER_SETS = ['femaleleatherset', 'maleleatherset', 'studdedset', 'boneset'];

/** The gold a smith's order gives, by kind (small, ring, chain, plate, 2-, 5-, 6-part weapons) and exceptional, amount and metal. */
const SMITH_GOLD: readonly (readonly (readonly number[])[])[] = [
  [
    [150, 250, 250, 400, 400, 750, 750, 1200, 1200],
    [225, 375, 375, 600, 600, 1125, 1125, 1800, 1800],
    [300, 500, 750, 800, 1050, 1500, 2250, 2400, 4000],
  ],
  [
    [250, 400, 400, 750, 750, 1500, 1500, 3000, 3000],
    [375, 600, 600, 1125, 1125, 2250, 2250, 4500, 4500],
    [500, 800, 1200, 1500, 2500, 3000, 6000, 6000, 12000],
  ],
  [
    [3000, 5000, 5000, 7500, 7500, 10000, 10000, 15000, 15000],
    [4500, 7500, 7500, 11250, 11500, 15000, 15000, 22500, 22500],
    [6000, 10000, 15000, 15000, 20000, 20000, 30000, 30000, 50000],
  ],
  [
    [5000, 10000, 10000, 15000, 15000, 25000, 25000, 50000, 50000],
    [7500, 15000, 15000, 22500, 22500, 37500, 37500, 75000, 75000],
    [10000, 20000, 30000, 30000, 50000, 50000, 100000, 100000, 200000],
  ],
  [
    [4000, 7500, 7500, 10000, 10000, 15000, 15000, 25000, 25000],
    [6000, 11250, 11250, 15000, 15000, 22500, 22500, 37500, 37500],
    [8000, 15000, 20000, 20000, 30000, 30000, 50000, 50000, 100000],
  ],
  [
    [7500, 15000, 15000, 25000, 25000, 50000, 50000, 100000, 100000],
    [11250, 22500, 22500, 37500, 37500, 75000, 75000, 150000, 150000],
    [15000, 30000, 50000, 50000, 100000, 100000, 200000, 200000, 200000],
  ],
  [
    [5000, 10000, 10000, 15000, 15000, 25000, 25000, 50000, 50000],
    [7500, 15000, 15000, 22500, 22500, 37500, 37500, 75000, 75000],
    [10000, 20000, 30000, 30000, 50000, 50000, 100000, 100000, 200000],
  ],
  [
    [10000, 25000, 25000, 50000, 50000, 100000, 100000, 100000, 100000],
    [15000, 37500, 37500, 75000, 75000, 150000, 150000, 150000, 150000],
    [20000, 50000, 100000, 100000, 200000, 200000, 200000, 200000, 200000],
  ],
  [[3000], [4500], [6000]],
  [[5000], [7500], [10000]],
  [[4000], [6000], [8000]],
  [[7500], [11250], [15000]],
  [[4000], [6000], [10000]],
  [[7500], [11250], [15000]],
];
/** The gold a tailor's order gives, by set size (1, 4, 5, 6) and exceptional, amount and leather; from Age of Shadows on, and before it. */
const TAILOR_GOLD_AOS: readonly (readonly (readonly number[])[])[] = [
  [
    [150, 150, 300, 300],
    [225, 225, 450, 450],
    [300, 400, 600, 750],
  ],
  [
    [300, 300, 600, 600],
    [450, 450, 900, 900],
    [600, 750, 1200, 1800],
  ],
  [
    [4000, 4000, 5000, 5000],
    [6000, 6000, 7500, 7500],
    [8000, 10000, 10000, 15000],
  ],
  [
    [5000, 5000, 7500, 7500],
    [7500, 7500, 11250, 11250],
    [10000, 15000, 15000, 20000],
  ],
  [
    [5000, 5000, 7500, 7500],
    [7500, 7500, 11250, 11250],
    [10000, 15000, 15000, 20000],
  ],
  [
    [7500, 7500, 10000, 10000],
    [11250, 11250, 15000, 15000],
    [15000, 20000, 20000, 30000],
  ],
  [
    [7500, 7500, 10000, 10000],
    [11250, 11250, 15000, 15000],
    [15000, 20000, 20000, 30000],
  ],
  [
    [10000, 10000, 15000, 15000],
    [15000, 15000, 22500, 22500],
    [20000, 30000, 30000, 50000],
  ],
];
const TAILOR_GOLD_OLD: readonly (readonly (readonly number[])[])[] = [
  TAILOR_GOLD_AOS[0]!,
  TAILOR_GOLD_AOS[1]!,
  [
    [3000, 3000, 4000, 4000],
    [4500, 4500, 6000, 6000],
    [6000, 8000, 8000, 10000],
  ],
  [
    [4000, 4000, 5000, 5000],
    [6000, 6000, 7500, 7500],
    [8000, 10000, 10000, 15000],
  ],
  [
    [4000, 4000, 5000, 5000],
    [6000, 6000, 7500, 7500],
    [8000, 10000, 10000, 15000],
  ],
  [
    [5000, 5000, 7500, 7500],
    [7500, 7500, 11250, 11250],
    [10000, 15000, 15000, 20000],
  ],
  [
    [5000, 5000, 7500, 7500],
    [7500, 7500, 11250, 11250],
    [10000, 15000, 15000, 20000],
  ],
  [
    [7500, 7500, 10000, 10000],
    [11250, 11250, 15000, 15000],
    [15000, 20000, 20000, 30000],
  ],
];

/** What a reward is before Time of Legends: an item by name or graphic, perhaps hued (or of one of some colours, at random), named, with skill bonuses, with uses (or so many between two numbers); or a scroll of power. */
type Reward = {
  item: string | number;
  hue?: number;
  hues?: readonly number[];
  name?: string;
  amount?: number;
  skills?: Record<string, number>;
  uses?: number | readonly [least: number, most: number];
  scroll?: number;
  /** One of some deeds, at random. */
  oneOf?: readonly string[];
};
/** A sturdy shovel and a sturdy pickaxe: of 180 uses. */
const STURDY_SHOVEL: Reward = {
  item: 0x0f39,
  hue: 0x973,
  name: 'sturdy shovel',
  uses: STURDY_USES,
};
const STURDY_PICKAXE: Reward = {
  item: 0x0e86,
  hue: 0x973,
  name: 'sturdy pickaxe',
  uses: STURDY_USES,
};
/** A gargoyle's pickaxe, of 101 to 125 uses, and a prospector's tool, of fifty: the miner's own kinds (game/crafting/gathering-tool.ts), which do what they are for. */
const GARGOYLES_PICKAXE: Reward = { item: "gargoyle's pickaxe", hue: 0x76c };
const PROSPECTORS_TOOL: Reward = { item: "prospector's tool" };
/** A runic hammer of the metal at a place among the eight: from Age of Shadows of fewer uses the better the metal (50 down to 15); before it of 50, whatever the metal. */
const runicHammer = (at: number): Reward => ({
  item: `${METALS[at]!} runic hammer`,
  uses: 50 - at * 5,
});
/** A runic sewing kit of the leather at a place among the three: of 45, 30 or 15 uses. */
const runicKit = (at: number): Reward => ({
  item: `${LEATHERS[at]!} runic sewing kit`,
  uses: 45 - at * 15,
});
/** An ancient smithy hammer of so much Blacksmithy while held: of 600 uses. */
const ancientHammer = (bonus: number): Reward => ({
  item: 0x13e4,
  hue: 0x482,
  name: 'an ancient smithy hammer',
  skills: { Blacksmithy: bonus },
  uses: ANCIENT_HAMMER_USES,
});
/** A coloured anvil: of one of the eight coloured metals' colours. */
const COLORED_ANVIL: Reward = { item: 0x0faf, hues: ANVIL_HUES, name: 'a colored anvil' };
const SMITH_REWARDS: readonly [number, readonly [number, Reward][]][] = [
  [0, [[1, STURDY_SHOVEL]]],
  [25, [[1, STURDY_PICKAXE]]],
  [
    50,
    [
      [45, STURDY_SHOVEL],
      [45, STURDY_PICKAXE],
      [10, { item: 0x13c6, name: 'leather gloves of mining', skills: { Mining: 1 } }],
    ],
  ],
  [
    200,
    [
      [45, GARGOYLES_PICKAXE],
      [45, PROSPECTORS_TOOL],
      [10, { item: 0x13d5, name: 'studded leather gloves of mining', skills: { Mining: 3 } }],
    ],
  ],
  [
    400,
    [
      [2, GARGOYLES_PICKAXE],
      [2, PROSPECTORS_TOOL],
      [1, { item: 'powder of fortifying' }],
    ],
  ],
  [
    450,
    [
      [9, { item: 'powder of fortifying' }],
      [1, { item: 0x13eb, name: 'ringmail gloves of mining', skills: { Mining: 5 } }],
    ],
  ],
  [500, [[1, runicHammer(0)]]],
  [
    550,
    [
      [3, runicHammer(0)],
      [2, runicHammer(1)],
    ],
  ],
  [600, [[1, runicHammer(1)]]],
  [
    625,
    [
      [3, runicHammer(1)],
      [6, { item: 'power scroll', scroll: 105 }],
      [1, COLORED_ANVIL],
    ],
  ],
  [650, [[1, runicHammer(2)]]],
  [
    675,
    [
      [1, COLORED_ANVIL],
      [6, { item: 'power scroll', scroll: 110 }],
      [3, runicHammer(2)],
    ],
  ],
  [700, [[1, runicHammer(3)]]],
  [750, [[1, ancientHammer(10)]]],
  [800, [[1, { item: 'power scroll', scroll: 115 }]]],
  [850, [[1, ancientHammer(15)]]],
  [900, [[1, { item: 'power scroll', scroll: 120 }]]],
  [950, [[1, runicHammer(4)]]],
  [1000, [[1, ancientHammer(30)]]],
  [1050, [[1, runicHammer(5)]]],
  [1100, [[1, ancientHammer(60)]]],
  [1150, [[1, runicHammer(6)]]],
  [1200, [[1, runicHammer(7)]]],
];
/** A hundred of cloth of one of a set's colours, chosen as it is given. */
const cloth = (set: number): Reward => ({
  item: 0x1766,
  amount: 100,
  hues: CLOTH_HUES[set]!,
  name: 'cloth',
});
/** Coloured sandals, of one of their eight colours. */
const SANDALS: Reward = { item: 0x170d, hues: SANDAL_HUES, name: 'colored sandals' };
const STRETCHED_HIDES = [
  'small stretched hide east deed',
  'small stretched hide south deed',
  'medium stretched hide east deed',
  'medium stretched hide south deed',
];
const TAPESTRIES = [
  'light flower tapestry east deed',
  'light flower tapestry south deed',
  'dark flower tapestry east deed',
  'dark flower tapestry south deed',
];
const BEAR_RUGS = [
  'brown bear rug east deed',
  'brown bear rug south deed',
  'polar bear rug east deed',
  'polar bear rug south deed',
];
const TAILOR_REWARDS: readonly [number, readonly [number, Reward][]][] = [
  [0, [[1, cloth(0)]]],
  [50, [[1, cloth(1)]]],
  [100, [[1, cloth(2)]]],
  [
    150,
    [
      [9, cloth(3)],
      [1, SANDALS],
    ],
  ],
  [
    200,
    [
      [4, cloth(4)],
      [1, SANDALS],
    ],
  ],
  [300, [[1, { item: '', oneOf: STRETCHED_HIDES }]]],
  [350, [[1, runicKit(0)]]],
  [
    400,
    [
      [2, { item: 'power scroll', scroll: 105 }],
      [3, { item: '', oneOf: TAPESTRIES }],
    ],
  ],
  [450, [[1, { item: '', oneOf: BEAR_RUGS }]]],
  [500, [[1, { item: 'power scroll', scroll: 110 }]]],
  [550, [[1, { item: 'clothing bless deed' }]]],
  [575, [[1, { item: 'power scroll', scroll: 115 }]]],
  [600, [[1, runicKit(1)]]],
  [650, [[1, { item: 'power scroll', scroll: 120 }]]],
  [700, [[1, runicKit(2)]]],
];

const random = (n: number): number => Math.floor(Math.random() * n);
const pickFrom = <T>(list: readonly T[]): T => list[random(list.length)]!;

interface Crafting {
  recipes(trade: string): readonly Recipe[];
  chance(by: Being, trade: string, recipe: Recipe): number;
  exceptionalChance(by: Being, trade: string, recipe: Recipe): number;
}

export interface BulkOrders {
  /** Makes an order for someone, of a vendor's trade, by their skill: nothing if they cannot fill one. */
  orderFor(who: Being, trade: Trade): Order | undefined;
  useDeed(deed: Thing, by: Being): void;
  /** Hours until someone may be offered another order of a trade. */
  hoursLeft(who: Being, trade: Trade): number;
  /** The order a deed is for, if it is a bulk order deed. */
  orderOf(deed: Thing): Order | undefined;
  /**
   * Puts a deed for an order into someone's pack, as any deed of the order
   * looks: a bulk order book (books.ts) gives back the order that
   * was put in it. Nothing, and nothing made, if they have no pack.
   */
  deedFor(who: Being, order: Order): Thing | undefined;
  /** From High Seas on: how many orders of a trade a vendor keeps for someone, and when the next comes (milliseconds by the clock; null when three are kept). */
  cacheOf(who: Being, trade: Trade): { count: number; nextAt: number | null };
  /** From High Seas on, for staff: sets how many orders of a trade are kept for someone (0 to 3). */
  setCache(who: Being, trade: Trade, count: number): void;
  /** From High Seas on: the vendors that have taken bribes, and those under the Guild's scrutiny. */
  status(): BribeStatus;
  /** For staff: ends a vendor's scrutiny, and forgets its recent bribes. False if it has no record. */
  clearScrutiny(vendorSerial: number): boolean;
  /** The trades whose orders are offered in this era: the smith's and tailor's, and from Time of Legends the six more. */
  trades(): readonly Trade[];
  /** An order's worth: its points, and from Time of Legends what it banks. */
  worthOf(order: Order): { points: number; banked: number };
  /** Whether an order is filled, every entry of it done. */
  isFull(order: Order): boolean;
  /** From Time of Legends: someone's standing with each trade, its banked points and the reward owed of an order not yet claimed. */
  standing(who: Being | Readonly<Record<string, unknown>>): BodStanding;
  /** From Time of Legends, for staff: sets someone's banked points of a trade, or their way of banking; a problem in words, or nothing. */
  setStanding(
    who: Being,
    change: { trade?: Trade; banked?: number; owed?: number; mode?: PointsMode },
  ): string | undefined;
  /** From Time of Legends: the trade's reward list, with what each costs. */
  rewardsOf(trade: Trade): readonly ShopReward[];
  /** A deed's tooltip: what it asks besides, how many of each, and how many are made. */
  deedTooltip(deed: Thing): TooltipLine[];
}

/** From Time of Legends: someone's points with each trade, and how they bank. */
export interface BodStanding {
  mode: PointsMode;
  /** By trade: points banked, the points of an order owed, and what banking that order would bank (a small order's fiftieth, a large one's fifth). */
  trades: Record<string, { banked: number; owed: number; share?: number }>;
}

/** A vendor's dealings under the table. */
export interface VendorBribes {
  serial: number;
  name: string;
  trade: Trade | null;
  /** Its greed: a bribe is the order's worth times this. */
  multiplier: number;
  /** When its greed is next halved (milliseconds by the clock). */
  decayAt: number;
  /** Bribes taken since it was last watched. */
  recentBribes: number;
  /** Until when it takes no bribes (milliseconds by the clock), or null. */
  watchedUntil: number | null;
}
export interface BribeStatus {
  vendors: VendorBribes[];
  /** Bribes named and not yet paid: who, with which vendor, for which deed, at what price. */
  pending: { player: number; vendor: number; deed: number; amount: number }[];
}

/** From High Seas: how many orders a vendor keeps for a player, and how often another comes. */
const MAX_CACHED = 3;
const CACHE_MS = 6 * 3_600_000;
const BRIBE_RANGE = 2;
const CLAIM_RANGE = 3;
const DAY_MS = 86_400_000;
const REWARD_WINDOW = windowKind(0x2258, import.meta.url, "a bulk order vendor's rewards");
const OFFER_WINDOW = windowKind(0x7fd0, import.meta.url, 'a bulk order offered');
const DEED_WINDOW = windowKind(0x7fd1, import.meta.url, 'a bulk order deed');

// ---- the windows ----------------------------------------------------------------------------------

/** An order as its windows show it: what is to be made, how much is made, and what it asks besides. */
interface OrderView {
  large: boolean;
  amount: number;
  /** Each thing asked for: its look, and the client's words for it (a jewel's with its gem). */
  entries: readonly { graphic: number; hue?: number; cliloc: number; done: number }[];
  exceptional: boolean;
  /** The client's words for the material it must be made of: "All items must be made with dull copper ingots." and the rest. */
  material?: number;
}

/** The client's square button, up and pressed, that the bulk order windows use. */
const BOD_BUTTON = [4005, 4007] as const;
/** The words of the bulk order windows: white, as the client's 15-bit colour. */
const WHITE = 0x7fff;

/** The frame, the dark see-through backing and the four corner jewels the bulk order windows are drawn in. */
function bodFrame<T>(
  sheet: Sheet<T>,
  x: number,
  width: number,
  height: number,
  backing = height - 19,
): Sheet<T> {
  return sheet
    .panel(x, 10, width, height, 5054)
    .tiled(x + 8, 20, width - 17, backing, 2624)
    .alpha(x + 8, 20, width - 17, backing)
    .picture(x - 5, 5, 10460)
    .picture(x + width - 25, 5, 10460)
    .picture(x - 5, height - 15, 10460)
    .picture(x + width - 25, height - 15, 10460);
}

/** A vendor's offer of an order, as the game's own window has it (a small order's and a large one's). */
function offerSheet(view: OrderView): Sheet<'ok' | 'cancel'> {
  const n = view.entries.length;
  const height = view.large ? 240 + n * 24 : 264;
  const sheet = bodFrame(
    new Sheet<'ok' | 'cancel'>({
      kind: OFFER_WINDOW,
      width: 455,
      height: height + 10,
      frame: 0,
      at: [50, 50],
    }),
    25,
    430,
    height,
  )
    .cliloc(view.large ? 180 : 190, 25, 120, 20, view.large ? 1045134 : 1045133, WHITE) // A (large) bulk order
    .cliloc(40, 48, 350, 20, 1045135, WHITE) // Ah!  Thanks for the goods!  Would you help me out?
    .cliloc(40, 72, 210, 20, 1045138, WHITE) // Amount to make:
    .text(250, 72, String(view.amount), 1152);
  let y: number;
  if (view.large) {
    sheet.cliloc(40, 96, 120, 20, 1045137, WHITE); // Items requested:
    y = 120;
    for (const entry of view.entries) {
      sheet.cliloc(40, y, 210, 20, entry.cliloc, WHITE);
      y += 24;
    }
  } else {
    const entry = view.entries[0]!;
    sheet
      .cliloc(40, 96, 120, 20, 1045136, WHITE) // Item requested:
      .item(385, 96, entry.graphic, { hue: entry.hue ?? 0 })
      .cliloc(40, 120, 210, 20, entry.cliloc, 0xffffff);
    y = 144;
  }
  if (view.exceptional || view.material !== undefined) {
    sheet.cliloc(40, y, 210, 20, 1045140, WHITE); // Special requirements to meet:
    y += 24;
    if (view.exceptional) {
      sheet.cliloc(40, y, 350, 20, 1045141, WHITE); // All items must be exceptional.
      y += 24;
    }
    if (view.material !== undefined) sheet.cliloc(40, y, 350, 20, view.material, WHITE);
  }
  const ask = view.large ? 192 + n * 24 : 216;
  return sheet
    .cliloc(40, ask, 350, 20, 1045139, WHITE) // Do you want to accept this order?
    .button(100, ask + 24, 'ok', BOD_BUTTON)
    .cliloc(135, ask + 24, 120, 20, 1006044, WHITE) // OK
    .button(275, ask + 24, 'cancel', BOD_BUTTON)
    .cliloc(310, ask + 24, 120, 20, 1011012, WHITE); // CANCEL
}

/** What a deed's window offers besides, from Time of Legends: its worth and how its points are banked. */
interface DeedChoices {
  /** Its worth: turn in points, and bank points. */
  worth?: { points: number; banked: number };
  /** The way of banking, by the client's words (1157302, 1157303, 1157309). */
  mode?: number;
}
type DeedPress = 'mode' | 'combine' | 'contained' | 'exit';

/** An order's deed, used, as the game's own window has it: what it asks and how much is made, and what may be done with it. */
function deedSheet(view: OrderView, choices: DeedChoices): Sheet<DeedPress> {
  const n = view.large ? view.entries.length : 0;
  const newer = choices.worth !== undefined;
  const extra = newer
    ? (view.exceptional || view.material !== undefined ? 24 : 0) +
      (view.exceptional ? 24 : 0) +
      (view.material !== undefined ? 24 : 0)
    : 0;
  const height = (view.large ? 218 + n * 24 : 245) + extra;
  const sheet = bodFrame(
    new Sheet<DeedPress>({
      kind: DEED_WINDOW,
      width: 505,
      height: height + 10,
      frame: 0,
      at: [25, 25],
    }),
    50,
    455,
    height,
    // A large deed's backing is a line taller than a small one's.
    height - (view.large ? 18 : 19),
  )
    .cliloc(225, 25, 120, 20, view.large ? 1045134 : 1045133, WHITE) // A (large) bulk order
    .cliloc(75, 48, 250, 20, 1045138, WHITE) // Amount to make:
    .text(275, 48, String(view.amount), 1152);
  let y: number;
  if (view.large) {
    sheet
      .cliloc(75, 72, 120, 20, 1045137, WHITE) // Items requested:
      .cliloc(275, 76, 200, 20, 1045153, WHITE); // Amount finished:
    y = 96;
    for (const entry of view.entries) {
      sheet.cliloc(75, y, 210, 20, entry.cliloc, WHITE).text(275, y, String(entry.done), 0x480);
      y += 24;
    }
  } else {
    const entry = view.entries[0]!;
    sheet
      .cliloc(275, 76, 200, 20, 1045153, WHITE) // Amount finished:
      .cliloc(75, 72, 120, 20, 1045136, WHITE) // Item requested:
      .item(410, 72, entry.graphic, { hue: entry.hue ?? 0 })
      .cliloc(75, 96, 210, 20, entry.cliloc, WHITE)
      .text(275, 96, String(entry.done), 0x480);
    y = 120;
  }
  if (view.exceptional || view.material !== undefined) {
    sheet.cliloc(75, y, 200, 20, 1045140, WHITE); // Special requirements to meet:
    y += 24;
  }
  if (view.exceptional) {
    sheet.cliloc(75, y, 300, 20, 1045141, WHITE); // All items must be exceptional.
    y += 24;
  }
  if (view.material !== undefined) {
    sheet.cliloc(75, y, 300, 20, view.material, WHITE);
    y += 24;
  }
  const choice = (press: DeedPress, cliloc: number, width = 300): void => {
    sheet.button(125, y, press, BOD_BUTTON).cliloc(160, y, width, 20, cliloc, WHITE);
    y += 24;
  };
  if (choices.worth) {
    // Worth ~1_POINTS~ turn in points or ~2_POINTS~ bank points.
    sheet.cliloc(75, y, 300, 20, 1157301, {
      color: WHITE,
      args: `${choices.worth.points}\t${choices.worth.banked.toFixed(6)}`,
    });
    y += 24;
    choice('mode', choices.mode ?? 1157302);
    choice('combine', 1045154); // Combine this deed with the item requested.
    choice('contained', 1157304); // Combine this deed with contained items.
  } else if (view.large) {
    // Before Time of Legends a large deed's last two lines stand by its entries alone.
    y = 168 + n * 24;
    choice('combine', 1045155); // Combine this deed with another deed.
  } else choice('combine', 1045154); // Combine this deed with the item requested.
  choice('exit', 1011441, 120); // EXIT
  return sheet;
}

/**
 * From Time of Legends, the question whether to bank an order's points
 * (1157076, 1157077), as the game's window has it: bank, or claim a reward now.
 */
const bankSheet = (share: number, points: number, hue: number): Sheet<'bank' | 'claim'> =>
  new Sheet<'bank' | 'claim'>({ kind: REWARD_WINDOW, width: 340, height: 230, closable: false })
    .cliloc(20, 15, 300, 20, 1157076) // Save Reward Points
    .cliloc(20, 40, 300, 80, 1157077, { args: `${share.toFixed(6)}\t${points}` }) // Save ~1_POINTS~ points instead of claiming ~2_POINTS~ now?
    .item(140, 125, 0x2258, { hue })
    .button(30, 185, 'bank', [0xf7, 0xf8])
    .button(230, 185, 'claim', [0xf2, 0xf1]);

/** A reward of a trade's shop, as its list shows it. */
interface ShopRow {
  graphic: number;
  hue?: number;
  cliloc: number;
  points: number;
}
/**
 * From Time of Legends, a trade's rewards (the game's own window): eight to a
 * page the client turns, each its item (grey where it cannot be had), name and
 * cost, and a button where it can, standing for its place in the shop.
 */
function shopSheet(rewards: readonly ShopRow[], using: number, owed: boolean): Sheet<number> {
  const PAGE = 8;
  const pages = Math.max(1, Math.ceil(rewards.length / PAGE));
  const sheet = new Sheet<number>({ kind: REWARD_WINDOW, width: 460, height: 520 })
    .cliloc(20, 15, 420, 20, 1157082) // Bulk Order Rewards
    .text(20, 40, `${owed ? 'Turn in points' : 'Bank points'}: ${using.toFixed(6)}`, 0x64);
  for (let page = 0; page < pages; page++) {
    sheet.page(page + 1);
    for (let i = 0; i < PAGE; i++) {
      const index = page * PAGE + i;
      const def = rewards[index];
      if (!def) break;
      const y = 70 + i * 52;
      const affordable = using >= def.points;
      sheet
        .item(20, y, def.graphic, { hue: affordable ? (def.hue ?? 0) : 0x3e9 })
        .cliloc(100, y, 260, 20, def.cliloc)
        .text(100, y + 20, `${def.points} points`, affordable ? 0x40 : 0x26);
      if (affordable) sheet.button(400, y, index, [0xfa5, 0xfa7]);
    }
    if (page > 0) sheet.turn(20, 490, page, [0xfae, 0xfb0]);
    if (page < pages - 1) sheet.turn(400, 490, page + 2, [0xfa5, 0xfa7]);
  }
  return sheet;
}

{
  const order = (large: boolean, done: number): OrderView => ({
    large,
    amount: 20,
    entries: (large
      ? [
          [0x1415, 'plate chest'],
          [0x1411, 'plate legs'],
          [0x1410, 'plate arms'],
          [0x1414, 'plate gloves'],
          [0x1412, 'plate helm'],
          [0x1413, 'plate gorget'],
        ]
      : [[0x0f51, 'dagger']]
    ).map(([graphic], i) => ({
      graphic: graphic as number,
      cliloc: 1020000 + (graphic as number),
      done: i === 0 ? done : 0,
    })),
    exceptional: large,
    ...(large ? { material: 1045149 } : {}), // All items must be made with valorite ingots.
  });
  previews(
    'bulk order',
    {
      'a small order offered': () => offerSheet(order(false, 0)),
      'a large order offered': () => offerSheet(order(true, 0)),
      'a deed, before Time of Legends': () => deedSheet(order(false, 12), {}),
      'a large deed, before Time of Legends': () => deedSheet(order(true, 12), {}),
      'a large deed, from Time of Legends': () =>
        deedSheet(order(true, 20), { worth: { points: 650, banked: 130 }, mode: 1157302 }),
      'a deed, from Time of Legends': () =>
        deedSheet(order(false, 20), { worth: { points: 100, banked: 2 }, mode: 1157309 }),
    },
    {
      description:
        'Bulk orders: an order a vendor offers, and a deed used (its banking from Time of Legends).',
      file: import.meta.url,
    },
  );
  previews(
    'bulk order rewards',
    {
      'banking asked': () => bankSheet(0.4, 20, TRADE_INFO.Blacksmith.hue),
      "a smith's rewards": () => shopSheet(SHOP.Blacksmith, 120, true),
      "a smith's rewards, banked": () => shopSheet(SHOP.Blacksmith, 4200, false),
    },
    {
      description:
        "Bulk orders from Time of Legends: the question whether to bank an order's points, and a trade's rewards.",
      file: import.meta.url,
    },
  );
}
interface BribeRecord {
  multiplier: number;
  decayAt: number;
  recent: number;
  watchEnds: number | null;
  /** The start of the shard the vendor was of, kept before creatures were saved, when serials were handed out again at a restart. */
  run?: number;
}

export default system(
  'bulk-orders',
  ({ engine, shard, store, provide, use, on, onGive, onLogout, every }) => {
    /** A day, by the clock: an Endless Journey account's wait between deeds. */
    const ENDLESS_DAY_MS = 24 * 60 * 60 * 1000;
    const aos = (): boolean => engine.era.atLeast('aos');
    const tol = (): boolean => engine.era.atLeast('tol');
    const orderOf = (deed: Thing): Order | undefined => deed.data['order'] as Order | undefined;
    const lists = (trade: Trade) => engine.bulkOrderLists(trade);
    const tradeOfVendor = (vendor: Being): Trade | undefined => tradeOfKind(vendor.kind, tol());
    const trades = (): readonly Trade[] => (tol() ? TRADES : TRADES.slice(0, 2));
    const isNewTrade = (trade: Trade): boolean => trade !== 'Blacksmith' && trade !== 'Tailoring';
    /**
     * The skill an order is judged by: the points learnt, not what worn or held things add for a
     * while; from Mondain's Legacy a human's twenty at anything (Jack of All Trades) counts.
     */
    const bodSkill = (who: Being, trade: Trade): number => {
      const learnt = who.baseSkill(SKILL(trade));
      return who.race === 'human' && who.isPlayer && engine.era.atLeast('ml')
        ? Math.max(learnt, 20)
        : learnt;
    };

    // ---- the wait ---------------------------------------------------------------

    const waitKey = (trade: Trade): string => `bodNext${trade}`;
    const hs = (): boolean => engine.era.atLeast('hs');

    // From High Seas: the orders a vendor keeps for each player, of each trade.
    const cacheKey = (trade: Trade): string => `bodCache${trade}`;
    /** The orders kept, brought up to now: one more for every six hours since the last came, up to three. */
    function cache(who: Being, trade: Trade): { count: number; since: number } {
      const now = Date.now();
      const kept = who.saved[cacheKey(trade)] as { count?: number; since?: number } | undefined;
      let count = kept ? Math.max(0, Math.min(MAX_CACHED, Number(kept.count ?? 0))) : MAX_CACHED;
      let since = kept ? Number(kept.since ?? now) : now;
      if (count < MAX_CACHED && now >= since + CACHE_MS) {
        const more = Math.floor((now - since) / CACHE_MS);
        count = Math.min(MAX_CACHED, count + more);
        since += more * CACHE_MS;
      }
      if (count >= MAX_CACHED) since = now;
      return { count, since };
    }
    const keepCache = (who: Being, trade: Trade, count: number, since: number): void =>
      who.save(cacheKey(trade), { count, since });
    function cacheOf(who: Being, trade: Trade): { count: number; nextAt: number | null } {
      const { count, since } = cache(who, trade);
      return { count, nextAt: count >= MAX_CACHED ? null : since + CACHE_MS };
    }
    function setCache(who: Being, trade: Trade, count: number): void {
      const now = cache(who, trade);
      const n = Math.max(0, Math.min(MAX_CACHED, Math.trunc(count)));
      keepCache(who, trade, n, n >= MAX_CACHED || now.count >= MAX_CACHED ? Date.now() : now.since);
    }
    /** Takes one of the orders kept; false if none is. */
    function takeCached(who: Being, trade: Trade): boolean {
      const { count, since } = cache(who, trade);
      if (count <= 0) return false;
      keepCache(who, trade, count - 1, count >= MAX_CACHED ? Date.now() : since);
      return true;
    }
    /** An order handed in: one more kept, up to three. */
    function addCached(who: Being, trade: Trade): void {
      const { count, since } = cache(who, trade);
      const n = Math.min(MAX_CACHED, count + 1);
      keepCache(who, trade, n, n >= MAX_CACHED ? Date.now() : since);
    }

    const waitLeft = (who: Being, trade: Trade): number => {
      if (hs()) {
        const { count, since } = cache(who, trade);
        return count > 0 ? 0 : Math.max(0, since + CACHE_MS - Date.now());
      }
      return Math.max(0, Number(who.saved[waitKey(trade)] ?? 0) - Date.now());
    };
    /** The wait, and an Endless Journey account's day besides. */
    const waitAll = (who: Being, trade: Trade): number =>
      Math.max(waitLeft(who, trade), endlessWait(who));
    // From Endless Journey (Publish 99) an Endless Journey account "May only receive one BOD per day", of any trade, and bribes none.
    const endless = (who: Being): boolean =>
      use<EndlessAccounts>('endless-accounts')?.isEndless(who) === true;
    const endlessKey = (who: Being): string => `endlessDay:${who.account ?? who.serial}`;
    /** How long an Endless Journey account waits for its next deed of the day: nothing for anyone else. */
    const endlessWait = (who: Being): number => {
      if (!endless(who)) return 0;
      const last = store.get<number>(endlessKey(who));
      return last === undefined ? 0 : Math.max(0, last + ENDLESS_DAY_MS - Date.now());
    };
    const hoursLeft = (who: Being, trade: Trade): number =>
      Math.ceil(waitAll(who, trade) / 3_600_000);
    const minutesLeft = (who: Being, trade: Trade): number =>
      Math.ceil(waitAll(who, trade) / 60_000);
    /** Whether the wait is still on: by the hour, or from Samurai Empire on by the minute; from High Seas, whether no order is kept. */
    const waiting = (who: Being, trade: Trade): boolean =>
      hs()
        ? cache(who, trade).count <= 0 || endlessWait(who) > 0
        : (engine.era.atLeast('se') ? minutesLeft(who, trade) : hoursLeft(who, trade)) > 0;
    const startWait = (who: Being, trade: Trade): void => {
      if (hs()) {
        takeCached(who, trade);
        return;
      }
      const skill = bodSkill(who, trade);
      who.save(
        waitKey(trade),
        Date.now() + (skill >= 70.1 ? 6 : skill >= 50.1 ? 2 : 1) * 3_600_000,
      );
    };

    // ---- what a trade makes ----------------------------------------------------------

    const crafting = (): Crafting | undefined => use<Crafting>('crafting');
    /** Every thing any of a trade's lists asks for. */
    const everyEntry = (trade: Trade): readonly { type: string; graphic: number }[] => {
      const kept = lists(trade);
      return kept ? [...Object.values(kept.small).flat(), ...Object.values(kept.large).flat()] : [];
    };
    /** The recipe that makes what an entry asks for: by its name, or else by its look. A jewel with a gem, by the gem's recipe. */
    function recipeFor(trade: Trade, entry: { type: string; graphic: number }, gem?: string) {
      const all = crafting()?.recipes(CRAFT(trade)) ?? [];
      const name = bare(entry.type);
      if (gem) {
        const gemmed = all.find((recipe) => bare(recipe.label) === bare(`${gem} ${entry.type}`));
        if (gemmed) return gemmed;
      }
      return (
        all.find((recipe) => bare(recipe.label) === name) ??
        all.find(
          (recipe) =>
            recipe.graphic === entry.graphic &&
            // Of a look several things share, only the one it is.
            !everyEntry(trade).some(
              (other) => other.graphic === entry.graphic && bare(other.type) === bare(recipe.label),
            ),
        )
      );
    }

    // ---- making an order --------------------------------------------------------

    /** The large tailor sets that take a leather: the leather and bone armour's, and from Mondain's Legacy on the footwear's. */
    const leatherSets = (): readonly string[] =>
      engine.era.atLeast('ml') ? [...LEATHER_SETS, 'shoeset'] : LEATHER_SETS;

    function material(trade: Trade, skill: number, anySkill = false): string | undefined {
      if (isNewTrade(trade)) {
        const sort = TRADE_INFO[trade].sort;
        if (!sort) return undefined;
        const names = MATERIALS_OF[sort];
        const chances = MATERIAL_CHANCES[sort];
        for (let tries = 0; tries < (anySkill ? 1 : 20); tries++) {
          let roll = Math.random();
          let picked: string | undefined;
          for (let i = 0; i < chances.length; i++) {
            if (roll < chances[i]!) {
              picked = i === 0 ? undefined : names[i - 1];
              break;
            }
            roll -= chances[i]!;
          }
          if (anySkill || skill >= (picked ? (MATERIAL_SKILL[picked] ?? 0) : 0)) return picked;
        }
        return undefined;
      }
      const table = trade === 'Blacksmith' ? SMITH_MATERIALS : TAILOR_MATERIALS;
      for (let tries = 0; tries < 20; tries++) {
        let roll = Math.random();
        for (const [name, chance, needs] of table) {
          if (roll < chance) {
            if (anySkill || skill >= needs) return name;
            break;
          }
          roll -= chance;
        }
      }
      return undefined;
    }

    const amountFor = (skill: number): number =>
      pickFrom(
        skill >= 70.1 ? [10, 15, 20, 20] : skill >= 50.1 ? [10, 15, 15, 20] : [10, 10, 15, 20],
      );
    const entryOf = (one: { type: string; graphic: number; cliloc?: number; hue?: number }) => ({
      type: one.type,
      graphic: one.graphic,
      ...(one.cliloc ? { cliloc: one.cliloc } : {}),
      ...(one.hue ? { hue: one.hue } : {}),
      done: 0,
    });

    function orderFor(who: Being, trade: Trade): Order | undefined {
      if (isNewTrade(trade)) return tol() ? newOrderFor(who, trade) : undefined;
      const skill = bodSkill(who, trade);
      const kept = lists(trade);
      if (!kept || skill <= 0) return undefined;
      const making = crafting();
      // A large one, now and then, for the skilled.
      if (skill >= 70.1 && Math.random() < (skill - 40) / 300) {
        const set = pickFrom(Object.keys(kept.large));
        const takes = (trade === 'Blacksmith' ? METAL_SETS : leatherSets()).includes(set);
        const order: Order = {
          trade,
          amount: pickFrom([10, 15, 20, 20]),
          exceptional: Math.random() < 0.825,
          entries: (kept.large[set] ?? []).map(entryOf),
          set,
        };
        const metal = takes ? material(trade, skill, true) : undefined;
        if (metal) order.material = metal;
        return order.entries.length > 0 ? order : undefined;
      }
      const pool =
        trade === 'Blacksmith'
          ? Math.random() < 0.5
            ? 'armor'
            : 'weapons'
          : skill >= 6.2 && Math.random() < 0.5
            ? 'leather'
            : 'cloth';
      const amount = amountFor(skill);
      const metal =
        skill >= 70.1 && (pool === 'armor' || pool === 'leather')
          ? material(trade, skill)
          : undefined;
      const exceptional = skill >= 70.1 && Math.random() < (skill + 80) / 200;
      // Only what they can make, and make well where it must be exceptional.
      const can = (kept.small[pool] ?? []).filter((one) => {
        const recipe = recipeFor(trade, one);
        const chance = recipe && making ? making.chance(who, CRAFT(trade), recipe) : 0;
        return chance > 0 && (!exceptional || excels(who, trade, recipe!));
      });
      if (can.length === 0) return undefined;
      const one = pickFrom(can);
      return {
        trade,
        amount,
        exceptional,
        ...(metal ? { material: metal } : {}),
        entries: [entryOf(one)],
      };
    }

    /** Whether a thing an order asks for may be exceptional, and of a material, by its kind. */
    const plainThing = (type: string): boolean => NEVER_EXCEPTIONAL.has(bare(type));
    const takesNoMaterial = (trade: Trade, type: string): boolean =>
      plainThing(type) || (trade === 'Tinkering' && TINKER_NO_METAL.has(bare(type)));

    /**
     * Whether someone has any chance of making a thing exceptional, for an order that must be, as the
     * trade itself works it out (game/crafting/crafting.ts): a smith's or a tailor's chance less an
     * offset falling from sixty in a hundred at 95 skill to forty-five at 100, another trade's by its own rule.
     */
    function excels(who: Being, trade: Trade, recipe: Recipe): boolean {
      return (crafting()?.exceptionalChance(who, CRAFT(trade), recipe) ?? 0) > 0;
    }

    /** From Time of Legends: an order of one of the six newer trades. */
    function newOrderFor(who: Being, trade: Trade): Order | undefined {
      const skill = bodSkill(who, trade);
      const kept = lists(trade);
      const making = crafting();
      if (!kept || skill <= 0 || !making) return undefined;
      if (skill >= 70.1 && Math.random() < (skill - 40) / 300) return newLargeOrder(trade);
      // Which list: what never is exceptional now and then for a cook, a bowyer and a tinker.
      let regular = false;
      let useMaterials = false;
      switch (trade) {
        case 'Carpentry':
          useMaterials = Math.random() < 0.5;
          break;
        case 'Cooking':
          regular = Math.random() < 0.2;
          break;
        case 'Fletching':
          regular = skill < 30 || Math.random() < 0.2;
          useMaterials = !regular;
          break;
        case 'Tinkering':
          useMaterials = Math.random() < 0.75;
          regular = !useMaterials;
          break;
      }
      const list = (regular ? kept.small['regular'] : kept.small['smalls']) ?? [];
      const amount = amountFor(skill);
      const metal = useMaterials && skill >= 70.1 ? material(trade, skill) : undefined;
      const excChance =
        skill < 70.1 || !TRADE_INFO[trade].exceptional
          ? 0
          : trade === 'Carpentry'
            ? (skill + 80) / 200
            : trade === 'Cooking'
              ? regular
                ? 0
                : (skill + 80) / 200
              : useMaterials
                ? (skill + 80) / 200
                : 0;
      const exceptional = Math.random() < excChance;
      const can = list.filter((one) => {
        const recipe = recipeFor(trade, one);
        if (!recipe) return false;
        const chance = making.chance(who, CRAFT(trade), recipe);
        if (chance <= 0) return false;
        if (!exceptional || plainThing(one.type)) return true;
        return excels(who, trade, recipe);
      });
      if (can.length === 0) return undefined;
      const one = pickFrom(can);
      const order: Order = {
        trade,
        amount,
        exceptional: exceptional && !plainThing(one.type),
        entries: [entryOf(one)],
      };
      if (metal && !takesNoMaterial(trade, one.type)) order.material = metal;
      if (trade === 'Tinkering' && JEWELS.has(bare(one.type))) order.gem = pickFrom(GEMS);
      return order;
    }

    /** From Time of Legends: a large order of one of the newer trades, a set at random. */
    function newLargeOrder(trade: Trade): Order | undefined {
      const kept = lists(trade);
      if (!kept) return undefined;
      const set = pickFrom(Object.keys(kept.large));
      const entries = (kept.large[set] ?? []).map(entryOf);
      if (entries.length === 0) return undefined;
      const mayExcel = TRADE_INFO[trade].exceptional && setMayExcel(trade, set);
      // A bowyer's ammunition and a tinker's jewels and tools take no material.
      const takesMaterial =
        TRADE_INFO[trade].sort !== undefined &&
        !(trade === 'Fletching' && set === 'ammunition') &&
        !(trade === 'Tinkering' && (set === 'jewelry' || set === 'tools'));
      const order: Order = {
        trade,
        amount: pickFrom([10, 15, 20, 20]),
        exceptional: mayExcel && Math.random() < 0.825,
        entries,
        set,
      };
      const chosen = takesMaterial ? material(trade, 0, true) : undefined;
      if (chosen) order.material = chosen;
      if (trade === 'Tinkering' && set === 'jewelry') order.gem = pickFrom(GEMS);
      return order;
    }

    function deedFor(who: Being, order: Order): Thing | undefined {
      const kind = order.set ? 'large bulk order' : 'small bulk order';
      const deed = who.give(kind, 1);
      if (!deed) return undefined;
      deed.set('order', structuredClone(order));
      engine.setGraphic(deed, aos() ? 0x2258 : 0x14ef);
      deed.setHue(TRADE_INFO[order.trade].hue);
      deed.rename(order.set ? 'a large bulk order' : 'a small bulk order');
      return deed;
    }

    function give(who: Being, order: Order): void {
      if (!deedFor(who, order)) return who.tellCliloc(1045150); // There is not enough room in your backpack for the deed.
      if (endless(who)) store.set(endlessKey(who), Date.now());
      who.tellCliloc(1045152); // The bulk order deed has been placed in your backpack.
    }

    /** The order shown, and the question: accept it? */
    async function offer(who: Being, vendor: Being, trade: Trade): Promise<void> {
      const order = orderFor(who, trade);
      // From High Seas an order kept is used only when one is offered.
      if (!hs() || order) startWait(who, trade);
      if (!order) return;
      const answer = await offerSheet(orderView(order)).show(who);
      if (answer?.pressed === 'ok') give(who, order);
      void vendor;
    }

    function orderView(order: Order): OrderView {
      return {
        large: order.set !== undefined,
        amount: order.amount,
        entries: order.entries.map((entry) => ({
          graphic: entry.graphic,
          ...(entry.hue ? { hue: entry.hue } : {}),
          cliloc: wordFor(entry, order.gem),
          done: entry.done,
        })),
        exceptional: order.exceptional,
        ...(order.material && MATERIAL_LINES[order.material] !== undefined
          ? { material: MATERIAL_LINES[order.material] }
          : {}),
      };
    }

    /**
     * The client's words for a thing an order asks for: a jewel by its gem (a star sapphire ring,
     * 1044176, and on through the nine gems; bracelets from 1044221, earrings from 1044203), else
     * its own, else its look's.
     */
    function wordFor(entry: Entry, gem?: string): number {
      const at = gem ? GEMS.indexOf(gem as (typeof GEMS)[number]) : -1;
      if (at >= 0 && JEWELS.has(bare(entry.type))) {
        const type = bare(entry.type);
        const first = type.endsWith('ring')
          ? 1044176
          : type.endsWith('bracelet')
            ? 1044221
            : 1044203;
        return first + at;
      }
      return entry.cliloc ?? (entry.graphic < 0x4000 ? 1020000 : 1078872) + entry.graphic;
    }

    /** The client's words for a material an order asks for: "All items must be made with dull copper ingots." and the rest; a wood by its name. */
    const MATERIAL_LINES: Readonly<Record<string, number>> = {
      ...Object.fromEntries(METALS.map((name, at) => [name, 1045142 + at])),
      ...Object.fromEntries(LEATHERS.map((name, at) => [name, 1049348 + at])),
      oak: 1071428,
      ash: 1071429,
      yew: 1071430,
      heartwood: 1071432,
      bloodwood: 1071431,
      frostwood: 1071433,
    };
    /** A deed's tooltip: exceptional, its material, how many to make, and each thing asked for with how many are made. */
    function deedTooltip(deed: Thing): TooltipLine[] {
      const order = orderOf(deed);
      if (!order) return [];
      const material = order.material ? MATERIAL_LINES[order.material] : undefined;
      return [
        ...(order.exceptional ? [{ cliloc: 1045141 }] : []), // All items must be exceptional.
        ...(material !== undefined ? [{ cliloc: material }] : []),
        { cliloc: 1060656, args: String(order.amount) }, // amount to make: ~1_val~
        ...order.entries.slice(0, 6).map((entry, at) => {
          // The thing by the client's word for it: a jewel's with its gem, its own, or its look's.
          return { cliloc: 1060658 + at, args: `#${wordFor(entry, order.gem)}\t${entry.done}` }; // ~1_val~: ~2_val~
        }),
      ];
    }

    // One time in five, selling to a vendor of the trade brings an offer, when the wait is over.
    on('vendor.sold', (data) => {
      const seller = shard.being(
        Number((data['seller'] as { serial?: number } | undefined)?.serial ?? 0),
      );
      const vendor = shard.being(Number(data['vendorSerial'] ?? 0));
      const trade = vendor ? tradeOfVendor(vendor) : undefined;
      if (
        !seller ||
        !vendor ||
        !trade ||
        bodSkill(seller, trade) <= 0 ||
        waiting(seller, trade) ||
        Math.random() >= 0.2
      )
        return;
      void offer(seller, vendor, trade);
    });

    /**
     * "Bulk Order Info" in a vendor's menu: the wait, and from Age of Shadows on an order when it is over.
     * Its entries are greyed out for one the vendor will not deal with (a murderer where the guards keep
     * the peace: game/law/guards.ts), as the vendor's buying and selling are.
     */
    function menu(
      viewer: Being,
      target: Being,
    ): { cliloc: number; range: number; enabled?: boolean; run: () => void }[] {
      const trade = target.isPlayer ? undefined : tradeOfVendor(target);
      if (!trade || viewer.dead) return [];
      const skilled = bodSkill(viewer, trade) > 0;
      const served = use<Guards>('guards')?.vendorAccess(viewer, target) !== false;
      return [
        ...(skilled
          ? [
              {
                cliloc: 3006152,
                range: 10,
                enabled: served,
                run: () => {
                  if (waiting(viewer, trade))
                    return engine.era.atLeast('se')
                      ? viewer.tellCliloc(1072058, target, {
                          args: String(minutesLeft(viewer, trade)),
                        }) // An offer may be available in about ~1_minutes~ minutes.
                      : viewer.tellCliloc(1049039, target, {
                          args: String(hoursLeft(viewer, trade)),
                        }); // An offer may be available in about ~1_hours~ hours.
                  viewer.tellCliloc(1049038, target); // You can get an order now.
                  if (aos()) void offer(viewer, target, trade);
                },
              },
            ]
          : []),
        // From High Seas: business under the table.
        ...(hs() && viewer.isPlayer && skilled
          ? [
              {
                cliloc: 1152294,
                range: BRIBE_RANGE,
                enabled: served,
                run: () => tryBribe(viewer, target, trade),
              },
            ]
          : []),
        // From Time of Legends: the rewards owed, or bought with points banked.
        ...(tol() && viewer.isPlayer && skilled
          ? [
              {
                cliloc: 1155593,
                range: CLAIM_RANGE,
                enabled: served,
                run: () => claimRewards(viewer, target, trade),
              },
            ]
          : []),
      ];
    }

    // ---- bribery (from High Seas) -------------------------------------------------

    /** The records kept, by vendor. Vendors are saved, and their records hold over a restart. */
    const bribes = (): Record<string, BribeRecord> =>
      store.get<Record<string, BribeRecord>>('bribes') ?? {};
    // A record kept before vendors were saved is of a serial handed out again since, unless its vendor is still
    // here (the scripts were only read again).
    {
      const all = bribes();
      let changed = false;
      for (const [serial, record] of Object.entries(all)) {
        if (record.run === undefined) continue;
        if (shard.creature(Number(serial), undefined, record.run)) delete record.run;
        else delete all[serial];
        changed = true;
      }
      if (changed) store.set('bribes', all);
    }
    /** A vendor's record, made when first asked, its greed halved for each spell of days gone by. */
    function bribeRecord(vendor: Being): BribeRecord {
      const all = bribes();
      const now = Date.now();
      const decayDays = (): number => (25 + random(6)) * DAY_MS;
      let record = all[vendor.serial];
      if (!record) {
        record = {
          multiplier: 1 + random(10),
          decayAt: now + decayDays(),
          recent: 0,
          watchEnds: null,
        };
      }
      while (record.decayAt <= now) {
        record.multiplier = Math.max(1, Math.trunc(record.multiplier / 2));
        record.decayAt += decayDays();
      }
      return record;
    }
    const saveRecord = (vendor: Being, record: BribeRecord): void =>
      store.set('bribes', { ...bribes(), [vendor.serial]: record });

    /** Bribes named, by vendor and player: the deed shown and its price. Not kept over a restart. */
    const pending = new Map<
      string,
      { player: number; vendor: number; deed: number; amount: number }
    >();
    const pendingKey = (vendor: Being, who: Being): string => `${vendor.serial}:${who.serial}`;
    // A bribe named for one who has left is forgotten: the deed must be shown again.
    onLogout((who) => {
      for (const [key, bribe] of pending) if (bribe.player === who.serial) pending.delete(key);
    });

    /** Whether an order may take a material: a smith's armour or metal set, a tailor's leather or leather set; from Time of Legends a carpenter's, a bowyer's and a tinker's of what takes one. */
    function takesMaterial(o: Order): boolean {
      if (isNewTrade(o.trade)) {
        if (!TRADE_INFO[o.trade].sort) return false;
        if (o.set)
          return !(
            (o.trade === 'Fletching' && o.set === 'ammunition') ||
            (o.trade === 'Tinkering' && (o.set === 'jewelry' || o.set === 'tools'))
          );
        return !takesNoMaterial(o.trade, o.entries[0]?.type ?? '');
      }
      if (o.set) return (o.trade === 'Blacksmith' ? METAL_SETS : leatherSets()).includes(o.set);
      const pool = o.trade === 'Blacksmith' ? 'armor' : 'leather';
      const graphic = o.entries[0]?.graphic;
      return (lists(o.trade)?.small[pool] ?? []).some((one) => one.graphic === graphic);
    }
    /** Whether an order may be exceptional: of a trade whose orders may be, and not of what never is. */
    function mayExcel(o: Order): boolean {
      if (!TRADE_INFO[o.trade].exceptional) return false;
      if (!isNewTrade(o.trade)) return true;
      if (o.set) return setMayExcel(o.trade, o.set);
      return !plainThing(o.entries[0]?.type ?? '');
    }
    /**
     * Whether a large order's set of a newer trade may be exceptional. An alchemist's and a scribe's
     * never are (their trade's own rule), nor a cook's barbeque or magical fruits, nor a bowyer's
     * ammunition: their pieces' small orders are never exceptional, so an exceptional large one could
     * never be filled.
     */
    function setMayExcel(trade: Trade, set: string): boolean {
      return (
        !(trade === 'Cooking' && (set === 'barbeque' || set === 'fruits')) &&
        !(trade === 'Fletching' && set === 'ammunition')
      );
    }
    const sortOf = (o: Order) =>
      o.trade === 'Blacksmith'
        ? 'metal'
        : o.trade === 'Tailoring'
          ? 'leather'
          : TRADE_INFO[o.trade].sort;
    const materialList = (o: Order): readonly string[] => {
      const sort = sortOf(o);
      return sort ? MATERIALS_OF[sort] : [];
    };
    /** The ways an order may yet be made better. */
    function betterments(o: Order): ('exceptional' | 'amount' | 'material')[] {
      const ways: ('exceptional' | 'amount' | 'material')[] = [];
      if (!o.exceptional && mayExcel(o)) ways.push('exceptional');
      if (o.amount < 20) ways.push('amount');
      if (takesMaterial(o) && o.material !== materialList(o).at(-1)) ways.push('material');
      return ways;
    }
    const factsOf = (o: Order): OrderFacts => ({
      trade: o.trade,
      amount: o.amount,
      exceptional: o.exceptional,
      ...(o.material ? { material: o.material } : {}),
      ...(o.set ? { set: o.set } : {}),
      parts: o.entries.length,
      ...(o.entries[0] ? { type: o.entries[0].type } : {}),
    });
    const watched = (record: BribeRecord): boolean =>
      record.watchEnds !== null && record.watchEnds > Date.now();

    /** Whether the vendor will deal in this deed; says why not. */
    function canExchange(who: Being, vendor: Being, trade: Trade, deed: Thing): boolean {
      const o = orderOf(deed);
      if (!o) return false;
      if (o.trade !== trade) {
        who.tellCliloc(1152298, vendor); // I don't deal in those goods.
        return false;
      }
      if (o.entries.some((entry) => entry.done > 0)) {
        who.tellCliloc(1152299, vendor); // I am sorry to say I cannot work with a deed that is even partially filled.
        return false;
      }
      if (betterments(o).length === 0) {
        who.tellCliloc(1152291, vendor); // I won't be able to replace that bulk order with a better one.
        return false;
      }
      return true;
    }

    function tryBribe(who: Being, vendor: Being, trade: Trade): void {
      if (!hs() || who.dead || who.distanceTo(vendor) > BRIBE_RANGE) return;
      if (endless(who)) return who.tellCliloc(1158189); // Endless Journey accounts cannot use this feature.
      const record = bribeRecord(vendor);
      if (record.watchEnds !== null && !watched(record)) {
        record.watchEnds = null;
        record.recent = 0;
        saveRecord(vendor, record);
      }
      if (watched(record)) return who.tellCliloc(1152293, vendor); // My business is being watched by the Guild, so I can't be messing with bulk orders right now. Come back when there's less heat on me!
      who.tellCliloc(1152295, vendor); // So you want to do a little business under the table?
      who.tellCliloc(1152296); // Target a bulk order deed to show to the shopkeeper.
      who.pickThen(
        (picked) => {
          const deed = picked?.thing;
          const isDeed =
            deed && (deed.kind === 'small bulk order' || deed.kind === 'large bulk order');
          if (!deed || !isDeed || !orderOf(deed)) {
            if (picked) who.tellCliloc(1152297, vendor); // That is not a bulk order deed.
            return;
          }
          if (!who.pack || !deed.isWithin(who.pack) || vendor.gone) return;
          if (!canExchange(who, vendor, trade, deed)) return;
          const amount = bribeWorth(factsOf(orderOf(deed)!)) * bribeRecord(vendor).multiplier;
          // A new deed shown takes the place of one shown before.
          pending.set(pendingKey(vendor, who), {
            player: who.serial,
            vendor: vendor.serial,
            deed: deed.serial,
            amount,
          });
          who.tellCliloc(1152292, vendor, { args: amount.toLocaleString('en-US') }); // If you help me out, I'll help you out. I can replace that bulk order with a better one, but it's gonna cost you ~1_amt~ gold coin. ...
        },
        undefined,
        { ground: false },
      );
    }

    const bank = () =>
      use<{
        takeFromBank(owner: Being, amount: number): boolean;
        priceOf(graphic: number, kind?: string): number | undefined;
      }>('trade');
    const payFromBank = (who: Being, amount: number): boolean =>
      amount <= 0 || (bank()?.takeFromBank(who, amount) ?? who.bankBox.takeGold(amount));

    /** The deed shown, handed over: paid for from the bank and made better. Undefined if no bribe was named for it. */
    function handBribe(who: Being, vendor: Being, deed: Thing): boolean | undefined {
      const key = pendingKey(vendor, who);
      const bribe = pending.get(key);
      if (!bribe || bribe.deed !== deed.serial) return undefined;
      // A deed put to since it was shown is past bettering: the bribe named for it is forgotten, and it is handed in as any other.
      if (orderOf(deed)?.entries.some((entry) => entry.done > 0)) {
        pending.delete(key);
        return undefined;
      }
      const trade = tradeOfVendor(vendor);
      if (!trade || !canExchange(who, vendor, trade, deed)) return false;
      if (!payFromBank(who, bribe.amount)) {
        who.tellCliloc(1152302, vendor); // I am afraid your bank box does not contain the funds needed to complete this transaction.
        return false;
      }
      const o = structuredClone(orderOf(deed)!);
      const ways = betterments(o);
      const way = ways[random(ways.length)]!;
      if (way === 'exceptional') o.exceptional = true;
      else if (way === 'amount') o.amount += 5;
      else {
        const order = materialList(o);
        o.material = o.material ? order[order.indexOf(o.material) + 1]! : order[0]!;
      }
      deed.set('order', o);
      pending.delete(key);
      const record = bribeRecord(vendor);
      record.recent++;
      if (record.recent >= 3 && random(6) < record.recent) {
        record.watchEnds = Date.now() + (120 + random(61)) * 60_000;
        shard.emit('scrutiny', {
          vendor: vendor.serial,
          name: vendor.name,
          until: new Date(record.watchEnds).toISOString(),
        });
      }
      record.multiplier++;
      record.decayAt = Date.now() + (25 + random(6)) * DAY_MS;
      saveRecord(vendor, record);
      who.tellCliloc(1152303, vendor); // You'll find this one much more to your liking. It's been a pleasure, and I look forward to you greasing my palm again very soon.
      shard.emit('bribed', {
        ...engine.describe(who),
        vendor: vendor.serial,
        trade,
        deed: deed.serial,
        amount: bribe.amount,
        change: way,
      });
      return false;
    }

    function status(): BribeStatus {
      const vendors: VendorBribes[] = [];
      for (const serial of Object.keys(bribes())) {
        const vendor = shard.being(Number(serial));
        if (!vendor) continue;
        const record = bribeRecord(vendor);
        vendors.push({
          serial: vendor.serial,
          name: vendor.name,
          trade: tradeOfVendor(vendor) ?? null,
          multiplier: record.multiplier,
          decayAt: record.decayAt,
          recentBribes: record.recent,
          watchedUntil: watched(record) ? record.watchEnds : null,
        });
      }
      return { vendors, pending: [...pending.values()] };
    }

    function clearScrutiny(vendorSerial: number): boolean {
      const vendor = shard.being(vendorSerial);
      if (!vendor || !bribes()[vendorSerial]) return false;
      const record = bribeRecord(vendor);
      record.watchEnds = null;
      record.recent = 0;
      saveRecord(vendor, record);
      return true;
    }

    // Records of vendors gone from the world, and bribes named for deeds or people gone, are forgotten.
    every(3600, () => {
      const all = bribes();
      const left = Object.fromEntries(
        Object.entries(all).filter(([serial]) => shard.being(Number(serial)) !== undefined),
      );
      if (
        Object.keys(left).length !==
        Object.keys(store.get<Record<string, BribeRecord>>('bribes') ?? {}).length
      )
        store.set('bribes', left);
      for (const [key, bribe] of pending)
        if (
          !shard.being(bribe.player) ||
          !shard.being(bribe.vendor) ||
          !shard.thing(bribe.deed)?.exists
        )
          pending.delete(key);
    });

    // ---- points, banked and owed (from Time of Legends) -----------------------------

    const STANDING_KEY = 'bodPoints';
    const MODES: readonly PointsMode[] = ['enabled', 'disabled', 'automatic'];
    type Kept = {
      mode?: PointsMode;
      trades?: Record<string, { banked?: number; owed?: number; share?: number }>;
    };
    const keptOf = (saved: Readonly<Record<string, unknown>>): Kept => {
      const kept = saved[STANDING_KEY];
      return kept && typeof kept === 'object' ? (kept as Kept) : {};
    };
    function standing(who: Being | Readonly<Record<string, unknown>>): BodStanding {
      const saved =
        'saved' in who && 'serial' in who
          ? (who as Being).saved
          : (who as Readonly<Record<string, unknown>>);
      const kept = keptOf(saved);
      return {
        mode: MODES.includes(kept.mode as PointsMode) ? kept.mode! : 'enabled',
        trades: Object.fromEntries(
          TRADES.map((trade) => [
            trade,
            {
              banked: Number(kept.trades?.[trade]?.banked ?? 0),
              owed: Number(kept.trades?.[trade]?.owed ?? 0),
              ...(typeof kept.trades?.[trade]?.share === 'number'
                ? { share: kept.trades[trade].share }
                : {}),
            },
          ]),
        ),
      };
    }
    function keep(who: Being, change: (now: BodStanding) => void): void {
      const now = standing(who);
      change(now);
      const trades = Object.fromEntries(
        Object.entries(now.trades)
          .filter(([, one]) => one.banked > 0 || one.owed > 0)
          .map(([trade, one]) => [
            trade,
            {
              ...(one.banked > 0 ? { banked: one.banked } : {}),
              ...(one.owed > 0 ? { owed: one.owed } : {}),
              ...(one.owed > 0 && one.share !== undefined ? { share: one.share } : {}),
            },
          ]),
      );
      const empty = now.mode === 'enabled' && Object.keys(trades).length === 0;
      who.save(
        STANDING_KEY,
        empty
          ? undefined
          : {
              ...(now.mode !== 'enabled' ? { mode: now.mode } : {}),
              ...(Object.keys(trades).length ? { trades } : {}),
            },
      );
    }
    const bankedFor = (who: Being, trade: Trade): number =>
      standing(who).trades[trade]?.banked ?? 0;
    const owedFor = (who: Being, trade: Trade): number => standing(who).trades[trade]?.owed ?? 0;
    const owesAny = (who: Being): boolean =>
      Object.values(standing(who).trades).some((one) => one.owed > 0);
    const round6 = (n: number): number => Math.round(n * 1e6) / 1e6;
    const addBanked = (who: Being, trade: Trade, points: number): void =>
      keep(who, (now) => {
        const one = now.trades[trade]!;
        one.banked = round6(Math.max(0, one.banked + points));
      });
    /** The order owed of a trade, and what banking it would bank (kept with it, so it holds over a restart). */
    const setOwed = (who: Being, trade: Trade, points: number, share?: number): void =>
      keep(who, (now) => {
        const one = now.trades[trade]!;
        one.owed = Math.max(0, Math.trunc(points));
        if (share !== undefined && one.owed > 0) one.share = round6(share);
        else delete one.share;
      });
    const shareFor = (who: Being, trade: Trade): number | undefined =>
      standing(who).trades[trade]?.share;

    function setStanding(
      who: Being,
      change: { trade?: Trade; banked?: number; owed?: number; mode?: PointsMode },
    ): string | undefined {
      if (!tol()) return 'Banked points are from Time of Legends on (Publish 95).';
      if (change.mode !== undefined && !MODES.includes(change.mode))
        return 'The way of banking is enabled, disabled or automatic.';
      if ((change.banked !== undefined || change.owed !== undefined) && !change.trade)
        return 'Say the trade.';
      if (change.trade && !TRADES.includes(change.trade))
        return `There is no trade ${change.trade}.`;
      for (const value of [change.banked, change.owed])
        if (value !== undefined && (!Number.isFinite(value) || value < 0 || value > 1_000_000))
          return 'Points are from 0 to 1,000,000.';
      keep(who, (now) => {
        if (change.mode) now.mode = change.mode;
        if (change.trade) {
          const one = now.trades[change.trade]!;
          if (change.banked !== undefined) one.banked = round6(change.banked);
          if (change.owed !== undefined) {
            // Staff setting what is owed say no order: banking it banks a small order's share.
            one.owed = Math.trunc(change.owed);
            delete one.share;
          }
        }
      });
      return undefined;
    }

    // ---- filling ----------------------------------------------------------------

    const full = (order: Order): boolean =>
      order.entries.every((entry) => entry.done >= order.amount);
    function worthOf(order: Order): { points: number; banked: number } {
      const points = pointsOf(factsOf(order));
      return { points, banked: bankedOf(points, order.set !== undefined) };
    }
    /** The deed window's words for each way of banking: Banking Points Enabled, Disabled, and Bank Points Automatically. */
    const MODE_WORDS: Readonly<Record<PointsMode, number>> = {
      enabled: 1157302,
      disabled: 1157303,
      automatic: 1157309,
    };

    function useDeed(deed: Thing, by: Being): void {
      const order = orderOf(deed);
      if (!order) return;
      if (!deed.holder?.is(by)) return by.tellCliloc(1045156); // You must have the deed in your backpack to use it.
      const worth = worthOf(order);
      const newer = tol() && by.isPlayer;
      // From Time of Legends: its worth, and how its points are banked.
      const choices: DeedChoices = newer
        ? {
            worth: { points: worth.points, banked: worth.banked },
            mode: MODE_WORDS[standing(by).mode],
          }
        : {};
      deedSheet(orderView(order), choices).showThen(by, (answer) => {
        if (!deed.exists || !deed.holder?.is(by)) return;
        if (answer?.pressed === 'combine') {
          // The window stays up while the item is targeted.
          useDeed(deed, by);
          combine(deed, by);
        } else if (answer?.pressed === 'contained') combineContained(deed, by);
        else if (answer?.pressed === 'mode') {
          const mode = standing(by).mode;
          keep(by, (now) => {
            now.mode = MODES[(MODES.indexOf(mode) + 1) % MODES.length]!;
          });
          useDeed(deed, by);
        }
      });
    }

    function combine(deed: Thing, by: Being): void {
      const now = orderOf(deed);
      if (now && full(now)) return by.tellCliloc(1045166); // The maximum amount of requested items have already been combined to this deed.
      by.pickThen(
        (picked) => {
          const order = orderOf(deed);
          const thing = picked?.thing;
          if (!order || !thing || !deed.exists) return;
          if (!thing.holder?.is(by)) return by.tellCliloc(1045158); // You must have the item in your backpack to target it.
          const said = order.set ? addSmall(order, thing) : addItem(order, thing);
          by.tellCliloc(said);
          if (said === 1045170 || said === 1045165) {
            deed.set('order', { ...order });
            // The window shows the count afresh, and another is targeted until it is full.
            useDeed(deed, by);
            if (!full(order)) combine(deed, by);
          }
        },
        undefined,
        { ground: false },
      );
    }

    /** From Time of Legends: everything in a container in the pack put into the deed, each as if targeted. */
    function combineContained(deed: Thing, by: Being): void {
      by.pickThen(
        (picked) => {
          const box = picked?.thing;
          const order = orderOf(deed);
          if (!order || !box || !deed.exists || (!box.isContainer && box.contents().length === 0))
            return;
          if (!by.pack || !box.isWithin(by.pack)) return by.tellCliloc(1045158); // You must have the item in your backpack to target it.
          let changed = false;
          for (const thing of box.contents()) {
            if (full(order)) break;
            if (thing.serial === deed.serial) continue;
            const said = order.set ? addSmall(order, thing) : addItem(order, thing);
            by.tellCliloc(said);
            if (said === 1045170 || said === 1045165) changed = true;
          }
          if (changed) deed.set('order', { ...order });
          useDeed(deed, by);
        },
        undefined,
        { ground: false },
      );
    }

    /** The other looks a thing may have and still be what an order asks for: a tinker's left and right spoons, forks, knives and clocks. */
    const SAME_LOOKS: readonly (readonly number[])[] = [
      [0x09f8, 0x09f9],
      [0x09f4, 0x09f5],
      [0x09f6, 0x09f7],
      [0x104b, 0x104c],
    ];
    /** Whether a thing is what an entry asks for: of its kind by name, or of its look and of no other kind the trade's orders ask for. */
    function isOf(trade: Trade, entry: Entry, thing: Thing): boolean {
      const kind = thing.kind ? bare(thing.kind) : undefined;
      if (kind && kind === bare(entry.type)) return true;
      const looks = SAME_LOOKS.find((same) => same.includes(entry.graphic)) ?? [entry.graphic];
      if (!looks.includes(thing.graphic)) return false;
      if (entry.hue !== undefined && thing.hue !== entry.hue) return false;
      return !(
        kind &&
        everyEntry(trade).some((other) => bare(other.type) === kind && other.type !== entry.type)
      );
    }

    /** A thing put into a small order. The order is changed; the cliloc said. */
    function addItem(o: Order, thing: Thing): number {
      const entry = o.entries[0]!;
      if (entry.done >= o.amount) return 1045166; // The maximum amount of requested items have already been combined to this deed.
      if (!isOf(o.trade, entry, thing)) return 1045169; // The item is not in the request.
      if (o.gem && thing.data['gem'] !== o.gem) return 1045169;
      if (o.material && thing.data['material'] !== o.material)
        return o.trade === 'Blacksmith' ? 1045168 : o.trade === 'Tailoring' ? 1049352 : 1157310; // The item is not made from the requested ore. / leather / resource.
      if (o.exceptional && thing.data['quality'] !== 'exceptional') return 1045167; // The item must be exceptional.
      const amount = Math.max(1, thing.amount);
      if (entry.done + amount > o.amount) return 1157222; // You have provided more than which has been requested by this deed.
      thing.remove();
      entry.done += amount;
      return 1045170; // The item has been combined with the deed.
    }

    /** A small order put into a large one. */
    function addSmall(large: Order, thing: Thing): number {
      const small = thing.kind === 'small bulk order' ? orderOf(thing) : undefined;
      if (!small) return 1045159; // That is not a bulk order.
      // The piece of the small order's own thing, by its name: several things of a trade share
      // a look (an elven bow's five kinds, the unbaked pies, a potion and its lesser and greater),
      // so its look tells which piece only for a thing none of the trade's orders ask for by name.
      const asked = small.entries[0];
      const name = bare(asked?.type ?? '');
      const entry =
        large.entries.find((one) => bare(one.type) === name) ??
        (everyEntry(large.trade).some((other) => bare(other.type) === name)
          ? undefined
          : large.entries.find(
              (one) => one.graphic === asked?.graphic && (one.hue ?? 0) === (asked?.hue ?? 0),
            ));
      if (!entry || small.trade !== large.trade) return 1045160; // That is not a bulk order for this large request.
      if (large.gem && small.gem !== large.gem) return 1045160;
      if (large.exceptional && !small.exceptional) return 1045161; // Both orders must be of exceptional quality.
      if (large.material && small.material !== large.material)
        return large.trade === 'Blacksmith'
          ? 1045162
          : large.trade === 'Tailoring'
            ? 1049351
            : 1157311; // Both orders must use the same resource type.
      if (small.amount !== large.amount) return 1045163; // The two orders have different requested amounts and cannot be combined.
      if (!full(small)) return 1045164; // The order to combine with is not completed.
      if (entry.done >= large.amount) return 1045166;
      entry.done = large.amount;
      thing.remove();
      return 1045165; // The orders have been combined.
    }

    // ---- handing in -------------------------------------------------------------

    /** What an order is worth in points: before Time of Legends a smith's and a tailor's as ever; from it every trade's. */
    const points = (o: Order): number => pointsOf(factsOf(o));

    function gold(o: Order): number {
      let base: number | undefined;
      // From Time of Legends a small order pays half what a vendor asks for its thing, times its amount.
      if (tol() && !o.set) {
        const entry = o.entries[0];
        const recipe = entry ? recipeFor(o.trade, entry, o.gem) : undefined;
        const kind = recipe ? engine.named(recipe.label)?.kind : undefined;
        const price = entry
          ? (bank()?.priceOf(recipe?.graphic ?? entry.graphic, kind) ??
            (kind ? bank()?.priceOf(recipe?.graphic ?? entry.graphic) : undefined))
          : undefined;
        if (price !== undefined) return Math.trunc((o.amount * price) / 2);
      }
      if (o.trade === 'Blacksmith') {
        const quantity = o.amount === 20 ? 2 : o.amount === 15 ? 1 : 0;
        const kinds: Readonly<Record<string, number>> = {
          ring: 2,
          chain: 4,
          plate: 6,
          polearms: 8,
          fencing: 10,
          axes: 12,
          swords: 12,
          maces: 12,
        };
        const kind = (o.set ? (kinds[o.set] ?? 0) : 0) + (o.exceptional ? 1 : 0);
        const metal = o.material ? 1 + MATERIALS_OF.metal.indexOf(o.material) : 0;
        base = SMITH_GOLD[kind]?.[quantity]?.[metal] ?? SMITH_GOLD[kind]?.[quantity]?.[0] ?? 0;
      } else if (o.trade === 'Tailoring') {
        const quantity = o.amount === 20 ? 2 : o.amount === 15 ? 1 : 0;
        const size = o.entries.length;
        const kind =
          (size >= 6 ? 3 : size === 5 ? 2 : size === 4 ? 1 : 0) * 2 + (o.exceptional ? 1 : 0);
        const leather =
          o.material === 'barbed'
            ? 3
            : o.material === 'horned'
              ? 2
              : o.material === 'spined'
                ? 1
                : 0;
        base = (aos() ? TAILOR_GOLD_AOS : TAILOR_GOLD_OLD)[kind]?.[quantity]?.[leather] ?? 0;
      } else base = tableGold(factsOf(o)) ?? 0;
      const least = Math.trunc((base * 9) / 10),
        most = Math.trunc((base * 10) / 9);
      return least + random(most - least + 1);
    }

    /** Puts a reward in someone's pack, at their feet if it will not go. */
    function made(to: Being, what: string | number, amount = 1): Thing | undefined {
      return to.give(what, amount) ?? to.drop(what, amount);
    }

    /** Before Time of Legends: a thing by the order's points, of its group. */
    function reward(o: Order, to: Being): void {
      const table = o.trade === 'Blacksmith' ? SMITH_REWARDS : TAILOR_REWARDS;
      const p = points(o);
      const group = [...table].reverse().find(([least]) => p >= least)?.[1];
      if (!group) return;
      let roll = random(group.reduce((sum, [weight]) => sum + weight, 0));
      const chosen = group.find(([weight]) => (roll -= weight) < 0)?.[1] ?? group[0]![1];
      const thing = made(
        to,
        chosen.oneOf ? pickFrom(chosen.oneOf) : chosen.item,
        chosen.amount ?? 1,
      );
      if (!thing) return;
      const hue = chosen.hues ? pickFrom(chosen.hues) : chosen.hue;
      if (hue) thing.setHue(hue);
      if (chosen.name) thing.rename(chosen.name);
      if (chosen.skills) thing.set('skillBonuses', { ...chosen.skills });
      // Before Age of Shadows a runic hammer is of fifty uses, whatever its metal.
      const hammer = typeof chosen.item === 'string' && chosen.item.endsWith('runic hammer');
      const uses = hammer && !aos() ? 50 : chosen.uses;
      if (uses !== undefined) thing.set('uses', usesOf(uses));
      if (chosen.scroll) makeScroll(thing, o.trade, chosen.scroll);
    }
    /** So many uses: the number, or one between two. */
    const usesOf = (uses: number | readonly [number, number]): number =>
      typeof uses === 'number' ? uses : uses[0] + random(uses[1] - uses[0] + 1);
    function makeScroll(thing: Thing, trade: Trade, value: number): void {
      thing.set('skill', SKILL(trade));
      thing.set('value', value);
      thing.setHue(0x481);
      thing.rename(`a scroll of ${SKILL(trade).toLowerCase()} (${value} Skill)`);
    }

    /** From Time of Legends: one of a trade's rewards made, into the pack only. Nothing if it would not go. */
    function makeShopReward(to: Being, trade: Trade, def: ShopReward): Thing | undefined {
      const pack = to.pack;
      if (!pack) return undefined;
      const make = def.make;
      const put = (what: string | number, amount = 1): Thing | undefined =>
        pack.fits(typeof what === 'number' ? what : def.graphic, amount)
          ? pack.add(what, amount, { apart: true })
          : undefined;
      if ('tool' in make) {
        const tool = put(make.tool);
        tool?.set('uses', make.uses);
        return tool;
      }
      if ('title' in make) {
        const deed = put('bulk order title deed');
        deed?.set('title', make.title);
        return deed;
      }
      if ('scroll' in make) {
        const scroll = put('power scroll');
        if (scroll) makeScroll(scroll, trade, make.scroll);
        return scroll;
      }
      if ('voidPool' in make) {
        if (!pack.fits(def.graphic, 1)) return undefined;
        const pool = use<{
          makeKept?(into: Thing, kind: string, material: string): Thing | undefined;
        }>('void-pool');
        return pool?.makeKept?.(pack, make.voidPool, make.material);
      }
      if ('craftsman' in make || 'improvement' in make) {
        const talisman = put(def.graphic);
        if (!talisman) return undefined;
        const key =
          'craftsman' in make
            ? `master craftsman talisman:${TALISMAN_CRAFT[trade]}:${make.craftsman}`
            : `spellbook improvement talisman:${make.improvement}`;
        use<{ dress(thing: Thing, key?: string): void }>('talismans')?.dress(talisman, key);
        return talisman;
      }
      if ('recipe' in make) {
        const scroll = put('recipe scroll');
        scroll?.set('recipe', make.recipe);
        return scroll;
      }
      if ('dye' in make) {
        const dye = put('special natural dye');
        if (dye) {
          dye.set('dye', make.dye);
          if (make.booksOnly) dye.set('booksOnly', true);
          dye.setHue(def.hue ?? 0);
        }
        return dye;
      }
      if ('cloth' in make) {
        const pile = put(0x1766, 100);
        pile?.setHue(pickFrom(make.cloth));
        return pile;
      }
      if ('sandals' in make) {
        const sandals = put(0x170d);
        sandals?.setHue(pickFrom(make.sandals));
        return sandals;
      }
      if ('oneOf' in make) return put(pickFrom(make.oneOf));
      const thing = put(make.item);
      if (!thing) return undefined;
      const hue = make.hues ? pickFrom(make.hues) : make.hue;
      if (hue) thing.setHue(hue);
      if (make.name) thing.rename(make.name);
      if (make.skills) thing.set('skillBonuses', { ...make.skills });
      if (make.uses !== undefined) thing.set('uses', usesOf(make.uses));
      return thing;
    }

    /** From Time of Legends: the window that offers to bank an order's points (1157076, 1157077). */
    function askToBank(who: Being, vendor: Being, trade: Trade, points: number): void {
      const share = shareFor(who, trade) ?? bankedOf(points, false);
      bankSheet(share, points, TRADE_INFO[trade].hue).showThen(who, (answer) => {
        const owed = owedFor(who, trade);
        if (owed <= 0) return;
        if (answer?.pressed === 'bank') {
          addBanked(who, trade, share);
          setOwed(who, trade, 0);
          engine.announce('bulk-orders.banked', {
            ...engine.describe(who),
            trade,
            points: share,
            banked: bankedFor(who, trade),
          });
          return showRewards(who, vendor, trade);
        }
        showRewards(who, vendor, trade, owed);
      });
    }
    /** From Time of Legends: a trade's rewards, by the points of an order owed, or else by the points banked. */
    function showRewards(who: Being, vendor: Being, trade: Trade, owed?: number): void {
      const using = owed ?? bankedFor(who, trade);
      shopSheet(SHOP[trade], using, owed !== undefined).showThen(who, (answer) => {
        if (answer === undefined) return;
        if (vendor.gone || vendor.map !== who.map || who.distanceTo(vendor) > 12) return;
        take(who, vendor, trade, answer.pressed, owed !== undefined);
      });
    }

    /** A reward chosen: made, and paid for with the order owed or the points banked. */
    function take(who: Being, vendor: Being, trade: Trade, index: number, fromOwed: boolean): void {
      const def = SHOP[trade][index];
      if (!def) return;
      const have = fromOwed ? owedFor(who, trade) : bankedFor(who, trade);
      if (have < def.points || (fromOwed && have <= 0)) return;
      const thing = makeShopReward(who, trade, def);
      if (!thing) {
        who.tellCliloc(1074361); // The reward could not be given.  Make sure you have room in your pack.
        return showRewards(who, vendor, trade, fromOwed ? have : undefined);
      }
      who.tellCliloc(1073621); // Your reward has been placed in your backpack.
      who.sound(0x5a7);
      if (fromOwed) {
        setOwed(who, trade, 0);
      } else addBanked(who, trade, -def.points);
      engine.announce('bulk-orders.reward', {
        ...engine.describe(who),
        trade,
        reward: def.cliloc,
        item: thing.kind ?? thing.graphic,
        points: def.points,
        from: fromOwed ? 'turn-in' : 'banked',
      });
    }

    /** "Claim Rewards" on a vendor's menu: the reward owed of its trade, or the list for the points banked. */
    function claimRewards(who: Being, vendor: Being, trade: Trade): void {
      if (!tol() || who.dead || who.distanceTo(vendor) > CLAIM_RANGE) return;
      const owed = owedFor(who, trade);
      if (owed > 0) {
        if (standing(who).mode === 'enabled') return askToBank(who, vendor, trade, owed);
        return showRewards(who, vendor, trade, owed);
      }
      if (owesAny(who)) return who.tellCliloc(1157083, vendor); // You must claim your last turn-in reward in order for us to continue doing business.
      showRewards(who, vendor, trade);
    }

    /** From Mondain's Legacy on: when each player (by serial) may next hand in an order, by the game's clock in seconds. */
    const nextTurnIn = new Map<number, number>();
    onLogout((who) => void nextTurnIn.delete(who.serial));

    onGive((giver, receiver, thing) => {
      const o = orderOf(thing);
      if (!o || receiver.isPlayer) return undefined;
      // From Time of Legends the Artisan Festival's elf takes orders of every trade (game/features/artisan-festival/index.ts).
      if (receiver.kind === 'festivalelf') return undefined;
      // From High Seas: the deed a bribe was named for.
      if (hs() && giver.isPlayer) {
        const bribed = handBribe(giver, receiver, thing);
        if (bribed !== undefined) return bribed;
      }
      const ml = engine.era.atLeast('ml');
      if (ml && giver.isPlayer && (nextTurnIn.get(giver.serial) ?? 0) > engine.now()) {
        giver.tellCliloc(1079976, receiver); // You'll have to wait a few seconds while I inspect the last order.
        return false;
      }
      const trade = tradeOfVendor(receiver);
      if (trade !== o.trade) {
        giver.tellCliloc(1045130, receiver); // That order is for some other shopkeeper.
        return false;
      }
      const newer = tol() && giver.isPlayer;
      if (newer && owesAny(giver)) {
        giver.tellCliloc(1157083, receiver); // You must claim your last turn-in reward in order for us to continue doing business.
        return false;
      }
      if (!full(o)) {
        giver.tellCliloc(1045131, receiver); // You have not completed the order yet.
        return false;
      }
      giver.sound(0x3d);
      const worth = worthOf(o);
      if (newer) {
        giver.tellCliloc(1157204, receiver, { args: giver.name }); // Ho! Ho! Thank ye ~1_PLAYER~ for giving me a Bulk Order Deed!
      } else {
        giver.tellCliloc(1045132, receiver); // Thank you so much! Here is a reward for your effort.
        reward(o, giver);
      }
      const paid = gold(o);
      payIntoBank(giver, paid, 'bulk order');
      // From High Seas an order handed in is one more kept; from Samurai Empire on it ends the wait for the next.
      if (hs()) addCached(giver, o.trade);
      else if (engine.era.atLeast('se')) giver.save(waitKey(o.trade), undefined);
      // From Mondain's Legacy on the shopkeeper takes two seconds over it before the next.
      if (ml && giver.isPlayer) nextTurnIn.set(giver.serial, engine.now() + TURN_IN_SECONDS);
      use<{ awardFame(who: Being, offset: number): void }>('fame')?.awardFame(
        giver,
        fameOf(worth.points),
      );
      const mode = newer ? standing(giver).mode : undefined;
      engine.announce('bulkorder.completed', {
        ...engine.describe(giver),
        trade: o.trade,
        points: worth.points,
        // The gold it gave, by which City Loyalty's love for it is reckoned.
        gold: paid,
        ...(newer ? { banked: worth.banked, mode, large: o.set !== undefined } : {}),
      });
      // From Time of Legends: the points, banked or owed by the player's choice.
      if (newer) {
        const vendor = receiver;
        engine.later(0, () => {
          if (mode === 'automatic') {
            addBanked(giver, o.trade, worth.banked);
            engine.announce('bulk-orders.banked', {
              ...engine.describe(giver),
              trade: o.trade,
              points: worth.banked,
              banked: bankedFor(giver, o.trade),
            });
            return showRewards(giver, vendor, o.trade);
          }
          setOwed(giver, o.trade, worth.points, worth.banked);
          if (mode === 'enabled') askToBank(giver, vendor, o.trade, worth.points);
          else showRewards(giver, vendor, o.trade, worth.points);
        });
      }
      return true;
    });

    provide('bulk-orders', {
      orderFor,
      useDeed,
      hoursLeft,
      menu,
      orderOf: (deed: Thing) =>
        deed.kind === 'small bulk order' || deed.kind === 'large bulk order'
          ? orderOf(deed)
          : undefined,
      deedFor,
      cacheOf,
      setCache,
      status,
      clearScrutiny,
      trades,
      worthOf,
      isFull: full,
      standing,
      setStanding,
      rewardsOf: (trade: Trade) => SHOP[trade] ?? [],
      deedTooltip,
    } satisfies BulkOrders & Record<string, unknown>);
  },
  'Bulk order deeds: offered by vendors of eight trades (six of them from Time of Legends), filled with what they ask, handed in for rewards, and from Time of Legends for points banked or claimed.',
);
