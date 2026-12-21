import {
  client,
  system,
  type Being,
  type EraKey,
  type Spot,
  type Thing,
} from '@uojs/server/scripting';
import type { Houses } from './houses.ts';
import { facingDialog, previews, windowKind, type Facing } from '../_ui/index.ts';
import { TILES } from '../features/vice-vs-virtue/_data.ts';
import { ANNIVERSARY_FURNITURE } from '../features/anniversary-gifts/_data.ts';
import { STORE_ADDONS } from '../features/store-items/_data.ts';

/**
 * Things placed in a house from a deed: a forge or an
 * anvil, a loom, a spinning wheel, a stone oven, a flour mill, a water trough,
 * a training dummy, a pickpocket dip, a bed, a dart board, a ballot box.
 *
 * - A deed is used from the pack, and asks where. What it places stands
 *   there if every piece of it is inside a house its user owns or co-owns,
 *   on the floor and clear of anything fixed and of anyone standing there, not
 *   beside the house's door, and (for what hangs, as a dart board does) with
 *   a wall behind it. Otherwise it is said why, and the deed is kept.
 * - It is part of the house from then on: nobody can pick it up, it never
 *   decays, and it is no lockdown.
 * - Chopped with an axe by the house's owner, or by whoever placed it, it is
 *   taken apart and its deed goes back in their pack ("redeeding"). A house
 *   that falls or is pulled down leaves the deed of each of its add-ons on
 *   the floor where it stood.
 * - Before Age of Shadows a deed is blessed: it stays with whoever dies
 *   carrying it.
 *
 * What the add-ons do:
 *
 * - A forge or an anvil is one for smithing and smelting, a stone oven bakes
 *   and a fireplace cooks, a water trough fills a pitcher, a loom weaves and a
 *   spinning wheel spins: each by its look, which is what the trades and
 *   beverages and cloth ask of what stands near (game/crafting/crafting.ts, game/items/beverages.ts,
 *   game/crafting/cloth.ts), so a staff member's will do as well as a deed's.
 * - A training dummy trains the weapon in hand, a bow aside, up to 25
 *   points, from within the weapon's reach; it swings for three seconds after
 *   each blow, and cannot be used meanwhile, nor from a mount. A pickpocket
 *   dip trains Stealing to 25 from within a pace: bumped, it swings for three
 *   seconds. Each by a chance of a point of skill against fifty:
 *   (skill + 25) / 50.
 * - An archery butte trains a bow or crossbow to 25 from five or six paces
 *   straight in front of it, every two seconds, and keeps the score of each
 *   who shoots at it; the arrows and bolts that stay in it are gathered by
 *   using it from a pace away. Its deed is a reward of Clean Up Britannia,
 *   from High Seas (game/features/cleanup-britannia/index.ts); before it there is no deed, and a
 *   butte staff place works all the same.
 * - A flour mill takes two sheaves of wheat and, used from within four
 *   paces, grinds them for five seconds into a sack of flour.
 * - A dart board is thrown at with a knife in hand from within four paces,
 *   facing the wall it hangs on.
 * - From Mondain's Legacy on, the elven furniture and statues of the
 *   carpenters' recipe scrolls: the ornate elven chest, the elven dresser and
 *   the arcane bookshelf hold things (either piece opens it and takes what is dropped on it), and when one is
 *   taken apart what it held is left on the floor; the tall elven bed and
 *   the warrior and squirrel statues stand; a stone anvil is an anvil.
 * - A ballot box holds a question of up to six lines, set by
 *   the house's owner (or whoever placed it), and a vote of aye or nay from
 *   each who comes by; changing the question clears the votes.
 *
 * Which deeds there are: what carpenters make in these eras, with their
 * recipes (from the content folder), the stone tables masons carve from
 * Publish 16 on (the colour of their granite is the deed's, and so the
 * table's), and the fireplaces, which nobody makes
 * or sells and which staff may hand out. Tinkers make none before Samurai
 * Empire, and no vendor sells any. From Age of Shadows on, the
 * contest-winning mini house, a first-year veteran's reward
 * (game/features/veteran-rewards/index.ts). From Stygian Abyss on, Ter Mur's furniture: the gargish couches,
 * long tables and Ter Mur dressers and the soul forge (game/crafting/soul-forges.ts) that
 * carpenters make, and the large gargish beds and cots that masons do.
 *
 * Another system may place pieces of its own as an add-on of a house (a
 * veteran's banner or stone ankh): they are then no lockdown, and go back as
 * their deed when the house comes down, as these do, and chopping one is
 * that system's to answer.
 *
 * Offered to the rest of the game as "addons".
 */

/** One add-on: its deed (its kind, in words), what the deed is called, and its pieces. */
export interface AddonType {
  readonly deed: string;
  readonly name: string;
  /** Each piece: a graphic, or a scripted kind of item, and where it stands from where the deed was aimed. */
  readonly parts: readonly {
    readonly what: number | string;
    readonly dx: number;
    readonly dy: number;
    readonly dz?: number;
  }[];
  /** Where the wall it hangs on must be, from its first piece. */
  readonly wall?: { readonly dx: number; readonly dy: number };
  /** The expansion that brought it, if it was not there from the first. */
  readonly since?: EraKey;
  /** A deed named by the client's words, by number, in place of `name`, and blessed: a collection's reward. */
  readonly cliloc?: number;
  /** False for a deed named by the client's words that is not blessed for it: one a trade makes (the King's Collection's instruments). */
  readonly blessed?: false;
  /** The colour its deed is made in, and so its pieces (the Valley of One's black and white tiger rugs). */
  readonly hue?: number;
  /** The colour its deed alone is made in, its pieces keeping their own (the crystal and shadow furniture). */
  readonly deedHue?: number;
  /** Ways it may face, asked as the deed is used, each with its own pieces in place of `parts` (Clean Up Britannia's tiles, barding, dragon head). */
  readonly facings?: readonly {
    readonly name: string;
    readonly parts: AddonType['parts'];
    readonly wall?: { readonly dx: number; readonly dy: number };
  }[];
}

const FACING_WINDOW = windowKind(0x6f0a, import.meta.url, "an add-on deed's facing");

/** Which way an add-on is to face, asked as its deed is used: its ways by name, each standing for its place among them. */
export function facingSheet(deed: string, ways: readonly string[]) {
  const facings: Facing<number>[] = ways.map((label, value) => ({ value, label }));
  return facingDialog<number>({
    title: deed,
    text: 'Which way should it face?',
    facings,
    kind: FACING_WINDOW,
  });
}

previews(
  'add-on facing',
  {
    'south or east': () => facingSheet('a stone ankh deed', ['South', 'East']),
    'four ways': () => facingSheet('a hanging tapestry deed', ['North', 'East', 'South', 'West']),
    'long names': () =>
      facingSheet('a minotaur statue deed', [
        'Minotaur Attack South',
        'Minotaur Attack East',
        'Minotaur Defend South',
        'Minotaur Defend East',
      ]),
  },
  { description: 'An add-on deed used that may face more than one way.', file: import.meta.url },
);

