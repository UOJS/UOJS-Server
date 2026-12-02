/**
 * What the Huntmaster's Challenge knows, from High Seas' Publish 88 (19
 * November 2014): the nine beasts of its first list, how each is measured and
 * between what bounds, the trophies made of them, the Ranger's Guild's
 * display in Skara Brae, the rewards, and how a place is named on a permit.
 *
 * Time of Legends' beasts join it, each from its publish: Publish 91 (17
 * November 2015: "Myrmidex Larvae, Najasaurus, Anchisaur, Allosaurus,
 * Dimetrosaur, Saurosaurus"), Publish 95 (17 November 2016: "the Tiger &
 * Myrmidex Drone") and Publish 98 (15 August 2017: "Triceratops & Lion", and
 * tigers' trophies "matching the animals color"). The myrmidex larvae's and
 * najasaurus's trophies are of two pieces.
 *
 * Endless Journey's join it the same way: Publish 102 (16 October 2018: "The
 * Huntmaster's Challenge has been updated with new trophies & new rewards!":
 * the raptor, sea serpent and scorpion), Publish 109 (21 July 2020: "Giant Toad
 * and Platinum Drake"; a crimson drake is no platinum one) and Publish 111 (22
 * September 2021: "Gorilla and Kraken"). Their trophies are the client's own
 * (the giant toad's, the "platinum dragon trophy", the gorilla's and the
 * kraken's, words 1126498 to 1126501 and 1126945 to 1126947), the higher of
 * each pair facing south as every trophy since Publish 98's does; the sea
 * serpent's and the kraken's are one look both ways. No source gives the
 * bounds of Publish 109's and 111's four, nor where the guild shows any of
 * Endless Journey's seven: theirs are chosen to sit with their kin (a toad by
 * the turkey, a drake by the raptor, a gorilla by the bear, a kraken by the
 * walrus), and the guild shows none of them. The rewards each publish added
 * are the later rows of `REWARDS`.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

import type { EraKey } from '@uojs/server/scripting';
import { partsOf } from '../../schedule/_calendar.ts';

export type MeasuredBy = 'weight' | 'length' | 'wingspan';

export interface HuntSpecies {
  /** Its key, as a permit keeps it. */
  key: string;
  /** The creatures' kinds that are of it (as kinds are kept, without spaces). */
  kinds: readonly string[];
  /** The expansion that brought it, and the publish. */
  since: EraKey;
  publish: string;
  /** Its name in the client's words, and the trophy's. */
  cliloc: number;
  trophyCliloc: number;
  /** The trophy's look facing south; facing east is one on, or `east`. */
  south: number;
  east?: number;
  /** A trophy of two pieces: its second, beside the first (north of it facing south, east of it facing east). */
  second?: { south: number; east: number };
  /** Its trophies by the beast's colour, by creature kind (Publish 98's tigers): each one's looks and words. */
  colours?: Readonly<Record<string, { south: number; east: number; trophyCliloc: number }>>;
  min: number;
  max: number;
  measuredBy: MeasuredBy;
  /** Where its display trophy stands in the Ranger's Guild; none for one the guild shows nowhere known. */
  display?: { x: number; y: number; z: number };
}

const HS = { since: 'hs' as const, publish: 'Publish 88' };

