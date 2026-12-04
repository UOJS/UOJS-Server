/**
 * What plants there are, what colours they come in and what they give,
 * shared by the plants system (index.ts) and the seed (features/plants/items.ts).
 *
 * The seventeen plants of the first plant system, campion flowers to the
 * tribarrel cactus, cross with one another. Publish 55 (10 September 2008,
 * in Mondain's Legacy's years) brought the peculiar plants, decorative
 * plants of "Peculiar Seeds" dropped by a dozen creatures in four groups,
 * which never cross and gave nothing at first ("These plants cannot be
 * cross-pollinated, and do not produce resources at this time"), and the
 * cocoa tree of the "Fragrant seeds" the same creatures carry, which gives
 * cocoa pulp and its own seeds; flax came with Publish 56 (October 2008).
 * Publish 64 (10 February 2010, Stygian Abyss's) gave flax cotton,
 * cypresses bark fragments, and brought the sugar canes, which give sacks
 * of sugar ("New Gardening Resources"). Flax, sugar canes and the cocoa tree
 * bear seeds of their own kind; the rest none. Peculiar plants are of no
 * colour but plain. Publish 57 (December 2008) gave the poppy patch its
 * poppies dust, which identifies a seed (items-peculiar.ts). The bonsai are
 * Samurai Empire's (BONSAI_KINDS below), and from Time of Legends the wild
 * tigers carry peculiar seeds too. Left out: the vanilla plant (Publish 76,
 * High Seas').
 *
 * A plant and its seed keep their kind by its name (`plantType`, "campion
 * flowers") and their colour by its name (`plantHue`, "bright red").
 */

/** A kind of plant: the graphic it grows into, where the plant window draws it, and what it is. */
export interface PlantKind {
  name: string;
  graphic: number;
  /** Where the plant window draws it, from the bowl's place. */
  offset: readonly [x: number, y: number];
  /** Grown, it is a plant in a bowl ("a healthy red century plant") rather than a plant itself ("a healthy red campion flowers plant"). */
  containsPlant: boolean;
  /** Its flowers draw pests. */
  flowery: boolean;
  crossable: boolean;
  reproduces: boolean;
  /** A peculiar plant's seed is called a peculiar seed until what it grows into is known; the cocoa tree's a fragrant seed; a bonsai's by its rarity. */
  category?: PlantCategory;
  /** The era it came with, where later than the plant system's. */
  since?: 'se' | 'ml' | 'sa';
  /** What it is called, where its kind's key says more (the two hops, the two cypresses). */
  words?: string;
}

/** What a seed is called by until what it grows into shows, where not by its colour. */
export type PlantCategory =
  'peculiar' | 'fragrant' | 'common' | 'uncommon' | 'rare' | 'exceptional' | 'exotic';

