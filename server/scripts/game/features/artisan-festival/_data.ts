import type { EraKey } from '@uojs/server/scripting';
import type { CityKey } from '../city-loyalty/_data.ts';

/**
 * What the Artisan Festival knows (index.ts runs it), from Time
 * of Legends' Publish 95 (17 November 2016; first held from 1 December 2016)
 * with Publish 98.2's changes (17 October 2017), and Endless Journey's of
 * Publishes 103, 107, 109 and 111: the loyalty cities it visits and where in
 * each its holiday tree stands, the tree's five stages and the points each
 * takes, the snow laid about it, and the rewards of each year, Virtue's and
 * Vice's.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

/** "City treasuries must have at least 1,000,000gp to kickoff the event" (Publish 98.2; Publish 103: "on the City Stone"). */
export const CITY_GOLD = 1_000_000;
/** Each city "hosts the festival for 3 days". */
export const FESTIVAL_DAYS = 3;
/** "The cooldown between cities was cut from 24 hours to 17 hours" (Publish 98.2): the gift bag's time, between one city and the next. */
export const CLAIM_HOURS = 17;
/** The points a city's orders must come to for the tree to grow past each of its first four stages. */
export const TREE_POINTS = [1000, 2500, 7500, 15000] as const;
/** The share of a city's entrants drawn for a gift, by the stage the tree reached; all of them at the fifth. */
export const WINNERS_SHARE: Readonly<Record<number, number>> = {
  1: 0.1,
  2: 0.1,
  3: 0.25,
  4: 0.5,
  5: 1,
};

/**
 * The cities in the loyalty cities' round, as the festival goes through them
 * backwards ("This year the festival will begin in Yew and loop backwards
 * through all loyalty cities", Publish 98.2): the town criers' words as it
 * comes there, where its tree stands on the cities' facet ("East Britain
 * Park", "The Gazebo" of New Magincia, "The Park" of Trinsic), and which of
 * the four layouts of snow its ground takes.
 */
export const FESTIVAL_CITIES: readonly {
  city: CityKey;
  cliloc: number;
  x: number;
  y: number;
  z: number;
  layout: 1 | 2 | 3 | 4;
}[] = [
  { city: 'yew', cliloc: 1157174, x: 550, y: 966, z: 0, layout: 1 },
  { city: 'vesper', cliloc: 1157173, x: 2982, y: 819, z: 0, layout: 1 },
  { city: 'trinsic', cliloc: 1157172, x: 1902, y: 2764, z: 0, layout: 2 },
  { city: 'skara brae', cliloc: 1157171, x: 625, y: 2231, z: 0, layout: 1 },
  { city: 'new magincia', cliloc: 1157170, x: 3721, y: 2066, z: 12, layout: 3 },
  { city: 'moonglow', cliloc: 1157169, x: 4437, y: 1062, z: 0, layout: 1 },
  { city: 'minoc', cliloc: 1157168, x: 2436, y: 492, z: 15, layout: 4 },
  { city: 'jhelom', cliloc: 1157167, x: 1454, y: 3991, z: 0, layout: 1 },
  { city: 'britain', cliloc: 1157175, x: 1628, y: 1639, z: 35, layout: 3 },
];

/** What the town criers cry as the festival comes to a city, in the client's own words of each (1157167 to 1157175). */
export const begunIn = (name: string): string =>
  `The Artisan Festival has begun in the City of ${name}!`;

/** The tree's look at each stage: a small tree (one of two), a larger, the Giant Holiday Tree, lit, and at the fifth with its star. */
export const TREE_LOOKS: Readonly<Record<number, readonly number[]>> = {
  1: [0x4c18, 0x4c19],
  2: [0x4c17],
  3: [0x9db7],
  4: [0x9db8],
  5: [0x9dbb],
};
/** The star on the tree's top at its fifth stage: its look, colour, and where it sits from the tree. */
export const STAR = { graphic: 0x9e97, hue: 1265, dx: 1, dy: 1, dz: 65 } as const;
/** The tree's place in each layout, from the spot the layout is laid about. */
export const TREE_OFFSET: Readonly<Record<number, readonly [number, number]>> = {
  1: [1, 0],
  2: [1, 1],
  3: [0, 0],
  4: [-1, 0],
};
/** Any of these four is the snow 6077 stands for. */
export const LOOSE_SNOW = [6077, 6078, 6079, 6080] as const;
/** The snow about the tree, by layout: each piece's look, and where it lies from the spot, and how high. */
export const SNOW: Readonly<
  Record<number, readonly (readonly [number, number, number, number])[]>