export const SPECIES: readonly HuntSpecies[] = [
  {
    key: 'grizzlybear',
    kinds: ['grizzlybear'],
    ...HS,
    cliloc: 1015242,
    trophyCliloc: 1123486,
    south: 0x9a26,
    min: 400,
    max: 790,
    measuredBy: 'weight',
    display: { x: 748, y: 2137, z: 6 },
  },
  {
    key: 'greywolf',
    kinds: ['greywolf'],
    ...HS,
    cliloc: 1029681,
    trophyCliloc: 1123488,
    south: 0x9a28,
    min: 50,
    max: 99,
    measuredBy: 'weight',
    display: { x: 751, y: 2137, z: 6 },
  },
  {
    key: 'cougar',
    kinds: ['cougar'],
    ...HS,
    cliloc: 1029603,
    trophyCliloc: 1123490,
    south: 0x9a2a,
    min: 100,
    max: 220,
    measuredBy: 'weight',
    display: { x: 753, y: 2137, z: 6 },
  },
  {
    key: 'turkey',
    kinds: ['turkey'],
    ...HS,
    cliloc: 1155714,
    trophyCliloc: 1123492,
    south: 0x9a2c,
    min: 10,
    max: 24,
    measuredBy: 'weight',
    display: { x: 756, y: 2137, z: 6 },
  },
  {
    key: 'bull',
    kinds: ['bull'],
    ...HS,
    cliloc: 1072495,
    trophyCliloc: 1123494,
    south: 0x9a2e,
    min: 1100,
    max: 2200,
    measuredBy: 'weight',
    display: { x: 748, y: 2136, z: 2 },
  },
  {
    key: 'boar',
    kinds: ['boar'],
    ...HS,
    cliloc: 1155715,
    trophyCliloc: 1123496,
    south: 0x9a30,
    min: 100,
    max: 400,
    measuredBy: 'weight',
    display: { x: 750, y: 2136, z: 2 },
  },
  {
    key: 'walrus',
    kinds: ['walrus'],
    ...HS,
    cliloc: 1155716,
    trophyCliloc: 1123498,
    south: 0x9a32,
    min: 1200,
    max: 3700,
    measuredBy: 'weight',
    display: { x: 752, y: 2136, z: 2 },
  },
  {
    key: 'alligator',
    kinds: ['alligator'],
    ...HS,
    cliloc: 1155717,
    trophyCliloc: 1123500,
    south: 0x9a34,
    min: 15,
    max: 30,
    measuredBy: 'length',
    display: { x: 754, y: 2136, z: 2 },
  },
  {
    key: 'eagle',
    kinds: ['eagle'],
    ...HS,
    cliloc: 1072461,
    trophyCliloc: 1123502,
    south: 0x9a36,
    min: 10,
    max: 20,
    measuredBy: 'wingspan',
    display: { x: 756, y: 2136, z: 3 },
  },
  // Time of Legends: Publish 91's beasts of Eodon.
  {
    key: 'myrmidexlarvae',
    kinds: ['myrmidexlarvae'],
    since: 'tol',
    publish: 'Publish 91',
    cliloc: 1156276,
    trophyCliloc: 1123960,
    south: 0x9c00,
    east: 0x9c04,
    second: { south: 0x9c01, east: 0x9c05 },
    min: 20,
    max: 40,
    measuredBy: 'weight',
    display: { x: 736, y: 2149, z: 6 },
  },
  {
    key: 'najasaurus',
    kinds: ['najasaurus'],
    since: 'tol',
    publish: 'Publish 91',
    cliloc: 1156283,
    trophyCliloc: 1123962,
    south: 0x9c02,
    east: 0x9c06,
    second: { south: 0x9c03, east: 0x9c07 },
    min: 200,
    max: 400,
    measuredBy: 'weight',
    display: { x: 736, y: 2145, z: 6 },
  },
  {
    key: 'anchisaur',
    kinds: ['anchisaur'],
    since: 'tol',
    publish: 'Publish 91',
    cliloc: 1156284,
    trophyCliloc: 1123968,
    south: 0x9c08,
    min: 200,
    max: 400,
    measuredBy: 'weight',
    display: { x: 744, y: 2136, z: 0 },
  },
  {
    key: 'allosaurus',
    kinds: ['allosaurus'],
    since: 'tol',
    publish: 'Publish 91',
    cliloc: 1156280,
    trophyCliloc: 1123970,
    south: 0x9c0a,
    min: 5000,
    max: 12000,
    measuredBy: 'weight',
    display: { x: 743, y: 2144, z: 0 },
  },
  {
    key: 'dimetrosaur',
    kinds: ['dimetrosaur'],
    since: 'tol',
    publish: 'Publish 91',
    cliloc: 1156279,
    trophyCliloc: 1123972,
    south: 0x9c0c,
    min: 200,
    max: 400,
    measuredBy: 'weight',
    display: { x: 758, y: 2136, z: 0 },
  },
  {
    key: 'saurosaurus',
    kinds: ['saurosaurus'],
    since: 'tol',
    publish: 'Publish 91',
    cliloc: 1156289,
    trophyCliloc: 1123974,
    south: 0x9c0e,
    min: 1500,
    max: 2000,
    measuredBy: 'weight',
    display: { x: 746, y: 2136, z: 0 },
  },
  // Publish 95's.
  {
    key: 'myrmidexdrone',
    kinds: ['myrmidexdrone'],
    since: 'tol',
    publish: 'Publish 95',
    cliloc: 1156134,
    trophyCliloc: 1124382,
    south: 0x9da6,
    min: 100,
    max: 200,
    measuredBy: 'weight',
    display: { x: 741, y: 2144, z: 0 },
  },
  {
    key: 'tiger',
    kinds: ['wildtiger', 'wildwhitetiger', 'wildblacktiger'],
    since: 'tol',
    publish: 'Publish 95',
    cliloc: 1156286,
    trophyCliloc: 1124380,
    south: 0x9da4,
    // Publish 98: a white or black tiger's trophy is of its own colour.
    colours: {
      wildwhitetiger: { south: 0x9f30, east: 0x9f2f, trophyCliloc: 1124775 },
      wildblacktiger: { south: 0x9f32, east: 0x9f31, trophyCliloc: 1124777 },
    },
    min: 350,
    max: 700,
    measuredBy: 'weight',
    display: { x: 738, y: 2144, z: 0 },
  },
  // Publish 98's.
  {
    key: 'triceratops',
    kinds: ['triceratops'],
    since: 'tol',
    publish: 'Publish 98',
    cliloc: 1124731,
    trophyCliloc: 1124771,
    south: 0x9f2c,
    east: 0x9f2b,
    min: 10000,
    max: 15000,
    measuredBy: 'weight',
    display: { x: 744, y: 2142, z: 0 },
  },
  {
    key: 'lion',
    kinds: ['lion'],
    since: 'tol',
    publish: 'Publish 98',
    cliloc: 1124736,
    trophyCliloc: 1124773,
    south: 0x9f2e,
    east: 0x9f2d,
    min: 350,
    max: 700,
    measuredBy: 'weight',
    display: { x: 736, y: 2147, z: 0 },
  },
  // Endless Journey: Publish 102's.
  {
    key: 'raptor',
    kinds: ['raptor'],
    since: 'ej',
    publish: 'Publish 102',
    cliloc: 1095923,
    trophyCliloc: 1125509,
    south: 0xa20e,
    east: 0xa20d,
    min: 400,
    max: 800,
    measuredBy: 'weight',
  },
  {
    key: 'seaserpent',
    kinds: ['seaserpent'],
    since: 'ej',
    publish: 'Publish 102',
    cliloc: 1018242,
    trophyCliloc: 1125508,
    south: 0xa20c,
    east: 0xa20c,
    min: 200,
    max: 600,
    measuredBy: 'weight',
  },
  {
    key: 'scorpion',
    kinds: ['scorpion'],
    since: 'ej',
    publish: 'Publish 102',
    cliloc: 1029657,
    trophyCliloc: 1125511,
    south: 0xa210,
    east: 0xa20f,
    min: 250,
    max: 500,
    measuredBy: 'weight',
  },
  // Publish 109's.
  {
    key: 'gianttoad',
    kinds: ['gianttoad'],
    since: 'ej',
    publish: 'Publish 109',
    cliloc: 1018173,
    trophyCliloc: 1126500,
    south: 0xa5ed,
    east: 0xa5ec,
    min: 10,
    max: 24,
    measuredBy: 'weight',
  },
  {
    key: 'platinumdrake',
    kinds: ['platinumdrake'],
    since: 'ej',
    publish: 'Publish 109',
    cliloc: 1124729,
    trophyCliloc: 1126498,
    south: 0xa5eb,
    east: 0xa5ea,
    min: 400,
    max: 800,
    measuredBy: 'weight',
  },
  // Publish 111's.
  {
    key: 'gorilla',
    kinds: ['gorilla'],
    since: 'ej',
    publish: 'Publish 111',
    cliloc: 1015240,
    trophyCliloc: 1126946,
    south: 0xa7ab,
    east: 0xa7aa,
    min: 400,
    max: 790,
    measuredBy: 'weight',
  },
  {
    key: 'kraken',
    kinds: ['kraken'],
    since: 'ej',
    publish: 'Publish 111',
    cliloc: 1018170,
    trophyCliloc: 1126945,
    south: 0xa7a9,
    east: 0xa7a9,
    min: 1200,
    max: 3700,
    measuredBy: 'weight',
  },
];

