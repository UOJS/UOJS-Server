/**
 * The heritage items, of Mondain's Legacy's years: the promotional things of
 * the anniversary editions and the house decorations of the years before,
 * which a Heritage Token (1076596, "Use this to redeem<br>Your Heritage
 * Items", 1076595) lets a player choose one of, sixty-seven choices in all.
 * The token was first given with the 10th anniversary's gift (Publish 47,
 * 24 September 2007), two in each character's box, and again in the 15th's
 * (Publish 78, 2012: "Heritage Token (due to request for ladders)").
 * index.ts says what each does; game/features/heritage-items/items.ts makes them.
 *
 * The collection, by the order of the token's window:
 *
 * - The 7th anniversary's (their words 1062911 to 1062924, the year after
 *   Age of Shadows): the Royal Leggings of Embers, the Rose of Trinsic,
 *   Shamino's Best Crossbow, the Tapestry of Sosaria, the Hearth of the Home
 *   Fire, the Holy Sword and the Ancient Samurai Helm.
 * - The 8th's (1075188 to 1075236): the Helm of Spirituality and the
 *   Gauntlets of Valor (pieces of the Virtue Armor Set, game/items/_item-sets.ts),
 *   Dupre's Shield, the Fountain of Life and Dawn's Music Box.
 * - Mondain's Legacy's own (1078142 to 1078148): the Ossian Grimoire, the
 *   four Talismans of the Fey, which let a ninja take the ferret's, the
 *   squirrel's, the cu sidhe's and the reptalon's form, and the Quiver of
 *   Infinity.
 * - The evil home decor (1074476 to 1074818): the bone throne, couch and
 *   table (one choice), the creepy, disturbing and unsettling portraits (one
 *   choice), the five mounted pixies (one choice), the haunted mirror, the
 *   bed of nails and the sacrificial altar.
 * - The house decorations of 1076257 to 1076786: the broken furniture, the
 *   suits of gold and silver armour, the boiling cauldron, the guillotine,
 *   the cherry blossom, apple and peach trees and their trunks, the hanging
 *   axes and swords, six rugs, the coffin, the vanity, four tables with
 *   tablecloths, the unmade bed, the curtains, the scarecrow, the wall torch,
 *   the fountain, the statue, the fishing nets, the ladder (whose castle ways
 *   reach the top of a keep or a castle) and the iron maiden.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

/** One of the token's choices: its name and the words shown when the pointer rests on it, its picture (look, colour and where it sits on the button), and what it gives. */
export interface HeritageChoice {
  readonly cliloc: number;
  readonly tooltip: number;
  readonly art: number;
  readonly hue: number;
  readonly at: readonly [x: number, y: number];
  readonly kinds: readonly string[];
}

const c = (
  cliloc: number,
  tooltip: number,
  art: number,
  hue: number,
  at: readonly [number, number],
  kinds: readonly string[],
): HeritageChoice => ({ cliloc, tooltip, art, hue, at, kinds });

