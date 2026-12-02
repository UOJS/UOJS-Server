import type { EraKey, Thing } from '@uojs/server/scripting';
import { boardKind, materialOf } from '../../crafting/_materials.ts';

/**
 * The Community Collections of Mondain's Legacy, as data: the Vesper
 * Museum's donation box, the Moonglow Zoo's, and the twelve sections of the
 * Britain Library, each kept by its representative. Each says what it is
 * called, how many points its first tier takes and how many more each tier
 * after (`start`, `next`), how many it loses a day (`decay`), its highest
 * tier, what it takes and for how many points each (`donations`), what its
 * donors may have for their points (`rewards`), and what stands in the world
 * at each tier it reaches (`tiers`). The engine (index.ts) keeps the
 * points of each, on each facet, and does the rest.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

/** What a donation takes: gold from the pack, bank checks from it, pets of some kinds (by transferring them), or things that answer to a test. */
export type Takes =
  | { gold: true }
  | { checks: true }
  | { pets: readonly string[] }
  | { things: (thing: Thing) => boolean };

export interface Donation {
  /** What it is called in the donation window's tooltip, by the client's number. */
  readonly label: number;
  /** Its picture in the window, and that picture's colour. */
  readonly graphic: number;
  readonly hue?: number;
  /** Points for each one given (each gold coin, each board, each pet). */
  readonly points: number;
  readonly takes: Takes;
  /** Taken only from this expansion on: High Seas' lobsters and crabs. */
  readonly since?: EraKey;
}

export interface Reward {
  /** The kind of item given; or, for a title, the title by the client's number. */
  readonly item?: string;
  readonly title?: number;
  /** What it is called in the reward window's tooltip, by the client's number. */
  readonly label: number;
  readonly graphic: number;
  readonly hue?: number;
  readonly points: number;
  /** The colours it may be chosen in, where it may. */
  readonly hues?: readonly number[];
  /** Shown only to someone holding this quest who has not yet had it: the Cloak of Humility's replicas. */
  readonly quest?: string;
  /** Offered only from this expansion on: High Seas' Britannian galleon (Publish 69.5). */
  readonly since?: EraKey;
}

/** One thing that stands in the world at a tier: a graphic as scenery (named by words or the client's number, in a colour), or a creature of a kind, blessed and untamable. */
export interface Display {
  readonly graphic?: number;
  readonly creature?: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly hue?: number;
  readonly name?: string;
  readonly cliloc?: number;
  readonly weight?: number;
}

export interface CollectionDef {
  /** The name it is kept by: "vesper museum", "mace and blade". */
  readonly key: string;
  /** What it is called, for staff. */
  readonly title: string;
  /** Who keeps it: a box by its item kind, or a representative by creature kind. */
  readonly box?: string;
  readonly rep?: string;
  /** The rep's "Section Donation Representative" line. */
  readonly repLabel?: number;
  /** Only for friends of the library (game/quests/'s `libraryFriend`). */
  readonly libraryFriends?: true;
  readonly start: number;
  readonly next: number;
  readonly decay: number;
  readonly maxTier: number;
  readonly donations: readonly Donation[];
  readonly rewards: readonly Reward[];
  /** What stands at each tier, the first tier's first. */
  readonly tiers: readonly (readonly Display[])[];
}

// ---- what a donation takes ----

/** Not something special: no artifact, no quest item, no reward of a collection, no kind of its own beside those allowed. */
const ordinary = (thing: Thing, kinds: readonly string[] = []): boolean =>
  thing.data['artifact'] !== true &&
  !thing.questItem &&
  thing.data['collectionReward'] === undefined &&
  (thing.madeAs === undefined || kinds.includes(thing.madeAs));
/** Things of these looks (and a colour, if said: its own if not), and of no kind of their own but those named. */
const looks =
  (graphics: readonly number[], options: { hue?: number; kinds?: readonly string[] } = {}) =>
  (thing: Thing): boolean =>
    graphics.includes(thing.graphic) &&
    thing.hue === (options.hue ?? 0) &&
    materialOf(thing) === undefined &&
    ordinary(thing, options.kinds);
/** Things of a scripted kind (a coloured ingot, a potion). */
const kind =
  (name: string) =>
  (thing: Thing): boolean =>
    (thing.kind === name || thing.madeAs === name) && !thing.questItem;

const GOLD: Donation = { label: 1073116, graphic: 0xeef, points: 0.06666, takes: { gold: true } };
const CHECK: Donation = {
  label: 1075013,
  graphic: 0x14f0,
  hue: 0x34,
  points: 0.06666,
  takes: { checks: true },
};
const thing = (
  label: number,
  graphic: number,
  points: number,
  test: (thing: Thing) => boolean,
  hue?: number,
): Donation => ({ label, graphic, points, takes: { things: test }, ...(hue ? { hue } : {}) });
const BOOKS: readonly Donation[] = [
  thing(1074906, 0xfef, 3, looks([0xfef])), // a brown book
  thing(1074906, 0xff0, 3, looks([0xff0])), // a tan book
];
const BOARDS = [0x1bd7, 0x1bda];
/** Boards of a coloured wood: those sawn of its logs (its own kind of board), and plain boards of its colour. */
const wood = (name: string, hue: number): ((thing: Thing) => boolean) => {
  const sawn = kind(boardKind(name));
  const coloured = looks(BOARDS, { hue });
  return (one) => sawn(one) || coloured(one);
};
/** Boards: plain, and of the coloured woods. */
const WOOD: readonly Donation[] = [
  thing(1015101, 0x1bd7, 1, looks(BOARDS)),
  thing(1075052, 0x1bd7, 3, wood('oak', 0x7da), 0x7da),
  thing(1075053, 0x1bd7, 6, wood('ash', 0x4a7), 0x4a7),
  thing(1075054, 0x1bd7, 9, wood('yew', 0x4a8), 0x4a8),
  thing(1075062, 0x1bd7, 12, wood('heartwood', 0x4a9), 0x4a9),
  thing(1075055, 0x1bd7, 24, wood('bloodwood', 0x4aa), 0x4aa),
  thing(1075056, 0x1bd7, 48, wood('frostwood', 0x47f), 0x47f),
];
/** A blank scroll, of either of its looks. */
const BLANK_SCROLL = thing(1044377, 0xef3, 1, looks([0xef3, 0xe34]));
const INGOTS = [0x1bf2, 0x1bef];
const pet = (label: number, graphic: number, points: number, kinds: string[], hue?: number) => ({
  label,
  graphic,
  points,
  takes: { pets: kinds },
  ...(hue ? { hue } : {}),
});