/** In order, which crossing goes by. */
export const PLANT_KINDS: readonly PlantKind[] = [
  {
    name: 'campion flowers',
    graphic: 0x0c83,
    offset: [0, 0],
    containsPlant: false,
    flowery: true,
    crossable: true,
    reproduces: true,
  },
  {
    name: 'poppies',
    graphic: 0x0c86,
    offset: [0, 0],
    containsPlant: false,
    flowery: true,
    crossable: true,
    reproduces: true,
  },
  {
    name: 'snowdrops',
    graphic: 0x0c88,
    offset: [0, 10],
    containsPlant: false,
    flowery: true,
    crossable: true,
    reproduces: true,
  },
  {
    name: 'bulrushes',
    graphic: 0x0c94,
    offset: [-15, 0],
    containsPlant: false,
    flowery: true,
    crossable: true,
    reproduces: true,
  },
  {
    name: 'lilies',
    graphic: 0x0c8b,
    offset: [0, 0],
    containsPlant: false,
    flowery: true,
    crossable: true,
    reproduces: true,
  },
  {
    name: 'pampas grass',
    graphic: 0x0ca5,
    offset: [-8, 0],
    containsPlant: false,
    flowery: true,
    crossable: true,
    reproduces: true,
  },
  {
    name: 'rushes',
    graphic: 0x0ca7,
    offset: [-10, 0],
    containsPlant: false,
    flowery: true,
    crossable: true,
    reproduces: true,
  },
  {
    name: 'elephant ear plant',
    graphic: 0x0c97,
    offset: [-20, 0],
    containsPlant: true,
    flowery: false,
    crossable: true,
    reproduces: true,
  },
  {
    name: 'fern',
    graphic: 0x0c9f,
    offset: [-20, 0],
    containsPlant: false,
    flowery: false,
    crossable: true,
    reproduces: true,
  },
  {
    name: 'ponytail palm',
    graphic: 0x0ca6,
    offset: [-16, -5],
    containsPlant: false,
    flowery: false,
    crossable: true,
    reproduces: true,
  },
  {
    name: 'small palm',
    graphic: 0x0c9c,
    offset: [-5, -10],
    containsPlant: false,
    flowery: false,
    crossable: true,
    reproduces: true,
  },
  {
    name: 'century plant',
    graphic: 0x0d31,
    offset: [0, -27],
    containsPlant: true,
    flowery: false,
    crossable: true,
    reproduces: true,
  },
  {
    name: 'water plant',
    graphic: 0x0d04,
    offset: [0, 10],
    containsPlant: true,
    flowery: false,
    crossable: true,
    reproduces: true,
  },
  {
    name: 'snake plant',
    graphic: 0x0ca9,
    offset: [0, 0],
    containsPlant: true,
    flowery: false,
    crossable: true,
    reproduces: true,
  },
  {
    name: 'prickly pear cactus',
    graphic: 0x0d2c,
    offset: [0, 10],
    containsPlant: false,
    flowery: false,
    crossable: true,
    reproduces: true,
  },
  {
    name: 'barrel cactus',
    graphic: 0x0d26,
    offset: [0, 10],
    containsPlant: false,
    flowery: false,
    crossable: true,
    reproduces: true,
  },
  {
    name: 'tribarrel cactus',
    graphic: 0x0d27,
    offset: [0, 10],
    containsPlant: false,
    flowery: false,
    crossable: true,
    reproduces: true,
  },
];

/** A peculiar plant of Publish 55 on. */
const peculiar = (
  name: string,
  graphic: number,
  offset: readonly [number, number],
  more: Partial<PlantKind> = {},
): PlantKind => ({
  name,
  graphic,
  offset,
  containsPlant: false,
  flowery: false,
  crossable: false,
  reproduces: false,
  category: 'peculiar',
  since: 'ml',
  ...more,
});

/** The peculiar plants and the cocoa tree. */
export const PECULIAR_KINDS: readonly PlantKind[] = [
  peculiar('flowering cactus', 0x0d25, [0, 0]),
  peculiar('flax', 0x1a9a, [5, 10], { flowery: true, reproduces: true }),
  peculiar('foxglove', 0x0c84, [0, 0], { flowery: true }),
  peculiar('hops east', 0x1a9f, [5, -25], { words: 'hops' }),
  peculiar('orfleur', 0x0cc1, [0, 0], { flowery: true }),
  peculiar('twisted cypress', 0x0cfe, [-45, -30], { words: 'cypress' }),
  peculiar('short hedge', 0x0c8f, [0, 0]),
  peculiar('juniper bush', 0x0cc8, [0, 0], { containsPlant: true }),
  peculiar('snowdrop patch', 0x0c8e, [-20, 0], { flowery: true }),
  peculiar('cattails', 0x0cb7, [0, 0]),
  peculiar('poppy patch', 0x0cbe, [-20, 0], { flowery: true }),
  peculiar('spider tree', 0x0cc9, [0, 0]),
  peculiar('water lily', 0x0dc1, [-5, 15], { flowery: true }),
  peculiar('straight cypress', 0x0cfb, [-45, -30], { words: 'cypress' }),
  peculiar('tall hedge', 0x0db8, [0, -20]),
  peculiar('hops south', 0x1aa1, [10, -25], { words: 'hops' }),
  peculiar('sugar canes', 0x246c, [-25, -20], { reproduces: true, since: 'sa' }),
  peculiar('cocoa tree', 0x0c9e, [-40, -30], { reproduces: true, category: 'fragrant' }),
];