const one = (what: number | string, dx = 0, dy = 0) => ({ what, dx, dy });
export const ADDONS: readonly AddonType[] = [
  // Furniture.
  {
    deed: 'small bed south deed',
    name: 'small bed (south) deed',
    parts: [one(0x0a63), one(0x0a5c, 0, 1)],
  },
  {
    deed: 'small bed east deed',
    name: 'small bed (east) deed',
    parts: [one(0x0a5d), one(0x0a62, 1, 0)],
  },
  {
    deed: 'large bed south deed',
    name: 'large bed (south) deed',
    parts: [one(0x0a83), one(0x0a7f, 0, 1), one(0x0a82, 1, 0), one(0x0a7e, 1, 1)],
  },
  {
    deed: 'large bed east deed',
    name: 'large bed (east) deed',
    parts: [one(0x0a7d), one(0x0a7c, 0, 1), one(0x0a79, 1, 0), one(0x0a78, 1, 1)],
  },
  {
    deed: 'dart board south deed',
    name: 'dart board (south) deed',
    parts: [one(0x1e2e)],
    wall: { dx: 0, dy: -1 },
  },
  {
    deed: 'dart board east deed',
    name: 'dart board (east) deed',
    parts: [one(0x1e2f)],
    wall: { dx: -1, dy: 0 },
  },
  { deed: 'ballot box deed', name: 'ballot box deed', parts: [one('ballot box')] },
  {
    deed: 'pentagram deed',
    name: 'pentagram deed',
    parts: [
      one(0x0fe7, -1, -1),
      one(0x0fe8, 0, -1),
      one(0x0feb, 1, -1),
      one(0x0fe6, -1, 0),
      one(0x0fea),
      one(0x0fee, 1, 0),
      one(0x0fe9, -1, 1),
      one(0x0fec, 0, 1),
      one(0x0fed, 1, 1),
    ],
  },
  {
    deed: 'abbatoir deed',
    name: 'abbatoir deed',
    parts: [
      one(0x120e, -1, -1),
      one(0x120f, 0, -1),
      one(0x1210, 1, -1),
      one(0x1215, -1, 0),
      one(0x1216),
      one(0x1211, 1, 0),
      one(0x1214, -1, 1),
      one(0x1213, 0, 1),
      one(0x1212, 1, 1),
    ],
  },
  // An arcanist's circle, from Mondain's Legacy on: what Arcane Circle is cast on (game/magic/spellweaving.ts).
  {
    deed: 'arcane circle deed',
    name: 'arcane circle deed',
    parts: [
      one(0x3083, -1, -1),
      one(0x3080, -1, 0),
      one(0x3082, 0, -1),
      one(0x3081, 1, -1),
      one(0x307d, -1, 1),
      one(0x307f),
      one(0x307e, 1, 0),
      one(0x307c, 0, 1),
      one(0x307b, 1, 1),
    ],
    since: 'ml',
  },
  // For tailors and cooks.
  { deed: 'spinningwheel east deed', name: 'spinning wheel (east) deed', parts: [one(0x1019)] },
  { deed: 'spinningwheel south deed', name: 'spinning wheel (south) deed', parts: [one(0x1015)] },
  { deed: 'loom east deed', name: 'loom (east) deed', parts: [one(0x1060), one(0x105f, 0, 1)] },
  { deed: 'loom south deed', name: 'loom (south) deed', parts: [one(0x1061), one(0x1062, 1, 0)] },
  {
    deed: 'stone oven east deed',
    name: 'stone oven (east) deed',
    parts: [one(0x092c), one(0x092b, 0, 1)],
  },
  {
    deed: 'stone oven south deed',
    name: 'stone oven (south) deed',
    parts: [one(0x0931, -1, 0), one(0x0930)],
  },
  {
    deed: 'flour mill east deed',
    name: 'flour mill (east) deed',
    parts: [one(0x1920, -1, 0), one(0x1922), one(0x1924, 1, 0)],
  },
  {
    deed: 'flour mill south deed',
    name: 'flour mill (south) deed',
    parts: [one(0x192c, 0, -1), one(0x192e), one(0x1930, 0, 1)],
  },
  {
    deed: 'water trough east deed',
    name: 'water trough (east) deed',
    parts: [one(0x0b41), one(0x0b42, 0, 1)],
  },
  {
    deed: 'water trough south deed',
    name: 'water trough (south) deed',
    parts: [one(0x0b43), one(0x0b44, 1, 0)],
  },
  // For smiths.
  { deed: 'small forge deed', name: 'small forge deed', parts: [one(0x0fb1)] },
  {
    deed: 'large forge east deed',
    name: 'large forge (east) deed',
    parts: [one(0x1986), one(0x198a, 0, 1), one(0x1996, 0, 2), one(0x1992, 0, 3)],
  },
  {
    deed: 'large forge south deed',
    name: 'large forge (south) deed',
    parts: [one(0x197a), one(0x197e, 1, 0), one(0x19a2, 2, 0), one(0x199e, 3, 0)],
  },
  { deed: 'anvil east deed', name: 'anvil (east) deed', parts: [one(0x0faf)] },
  { deed: 'anvil south deed', name: 'anvil (south) deed', parts: [one(0x0fb0)] },
  // The stone tables masons carve from Publish 16 on, in the colour of the granite they were carved of (game/crafting/crafting.ts).
  ...(
    [
      [
        'medium stone table east deed',
        'medium stone table (east) deed',
        [one(0x1202), one(0x1201, 0, 1)],
      ],
      [
        'medium stone table south deed',
        'medium stone table (south) deed',
        [one(0x1205), one(0x1204, 1, 0)],
      ],
      [
        'large stone table east deed',
        'large stone table (east) deed',
        [one(0x1202), one(0x1203, 0, 1), one(0x1201, 0, 2)],
      ],
      [
        'large stone table south deed',
        'large stone table (south) deed',
        [one(0x1205), one(0x1206, 1, 0), one(0x1204, 2, 0)],
      ],
    ] as const
  ).map(([deed, name, parts]): AddonType => ({ deed, name, parts, since: 'lbr' })),
  // For training.
  { deed: 'training dummy east deed', name: 'training dummy (east) deed', parts: [one(0x1074)] },
  { deed: 'training dummy south deed', name: 'training dummy (south) deed', parts: [one(0x1070)] },
  { deed: 'pickpocket dip east deed', name: 'pickpocket dip (east) deed', parts: [one(0x1ec3)] },
  { deed: 'pickpocket dip south deed', name: 'pickpocket dip (south) deed', parts: [one(0x1ec0)] },
  // Goza mats, which tailors weave from Samurai Empire on.
  ...(
    [
      ['goza mat east deed', 'goza mat (east) deed', [one(0x28a4, 1, 0), one(0x28a5)]],
      ['goza mat south deed', 'goza mat (south) deed', [one(0x28a6, 0, 1), one(0x28a7)]],
      ['square goza mat east deed', 'square goza mat (east) deed', [one(0x28a8)]],
      ['square goza mat south deed', 'square goza mat (south) deed', [one(0x28a9)]],
      [
        'brocade goza mat east deed',
        'brocade goza mat (east) deed',
        [one(0x28ab), one(0x28aa, 1, 0)],
      ],
      [
        'brocade goza mat south deed',
        'brocade goza mat (south) deed',
        [one(0x28ad), one(0x28ac, 0, 1)],
      ],
      ['brocade square goza mat east deed', 'brocade square goza mat (east) deed', [one(0x28ae)]],
      ['brocade square goza mat south deed', 'brocade square goza mat (south) deed', [one(0x28af)]],
    ] as const
  ).map(([deed, name, parts]): AddonType => ({ deed, name, parts, since: 'se' })),
  // Fireplaces, which nobody makes or sells: for staff to give.
  {
    deed: 'stone fireplace east deed',
    name: 'stone fireplace (east) deed',
    parts: [one(0x0959), one(0x0953, 0, 1)],
  },
  {
    deed: 'stone fireplace south deed',
    name: 'stone fireplace (south) deed',
    parts: [one(0x0967, -1, 0), one(0x0961)],
  },
  {
    deed: 'sandstone fireplace east deed',
    name: 'sandstone fireplace (east) deed',
    parts: [one(0x0489), one(0x0475, 0, 1)],
  },
  {
    deed: 'sandstone fireplace south deed',
    name: 'sandstone fireplace (south) deed',
    parts: [one(0x0482, -1, 0), one(0x047b)],
  },
  {
    deed: 'gray brick fireplace east deed',
    name: 'gray brick fireplace (east) deed',
    parts: [one(0x093d), one(0x0937, 0, 1)],
  },
  {
    deed: 'gray brick fireplace south deed',
    name: 'gray brick fireplace (south) deed',
    parts: [one(0x094b, -1, 0), one(0x0945)],
  },
  // A veteran's reward: the mini house of the Malas Mountain Pass, its four pieces laid out from the far corner.
  {
    deed: 'contest mini house deed',
    name: 'Mini House: Contest Winning House Design',
    parts: [one(0x2313), one(0x2314, 1, 0), one(0x2315, 0, 1), one(0x2316, 1, 1)],
    since: 'aos',
  },
  // Mondain's Legacy's veterans' add-ons that only stand (the rest are game/features/veteran-rewards/addons.ts): the second contest mini
  // house, the Church at Night, its three pieces from the far corner (its words, 1072216, are of Mondain's Legacy);
  // the minotaur statue (Publish 55: "2 variants, each in 2 facings"); the bloody pentagram (Publish 55: "works
  // with Arcane Circle to produce a Spellweaving arcane focus", game/magic/spellweaving.ts).
  {
    deed: 'church at night mini house deed',
    name: 'Mini House: Contest 2004 Winning House Design',
    cliloc: 1072216,
    parts: [one(0x2319, 1, 0), one(0x2317, 0, 1), one(0x2318, 1, 1)],
    since: 'ml',
  },
  {
    deed: 'minotaur statue deed',
    name: 'Minotaur Statue',
    cliloc: 1080409,
    parts: [],
    facings: [
      {
        name: 'Minotaur Attack South',
        parts: [one(0x306c), one(0x306d, -1, 0), one(0x306e, 0, -1)],
      },
      {
        name: 'Minotaur Attack East',
        parts: [one(0x3074), one(0x3075, -1, 0), one(0x3076, 0, -1)],
      },
      { name: 'Minotaur Defend South', parts: [one(0x3072), one(0x3073, 0, -1)] },
      {
        name: 'Minotaur Defend East',
        parts: [one(0x306f), one(0x3070, -1, 0), one(0x3071, 0, -1)],
      },
    ],
    since: 'ml',
  },
  {
    deed: 'bloody pentagram deed',
    name: 'Bloody Pentagram',
    cliloc: 1080384,
    parts: [
      ...[0x1cf9, 0x1cf8, 0x1cf7, 0x1cf6, 0x1cf5].map((graphic, i) => one(graphic, 0, i + 1)),
      ...[0x1cfb, 0x1cfa, 0x1d09, 0x1d08, 0x1d07, 0x1cf4].map((graphic, i) => one(graphic, 1, i)),
      ...[0x1cfc, 0x1d0a, 0x1d11, 0x1d10, 0x1d06, 0x1cf3].map((graphic, i) => one(graphic, 2, i)),
      ...[0x1cfd, 0x1d0b, 0x1d12, 0x1d0f, 0x1d05, 0x1cf2].map((graphic, i) => one(graphic, 3, i)),
      ...[0x1cfe, 0x1d0c, 0x1d0d, 0x1d0e, 0x1d04, 0x1cf1].map((graphic, i) => one(graphic, 4, i)),
      ...[0x1cff, 0x1d00, 0x1d01, 0x1d02, 0x1d03].map((graphic, i) => one(graphic, 5, i)),
    ],
    since: 'ml',
  },
  // The Vesper Museum's replica of Lord British's throne, a reward of its collection (game/features/collections/index.ts).
  {
    deed: 'lord british throne deed',
    name: "Lord British's Throne",
    parts: [one(0x1526), one(0x1527, 0, -1)],
    since: 'ml',
    cliloc: 1073243,
  },
  // Mondain's Legacy's elven furniture and statues, which carpenters make from recipe scrolls (game/crafting/_recipes.ts) and
  // Heartwood's carpenters' satchels hold. The chest, the dresser and the bookshelf hold things in their first piece,
  // which their other piece opens too (housing/elven-furniture.ts); the stone anvils are anvils for smithing.
  ...(
    [
      ['warrior statue south deed', 'warrior statue (south) deed', [one(0x2d13)]],
      ['warrior statue east deed', 'warrior statue (east) deed', [one(0x2d12)]],
      ['squirrel statue south deed', 'squirrel statue (south) deed', [one(0x2d11)]],
      ['squirrel statue east deed', 'squirrel statue (east) deed', [one(0x2d10)]],
      [
        'arcane book shelf deed south',
        'arcane bookshelf (south) deed',
        [one(0x3084), one('arcane bookshelf south piece', -1, 0)],
      ],
      [
        'arcane book shelf deed east',
        'arcane bookshelf (east) deed',
        [one(0x3086), one('arcane bookshelf east piece', 0, -1)],
      ],
      [
        'ornate elven chest south deed',
        'ornate elven chest (south) deed',
        [one(0x3098), one('ornate elven chest south piece', -1, 0)],
      ],
      [
        'ornate elven chest east deed',
        'ornate elven chest (east) deed',
        [one(0x309a), one('ornate elven chest east piece', 0, -1)],
      ],
      [
        'elven dresser deed south',
        'elven dresser (south) deed',
        [one(0x30e6), one('elven dresser south piece', -1, 0)],
      ],
      [
        'elven dresser deed east',
        'elven dresser (east) deed',
        [one(0x30e4), one('elven dresser east piece', 0, -1)],
      ],
      [
        'tall elven bed south deed',
        'tall elven bed (south) deed',
        [one(0x3058), one(0x3057, -1, 1), one(0x3059, 0, -1), one(0x3056, 0, 1)],
      ],
      [
        'tall elven bed east deed',
        'tall elven bed (east) deed',
        [one(0x3054), one(0x3053, 1, 0), one(0x3055, 2, -1), one(0x3052, 2, 0)],
      ],
      ['stone anvil south deed', 'stone anvil (south) deed', [one(0x2dd5)]],
      ['stone anvil east deed', 'stone anvil (east) deed', [one(0x2dd6)]],
    ] as const
  ).map(([deed, name, parts]): AddonType => ({ deed, name, parts, since: 'ml' })),
  // Stygian Abyss's furniture of Ter Mur, which carpenters (the couches, long tables and dressers, and the soul forge,
  // game/crafting/soul-forges.ts) and masons (the beds and cots) make: each stands as its pieces.
  ...(
    [
      ['gargish couch east deed', 'gargish couch (east) deed', [one(0x402a), one(0x4029, 0, -1)]],
      ['gargish couch south deed', 'gargish couch (south) deed', [one(0x4027), one(0x4028, 1, 0)]],
      ['long table south deed', 'long table (south) deed', [one(0x402f), one(0x4030, 1, 0)]],
      ['long table east deed', 'long table (east) deed', [one(0x4031), one(0x4032, 0, 1)]],
      [
        'ter mur dresser east deed',
        'Ter Mur style dresser (east) deed',
        [one(0x402e), one(0x402d, 0, -1)],
      ],
      [
        'ter mur dresser south deed',
        'Ter Mur style dresser (south) deed',
        [one(0x402b), one(0x402c, 1, 0)],
      ],
      [
        'large gargoyle bed south deed',
        'large gargish bed (south) deed',
        [0, 1, 2].flatMap((dx) => [0, 1, 2].map((dy) => one(0x4010 + dx + dy * 3, dx, dy))),
      ],
      [
        'large gargoyle bed east deed',
        'large gargish bed (east) deed',
        [0, 1, 2].flatMap((dx) => [0, 1, 2].map((dy) => one(0x4019 + dx + dy * 3, dx, dy))),
      ],
      ['gargish cot east deed', 'gargish cot (east) deed', [one(0x400e), one(0x400f, 1, 0)]],
      ['gargish cot south deed', 'gargish cot (south) deed', [one(0x400d), one(0x400c, 0, -1)]],
      [
        'soul forge deed',
        'soul forge deed',
        [0, 1, 2, 3].flatMap((dy) => [0, 1, 2, 3].map((dx) => one(0x4263 + dx + dy * 4, dx, dy))),
      ],
    ] as const
  ).map(([deed, name, parts]): AddonType => ({ deed, name, parts, since: 'sa' })),
  // The King's Collection's instruments (Publish 82, High Seas), which carpenters make (game/crafting/crafting.ts): each
  // one piece that plays when used (game/items/playable-instruments.ts), a wall mounted bell ten above the floor. Their
  // deeds go by the client's words and are not blessed; the pieces take the deed's colour.
  ...(
    [
      ['cello deed', 'cello', 1098390, 'cello component', 0],
      ['cow bell deed', 'cow bell', 1098418, 'cow bell component', 0],
      ['trumpet deed', 'trumpet', 1098388, 'trumpet component', 0],
      [
        'wall mounted bell south deed',
        'Wall Mounted Bell (South)',
        1154162,
        'wall mounted bell south component',
        10,
      ],
      [
        'wall mounted bell east deed',
        'Wall Mounted Bell (East)',
        1154163,
        'wall mounted bell east component',
        10,
      ],
    ] as const
  ).map(([deed, name, cliloc, piece, dz]): AddonType => ({
    deed,
    name,
    cliloc,
    blessed: false,
    parts: [{ what: piece, dx: 0, dy: 0, ...(dz ? { dz } : {}) }],
    since: 'hs',
  })),
  // Medusa's floor, one of her artifacts (game/items/sa-artifacts.ts): five tiles by five round the first, each its own piece of her likeness.
  {
    deed: 'medusa floor tile deed',
    name: 'Medusa Floor deed',
    parts: (
      [
        [0x40cd, 0, 0],
        [0x40cf, 2, 1],
        [0x40c1, -2, 2],
        [0x40c2, -1, -2],
        [0x40c5, 2, -2],
        [0x40d6, -1, 2],
        [0x40c3, 0, -2],
        [0x40d9, -2, -2],
        [0x40c4, 1, -2],
        [0x40c6, -2, 0],
        [0x40ca, 2, -1],
        [0x40d3, 1, -1],
        [0x40ce, 1, 1],
        [0x40c9, 1, 0],
        [0x40cb, -2, -1],
        [0x40d1, -1, 1],
        [0x40d2, 0, 1],
        [0x40d4, 2, 0],
        [0x40cc, -1, -1],
        [0x40d5, 2, 2],
        [0x40d0, -2, 1],
        [0x40c8, 0, -1],
        [0x40c7, -1, 0],
        [0x40d7, 0, 2],
        [0x40d8, 1, 2],
      ] as const
    ).map(([what, dx, dy]) => one(what, dx, dy)),
    since: 'sa',
  },
  // High Seas' sea bosses' (game/creatures/sea-bosses.ts): the enchanted blade and vortex, and a soul forge of one tile (the small soul forge's piece, game/crafting/soul-forges.ts).
  {
    deed: 'enchanted blade deed',
    name: 'A deed for an enchanted blade',
    parts: [one(14240)],
    since: 'hs',
  },
  {
    deed: 'enchanted vortex deed',
    name: 'A deed for an enchanted vortex',
    parts: [one(14284)],
    since: 'hs',
  },
  // High Seas' Wrong's (game/features/wrong/index.ts): a Torture Rack stolen from the dungeon comes away as its deed.
  {
    deed: 'torture rack east deed',
    name: 'Torture Rack (East)',
    parts: [one(0x4aab), one(0x4aa3, 0, 1), one(0x4aa2, 0, 2)],
    since: 'hs',
  },
  {
    deed: 'torture rack south deed',
    name: 'Torture Rack (South)',
    parts: [one(0x4aa0), one(0x4aa1, 1, 0), one(0x4aad, 2, 0)],
    since: 'hs',
  },
  // High Seas' Exodus Encounter's (game/features/exodus/index.ts): a Nexus of one's own, from the keypunch reader.
  {
    deed: 'nexus deed',
    name: 'Nexus Deed',
    parts: (
      [
        [19324, -1, 1],
        [19326, 0, 0],
        [19319, 1, 2],
        [19321, 2, 1],
        [19323, 0, 1],
        [19327, 1, -1],
        [19316, 1, 1],
        [19322, 0, -1],
        [19320, 2, 2],
        [19325, 1, 0],
        [19318, 0, 2],
        [19317, -1, 2],
      ] as const
    ).map(([what, dx, dy]) => one(what, dx, dy)),
    since: 'hs',
  },
  {
    deed: 'mini soul forge deed',
    name: 'a one tile soulforge deed',
    parts: [one(0x44c7)],
    since: 'hs',
  },
  // Clean Up Britannia's rewards, from High Seas (game/features/cleanup-britannia/index.ts): the chaos and virtue tiles of
  // two by two, the horse barding and the dragon's head on its wall, each facing as its owner chooses;
  // the fire pit; and the archery butte's deed, of a butte that works as any butte does.
  {
    deed: 'chaos tile deed',
    name: 'Chaos Tile Deed',
    cliloc: 1080490,
    parts: [one(5347), one(5348, 0, 1), one(5349, 1, 1), one(5350, 1, 0)],
    since: 'hs',
  },
  ...(
    [
      ['honesty', 1080488, 5279],
      ['compassion', 1080481, 5287],
      ['valor', 1080486, 5303],
      ['spirituality', 1080484, 5311],
      ['honor', 1080485, 5319],
      ['humility', 1080483, 5327],
      ['sacrifice', 1080482, 5386],
      ['justice', 1080487, 5295],
    ] as const
  ).map(([virtue, cliloc, first]): AddonType => ({
    deed: `${virtue} virtue tile deed`,
    name: `${virtue[0]!.toUpperCase()}${virtue.slice(1)} Virtue Tile Deed`,
    cliloc,
    parts: [],
    facings: (
      [
        ['West', first],
        ['North', first + 4],
      ] as const
    ).map(([name, at]) => ({
      name,
      parts: [one(at), one(at + 1, 0, 1), one(at + 2, 1, 1), one(at + 3, 1, 0)],
    })),
    since: 'hs',
  })),
  {
    deed: 'horse barding deed',
    name: 'Horse Barding',
    cliloc: 1080212,
    parts: [],
    facings: [
      { name: 'South', parts: [one(4984), one(4985, 0, -1)] },
      { name: 'East', parts: [one(4983), one(4982, -1, 0)] },
    ],
    since: 'hs',
  },
  {
    deed: 'dragon head deed',
    name: 'Dragon Head',
    cliloc: 1080209,
    parts: [],
    facings: [
      { name: 'South', parts: [{ what: 0x2234, dx: 0, dy: 0, dz: 10 }], wall: { dx: 0, dy: -1 } },
      { name: 'East', parts: [{ what: 0x2235, dx: 0, dy: 0, dz: 10 }], wall: { dx: -1, dy: 0 } },
    ],
    since: 'hs',
  },
  { deed: 'fire pit deed', name: 'Fire Pit', cliloc: 1080206, parts: [one(10749)], since: 'hs' },
  // An Artisan's treasure chest's decoration, from Endless Journey (Publish 105, game/features/treasure-maps/forgotten-treasures.ts): three by three, facing south or east.
  {
    deed: 'skull tiled floor deed',
    name: 'Skull Tiled Floor',
    parts: [],
    facings: [
      {
        name: 'South',
        parts: [
          one(0xa34f),
          one(0xa350, -1, 0),
          one(0xa34e, 1, 0),
          one(0xa34b, 1, 1),
          one(0xa34c, 0, 1),
          one(0xa34d, -1, 1),
          one(0xa351, 1, -1),
          one(0xa352, 0, -1),
          one(0xa353, -1, -1),
        ],
      },
      {
        name: 'East',
        parts: [
          one(0xa358),
          one(0xa357, 0, 1),
          one(0xa359, 0, -1),
          one(0xa354, 1, 1),
          one(0xa355, 1, 0),
          one(0xa356, 1, -1),
          one(0xa35a, -1, 1),
          one(0xa35b, -1, 0),
          one(0xa35c, -1, -1),
        ],
      },
    ],
    since: 'ej',
  },
  // Vice vs Virtue's rewards, from High Seas (game/features/vice-vs-virtue/index.ts): the eight dungeons' floor tiles, two by two,
  // facing north or east.
  ...TILES.map(([dungeon, first, cliloc]): AddonType => ({
    deed: `${dungeon} vvv tile deed`,
    name: `${dungeon[0]!.toUpperCase()}${dungeon.slice(1)} Tile`,
    cliloc,
    parts: [],
    facings: (
      [
        ['North', first],
        ['East', first + 4],
      ] as const
    ).map(([name, at]) => ({
      name,
      parts: [one(at), one(at + 1, 1, 0), one(at + 2, 0, 1), one(at + 3, 1, 1)],
    })),
    since: 'hs',
  })),
  // The 2014 holiday gift's marble fireplaces, from High Seas (Publish 88: game/features/holiday-gifts/index.ts), each facing south or east
  // ("Choose a Facing:"), lit and doused by using it (features/holiday-gifts/items.ts).
  ...(
    [
      ['green', 1155698, [0x9a5c, 0x9a5b, 0x9a5a], [0x9a59, 0x9a58, 0x9a57]],
      ['blue', 1155696, [0x9a56, 0x9a55, 0x9a54], [0x9a53, 0x9a52, 0x9a51]],
      ['gold', 1155697, [0x9a50, 0x9a4f, 0x9a4e], [0x9a4d, 0x9a4c, 0x9a4b]],
    ] as const
  ).map(([colour, cliloc, south, east]): AddonType => ({
    deed: `${colour} marble fireplace deed`,
    name: `${colour[0]!.toUpperCase()}${colour.slice(1)} Marble Fireplace`,
    cliloc,
    parts: [],
    facings: [
      { name: 'South', parts: [one(south[0], -1, 0), one(south[1]), one(south[2], 1, 0)] },
      { name: 'East', parts: [one(east[0], 0, -1), one(east[1]), one(east[2], 0, 1)] },
    ],
    since: 'hs',
  })),
  // Rising Tide's decorative dragon cannon (Endless Journey, the Black Market's second month: game/features/rising-tide/index.ts), facing
  // any of the four ways, a cannon of three pieces that fires nothing.
  {
    deed: 'decorative dragon cannon deed',
    name: 'Decorative Dragon Cannon',
    cliloc: 1158926,
    parts: [],
    facings: [
      { name: 'North', parts: [one(0x44f4), one(0x44f3, 0, 1), one(0x44f5, 0, -1)] },
      { name: 'East', parts: [one(0x44f7), one(0x44f6, 1, 0), one(0x44f8, -1, 0)] },
      { name: 'South', parts: [one(0x4221), one(0x4222, 0, 1), one(0x4220, 0, -1)] },
      { name: 'West', parts: [one(0x424a), one(0x4223, 1, 0), one(0x418f, -1, 0)] },
    ],
    since: 'ej',
  },
  {
    deed: 'archery butte deed',
    name: 'Archery Butte',
    cliloc: 1080205,
    parts: [],
    facings: [
      { name: 'East', parts: [one(0x100a)] },
      { name: 'South', parts: [one(0x100b)] },
    ],
    since: 'hs',
  },
  // The tailors' bulk order rewards (game/features/bulk-orders/index.ts), in every era: the stretched hides, the flower tapestries and the bear rugs.
  ...(
    [
      ['small stretched hide east deed', 'small stretched hide (east) deed', [one(0x1069)]],
      ['small stretched hide south deed', 'small stretched hide (south) deed', [one(0x107a)]],
      ['medium stretched hide east deed', 'medium stretched hide (east) deed', [one(0x106b)]],
      ['medium stretched hide south deed', 'medium stretched hide (south) deed', [one(0x107c)]],
      [
        'light flower tapestry east deed',
        'light flower tapestry (east) deed',
        [one(0x0fdc), one(0x0fdb, 0, 1)],
      ],
      [
        'light flower tapestry south deed',
        'light flower tapestry (south) deed',
        [one(0x0fd9), one(0x0fda, 1, 0)],
      ],
      [
        'dark flower tapestry east deed',
        'dark flower tapestry (east) deed',
        [one(0x0fe0), one(0x0fdf, 0, 1)],
      ],
      [
        'dark flower tapestry south deed',
        'dark flower tapestry (south) deed',
        [one(0x0fdd), one(0x0fde, 1, 0)],
      ],
      ...(
        [
          ['brown', 0x1e40, 0x1e36],
          ['polar', 0x1e53, 0x1e49],
        ] as const
      ).flatMap(([bear, east, south]) => [
        [
          `${bear} bear rug east deed`,
          `${bear} bear rug (east) deed`,
          (
            [
              [1, 1],
              [1, 0],
              [1, -1],
              [0, -1],
              [0, 0],
              [0, 1],
              [-1, 1],
              [-1, 0],
              [-1, -1],
            ] as const
          ).map(([dx, dy], i) => one(east + i, dx, dy)),
        ] as const,
        [
          `${bear} bear rug south deed`,
          `${bear} bear rug (south) deed`,
          (
            [
              [1, 1],
              [0, 1],
              [-1, 1],
              [-1, 0],
              [0, 0],
              [1, 0],
              [1, -1],
              [0, -1],
              [-1, -1],
            ] as const
          ).map(([dx, dy], i) => one(south + i, dx, dy)),
        ] as const,
      ]),
    ] as const
  ).map(([deed, name, parts]): AddonType => ({ deed, name, parts })),
  // From High Seas, a tinker's distillery (Rustic Theme Pack, June 2011), facing south or east; used, it distills
  // liquor (game/crafting/distillery.ts).
  {
    deed: 'distillery south addon deed',
    name: 'distillery (south)',
    parts: [one(15800), one(15801, -1, 0)],
    since: 'hs',
  },
  {
    deed: 'distillery east addon deed',
    name: 'distillery (east)',
    parts: [one(15802), one(15803, 0, 1)],
    since: 'hs',
  },
  // From Time of Legends, a cook's bulk order reward: the plum tree, its two pieces one tree, whose plums are picked from it (game/features/bulk-orders/rewards.ts).
  {
    deed: 'plum tree deed',
    name: 'Plum Tree',
    parts: [one('plum tree'), one('plum tree canopy')],
    since: 'tol',
  },
  // From Time of Legends, the Valley of One's treasures (Publish 92: features/valley-of-one/index.ts): the tiger rugs, in
  // orange, black and white (the deed's colour, and so the rug's), facing south or east; the Great Ape's banana hoard,
  // small, medium or large; the dragon turtle fountain, facing south or east.
  ...(
    [
      ['tiger rug deed', 1156481, 0],
      ['black tiger rug deed', 1156482, 1175],
      ['white tiger rug deed', 1156483, 2500],
    ] as const
  ).map(([deed, cliloc, hue]): AddonType => ({
    deed,
    name: 'Tiger Rug',
    cliloc,
    parts: [],
    facings: [
      {
        name: 'South',
        parts: [
          one(40057),
          one(40058, -1, 0),
          one(40059, 0, -1),
          one(40060, -1, -1),
          one(40061, 0, -2),
          one(40062, -1, -2),
        ],
      },
      {
        name: 'East',
        parts: [
          one(40051),
          one(40052, 0, -1),
          one(40053, -1, 0),
          one(40054, -1, -1),
          one(40055, -2, 0),
          one(40056, -2, -1),
        ],
      },
    ],
    ...(hue ? { hue } : {}),
    since: 'tol',
  })),
  {
    deed: 'banana hoard deed',
    name: "Great Ape's Banana Hoard",
    cliloc: 1156556,
    parts: [],
    facings: [
      {
        name: 'Small',
        parts: [one(40047), one(40046, -1, 0), one(40049, 0, -1), one(40050, -1, -1)],
      },
      {
        name: 'Medium',
        parts: [one(40043), one(40044, 0, -1), one(40048, -1, 0), one(40045, -1, -1)],
      },
      { name: 'Large', parts: [one(40042), one(40040, -1, 0), one(40041, 0, -1)] },
    ],
    since: 'tol',
  },
  // From Time of Legends, Hal's rewards of the Treasures of Kotl City (Publish 94: game/features/kotl-city/index.ts): the skeletal hangman,
  // whose lower piece names whoever placed it, and the Kotl sacrificial altar, each facing south or east.
  {
    deed: 'skeletal hangman deed',
    name: 'Skeletal Hangman',
    cliloc: 1156982,
    parts: [],
    facings: [
      { name: 'South', parts: [one(0x9d39), one('skeletal hangman', 0, 1)] },
      { name: 'East', parts: [one(0x9d3b), one('skeletal hangman east', 1, 0)] },
    ],
    since: 'tol',
  },
  {
    deed: 'kotl sacrificial altar deed',
    name: 'Kotl Sacrificial Altar',
    cliloc: 1124311,
    parts: [],
    facings: [
      {
        name: 'South',
        parts: [one(0x9d63), one(0x9d64, 1, 0), one(0x9d65, 0, 1), one(0x9d66, 1, 1)],
      },
      {
        name: 'East',
        parts: [one(0x9d5f), one(0x9d60, 0, 1), one(0x9d61, 1, 0), one(0x9d62, 1, 1)],
      },
    ],
    since: 'tol',
  },
  {
    deed: 'dragon turtle fountain deed',
    name: 'Dragon Turtle Fountain',
    cliloc: 1156488,
    parts: [],
    facings: [
      {
        name: 'South',
        parts: [one(40087), one(40089, 0, -1), one(40088, 1, -1), one(40090, 1, -2)],
      },
      {
        name: 'East',
        parts: [one(40092), one(40093, -1, 0), one(40094, -1, 1), one(40096, -2, 1)],
      },
    ],
    since: 'tol',
  },
  // From Time of Legends, the Myrmidex Threat's raw moonstone (Publish 93: "a decorative house addon in short or tall
  // versions", the Eodonian reward bag's).
  {
    deed: 'raw moonstone large deed',
    name: 'Raw Moonstone (tall)',
    cliloc: 1156703,
    parts: [one(40129)],
    since: 'tol',
  },
  {
    deed: 'raw moonstone small deed',
    name: 'Raw Moonstone (short)',
    cliloc: 1156702,
    parts: [one(40136)],
    since: 'tol',
  },
  // From Time of Legends, the Horn of Plenty's tables (Publish 95: game/features/huntmaster/index.ts), facing south or east; the formal
  // dining table "Can be dyed with furniture and natural dyes" (game/items/dyes.ts, game/crafting/staining.ts), all of it at once.
  {
    deed: 'buffet table deed',
    name: 'Buffet Table',
    cliloc: 1157068,
    parts: [],
    facings: [
      {
        name: 'South',
        parts: [
          one(40269),
          one(40270, 0, 1),
          one(40271, 1, 0),
          one(40272, 1, 1),
          one(40273, 2, 0),
          one(40274, 2, 1),
          one(40265, -2, 0),
          one(40266, -2, 1),
          one(40267, -1, 0),
          one(40268, -1, 1),
        ],
      },
      {
        name: 'East',
        parts: [
          one(40259),
          one(40264, 1, 2),
          one(40263, 0, 2),
          one(40262, 1, 1),
          one(40261, 0, 1),
          one(40260, 1, 0),
          one(40258, 1, -1),
          one(40257, 0, -1),
          one(40256, 1, -2),
          one(40255, 0, -2),
        ],
      },
    ],
    since: 'tol',
  },
  {
    deed: 'formal dining table deed',
    name: 'Formal Dining Table',
    cliloc: 1157069,
    parts: [],
    facings: [
      {
        name: 'South',
        parts: [
          one(40311),
          one(40318, 3, 1),
          one(40317, 3, 0),
          one(40316, 2, 1),
          one(40315, 2, 0),
          one(40314, 1, 1),
          one(40313, 1, 0),
          one(40312, 0, 1),
          one(40310, -1, 1),
          one(40309, -1, 0),
          one(40308, -2, 1),
          one(40307, -2, 0),
        ],
      },
      {
        name: 'East',
        parts: [
          one(40299),
          one(40306, 1, 3),
          one(40305, 0, 3),
          one(40304, 1, 2),
          one(40303, 0, 2),
          one(40302, 1, 1),
          one(40301, 0, 1),
          one(40300, 1, 0),
          one(40298, 1, -1),
          one(40297, 0, -1),
          one(40295, 0, -2),
          one(40296, 1, -2),
        ],
      },
    ],
    since: 'tol',
  },
  // From Time of Legends, the 19th anniversary's weathered bronze sculptures (Publish 94: a tinker's, by recipes
  // 459 to 462 the gift token gives), each of one piece, in the colour of its deed.
  ...(
    [
      ['weathered bronze globe sculpture deed', 1156881, 0x9cef],
      // Its kind as the trade's recipe names it, from its type's name ("ManOnABench").
      ['weathered bronze man on abench deed', 1156882, 0x9d05],
      ['weathered bronze fairy sculpture deed', 1156883, 0x9d09],
      ['weathered bronze archer deed', 1156884, 0x9d2e],
    ] as const
  ).map(([deed, cliloc, graphic]): AddonType => ({
    deed,
    name: 'weathered bronze sculpture',
    cliloc,
    parts: [one(graphic)],
    since: 'tol',
  })),
  // Earlier anniversaries' pieces that the 20th anniversary's token gives (Publish 98.1, game/features/anniversary-gifts/index.ts): the
  // Codex of Virtue (1113919, Stygian Abyss's words), the small display cases (High Seas'), and the harpsichord
  // (Publish 78's 15th anniversary), facing south or east, in its deed's colour.
  {
    deed: 'codex of virtue deed',
    name: 'a Codex of Virtue deed',
    cliloc: 1113919,
    parts: Array.from({ length: 36 }, (_, i) => one(16602 + i, (i % 6) - 2, Math.floor(i / 6) - 2)),
    since: 'sa',
  },
  {
    deed: 'small display case south deed',
    name: 'Small Display Case (South)',
    cliloc: 1155842,
    parts: [one(0x0b0a), { what: 0x0b0c, dx: 0, dy: 0, dz: 3 }],
    since: 'hs',
  },
  {
    deed: 'small display case east deed',
    name: 'Small Display Case (East)',
    cliloc: 1155843,
    parts: [one(0x0b09), { what: 0x0b0b, dx: 0, dy: 0, dz: 3 }],
    since: 'hs',
  },
  {
    deed: 'harpsichord deed',
    name: 'Harpsichord Deed',
    cliloc: 1152937,
    parts: [],
    facings: [
      {
        name: 'South',
        parts: [
          one(25544),
          one(25539, 2, 0),
          one(25540, 2, 1),
          one(25545, -1, 0),
          one(25543, 0, 1),
          one(25541, 1, 1),
          one(25542, 1, 0),
        ],
      },
      {
        name: 'East',
        parts: [
          one(25536),
          one(25532, 1, 2),
          one(25533, 0, 2),
          one(25538, 0, -1),
          one(25537, 1, 0),
          one(25535, 1, 1),
          one(25534, 0, 1),
        ],
      },
    ],
    since: 'hs',
  },
  // The 9th anniversary's crystal and shadow furniture (Mondain's Legacy, Publish 43: "Crystal and Shadow
  // furniture", a random piece in each character's gift box, and the crystal and shadow tokens' boxes of all of
  // them, game/features/anniversary-gifts/index.ts): blessed deeds, the crystal ones' of colour 1173 and the shadow ones' 1908,
  // their pieces of their own colours; some facing south or east.
  ...ANNIVERSARY_FURNITURE.map(([deed, cliloc, deedHue, parts, facings]): AddonType => ({
    deed,
    name: deed,
    cliloc,
    deedHue,
    parts: parts.map(([what, dx, dy]) => one(what, dx, dy)),
    ...(facings
      ? {
          facings: facings.map(([name, pieces]) => ({
            name,
            parts: pieces.map(([what, dx, dy]) => one(what, dx, dy)),
          })),
        }
      : {}),
    since: 'ml',
  })),
  // Endless Journey's Ultima Store sets' add-ons, to be had from staff (game/features/store-items/index.ts).
  ...STORE_ADDONS,
];
const typeOf = (deed: string | undefined): AddonType | undefined =>
  ADDONS.find((type) => type.deed === deed);