/** The choices, in the window's order: seven pages, ten to a page. */
export const HERITAGE_CHOICES: readonly HeritageChoice[] = [
  c(1078147, 1062912, 0x1411, 0x2c, [18, 8], ['leggings of embers']),
  c(1062913, 1062914, 0x234d, 0, [18, 12], ['rose of trinsic']),
  c(1062915, 1062916, 0x26c3, 0x504, [18, 8], ['shamino crossbow']),
  c(1062917, 1062918, 0x3f1d, 0, [18, 8], ['tapestry of sosaria']),
  c(1062919, 1062920, 0x3f14, 0, [18, 8], ['hearth of home fire deed']),
  c(1062921, 1062922, 0xf60, 0x482, [-1, 10], ['holy sword']),
  c(1062923, 1062924, 0x236c, 0, [18, 6], ['samurai helm']),
  c(1075188, 1075223, 0x2b10, 0x226, [18, 11], ['spirituality helm']),
  c(1075192, 1075224, 0x2b0c, 0x226, [18, 15], ['valor gauntlets']),
  c(1075196, 1075225, 0x2b01, 0, [18, 9], ['dupres shield']),
  c(1075197, 1075226, 0x2ac6, 0, [29, 0], ['fountain of life deed']),
  c(1075198, 1075227, 0x2af9, 0, [-4, -5], ['dawns music box']),
  c(1078148, 1075228, 0x2253, 0, [18, 12], ['ossian grimoire']),
  c(1078142, 1078527, 0x2d98, 0, [19, 13], ['ferret form talisman']),
  c(1078143, 1078528, 0x2d97, 0, [19, 13], ['squirrel form talisman']),
  c(1078144, 1078529, 0x2d96, 0, [19, 8], ['cu sidhe form talisman']),
  c(1078145, 1078530, 0x2d95, 0, [-4, 2], ['reptalon form talisman']),
  c(1075201, 1078526, 0x2b02, 0, [-2, 9], ['quiver of infinity']),
  c(
    1074797,
    1075986,
    0x2a91,
    0,
    [25, 5],
    ['bone throne deed', 'bone couch deed', 'bone table deed'],
  ),
  c(
    1078146,
    1075987,
    0x2a99,
    0,
    [18, 1],
    ['creepy portrait deed', 'disturbing portrait deed', 'unsettling portrait deed'],
  ),
  c(
    1074799,
    1075988,
    0x2a71,
    0,
    [13, 5],
    [
      'mounted pixie blue deed',
      'mounted pixie green deed',
      'mounted pixie lime deed',
      'mounted pixie orange deed',
      'mounted pixie white deed',
    ],
  ),
  c(1074800, 1075990, 0x2a98, 0, [26, 1], ['haunted mirror deed']),
  c(1074801, 1075989, 0x2a92, 0, [18, 1], ['bed of nails deed']),
  c(1074818, 1075991, 0x2ab8, 0, [18, 1], ['sacrificial altar deed']),
  c(1076257, 1076610, 0x3f26, 0, [18, 8], ['broken covered chair deed']),
  c(1076258, 1076610, 0x3f22, 0, [18, 8], ['broken bookcase deed']),
  c(1076259, 1076610, 0x3f24, 0, [18, 8], ['standing broken chair deed']),
  c(1076260, 1076610, 0x3f25, 0, [18, 8], ['broken vanity deed']),
  c(1076261, 1076610, 0x3f23, 0, [18, 8], ['broken chest of drawers deed']),
  c(1076262, 1076610, 0x3f21, 0, [18, 8], ['broken armoire deed']),
  c(1076263, 1076610, 0x3f0b, 0, [18, 8], ['broken bed deed']),
  c(1076264, 1076610, 0xc19, 0, [13, 8], ['broken fallen chair deed']),
  c(1076265, 1076611, 0x3daa, 0, [20, -3], ['suit of gold armor deed']),
  c(1076266, 1076612, 0x151c, 0, [-20, -3], ['suit of silver armor deed']),
  c(1076267, 1076613, 0x3db1, 0, [18, 8], ['boiling cauldron deed']),
  c(1024656, 1076614, 0x3f27, 0, [18, 8], ['guillotine deed']),
  c(1076268, 1076615, 0x3f0c, 0, [18, 8], ['cherry blossom tree deed']),
  c(1076269, 1076616, 0x3f07, 0, [18, 8], ['apple tree deed']),
  c(1076270, 1076617, 0x3f16, 0, [18, 8], ['peach tree deed']),
  c(1076271, 1076618, 0x3f12, 0, [18, 8], ['hanging axes deed']),
  c(1076272, 1076619, 0x3f13, 0, [18, 8], ['hanging swords deed']),
  c(1076273, 1076620, 0x3f09, 0, [18, 8], ['blue fancy rug deed']),
  c(1076274, 1076621, 0x3f0e, 0, [18, 8], ['wooden coffin deed']),
  c(1074027, 1076623, 0x3f1f, 0, [18, 8], ['vanity deed']),
  c(1076635, 1076624, 0x118b, 0, [-4, -9], ['table with purple cloth deed']),
  c(1076636, 1076624, 0x118c, 0, [-4, -9], ['table with blue cloth deed']),
  c(1076637, 1076624, 0x118d, 0, [-4, -9], ['table with red cloth deed']),
  c(1076638, 1076624, 0x118e, 0, [-4, -9], ['table with orange cloth deed']),
  c(1076279, 1076625, 0x3f1e, 0, [18, 8], ['unmade bed deed']),
  c(1076280, 1076626, 0x3f0f, 0, [18, 8], ['curtains deed']),
  c(1076281, 1076627, 0x1e34, 0, [18, -17], ['scarecrow deed']),
  c(1076282, 1076628, 0xa0c, 0, [18, 8], ['wall torch deed']),
  c(1076283, 1076629, 0x3f10, 0, [18, 9], ['fountain deed']),
  c(1076284, 1076630, 0x3f19, 0, [18, 8], ['stone statue deed']),
  c(1076285, 1076631, 0x1ea5, 0, [5, -25], ['large fishing net deed']),
  c(1076286, 1076632, 0x1ea3, 0, [18, -27], ['small fishing net deed']),
  c(1076287, 1076633, 0x2fdf, 0, [18, -36], ['house ladder deed']),
  c(1076288, 1076622, 0x3f15, 0, [18, 8], ['iron maiden deed']),
  c(1076585, 1076620, 0x3f0a, 0, [18, 8], ['blue plain rug deed']),
  c(1076586, 1076620, 0x3f11, 0, [18, 8], ['golden decorative rug deed']),
  c(1076587, 1076620, 0x3f0d, 0, [18, 8], ['cinnamon fancy rug deed']),
  c(1076588, 1076620, 0x3f18, 0, [18, 8], ['red plain rug deed']),
  c(1076589, 1076620, 0x3f08, 0, [18, 8], ['blue decorative rug deed']),
  c(1076590, 1076620, 0x3f17, 0, [18, 8], ['pink fancy rug deed']),
  c(1076784, 1076615, 0x312a, 0, [18, 8], ['cherry blossom trunk deed']),
  c(1076785, 1076616, 0x3128, 0, [18, 8], ['apple trunk deed']),
  c(1076786, 1076617, 0x3129, 0, [18, 8], ['peach trunk deed']),
];