export const speciesOf = (key: unknown): HuntSpecies | undefined =>
  typeof key === 'string' ? SPECIES.find((one) => one.key === key) : undefined;
/** The species a creature's kind is of, if any. */
export const speciesOfKind = (kind: unknown): HuntSpecies | undefined =>
  typeof kind === 'string' ? SPECIES.find((one) => one.kinds.includes(kind)) : undefined;
/** A trophy's looks facing south and east, and its words, for a beast of a kind (a tiger's by its colour). */
export function trophyLook(
  species: HuntSpecies,
  kind?: string,
): { south: number; east: number; trophyCliloc: number } {
  const coloured = kind ? species.colours?.[kind] : undefined;
  return (
    coloured ?? {
      south: species.south,
      east: species.east ?? species.south + 1,
      trophyCliloc: species.trophyCliloc,
    }
  );
}

/** Where the Myrmidex Queen's lair lies on Ter Mur, where no kill counts (Publish 95). */
export const QUEEN_LAIR: Box = [704, 2248, 124, 115];
/** The second trophy tables from Time of Legends, along the guild's west wall: each piece's look and place. */
export const WEST_TABLES: readonly { graphic: number; x: number; y: number }[] = [
  { graphic: 2923, x: 736, y: 2150 },
  { graphic: 2925, x: 736, y: 2149 },
  { graphic: 2924, x: 736, y: 2148 },
  { graphic: 2923, x: 736, y: 2146 },
  { graphic: 2925, x: 736, y: 2145 },
  { graphic: 2924, x: 736, y: 2144 },
];