/** The flour mill's pieces at each stage (empty, filled, grinding). */
const MILL_STAGES: readonly (readonly [number, number, number])[] = [
  [0x1920, 0x1921, 0x1925],
  [0x1922, 0x1923, 0x1926],
  [0x1924, 0x1924, 0x1928],
  [0x192c, 0x192d, 0x1931],
  [0x192e, 0x192f, 0x1932],
  [0x1930, 0x1930, 0x1934],
];
export const MILL_PARTS: readonly number[] = [...new Set(MILL_STAGES.flat())];
const MILL_HOLDS = 2;
const MILL_SECONDS = 5;
const FLOUR = [0x1039, 0x1045];

/** What is kept of each add-on, by the serial of its first piece. */
interface Placed {
  deed: string;
  parts: number[];
  house: number;
  /** Who placed it. */
  by: number;
  /** The deed's colour, kept for the deed it goes back to. */
  hue: number;
  /** A flour mill's wheat, of two. */
  wheat?: number;
  /** Placed by another system, which answers when it is chopped: that system's name. */
  answers?: string;
  /** What the deed it goes back to keeps (a veteran's reward's mark). */
  deedData?: Record<string, unknown>;
}

/** What this system offers under the name "addons". */
export interface Addons {
  /** Asks the holder of a deed where to place what it places, and places it there if it may stand there. */
  useDeed(deed: Thing, by: Being): void;
  /** Takes apart the add-on a thing is a piece of, for its deed, if someone chopping it may. False if it is no add-on's. */
  chop(by: Being, piece: Thing): boolean;
  /** Leaves the deeds of a house's add-ons on its floor, and takes the add-ons away: the house is coming down. */
  houseFalling(house: number): void;
  /** Done to a deed as it is made: blessed, before Age of Shadows. */
  deedMade(deed: Thing): void;
  /** The pieces of the add-on a thing is a piece of: itself alone, if it is no add-on's. */
  piecesOf(piece: Thing): Thing[];
  /** Who placed the add-on a thing is a piece of, by serial, if it is one. */
  placedBy(piece: Thing): number | undefined;
  /** A flour mill: wheat put in it from a sheaf (two make a sack), and grinding. */
  fillMill(piece: Thing, sheaf: Thing, by: Being): void;
  useMill(piece: Thing, by: Being): void;
  /** Why something placed by another system may not stand on a tile, by the rules these are placed by: a cliloc, or the house it would be in. */
  fitProblem(
    by: Being,
    at: Required<Spot>,
    wall?: { dx: number; dy: number },
    /** How far above the floor the piece stands, if it does. */
    raised?: number,
    /** Whether a floor above the ground floor will do: for whoever then puts the piece at that height (`place`), since a thing is made on the ground. */
    anyFloor?: boolean,
  ): { problem: number } | { house: number };
  /**
   * Checks and makes, in one go, the pieces of something another system places in a house, on whatever floor of it
   * they are aimed at: each part is what to make (a kind or a graphic) and where (`at`, its `z` the height it is to
   * stand at; `raised` if that is above the floor; `wall` for one that must hang on a wall beside it). All must be
   * in one house that `by` owns or co-owns. Why not, as a cliloc and with nothing made; or the house and the pieces,
   * each at its height and fixed in place, in the order asked. The caller then does what it will with them (`adopt`).
   */
  standParts(
    by: Being,
    parts: readonly {
      what: string | number;
      at: Required<Spot>;
      wall?: { dx: number; dy: number };
      raised?: number;
    }[],
  ): { problem: number } | { house: number; pieces: Thing[] };
  /** Makes pieces another system has placed an add-on of a house, which goes back as a deed of a kind when the house comes down, and which that system (by its name) is asked about when chopped. `by` is whoever placed it, or their serial if they are not in the game (the owner of a house whose guildstone became one). */
  adopt(
    pieces: readonly Thing[],
    deed: string,
    house: number,
    by: Being | number,
    options: { answers: string; deedData?: Record<string, unknown> },
  ): void;
  /** The pieces of each add-on placed in a house. */
  ofHouse(house: number): Thing[][];
  /** What the deed of the add-on a thing is a piece of will keep (a harpsichord's songs), if it is one. */
  deedDataOf(piece: Thing): Readonly<Record<string, unknown>> | undefined;
  /** Keeps more with the add-on's deed, for when it is re-deeded. False if the thing is no add-on's. */
  keepWithDeed(piece: Thing, data: Record<string, unknown>): boolean;
  /**
   * Takes away the add-on a thing is a piece of, its pieces and all, without a deed: for one whose own system gives
   * the deed back. What was kept of it, or nothing. With `settle`, the system that placed it settles what it holds
   * first, as when its house comes down (an auction safe's bids, a wall safe's gold): for a house made anew about it.
   */
  takeOff(
    piece: Thing,
    settle?: boolean,
  ):
    | {
        deed: string;
        by: number;
        house: number;
        hue: number;
        deedData?: Record<string, unknown>;
        /** The system that placed it, by name, if another did: whoever then makes its deed tells that system (`deedLeft`). */
        answers?: string;
      }
    | undefined;
}