/**
 * The four groups of creatures that carry peculiar seeds, and what each
 * group's grow into (every group's may be the cocoa tree's fragrant seed),
 * by uo.com's page on them: the insane dryad, titan and tsuki wolf; the juka
 * mage, kappa and plague beast; the ant lion, mummy and serpentine dragon;
 * the hiryu, terathan warrior and wisp.
 */
export const PECULIAR_GROUPS: readonly (readonly string[])[] = [
  ['flowering cactus', 'flax', 'foxglove', 'hops east', 'orfleur', 'cocoa tree'],
  ['straight cypress', 'tall hedge', 'hops south', 'sugar canes', 'cocoa tree'],
  ['twisted cypress', 'short hedge', 'juniper bush', 'snowdrop patch', 'cocoa tree'],
  ['cattails', 'poppy patch', 'spider tree', 'water lily', 'cocoa tree'],
];

/** A bonsai tree of Samurai Empire's, by its rarity: in a bowl, never crossed, bearing nothing. */
const bonsai = (name: string, graphic: number, category: PlantCategory): PlantKind => ({
  name,
  graphic,
  offset: [-5, 5],
  containsPlant: true,
  flowery: false,
  crossable: false,
  reproduces: false,
  category,
  since: 'se',
  words: 'bonsai tree',
});

/** The bonsai trees, commonest first: two of each rarity, green and pink, then the exceptional and the exotic. */
export const BONSAI_KINDS: readonly PlantKind[] = [
  bonsai('common green bonsai', 0x28dc, 'common'),
  bonsai('common pink bonsai', 0x28df, 'common'),
  bonsai('uncommon green bonsai', 0x28dd, 'uncommon'),
  bonsai('uncommon pink bonsai', 0x28e0, 'uncommon'),
  bonsai('rare green bonsai', 0x28de, 'rare'),
  bonsai('rare pink bonsai', 0x28e1, 'rare'),
  bonsai('exceptional bonsai', 0x28e2, 'exceptional'),
  bonsai('exotic bonsai', 0x28e3, 'exotic'),
];

/**
 * A bonsai seed's tree, as Tokuno's creatures carry them: each rarity half as
 * likely as the one before (`ratio`), the two colours of a rarity alike. So
 * of a hundred and fifty-five, eighty are common, forty uncommon, twenty
 * rare, ten exceptional and five exotic.
 */
export function randomBonsai(ratio = 0.5, roll = Math.random()): string {
  const k1 = Math.max(0, ratio);
  const [k2, k3, k4] = [k1 ** 2, k1 ** 3, k1 ** 4];
  const exp1 = k1 + 1;
  const exp2 = k2 + exp1;
  const exp3 = k3 + exp2;
  const exp4 = k4 + exp3;
  const bounds = [0.5, 1, k1 * 0.5 + 1, exp1, k2 * 0.5 + exp1, exp2, exp3];
  const at = bounds.findIndex((bound) => roll < bound / exp4);
  return BONSAI_KINDS[at < 0 ? BONSAI_KINDS.length - 1 : at]!.name;
}

export const plantKind = (name: unknown): PlantKind =>
  PLANT_KINDS.find((kind) => kind.name === name) ??
  PECULIAR_KINDS.find((kind) => kind.name === name) ??
  BONSAI_KINDS.find((kind) => kind.name === name) ??
  PLANT_KINDS[0]!;
/** What a kind of plant is called. */
export const kindWords = (kind: PlantKind): string => kind.words ?? kind.name;

// A plant colour's flags: its bits, and what it may do.
const REPRODUCES = 0x2000000;
const CROSSABLE = 0x4000000;
const BRIGHT = 0x8000000;
const RED = 0x2;
const BLUE = 0x4;
const YELLOW = 0x8;

/** A colour a plant may be: its flags, the hue it is drawn in, its name, and the hue of its numbers in the plant windows. */
export interface PlantHue {
  flags: number;
  hue: number;
  words: string;
  cliloc: number;
  gumpHue: number;
}