// ---- the Vesper Museum ----

const VESPER_CLOTHES = [0x581, 0x278, 0x318, 0x2ff];
const VESPER_GOWNS = [0x229, 0x18e, 0x215, 0xf5];
const VESPER_CLOAKS = [0x281, 0x173, 0x581, 0x300];
const VESPER_JEWELS = [0x2a, 0x27d, 0xf7, 0x236];
const VESPER_HATS = [0x281, 0x173, 0x581, 0x300];

const museum: CollectionDef = {
  key: 'vesper museum',
  title: 'The Vesper Museum',
  box: 'vesper donation box',
  start: 10_000_000,
  next: 5_000_000,
  decay: 100_000,
  maxTier: 12,
  donations: [
    GOLD,
    CHECK,
    ...WOOD,
    thing(1044172, 0x1055, 2, looks([0x1055, 0x1056])), // hinge
    thing(1075057, 0x10e7, 2, looks([0x10e7, 0x10e6])), // scorp
    thing(1075058, 0x10e4, 2, looks([0x10e4, 0x10e5])), // draw knife
    thing(1075059, 0x1030, 4, looks([0x1030, 0x1031])), // jointing plane
    thing(1075060, 0x102c, 4, looks([0x102c, 0x102d])), // moulding plane
    thing(1075061, 0x1032, 4, looks([0x1032, 0x1033])), // smoothing plane
  ],
  rewards: [
    {
      item: 'shepherds crook of humility',
      label: 1075791,
      graphic: 0xe81,
      points: 5000,
      quest: 'community service museum',
    },
    {
      item: 'odrics robe',
      label: 1073250,
      graphic: 0x1f03,
      hue: 0x581,
      points: 100_000,
      hues: VESPER_CLOTHES,
    },
    {
      item: 'malabelles dress',
      label: 1073251,
      graphic: 0x1516,
      hue: 0x229,
      points: 100_000,
      hues: VESPER_GOWNS,
    },
    {
      item: 'baron lenshires cloak',
      label: 1073252,
      graphic: 0x1515,
      hue: 0x281,
      points: 100_000,
      hues: VESPER_CLOAKS,
    },
    {
      item: 'adranath',
      label: 1073253,
      graphic: 0x1541,
      hue: 0x555,
      points: 100_000,
      hues: VESPER_CLOAKS,
    },
    { title: 1073235, label: 1073637, graphic: 0xff1, points: 100_000 }, // Vesper Museum Contributor
    {
      item: 'vesper collection ring',
      label: 1073234,
      graphic: 0x108a,
      hue: 0x2a,
      points: 200_000,
      hues: VESPER_JEWELS,
    },
    {
      item: 'vesper collection necklace',
      label: 1073234,
      graphic: 0x1088,
      hue: 0x2a,
      points: 200_000,
      hues: VESPER_JEWELS,
    },
    {
      item: 'vesper collection bracelet',
      label: 1073234,
      graphic: 0x1086,
      hue: 0x2a,
      points: 200_000,
      hues: VESPER_JEWELS,
    },
    {
      item: 'vesper collection earrings',
      label: 1073234,
      graphic: 0x1087,
      hue: 0x2a,
      points: 200_000,
      hues: VESPER_JEWELS,
    },
    { title: 1073236, label: 1073638, graphic: 0xff1, points: 200_000 }, // Distinguished Vesper Museum Contributor
    { item: 'lord british throne deed', label: 1073243, graphic: 0x1f23, points: 350_000 },
    { item: 'vesper troll statuette', label: 1073242, graphic: 0x20e9, points: 350_000 },
    { item: 'vesper crystal ball statuette', label: 1073244, graphic: 0xe2d, points: 350_000 },
    { item: 'vesper devourer statuette', label: 1073245, graphic: 0x2623, points: 350_000 },
    { item: 'vesper snow lady statuette', label: 1075016, graphic: 0x276c, points: 350_000 },
    { item: 'vesper golem statuette', label: 1075017, graphic: 0x2610, points: 350_000 },
    { item: 'vesper exodus overseer statuette', label: 1075018, graphic: 0x260c, points: 350_000 },
    { item: 'vesper juka lord statuette', label: 1075019, graphic: 0x25fc, points: 350_000 },
    { item: 'vesper meer captain statuette', label: 1075020, graphic: 0x25fa, points: 350_000 },
    { item: 'vesper meer eternal statuette', label: 1075021, graphic: 0x25f8, points: 350_000 },
    { item: 'vesper solen queen statuette', label: 1075022, graphic: 0x2602, points: 350_000 },
    { title: 1073237, label: 1073639, graphic: 0xff1, points: 350_000 }, // Honored Vesper Museum Contributor
    { item: 'minaxs armor', label: 1073257, graphic: 0x1c02, hue: 0x281, points: 550_000 },
    {
      item: 'gypsy headdress',
      label: 1073254,
      graphic: 0x1544,
      hue: 0x453,
      points: 550_000,
      hues: VESPER_HATS,
    },
    {
      item: 'nystuls wizards hat',
      label: 1073255,
      graphic: 0x1718,
      hue: 0x453,
      points: 550_000,
      hues: VESPER_HATS,
    },
    {
      item: 'jester hat of chuckles',
      label: 1073256,
      graphic: 0x171c,
      hue: 0x453,
      points: 550_000,
      hues: VESPER_HATS,
    },
    { item: 'keeoneans chain mail', label: 1073264, graphic: 0x13bf, hue: 0x84e, points: 550_000 },
    { title: 1073238, label: 1073640, graphic: 0xff1, points: 550_000 }, // Prominent Vesper Museum Contributor
    { item: 'clainins spellbook', label: 1073262, graphic: 0xefa, hue: 0x84d, points: 800_000 },
    { item: 'vesper order shield', label: 1073258, graphic: 0x1bc4, hue: 0x835, points: 800_000 },
    { item: 'vesper chaos shield', label: 1073259, graphic: 0x1bc3, hue: 0xfa, points: 800_000 },
    { item: 'blackthorns kryss', label: 1073260, graphic: 0x1401, hue: 0x5e5, points: 800_000 },
    { item: 'sword of justice', label: 1073261, graphic: 0x13b9, hue: 0x47e, points: 800_000 },
    { item: 'geoffreys axe', label: 1073263, graphic: 0xf45, hue: 0x21, points: 800_000 },
    {
      item: 'vesper special achievement replica',
      label: 1073265,
      graphic: 0x2d4e,
      points: 800_000,
    },
    { title: 1073239, label: 1073641, graphic: 0xff1, points: 800_000 }, // Eminent Vesper Museum Contributor
  ],
  // The museum's cellar fills a corner at a time.
  tiers: [
    [
      { graphic: 0x2252, x: 2924, y: 979, z: -18 }, // a book of chivalry
      { graphic: 0x26cf, x: 2923, y: 980, z: -18 }, // a longsword
      { graphic: 0x2662, x: 2924, y: 978, z: -18, name: 'Crisp White Shirt' },
    ],
    [
      { graphic: 0xf8f, x: 2921, y: 972, z: -17 }, // grave dust
      { graphic: 0xf8e, x: 2921, y: 972, z: -17 }, // nox crystal
      { graphic: 0xf91, x: 2921, y: 972, z: -17 },
      { graphic: 0x2253, x: 2922, y: 972, z: -18 }, // a necromancer's spellbook
      { graphic: 0x2260, x: 2923, y: 972, z: -18 }, // Animate Dead
      { graphic: 0x2265, x: 2923, y: 972, z: -18 }, // Horrific Beast
      { graphic: 0x226c, x: 2923, y: 971, z: -20 }, // Vampiric Embrace
      { graphic: 0xfdd, x: 2922, y: 971, z: -21 },
      { graphic: 0xfde, x: 2923, y: 971, z: -21 },
    ],
    [
      { graphic: 0x1f9f, x: 2919, y: 985, z: -16 }, // a jester suit
      { graphic: 0xe74, x: 2919, y: 984, z: -11, cliloc: 1073424, hue: 0x113, weight: 50 },
      { graphic: 0x171c, x: 2919, y: 983, z: -13, hue: 0x113 }, // a jester hat
    ],
    [
      { graphic: 0xd25, x: 2916, y: 984, z: -13 },
      { graphic: 0x20d9, x: 2916, y: 982, z: -12, name: 'Gargoyle' },
      { graphic: 0x2132, x: 2914, y: 982, z: -9 },
      { graphic: 0x25b6, x: 2913, y: 982, z: -13 },
      { graphic: 0x25b6, x: 2913, y: 982, z: -13 },
      { graphic: 0x222e, x: 2915, y: 983, z: -14 },
      { graphic: 0x2211, x: 2914, y: 984, z: -13 },
    ],
    [
      { graphic: 0xe30, x: 2911, y: 983, z: -12, cliloc: 1073421, weight: 10 },
      { graphic: 0x2937, x: 2911, y: 984, z: -13, cliloc: 1073422 },
      { graphic: 0x12aa, x: 2911, y: 985, z: -14, cliloc: 1073423 },
      { graphic: 0xeaf, x: 2910, y: 985, z: -21, weight: 5 },
      { graphic: 0xeae, x: 2910, y: 986, z: -21, weight: 5 },
    ],
    [
      { graphic: 0x27a3, x: 2910, y: 966, z: -17 }, // a tessen
      { graphic: 0x27ac, x: 2910, y: 965, z: -17 }, // shuriken
      { graphic: 0x2855, x: 2910, y: 964, z: -16, weight: 5 },
      { graphic: 0x241d, x: 2910, y: 963, z: -20, weight: 5 },
      { graphic: 0x2409, x: 2910, y: 963, z: -17 },
      { graphic: 0x2416, x: 2909, y: 965, z: -17 },
    ],
    [
      { graphic: 0x3069, x: 2914, y: 964, z: -21 },
      { graphic: 0x306a, x: 2913, y: 964, z: -21 },
      { graphic: 0x306b, x: 2912, y: 964, z: -21 },
      { graphic: 0x3089, x: 2913, y: 966, z: -21 }, // an elven loveseat, facing east
      { graphic: 0x3088, x: 2914, y: 966, z: -21 },
      { graphic: 0x2cfc, x: 2912, y: 963, z: -21 },
      { graphic: 0x2d74, x: 2914, y: 963, z: -21, cliloc: 1073425 },
    ],
    [
      { graphic: 0x2, x: 2905, y: 970, z: -15 },
      { graphic: 0x3, x: 2905, y: 969, z: -15 },
      { graphic: 0x1bc4, x: 2905, y: 971, z: -17 }, // an order shield
      { graphic: 0x1579, x: 2904, y: 971, z: -21 },
      { graphic: 0x1613, x: 2908, y: 969, z: -21 },
      { graphic: 0x1614, x: 2908, y: 968, z: -21 },
    ],
    [
      { graphic: 0x1526, x: 2905, y: 976, z: -15 },
      { graphic: 0x1527, x: 2905, y: 975, z: -15 },
      { graphic: 0x151a, x: 2905, y: 972, z: -21 },
      { graphic: 0x151a, x: 2905, y: 977, z: -21 },
      { graphic: 0x151a, x: 2908, y: 972, z: -21 },
      { graphic: 0x151a, x: 2908, y: 977, z: -21 },
      { graphic: 0x1514, x: 2904, y: 975, z: -17 },
    ],
    [
      { graphic: 0x15c5, x: 2904, y: 982, z: -21 },
      { graphic: 0x15c5, x: 2904, y: 979, z: -21 },
      { graphic: 0x157b, x: 2904, y: 981, z: -21 },
      { graphic: 0x14e3, x: 2905, y: 980, z: -21 },
      { graphic: 0x14e4, x: 2905, y: 981, z: -21 },
      { graphic: 0x14e5, x: 2906, y: 981, z: -21 },
      { graphic: 0x14e6, x: 2906, y: 980, z: -21 },
      { graphic: 0x1bc3, x: 2905, y: 978, z: -19 }, // a chaos shield
    ],
    [
      { graphic: 0x1c02, x: 2912, y: 976, z: -16, hue: 0x497 }, // a woman's studded tunic
      { graphic: 0x1ea8, x: 2913, y: 973, z: -13, hue: 0x497 },
      { graphic: 0x20f8, x: 2913, y: 975, z: -11, hue: 0x113 },
      { graphic: 0x20e9, x: 2912, y: 974, z: -11, name: 'Troll' },
      { graphic: 0x2607, x: 2913, y: 974, z: -11 },
      { graphic: 0x25f9, x: 2912, y: 975, z: -11 },
    ],
    [
      { graphic: 0x1d8a, x: 2915, y: 976, z: -13 },
      { graphic: 0x1d8b, x: 2916, y: 976, z: -13 },
      { graphic: 0x234d, x: 2915, y: 975, z: -10 },
      { graphic: 0x1718, x: 2915, y: 974, z: -13 }, // a wizard's hat
    ],
  ],
};

