import type { Artifact } from '../../creatures/_paragon-artifacts.ts';
import { inSeason as inEventSeason, type Season } from '../seasonal-events/_data.ts';

/**
 * What the Treasures of Doom are made of (index.ts gives them,
 * game/features/treasures-of-doom/items.ts makes their things): where the research
 * camp and the Doom monastery stand, the rewards and what each costs, the
 * artifacts among them with their properties, the Professor's and Owain's
 * conversations, and the sum for the chance of an Artifact of Doom.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export const MALAS = 3;

type Rect = readonly [x: number, y: number, width: number, height: number];
const inside = (r: Rect, x: number, y: number): boolean =>
  x >= r[0] && y >= r[1] && x < r[0] + r[2] && y < r[1] + r[3];

/** Dungeon Doom on Malas: the dungeon and the Gauntlet below it. */
const DOOM: Rect = [256, 0, 256, 304];
const GAUNTLET: Rect = [256, 304, 256, 256];
/** Where the ancient clay vases lie, in the dungeon's halls. */
export const VASE_AREA: Rect = [257, 5, 249, 257];
/** The Doom monastery, where Owain the Blind keeps: reached only by the plaque's word, and left by its moongate. */
export const MONASTERY: Rect = [64, 204, 99, 37];

export const inDoom = (map: number, x: number, y: number): boolean =>
  map === MALAS && (inside(DOOM, x, y) || inside(GAUNTLET, x, y));
export const inMonastery = (map: number, x: number, y: number): boolean =>
  map === MALAS && inside(MONASTERY, x, y);

const at = (x: number, y: number, z: number) => ({ map: MALAS, x, y, z }) as const;
/** The research camp before the dungeon's door: Carey the Researcher and Elizabeth the Professor. */
export const CAREY = at(2373, 1278, -90);
export const ELIZABETH = at(2364, 1284, -90);
/** Owain the Blind, in the monastery. */
export const OWAIN = at(86, 223, -1);
/** The plaque in the dungeon, and where its word takes one: into the monastery. */
export const PLAQUE = at(395, 220, -18);
export const PLAQUE_TO = at(76, 224, 4);
/** The worn wooden sign by the sarcophagus. */
export const SIGN = at(388, 221, -20);
/** The monastery's moongate, back to beside the plaque. */
export const MOONGATE = at(66, 223, -1);
export const MOONGATE_TO = at(396, 220, -20);

/** The word the plaque wants: the name the prophetic manuscripts spell, of Mondain's father. */
export const PLAQUE_WORD = 'wolfgang';

/** How many vases lie in the dungeon at once, and how long, in minutes, before one taken is replaced. */
export const VASES = 3;
export const VASE_MINUTES = [1, 3] as const;

/** An Artifact of Doom: its name ("~1_ITEM~ of Doom"), its colour, and the least budget it is made of. */
export const DOOM_ARTIFACT = { cliloc: 1155589, hue: 2301, leastBudget: 100 } as const;

/**
 * The count toward an Artifact of Doom a kill adds: half the creature's fame,
 * more by the square root of the slayer's luck in a hundred, and from High
 * Seas' notes "your chances lower while hidden": half again for one who is.
 */
export const countGain = (fame: number, luck: number, hidden: boolean): number => {
  const gain = Math.trunc(Math.trunc(fame / 2) * (1 + Math.sqrt(Math.max(0, luck)) / 100));
  return hidden ? Math.trunc(gain / 2) : gain;
};
/** The chance of an Artifact of Doom on a kill, by the count: under a tenth of a per cent at first, certain at about 720,000. */
export const artifactChance = (count: number): number =>
  0.000863316841 * Math.pow(10, 0.00000425531915 * count);

/**
 * The season, as the event first ran: from Publish 87 (21 October 2014) into
 * December ("reactivated until 12/6/2014" by Publish 88). Month and day,
 * the months counted from one.
 */