/** The Huntmaster's spot in the Ranger's Guild, on Felucca and Trammel alike. */
export const HUNTMASTER_AT = { x: 747, y: 2148, z: 0 };
/** The tables the trophies stand on: two rows of nine, the back (0x0b73) and the front (0x0b70). */
export const TABLES = { x: 748, y: 2136, count: 9, back: 0x0b73, front: 0x0b70 };

/** A reward, for one point: its key, the kind it is made as (a recipe scroll of a number), its look, its words, and the expansion and publish that brought it. */
export interface HuntReward {
  key: string;
  kind: string;
  recipe?: number;
  graphic: number;
  cliloc: number;
  since: EraKey;
  publish: string;
}
const reward = (
  key: string,
  graphic: number,
  cliloc: number,
  since: EraKey = 'hs',
  publish = 'Publish 88',
  recipe?: number,
): HuntReward => ({
  key,
  kind: recipe === undefined ? key : 'recipe scroll',
  ...(recipe === undefined ? {} : { recipe }),
  graphic,
  cliloc,
  since,
  publish,
});
/**
 * The rewards, each for one point, in the window's order: High Seas' five, and
 * Endless Journey's: Publish 102's barbecue recipes (the hamburger, hot dog and
 * sausage, 605 to 607), the miner's and lumberjack's satchels and the
 * Harvester's Axe (a gargoyle's too); Publish 106's (17 September 2019: "New
 * rewards have been added to the Huntmaster's Challenge!") grilled serpent
 * steak, BBQ dino ribs and waku chicken recipes (608 to 610) and the
 * bake-kitsune hat; Publish 111's fisherman's and trapper's bushels.
 */
export const REWARDS: readonly HuntReward[] = [
  reward("harvester's blade", 0x2d20, 1114096),
  reward('horn of plenty', 0x46a0, 1153503),
  reward('hamburger recipe', 0x2831, 1158769, 'ej', 'Publish 102', 605),
  reward('hot dog recipe', 0x2831, 1158770, 'ej', 'Publish 102', 606),
  reward('sausage recipe', 0x2831, 1158771, 'ej', 'Publish 102', 607),
  reward("miner's satchel", 0xa272, 1158773, 'ej', 'Publish 102'),
  reward("lumberjack's satchel", 0xa274, 1158772, 'ej', 'Publish 102'),
  reward("fisherman's bushel", 0xa7ac, 1159779, 'ej', 'Publish 111'),
  reward("trapper's bushel", 0xa7ae, 1159780, 'ej', 'Publish 111'),
  reward("harvester's axe", 0x1443, 1158774, 'ej', 'Publish 102'),
  reward("gargish harvester's axe", 0x48b2, 1158774, 'ej', 'Publish 102'),
  reward('grilled serpent steak recipe', 0x2831, 1159204, 'ej', 'Publish 106', 608),
  reward('bbq dino ribs recipe', 0x2831, 1159205, 'ej', 'Publish 106', 609),
  reward('waku chicken recipe', 0x2831, 1159206, 'ej', 'Publish 106', 610),
  reward('bake-kitsune hat', 0xa42b, 1126051, 'ej', 'Publish 106'),
  reward("huntmaster's title deed", 0x14ef, 1155727),
  reward("ranger's guild sash", 0x1541, 1155744),
  reward("gargish ranger's guild sash", 0x46b5, 1155744),
];

export type Box = readonly [x: number, y: number, width: number, height: number];

