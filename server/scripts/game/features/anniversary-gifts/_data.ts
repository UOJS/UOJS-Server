import type { EraKey } from '@uojs/server/scripting';
import type { Season } from '../seasonal-events/_data.ts';

/**
 * What the anniversary gifts of the years before Time of Legends share with
 * the add-ons and the items that make them (index.ts gives them):
 * the 9th anniversary's crystal and shadow furniture, and the gifts' words,
 * looks and seasons.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

type Piece = readonly [what: number | string, dx: number, dy: number];
type Facing = readonly [name: string, parts: readonly Piece[]];
/** A piece of furniture: its deed's kind, its name by number, its deed's colour, its pieces (or none, where it faces), and its facings. */
export type Furniture = readonly [
  deed: string,
  cliloc: number,
  deedHue: number,
  parts: readonly Piece[],
  facings?: readonly Facing[],
];

export const CRYSTAL_HUE = 1173;
export const SHADOW_HUE = 1908;
/** The shadow fire pit's three pieces, each a kind of its own, unlit; each lit is three on. */
export const FIRE_PIT = [0x3651, 0x3652, 0x3653] as const;

const southEast = (south: readonly Piece[], east: readonly Piece[]): readonly Facing[] => [
  ['South', south],
  ['East', east],
];

/** The crystal furniture, then the shadow furniture, as their tokens' boxes hold them. */
export const CRYSTAL_FURNITURE: readonly Furniture[] = [
  [
    'crystal altar deed',
    1076672,
    CRYSTAL_HUE,
    [
      [15778, 0, 0],
      [13826, 1, 1],
      [13828, 1, 0],
      [13827, 0, 1],
    ],
  ],
  [
    'crystal beggar statue deed',
    1076668,
    CRYSTAL_HUE,
    [],
    southEast([[0x35f8, 0, 0]], [[0x35f9, 0, 0]]),
  ],
  ['crystal brazier deed', 1076667, CRYSTAL_HUE, [[0x35ef, 0, 0]]],
  [
    'crystal bull statue deed',
    1076671,
    CRYSTAL_HUE,
    [],
    southEast(
      [
        [0x3601, 0, 0],
        [0x3600, 1, 0],
      ],
      [
        [0x35ff, 0, 0],
        [0x35fe, 0, 1],
      ],
    ),
  ],
  [
    'crystal runner statue deed',
    1076670,
    CRYSTAL_HUE,
    [],
    southEast([[0x35fd, 0, 0]], [[0x35fc, 0, 0]]),
  ],
  [
    'crystal supplicant statue deed',
    1076669,
    CRYSTAL_HUE,
    [],
    southEast([[0x35fb, 0, 0]], [[0x35fa, 0, 0]]),
  ],
  [
    'crystal table deed',
    1076673,
    CRYSTAL_HUE,
    [],
    southEast(
      [
        [0x3608, 0, 0],
        [0x3607, 1, 0],
      ],
      [
        [0x3606, 0, 0],
        [0x3605, 0, 1],
      ],
    ),
  ],
  ['crystal throne deed', 1076666, CRYSTAL_HUE, [], southEast([[0x35ed, 0, 0]], [[0x35ee, 0, 0]])],
];
export const SHADOW_FURNITURE: readonly Furniture[] = [
  [
    'fire demon statue deed',
    1076674,
    SHADOW_HUE,
    [],
    southEast([[0x364b, 0, 0]], [[0x369b, 0, 0]]),
  ],
  [
    'globe of sosaria deed',
    1076681,
    SHADOW_HUE,
    [
      [13912, 0, 1],
      [13911, 1, 1],
      [13913, 1, 0],
      [13921, 1, 1],
    ],
  ],
  ['obsidian pillar deed', 1076678, SHADOW_HUE, [[0x364f, 0, 0]]],
  ['obsidian rock deed', 1076677, SHADOW_HUE, [[0x364e, 0, 0]]],
  [
    'shadow altar deed',
    1076682,
    SHADOW_HUE,
    [],
    southEast(
      [
        [0x365b, 0, 0],
        [0x365a, 1, 0],
      ],
      [
        [0x369d, 0, 0],
        [0x369e, 0, 1],
      ],
    ),
  ],
  [
    'shadow banner deed',
    1076683,
    SHADOW_HUE,
    [],
    southEast(
      [
        [0x365d, 0, 0],
        [0x365c, 1, 0],
      ],
      [
        [0x365e, 0, 0],
        [0x365f, 0, 1],
      ],
    ),
  ],
  // Lit and put out from within three paces, its pieces three on (the 'shadow fire pit' kinds).
  [
    'shadow fire pit deed',
    1076680,
    SHADOW_HUE,
    [
      ['shadow fire pit 1', 1, 1],
      ['shadow fire pit 2', 0, 1],
      ['shadow fire pit 3', 1, 0],
    ],
  ],
  ['shadow pillar deed', 1076679, SHADOW_HUE, [[0x3650, 0, 0]]],
  ['spike column deed', 1076675, SHADOW_HUE, [[0x364c, 0, 0]]],
  ['spike post deed', 1076676, SHADOW_HUE, [], southEast([[0x364d, 0, 0]], [[0x369c, 0, 0]])],
];
export const ANNIVERSARY_FURNITURE: readonly Furniture[] = [
  ...CRYSTAL_FURNITURE,
  ...SHADOW_FURNITURE,
];