export const SEASON = { from: [10, 21], to: [12, 6] } as const;
/** The same as the seasonal events write a season: from its first day for so many days, the 6th of December the last. */
export const DOOM_SEASON: Season = {
  from: SEASON.from,
  days:
    Math.round(
      (Date.UTC(2014, SEASON.to[0] - 1, SEASON.to[1]) -
        Date.UTC(2014, SEASON.from[0] - 1, SEASON.from[1])) /
        86_400_000,
    ) + 1,
};
/** Whether a moment is in the season, in UTC. */
export const inSeason = (when: Date): boolean => inEventSeason(DOOM_SEASON, when);

/** The three titles a reward deed bestows. */
export const TITLES = [1155603, 1155600, 1155602] as const;

/** One of Carey's rewards: what it is made as, how it looks in her window, and how many artifacts it costs. */
export interface Reward {
  readonly key: string;
  readonly kind: string;
  readonly graphic: number;
  readonly hue: number;
  readonly cliloc: number;
  readonly cost: number;
  /** A title deed's title. */
  readonly title?: number;
}
export const REWARDS: readonly Reward[] = [
  {
    key: 'lantern of light',
    kind: 'lantern of light',
    graphic: 0xa25,
    hue: 0,
    cliloc: 1155598,
    cost: 30,
  },
  {
    key: 'tincture of silver',
    kind: 'tincture of silver',
    graphic: 0x183b,
    hue: 1900,
    cliloc: 1155619,
    cost: 10,
  },
  {
    key: 'antique documents kit',
    kind: 'antique documents kit',
    graphic: 0x1ebb,
    hue: 0,
    cliloc: 1155630,
    cost: 10,
  },
  ...TITLES.map((title, i) => ({
    key: `title ${title}`,
    kind: 'doom reward title deed',
    graphic: 0x14ef,
    hue: 0,
    cliloc: title,
    cost: [20, 30, 50][i]!,
    title,
  })),
  {
    key: 'crook of humility',
    kind: 'crook of humility',
    graphic: 0xe81,
    hue: 0,
    cliloc: 1155624,
    cost: 50,
  },
  {
    key: 'scepter of pride',
    kind: 'scepter of pride',
    graphic: 0x26bc,
    hue: 0,
    cliloc: 1155623,
    cost: 50,
  },
  {
    key: 'cloak of light',
    kind: 'cloak of light',
    graphic: 0x1515,
    hue: 0,
    cliloc: 1155608,
    cost: 50,
  },
  {
    key: 'boots of escaping',
    kind: 'boots of escaping',
    graphic: 0x1711,
    hue: 0,
    cliloc: 1155607,
    cost: 50,
  },
  {
    key: 'sterling silver ring',
    kind: 'sterling silver ring',
    graphic: 0x1f09,
    hue: 0,
    cliloc: 1155606,
    cost: 50,
  },
];

/**
 * The arms, clothes and ring among the rewards, as Publish 87 gives them:
 *
 * - the Crook of Humility: Veterinary +10, Wolf Slayer, Spell Channeling,
 *   Intelligence +10 and Damage Increase 20%;
 * - the Scepter of Pride: Demon and Undead Slayer (the super slayers,
 *   Exorcism and Silver), 70% Hit Stamina, Life and Mana Leech, 30% Swing
 *   Speed Increase;
 * - the Cloak of Light: Hit Point Regeneration 2, Night Sight, 5% Hit Chance
 *   Increase;
 * - the Boots of Escaping (thigh boots): Dexterity +4, Stamina Regeneration 1;
 * - the Sterling Silver Ring: Meditation +20, Hit Point Regeneration 3, Mana
 *   Regeneration 5, 75% Damage Increase, and a second +20 to a skill of its
 *   owner's choosing (RING_SKILLS).
 *
 * The crook, the scepter and the ring last 255.
 */