const both = CROSSABLE | REPRODUCES;
export const PLANT_COLOURS: Readonly<Record<string, PlantHue>> = {
  plain: { flags: 0x1 | both, hue: 0, words: 'plain', cliloc: 1060813, gumpHue: 0x835 },
  red: { flags: RED | both, hue: 0x66d, words: 'red', cliloc: 1060814, gumpHue: 0x24 },
  blue: { flags: BLUE | both, hue: 0x53d, words: 'blue', cliloc: 1060815, gumpHue: 0x6 },
  yellow: { flags: YELLOW | both, hue: 0x8a5, words: 'yellow', cliloc: 1060818, gumpHue: 0x38 },
  'bright red': {
    flags: RED | both | BRIGHT,
    hue: 0x21,
    words: 'red',
    cliloc: 1060814,
    gumpHue: 0x21,
  },
  'bright blue': {
    flags: BLUE | both | BRIGHT,
    hue: 0x5,
    words: 'blue',
    cliloc: 1060815,
    gumpHue: 0x6,
  },
  'bright yellow': {
    flags: YELLOW | both | BRIGHT,
    hue: 0x38,
    words: 'yellow',
    cliloc: 1060818,
    gumpHue: 0x35,
  },
  purple: { flags: RED | BLUE | both, hue: 0xd, words: 'purple', cliloc: 1060816, gumpHue: 0x10 },
  green: {
    flags: BLUE | YELLOW | both,
    hue: 0x59b,
    words: 'green',
    cliloc: 1060819,
    gumpHue: 0x42,
  },
  orange: {
    flags: RED | YELLOW | both,
    hue: 0x46f,
    words: 'orange',
    cliloc: 1060817,
    gumpHue: 0x2e,
  },
  'bright purple': {
    flags: RED | BLUE | both | BRIGHT,
    hue: 0x10,
    words: 'purple',
    cliloc: 1060816,
    gumpHue: 0xd,
  },
  'bright green': {
    flags: BLUE | YELLOW | both | BRIGHT,
    hue: 0x42,
    words: 'green',
    cliloc: 1060819,
    gumpHue: 0x3f,
  },
  'bright orange': {
    flags: RED | YELLOW | both | BRIGHT,
    hue: 0x2b,
    words: 'orange',
    cliloc: 1060817,
    gumpHue: 0x2b,
  },
  black: { flags: 0x10, hue: 0x455, words: 'black', cliloc: 1060820, gumpHue: 0 },
  white: { flags: 0x20, hue: 0x481, words: 'white', cliloc: 1060821, gumpHue: 0x481 },
  pink: { flags: 0x40, hue: 0x48e, words: 'rare pink', cliloc: 1061854, gumpHue: 0x48e },
  magenta: { flags: 0x80, hue: 0x486, words: 'rare magenta', cliloc: 1061852, gumpHue: 0x486 },
  aqua: { flags: 0x100, hue: 0x495, words: 'rare aqua', cliloc: 1061853, gumpHue: 0x495 },
  'fire red': { flags: 0x200, hue: 0x489, words: 'rare fire red', cliloc: 1061855, gumpHue: 0x489 },
};

export const colourOf = (name: unknown): PlantHue =>
  PLANT_COLOURS[String(name)] ?? PLANT_COLOURS['plain']!;
const colourByFlags = (flags: number): string =>
  Object.entries(PLANT_COLOURS).find(([, one]) => one.flags === flags)?.[0] ?? 'plain';

export const isBright = (name: unknown): boolean => (colourOf(name).flags & BRIGHT) !== 0;
const hueCrossable = (name: unknown): boolean => (colourOf(name).flags & CROSSABLE) !== 0;
const hueReproduces = (name: unknown): boolean => (colourOf(name).flags & REPRODUCES) !== 0;

/** Whether a plant of a kind and colour gives pollen and seeds: a mutated one (black, white, the rare colours) does not. */
export const crossable = (kind: unknown, hue: unknown): boolean =>
  hueCrossable(hue) && plantKind(kind).crossable;
