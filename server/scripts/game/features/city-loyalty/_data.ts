/**
 * The cities of City Loyalty (High Seas, Publish 74 on), and the numbers
 * the system runs by. Not a script itself (it begins with an underscore):
 * index.ts and city-trades.ts read it.
 */

/** The nine loyalty cities, in the client's order for them (their titles' numbers count from it). */
export const CITY_KEYS = [
  'moonglow',
  'britain',
  'jhelom',
  'yew',
  'minoc',
  'trinsic',
  'skara brae',
  'new magincia',
  'vesper',
] as const;
export type CityKey = (typeof CITY_KEYS)[number];

type Spot3 = readonly [x: number, y: number, z: number];

export interface LoyaltyCity {
  key: CityKey;
  /** As the game names it. */
  name: string;
  /** The town's region, as the content folder's regions name it. */
  region: string;
  /** The client's words for the city (the loyalty window's), and for its name elsewhere (the stone's). */
  cliloc: number;
  nameCliloc: number;
  /** Where its stone, Minister of Trade, herald, guard captain and bulletin board stand. */
  stone: Spot3;
  minister: Spot3;
  herald: Spot3;
  captain: Spot3;
  board: Spot3;
  /** Its banner: the deed's words and the banner's graphic facing south (east is nine on). */
  banner: { cliloc: number; south: number };
}

export const CITIES: readonly LoyaltyCity[] = [
  {
    key: 'moonglow',
    name: 'Moonglow',
    region: 'Moonglow',
    cliloc: 1114143,
    nameCliloc: 1011344,
    stone: [4480, 1173, 0],
    minister: [4416, 1044, -2],
    herald: [4480, 1172, 0],
    captain: [4551, 1051, 0],
    board: [4478, 1170, 0],
    banner: { cliloc: 1098171, south: 0x4b63 },
  },
  {
    key: 'britain',
    name: 'Britain',
    region: 'Britain',
    cliloc: 1114148,
    nameCliloc: 1011028,
    stone: [1445, 1694, 0],
    minister: [1436, 1760, -2],
    herald: [1446, 1694, 0],
    captain: [1417, 1715, 20],
    board: [1481, 1718, 0],
    banner: { cliloc: 1098172, south: 0x4b64 },
  },
  {
    key: 'jhelom',
    name: 'Jhelom',
    region: 'Jhelom',
    cliloc: 1114146,
    nameCliloc: 1011343,
    stone: [1336, 3769, 0],
    minister: [1377, 3879, 0],
    herald: [1336, 3770, 0],
    captain: [1379, 3797, 0],
    board: [1333, 3776, 0],
    banner: { cliloc: 1098173, south: 0x4b65 },
  },
  {
    key: 'yew',
    name: 'Yew',
    region: 'Yew',
    cliloc: 1114138,
    nameCliloc: 1011032,
    stone: [632, 863, 0],
    minister: [621, 1043, 0],
    herald: [631, 863, 0],
    captain: [385, 914, 0],
    board: [626, 863, 0],
    banner: { cliloc: 1098174, south: 0x4b66 },
  },
  {
    key: 'minoc',
    name: 'Minoc',
    region: 'Minoc',
    cliloc: 1114139,
    nameCliloc: 1011031,
    stone: [2514, 558, 0],
    minister: [2499, 398, 15],
    herald: [2514, 559, 0],
    captain: [2424, 533, 0],
    board: [2522, 558, 0],
    banner: { cliloc: 1098175, south: 0x4b67 },
  },
  {
    key: 'trinsic',
    name: 'Trinsic',
    region: 'Trinsic',
    cliloc: 1114142,
    nameCliloc: 1011029,
    stone: [1907, 2682, 0],
    minister: [2061, 2855, -2],
    herald: [1907, 2683, 0],
    captain: [1851, 2772, 0],
    board: [1907, 2679, 0],
    banner: { cliloc: 1098170, south: 0x4b62 },
  },
  {
    key: 'skara brae',
    name: 'Skara Brae',
    region: 'Skara Brae',
    cliloc: 1114145,
    nameCliloc: 1011347,
    stone: [587, 2153, 0],
    minister: [645, 2228, -2],
    herald: [586, 2153, 0],
    captain: [571, 2210, 0],
    board: [580, 2155, 0],
    banner: { cliloc: 1098178, south: 0x4b6a },
  },
  {
    key: 'new magincia',
    name: 'Magincia',
    region: 'Magincia',
    cliloc: 1114141,
    nameCliloc: 1011345,
    stone: [3795, 2247, 20],
    minister: [3677, 2254, 20],
    herald: [3796, 2247, 20],
    captain: [3680, 2269, 26],
    board: [3795, 2259, 20],
    banner: { cliloc: 1098177, south: 0x4b69 },
  },
  {
    key: 'vesper',
    name: 'Vesper',
    region: 'Vesper',
    cliloc: 1114140,
    nameCliloc: 1011030,
    stone: [2891, 683, 0],
    minister: [3004, 834, 0],
    herald: [2891, 682, 0],
    captain: [3004, 822, 0],
    board: [2899, 685, 0],
    banner: { cliloc: 1098176, south: 0x4b68 },
  },
];