export const DOOM_REWARD_ARTIFACTS: readonly (Artifact & { readonly talismanSlayer?: string })[] = [
  {
    key: 'crook of humility',
    cliloc: 1155624,
    graphic: 0xe81,
    hues: [0],
    properties: { spellChanneling: 1, intBonus: 10, damageIncrease: 20 },
    skillBonuses: { Veterinary: 10 },
    talismanSlayer: 'wolf',
    durability: 255,
  },
  {
    key: 'scepter of pride',
    cliloc: 1155623,
    graphic: 0x26bc,
    hues: [0],
    properties: { hitLeechStam: 70, hitLeechMana: 70, hitLeechHits: 70, swingSpeed: 30 },
    slayer: 'exorcism',
    slayer2: 'silver',
    durability: 255,
  },
  {
    key: 'cloak of light',
    cliloc: 1155608,
    graphic: 0x1515,
    hues: [0],
    properties: { nightSight: 1, regenHits: 2, hitChance: 5 },
  },
  {
    key: 'boots of escaping',
    cliloc: 1155607,
    graphic: 0x1711,
    hues: [0],
    properties: { dexBonus: 4, regenStam: 1 },
  },
  {
    key: 'sterling silver ring',
    cliloc: 1155606,
    graphic: 0x1f09,
    hues: [0],
    properties: { regenHits: 3, regenMana: 5, damageIncrease: 75 },
    skillBonuses: { Meditation: 20 },
    durability: 255,
  },
];

/**
 * The Cloak of Light's gargoyle form, the Wing Armor of Light (1155683, of the
 * client's words of 2014 beside the Treasures of Doom's): a cloth wing armour of
 * the cloak's properties, which a grandmaster tailor alters the cloak into at a
 * soul forge.
 */
export const WING_ARMOR_OF_LIGHT: Artifact = {
  key: 'wing armor of light',
  cliloc: 1155683,
  graphic: 0x45a4,
  hues: [0],
  properties: { nightSight: 1, regenHits: 2, hitChance: 5 },
};

/** The skills the Sterling Silver Ring's second bonus may be given to: the fighting skills. */
export const RING_SKILLS = [
  'Archery',
  'Fencing',
  'Mace Fighting',
  'Swordsmanship',
  'Throwing',
  'Wrestling',
] as const;
export const RING_BONUS = 20;

/** How long the Tincture of Silver's slaying lasts, in milliseconds. */
export const TINCTURE_MS = 60 * 60 * 1000;

/** One page of a conversation: its words, and the choices that turn to another page. */
export interface Page {
  readonly words: number;
  readonly choices?: readonly { readonly words: number; readonly page: number }[];
}
const page = (words: number, ...choices: [number, number][]): Page => ({
  words,
  ...(choices.length > 0 ? { choices: choices.map(([w, p]) => ({ words: w, page: p })) } : {}),
});
/** Elizabeth the Professor's account of the excavation, and Owain the Blind's prophecy: each a title and its pages from the first. */
export const STORIES: Readonly<
  Record<'elizabeth' | 'owain', { title: number; pages: readonly Page[] }>
> = {
  elizabeth: {
    title: 1155648,
    pages: [
      page(1155649, [1155650, 2]),
      page(1155651, [1155652, 3], [1155653, 4]),
      page(1155654, [1155653, 5], [1155655, 6]),
      page(1155657, [1155652, 5]),
      page(1155654, [1155655, 6]),
      page(1155656),
    ],
  },
  owain: {
    title: 1155664,
    pages: [
      page(1155665, [1155666, 2]),
      page(1155667, [1155668, 3], [1155669, 4]),
      page(1155670, [1155671, 5]),
      page(1155672, [1155673, 6]),
      page(1155674, [1155675, 7]),
      page(1155676, [1155677, 8]),
      page(1155678),
      page(1155679),
    ],
  },
};

/** The five prophetic manuscripts: each one's title and words are these and the index more. */
export const MANUSCRIPTS = { count: 5, title: 1155638, words: 1155632, author: 1155637 } as const;