export const reproduces = (kind: unknown, hue: unknown): boolean =>
  hueReproduces(hue) && plantKind(kind).reproduces;

/** Crossing two kinds: neighbours give one or the other; otherwise the kind halfway between. */
export function crossKinds(first: string, second: string): string {
  const a = PLANT_KINDS.findIndex((kind) => kind.name === first);
  const b = PLANT_KINDS.findIndex((kind) => kind.name === second);
  if (a < 0 || b < 0 || !plantKind(first).crossable || !plantKind(second).crossable)
    return PLANT_KINDS[0]!.name;
  if (a + 1 === b || a === b + 1) return Math.random() < 0.5 ? first : second;
  return PLANT_KINDS[Math.floor((a + b) / 2)]!.name;
}

/** Crossing two colours: one in a hundred is black or white; plain wins; like with like is brighter; two primaries mix. */
export function crossColours(first: string, second: string): string {
  if (!hueCrossable(first) || !hueCrossable(second)) return 'plain';
  if (Math.random() < 0.01) return Math.random() < 0.5 ? 'black' : 'white';
  if (first === 'plain' || second === 'plain') return 'plain';
  const a = colourOf(first).flags & ~BRIGHT;
  const b = colourOf(second).flags & ~BRIGHT;
  if (a === b) return colourByFlags(colourOf(first).flags | BRIGHT);
  const primary = (flags: number): boolean =>
    [RED | both, BLUE | both, YELLOW | both].includes(flags);
  if (primary(a) && primary(b)) return colourByFlags(a | b);
  if (primary(a)) return colourByFlags(a);
  if (primary(b)) return colourByFlags(b);
  return colourByFlags(a & b);
}

const oneOf = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
/** The first generation of seeds, as creatures drop them: campion flowers, a fern or a tribarrel cactus, plain, red, blue or yellow. */
export const firstGeneration = (): { kind: string; hue: string } => ({
  kind: oneOf(['campion flowers', 'fern', 'tribarrel cactus']),
  hue: oneOf(['plain', 'red', 'blue', 'yellow']),
});

/**
 * What a grown plant of a kind and colour gives besides seeds: of the first
 * seventeen, some of the bright colours; the cocoa tree cocoa pulp; and from
 * Publish 64 (Stygian Abyss) flax cotton, the cypresses bark fragments and
 * the sugar canes sacks of sugar. `era` says whether the world has come to
 * an era (none: the first seventeen's only).
 */
export function resourceOf(
  kind: string,
  hue: string,
  era?: (key: 'ml' | 'sa') => boolean,
): string | undefined {
  if (era?.('ml') && kind === 'cocoa tree') return 'cocoa pulp';
  // Publish 57 (December 2008): the poppy patch's dust, which identifies a seed.
  if (era?.('ml') && kind === 'poppy patch') return 'poppies dust';
  if (era?.('sa')) {
    if (kind === 'flax') return 'cotton';
    if (kind === 'twisted cypress' || kind === 'straight cypress') return 'bark fragment';
    if (kind === 'sugar canes') return 'sack of sugar';
  }
  if (
    hue === 'bright red' &&
    ['elephant ear plant', 'ponytail palm', 'century plant'].includes(kind)
  )
    return 'red leaves';
  if (hue === 'bright orange' && ['poppies', 'bulrushes', 'pampas grass'].includes(kind))
    return 'orange petals';
  if (hue === 'bright green' && ['snake plant', 'barrel cactus'].includes(kind))
    return 'green thorns';
  return undefined;
}

/** What a seed is called: by its colour alone until what it grows into is shown ("bright red seed", "red poppies seed"). */
export function seedName(kind: unknown, hue: unknown, showType: boolean): string {
  const bright = isBright(hue) ? 'bright ' : '';
  const plant = plantKind(kind);
  if (!showType && plant.category) return `${plant.category} seed`;
  return showType
    ? `${bright}${colourOf(hue).words} ${kindWords(plant)} seed`
    : `${bright}${colourOf(hue).words} seed`;
}