// ---- the house decorations --------------------------------------------------------------

/** One piece: its look, where it stands from the spot chosen, and (for the curtains) its look drawn. */
export interface HeritagePart {
  readonly look: number;
  readonly dx: number;
  readonly dy: number;
  readonly dz?: number;
  /** A piece above the floor, resting on what is there (the top of a castle ladder): it needs only to be in the same house. */
  readonly aloft?: true;
  /** The curtains' other look, open or drawn. */
  readonly other?: number;
}

/** One way it may face, with its pieces; the client's words for the way, and for the pieces where not the deed's. */
export interface HeritageFacing {
  readonly name: string;
  readonly words?: number;
  readonly parts: readonly HeritagePart[];
  readonly named?: number;
}

/** What a decoration does, where it does more than stand: index.ts has each. */
export type HeritageWay =
  | 'bone throne'
  | 'bone couch'
  | 'bed of nails'
  | 'creepy portrait'
  | 'disturbing portrait'
  | 'unsettling portrait'
  | 'haunted mirror'
  | 'mounted pixie'
  | 'sacrificial altar'
  | 'boiling cauldron'
  | 'vanity'
  | 'fountain of life'
  | 'curtains'
  | 'guillotine'
  | 'iron maiden'
  | 'fruit tree'
  | 'wall torch';

export interface HeritageAddon {
  /** The deed's kind. */
  readonly deed: string;
  /** The deed's name and its pieces', by the client's words. */
  readonly cliloc: number;
  readonly facings: readonly HeritageFacing[];
  /** The words of the window that asks which way it faces, where the game had one. */
  readonly ask?: number;
  readonly way?: HeritageWay;
  /** The sounds it makes, least and most: a pixie's squeak, a throne's creak. */
  readonly sounds?: readonly [number, number];
  /** A fruit tree's fruit, by graphic. */
  readonly fruit?: number;
}

const p = (look: number, dx = 0, dy = 0, dz?: number): HeritagePart => ({
  look,
  dx,
  dy,
  ...(dz !== undefined ? { dz } : {}),
});
const one = (...parts: HeritagePart[]): HeritageFacing[] => [{ name: 'South', parts }];
/** What faces south or east: in the game, "South" (1075386) and "East" (1075387). */
const southEast = (south: HeritagePart[], east: HeritagePart[]): HeritageFacing[] => [
  { name: 'South', words: 1075386, parts: south },
  { name: 'East', words: 1075387, parts: east },
];
/** A thing of one piece that may be turned: its first look faces south, its second east. */
const turns = (south: number, east: number): HeritageFacing[] => southEast([p(south)], [p(east)]);
/** A rug of nine pieces: its corners, its sides and its middle. */
const rug = (
  corners: readonly number[],
  sides: readonly number[],
  middle: number,
): HeritageFacing[] =>
  one(
    p(middle),
    p(corners[0]!, 1, 1),
    p(corners[1]!, -1, -1),
    p(corners[2]!, -1, 1),
    p(corners[3]!, 1, -1),
    p(sides[0]!, -1, 0),
    p(sides[1]!, 0, -1),
    p(sides[2]!, 1, 0),
    p(sides[3]!, 0, 1),
  );