> = {
  1: [
    [6094, -2, 5, 0],
    [6094, 7, -3, 0],
    [6094, 6, 4, 0],
    [6094, 7, 2, 0],
    [6094, 5, 5, 0],
    [6094, -4, -1, 0],
    [6093, -3, -2, 0],
    [6093, -4, 2, 0],
    [6093, -2, 2, 0],
    [6093, -3, 3, 0],
    [6093, -2, 4, 0],
    [6093, -1, 5, 0],
    [6093, 0, 6, 0],
    [6093, 1, 6, 0],
    [6093, 2, 6, 0],
    [6093, 3, 5, 0],
    [6093, 4, 6, 0],
    [6093, 4, 5, 0],
    [6093, 5, 4, 0],
    [6093, 6, 3, 0],
    [6093, 6, 2, 0],
    [6093, 7, 1, 0],
    [6093, 7, 0, 0],
    [6093, 7, -1, 0],
    [6093, 7, -2, 0],
    [6093, 6, -3, 0],
    [6093, -4, -3, 0],
    [6093, -4, -2, 0],
    [6082, -2, 2, 0],
    [6077, 3, 4, 0],
    [6077, 2, 4, 0],
    [6077, 2, 3, 0],
    [6077, 1, 4, 0],
    [6077, 0, 4, 0],
    [6077, 0, 3, 0],
    [6077, 1, 3, 0],
    [6077, 3, 3, 0],
    [6077, 4, 3, 0],
    [6077, 4, 2, 0],
    [6077, 4, 1, 0],
    [6077, 5, 1, 0],
    [6077, 4, 0, 0],
    [6077, 5, 0, 0],
    [6077, 5, -1, 0],
    [6077, 5, -2, 0],
    [6077, 4, -3, 0],
    [6077, 3, -3, 0],
    [6077, 2, -3, 0],
    [6077, 1, -3, 0],
    [6077, 0, -3, 0],
    [6077, -1, -3, 0],
    [6077, -2, -3, 0],
    [6077, -1, 3, 0],
    [6090, -3, -3, 0],
    [6084, 5, -3, 0],
    [6086, 6, -3, 0],
    [6087, 6, 2, 0],
    [6092, 6, -2, 0],
    [6092, 6, -1, 0],
    [6092, 6, 0, 0],
    [6092, 6, 1, 0],
    [6081, 5, 2, 0],
    [6092, 5, 3, 0],
    [6087, 5, 4, 0],
    [6081, 4, 4, 0],
    [6087, 4, 5, 0],
    [6089, 3, 5, 0],
    [6090, -3, -2, 0],
    [6089, 2, 5, 0],
    [6089, 1, 5, 0],
    [6088, -1, 5, 0],
    [6082, -1, 4, 0],
    [6088, -2, 4, 0],
    [6090, -2, 3, 0],
    [6089, -3, 2, 0],
    [6088, -4, 2, 0],
    [6082, -4, 1, 0],
    [6083, -3, -1, 0],
    [6091, -4, -1, 0],
    [6089, 0, 5, 0],
    [6077, 0, 2, 0],
    [6077, -3, 0, 0],
    [6077, -4, 0, 0],
    [6077, 4, -1, 0],
    [6077, 4, -2, 0],
    [6077, 2, 2, 0],
    [6077, 1, 2, 0],
    [6077, -1, 2, 0],
    [6077, -2, -2, 0],
    [6077, -2, -1, 0],
    [6077, -2, 0, 0],
    [6077, -3, 1, 0],
    [6077, 3, 2, 0],
    [6077, -2, 1, 0],
    [6077, 3, 1, 0],
    [6077, 2, 1, 0],
    [6077, 1, 1, 0],
    [6077, 0, 1, 0],
    [6077, -1, 1, 0],
    [6077, 3, 0, 0],
    [6077, 3, -1, 0],
    [6077, 3, -2, 0],
    [6077, -1, -2, 0],
    [6077, -1, -1, 0],
    [6077, -1, 0, 0],
    [6077, 0, 0, 0],
    [6077, 2, 0, 0],
    [6077, 2, -2, 0],
    [6077, 1, -2, 0],
    [6077, 0, -2, 0],
    [6077, 2, -1, 0],
    [6077, 1, 0, 0],
    [6077, 0, -1, 0],
    [6077, 1, -1, 0],
    [6094, 5, -5, 0],
    [6094, 4, -5, 0],
    [6094, 2, -6, 0],
    [6093, 6, -4, 0],
    [6093, 5, -4, 0],
    [6093, 4, -5, 0],
    [6093, 3, -5, 0],
    [6093, 2, -5, 0],
    [6093, 1, -6, 0],
    [6093, 0, -6, 0],
    [6093, -1, -6, 0],
    [6093, -2, -6, 0],
    [6093, -3, -5, 0],
    [6093, -3, -4, 0],
    [6077, 1, -4, 0],
    [6077, 0, -4, 0],
    [6085, -3, -4, 0],
    [6083, -2, -4, 0],
    [6090, -2, -5, 0],
    [6085, -2, -6, 0],
    [6086, 0, -6, 0],
    [6091, -1, -6, 0],
    [6084, 0, -5, 0],
    [6091, 1, -5, 0],
    [6086, 2, -5, 0],
    [6084, 2, -4, 0],
    [6091, 3, -4, 0],
    [6091, 4, -4, 0],
    [6086, 5, -4, 0],
    [6077, -1, -5, 0],
    [6077, -1, -4, 0],
    [6094, -5, 3, 0],
    [6093, -5, -1, 0],
    [6093, -6, 0, 0],
    [6093, -5, 1, 0],
    [6085, -5, -1, 0],
    [6090, -5, 0, 0],
    [6088, -5, 1, 0],
  ],
  2: [
    [6093, 4, 5, 5],
    [6093, 4, 6, 5],
    [6093, 5, 5, 5],
    [6093, 6, 5, 5],
    [6093, 3, 5, 5],
    [6093, 5, 4, 5],
    [6093, 5, 3, 5],
    [6093, 4, 2, 5],
    [6093, 3, 1, 5],
    [6093, 4, 4, 5],
    [6093, 3, 4, 5],
    [6093, 4, 3, 5],
    [6093, 3, 0, 5],
    [6093, 3, 2, 5],
    [6093, -1, 5, 10],
    [6093, -2, 5, 10],
    [6093, -3, -5, 5],
    [6093, -2, -3, 5],
    [6093, -1, -4, 5],
    [6093, -2, -4, 5],
    [6093, -1, -1, 5],
    [6093, -3, 4, 10],
    [6093, -1, 3, 10],
    [6093, 2, 3, 5],
    [6093, -5, -4, 5],
    [6093, 0, 0, 5],
    [6093, -2, -1, 5],
    [6093, -3, -3, 5],
    [6093, -1, -5, 5],
    [6093, 0, -4, 5],
    [6093, -1, -3, 5],
    [6093, -4, -3, 5],
    [6093, -2, -4, 5],
    [6093, -2, 0, 5],
    [6093, -3, -2, 5],
    [6093, -1, 4, 10],
    [6093, -2, 3, 10],
    [6093, 2, 3, 5],
    [6093, 2, 2, 5],
    [6093, 1, 1, 5],
    [6093, 0, 2, 6],
    [6093, -1, 2, 9],
    [6093, 0, 4, 10],
    [6093, 2, 3, 5],
    [6093, 2, 3, 5],
    [6093, 2, 1, 5],
    [6093, 1, 2, 5],
    [6093, 2, 0, 5],
    [6093, 1, 0, 5],
    [6093, 0, 1, 5],
    [6093, -1, 0, 5],
    [6093, 0, -1, 5],
    [6093, -1, -2, 5],
    [6093, -2, -2, 5],
  ],
  3: [
    [6093, 3, 2, 0],
    [6093, 2, 3, 0],
    [6093, 1, 3, 0],
    [6093, 0, 3, 0],
    [6093, 0, -3, 0],
    [6093, 1, -3, 0],
    [6093, 2, -3, 0],
    [6093, 3, -2, 0],
    [6093, 3, -1, 0],
    [6093, 3, 0, 0],
    [6093, 3, 1, 0],
    [6077, 1, 2, 0],
    [6077, 0, 2, 0],
    [6077, 0, 1, 0],
    [6077, 0, 0, 0],
    [6077, 1, 0, 0],
    [6077, 1, 1, 0],
    [6077, 2, 1, 0],
    [6077, 2, 0, 0],
    [6077, 2, -1, 0],
    [6077, 1, -1, 0],
    [6077, 0, -1, 0],
    [6077, 1, -2, 0],
    [6077, 0, -2, 0],
    [6086, 2, -3, 0],
    [6087, 2, 3, 0],
    [6089, 1, 3, 0],
    [6089, 0, 3, 0],
    [6091, 0, -3, 0],
    [6091, 1, -3, 0],
    [6081, 2, 2, 0],
    [6087, 3, 2, 0],
    [6086, 3, -2, 0],
    [6084, 2, -2, 0],
    [6092, 3, 1, 0],
    [6092, 3, 0, 0],
    [6092, 3, -1, 0],
    [6093, -1, 3, 0],
    [6093, -2, 3, 0],
    [6093, -3, 2, 0],
    [6093, -3, -1, 0],
    [6093, -3, 1, 0],
    [6093, -3, 0, 0],
    [6093, -3, -2, 0],
    [6093, -2, -3, 0],
    [6093, -1, -3, 0],
    [6077, -1, 2, 0],
    [6077, -1, 1, 0],
    [6077, -1, 0, 0],
    [6077, -1, -1, 0],
    [6077, -1, -2, 0],
    [6077, -2, 1, 0],
    [6077, -2, 0, 0],
    [6077, -2, -1, 0],
    [6088, -2, 3, 0],
    [6088, -3, 2, 0],
    [6085, -2, -3, 0],
    [6085, -3, -2, 0],
    [6089, -1, 3, 0],
    [6082, -2, 2, 0],
    [6090, -3, 1, 0],
    [6090, -3, 0, 0],
    [6090, -3, -1, 0],
    [6083, -2, -2, 0],
    [6091, -1, -3, 0],
  ],
  4: [
    [6093, -2, -4, 0],
    [6093, -3, -3, 0],
    [6093, -3, -2, 0],
    [6093, -4, -1, 0],
    [6093, -4, 0, 0],
    [6093, -4, 1, 0],
    [6093, -3, 2, 0],
    [6093, -3, 3, 0],
    [6093, -2, 3, 0],
    [6093, -1, 3, 0],
    [6093, 0, 4, 0],
    [6093, 1, 4, 0],
    [6093, 2, 4, 0],
    [6093, 3, 3, 0],
    [6093, 4, 2, 0],
    [6093, 3, 1, 0],
    [6093, 3, 0, 0],
    [6093, 2, 0, 0],
    [6093, 2, -1, 0],
    [6093, 1, -2, 0],
    [6093, 1, -3, 0],
    [6093, 1, -4, 0],
    [6093, 0, -4, 0],
    [6093, -1, -4, 0],
    [6077, 0, 2, 0],
    [6077, 0, 1, 0],
    [6077, -1, 1, 0],
    [6077, -1, 2, 0],
    [6077, -2, 2, 0],
    [6077, -2, 1, 0],
    [6077, 1, 3, 0],
    [6077, 1, 2, 0],
    [6077, 2, 2, 0],
    [6077, 2, 1, 0],
    [6077, 1, 1, 0],
    [6077, 1, 0, 0],
    [6077, -2, 0, 0],
    [6077, -1, 0, 0],
    [6077, 0, 0, 0],
    [6077, 0, -1, 0],
    [6077, -1, -1, 0],
    [6077, -2, -1, 0],
    [6077, 0, -2, 0],
    [6077, -1, -2, 0],
    [6077, -2, -2, 0],
    [6077, 0, -3, 0],
    [6077, -1, -3, 0],
    [6077, -2, -3, 0],
    [6077, -3, 0, 0],
    [6088, 0, 4, 0],
    [6089, 1, 4, 0],
    [6082, 0, 3, 0],
    [6089, -1, 3, 0],
    [6089, -2, 3, 0],
    [6088, -3, 3, 0],
    [6087, 2, 4, 0],
    [6081, 2, 3, 0],
    [6087, 3, 3, 0],
    [6091, 0, -4, 0],
    [6092, 3, 2, 0],
    [6092, 3, 1, 0],
    [6086, 3, 0, 0],
    [6084, 2, 0, 0],
    [6086, 2, -1, 0],
    [6084, 1, -1, 0],
    [6090, -3, 2, 0],
    [6082, -3, 1, 0],
    [6088, -4, 1, 0],
    [6090, -4, 0, 0],
    [6085, -4, -1, 0],
    [6083, -3, -1, 0],
    [6090, -3, -2, 0],
    [6090, -3, -3, 0],
    [6092, 1, -2, 0],
    [6092, 1, -3, 0],
    [6086, 1, -4, 0],
    [6085, -3, -4, 0],
    [6091, -1, -4, 0],
    [6091, -2, -4, 0],
  ],
};
/** The presents laid under the tree when Santa has delivered: so many, of these looks, in any colour from 1 to 500, within five tiles. */
export const PRESENTS = {
  count: 30,
  looks: [0x46a2, 0x46a3, 0x46a4, 0x46a5, 0x46a6, 0x46a7],
  range: 5,
} as const;