// ---- the Moonglow Zoo ----

const ZOO_HUES = [0x555, 0xae, 0x94, 0x278, 0x32, 0x28, 0x327, 0x41a];
const ZOO_STATUETTE_HUES = [0x34, 0x1c2, 0x2a3];
const ROYAL = 0x109;
const royal = (item: string, label: number, graphic: number): Reward => ({
  item,
  label,
  graphic,
  hue: ROYAL,
  points: 550_000,
});
const zooStatuette = (item: string, label: number, graphic: number, hued = true): Reward => ({
  item,
  label,
  graphic,
  points: 350_000,
  ...(hued ? { hue: 0x34, hues: ZOO_STATUETTE_HUES } : {}),
});
const zooMember = (item: string, graphic: number): Reward => ({
  item,
  label: 1073221,
  graphic,
  hue: 0x555,
  points: 100_000,
  hues: ZOO_HUES,
});
const ZOO_Z = 23;
const zooBeast = (creature: string, x: number, y: number): Display => ({
  creature,
  x,
  y,
  z: ZOO_Z,
});

const zoo: CollectionDef = {
  key: 'moonglow zoo',
  title: 'The Moonglow Zoo',
  box: 'moonglow donation box',
  start: 1_000_000,
  next: 500_000,
  decay: 100_000,
  maxTier: 10,
  donations: [
    GOLD,
    CHECK,
    pet(1073118, 0x25d0, 30, ['direwolf']),
    pet(1073118, 0x25d3, 30, ['timberwolf']),
    pet(1073118, 0x25d1, 30, ['greywolf']),
    pet(1073118, 0x25d2, 30, ['whitewolf']),
    pet(1073117, 0x20e8, 45, ['slime']),
    pet(1073120, 0x20e1, 45, ['polarbear']),
    // A nightmare or a unicorn is taken as a kirin is; a beetle or a rune beetle as a fire beetle; a dragon as a drake.
    pet(1074821, 0x25a0, 250, ['kirin', 'nightmare', 'unicorn']),
    pet(1074821, 0x21f1, 250, ['firesteed']),
    pet(1074821, 0x2619, 250, ['swampdragon']),
    pet(1074820, 0x260f, 300, ['firebeetle', 'beetle', 'runebeetle'], 0x489),
    pet(1073119, 0x20d6, 400, ['drake', 'dragon']),
    pet(1073121, 0x2d95, 550, ['reptalon']),
  ],
  rewards: [
    {
      item: 'for the life of britannia sash',
      label: 1075792,
      graphic: 0x1541,
      points: 5000,
      quest: 'community service zoo',
    },
    zooMember('zoo member cloak', 0x1515),
    zooMember('zoo member robe', 0x1f03),
    zooMember('zoo member skirt', 0x1f01),
    zooMember('zoo member body sash', 0x1541),
    zooMember('zoo member thigh boots', 0x1711),
    zooMember('zoo member floppy hat', 0x1713),
    zooMember('zoo member bonnet', 0x1719),
    { title: 1073201, label: 1073624, graphic: 0xff1, points: 100_000 }, // Britannia Zoo Contributor
    { item: 'quagmire statue', label: 1073195, graphic: 0x2614, points: 200_000 },
    { item: 'bake kitsune statue', label: 1073189, graphic: 0x2763, points: 200_000 },
    { item: 'wolf statue', label: 1073190, graphic: 0x25d3, points: 200_000 },
    { item: 'changeling statue', label: 1073191, graphic: 0x2d8a, points: 200_000 },
    { item: 'reptalon statue', label: 1073192, graphic: 0x2d95, points: 200_000 },
    { item: 'polar bear statue', label: 1073193, graphic: 0x20e1, points: 200_000 },
    { item: 'snake statue', label: 1073194, graphic: 0x25c2, points: 200_000 },
    { title: 1073202, label: 1073627, graphic: 0xff1, points: 200_000 }, // Distinguished Britannia Zoo Contributor
    zooStatuette('silver steed zoo statuette', 1073219, 0x259d, false),
    zooStatuette('quagmire zoo statuette', 1074848, 0x2614),
    zooStatuette('bake kitsune zoo statuette', 1074849, 0x2763),
    zooStatuette('dire wolf zoo statuette', 1073196, 0x25d0),
    zooStatuette('crane zoo statuette', 1073197, 0x2764, false),
    zooStatuette('polar bear zoo statuette', 1074851, 0x20e1),
    zooStatuette('changeling zoo statuette', 1074850, 0x2d8a),
    zooStatuette('reptalon zoo statuette', 1074852, 0x2d95),
    { title: 1073203, label: 1073628, graphic: 0xff1, points: 350_000 }, // Honored Britannia Zoo Contributor
    royal('royal zoo leather legs', 1073222, 0x13cb),
    royal('royal zoo leather gloves', 1073222, 0x13c6),
    royal('royal zoo leather gorget', 1073222, 0x13c7),
    royal('royal zoo leather arms', 1073222, 0x13cd),
    royal('royal zoo leather chest', 1073222, 0x13cc),
    royal('royal zoo leather female chest', 1073222, 0x1c06),
    royal('royal zoo studded legs', 1073223, 0x13da),
    royal('royal zoo studded gloves', 1073223, 0x13d5),
    royal('royal zoo studded gorget', 1073223, 0x13d6),
    royal('royal zoo studded arms', 1073223, 0x13dc),
    royal('royal zoo studded chest', 1073223, 0x13db),
    royal('royal zoo studded female chest', 1073223, 0x1c02),
    royal('royal zoo plate legs', 1073224, 0x1411),
    royal('royal zoo plate gloves', 1073224, 0x1414),
    royal('royal zoo plate gorget', 1073224, 0x1413),
    royal('royal zoo plate arms', 1073224, 0x1410),
    royal('royal zoo plate chest', 1073224, 0x1415),
    royal('royal zoo plate female chest', 1073224, 0x1c04),
    royal('royal zoo plate helm', 1073224, 0x1412),
    { title: 1073204, label: 1073629, graphic: 0xff1, points: 550_000 }, // Prominent Britannia Zoo Contributor
    {
      item: 'special achievement zoo statuette',
      label: 1073226,
      graphic: 0x2ff6,
      hue: ROYAL,
      points: 800_000,
    },
    { title: 1073205, label: 1073630, graphic: 0xff1, points: 800_000 }, // Eminent Britannia Zoo Contributor
    { title: 1073206, label: 1073631, graphic: 0xff1, points: 800_000 }, // Royal Subject of the Britannia Zoo
  ],
  // The zoo's pens fill as it grows: each creature blessed, and no one's to tame.
  tiers: [
    [zooBeast('crane', 4500, 1382)],
    [
      zooBeast('direwolf', 4494, 1370),
      zooBeast('direwolf', 4494, 1360),
      zooBeast('whitewolf', 4491, 1366),
      zooBeast('whitewolf', 4497, 1366),
      zooBeast('greywolf', 4497, 1366),
    ],
    [
      zooBeast('quagmire', 4483, 1392),
      zooBeast('bogthing', 4486, 1385),
      zooBeast('plaguebeast', 4486, 1379),
    ],
    [zooBeast('polarbear', 4513, 1395), zooBeast('polarbear', 4508, 1393)],
    [zooBeast('yamandon', 4498, 1393)],
    [zooBeast('changeling', 4518, 1358)],
    [zooBeast('wyvern', 4512, 1381)],
    [zooBeast('dragon', 4511, 1372), zooBeast('drake', 4516, 1371)],
    [zooBeast('reptalon', 4530, 1387)],
    [zooBeast('silversteed', 4506, 1358)],
  ],
};

