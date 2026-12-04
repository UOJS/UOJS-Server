import type { EraKey } from '@uojs/server/scripting';
import type { Season } from '../seasonal-events/_data.ts';

/**
 * The holiday gifts' numbers (index.ts gives them): each year's
 * publish, season, token and choices, the gift boxes they come in, and the
 * names the gifts are engraved with.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

/** One of a token's gifts: its key, its words in the token's window, and what it makes. */
export interface HolidayChoice {
  readonly key: string;
  readonly cliloc: number;
  /** The kind made, or a recipe scroll of one of these numbers. */
  readonly kind: string;
  readonly recipes?: readonly number[];
}

/** One year's gift, given by a token chosen from. */
export interface HolidayYear {
  readonly year: number;
  readonly since: EraKey;
  readonly publish: string;
  /** Its season as it was given, and where that comes from. */
  readonly season: Season;
  readonly seasonSays: string;
  /** The token's kind, words and colour. */
  readonly token: string;
  readonly tokenCliloc: number;
  readonly tokenHue: number;
  /** Its words as it is given: in the pack, and in the bank. */
  readonly told: readonly [pack: number, bank: number];
  readonly choices: readonly HolidayChoice[];
  /** What the box holds besides the gift: a poinsettia, and the Town Cryer's special edition (2018's). */
  readonly poinsettia: boolean;
  readonly townCryer: boolean;
}

/** The holiday token's look, a snowy token: the client's "christmas_tolken_snow". */
export const TOKEN_GRAPHIC = 0xa094;

export const HOLIDAY_YEARS: readonly HolidayYear[] = [
  {
    year: 2015,
    since: 'tol',
    publish: 'Publish 91',
    season: { from: [12, 1], days: 31 },
    seasonSays: 'Publish 91: logging in between 1 December 2015 and 1 January',
    token: 'holiday gift token 2015',
    tokenCliloc: 1156386,
    tokenHue: 0,
    told: [1156377, 1062836],
    choices: [
      {
        key: 'nutcracker recipe',
        cliloc: 1156378, // Recipe for a Chocolate Nutcracker
        kind: 'recipe scroll',
        recipes: [600, 601, 602],
      },
      // A mannequin, placed in one's house (game/features/mannequins/index.ts).
      { key: 'mannequin deed', cliloc: 1151602, kind: 'mannequin deed' }, // Mannequin Deed
      { key: 'runic atlas recipe', cliloc: 1156380, kind: 'recipe scroll', recipes: [800] }, // Recipe for a Runic Atlas
    ],
    poinsettia: false,
    townCryer: false,
  },
  {
    year: 2016,
    since: 'tol',
    publish: 'Publish 95',
    season: { from: [12, 1], days: 31 },
    seasonSays: 'Publish 95: logging in between 1 December 2016 and 1 January 2017',
    token: 'holiday gift token 2016',
    tokenCliloc: 1157157,
    tokenHue: 0,
    told: [1062835, 1062836],
    choices: [
      { key: 'grass tiles', cliloc: 1157127, kind: 'box of grass tiles' }, // Box of Grass Tiles
      { key: 'snow tiles', cliloc: 1157128, kind: 'box of snow tiles' }, // Box of Snow Tiles
      { key: 'sand tiles', cliloc: 1157129, kind: 'box of sand tiles' }, // Box of Sand Tiles
    ],
    poinsettia: false,
    townCryer: false,
  },
  {
    year: 2017,
    since: 'tol',
    publish: 'Publish 98.2',
    season: { from: [12, 1], days: 31 },
    seasonSays: 'Publish 98.2: logging in between 1 and 31 December 2017',
    token: 'holiday gift token 2017',
    tokenCliloc: 1157971,
    tokenHue: 0,
    told: [1062835, 1062836],
    choices: [
      { key: 'holiday bells', cliloc: 1157962, kind: 'holiday bells' },
      { key: 'holiday ribbon', cliloc: 1157963, kind: 'holiday ribbon' },
      { key: 'candy cane', cliloc: 1157964, kind: 'holiday candy cane' },
      { key: 'firefly garland', cliloc: 1157965, kind: 'firefly garland' },
      { key: 'jewelry box', cliloc: 1157966, kind: 'jewelry box' },
    ],
    poinsettia: false,
    townCryer: false,
  },
  {
    year: 2018,
    since: 'ej',
    publish: 'Publish 103',
    season: { from: [12, 4], days: 32 },
    seasonSays: 'Publish 103: logging in between 4 December 2018 and 4 January 2019',
    token: 'holiday gift token 2018',
    tokenCliloc: 1158831,
    tokenHue: 1371,
    told: [1062835, 1062836],
    choices: [
      { key: 'wreath', cliloc: 1158812, kind: 'holiday wreath' },
      { key: 'sign', cliloc: 1158811, kind: 'candlelit holiday sign' },
      { key: 'recipe book', cliloc: 1158810, kind: 'recipe book' },
    ],
    poinsettia: true,
    townCryer: true,
  },
  {
    year: 2019,
    since: 'ej',
    publish: 'Publish 107',
    season: { from: [12, 3], days: 32 },
    seasonSays: 'Publish 107: logging in between 3 December 2019 and 3 January 2020',
    token: 'holiday gift token 2019',
    tokenCliloc: 1159257,
    tokenHue: 133,
    told: [1062835, 1062836],
    choices: [
      { key: 'wall art', cliloc: 1159254, kind: 'holiday wall art' },
      { key: 'dove cage', cliloc: 1159255, kind: 'dove cage' },
      { key: 'jolly holiday tree', cliloc: 1159256, kind: 'jolly holiday tree deed' },
    ],
    poinsettia: true,
    townCryer: false,
  },
];

