import type { Dice, Loot } from './api.ts';

/**
 * Loot by the pack: what a creature of a certain worth leaves on its body,
 * said in a word. `loot: [...lootPack('rich'), ...lootPack('gems', 2)]`.
 *
 * The packs are named as the game names them, from poor to super boss,
 * with gems and scrolls apart. Gold is by the game's dice for each pack and
 * era (before Age of Shadows, in it, and Samurai Empire's richer ones from
 * that expansion on), and each pack has the game's small chance of a musical
 * instrument that slays. The chance of gems, reagents and scrolls that grows
 * with a pack's worth is ours. A
 * scroll is a mage's, and from Age of Shadows on a necromancer's one time in
 * five, as the game draws them (below, at `scrolls`); from Mondain's Legacy on
 * four in six a mage's and one in six a necromancer's, the last sixth being
 * a mystic's, which is of Stygian Abyss: none in Mondain's Legacy (the
 * draw is already of six there), one in six from Stygian Abyss on.
 * From Age of Shadows on each pack also has the game's chances of magic arms
 * and jewels: how likely, how many properties at most, and how strong;
 * before it, the older chances of magic arms, each
 * magic by a level drawn from the intensity. The era's magic-items script
 * makes them. From Samurai Empire on the packs are that expansion's richer ones:
 * magic far likelier and stronger
 * (a rich creature's two chances of 20 and 10 in a hundred become 76.3 each,
 * and a third of 61.7). The potions pack is one of six common potions. The
 * wands pack is one wand, as the game chooses a wand at random, for the
 * treasure chests and creatures whose scripts give one (no pack of a
 * creature's worth has wands of its own).
 */
const POTIONS = [
  'agility potion',
  'strength potion',
  'refresh potion',
  'lesser cure potion',
  'lesser heal potion',
  'lesser poison potion',
] as const;
const GEMS = ['amber', 'amethyst', 'citrine', 'diamond', 'emerald', 'ruby', 'sapphire'] as const;
const REAGENTS = [
  'black pearl',
  'bloodmoss',
  'garlic',
  'ginseng',
  'mandrake root',
  'nightshade',
  "spiders' silk",
  'sulfurous ash',
] as const;
/**
 * A mage's scrolls by how hard they are to come by, as the game draws them: any of the first three
 * circles, any of the fourth to the seventh, and any of the eighth. Each circle's eight in the
 * order of the book.
 */
const SCROLLS = {
  low: [
    // The first circle.
    'reactive armor',
    'clumsy',
    'create food',
    'feeblemind',
    'heal',
    'magic arrow',
    'night sight',
    'weaken',
    // The second.
    'agility',
    'cunning',
    'cure',
    'harm',
    'magic trap',
    'magic untrap',
    'protection',
    'strength',
    // The third.
    'bless',
    'fireball',
    'magic lock',
    'poison',
    'telekinesis',
    'teleport',
    'unlock',
    'wall of stone',
  ],
  medium: [
    // The fourth circle.
    'arch cure',
    'arch protection',
    'curse',
    'fire field',
    'greater heal',
    'lightning',
    'mana drain',
    'recall',
    // The fifth.
    'blade spirits',
    'dispel field',
    'incognito',
    'magic reflection',
    'mind blast',
    'paralyze',
    'poison field',
    'summon creature',
    // The sixth.
    'dispel',
    'energy bolt',
    'explosion',
    'invisibility',
    'mark',
    'mass curse',
    'paralyze field',
    'reveal',
    // The seventh.
    'chain lightning',
    'energy field',
    'flamestrike',
    'gate travel',
    'mana vampire',
    'mass dispel',
    'meteor swarm',
    'polymorph',
  ],
  high: [
    // The eighth circle.
    'earthquake',
    'energy vortex',
    'resurrection',
    'air elemental',
    'summon daemon',
    'earth elemental',
    'fire elemental',
    'water elemental',
  ],
} as const;
/**
 * A necromancer's scrolls, by graphic, in the order of the spells:
 * Animate Dead, Blood Oath, Corpse Skin, Curse Weapon, Evil Omen, Horrific
 * Beast, Lich Form, Mind Rot, Pain Spike, Poison Strike, Strangle, Summon
 * Familiar, Vampiric Embrace, Vengeful Spirit, Wither, Wraith Form, and from
 * Samurai Empire on Exorcism.
 */
const NECRO_SCROLL = (index: number): number => 0x2260 + index;
/**
 * Which of them each sort of scroll may be: the game takes the
 * necromancer's by the circles (1 to 3, 4 to 7, 8) as places in that list:
 * the first six, the next eight, and Wither alone. Wraith Form and Exorcism, at the end, are never drawn.
 */