// ---- the Britain Library ----

const FRIEND_HUES = [0x1e0, 0x190, 0x151];
const FURNISHING_HUES = [0x0, 0x1c2, 0x320, 0x190, 0x1e0];
const friend = (item: string, label: number, graphic: number): Reward => ({
  item,
  label,
  graphic,
  hue: 0x190,
  points: 100_000,
  hues: FRIEND_HUES,
});
const furnishing = (item: string, label: number, graphic: number, points: number): Reward => ({
  item,
  label,
  graphic,
  hue: 0x1c2,
  points,
  hues: FURNISHING_HUES,
});
const talisman = (item: string, label: number, graphic: number): Reward => ({
  item,
  label,
  graphic,
  points: 550_000,
});

/** What every section of the library gives, with its own glasses at the end. */
function libraryRewards(glasses: Reward): Reward[] {
  return [
    friend('library friend body sash', 1073346, 0x1541),
    friend('library friend feathered hat', 1073347, 0x171a),
    friend('library friend surcoat', 1073348, 0x1ffd),
    friend('library friend pants', 1073349, 0x1539),
    friend('library friend cloak', 1073350, 0x1515),
    friend('library friend doublet', 1073351, 0x1f7b),
    friend('library friend skirt', 1073352, 0x1537),
    { title: 1073341, label: 1073859, graphic: 0xff1, points: 100_000 }, // Britain Public Library Contributor
    furnishing('library friend lantern', 1073339, 0xa25, 200_000),
    furnishing('library friend reading chair', 1073340, 0x2deb, 200_000),
    { title: 1073342, label: 1073860, graphic: 0xff1, points: 200_000 }, // Distinguished Library Contributor
    furnishing('sherry the mouse quotes', 1073300, 0xfbd, 350_000),
    furnishing('wyrd beastmaster quotes', 1073310, 0xfbd, 350_000),
    furnishing('mercenary justin quotes', 1073317, 0xfbd, 350_000),
    furnishing('heigel of moonglow quotes', 1073327, 0xfbd, 350_000),
    furnishing('trader horace quotes', 1073338, 0xfbd, 350_000),
    { title: 1073343, label: 1073861, graphic: 0xff1, points: 350_000 }, // Honored Library Contributor
    talisman('treatise on alchemy talisman', 1073353, 0x2f58),
    talisman('primer on arms talisman', 1073354, 0x2f59),
    talisman('my book talisman', 1073355, 0x2f5a),
    talisman('talking to wisps talisman', 1073356, 0x2f5b),
    talisman('grammar of orchish talisman', 1073358, 0x2f59),
    talisman('birds of britannia talisman', 1073359, 0x2f5a),
    talisman('life of a traveling minstrel talisman', 1073360, 0x2f5a),
    { title: 1073344, label: 1073862, graphic: 0xff1, points: 550_000 }, // Prominent Library Contributor
    { title: 1073345, label: 1073863, graphic: 0xff1, points: 800_000 }, // Eminent Library Contributor
    glasses,
  ];
}
const glasses = (item: string, label: number, hue: number): Reward => ({
  item,
  label,
  graphic: 0x2fb8,
  points: 800_000,
  ...(hue ? { hue } : {}),
});