export const cityOf = (key: string | undefined): LoyaltyCity | undefined =>
  CITIES.find((one) => one.key === key?.toLowerCase());
export const cityIndex = (key: CityKey): number => CITY_KEYS.indexOf(key);

/**
 * The ratings, lowest first: the hated ones, Unknown, the neutral ones (a
 * mixed name), the loved ones. Their order is what "at least" means: a
 * Doubted citizen is above Unknown and below Commended.
 */
export const RATINGS = [
  { rating: 'Abhorred', cliloc: 1152139 },
  { rating: 'Vilified', cliloc: 1152138 },
  { rating: 'Shunned', cliloc: 1152137 },
  { rating: 'Scorned', cliloc: 1152136 },
  { rating: 'Reviled', cliloc: 1152130 },
  { rating: 'Despised', cliloc: 1152129 },
  { rating: 'Loathed', cliloc: 1152128 },
  { rating: 'Detested', cliloc: 1152123 },
  { rating: 'Disliked', cliloc: 1152122 },
  { rating: 'Disfavored', cliloc: 1152118 },
  { rating: 'Unknown', cliloc: 1152115 },
  { rating: 'Doubted', cliloc: 1152117 },
  { rating: 'Distrusted', cliloc: 1152121 },
  { rating: 'Disgraced', cliloc: 1152127 },
  { rating: 'Denigrated', cliloc: 1152135 },
  { rating: 'Commended', cliloc: 1152116 },
  { rating: 'Esteemed', cliloc: 1152120 },
  { rating: 'Respected', cliloc: 1152119 },
  { rating: 'Honored', cliloc: 1152126 },
  { rating: 'Admired', cliloc: 1152125 },
  { rating: 'Adored', cliloc: 1152124 },
  { rating: 'Lauded', cliloc: 1152134 },
  { rating: 'Exalted', cliloc: 1152133 },
  { rating: 'Revered', cliloc: 1152132 },
  { rating: 'Venerated', cliloc: 1152131 },
] as const;
export type Rating = (typeof RATINGS)[number]['rating'];
export const rank = (rating: Rating): number => RATINGS.findIndex((one) => one.rating === rating);

/** Love or hate needed for each rating of their side, lowest first (the four tiers). */
const LOVE_STEPS: readonly (readonly [number, Rating])[] = [
  [250, 'Commended'],
  [500, 'Esteemed'],
  [1000, 'Respected'],
  [5000, 'Honored'],
  [10000, 'Admired'],
  [25000, 'Adored'],
  [100000, 'Lauded'],
  [250000, 'Exalted'],
  [500000, 'Revered'],
  [1000000, 'Venerated'],
];
const HATE_STEPS: readonly (readonly [number, Rating])[] = [
  [250, 'Disfavored'],
  [500, 'Disliked'],
  [1000, 'Detested'],
  [5000, 'Loathed'],
  [10000, 'Despised'],
  [25000, 'Reviled'],
  [100000, 'Scorned'],
  [250000, 'Shunned'],
  [500000, 'Vilified'],
  [1000000, 'Abhorred'],
];
const NEUTRAL_STEPS: readonly (readonly [number, Rating])[] = [
  [250, 'Doubted'],
  [1000, 'Distrusted'],
  [25000, 'Disgraced'],
  [1000000, 'Denigrated'],
];
const stepOf = (points: number, steps: readonly (readonly [number, Rating])[]): Rating =>
  steps.reduce<Rating>((got, [least, rating]) => (points >= least ? rating : got), 'Unknown');

export interface Standing {
  love: number;
  hate: number;
  neutrality: number;
}