const NECRO_SCROLLS = {
  low: [0, 5],
  medium: [6, 13],
  high: [14, 14],
} as const;
/**
 * A mystic's scrolls, from Stygian Abyss on, by graphic, in the order of
 * their book (Nether Bolt first, Rising Colossus last), which is that of
 * their circles, two to a circle. Drawn by
 * the circles as a necromancer's are (1 to 3, 4 to 7, and the eighth with
 * one more), they are the first six, the next eight, and the last two.
 */
const MYSTIC_SCROLL = (index: number): number => 0x2d9e + index;
const MYSTIC_SCROLLS = {
  low: [0, 5],
  medium: [6, 13],
  high: [14, 15],
} as const;
/**
 * A scroll of a sort: before Age of Shadows a mage's; from it on, as
 * the game draws (one of five, of which four are the mage's),
 * a necromancer's one time in five. Each named as often as makes the two
 * shares come out so, since one line of loot is one of its names alike.
 */
const scrolls = (which: keyof typeof SCROLLS, line: Omit<Loot, 'item'> = {}): Loot[] => {
  const mage = SCROLLS[which].map((spell) => `${spell} scroll`);
  const [first, last] = NECRO_SCROLLS[which];
  const necro = Array.from({ length: last - first + 1 }, (_, i) => NECRO_SCROLL(first + i));
  // Each mage's scroll four times for every one of the necromancer's, over how many there are of each.
  const share = (n: number, by: number): number => n / gcd(n, by);
  const [mageTimes, necroTimes] = [
    share(4 * necro.length, mage.length),
    share(mage.length, 4 * necro.length),
  ];
  const both = [
    ...mage.flatMap((name) => Array<string>(mageTimes).fill(name)),
    ...necro.flatMap((graphic) => Array<number>(necroTimes).fill(graphic)),
  ];
  // From Stygian Abyss on: four in six a mage's, one a necromancer's, one a mystic's.
  const [low, high] = MYSTIC_SCROLLS[which];
  const mystic = Array.from({ length: high - low + 1 }, (_, i) => MYSTIC_SCROLL(low + i));
  const all = weighted<string | number>([
    [mage, 4],
    [necro, 1],
    [mystic, 1],
  ]);
  return [
    { ...line, item: mage, until: 'aos' },
    { ...line, item: both, since: 'aos', until: 'ml' },
    // In Mondain's Legacy one draw in six would be a mystic's scroll, of the expansion to come: none.
    { ...line, item: both, chance: ((line.chance ?? 1) * 5) / 6, since: 'ml', until: 'sa' },
    { ...line, item: all, since: 'sa' },
  ];
};
const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
const lcm = (a: number, b: number): number => (a / gcd(a, b)) * b;
/**
 * One list in which each group comes up as often as its weight says, and
 * each of a group as often as the others of it: every name repeated so many
 * times, since one line of loot is one of its names alike.
 */
function weighted<T>(groups: readonly (readonly [readonly T[], number])[]): T[] {
  // Each group's share of the whole is its weight times a common size over its length.
  const size = groups.reduce((at, [group]) => lcm(at, group.length), 1);
  const times = groups.map(([group, weight]) => (size / group.length) * weight);
  const common = times.reduce((at, n) => gcd(at, n));
  return groups.flatMap(([group], i) =>
    group.flatMap((one) => Array<T>((times[i] ?? 0) / common).fill(one)),
  );
}

/** The game's weights for the sort of magic thing, by the pack line they are for. */
const KINDS = {
  poor: { weapon: 3, ranged: 1, armour: 4, shield: 1, jewel: 2 },
  meager1: { weapon: 56, ranged: 14, armour: 81, shield: 11, jewel: 42 },
  meager2: { weapon: 28, ranged: 7, armour: 40, shield: 5, jewel: 21 },
  average1: { weapon: 90, ranged: 23, armour: 130, shield: 17, jewel: 68 },
  average2: { weapon: 54, ranged: 13, armour: 77, shield: 10, jewel: 40 },
  rich1: { weapon: 211, ranged: 53, armour: 303, shield: 39, jewel: 158 },
  rich2: { weapon: 170, ranged: 43, armour: 245, shield: 32, jewel: 128 },
  filthy1: { weapon: 219, ranged: 55, armour: 315, shield: 41, jewel: 164 },
  filthy2: { weapon: 239, ranged: 60, armour: 343, shield: 90, jewel: 45 },
  ultra: { weapon: 276, ranged: 69, armour: 397, shield: 52, jewel: 207 },
} as const;
/** A chance, in per cent, of a magic thing with up to so many properties of so much intensity: Age of Shadows' packs. */
const magic = (
  percent: number,
  properties: number,
  min: number,
  max: number,
  kinds: (typeof KINDS)[keyof typeof KINDS],
  span: Pick<Loot, 'since' | 'until'> = { since: 'aos', until: 'se' },
): Loot => ({
  magic: { properties, intensity: [min, max], kinds },
  ...(percent < 100 ? { chance: percent / 100 } : {}),
  ...span,
});
/** The same, of Samurai Empire's packs. */
const se = (
  percent: number,
  properties: number,
  min: number,
  max: number,
  kinds: (typeof KINDS)[keyof typeof KINDS],
): Loot => magic(percent, properties, min, max, kinds, { since: 'se' });
/**
 * Gold, by the game's dice for the era: before Age of Shadows, in Age of Shadows, and from Samurai
 * Empire on.
 */