/** The kinds of reward. */
export type RewardType =
  'lantern' | 'pillow' | 'painting' | 'sculpture' | 'stained glass window' | 'blanket';
/** What each kind is called by the client's words, its kind of item, and the expansion it came with. */
export const REWARD_TYPES: Readonly<
  Record<RewardType, { cliloc: number; kind: string; since: EraKey }>
> = {
  lantern: { cliloc: 1125100, kind: 'artisan festival lantern', since: 'tol' },
  pillow: { cliloc: 1125137, kind: 'artisan festival pillow', since: 'tol' },
  painting: { cliloc: 1125147, kind: 'artisan festival painting', since: 'tol' },
  sculpture: { cliloc: 1125080, kind: 'artisan festival sculpture', since: 'tol' },
  'stained glass window': {
    cliloc: 1126510,
    kind: 'artisan festival stained glass window',
    since: 'ej',
  },
  blanket: { cliloc: 1126478, kind: 'artisan festival blanket', since: 'ej' },
};

/**
 * A reward's design: its type, the year it came, Virtue's (karma not below
 * nought) or Vice's, and its looks: the ways it may be turned, each way
 * [unlit, lit] for a lantern, [still, moving] for a sculpture, [folded,
 * unfolded] for a blanket, and for the rest its two ways.
 */