const range = (from: number, count: number): number[] =>
  Array.from({ length: count }, (_, i) => from + i);
/** The stone fountain, of sixteen pieces from 0x1731 (0x1740 left out). */
const FOUNTAIN: readonly (readonly [number, number])[] = [
  [-2, 1],
  [-1, 1],
  [0, 1],
  [1, 1],
  [1, 0],
  [1, -1],
  [1, -2],
  [0, -2],
  [0, -1],
  [0, 0],
  [-1, 0],
  [-2, 0],
  [-2, -1],
  [-1, -1],
  [-1, -2],
];
const pixie = (
  colour: string,
  south: number,
  sounds: readonly [number, number],
): HeritageAddon => ({
  deed: `mounted pixie ${colour} deed`,
  cliloc: 1074482,
  facings: turns(south, south + 1),
  way: 'mounted pixie',
  sounds,
});
/** A castle ladder: its foot, the rung over the wall at 28 and the top at 20, the way it climbs. */
const castle = (
  name: string,
  words: number,
  foot: number,
  top: number,
  dx: number,
  dy: number,
): HeritageFacing => ({
  name,
  words,
  named: 1076791,
  parts: [
    p(foot),
    { look: 0x3f28, dx, dy, dz: 28, aloft: true },
    { look: top, dx: dx * 2, dy: dy * 2, dz: 20, aloft: true },
  ],
});

