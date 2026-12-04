import type { Being } from '@uojs/server/scripting';

/**
 * The Town Cryer of Endless Journey (Publish 99, 5 April 2018), as data: the
 * articles of its News section, the greetings shown at login, its limits and
 * the client's art and words its windows are drawn with. The system is
 * index.ts; the quests its articles offer are features/town-cryer/quests.ts.
 *
 * Not a script itself.
 */

/** What is said: a cliloc number, or words of the shard's own. */
export type Message = number | string;

/** The newspaper's four sections, as its buttons along the foot name them. */
export type Section = 'news' | 'em' | 'city' | 'guild';

/** An article of the News section: written by the game, not by anyone who plays it. */
export interface NewsArticle {
  /** The name it is kept by. */
  key: string;
  /** Its headline and its words (the client's). */
  title: number;
  body: number;
  /** The client's picture for it (gump art), shown beside its words and in the window of its quest done; none for one the publish gives none. */
  image?: number;
  /** The quest its Quest button offers, by its key in the Mondain's Legacy quest engine (game/quests/ml-quests.ts), if any. */
  quest?: string;
  /** The page its Learn More button opens in the player's browser, if any. */
  url?: string;
  /** The publish of Endless Journey it came with: 99 for the era's own. */
  publish: number;
}

/**
 * The News section's articles, newest first as the paper lists them. The
 * articles of Publish 99 (each on the uo.com page it links to, and the nine
 * quests the publish names: "Animal Training updates, The Wreck of the
 * Ararat, The Huntmaster's Challenge, Dungeon Shame, Dungeon Wrong, Castle
 * Blackthorn Dungeon, Treasure Hunting, Dungeon Covetous, and Dungeon
 * Despise"), and those the later publishes of the era added: Going Gumshoe
 * with Treasures of Khaldun (Publish 101), the special edition on Krampus's
 * minions on the trade routes (Publish 103: "A special edition of the Town
 * Cryer has chronicled the vile Krampus threatening Britannia's trade
 * routes"; no picture is given for it, and it is the edition that comes in
 * that year's holiday gift boxes), Rising Tide (Publish 104),
 * Forsaken Foes (Publish 106) and Jolly Roger (Publish 107).
 *
 * The treasure hunting quest is Publish 99's, before the treasure maps'
 * revamp of Publish 105: its maps are the world's treasure maps of the day
 * (features/town-cryer/quests.ts). Going Gumshoe's quest is Treasures of
 * Khaldun's; its button is shown once that quest exists.
 */
export const NEWS: readonly NewsArticle[] = [
  {
    key: 'jolly roger',
    title: 1159346,
    body: 1159347,
    image: 0x9d3e,
    url: 'https://uo.com/wiki/ultima-online-wiki/combat/jolly-roger/',
    publish: 107,
  },
  {
    key: 'forsaken foes',
    title: 1159262,
    body: 1159263,
    image: 0x64e,
    url: 'https://uo.com/wiki/ultima-online-wiki/seasonal-events/halloween-treasures-of-the-sea/',
    publish: 106,
  },
  {
    key: 'rising tide',
    title: 1158944,
    body: 1158945,
    image: 0x9cea,
    url: 'https://uo.com/wiki/ultima-online-wiki/combat/pvm-player-versus-monster/rising-tide/',
    publish: 104,
  },
  {
    key: 'krampus special edition',
    title: 1158805, // Bewildering Encounters on Trade Routes, Guards Move to Quell Fear
    body: 1158806, // Special Edition ... The Town Cryer brings you this special report. ...
    publish: 103,
  },
  {
    key: 'going gumshoe',
    title: 1158552,
    body: 1158553,
    image: 0x6ce,
    quest: 'going gumshoe',
    publish: 101,
  },
  {
    key: 'britain commons',
    title: 1158095,
    body: 1158097,
    image: 0x61e,
    url: 'https://uo.com/',
    publish: 99,
  },
  {
    key: 'cleanup britannia',
    title: 1158089,
    body: 1158091,
    image: 0x60f,
    url: 'https://uo.com/wiki/ultima-online-wiki/gameplay/npc-commercial-transactions/clean-up-britannia/',
    publish: 99,
  },
  {
    key: 'bulk orders',
    title: 1158098,
    body: 1158100,
    image: 0x615,
    url: 'https://uo.com/wiki/ultima-online-wiki/gameplay/crafting/bulk-orders/',
    publish: 99,
  },
  {
    key: 'loot revamps',
    title: 1158101,
    body: 1158103,
    image: 0x616,
    url: 'https://uo.com/wiki/ultima-online-wiki/a-summary-for-returning-players/weapons-armor-and-loot-revamps-2016/',
    publish: 99,
  },
  {
    key: 'virtues',
    title: 1158116,
    body: 1158118,
    image: 0x64f,
    url: 'https://uo.com/wiki/ultima-online-wiki/gameplay/the-virtues/',
    publish: 99,
  },
  {
    key: 'animal training',
    title: 1158083,
    body: 1158085,
    image: 0x617,
    quest: 'taming a pet',
    url: 'https://uo.com/wiki/ultima-online-wiki/skills/animal-taming/animal-training/',
    publish: 99,
  },
  {
    key: 'wreck of the ararat',
    title: 1158086,
    body: 1158088,
    image: 0x61d,
    quest: 'tc exploring the deep',
    publish: 99,
  },
  {
    key: 'huntmasters challenge',
    title: 1158092,
    body: 1158094,
    image: 0x651,
    quest: 'tc huntmasters challenge',
    url: 'https://uo.com/wiki/ultima-online-wiki/gameplay/huntmasters-challenge/',
    publish: 99,
  },
  {
    key: 'shame',
    title: 1158104,
    body: 1158106,
    image: 0x61c,
    quest: 'paladins of trinsic',
    url: 'https://uo.com/wiki/ultima-online-wiki/world/dungeons/dungeon-shame/',
    publish: 99,
  },
  {
    key: 'wrong',
    title: 1158107,
    body: 1158109,
    image: 0x61a,
    quest: 'righting wrong',
    url: 'https://uo.com/wiki/ultima-online-wiki/world/dungeons/dungeon-wrong/',
    publish: 99,
  },
  {
    key: 'treasure hunting',
    title: 1158113,
    body: 1158115,
    image: 0x64c,
    quest: 'buried riches',
    url: 'https://uo.com/wiki/ultima-online-wiki/gameplay/treasure-maps/',
    publish: 99,
  },
  {
    key: 'covetous',
    title: 1158119,
    body: 1158121,
    image: 0x64d,
    quest: 'a plea from minoc',
    url: 'https://uo.com/wiki/ultima-online-wiki/world/dungeons/dungeon-covetous/',
    publish: 99,
  },
  {
    key: 'castle blackthorn',
    title: 1158110,
    body: 1158112,
    image: 0x64e,
    quest: 'a visit to castle blackthorn',
    url: 'https://uo.com/wiki/ultima-online-wiki/items/artifacts-castle-blackthorn/',
    publish: 99,
  },
  {
    key: 'despise',
    title: 1158122,
    body: 1158124,
    image: 0x650,
    quest: 'wishes of the wisps',
    url: 'https://uo.com/wiki/ultima-online-wiki/world/dungeons/dungeon-despise-trammel/',
    publish: 99,
  },
];