/**
 * The holiday gift boxes ("one of 8 holiday gift boxes ... plus eight rarely obtained colors"):
 * the cube, cylinder, octagon and rectangle (either way) and the angel's, in the common colours, and
 * the old gift box (either way) in the rare bright ones, one time in ten.
 */
export const GIFT_BOXES: readonly number[] = [0x46a2, 0x46a3, 0x46a4, 0x46a5, 0x46a6, 0x46a7];
export const RARE_BOXES: readonly number[] = [0x232a, 0x232b];
export const BOX_HUES: readonly number[] = [
  0x672, 0x454, 0x507, 0x4ac, 0x504, 0x84b, 0x495, 0x97c, 0x493, 0x4a8, 0x494, 0x4aa, 0xb8b, 0x84f,
  0x491, 0x851, 0x503, 0xb8c, 0x4ab,
];
export const RARE_BOX_HUES: readonly number[] = [0x438, 0x424, 0x433, 0x445, 0x42b, 0x448];
export const RARE_BOX_CHANCE = 0.1;
/** The poinsettia: white, red three times in five ("a variety of common and rare hues"), or the rare white. */
export const POINTSETTIA = 0x2331;
export const POINTSETTIA_HUES = { common: 33, rare: 1154, commonChance: 0.6 } as const;

/** The wreath's makers' places (1114138 on): Yew to the Tokuno Islands. */
export const WREATH_PLACES: readonly number[] = Array.from({ length: 13 }, (_, i) => 1114138 + i);
/** The candlelit sign's four greetings, by the picture each shows. */
export const SIGN_GREETINGS: readonly (readonly [picture: number, words: string])[] = [
  [1673, 'Happy Holidays'],
  [1674, 'Merry Christmas'],
  [1675, 'Seasons Greetings'],
  [1676, 'Happy Hanukkah'],
];
/** The sign's looks: facing south unlit and lit, then east. */
export const SIGN = { south: [0xa130, 0xa131], east: [0xa134, 0xa135] } as const;