export const HERITAGE_ADDONS: readonly HeritageAddon[] = [
  {
    deed: 'hearth of home fire deed',
    cliloc: 1062919,
    facings: southEast([p(0x2360), p(0x2366, -1, 0)], [p(0x2352), p(0x2358, 0, -1)]),
  },
  {
    deed: 'fountain of life deed',
    cliloc: 1075197,
    facings: turns(0x2ac0, 0x2ac3),
    way: 'fountain of life',
  },
  { deed: 'bone throne deed', cliloc: 1074476, facings: turns(0x2a58, 0x2a59), way: 'bone throne' },
  {
    deed: 'bone couch deed',
    cliloc: 1074477,
    facings: southEast([p(0x2a5a), p(0x2a5b, -1, 0)], [p(0x2a80), p(0x2a7f, 0, 1)]),
    way: 'bone couch',
  },
  { deed: 'bone table deed', cliloc: 1074478, facings: one(p(0x2a5c)) },
  {
    deed: 'creepy portrait deed',
    cliloc: 1074481,
    facings: turns(0x2a69, 0x2a6d),
    way: 'creepy portrait',
    sounds: [0x565, 0x566],
  },
  {
    deed: 'disturbing portrait deed',
    cliloc: 1074479,
    facings: turns(0x2a5d, 0x2a61),
    way: 'disturbing portrait',
    sounds: [0x567, 0x568],
  },
  {
    deed: 'unsettling portrait deed',
    cliloc: 1074480,
    facings: turns(0x2a65, 0x2a67),
    way: 'unsettling portrait',
    sounds: [0x567, 0x568],
  },
  pixie('blue', 0x2a75, [0x55c, 0x55e]),
  pixie('green', 0x2a71, [0x554, 0x557]),
  pixie('lime', 0x2a77, [0x55f, 0x561]),
  pixie('orange', 0x2a73, [0x558, 0x55b]),
  pixie('white', 0x2a79, [0x562, 0x564]),
  {
    deed: 'haunted mirror deed',
    cliloc: 1074800,
    facings: turns(0x2a7b, 0x2a7d),
    way: 'haunted mirror',
    sounds: [0x551, 0x553],
  },
  {
    deed: 'bed of nails deed',
    cliloc: 1074801,
    facings: southEast([p(0x2a81), p(0x2a82, 0, -1)], [p(0x2a89), p(0x2a8a, -1, 0)]),
    way: 'bed of nails',
  },
  {
    deed: 'sacrificial altar deed',
    cliloc: 1074818,
    facings: southEast([p(0x2a9b), p(0x2a9a, 1, 0)], [p(0x2a9c), p(0x2a9d, 0, -1)]),
    way: 'sacrificial altar',
  },
  { deed: 'broken covered chair deed', cliloc: 1076257, facings: turns(0xc17, 0xc18) },
  { deed: 'broken bookcase deed', cliloc: 1076258, facings: turns(0xc14, 0xc15) },
  {
    deed: 'standing broken chair deed',
    cliloc: 1076259,
    facings: [
      { name: 'South', words: 1075386, parts: [p(0xc1b)] },
      { name: 'East', words: 1075387, parts: [p(0xc1c)] },
      { name: 'North', words: 1075389, parts: [p(0xc1e)] },
      { name: 'West', words: 1075390, parts: [p(0xc1d)] },
    ],
  },
  {
    deed: 'broken vanity deed',
    cliloc: 1076260,
    facings: southEast([p(0xc22), p(0xc23, -1, 0)], [p(0xc20), p(0xc21, 0, -1)]),
    ask: 1076747,
  },
  { deed: 'broken chest of drawers deed', cliloc: 1076261, facings: turns(0xc24, 0xc25) },
  { deed: 'broken armoire deed', cliloc: 1076262, facings: turns(0xc12, 0xc13) },
  {
    deed: 'broken bed deed',
    cliloc: 1076263,
    facings: southEast(
      [p(0x1899), p(0x1898, 1, 0), p(0x189b, 0, 1), p(0x189a, 1, 1)],
      [p(0x1895), p(0x1894, 0, 1), p(0x1897, 1, 0), p(0x1896, 1, 1)],
    ),
    ask: 1076749,
  },
  { deed: 'broken fallen chair deed', cliloc: 1076264, facings: turns(0xc19, 0xc1a) },
  { deed: 'suit of gold armor deed', cliloc: 1076265, facings: turns(0x3daa, 0x3da9) },
  { deed: 'suit of silver armor deed', cliloc: 1076266, facings: turns(0x3d86, 0x3d87) },
  {
    deed: 'boiling cauldron deed',
    cliloc: 1076267,
    facings: southEast(
      [p(0x2068), p(0x0fac), p(0x0970, 0, 0, 8)],
      [p(0x207a), p(0x0fac), p(0x0970, 0, 0, 8)],
    ),
    way: 'boiling cauldron',
  },
  { deed: 'guillotine deed', cliloc: 1024656, facings: turns(0x125e, 0x1230), way: 'guillotine' },
  { deed: 'cherry blossom tree deed', cliloc: 1076268, facings: one(p(0x26ee), p(0x3122)) },
  {
    deed: 'apple tree deed',
    cliloc: 1076269,
    facings: one(p(0x0d98), p(0x3124)),
    way: 'fruit tree',
    fruit: 0x09d0,
  },
  {
    deed: 'peach tree deed',
    cliloc: 1076270,
    facings: one(p(0x0d9c), p(0x3123)),
    way: 'fruit tree',
    fruit: 0x09d2,
  },
  {
    deed: 'hanging axes deed',
    cliloc: 1076271,
    facings: southEast([p(0x1568), p(0x1569, 1, 0)], [p(0x156a), p(0x156b, 0, -1)]),
    ask: 1076745,
  },
  {
    deed: 'hanging swords deed',
    cliloc: 1076272,
    facings: southEast([p(0x1564), p(0x1565, 1, 0)], [p(0x1566), p(0x1567, 0, -1)]),
  },
  {
    deed: 'blue fancy rug deed',
    cliloc: 1076273,
    facings: rug([0xac2, 0xac3, 0xac4, 0xac5], [0xaf6, 0xaf7, 0xaf8, 0xaf9], 0xafa),
  },
  {
    deed: 'wooden coffin deed',
    cliloc: 1076274,
    facings: southEast(
      [p(0x1c4f), p(0x1c50, 0, 1), p(0x1c51, 0, 2)],
      [p(0x1c41), p(0x1c42, 1, 0), p(0x1c43, 2, 0)],
    ),
    ask: 1076748,
  },
  {
    deed: 'vanity deed',
    cliloc: 1074027,
    facings: southEast([p(0x0a3c), p(0x0a3d, -1, 0)], [p(0x0a44), p(0x0a45, 0, -1)]),
    ask: 1076744,
    way: 'vanity',
  },
  { deed: 'table with purple cloth deed', cliloc: 1076275, facings: one(p(0x118b)) },
  { deed: 'table with blue cloth deed', cliloc: 1076276, facings: one(p(0x118c)) },
  { deed: 'table with red cloth deed', cliloc: 1076277, facings: one(p(0x118d)) },
  { deed: 'table with orange cloth deed', cliloc: 1076278, facings: one(p(0x118e)) },
  {
    deed: 'unmade bed deed',
    cliloc: 1076279,
    facings: southEast(
      [p(0x0db0), p(0x0db1, -1, 0), p(0x0db4, 0, -1), p(0x0db5, -1, -1)],
      [p(0x0a8c), p(0x0a8d, 0, -1), p(0x0a90, -1, 0), p(0x0a91, -1, -1)],
    ),
    ask: 1076580,
  },
  {
    deed: 'curtains deed',
    cliloc: 1076280,
    facings: southEast(
      [
        { look: 0x3d9c, other: 0x3dad, dx: 0, dy: 0 },
        { look: 0x3d9d, other: 0x3da3, dx: -1, dy: 0 },
        { look: 0x3da1, other: 0x3da5, dx: 2, dy: 0 },
        { look: 0x3dab, other: 0x3da4, dx: 1, dy: 0 },
      ],
      [
        { look: 0x3dac, other: 0x3dae, dx: 0, dy: 0 },
        { look: 0x3d9e, other: 0x3da8, dx: 0, dy: -1 },
        { look: 0x3da0, other: 0x3da6, dx: 0, dy: 2 },
        { look: 0x3d9f, other: 0x3da7, dx: 0, dy: 1 },
      ],
    ),
    ask: 1076581,
    way: 'curtains',
  },
  { deed: 'scarecrow deed', cliloc: 1076608, facings: turns(0x1e34, 0x1e35) },
  { deed: 'wall torch deed', cliloc: 1076282, facings: turns(0x3d98, 0x3d94), way: 'wall torch' },
  {
    deed: 'fountain deed',
    cliloc: 1076283,
    facings: [
      {
        name: 'South',
        parts: [...FOUNTAIN.map(([dx, dy], i) => p(0x1731 + i, dx, dy)), p(0x1741, -2, -2)],
      },
    ],
  },
  {
    deed: 'stone statue deed',
    cliloc: 1076284,
    facings: southEast(
      [p(0x129f), p(0x12a0, 0, -1), p(0x12a1, -1, 0)],
      [p(0x139e), p(0x139f, -1, 0), p(0x13a0, 0, -1)],
    ),
    ask: 1076579,
  },
  { deed: 'large fishing net deed', cliloc: 1076285, facings: turns(0x3d8e, 0x3d8f) },
  { deed: 'small fishing net deed', cliloc: 1076286, facings: turns(0x1ea3, 0x1ea4) },
  {
    deed: 'house ladder deed',
    cliloc: 1076287,
    facings: [
      castle('South (Castle)', 1076794, 0x3db2, 0x3db4, 0, 1),
      castle('East (Castle)', 1076795, 0x3db3, 0x3db5, 1, 0),
      castle('North (Castle)', 1076792, 0x2fdf, 0x3db6, 0, -1),
      castle('West (Castle)', 1076793, 0x2fde, 0x3db7, -1, 0),
      { name: 'South', words: 1075386, parts: [p(0x3db2)] },
      { name: 'East', words: 1075387, parts: [p(0x3db3)] },
      { name: 'North', words: 1075389, parts: [p(0x2fdf)] },
      { name: 'West', words: 1075390, parts: [p(0x2fde)] },
    ],
    ask: 1076780,
  },
  { deed: 'iron maiden deed', cliloc: 1076288, facings: one(p(0x1249)), way: 'iron maiden' },
  {
    deed: 'blue plain rug deed',
    cliloc: 1076585,
    facings: rug([0xac2, 0xac3, 0xac4, 0xac5], [0xaf6, 0xaf7, 0xaf8, 0xaf9], 0xac0),
  },
  {
    deed: 'golden decorative rug deed',
    cliloc: 1076586,
    facings: rug(range(0xadb, 4), range(0xadf, 4), 0xada),
  },
  {
    deed: 'cinnamon fancy rug deed',
    cliloc: 1076587,
    facings: rug(range(0xae3, 4), range(0xae7, 4), 0xaeb),
  },
  {
    deed: 'red plain rug deed',
    cliloc: 1076588,
    facings: rug(range(0xac9, 4), range(0xacd, 4), 0xac6),
  },
  {
    deed: 'blue decorative rug deed',
    cliloc: 1076589,
    facings: rug(range(0xad2, 4), range(0xad6, 4), 0xad1),
  },
  {
    deed: 'pink fancy rug deed',
    cliloc: 1076590,
    facings: rug(range(0xaee, 4), range(0xaf2, 4), 0xaec),
  },
  { deed: 'cherry blossom trunk deed', cliloc: 1076784, facings: one(p(0x26ee)) },
  { deed: 'apple trunk deed', cliloc: 1076785, facings: one(p(0x0d98)) },
  { deed: 'peach trunk deed', cliloc: 1076786, facings: one(p(0x0d9c)) },
];