/** A greeting of the game's: the client's words, and the publish it came with. */
export interface GameGreeting {
  key: string;
  body: number;
  publish: number;
}

/**
 * The game's greetings, the newest first, each the one the paper greeted
 * players with from its publish: Publish 99's welcome to the Endless
 * Journey, Publish 101's autumn (the telescope, the Grimms' pumpkins, the
 * zombie skeletons and the Detective Branch) and Publish 104's Rising Tide
 * (Hook, the cannon rework and the veterans' rewards of that publish).
 */
export const GREETINGS: readonly GameGreeting[] = [
  { key: 'rising tide', body: 1158955, publish: 104 },
  { key: 'autumn 2018', body: 1158757, publish: 101 },
  { key: 'endless journey', body: 1158388, publish: 99 },
];

/** The limits, as Publish 99 has them. */
export const LIMITS = {
  /** A governor's articles at once, and the days one lasts ("an expiry of 1 to 14 days", "Up to 5 active articles"). */
  cityEntries: 5,
  cityDays: [1, 14] as const,
  /** Guilds of so many members may post, one notice each, so many in all ("Guilds with 20 or more members may have 1 active notice", "150 notices total"). */
  guildMembers: 20,
  guildEntries: 150,
  /**
   * The event moderators' articles at once and the days one lasts. The
   * publish gives none; these are the game's own window's limits (its
   * words 1158033: "The expiry can be between 1 and 30 days"), fifteen at once.
   */
  emEntries: 15,
  emDays: [1, 30] as const,
  /** A greeting of staff's own lasts so many days (the same words). */
  greetingDays: [1, 30] as const,
  /** How near a crier a player logging in must be to be greeted. */
  greetRange: 25,
};

/** The nine loyalty cities, in the order of the City section's buttons, with the client's words for the latest news of each and the buttons' art (up, and pressed). */
export const CITY_PAGE: readonly { city: string; news: number; art: readonly [number, number] }[] =
  [
    { city: 'britain', news: 1158043, art: [0x5e4, 0x5e5] },
    { city: 'jhelom', news: 1158044, art: [0x5e6, 0x5e7] },
    { city: 'minoc', news: 1158045, art: [0x5e4, 0x5e5] },
    { city: 'moonglow', news: 1158046, art: [0x5e2, 0x5e3] },
    { city: 'new magincia', news: 1158047, art: [0x5dc, 0x5dd] },
    { city: 'skara brae', news: 1158048, art: [0x5de, 0x5df] },
    { city: 'trinsic', news: 1158049, art: [0x5e0, 0x5e1] },
    { city: 'vesper', news: 1158050, art: [0x5ec, 0x5ed] },
    { city: 'yew', news: 1158051, art: [0x5e8, 0x5e9] },
  ];

/** The Town Cryer as it offers itself to the rest of the game, as "town-cryer". */
export interface TownCryer {
  /** Whether the world is of Endless Journey or later, when the paper is there. */
  readonly active: boolean;
  /** Opens the paper before someone, at a section: as from a crier (whose words they hear), or alone. */
  open(who: Being, crier?: Being, section?: Section): void;
  /**
   * The window shown when one of the paper's quests is done: the article's
   * picture over a title and words. With a quest's key, the article that
   * offers that quest (or the one whose chain it ends) gives the picture.
   */
  showComplete(who: Being, title: Message, body: Message, image: number | string): void;
  /** The article that offers a quest, by the quest's key. */
  articleOf(quest: string): NewsArticle | undefined;
  /** Every article the world's era has. */
  articles(): readonly NewsArticle[];
}