export default system(
  'addons',
  ({ engine, shard, store, provide, use }) => {
    const houses = (): Houses | undefined => use<Houses>('houses');
    const keyOf = (head: number): string => `addon:${head}`;
    const recordOf = (piece: Thing): { head: number; placed: Placed } | undefined => {
      const head = Number(piece.data['addon'] ?? 0);
      const placed = head ? store.get<Placed>(keyOf(head)) : undefined;
      return placed ? { head, placed } : undefined;
    };

    const deedMade = (deed: Thing): void => {
      if (typeOf(deed.kind) && !engine.era.atLeast('aos')) deed.set('blessed', true);
    };

    /**
     * Why a piece may not stand on a tile of a house: a cliloc, or nothing. A
     * piece that stands above the floor (a dragon's head on its wall, a
     * display case's glass) says by how much it is `raised`. The floor it is
     * over is the ground floor, or with `anyFloor` any floor above it: for
     * whoever then puts the piece at that height, since a thing is made on
     * the ground.
     */
    function problemAt(
      by: Being,
      at: Required<Spot>,
      wall: { dx: number; dy: number } | undefined,
      raised = 0,
      anyFloor = false,
    ): { problem: number } | { house: number } {
      const house = engine.houseAt(at);
      if (!house || !(houses()?.coOwns(by, house.serial) ?? false)) return { problem: 500274 }; // You can only place this in a house that you own!
      const base = at.z - raised;
      if (engine.standableZ(at) !== base) {
        // An upper floor: a floor at that height, with no wall standing on it.
        const under = { ...at, z: base };
        if (!anyFloor || engine.floorBelow(under) !== base || engine.wallAt(under))
          return { problem: 500269 }; // You cannot build that there.
      }
      if (shard.at(at).some((who) => Math.abs(who.z - at.z) < 16)) return { problem: 500269 };
      if (
        shard
          .thingsAt(at)
          .some((thing) => !thing.movable && Math.abs((thing.spot?.z ?? at.z) - at.z) < 16)
      )
        return { problem: 500269 };
      if (wall && !engine.wallAt({ map: at.map, x: at.x + wall.dx, y: at.y + wall.dy, z: at.z }))
        return { problem: 500268 }; // This object needs to be mounted on something.
      const nearDoor = engine
        .fittingsOf(house.serial)
        .some(
          (door) =>
            client.doors.includes(door.graphic) &&
            door.spot !== undefined &&
            Math.max(Math.abs(door.spot.x - at.x), Math.abs(door.spot.y - at.y)) <= 1 &&
            Math.abs((door.spot.z ?? 0) - at.z) < 20,
        );
      if (nearDoor) return { problem: 500271 }; // You cannot build near the door.
      return { house: house.serial };
    }

    function useDeed(deed: Thing, by: Being): void {
      const found = typeOf(deed.kind);
      if (!found) return;
      if (!deed.holder?.is(by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      // One that may face more than one way asks which first.
      if (found.facings && found.facings.length > 0) {
        const facings = found.facings;
        facingSheet(
          found.name,
          facings.map((one) => one.name),
        ).showThen(by, (answer) => {
          const facing = answer === undefined ? undefined : facings[answer.pressed];
          if (facing && deed.exists)
            place(deed, by, {
              ...found,
              parts: facing.parts,
              ...(facing.wall ? { wall: facing.wall } : {}),
            });
        });
        return;
      }
      place(deed, by, found);
    }

    function place(deed: Thing, by: Being, type: AddonType): void {
      by.pickThen((picked) => {
        const spot = picked?.spot;
        if (!spot || !deed.exists) return;
        if (!deed.holder?.is(by)) return by.tellCliloc(1042001);
        const z = spot.z ?? engine.standableZ({ map: by.map, x: spot.x, y: spot.y }) ?? by.z;
        let house: number | undefined;
        for (const [at, part] of type.parts.map(
          (part) =>
            [
              { map: by.map, x: spot.x + part.dx, y: spot.y + part.dy, z: z + (part.dz ?? 0) },
              part,
            ] as const,
        )) {
          const found = problemAt(
            by,
            at,
            part === type.parts[0] ? type.wall : undefined,
            part.dz ?? 0,
            true,
          );
          if ('problem' in found) return by.tellCliloc(found.problem);
          if (house !== undefined && found.house !== house) return by.tellCliloc(500269);
          house = found.house;
        }
        if (house === undefined) return;
        const made: Thing[] = [];
        for (const part of type.parts) {
          const at = {
            map: by.map,
            x: spot.x + part.dx,
            y: spot.y + part.dy,
            z: z + (part.dz ?? 0),
          };
          const piece = shard.create(part.what, at);
          if (!piece) {
            for (const done of made) done.remove();
            return by.tellCliloc(500269);
          }
          // Made on the ground, then put at its own height: on the floor it was aimed at, or raised above it.
          piece.place(at);
          piece.setFixed(true);
          if (deed.hue && type.deedHue === undefined) piece.setHue(deed.hue);
          made.push(piece);
        }
        const head = made[0]!.serial;
        for (const piece of made) piece.set('addon', head);
        store.set(keyOf(head), {
          deed: type.deed,
          parts: made.map((piece) => piece.serial),
          house,
          by: by.serial,
          hue: deed.hue,
          // A veteran's reward keeps its year through being placed and re-deeded (game/features/veteran-rewards/index.ts).
          ...(typeof deed.data['rewardYear'] === 'number' || Array.isArray(deed.data['songs'])
            ? {
                deedData: {
                  ...(typeof deed.data['rewardYear'] === 'number'
                    ? { rewardYear: deed.data['rewardYear'] }
                    : {}),
                  // A harpsichord keeps its songs (game/items/harpsichords.ts).
                  ...(Array.isArray(deed.data['songs']) ? { songs: deed.data['songs'] } : {}),
                },
              }
            : {}),
        } satisfies Placed);
        deed.consume(1);
        engine.announce('house.addon.placed', {
          ...engine.describe(by),
          addon: type.deed.replace(/ deed$/, ''),
          house,
        });
      }, 'Where would you place it?');
    }

    /** Takes an add-on away: its pieces and what is kept of it. */
    function takeAway(head: number, placed: Placed): void {
      // What grew in a garden bed goes with it.
      use<{ clearBed(pieces: readonly number[]): void }>('plants')?.clearBed(placed.parts);
      for (const serial of placed.parts) {
        const piece = shard.thing(serial);
        if (!piece) continue;
        // What a piece holds (Mondain's Legacy's elven chest, dresser and bookshelf) is left on the floor where it stood.
        const at =
          piece.spot && piece.map !== undefined ? { map: piece.map, ...piece.spot } : undefined;
        if (at) for (const held of piece.contents()) held.place(at);
        piece.remove();
      }
      store.delete(keyOf(head));
    }

    function chop(by: Being, piece: Thing): boolean {
      const found = recordOf(piece);
      if (!found) return false;
      const { head, placed } = found;
      // A garden bed stays while anything grows in it.
      if (
        use<{ bedPlanted(pieces: readonly number[]): boolean }>('plants')?.bedPlanted(placed.parts)
      ) {
        by.tellCliloc(1150383); // You need to remove all plants through the plant menu before destroying this.
        return true;
      }
      if (placed.answers) {
        use<{ chopped(by: Being, piece: Thing): void }>(placed.answers)?.chopped(by, piece);
        return true;
      }
      const type = typeOf(placed.deed);
      const house =
        engine.houseOf(piece) ??
        (piece.spot ? engine.houseAt({ map: piece.map ?? by.map, ...piece.spot }) : undefined);
      if (
        !type ||
        !house ||
        !((houses()?.owns(by, house.serial) ?? false) || placed.by === by.serial)
      ) {
        by.tellCliloc(1113134); // You can only redeed items in your own house!
        return true;
      }
      engine.soundAt({ map: by.map, ...(piece.spot ?? { x: by.x, y: by.y, z: by.z }) }, 0x3b3);
      by.tellCliloc(500461); // You destroy the item.
      takeAway(head, placed);
      const deed = by.give(type.deed, 1);
      if (deed) {
        if (placed.hue) deed.setHue(placed.hue);
        deedMade(deed);
        for (const [key, value] of Object.entries(placed.deedData ?? {})) deed.set(key, value);
      }
      engine.announce('house.addon.redeeded', {
        ...engine.describe(by),
        addon: type.deed.replace(/ deed$/, ''),
        house: house.serial,
      });
      return true;
    }

    function houseFalling(house: number): void {
      for (const key of store.keys()) {
        if (!key.startsWith('addon:')) continue;
        const placed = store.get<Placed>(key);
        if (!placed || placed.house !== house) continue;
        const first = shard.thing(placed.parts[0] ?? 0);
        const spot =
          first?.spot && first.map !== undefined ? { map: first.map, ...first.spot } : undefined;
        // The system that placed it settles what it holds first: a wall safe's gold, an auction safe's bids;
        // and it may say what more its deed keeps (a veteran's stump its logs, game/features/veteran-rewards/addons.ts).
        const more = settled(placed);
        takeAway(Number(key.slice('addon:'.length)), placed);
        const deed = spot ? shard.create(placed.deed, spot) : undefined;
        if (deed && placed.hue) deed.setHue(placed.hue);
        if (deed) deedMade(deed);
        for (const [key, value] of Object.entries({ ...placed.deedData, ...(more ?? {}) }))
          deed?.set(key, value);
        // The system that placed it is told which deed was left, for what it keeps by the deed.
        if (deed && placed.answers)
          use<{ deedLeft?(deed: Thing, by: number): void }>(placed.answers)?.deedLeft?.(
            deed,
            placed.by,
          );
      }
    }

    const ofHouse = (house: number): Thing[][] =>
      store.keys().flatMap((key) => {
        const placed = key.startsWith('addon:') ? store.get<Placed>(key) : undefined;
        if (!placed || placed.house !== house) return [];
        const pieces = placed.parts
          .flatMap((serial) => shard.thing(serial) ?? [])
          .filter((one) => one.exists);
        return pieces.length > 0 ? [pieces] : [];
      });

    const piecesOf = (piece: Thing): Thing[] => {
      const found = recordOf(piece);
      if (!found) return [piece];
      return found.placed.parts
        .flatMap((serial) => shard.thing(serial) ?? [])
        .filter((one) => one.exists);
    };

    // ---- the flour mill ---------------------------------------------------------

    const grinding = new Set<number>();
    /** Shows each of a mill's pieces as the mill is: empty, filled, or grinding. */
    function showMill(head: number, pieces: readonly Thing[], wheat: number): void {
      const stage = grinding.has(head) ? 2 : wheat > 0 ? 1 : 0;
      for (const piece of pieces) {
        const row = MILL_STAGES.find((stages) => stages.includes(piece.graphic));
        if (row && piece.graphic !== row[stage]) engine.setGraphic(piece, row[stage]);
      }
    }

    function fillMill(piece: Thing, sheaf: Thing, _by: Being): void {
      const found = recordOf(piece);
      if (!found || !MILL_PARTS.includes(piece.graphic)) return;
      const wheat = found.placed.wheat ?? 0;
      const needs = Math.min(MILL_HOLDS - wheat, sheaf.amount);
      if (needs <= 0) return;
      sheaf.consume(needs);
      store.set(keyOf(found.head), { ...found.placed, wheat: wheat + needs });
      showMill(found.head, piecesOf(piece), wheat + needs);
    }

    function useMill(piece: Thing, by: Being): void {
      const found = recordOf(piece);
      if (!found) return;
      const spot = piece.spot;
      if (!spot || by.distanceTo(spot) > 4 || !by.lineTo(piece)) return by.tellCliloc(1019045); // I can't reach that.
      if ((found.placed.wheat ?? 0) < MILL_HOLDS) return by.tellCliloc(500997); // You need more wheat to make a sack of flour.
      if (grinding.has(found.head)) return;
      grinding.add(found.head);
      showMill(found.head, piecesOf(piece), found.placed.wheat ?? 0);
      engine.later(MILL_SECONDS, () => {
        grinding.delete(found.head);
        const now = store.get<Placed>(keyOf(found.head));
        if (!now) return;
        let wheat = now.wheat ?? 0;
        if (!by.gone && wheat >= MILL_HOLDS) {
          if (by.give(FLOUR[Math.floor(Math.random() * FLOUR.length)] ?? FLOUR[0]!, 1)) wheat = 0;
          else by.tellCliloc(500998); // There is not enough room in your backpack!  You stop grinding.
        }
        store.set(keyOf(found.head), { ...now, wheat });
        showMill(
          found.head,
          now.parts.flatMap((serial) => shard.thing(serial) ?? []),
          wheat,
        );
      });
    }

    function adopt(
      pieces: readonly Thing[],
      deed: string,
      house: number,
      by: Being | number,
      options: { answers: string; deedData?: Record<string, unknown> },
    ): void {
      const head = pieces[0]?.serial;
      if (head === undefined) return;
      for (const piece of pieces) {
        piece.setFixed(true);
        piece.set('addon', head);
      }
      store.set(keyOf(head), {
        deed,
        parts: pieces.map((piece) => piece.serial),
        house,
        by: typeof by === 'number' ? by : by.serial,
        hue: 0,
        answers: options.answers,
        ...(options.deedData ? { deedData: options.deedData } : {}),
      } satisfies Placed);
      engine.announce('house.addon.placed', {
        ...(typeof by === 'number'
          ? { serial: by, name: shard.nameOf(by) ?? '' }
          : engine.describe(by)),
        addon: deed.replace(/ deed$/, ''),
        house,
      });
    }

    /** What the system that placed an add-on settles as its house comes down, and what more its deed is to keep. */
    const settled = (placed: Placed): Record<string, unknown> | void =>
      placed.answers
        ? use<{
            falling?(pieces: readonly Thing[], by: number): Record<string, unknown> | void;
          }>(placed.answers)?.falling?.(
            placed.parts.flatMap((serial) => shard.thing(serial) ?? []),
            placed.by,
          )
        : undefined;

    function takeOff(piece: Thing, settle = false): ReturnType<Addons['takeOff']> {
      const found = recordOf(piece);
      if (!found) return undefined;
      const more = settle ? settled(found.placed) : undefined;
      takeAway(found.head, found.placed);
      const { deed, by, house, hue } = found.placed;
      const deedData =
        found.placed.deedData || more ? { ...found.placed.deedData, ...(more ?? {}) } : undefined;
      return {
        deed,
        by,
        house,
        hue,
        ...(deedData ? { deedData } : {}),
        ...(found.placed.answers ? { answers: found.placed.answers } : {}),
      };
    }

    function standParts(
      by: Being,
      parts: Parameters<Addons['standParts']>[1],
    ): ReturnType<Addons['standParts']> {
      let house: number | undefined;
      for (const part of parts) {
        const found = problemAt(by, part.at, part.wall, part.raised ?? 0, true);
        if ('problem' in found) return found;
        if (house !== undefined && found.house !== house) return { problem: 500269 }; // You cannot build that there.
        house = found.house;
      }
      if (house === undefined) return { problem: 500269 };
      const pieces: Thing[] = [];
      for (const part of parts) {
        const piece = shard.create(part.what, part.at);
        if (!piece) {
          for (const done of pieces) done.remove();
          return { problem: 500269 };
        }
        // Put at its own height: on the floor it was aimed at, or raised above it.
        piece.place(part.at);
        piece.setFixed(true);
        pieces.push(piece);
      }
      return { house, pieces };
    }

    provide('addons', {
      useDeed,
      chop,
      houseFalling,
      deedMade,
      piecesOf,
      placedBy: (piece) => recordOf(piece)?.placed.by,
      fillMill,
      useMill,
      fitProblem: problemAt,
      standParts,
      adopt,
      takeOff,
      ofHouse,
      deedDataOf: (piece) => recordOf(piece)?.placed.deedData,
      keepWithDeed(piece, data) {
        const found = recordOf(piece);
        if (!found) return false;
        store.set(keyOf(found.head), {
          ...found.placed,
          deedData: { ...(found.placed.deedData ?? {}), ...data },
        } satisfies Placed);
        return true;
      },
    } satisfies Addons);
  },
  'Add-ons placed in a house from a deed: forges, anvils, looms, spinning wheels, ovens, a flour mill, a water trough, training dummies, pickpocket dips and the rest, and redeeding them with an axe.',
);