export const HERITAGE_ADDON: ReadonlyMap<string, HeritageAddon> = new Map(
  HERITAGE_ADDONS.map((addon) => [addon.deed, addon]),
);

/** Those whose first piece holds things: the altar, the cauldron, the vanity and the Fountain of Life. */
export const HOLDS: ReadonlySet<HeritageWay> = new Set([
  'sacrificial altar',
  'boiling cauldron',
  'vanity',
  'fountain of life',
]);

// ---- the arms, armour and other things ------------------------------------------------------

/** The heritage items that are worn or wielded, with their properties (as game/items/_properties.ts keys them). */
export interface HeritageArtifact {
  readonly key: string;
  readonly cliloc: number;
  readonly graphic: number;
  readonly hue: number;
  readonly properties?: Readonly<Record<string, number>>;
  readonly skillBonuses?: Readonly<Record<string, number>>;
  readonly baseResists?: Readonly<Record<string, number>>;
  readonly slayer?: string;
  readonly weight?: number;
}

/** Self Repair 10 and Lower Requirements 100: the 7th anniversary's arms and armour. */
const SEVENTH = { selfRepair: 10, lowerRequirements: 100 } as const;

export const HERITAGE_ARTIFACTS: readonly HeritageArtifact[] = [
  {
    key: 'leggings of embers',
    cliloc: 1062911, // Royal Leggings of Embers
    graphic: 0x1411,
    hue: 0x2c,
    properties: { ...SEVENTH, mageArmour: 1 },
    baseResists: { physical: 15, fire: 25, cold: 0, poison: 15, energy: 15 },
  },
  {
    key: 'shamino crossbow',
    cliloc: 1062915, // Shamino's Best Crossbow
    graphic: 0x26c3,
    hue: 0x504,
    properties: { ...SEVENTH, hitChance: 15, damageIncrease: 40 },
  },
  {
    key: 'holy sword',
    cliloc: 1062921, // The Holy Sword
    graphic: 0x0f61,
    hue: 0x482,
    properties: { ...SEVENTH, damageIncrease: 40, useBestSkill: 1 },
    slayer: 'silver',
  },
  {
    key: 'samurai helm',
    cliloc: 1062923, // Ancient Samurai Helm
    graphic: 0x236c,
    hue: 0,
    properties: { ...SEVENTH, defendChance: 15, mageArmour: 1 },
    weight: 5,
  },
  {
    key: 'dupres shield',
    cliloc: 1075196, // Dupre's Shield
    graphic: 0x2b01,
    hue: 0,
    properties: { hitsBonus: 5, regenHits: 1 },
    skillBonuses: { Parrying: 5 },
    weight: 6,
  },
  {
    key: 'ossian grimoire',
    cliloc: 1078148, // Ossian Grimoire
    graphic: 0x2253,
    hue: 0,
    properties: { regenMana: 1, castSpeed: 1, increasedKarmaLoss: 5 },
    skillBonuses: { Necromancy: 10 },
  },
  {
    key: 'quiver of infinity',
    cliloc: 1075201, // Quiver of Infinity
    graphic: 0x2b02,
    hue: 0,
    properties: { defendChance: 5 },
    weight: 8,
  },
];