/** A standing's rating: whichever of hate, neutrality and love is the most, by its own steps; Unknown below the first of them. */
export function ratingOf({ love, hate, neutrality }: Standing): Rating {
  if (hate > 0 && hate > love && hate > neutrality) return stepOf(hate, HATE_STEPS);
  if (neutrality > 0 && neutrality > love && neutrality > hate)
    return stepOf(neutrality, NEUTRAL_STEPS);
  if (love > 0) return stepOf(love, LOVE_STEPS);
  return 'Unknown';
}

/** The titles a citizen may hold, with the donation each asks and the least rating; their words count from 1152739 by city and sex. */
export const TITLES = [
  { title: 'citizen', cost: 0, least: 'Unknown' },
  { title: 'knight', cost: 10_000, least: 'Commended' },
  { title: 'baronet', cost: 100_000, least: 'Esteemed' },
  { title: 'baron', cost: 1_000_000, least: 'Respected' },
  { title: 'viscount', cost: 2_000_000, least: 'Admired' },
  { title: 'earl', cost: 5_000_000, least: 'Adored' },
  { title: 'marquis', cost: 10_000_000, least: 'Revered' },
  { title: 'duke', cost: 50_000_000, least: 'Venerated' },
] as const satisfies readonly { title: string; cost: number; least: Rating }[];
export type TitleKey = (typeof TITLES)[number]['title'];

/** A title's words: "Citizen of Moonglow", "Baroness of Trinsic". */
export const titleCliloc = (city: CityKey, title: TitleKey, female: boolean): number =>
  1152739 +
  cityIndex(city) * 16 +
  TITLES.findIndex((one) => one.title === title) * 2 +
  (female ? 1 : 0);

/**
 * The trade deals a governor may make with the guilds of Britannia
 * (Publish 81): each by its name's words, its description's (what the buff
 * icon says), and what it gives a citizen using it.
 */
export const TRADE_DEALS = [
  { deal: 'guild of arcane arts', cliloc: 1154032, about: 1154044, gives: { spellDamage: 5 } },
  { deal: 'society of clothiers', cliloc: 1154033, about: 1154045, gives: { resists: 1 } },
  { deal: 'bardic collegium', cliloc: 1154034, about: 1154046, gives: { castSpeed: 1 } },
  { deal: 'order of engineers', cliloc: 1154036, about: 1154048, gives: { dexBonus: 3 } },
  { deal: 'guild of healers', cliloc: 1154037, about: 1154049, gives: { bandages: 5 } },
  { deal: 'maritime guild', cliloc: 1154038, about: 1154050, gives: { regenHits: 2 } },
  { deal: "merchants' association", cliloc: 1154039, about: 1154051, gives: { regenMana: 2 } },
  { deal: 'mining cooperative', cliloc: 1154040, about: 1154052, gives: { strBonus: 3 } },
  { deal: 'league of rangers', cliloc: 1154041, about: 1154053, gives: { intBonus: 3 } },
  { deal: 'guild of assassins', cliloc: 1154042, about: 1154054, gives: { swingSpeed: 5 } },
  { deal: "warriors' guild", cliloc: 1154043, about: 1154055, gives: { hitChance: 5 } },
] as const;
export type TradeDealKey = (typeof TRADE_DEALS)[number]['deal'];
export const dealOf = (key: string | undefined) => TRADE_DEALS.find((one) => one.deal === key);

/** What the system costs and how long things take. */
export const NUMBERS = {
  /** Days one who renounced waits before declaring again. */
  joinWaitDays: 7,
  /** Gold for a city banner, and the days before the same captain sells another to the same citizen. */
  bannerCost: 250_000,
  bannerWaitDays: 7,
  /** Opening a trade deal from the treasury; days before it may be changed; hours a citizen's use of it lasts. */
  dealCost: 2_000_000,
  dealWaitDays: 7,
  dealHours: 24,
  /** Ballot boxes a governor may place. */
  ballotBoxes: 10,
  /** Hours a herald's announcement is cried, and minutes between its cries. */
  announcementHours: 48,
  announcementMinutes: 3,
  /** An election: days of nominations, then of voting; hours a nominee has to be endorsed; days a governor-elect has to accept. */
  nominationDays: 7,
  votingDays: 7,
  endorseHours: 24,
  acceptDays: 7,
  /** Love is kept through absences shorter than this. */
  keepLoveHours: 40,
  /** What fades each day: a part of neutrality, of hate, and of love when away longer than the above. */
  fades: { neutrality: 50, love: 75, hate: 100 },
  /** Gold given to the city for a point of love. */
  goldPerLove: 250,
} as const;

/** A raider prisoner's worth to the city whose captain takes them. */
export const ARREST_LOVE = 1000;