/** The holiday wall art's three designs: north unlit, north lit, west unlit, west lit. */
export const WALL_ART: readonly (readonly [number, number, number, number])[] = [
  [0xa4b3, 0xa4b4, 0xa4b5, 0xa4b6],
  [0xa4b7, 0xa4b8, 0xa4b9, 0xa4ba],
  [0xa4ad, 0xa4ae, 0xa4af, 0xa4b0],
];
export const WALL_ART_PLACES: readonly string[] = [
  'Minoc',
  'Britain',
  'Heartwood',
  'Empath Abbey',
  'The Lycaeum',
  'New Haven',
  'New Magincia',
  'Eodon',
  'Luna',
  'Delucia',
  "Buccaneer's Den",
  'Trinsic',
  'Wind',
  'Jhelom',
  'Zento',
  "Nujel'm",
  'Papua',
  'Moonglow',
  'Skara Brae',
];
export const DOVES: readonly string[] = [
  'White-Winged',
  'Jobi',
  'Golden Heart',
  'White-Tipped',
  'Collared',
  'Common Ground',
  'Ruddy Quail',
  'Thick-Billed Ground',
  'Celebes Quail',
  'Dragon Turtle',
  'Crested Quail',
  'HeartWood',
  'Grey-Fronted',
  'Bronzewing',
  'Grey-Headed',
  'Brown Cuckoo',
  'Red Dragon Turtle',
  'Rock',
  'Namaqua',
  'Laughing',
  'Bar Shoulder',
  'Whistling',
  'Zenaida',
  'Red-Eyed',
  'Inca',
  'Eared',
  'Wood',
];
export const PIRATES: readonly string[] = [
  'Cursed Powder Obsidian',
  'Lover Noggin Artemis',
  'Cursed Tooth Aeon',
  'Short Noggin Takako',
  'Stink Hook Ashmedia',
  'Iron Eye Greg',
  'Mad Back Riccia',
  'Mad Blade Vereor',
  'Bloody Ear Aumakua',
  'Long Powder Jim',
  'Lazy Tongue Silver Fox',
  'Lazy Pants Hanarin',
  'Fat Hook Bonnie',
  'Short Hook Michael',
  'Bonny Eye Elizabella',
  'Glass Blade Artemis',
  'Stink Strap Raine',
  'Bloody Tongue Aumakua',
  'Bloody Tooth Asiantam',
  'Short Blade Topaz',
  'Lazy Beard Raine',
  'Drunk Nail Takako',
  'Rude Powder Obsidian',
  'Peg Mouth Thrixx',
  'Iron Hook Stephen',
  'Lost Nail Tori',
  'Lone Patch Michael',
  'Burnin Nail Aumakua',
];
/** The firefly garland's stringers. */
export const GARLAND_STRINGERS: readonly string[] = [
  'Inebriated Ice Fiends',
  'Goofy Gazers',
  'Yappy Yamandons',
  'Jolly Jukas',
  'Rambunctious Ratmen',
  'Spunky Skeletons',
  'Venerable Vollems',
  'Quirky Kappas',
];
/** The firefly garland's looks: north unlit, north lit, west unlit, west lit. */
export const GARLAND = [0x9ffa, 0x9ffb, 0x9fff, 0xa000] as const;

/** The 2016 tile boxes' tiles, each of four looks, three to a box. */
export const TILES: Readonly<Record<string, { kind: string; graphics: readonly number[] }>> = {
  'box of grass tiles': { kind: 'holiday grass tile', graphics: [0x4c12, 0x4c13, 0x4c14, 0x4c15] },
  'box of snow tiles': { kind: 'holiday snow tile', graphics: [0x4c0e, 0x4c0f, 0x4c10, 0x4c11] },
  'box of sand tiles': { kind: 'holiday sand tile', graphics: [0x9de9, 0x9dea, 0x9deb, 0x9dec] },
};
export const TILES_IN_A_BOX = 3;

/** The jewelry box: what it holds at most, and how much its contents weigh less, in a hundred. */
export const JEWELRY_BOX = { graphics: [0x9f1c, 0x9f1d], most: 500, lighter: 70 } as const;