export interface RewardDesign {
  type: RewardType;
  year: number;
  virtue: boolean;
  looks: readonly (readonly [number, number])[];
}

/** The year each design came, and the expansion and publish that brought it: 2016's and 2017's Time of Legends', from 2018 Endless Journey's. */
export const YEARS: Readonly<Record<number, { since: EraKey; publish: string }>> = {
  2016: { since: 'tol', publish: 'Publish 95' },
  2017: { since: 'tol', publish: 'Publish 98.2' },
  2018: { since: 'ej', publish: 'Publish 103' },
  2019: { since: 'ej', publish: 'Publish 107' },
  2020: { since: 'ej', publish: 'Publish 109' },
  2021: { since: 'ej', publish: 'Publish 111' },
};

type Pair = readonly [number, number];
/** Lanterns of two ways, each [unlit, lit]. */
const lanterns = (year: number, virtue: boolean, ...each: [Pair, Pair][]): RewardDesign[] =>
  each.map((looks) => ({ type: 'lantern', year, virtue, looks }));
/** A lantern of 2018 or 2019, of eight looks from its first: unlit and lit one way, and four on unlit and lit the other. */
const lantern8 = (year: number, virtue: boolean, first: number): RewardDesign => ({
  type: 'lantern',
  year,
  virtue,
  looks: [
    [first, first + 1],
    [first + 4, first + 5],
  ],
});
/** Rewards of one look pair each: a pillow's, painting's or window's two ways, a sculpture's still and moving, a blanket's folded and unfolded. */
const paired = (type: RewardType, year: number, virtue: boolean, ...each: Pair[]): RewardDesign[] =>
  each.map((pair) => ({ type, year, virtue, looks: [pair] }));