/** One of the earlier anniversaries: its year, the era and publish it came in, its season, and its words. */
export interface EarlierGift {
  readonly year: number;
  readonly since: EraKey;
  readonly publish: string;
  readonly season: Season;
  /** Where the season comes from, in a line. */
  readonly seasonSays: string;
  /** Its bag's or box's name by number (or in words, where the client has none), and the look and colour it is made in. */
  readonly bag: number | string;
  readonly graphic: number;
  readonly hue: number;
  /** Its words as given: in the pack, in the bank, and with no room in either (none where the game had none). */
  readonly told: readonly [pack: number, bank: number, none?: number];
}

const BAG = 0x0e76;
/** A gift ticket's words as it is given (the 12th anniversary's, which the 13th and 14th's are worded as). */
const TICKET_TOLD = [1113932, 1113933] as const;
export const EARLIER_GIFTS: readonly EarlierGift[] = [
  {
    year: 9,
    since: 'ml',
    publish: 'Publish 43',
    season: { from: [11, 9], days: 30 },
    seasonSays:
      "from Publish 43's second update, 9 November 2006; the notes give no end, so thirty days",
    bag: 1076788,
    graphic: 0x232a,
    hue: 0,
    told: [1076789, 1076787],
  },
  // The 10th (Publish 47, 24 September 2007: "All characters more than 30 days old will recieve some
  // anniversary goodies in their backpacks or bank boxes"): a gift box, "Happy 10th Anniversary!", with two
  // Heritage Tokens and a fireworks wand, given "by October 25, 2007"; its words as given are the client's
  // own of a reward placed in the pack (1073621) or the bank (1072224).
  {
    year: 10,
    since: 'ml',
    publish: 'Publish 47',
    season: { from: [9, 24], days: 31 },
    seasonSays: 'from Publish 47, 24 September 2007, to 25 October',
    bag: 'Happy 10th Anniversary!',
    graphic: 0x232a,
    hue: 0,
    told: [1073621, 1072224],
  },
  {
    year: 12,
    since: 'sa',
    publish: 'Publish 61',
    season: { from: [10, 9], days: 31 },
    seasonSays: 'from Publish 61, 9 October 2009, "till November 8th"',
    bag: 1113931,
    graphic: 0x14ef,
    hue: 0,
    told: TICKET_TOLD,
  },
  {
    year: 13,
    since: 'hs',
    publish: 'Publish 68.3',
    season: { from: [11, 4], days: 30 },
    seasonSays: 'from Publish 68.3, 4 November 2010; the notes give no end, so thirty days',
    bag: 1149922,
    graphic: 0x14ef,
    hue: 0,
    told: TICKET_TOLD,
  },
  {
    year: 14,
    since: 'hs',
    publish: 'Publish 72',
    season: { from: [9, 21], days: 41 },
    seasonSays: 'from Publish 72, 21 September 2011, "until October 31st"',
    bag: 1151617,
    graphic: 0x14ef,
    hue: 0,
    told: TICKET_TOLD,
  },
  {
    year: 15,
    since: 'hs',
    publish: 'Publish 78',
    season: { from: [9, 1], days: 30 },
    seasonSays: 'Publish 78: 1 to 30 September 2012',
    bag: 1153146,
    graphic: BAG,
    hue: 0,
    told: [1153147, 1153148, 1153149],
  },
  {
    year: 16,
    since: 'hs',
    publish: 'Publish 83',
    season: { from: [9, 15], days: 30 },
    seasonSays: 'Publish 83: 15 September to 14 October 2013',
    bag: 1154356,
    graphic: BAG,
    hue: 0,
    told: [1154357, 1154358, 1154359],
  },
  {
    year: 17,
    since: 'hs',
    publish: 'Publish 86',
    season: { from: [9, 1], days: 45 },
    seasonSays: 'Publish 86: 1 September to 15 October 2014',
    bag: 1155416,
    graphic: BAG,
    hue: 0,
    told: [1155417, 1155418, 1155419],
  },
];