const gold = (before: Dice, aos: Dice, fromSE: Dice): Loot[] => [
  { item: 'gold', amount: before, until: 'aos' },
  { item: 'gold', amount: aos, since: 'aos', until: 'se' },
  { item: 'gold', amount: fromSE, since: 'se' },
];
/**
 * A chance, in per cent, of a musical instrument that slays: before Age of Shadows of what the
 * creature it lies in is akin to, from it one of the slayers at random. One that would slay nothing
 * is not there. Made by the era's magic-items script.
 */
const instrument = (percent: number): Loot => ({ instrument: true, chance: percent / 100 });
/** The magic things of before Age of Shadows: a jewel, armour, a weapon, a bow or a shield. */
const OLD_KINDS = { weapon: 3, ranged: 1, armour: 4, shield: 1, jewel: 1 } as const;
/** Before Age of Shadows: a chance, in per cent, of a magic thing whose levels are drawn from so much intensity. */
const old = (percent: number, min: number, max: number): Loot => ({
  magic: { properties: 1, intensity: [min, max], kinds: OLD_KINDS },
  ...(percent < 100 ? { chance: percent / 100 } : {}),
  until: 'aos',
});

/**
 * A wand at random: before Age of Shadows any of eleven wands, from
 * it any but identification, from Mondain's Legacy on only the six newer
 * (game/magic/wands.ts).
 */
const NEWER_WANDS = [
  'magic arrow wand',
  'harm wand',
  'fireball wand',
  'lightning wand',
  'heal wand',
  'greater heal wand',
] as const;
const WANDS = [
  'clumsy wand',
  'feeblemind wand',
  'weakness wand',
  'mana drain wand',
  ...NEWER_WANDS,
] as const;

type Pack =
  | 'poor'
  | 'meager'
  | 'average'
  | 'rich'
  | 'filthy rich'
  | 'ultra rich'
  | 'super boss'
  | 'gems'
  | 'potions'
  | 'low scrolls'
  | 'medium scrolls'
  | 'high scrolls'
  | 'wands';