/**
 * Every design, by year, each year two of Virtue's and two of Vice's of each
 * type. The lanterns of 2016 and 2017 are of four looks each; those of 2018
 * (0xA222 on) and 2019 (0xA469 on) of eight. The windows and blankets are
 * 2020's (Publish 109) and 2021's (Publish 111).
 */
export const DESIGNS: readonly RewardDesign[] = [
  // 2016 (Publish 95).
  ...lanterns(
    2016,
    true,
    [
      [0x9de5, 0x9dfe],
      [0x9e0a, 0x9e0e],
    ],
    [
      [0x9de7, 0x9e01],
      [0x9e0c, 0x9e11],
    ],
  ),
  ...lanterns(
    2016,
    false,
    [
      [0x9de6, 0x9e04],
      [0x9e0b, 0x9e14],
    ],
    [
      [0x9de8, 0x9e07],
      [0x9e0d, 0x9e17],
    ],
  ),
  ...paired('pillow', 2016, true, [0x9e1d, 0x9e1e], [0x9e1f, 0x9e20]),
  ...paired('pillow', 2016, false, [0x9e21, 0x9e22], [0x9e23, 0x9e24]),
  ...paired('painting', 2016, true, [0x9e31, 0x9e32], [0x9e33, 0x9e34]),
  ...paired('painting', 2016, false, [0x9e2d, 0x9e2e], [0x9e2f, 0x9e30]),
  ...paired('sculpture', 2016, true, [0x9e80, 0x9dee], [0x9e82, 0x9df6]),
  ...paired('sculpture', 2016, false, [0x9e81, 0x9df2], [0x9e83, 0x9dfa]),
  // 2017 (Publish 98.2).
  ...lanterns(
    2017,
    true,
    [
      [0xa084, 0xa085],
      [0xa088, 0xa089],
    ],
    [
      [0xa08c, 0xa08d],
      [0xa090, 0xa091],
    ],
  ),
  ...lanterns(
    2017,
    false,
    [
      [0xa074, 0xa075],
      [0xa078, 0xa079],
    ],
    [
      [0xa07c, 0xa07d],
      [0xa080, 0xa081],
    ],
  ),
  ...paired('pillow', 2017, true, [0xa09e, 0xa09d], [0xa0a0, 0xa09f]),
  ...paired('pillow', 2017, false, [0xa099, 0xa09a], [0xa09b, 0xa09c]),
  ...paired('painting', 2017, true, [0xa0a4, 0xa0a3], [0xa0a8, 0xa0a7]),
  ...paired('painting', 2017, false, [0xa0a6, 0xa0a5], [0xa0aa, 0xa0a9]),
  ...paired('sculpture', 2017, true, [0xa065, 0xa066], [0xa06f, 0xa070]),
  ...paired('sculpture', 2017, false, [0xa060, 0xa061], [0xa06a, 0xa06b]),
  // 2018 (Publish 103: "New lanterns, pillows, paintings, and sculptures have been added").
  lantern8(2018, false, 0xa222),
  lantern8(2018, true, 0xa22a),
  lantern8(2018, false, 0xa232),
  lantern8(2018, true, 0xa23a),
  ...paired('pillow', 2018, true, [0xa24a, 0xa24b], [0xa24c, 0xa24d]),
  ...paired('pillow', 2018, false, [0xa24e, 0xa24f], [0xa250, 0xa251]),
  ...paired('painting', 2018, true, [0xa246, 0xa247], [0xa248, 0xa249]),
  ...paired('painting', 2018, false, [0xa242, 0xa243], [0xa244, 0xa245]),
  ...paired('sculpture', 2018, true, [0xa252, 0xa253], [0xa257, 0xa258]),
  ...paired('sculpture', 2018, false, [0xa25c, 0xa25d], [0xa261, 0xa262]),
  // 2019 (Publish 107: "A fresh batch of Vice and Virtue themed rewards ... to complete the full set").
  lantern8(2019, false, 0xa469),
  lantern8(2019, true, 0xa471),
  lantern8(2019, false, 0xa479),
  lantern8(2019, true, 0xa481),
  ...paired('pillow', 2019, true, [0xa491, 0xa492], [0xa493, 0xa494]),
  ...paired('pillow', 2019, false, [0xa495, 0xa496], [0xa497, 0xa498]),
  ...paired('painting', 2019, true, [0xa48b, 0xa48c], [0xa48d, 0xa48e]),
  ...paired('painting', 2019, false, [0xa489, 0xa48a], [0xa48f, 0xa490]),
  ...paired('sculpture', 2019, true, [0xa499, 0xa49a], [0xa49e, 0xa49f]),
  ...paired('sculpture', 2019, false, [0xa4a3, 0xa4a4], [0xa4a8, 0xa4a9]),
  // 2020 (Publish 109: "stained glass windows and a blanket").
  ...paired('stained glass window', 2020, true, [0xa5fa, 0xa5fb], [0xa5fc, 0xa5fd]),
  ...paired('stained glass window', 2020, false, [0xa5f6, 0xa5f7], [0xa5f8, 0xa5f9]),
  ...paired('blanket', 2020, true, [0xa5f2, 0xa5f3], [0xa5f4, 0xa5f5]),
  ...paired('blanket', 2020, false, [0xa5ee, 0xa5ef], [0xa5f0, 0xa5f1]),
  // 2021 (Publish 111: "A new batch of Virtue & Vice themed rewards").
  ...paired('stained glass window', 2021, true, [0xa7bf, 0xa7c0], [0xa7c1, 0xa7c2]),
  ...paired('stained glass window', 2021, false, [0xa7bb, 0xa7bc], [0xa7bd, 0xa7be]),
  ...paired('blanket', 2021, true, [0xa7b7, 0xa7b8], [0xa7b9, 0xa7ba]),
  ...paired('blanket', 2021, false, [0xa7b3, 0xa7b4], [0xa7b5, 0xa7b6]),
];