/** A section of the library: ten million points for its one tier, a hundred thousand lost a day, its friends' alone. */
const section = (
  key: string,
  title: string,
  rep: string,
  repLabel: number,
  donations: readonly Donation[],
  rewards: readonly Reward[],
  tier: readonly Display[] = [],
): CollectionDef => ({
  key,
  title,
  rep,
  repLabel,
  libraryFriends: true,
  start: 10_000_000,
  next: 0,
  decay: 100_000,
  maxTier: 1,
  donations: [GOLD, CHECK, ...donations],
  rewards,
  tiers: [tier],
});
const at = (
  graphic: number,
  x: number,
  y: number,
  z: number,
  more: Partial<Display> = {},
): Display => ({
  graphic,
  x,
  y,
  z,
  ...more,
});

const library: readonly CollectionDef[] = [
  section(
    'mace and blade',
    'The Mace and Blade section (Talbart)',
    'maceandblade',
    1073449,
    [
      ...BOOKS,
      thing(1074907, 0x1b73, 9, looks([0x1b73, 0x1b72])), // a buckler
      thing(1074908, 0xf47, 9, looks([0xf47, 0xf48])), // a battle axe
    ],
    libraryRewards(glasses('mace and shield glasses', 1073381, 0x1dd)),
    [
      at(0x1508, 1409, 1610, 30), // decorative armour
      at(0xe94, 1409, 1610, 30), // a cannon
      at(0xe95, 1410, 1610, 30),
      at(0xe96, 1411, 1610, 30),
    ],
  ),
  section(
    'folded steel',
    'The Folded Steel section (Arabella)',
    'foldedsteel',
    1073448,
    [
      ...BOOKS,
      thing(1074913, 0x27a8, 8, looks([0x27a8, 0x27f3])), // a bokuto
      thing(1074914, 0x27a9, 22, looks([0x27a9, 0x27f4])), // a daisho
      thing(1074915, 0x27a2, 27, looks([0x27a2, 0x27ed])), // a no-dachi
      thing(1070814, 0x238c, 30, looks([0x238c])), // a book of Bushido
    ],
    libraryRewards(glasses('folded steel glasses', 1073380, 0x47e)),
  ),
  section(
    'trades',
    'The Trades section (Bonnie)',
    'trades',
    1073438,
    [
      ...BOOKS,
      thing(1074904, 0x1bf2, 1, looks(INGOTS)), // iron ingots
      thing(1074916, 0x1bf2, 2, kind('dull copper ingots'), 0x973),
      thing(1074917, 0x1bf2, 4, kind('shadow iron ingots'), 0x966),
      thing(1074918, 0x1bf2, 8, kind('copper ingots'), 0x96d),
      thing(1074919, 0x1bf2, 12, kind('bronze ingots'), 0x972),
      thing(1074920, 0x1bf2, 18, kind('golden ingots'), 0x8a5),
      thing(1074921, 0x1bf2, 24, kind('agapite ingots'), 0x979),
      thing(1074922, 0x1bf2, 31, kind('verite ingots'), 0x89f),
      thing(1074923, 0x1bf2, 39, kind('valorite ingots'), 0x8ab),
      thing(1074929, 0x1081, 2, looks([0x1081, 0x1082])), // cut leather
      thing(1074930, 0x1081, 5, kind('spined leather'), 0x8ac),
      thing(1074931, 0x1081, 10, kind('horned leather'), 0x845),
      thing(1074932, 0x1081, 15, kind('barbed leather'), 0x851),
      // Hides, where hides belong: the coloured ones taken as hides, not as leather.
      thing(1074924, 0x1079, 2, looks([0x1079, 0x1078])),
      thing(1074925, 0x1079, 5, kind('spined hides'), 0x8ac),
      thing(1074926, 0x1079, 10, kind('horned hides'), 0x845),
      thing(1074927, 0x1079, 15, kind('barbed hides'), 0x851),
    ],
    libraryRewards(glasses('trades glasses', 1073362, 0)),
    [
      at(0x1865, 1417, 1590, 30), // a dishing stump
      at(0xe86, 1414, 1588, 47), // a pickaxe
      at(0xf9d, 1414, 1592, 42), // a sewing kit
      at(0x1eb7, 1415, 1588, 47), // an empty tool box
      at(0x1eb7, 1417, 1592, 46, { weight: 5 }), // silver wire
      at(0x1eb7, 1417, 1592, 47, { weight: 5 }), // gold wire
      at(0x1bf6, 1416, 1592, 44), // silver ingots
    ],
  ),
  section(
    'arts',
    'The Arts section (Zorda)',
    'artssection',
    1073439,
    [
      thing(1044352, 0xfbf, 1, looks([0xfbf, 0xfc0], { kinds: ['scribes pen'] })), // a scribe's pen
      BLANK_SCROLL,
      thing(1023969, 0xf81, 1, looks([0xf81])), // fertile dirt
      ...WOOD,
      ...BOOKS,
    ],
    [
      {
        item: 'special printing of virtue',
        label: 1075793,
        graphic: 0xff2,
        points: 5000,
        quest: 'community service library',
      },
      ...libraryRewards(glasses('glasses of the arts', 1073363, 0x73)),
    ],
    [
      at(0xf66, 1417, 1602, 30), // an easel with a canvas
      at(0xb6b, 1417, 1606, 30), // a table
      at(0xb6d, 1417, 1605, 30),
      at(0xb6c, 1417, 1604, 30),
      at(0x28dc, 1417, 1604, 36), // a bonsai tree
      at(0xe29, 1417, 1605, 37), // bottles
      at(0xe28, 1417, 1605, 36),
      at(0xe2c, 1417, 1606, 37),
      at(0xfbf, 1417, 1606, 36), // pen and ink
      at(0xfbe, 1418, 1606, 42, { name: 'A Cookbook', weight: 5 }),
    ],
  ),
  section(
    'songs of note',
    'The Songs of Note section (Xanthe)',
    'songsofnote',
    1073450,
    [
      ...BOOKS,
      thing(1015116, 0xe9c, 8, looks([0xe9c])), // drums
      thing(1015117, 0xeb3, 8, looks([0xeb3, 0xeb4])), // a lute
    ],
    libraryRewards(glasses('lyrical glasses', 1073382, 0x47f)),
  ),
  section(
    'understanding animals',
    'The Understanding Animals section (Margo)',
    'understandinganimals',
    1073447,
    [
      ...BOOKS,
      thing(1015110, 0xe81, 7, looks([0xe81, 0xe82], { kinds: ['shepherds crook'] })),
      thing(
        1053137,
        0x26b4,
        20,
        (one) => one.graphic === 0x26b4 && one.hue === 0x66d && ordinary(one, ['red scales']),
      ), // red scales
    ],
    libraryRewards(glasses('anthropomorphist glasses', 1073379, 0x80)),
    [
      at(0x1373, 1415, 1593, 67), // a brush
      at(0xfb6, 1415, 1595, 50), // horseshoes
      at(0x1375, 1416, 1593, 67), // a bridle
      at(0x1372, 1417, 1593, 67), // a brush
      at(0x1378, 1417, 1595, 50), // horse barding
      at(0x1379, 1417, 1594, 50),
      at(0xe81, 1417, 1597, 58), // a shepherd's crook
    ],
  ),
  section(
    'light and might',
    'The Light and Might section (Corey)',
    'lightandmight',
    1073446,
    [...BOOKS, thing(1061666, 0x2252, 12, looks([0x2252]))], // a book of chivalry
    libraryRewards(glasses('light of way glasses', 1073378, 0x256)),
  ),
  section(
    'oil and oubliette',
    'The Oil and Oubliette section (Odell)',
    'oilandoubliette',
    1073445,
    [
      thing(1023978, 0xf8a, 1, looks([0xf8a])), // pig iron
      thing(1023983, 0xf8f, 1, looks([0xf8f])), // grave dust
      thing(1023982, 0xf8e, 1, looks([0xf8e])), // nox crystal
      thing(1023965, 0xf7d, 1, looks([0xf7d])), // daemon blood
      thing(1023960, 0xf78, 1, looks([0xf78])), // a bat wing
      ...BOOKS,
      thing(1074909, 0x2253, 12, looks([0x2253], { kinds: ['spellbook'] })), // a necromancer's book
    ],
    libraryRewards(glasses('necromantic glasses', 1073377, 0x22d)),
  ),
  section(
    'wizards compendium',
    "The Wizard's Compendium section (Filbert)",
    'wizardscompendium',
    1073442,
    [
      BLANK_SCROLL,
      thing(1015001, 0xf7a, 1, looks([0xf7a])), // black pearl
      thing(1015004, 0xf7b, 1, looks([0xf7b])), // blood moss
      thing(1015021, 0xf84, 1, looks([0xf84])), // garlic
      thing(1015009, 0xf85, 1, looks([0xf85])), // ginseng
      thing(1015013, 0xf86, 1, looks([0xf86])), // mandrake root
      thing(1015016, 0xf88, 1, looks([0xf88])), // nightshade
      thing(1015025, 0xf8c, 1, looks([0xf8c])), // sulfurous ash
      thing(1015007, 0xf8d, 1, looks([0xf8d])), // spiders' silk
      ...BOOKS,
      // A mage's spellbook with no spell in it.
      thing(
        1011419,
        0xefa,
        10,
        (one) =>
          looks([0xefa], { kinds: ['spellbook'] })(one) && one.engine.spellsIn(one).length === 0,
      ),
    ],
    libraryRewards(glasses('wizards crystal glasses', 1073374, 0x2b0)),
    [
      at(0x1718, 1410, 1603, 57), // a wizard's hat
      at(0xe2d, 1410, 1604, 57, { weight: 10 }), // a crystal ball
      at(0xe3b, 1408, 1603, 63), // a spellbook
      at(0xf84, 1408, 1603, 62), // garlic
    ],
  ),
  section(
    'britannias waters',
    "The Britannia's Waters section (Sam)",
    'britanniawaters',
    1073440,
    [
      thing(1075087, 0x97a, 0.25, looks([0x97a])), // raw fish steaks
      thing(1074939, 0x9cc, 1, looks([0x9cc, 0x9cd, 0x9ce, 0x9cf])), // fish
      thing(1011406, 0xdc0, 2, looks([0xdc0, 0xdbf], { kinds: ['fishing pole'] })), // a fishing pole
      ...BOOKS,
      // From High Seas, what its traps bring up: the plain lobster and the plain crab.
      { ...thing(1096491, 17619, 10, kind('lobster')), since: 'hs' },
      { ...thing(1096490, 17617, 10, kind('crab')), since: 'hs' },
    ],
    [
      ...libraryRewards(glasses('maritime glasses', 1073364, 0x581)),
      // From High Seas (Publish 69.5, January 2011): the Britannian galleon.
      {
        item: 'britannian ship deed',
        label: 1150017,
        graphic: 0x14f4,
        points: 10_000_000,
        since: 'hs',
      },
    ],
  ),
  section(
    'past treasures',
    'The Past Treasures section (Joy)',
    'pasttreasures',
    1073441,
    [
      BLANK_SCROLL,
      ...BOOKS,
      // Treasure maps, by their level.
      ...[5, 8, 11, 14, 17, 20].map((points, i) =>
        thing(
          1074933 + i,
          0x14eb,
          points,
          (one) =>
            (one.kind === 'treasure map' || one.madeAs === 'treasure map') &&
            Number(one.data['level'] ?? 1) === i + 1,
        ),
      ),
    ],
    libraryRewards(glasses('treasures and trinkets glasses', 1073373, 0x5a6)),
  ),
  section(
    'skeleton key',
    'The Skeleton Key section (Enrico)',
    'skeletonkey',
    1073443,
    [
      thing(1025371, 0x14fc, 1, looks([0x14fc, 0x14fb], { kinds: ['lockpick'] })), // a lockpick
      thing(1015017, 0xf0a, 1, kind('lesser poison potion')),
      thing(1015020, 0xf0a, 5, kind('deadly poison potion')),
      thing(1074911, 0x278f, 11, looks([0x278f, 0x27da])), // a cloth ninja hood
      thing(1074912, 0x278e, 16, looks([0x278e, 0x27d9], { kinds: ['leather ninja hood'] })), // a leather ninja hood
      ...BOOKS,
    ],
    libraryRewards(glasses('poisoned glasses', 1073376, 0x55c)),
  ),
];