/** The Talismans of the Fey: each lets a ninja wearing it take one more animal's form (game/magic/_animal-forms.ts), by its words. */
export const FORM_TALISMANS: readonly (readonly [kind: string, form: string, words: number])[] = [
  ['ferret form talisman', 'ferret', 1031672],
  ['squirrel form talisman', 'squirrel', 1031671],
  ['cu sidhe form talisman', 'cu sidhe', 1031670],
  ['reptalon form talisman', 'reptalon', 1075202],
];

// ---- Dawn's Music Box --------------------------------------------------------------------

export type Rarity = 'common' | 'uncommon' | 'rare';

/** Its songs: the client's music by number, the song's name, and how rare its gear is. */
export const TRACKS: readonly (readonly [music: number, name: number, rarity: Rarity])[] = [
  [18, 1075152, 'common'], // Samlethe
  [32, 1075163, 'common'], // Sailing
  [10, 1075145, 'common'], // Britain 2
  [9, 1075144, 'common'], // Britain 1
  [11, 1075146, 'common'], // Buccaneer's Den
  [27, 1075161, 'common'], // Forest
  [47, 1075176, 'common'], // Cove
  [42, 1075171, 'common'], // Death
  [26, 1075160, 'common'], // Dungeon 9
  [46, 1075175, 'common'], // Dungeon 2
  [25, 1075159, 'common'], // Cave
  [40, 1075170, 'common'], // Combat 3
  [38, 1075168, 'common'], // Combat 1
  [39, 1075169, 'common'], // Combat 2
  [12, 1075147, 'common'], // Jhelom
  [14, 1075185, 'common'], // Linelle
  [13, 1075148, 'common'], // Lord British's castle
  [16, 1075150, 'common'], // Minoc
  [48, 1075177, 'common'], // Moonglow
  [15, 1075149, 'common'], // Magincia
  [45, 1075174, 'common'], // Nujel'm
  [44, 1075173, 'common'], // Blackthorn's castle
  [37, 1075167, 'common'], // Tavern 4
  [20, 1075154, 'common'], // Skara Brae
  [8, 1075143, 'common'], // Stones
  [19, 1075153, 'common'], // Serpent's Hold
  [51, 1075180, 'common'], // Taiko
  [34, 1075164, 'common'], // Tavern 1
  [35, 1075165, 'common'], // Tavern 2
  [36, 1075166, 'common'], // Tavern 3
  [50, 1075179, 'common'], // Tokuno dungeon
  [21, 1075155, 'common'], // Trinsic
  [0, 1075142, 'common'], // The old theme
  [17, 1075151, 'common'], // Ocllo
  [22, 1075156, 'common'], // Vesper
  [43, 1075172, 'common'], // Victory
  [30, 1075162, 'common'], // Mountains
  [23, 1075157, 'common'], // Wind
  [24, 1075158, 'common'], // Yew
  [49, 1075178, 'common'], // Zento
  [57, 1075131, 'uncommon'], // Gwenno's conversation
  [52, 1075181, 'uncommon'], // Dread Horn's area
  [53, 1075182, 'uncommon'], // the elves' city
  [58, 1075132, 'uncommon'], // Good end game
  [59, 1075133, 'uncommon'], // Good versus evil
  [60, 1075134, 'uncommon'], // Great earth serpents
  [54, 1075186, 'uncommon'], // Grizzle's dungeon
  [61, 1075135, 'uncommon'], // Humanoids
  [55, 1075183, 'uncommon'], // Melisande's lair
  [62, 1075136, 'uncommon'], // Minoc negative
  [56, 1075184, 'uncommon'], // Paroxysmus' lair
  [63, 1075137, 'uncommon'], // Paws
  [64, 1075138, 'rare'], // Selim's bar
  [65, 1075139, 'rare'], // Serpent Isle combat
  [66, 1075140, 'rare'], // Valoria ships
];
export const TRACK: ReadonlyMap<number, (typeof TRACKS)[number]> = new Map(
  TRACKS.map((track) => [track[0], track]),
);
/** A gear's name by its rarity: "Gear for Dawn's Music Box (Common)". */
export const GEAR_WORDS: Readonly<Record<Rarity, number>> = {
  common: 1075204,
  uncommon: 1075205,
  rare: 1075206,
};
/** The constructs that may leave a gear: one in twenty, three in four of those common; a paragon's always rare. */
export const GEAR_DROPPERS: ReadonlySet<string> = new Set(['golem', 'betrayer', 'juggernaut']);
export const GEAR_CHANCE = 0.05;