/** Every look a type's rewards may have. */
export const looksOf = (type: RewardType): number[] =>
  DESIGNS.filter((one) => one.type === type).flatMap((one) => one.looks.flat());

/** The design a look is of, which of its ways it is, and its state in that way (0 or 1). */
export function designOf(
  graphic: number,
): { design: RewardDesign; way: number; state: number } | undefined {
  for (const design of DESIGNS)
    for (let way = 0; way < design.looks.length; way++) {
      const state = design.looks[way]!.indexOf(graphic);
      if (state >= 0) return { design, way, state };
    }
  return undefined;
}

/**
 * The designs a gift may be of, and how likely each: those of the world's
 * era, Virtue's for karma of nought or more and Vice's below it. From
 * Endless Journey (Publish 109: "Rewards are weighted so newer rewards are
 * more likely than legacy ones") a design is the likelier the newer its
 * year, one share for 2016's and one more for each year after; before it,
 * all alike.
 */
export function rewardPool(
  ofEra: (era: EraKey) => boolean,
  karma: number,
): { design: RewardDesign; weight: number }[] {
  const virtue = karma >= 0;
  const weighted = ofEra('ej');
  return DESIGNS.filter(
    (one) =>
      one.virtue === virtue && ofEra(YEARS[one.year]!.since) && ofEra(REWARD_TYPES[one.type].since),
  ).map((design) => ({ design, weight: weighted ? design.year - 2015 : 1 }));
}

