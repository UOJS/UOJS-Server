import type { Season } from '../seasonal-events/_data.ts';

/**
 * What Endless Journey's Krampus encounter (Publishes 103, 107 and 111) is
 * made of, as data: its season, the trade routes' waves, Krampus's ways and
 * words, and the rewards, each with the publish that brought it. The system
 * is index.ts.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

/** From the first of December, for sixty days (into January): "this festival season". */
export const KRAMPUS_SEASON: Season = { from: [12, 1], days: 60 };

/**
 * The ambushers of the trade routes while the encounter runs, wave by wave
 * ("As more trade orders are completed, larger creatures spawn"), as the
 * encounter's page lists them: frost spiders and frost ooze; snow and ice
 * elementals; frost trolls and ice serpents; white wyrms and ice fiends;
 * and Krampus's minions. Then Krampus.
 */
export const WAVES: readonly (readonly string[])[] = [
  ['frostooze', 'frostspider'],
  ['snowelemental', 'iceelemental'],
  ['iceserpent', 'frosttroll'],
  ['icefiend', 'whitewyrm'],
  ['krampusminion'],
];
/** The wave of minions, after which Krampus may come. */
export const MINION_WAVE = WAVES.length;
/** Orders delivered to each wave, by default (the notes give no number). */
export const ORDERS_PER_WAVE = 5;
/** Which wave so many orders delivered bring: one to five, and six for Krampus. */
export const waveOf = (orders: number, perWave: number): number =>
  Math.min(MINION_WAVE + 1, 1 + Math.floor(Math.max(0, orders) / Math.max(1, perWave)));

/** "Publish 103 Release 2 added a five-minute spawn timer before Krampus is summoned." */
export const WARNING_SECONDS = 300;
/** He comes within three tiles of the trader whose ambush called him, and keeps within five of where he came, back to it from twenty-five. */
export const COME_WITHIN = 3;
export const HOME_RANGE = 5;
export const LEASH = 25;
/** "He despawns after a long period of inactivity": two hours with nobody to fight. */
export const IDLE_SECONDS = 2 * 3600;
/** The frost drakes "attracted to Krampus": two, within ten tiles, keeping within fifteen. */
export const DRAKES = 2;
export const DRAKE_WITHIN = 10;
export const DRAKE_RANGE = 15;

/**
 * Krampus's ways. His guardians, three to five minions, come with him and
 * keep him from harm until they are gone ("Krampus's guardians must be
 * defeated before he can be attacked"). Fighting, every five seconds one
 * time in four he pulls a player within sixteen tiles to his side; and from
 * twenty to forty seconds after he comes, then every thirty to sixty, one
 * time in four as he thinks he either calls three to five minions about
 * someone (no more while twenty-four of his called stand, nor while his
 * guardians do), or strikes all within ten tiles with cold, a hundred
 * points less with each tile away (to a quarter at four).
 */
export const GUARDIANS: readonly [number, number] = [3, 5];
export const CALLED: readonly [number, number] = [3, 5];
export const MOST_CALLED = 24;
export const PULL = { every: 5, chance: 0.25, range: 16 } as const;
export const SPECIAL = {
  first: [20, 40] as const,
  then: [30, 60] as const,
  chance: 0.25,
  range: 10,
  harm: 100,
} as const;
/** What he says: as he comes, pulls someone to him, strikes about him and calls his minions. */
export const SAYS = {
  come: 1158803, // These presents are mine now!
  pull: 1158801, // Get over here!
  strike: 1158802, // Time for your punishment!
  call: 1158804, // Minions attack!
} as const;
/** The minion he throws to where he calls the rest. */
export const MINION_ART = 0xa271;

/**
 * Who has a reward: each player with a right to his loot, "Zero completed
 * orders gives a very low chance. One or two orders increase the chance.
 * Three or more guarantee a reward": counting the orders they delivered
 * since he last fell, not carried through a moongate, one in nine for none,
 * two in nine for one, three in nine for two.
 */
export const SURE_AT = 3;
export const rewardChance = (orders: number): number =>
  orders >= SURE_AT ? 1 : (Math.max(0, orders) + 1) / 9;

/** One of his rewards: what it is, the publish it came with, and how likely it is drawn against the rest. */
export interface Reward {
  readonly key: string;
  readonly publish: number;
  /** "New Krampus rewards are weighted as a higher chance than old Krampus rewards" (Publish 107): the newer twice the older. */
  readonly weight: number;
  /** A kind made, or a recipe scroll of a number, or a reward title deed of a title. */
  readonly kind?: string;
  readonly recipe?: number;
  readonly title?: number;
}
export const REWARDS: readonly Reward[] = [
  // Publish 103: the whips, the minions' gear's recipes, the titles and the coin purse.
  { key: 'barbed whip', publish: 103, weight: 1, kind: 'barbed whip' },
  { key: 'bladed whip', publish: 103, weight: 1, kind: 'bladed whip' },
  { key: 'spiked whip', publish: 103, weight: 1, kind: 'spiked whip' },
  { key: 'minion hat recipe', publish: 103, weight: 1, recipe: 586 },
  { key: 'minion boots recipe', publish: 103, weight: 1, recipe: 587 },
  { key: 'minion talons recipe', publish: 103, weight: 1, recipe: 588 },
  { key: 'minion earrings recipe', publish: 103, weight: 1, recipe: 463 },
  { key: 'title nice', publish: 103, weight: 1, title: 1158798 },
  { key: 'title naughty', publish: 103, weight: 1, title: 1158797 },
  { key: 'title punisher', publish: 103, weight: 1, title: 1158795 },
  { key: 'coin purse', publish: 103, weight: 1, kind: 'krampus coin purse' },
  // Publish 107: the whips' recipes; Publish 111: the shield orb's.
  { key: 'barbed whip recipe', publish: 107, weight: 2, recipe: 466 },
  { key: 'spiked whip recipe', publish: 107, weight: 2, recipe: 467 },
  { key: 'bladed whip recipe', publish: 107, weight: 2, recipe: 468 },
  { key: 'shield orb recipe', publish: 111, weight: 2, recipe: 357 },
];
/** A reward drawn by its weight, with a roll from 0 to 1. */
export function drawReward(roll: number, rewards: readonly Reward[] = REWARDS): Reward {
  const total = rewards.reduce((sum, one) => sum + one.weight, 0);
  let left = Math.max(0, Math.min(0.999999, roll)) * total;
  for (const one of rewards) {
    left -= one.weight;
    if (left < 0) return one;
  }
  return rewards[rewards.length - 1]!;
}

/**
 * Krampus' Coin Purse: twenty-five gems, 2,000 to 5,000 gold, and a trinket
 * ("now always contain a trinket", Publish 107): dirty snowballs, his
 * Punishin' List with its finder's name circled, a card of Semidar (any of
 * the seven, the Krampus card among them), or a branch, of gold for one of
 * good karma and of silver for the rest.
 */
export const PURSE_GEMS = 25;
export const PURSE_GOLD: readonly [number, number] = [2000, 5000];
export const TRINKETS = ['dirty snowballs', 'punishin list', 'card of semidar', 'branch'] as const;
export const CARD_OF_KRAMPUS = 6;

/** "Krampus Minions have a chance to drop candy canes": one time in ten (the notes give no number). */
export const CANDY_CHANCE = 0.1;