/** The 12th, 13th and 14th anniversaries' tickets: each one's choices, its bag's name, and what the bag holds besides. */
export interface TicketChoice {
  readonly key: string;
  readonly cliloc: number;
  readonly kind: string;
}
export const TWELFTH_CHOICES: readonly TicketChoice[] = [
  { key: 'codex of virtue', cliloc: 1113919, kind: 'codex of virtue deed' },
  { key: 'silver sapling', cliloc: 1113924, kind: 'silver sapling replica' },
  { key: 'ultima banner', cliloc: 1113926, kind: 'ultima banner' },
  { key: 'mailbox', cliloc: 1113927, kind: 'mailbox' },
];
export const THIRTEENTH_CHOICES: readonly TicketChoice[] = [
  { key: 'white leather dye tub', cliloc: 1149900, kind: 'white leather dye tub' },
  { key: 'small grandfather clock', cliloc: 1149901, kind: 'small grandfather clock' },
  { key: 'large grandfather clock', cliloc: 1149902, kind: 'large grandfather clock' },
  { key: 'white grandfather clock', cliloc: 1149903, kind: 'white grandfather clock' },
  { key: 'display case south', cliloc: 1149904, kind: 'small display case south deed' },
  { key: 'display case east', cliloc: 1149909, kind: 'small display case east deed' },
  { key: 'ancient stone planter', cliloc: 1149905, kind: 'ancient stone planter' },
  { key: 'grecian planter', cliloc: 1149906, kind: 'grecian planter' },
  { key: 'modern stone planter', cliloc: 1149907, kind: 'modern stone planter' },
  { key: 'oak barrel planter', cliloc: 1149908, kind: 'oak barrel planter' },
];
/** The tickets: by kind, their year, choices and bag (the 13th's a green backpack). */
export const TICKETS: Readonly<
  Record<
    string,
    { year: number; choices: readonly TicketChoice[]; bag: number; graphic: number; hue: number }
  >
> = {
  'twelfth anniversary gift ticket': {
    year: 12,
    choices: TWELFTH_CHOICES,
    bag: 1113929,
    graphic: BAG,
    hue: 0,
  },
  'thirteenth anniversary gift ticket': {
    year: 13,
    choices: THIRTEENTH_CHOICES,
    bag: 1149867,
    graphic: 0x0e75,
    hue: 0x3f,
  },
  // Publish 72: "We have a few new items and included last years items for anyone that may of missed them."
  'fourteenth anniversary gift ticket': {
    year: 14,
    choices: THIRTEENTH_CHOICES,
    bag: 1151618,
    graphic: BAG,
    hue: 0,
  },
};

/** The 16th anniversary's plants, chosen from its plant deed: each one's words and looks south and east. */
export const SIXTEENTH_PLANTS: readonly {
  key: string;
  cliloc: number;
  graphic: number;
  east: number;
}[] = [
  { key: 'elephant ear dieffenbachia', cliloc: 1154458, graphic: 0x9962, east: 0x9963 },
  { key: 'japanese maple', cliloc: 1154459, graphic: 0x9969, east: 0x996a },
  { key: 'staghorn fern', cliloc: 1154460, graphic: 0x9964, east: 0x9965 },
  { key: 'enormous venus flytrap', cliloc: 1154462, graphic: 0x9967, east: 0x9968 },
];

/** The 15th anniversary cake: ten slices. */
export const CAKE_SLICES = 10;
/** A grandfather clock chimes on the hour to the players within ten paces: the louder at midnight, six, noon and eighteen. */
export const CHIME_RANGE = 10;
export const chimeOf = (hours: number): number =>
  hours === 0 || hours === 6 || hours === 12 || hours === 18 ? 1634 : 1635;