const PACKS: Readonly<Record<Pack, readonly Loot[]>> = {
  poor: [
    ...gold('1d25', '1d10+10', '2d10+20'),
    instrument(0.02),
    magic(0.02, 5, 0, 90, KINDS.poor),
    se(1, 5, 0, 100, KINDS.poor),
  ],
  // The magic of before Age of Shadows, line for line, follows each pack's own.
  meager: [
    ...gold('5d10+25', '3d10+20', '4d10+40'),
    instrument(0.1),
    { item: REAGENTS, amount: [1, 3], chance: 0.2 },
    magic(1, 2, 0, 10, KINDS.meager1),
    magic(0.2, 5, 0, 90, KINDS.meager2),
    se(20.4, 2, 0, 50, KINDS.meager1),
    se(10.2, 5, 0, 100, KINDS.meager2),
    old(1, 0, 60),
    old(0.2, 10, 70),
  ],
  average: [
    ...gold('10d10+50', '5d10+50', '8d10+100'),
    instrument(0.4),
    { item: REAGENTS, amount: [2, 5], chance: 0.35 },
    { item: GEMS, chance: 0.15 },
    magic(5, 4, 0, 20, KINDS.average1),
    magic(2, 3, 0, 50, KINDS.average1),
    magic(0.5, 5, 0, 90, KINDS.average2),
    se(32.8, 3, 0, 50, KINDS.average1),
    se(32.8, 4, 0, 75, KINDS.average1),
    se(19.5, 5, 0, 100, KINDS.average2),
    old(5, 20, 80),
    old(2, 30, 90),
    old(0.5, 40, 100),
  ],
  rich: [
    ...gold('10d10+250', '10d10+150', '15d10+225'),
    instrument(1),
    { item: REAGENTS, amount: [3, 8], chance: 0.5 },
    { item: GEMS, chance: 0.35 },
    ...scrolls('low', { chance: 0.2 }),
    magic(20, 4, 0, 40, KINDS.rich1),
    magic(10, 5, 0, 60, KINDS.rich1),
    magic(1, 5, 0, 90, KINDS.rich2),
    se(76.3, 4, 0, 75, KINDS.rich1),
    se(76.3, 4, 0, 75, KINDS.rich1),
    se(61.7, 5, 0, 100, KINDS.rich2),
    old(20, 60, 100),
    old(10, 65, 100),
    old(1, 70, 100),
  ],
  'filthy rich': [
    ...gold('2d125+400', '2d100+200', '3d100+400'),
    instrument(2),
    { item: REAGENTS, amount: [5, 12], chance: 0.6 },
    { item: GEMS, amount: [1, 2], chance: 0.6 },
    ...scrolls('medium', { chance: 0.3 }),
    magic(33, 4, 0, 50, KINDS.filthy1),
    magic(33, 4, 0, 60, KINDS.filthy1),
    magic(20, 5, 0, 75, KINDS.filthy2),
    magic(5, 5, 0, 100, KINDS.filthy2),
    se(79.5, 5, 0, 100, KINDS.filthy1),
    se(79.5, 5, 0, 100, KINDS.filthy1),
    se(77.6, 5, 25, 100, KINDS.filthy2),
    old(33, 50, 100),
    old(33, 60, 100),
    old(20, 70, 100),
    old(5, 80, 100),
  ],
  'ultra rich': [
    ...gold('5d100+500', '5d100+500', '6d100+600'),
    instrument(2),
    { item: REAGENTS, amount: [8, 16], chance: 0.7 },
    { item: GEMS, amount: [1, 3] },
    ...scrolls('medium', { chance: 0.5 }),
    ...scrolls('high', { chance: 0.2 }),
    ...Array.from({ length: 5 }, () => magic(100, 5, 25, 100, KINDS.ultra)),
    magic(100, 5, 35, 100, KINDS.ultra),
    ...Array.from({ length: 5 }, () => se(100, 5, 25, 100, KINDS.ultra)),
    se(100, 5, 33, 100, KINDS.ultra),
    ...[40, 40, 50, 50, 60, 60].map((least) => old(100, least, 100)),
  ],
  'super boss': [
    ...gold('5d100+500', '5d100+500', '10d100+800'),
    instrument(2),
    { item: REAGENTS, amount: [12, 24] },
    { item: GEMS, amount: [2, 5] },
    ...scrolls('high', { chance: 0.6 }),
    ...scrolls('high', { chance: 0.3 }),
    // Samurai Empire's super boss has the same magic as Age of Shadows'.
    ...[25, 25, 25, 25, 33, 33, 33, 33, 50, 50].map((least) =>
      magic(100, 5, least, 100, KINDS.ultra, { since: 'aos' }),
    ),
    ...[40, 40, 40, 50, 50, 50, 60, 60, 60, 70].map((least) => old(100, least, 100)),
  ],
  gems: [{ item: GEMS }],
  potions: [{ item: POTIONS }],
  'low scrolls': scrolls('low'),
  'medium scrolls': scrolls('medium'),
  'high scrolls': scrolls('high'),
  wands: [
    { item: [...WANDS, 'identification wand'], until: 'aos' },
    { item: WANDS, since: 'aos', until: 'ml' },
    { item: NEWER_WANDS, since: 'ml' },
  ],
};

/** The names of the packs there are. */
export const LOOT_PACKS = Object.keys(PACKS) as Pack[];

/**
 * What a pack holds, so many times over (once, if not said). Given two numbers, anywhere from the
 * one to the other, drawn afresh for each body: `lootPack('high scrolls', [6, 60])`, `lootPack('gems', [1, 4])`.
 * A least of nothing may leave none.
 */
export function lootPack(
  pack: Pack,
  times: number | readonly [min: number, max: number] = 1,
): Loot[] {
  const held = PACKS[pack];
  if (!held)
    throw new Error(
      `there is no loot pack called "${String(pack)}": there are ${LOOT_PACKS.join(', ')}`,
    );
  if (typeof times !== 'number') {
    const least = Math.max(0, Math.floor(times[0]));
    const most = Math.max(least, Math.floor(times[1]));
    return [{ of: held, times: [least, most] }];
  }
  return Array.from({ length: Math.max(1, Math.floor(times)) }, () => held).flat();
}