/** One of a pool, by a roll from 0 up to 1, each as likely as its weight. */
export function pickWeighted<T>(
  pool: readonly { weight: number; design: T }[],
  roll: number,
): T | undefined {
  const total = pool.reduce((sum, one) => sum + one.weight, 0);
  let left = roll * total;
  for (const one of pool) if ((left -= one.weight) < 0) return one.design;
  return pool.at(-1)?.design;
}

/**
 * The raffle at the end of a city's festival: so many winners drawn from the
 * entrants, each draw weighted by the points they gave, none twice. At the
 * tree's fifth stage everyone who gave is a winner.
 */
export function drawWinners(
  points: Readonly<Record<string, number>>,
  treeStage: number,
  roll: () => number,
): number[] {
  const entrants = Object.entries(points).filter(([, p]) => p > 0);
  if (entrants.length === 0) return [];
  if (treeStage >= 5) return entrants.map(([serial]) => Number(serial));
  const count = Math.max(1, Math.trunc(entrants.length * (WINNERS_SHARE[treeStage] ?? 0.1)));
  const left = [...entrants];
  const won: number[] = [];
  while (won.length < count && left.length > 0) {
    const total = left.reduce((sum, [, p]) => sum + p, 0);
    let at = roll() * total;
    let i = left.findIndex(([, p]) => (at -= p) < 0);
    if (i < 0) i = left.length - 1;
    won.push(Number(left[i]![0]));
    left.splice(i, 1);
  }
  return won;
}

/** How near the tree is to growing, as the elf says it from Endless Journey (Publish 107), by the share of the points it needs. */
export function progressLine(share: number): number {
  if (share < 0.25) return 1159273; // There is quite a ways to go before the tree will grow!
  if (share < 0.5) return 1159277; // The tree is about a quarter of the way before it will grow!
  if (share < 0.75) return 1159276; // The tree is about half way before it will grow!
  if (share < 0.9) return 1159275; // The tree is about a three-quarters of the way before it will grow!
  return 1159274; // The tree is very close to being ready to grow!
}