/** How a place is named on a permit, where it is in no town or dungeon: the first of these it lies in, by facet. */
const BRITANNIA: readonly (readonly [string, ...Box[]])[] = [
  [
    'an island southeast of Britain',
    [1620, 1900, 594, 150],
    [1810, 2040, 200, 120],
    [1980, 2040, 250, 380],
  ],
  ["near Buccaneer's Den", [2560, 1900, 400, 500]],
  ["a jungle near Serpent's Hold", [2750, 3320, 340, 340]],
  ['OCLLO', [3330, 2350, 500, 600]],
  ['a forest near Magincia', [3510, 2000, 310, 320]],
  ["a desert near Nujel'm", [3480, 1020, 350, 410]],
  ['the arctic island north of Moonglow', [3850, 160, 500, 600]],
  ['a forest near Moonglow', [4250, 780, 500, 800]],
  ['the isle of fire', [4080, 3060, 800, 940]],
  ['an island north of Jhelom', [1030, 3330, 200, 400]],
  ['the island of Jhelom', [1230, 3600, 300, 330]],
  ['the island south of Jhelom', [1360, 3940, 200, 200]],
  ['somewhere on Dragon Island', [1020, 3080, 100, 150]],
  ['somewhere on Amoeba Island', [2100, 3870, 120, 150]],
  ['somewhere on Valor Island', [2380, 3870, 200, 200]],
  ['near bog of desolation', [1950, 920, 160, 195]],
  ['near compassion desert', [1800, 800, 242, 180]],
  ['a forest northeast of Yew', [636, 0, 914, 744]],
  ['a forest east of Yew', [506, 743, 756, 535]],
  ['a forest west of Britain', [106, 1280, 1252, 750]],
  ['a forest north of Britain', [1260, 0, 860, 1628]],
  ['a forest south of Britain', [1078, 1660, 582, 370]],
  ['a forest east of cove', [2210, 1030, 600, 240]],
  ['a forest north of Minoc', [2300, 0, 500, 370]],
  ['a forest east of Minoc', [2300, 370, 500, 230]],
  ['a forest near Minoc and Vesper', [2230, 520, 620, 510]],
  ['a forest north of Vesper', [2800, 0, 700, 832]],
  ['a forest outside of Skara Brae', [700, 2030, 560, 490]],
  ['a swamp west of Trinsic', [1070, 2720, 210, 350]],
  ['a forest north of Trinsic', [1260, 2030, 540, 600]],
  ['a jungle north of Trinsic', [1800, 2160, 400, 406]],
  ['a forest west of Trinsic', [770, 2630, 1089, 100]],
  ['a jungle west of Trinsic', [1070, 2720, 1167, 356]],
  ['a forest south of Trinsic', [1800, 2720, 188, 290]],
  ['a jungle south of Trinsic', [1070, 2820, 1174, 846]],
  ['an unknown island in the Lost Lands', [5840, 2440, 45, 60]],
  ['a frozen tundra of the Lost Lands', [5120, 2300, 500, 130], [5700, 2300, 440, 260]],
  ['somewhere in the Lost Lands', [5120, 2300, 1020, 1800]],
];

const OTHERS: Readonly<Record<number, readonly [string, Box]>> = {
  2: ['somewhere in Ilshenar', [0, 0, 2300, 1598]],
  3: ['somewhere in Malas', [0, 0, 2558, 2046]],
  4: ['somewhere in Tokuno', [0, 0, 1446, 1446]],
  5: ['somewhere in TerMur', [270, 2754, 1000, 1339]],
};

export const inside = (x: number, y: number, [bx, by, w, h]: Box): boolean =>
  x >= bx && x < bx + w && y >= by && y < by + h;

/** Where a place lies in the wilds, as a permit names it: Felucca's forest by Ocllo is Trammel's by New Haven. */
export function wildsAt(map: number, x: number, y: number): string {
  if (map === 0 || map === 1) {
    for (const [name, ...boxes] of BRITANNIA)
      if (boxes.some((box) => inside(x, y, box)))
        return name === 'OCLLO'
          ? map === 0
            ? 'a forest near Ocllo'
            : 'a forest near New Haven'
          : name;
    return 'an unknown location';
  }
  const other = OTHERS[map];
  return other && inside(x, y, other[1]) ? other[0] : 'an unknown location';
}

/** The month a moment (in milliseconds) falls in, as the contest counts them, in a time zone: "2014-11". */
export const monthOf = (ms: number, zone = 'UTC'): string => {
  const { year, month } = partsOf(ms / 1000, zone);
  return `${year}-${String(month).padStart(2, '0')}`;
};