export const COLLECTIONS: readonly CollectionDef[] = [museum, zoo, ...library];
export const COLLECTION: ReadonlyMap<string, CollectionDef> = new Map(
  COLLECTIONS.map((one) => [one.key, one]),
);
/** The collection a box kind or a representative's kind keeps. */
export const collectionOfBox = (kind: string | undefined): CollectionDef | undefined =>
  COLLECTIONS.find((one) => one.box !== undefined && one.box === kind);
export const collectionOfRep = (kind: string): CollectionDef | undefined =>
  COLLECTIONS.find((one) => one.rep !== undefined && one.rep === kind);

/** Every title the collections give, by the client's number, with the collection that gives it: "britain library" for the five every section of the library gives. */
export const COLLECTION_TITLES: ReadonlyMap<number, string> = new Map(
  COLLECTIONS.flatMap((one) =>
    one.rewards.flatMap((reward) =>
      reward.title !== undefined
        ? [[reward.title, one.libraryFriends ? 'britain library' : one.key] as const]
        : [],
    ),
  ),
);

/**
 * The points a collection must be above to come to the next tier, at a tier:
 * its start the first time, twice that the second, and from the third on so
 * much more each time as its `next` times one more than the tier.
 */
export function tierThreshold(def: Pick<CollectionDef, 'start' | 'next'>, tier: number): number {
  return tier > 1 ? tierFloor(def, tier) + (tier + 1) * def.next : def.start + def.start * tier;
}
/** The points below which a collection falls back from a tier. */
export function tierFloor(def: Pick<CollectionDef, 'start' | 'next'>, tier: number): number {
  if (tier <= 2) return def.start * tier;
  let floor = def.start * 2;
  for (let i = 0; i < tier - 2; i++) floor += (i + 3) * def.next;
  return floor;
}
/** The tier a collection of so many points stands at, held at its highest. */
export function tierFor(def: CollectionDef, points: number): number {
  let tier = 0;
  while (tier < def.maxTier && points > tierThreshold(def, tier)) tier++;
  return tier;
}
