import {
  system,
  type Being,
  type Creature,
  type Spot,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import {
  Sheet,
  ask,
  askSheet,
  button,
  classicConfirm,
  confirmDialog,
  escapeMarkup,
  item,
  itemBox,
  list,
  live,
  menu,
  previews,
  row,
  sample,
  text,
  window,
  windowKind,
  type Art,
  type Laid,
  type Words,
} from '../../_ui/index.ts';
import { sayCliloc } from '../../people/_people.ts';
import { hideBuffs, type BuffIcons } from '../../combat/_buff-icons.ts';
import type { Addons } from '../../housing/addons.ts';
import type { EndlessAccounts } from '../../social/endless-accounts.ts';
import type { Houses } from '../../housing/houses.ts';
import type { TownCriers } from '../../people/town-criers.ts';
import {
  ARREST_LOVE,
  CITIES,
  CITY_KEYS,
  NUMBERS,
  RATINGS,
  TITLES,
  TRADE_DEALS,
  cityOf,
  dealOf,
  rank,
  ratingOf,
  titleCliloc,
  type CityKey,
  type LoyaltyCity,
  type Rating,
  type Standing,
  type TitleKey,
  type TradeDealKey,
} from './_data.ts';
import { bankBalance, payFromBank } from '../../economy/_bank.ts';
import { declareJob, momentOf, nextOf, partsOf, scheduleOf } from '../../schedule/_api.ts';

/**
 * City Loyalty, from High Seas on: how each of Britannia's nine loyalty
 * cities (Moonglow, Britain, Jhelom, Yew, Minoc, Trinsic, Skara Brae,
 * Magincia and Vesper) thinks of each character, the citizens they declare
 * themselves, and the cities' governments. Town loyalty came with Publish 74
 * (31 January 2012), its trades and the loyalty of champion spawns and bulk
 * orders with Publish 77 (13 July 2012), the elections and the governors'
 * powers with Publish 81 (16 April 2013), the city government's changes of
 * Publish 83 (12 September 2013) and the trade orders of Publish 86 (25
 * September 2014): all of them within High Seas, so a world in it has them
 * all, as the game had them by the era's end. The trades, the Ministers of
 * Trade and Slim the Fence are city-trades.ts's.
 *
 * Loyalty. Each city keeps three hidden numbers for each character: love
 * for good deeds there, hate for harmful ones, and neutrality. Love won
 * turns a seventy-fifth of the city's hate into neutrality; hate won turns
 * a seventy-fifth of its love into hate (the love's share, so love falls as
 * one becomes hated; it is not left untouched however hated one becomes). The rating is
 * the largest of the three by its own steps (love and hate: 250, 500, 1,000,
 * 5,000, 10,000, 25,000, 100,000, 250,000, 500,000 and 1,000,000; neutrality
 * 250, 1,000, 25,000 and 1,000,000), Unknown below them: Commended to
 * Venerated, Disfavored to Abhorred, Doubted to Denigrated ("City Loyalty
 * Ratings Explained", 10 September 2012). Every day neutrality fades by a
 * fiftieth, love by a seventy-fifth and hate by a hundredth, the order the
 * article gives them in (neutrality fastest, hate slowest: hate does not
 * fade as fast as neutrality), and love only for one who has not been
 * in the game for forty hours ("The moons of Trammel and Felucca align to
 * preserve your virtue status and city loyalty", 1152913, told to a
 * citizen coming in; 1152912 when they have not). Love is won by:
 * - gold and checks dropped on a city's herald, a point for every 250 gold
 *   (to the treasury), and from Time of Legends gold from the bank by his
 *   "Donate Gold" (1156237, Publish 90); a citizen's donation for a title, as much;
 * - a bulk order handed in to a shopkeeper standing in the city, a
 *   hundredth of its gold and at least ten, by anyone (Publish 77);
 * - each creature of a champion spawn killed, to the city of each citizen
 *   who earned a share of it, two points for one of the first rank up to
 *   five for the last ("Harder spawns grant more"); told one time in ten;
 * - a raider arrested and brought to the guard captain, 1,000;
 * - the Ministers of Trade's crates and trade orders (city-trades.ts).
 * Hate: trade orders handed to Slim the Fence (city-trades.ts). Each gain
 * is told: "Your deeds in the city of ~1_name~ are worthy of praise."
 * (1152320) or "...of censure." (1152321). The later toggle of those words
 * (1157159) is of Time of Legends, and not here.
 *
 * Citizenship. From the City Loyalty window (the gem at the foot of a
 * player's Loyalty Ratings, or [cityloyalty) a player declares themselves
 * the citizen of one city, with no rating needed (1152891, 1152892), and
 * is given its title "Citizen of ~city~" (1073625). They may renounce it
 * (1152887), and then not declare again for seven days (1152886). A citizen
 * buys the city's titles from the bank as a donation to its treasury:
 * Knight (10,000; Commended), Baronet (100,000; Esteemed), Baron (1,000,000;
 * Respected), Viscount (2,000,000; Admired), Earl (5,000,000; Adored),
 * Marquis (10,000,000; Revered), Duke (50,000,000; Venerated), each in the
 * client's words for their sex (1152739 on); they are reward titles, to
 * show from the title window (game/features/collections/index.ts). Renouncing takes them all.
 *
 * The city's people (placed on Trammel, as the game's cities were; on
 * Felucca in a world without Trammel; by "[cityloyalty place", the panel or
 * the API, and at once in a world of High Seas): its stone by the bank, its
 * herald beside it, its bulletin board (Publish 83), its Minister of Trade
 * at the docks with his crate and hitching post (city-trades.ts), and its
 * guard captain with a box of ropes at his feet.
 * - The herald cries the governor's announcement every three minutes for
 *   48 hours ("Hear ye! Hear ye!", 502976), which the city's town criers
 *   cry too (game/people/town-criers.ts), and an election's outcome. Gold and checks
 *   dropped on him are given to the treasury (1152926); other things given
 *   him are kept for the governor (Publish 83), whom the stone's Open
 *   Inventory shows them.
 * - The guard captain shouts for help against the raiders (1152252 on).
 *   From the box of ropes one takes a guardsman's rope a minute (1152263,
 *   1152264), good for an hour; with it a raider beaten to a tenth of its
 *   hit points is arrested (1152236; 1152229 while it is stronger, 1152249
 *   for one who has one already) and follows its captor, who has an hour
 *   to bring it within two paces of a captain (1152250, 1,000 love to that
 *   captain's city; 1152248 too late). Raiders come with the city's
 *   troubles, which the game's event staff ran: staff spawn them ('raider').
 * - The captain sells a citizen of his city who is Adored a city banner,
 *   250,000 from the bank to the treasury, one a week (1152365, 1152364,
 *   1152363); the deed's banner hangs on a wall of one's house, facing
 *   either way, for a citizen of its city at least Commended (1152361), and
 *   comes down as its deed again with an axe.
 * - The bulletin board is for citizens alone (1154275): the governor's news
 *   of the city (1154915, 1154916) above what citizens post (fifty kept).
 *   From Endless Journey it is a freestanding board where the wall's hung
 *   (Publish 99).
 *
 * The government (Publish 81). Each city has a treasury and a governor.
 * - Elections: begun on the first of each month the shard sets (June and
 *   December, the six-month cycle the elections kept from June 2014; March,
 *   June, September and December before), or by staff. The first is the
 *   shard's (by its clock in game/schedule: UTC, unless staff have set
 *   another time zone); a server down over it begins the election as it
 *   comes back, if within the week of nominations, and not after. For a week
 *   citizens nominate themselves at the stone: one Adored, not young, a
 *   character to an account (1153890, 1153891, 1153889, 1153917, 1153892);
 *   the stone keeps their love and hate as they nominate. A nominee
 *   unendorsed within 24 hours is struck off (1154087). A citizen not young
 *   whose account has no nominee and has endorsed no one endorses one
 *   (1153893, 1153892, 1153912, 1154091, 1153913): they are then a
 *   candidate. Then a week of voting, a vote to an account, for citizens at
 *   least Respected (1153919, 1153894, 1154579, 1153922, 1153921, 1153923).
 *   The most votes wins; then the most love at nomination, then the least
 *   hate; then the King chooses among them (by lot). A candidate may
 *   withdraw (1153918, 1153911). Only the endorsed are voted for, and the
 *   most votes elect, never the fewest.
 *   From Endless Journey "City Elections & Governorships" are no Endless
 *   Journey account's (Publish 99; game/social/endless-accounts.ts): it neither
 *   nominates, endorses nor votes (1158189), so is never governor.
 * - The governor-elect accepts office at the stone within seven days
 *   (1154068, 1154069); the herald cries it (1154070). The sitting
 *   governor's term ends as the election does (1154071). One who declines
 *   or lets it pass: the King chooses the next of the ballot, if any; with
 *   none, the seat waits for the King (staff). Nobody standing at all, the
 *   governor sits on. A governor who renounces, or falls below Unknown,
 *   is out of office at once.
 * - From the stone's menu the governor grants titles to citizens
 *   (1154018, 1154027; "~1_TITLE~ of ~2_CITY~", 1154017; blank to take one
 *   away), which last their term; any citizen may drop their own (1154019).
 *   The governor opens a trade deal with one of eleven guilds for 2,000,000
 *   from the treasury (1154031, 1154030), to be changed once a week, kept
 *   until then: a citizen at least Respected uses it for 24 hours from the
 *   stone (1154060; 1154062, 1154063, 1154064, 1154075; its icon, and
 *   1154074 as it ends): +5% Spell Damage Increase (the Guild of Arcane
 *   Arts), +1% to every resistance (the Society of Clothiers), +1 Faster
 *   Casting (the Bardic Collegium), +3 Dexterity (the Order of Engineers),
 *   5% more from bandages (the Guild of Healers), +2 Hit Point Regeneration
 *   (the Maritime Guild), +2 Mana Regeneration (the Merchants'
 *   Association), +3 Strength (the Mining Cooperative), +3 Intelligence
 *   (the League of Rangers), +5% Swing Speed Increase (the Guild of
 *   Assassins), +5% Hit Chance Increase (the Warriors' Guild), as properties
 *   are, within their caps. Publish 81's deals persist once made: the
 *   treasury is not charged for them again every week. The governor also places up to
 *   ten ballot boxes in the city (1154278), sees them and the herald's
 *   donations (1154277), sets the herald's announcement (1154912) and the
 *   board's news (1154913, 1154914). Publish 81's daily tax of 5% over
 *   10,000 was taken away by Publish 83, and is not here; the governors'
 *   council meetings with King Blackthorn were events, not the game's.
 *
 * Kept: each player's loyalty with their character (`cityLoyalty`); each
 * city's government, election and what stands of it in the store. Told:
 * city-loyalty.rating, .citizen, .title, .nominated, .endorsed, .voted,
 * .election, .governor, .treasury, .trade-deal, .banner and .arrest. Offered
 * as "city-loyalty".
 */

const DAY = 86_400_000;
const HOUR = 3_600_000;
const GOLD = 0x0eed;
const CHECK = 0x14f0;
const COFFER = 0x0e7c;
/** The city's bulletin board: on a wall by the stone (Publish 83), freestanding from Endless Journey (Publish 99). */
const WALL_BOARD = 0x1e5e;
const FREESTANDING_BOARD = 0xa0c5;

const bare = (kind: string | undefined): string => (kind ?? '').toLowerCase().replace(/\s+/g, '');
/** Tells someone why not, in the client's words or the server's own, and says so to whoever asked. */
const refuse = (who: Being, cliloc: number, why: string): string => {
  who.tellCliloc(cliloc);
  return why;
};
const refuseText = (who: Being, text: string, why: string): string => {
  who.tell(text);
  return why;
};
const thousands = (n: number): string => Math.floor(n).toLocaleString('en-US');
const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
/** A moment's date as the stone and the board show it, in a time zone: "Mon Jun 01 2014". */
const dateIn = (ms: number, zone: string): string => {
  const p = partsOf(ms / 1000, zone);
  return `${SHORT_DAYS[p.weekday]} ${SHORT_MONTHS[p.month - 1]} ${String(p.day).padStart(2, '0')} ${p.year}`;
};

/** A player's loyalty as it is kept on their character. */
export interface PlayerLoyalty {
  cities?: Partial<Record<CityKey, Standing>>;
  citizen?: CityKey;
  titles?: TitleKey[];
  /** A governor's title, for the term it was given in. */
  custom?: { title: string; term: number };
  /** When they may declare citizenship again, after renouncing. */
  waitUntil?: number;
  /** The trade deal they are using: whose, which, made when, until when. */
  deal?: { city: CityKey; deal: TradeDealKey; since: number; until: number };
  /** Up to when their loyalty has faded, and when they were last seen in the game. */
  decayedAt?: number;
  seen?: number;
  /** When each captain sells them another banner. */
  banners?: Partial<Record<CityKey, number>>;
}

interface CityState {
  term: number;
  treasury: number;
  governor?: { serial: number; name: string };
  elect?: { serial: number; name: string; until: number };
  /** The seat waits for the King (staff) to fill it. */
  pending?: boolean;
  /** The ballot the last election left, best first, for the King's next choice. */
  ballot?: { serial: number; name: string }[];
  deal?: { deal: TradeDealKey; since: number };
  trades: number;
  announcement?: { text: string; until: number; news?: number };
  news?: { headline?: string; body?: string; by?: string; at: number };
  posts?: { serial: number; name: string; text: string; at: number }[];
  boxes?: number[];
}

interface Ballot {
  serial: number;
  name: string;
  account: string;
  at: number;
  love: number;
  hate: number;
  endorsements: { serial: number; account: string }[];
  votes: { serial: number; account: string }[];
}
interface Election {
  stage: 'nominating' | 'voting';
  startedAt: number;
  nominationsEnd: number;
  votingEnd: number;
  /** Which month's election it is ("2014-06"), or staff's. */
  month: string;
  candidates: Ballot[];
}

interface Placed {
  stone?: number;
  board?: number;
  box?: number;
  coffer?: number;
  crate?: number;
  post?: number;
  spawners: number[];
}

/** What is kept of a player, from their saved values. */
export function loyaltyOf(saved: Readonly<Record<string, unknown>>): PlayerLoyalty {
  const kept = saved['cityLoyalty'];
  return kept && typeof kept === 'object' ? structuredClone(kept as PlayerLoyalty) : {};
}

/** Faded to now: each whole day since it last faded takes its part of each city's numbers. */
export function settled(record: PlayerLoyalty, now: number): PlayerLoyalty {
  const from = record.decayedAt ?? now;
  const days = Math.floor((now - from) / DAY);
  if (days <= 0) return { ...record, decayedAt: from };
  const cities = { ...record.cities };
  for (const key of Object.keys(cities) as CityKey[]) {
    const s = { ...cities[key]! };
    for (let d = 1; d <= Math.min(days, 3650); d++) {
      s.neutrality -= Math.floor(s.neutrality / NUMBERS.fades.neutrality);
      s.hate -= Math.floor(s.hate / NUMBERS.fades.hate);
      const at = from + d * DAY;
      if (record.seen === undefined || at - record.seen > NUMBERS.keepLoveHours * HOUR)
        s.love -= Math.floor(s.love / NUMBERS.fades.love);
    }
    cities[key] = s;
  }
  return { ...record, cities, decayedAt: from + days * DAY };
}

const standingIn = (record: PlayerLoyalty, city: CityKey): Standing => ({
  love: 0,
  hate: 0,
  neutrality: 0,
  ...record.cities?.[city],
});

// ---- the windows ------------------------------------------------------------------------------------

/** City Loyalty's windows: its own, its confirmations and titles, the banner's. */
const WINDOW = windowKind(0x6c00, import.meta.url, 'City Loyalty');
/** The city stone's, and the governor's from its menu. */
const STONE_WINDOW = windowKind(0x6c01, import.meta.url, 'the city stone');
const BOARD_WINDOW = windowKind(0x6c02, import.meta.url, "a loyalty city's bulletin board");
const WHITE = 0x7fff;
/** The gem the game's City Loyalty windows press. */
const GEM: Art = [2103, 2104];

/** What City Loyalty shows someone: each city's rating there, their citizenship, and what they may do. */
export interface LoyaltyView {
  /** Each city by its name and the rating there, both the client's words by number. */
  cities: readonly { city: CityKey; name: number; rating: number }[];
  /** Whether they may declare citizenship: one not a citizen, and not lately renounced. */
  mayDeclare: boolean;
  /** The city they are a citizen of, by its name in the client's words. */
  citizen?: number;
  /** Days before they may declare again, having lately renounced. */
  waitDays?: number;
}
export type LoyaltyPress = { declare: CityKey } | 'titles' | 'renounce';

/**
 * City Loyalty, as the game sends it (the gem of the Loyalty Ratings, or
 * [cityloyalty): each city's rating, a gem beside each to declare oneself its
 * citizen, the citizenship, and a citizen's titles and renouncing.
 */
export function loyaltyWindow(view: LoyaltyView): Sheet<LoyaltyPress> {
  const sheet = new Sheet<LoyaltyPress>({
    kind: WINDOW,
    width: 345,
    height: 430,
    at: [50, 50],
    frame: 0,
  })
    .panel(0, 0, 345, 430, 9270)
    .cliloc(0, 12, 345, 20, 1152190, WHITE); // City Loyalty
  let y = 45;
  for (const one of view.cities) {
    if (view.mayDeclare) sheet.button(30, y + 3, { declare: one.city }, GEM);
    sheet.cliloc(50, y, 150, 18, one.name, WHITE).cliloc(200, y, 130, 18, one.rating, WHITE);
    y += 20;
  }
  y += 20;
  sheet
    .cliloc(70, y, 130, 18, 1152883, WHITE) // Citizenship:
    .cliloc(200, y, 120, 18, view.citizen ?? 1152884, WHITE);
  y += 35;
  if (view.citizen !== undefined)
    sheet
      .button(100, y, 'titles', GEM)
      .cliloc(115, y - 5, 200, 18, 1152890, WHITE) // Citizenship Titles
      .button(100, y + 20, 'renounce', GEM)
      .cliloc(115, y + 15, 200, 18, 1152888, WHITE); // Renounce Citizenship
  else if (view.mayDeclare)
    sheet.cliloc(30, y, 285, 90, 1152885, WHITE); // Click the gem next to the name of a city to declare your citizenship...
  else sheet.cliloc(30, y, 285, 80, 1152886, { args: String(view.waitDays ?? 0), color: WHITE }); // You recently renounced citizenship, so you must wait ~1_COUNT~ more days...
  return sheet;
}

/** A citizenship declared, asked first: the city by its name in the client's words. */
export const declareConfirm = (name: number): Sheet<boolean> =>
  classicConfirm({
    kind: WINDOW,
    width: 345,
    height: 340,
    at: [50, 50],
    frame: 0,
    parts: [
      { x: 0, y: 0, panel: [345, 340], art: 9270 },
      {
        x: 30,
        y: 40,
        cliloc: 1152891,
        args: `#${name}`,
        width: 285,
        height: 200,
        color: WHITE,
        scroll: true,
      },
      { x: 100, y: 285, agree: true, art: GEM },
      { x: 115, y: 280, cliloc: 1152892, width: 150, height: 18, color: WHITE }, // Declare Citizenship
      { x: 100, y: 305, agree: false, art: GEM },
      { x: 115, y: 300, cliloc: 1152889, width: 150, height: 18, color: WHITE }, // Cancel
    ],
  });

/** A citizenship renounced, asked first: the city, and its name in the words, by the client's words. */
export const renounceConfirm = (city: { cliloc: number; name: number }): Sheet<boolean> =>
  classicConfirm({
    kind: WINDOW,
    width: 345,
    height: 340,
    at: [50, 50],
    frame: 0,
    parts: [
      { x: 0, y: 0, panel: [345, 340], art: 9270 },
      { x: 45, y: 40, cliloc: 1152883, width: 150, height: 18, color: WHITE }, // Citizenship:
      { x: 200, y: 40, cliloc: city.cliloc, width: 120, height: 18, color: WHITE },
      {
        x: 30,
        y: 70,
        cliloc: 1152887,
        args: `#${city.name}`,
        width: 280,
        height: 200,
        color: WHITE,
        scroll: true,
      },
      { x: 100, y: 285, agree: true, art: GEM },
      { x: 115, y: 280, cliloc: 1152888, width: 150, height: 18, color: WHITE }, // Renounce Citizenship
      { x: 100, y: 305, agree: false, art: GEM },
      { x: 115, y: 300, cliloc: 1152889, width: 150, height: 18, color: WHITE }, // Cancel
    ],
  });

/** A citizen's titles: those held, and those to be had, each by its words in the client's. */
export interface TitlesView {
  held: readonly number[];
  available: readonly { title: TitleKey; cliloc: number }[];
}

/** Your Titles and the Available Titles, a gem beside each to be had. */
export function titlesWindow(view: TitlesView): Sheet<{ title: TitleKey }> {
  const sheet = new Sheet<{ title: TitleKey }>({
    kind: WINDOW,
    width: 345,
    height: 430,
    at: [50, 50],
    frame: 0,
  })
    .panel(0, 0, 345, 430, 9270)
    .cliloc(60, 40, 200, 18, 1152894, WHITE); // Your Titles
  let y = 60;
  for (const held of view.held) {
    sheet.cliloc(65, y, 260, 18, held, WHITE);
    y += 20;
  }
  y += 10;
  sheet.cliloc(60, y, 250, 18, 1152895, WHITE); // Available Titles:
  y += 20;
  for (const one of view.available) {
    sheet.button(55, y + 3, { title: one.title }, GEM).cliloc(75, y, 260, 18, one.cliloc, WHITE);
    y += 20;
  }
  return sheet.cliloc(30, Math.min(y + 10, 360), 285, 60, 1152896, WHITE);
}

/** A title to obtain: its words, the rating and donation it asks, and why it may not be had yet. */
export interface ObtainView {
  title: number;
  /** The rating it asks, in the client's words. */
  least: number;
  cost: number;
  /** Why not: too little in the bank, or not loyal enough. */
  short?: 'funds' | 'loyalty';
}

/** Obtain Title: what a title asks, and Gain Title where it may be had. */
export function obtainWindow(view: ObtainView): Sheet<'gain' | 'cancel'> {
  const sheet = new Sheet<'gain' | 'cancel'>({
    kind: WINDOW,
    width: 345,
    height: 430,
    at: [50, 50],
    frame: 0,
  })
    .panel(0, 0, 345, 430, 9270)
    .cliloc(60, 40, 260, 18, 1152901, WHITE) // Obtain Title
    .cliloc(75, 60, 250, 18, view.title, WHITE)
    .cliloc(60, 120, 140, 18, 1152899, WHITE) // Loyalty Required:
    .cliloc(200, 120, 130, 18, view.least, WHITE)
    .cliloc(60, 140, 140, 18, 1152900, WHITE) // Donation Required:
    .text(200, 140, thousands(view.cost), 1153); // in white, as the words beside it: the client's ink is lost on the dark panel
  if (view.short === 'funds')
    sheet.cliloc(30, 180, 280, 80, 1152902, WHITE); // You do not have enough funds in your bank box...
  else if (view.short === 'loyalty')
    sheet.cliloc(30, 180, 280, 80, 1152903, WHITE); // You do not have the required minimum loyalty rating...
  else sheet.button(40, 350, 'gain', GEM).cliloc(60, 345, 150, 18, 1152904, WHITE); // Gain Title
  return sheet.button(40, 370, 'cancel', GEM).cliloc(60, 365, 150, 18, 1152889, WHITE); // Cancel
}

/** The guard captain's city banner, its price asked first: the banner by its words in the client's. */
export const bannerConfirm = (banner: number, cost: number): Sheet<boolean> =>
  classicConfirm({
    kind: WINDOW,
    width: 300,
    height: 180,
    at: [100, 100],
    parts: [
      { x: 10, y: 10, cliloc: 1049004, width: 280, height: 20 }, // Confirm
      {
        x: 10,
        y: 35,
        cliloc: 1152365,
        args: `#${banner}\t${thousands(cost)}`,
        width: 280,
        height: 90,
        back: true,
      },
      { x: 20, y: 140, agree: true, art: [0xfb7, 0xfb8] },
      { x: 55, y: 142, cliloc: 1006044, width: 80, height: 20 }, // OKAY
      { x: 160, y: 140, agree: false, art: [0xfb1, 0xfb2] },
      { x: 195, y: 142, cliloc: 1060051, width: 80, height: 20 }, // CANCEL
    ],
  });

/** Which way a city banner hangs, where two walls meet: the banner facing east, then south, by its graphic facing south. */
export const bannerFacing = (south: number): Sheet<'east' | 'south'> =>
  new Sheet<'east' | 'south'>({ kind: WINDOW, width: 300, height: 200 })
    .cliloc(0, 15, 300, 16, 1152360) // <CENTER>Choose a banner:</CENTER>
    .item(55, 50, south + 9)
    .button(75, 160, 'east', GEM)
    .item(165, 50, south)
    .button(205, 160, 'south', GEM);

/** The city stone out of an election: the city, its governor and when the next election begins. */
export interface StoneView {
  city: string;
  governor?: string;
  /** The day the next begins, in words. */
  next?: string;
}

/** The City Stone between elections: who governs, and when the next begins. */
export const stoneNotice = (view: StoneView): Sheet<never> =>
  new Sheet<never>({ kind: STONE_WINDOW, width: 400, height: 150, at: [50, 50] })
    .cliloc(10, 12, 150, 20, 1155758, WHITE) // City Stone
    .cliloc(20, 45, 360, 60, 1153898, {
      args: `${view.city}\t${view.governor ?? 'Vacant'}\t${view.next ?? 'none'}`,
      color: WHITE,
    }); // The current Governor of ~1_CITY~ is ~2_PLAYER~. The next election cycle begins after ~3_DAYS~.

export type StonePress = 'nominate' | 'nominees' | 'candidates' | 'close';

/** The City Stone in an election: nominating oneself while nominations are open, and its lists. */
export function electionStone(nominating: boolean): Sheet<StonePress> {
  const sheet = new Sheet<StonePress>({
    kind: STONE_WINDOW,
    width: 500,
    height: 182,
    at: [50, 50],
  }).cliloc(10, 12, 150, 20, 1155758, WHITE); // City Stone
  if (nominating)
    sheet.button(10, 40, 'nominate', [4002, 4004]).cliloc(45, 40, 250, 20, 1153901, WHITE); // Nominate Yourself for the Ballot
  return sheet
    .button(10, 80, 'nominees', [4005, 4007])
    .cliloc(45, 80, 250, 20, 1153900, WHITE) // View List of Current Nominees
    .button(10, 110, 'candidates', [4005, 4007])
    .cliloc(45, 110, 250, 20, 1153899, WHITE) // View List of Current Candidates
    .button(10, 150, 'close', [4005, 4007])
    .cliloc(45, 150, 250, 20, 1060675, WHITE); // CLOSE
}

/** The governor-elect's office, offered: accepted or declined. */
export const officeOffer = (city: string): Sheet<boolean> =>
  classicConfirm({
    kind: STONE_WINDOW,
    width: 600,
    height: 600,
    at: [50, 50],
    parts: [
      {
        x: 50,
        y: 50,
        cliloc: 1154069,
        args: city,
        width: 500,
        height: 400,
        back: true,
        scroll: true,
      },
      { x: 55, y: 545, agree: true, art: [4005, 4007] },
      { x: 90, y: 548, cliloc: 3000372, width: 150, height: 20 }, // Accept
      { x: 415, y: 545, agree: false, art: [4017, 4019] },
      { x: 450, y: 548, cliloc: 1115372, width: 150, height: 20 }, // Decline
    ],
  });

/** A city's bulletin board: the governor's news, and the citizens' last eight posts. */
export interface BoardView {
  city: string;
  news?: { by: string; date: string; headline: string; body: string };
  /** The last eight posts, each with its place among them all and whether it may be taken down by whoever reads it. */
  posts: readonly { at: number; name: string; date: string; text: string; mayDelete: boolean }[];
}
export type BoardPress = { delete: number } | 'post';

/** The bulletin board: The Latest News, From the citizens, and Post a message. */
export function boardWindow(view: BoardView): Sheet<BoardPress> {
  const sheet = new Sheet<BoardPress>({
    kind: BOARD_WINDOW,
    width: 554,
    height: 470,
    at: [60, 60],
    frame: 0,
  })
    .panel(0, 0, 554, 470, 9380)
    .cliloc(25, 45, 500, 20, 1154915, { args: view.city }); // The Latest News from the City of ~1_CITY~
  if (view.news)
    sheet
      .cliloc(25, 68, 500, 20, 1154916, { args: `${view.news.by}\t${view.news.date}` }) // Posted by ~1_NAME~ on ~2_date~
      .text(25, 90, view.news.headline)
      .html(25, 112, 500, 80, escapeMarkup(view.news.body), { scroll: true });
  sheet.text(25, 200, 'From the citizens:');
  view.posts.forEach((one, i) => {
    sheet.text(25, 222 + i * 26, `${one.name}, ${one.date}: ${one.text.slice(0, 60)}`);
    if (one.mayDelete) sheet.button(500, 222 + i * 26, { delete: one.at }, [4017, 4019]);
  });
  return sheet.button(25, 435, 'post', [4005, 4007]).text(60, 437, 'Post a message');
}

/** The nominees or the candidates (nominees endorsed) of an election, each with their guild and, of candidates, their share of the votes. */
export interface BallotView {
  candidates: boolean;
  rows: readonly { serial: number; name: string; guild?: string; share?: string }[];
}
export type BallotPress = { pick: number } | { page: number } | 'main' | 'withdraw';
const BALLOT_PAGE = 8;

/** The stone's list of nominees to endorse, or of candidates to vote for, over pages; the way back and withdrawing. */
export function ballotWindow(view: BallotView, page: number): Laid<BallotPress> {
  return window<BallotPress>(
    {
      title: view.candidates ? 'Candidate List' : 'Current Nominees',
      width: 400,
      kind: STONE_WINDOW,
      gap: 'm',
    },
    list<BallotView['rows'][number], BallotPress>({
      items: view.rows,
      page,
      perPage: BALLOT_PAGE,
      gap: 's',
      pager: { turn: (to) => ({ page: to }) },
      row: (one) => [
        text(`${one.name}${one.guild ? ` [${one.guild}]` : ''}`, { crop: true, width: 'grow' }),
        one.share !== undefined && text(one.share, { tone: 'muted' }),
        button<BallotPress>(
          { pick: one.serial },
          { label: view.candidates ? 'Cast Vote' : 'Endorse' },
        ),
      ],
      empty: text('None.', { tone: 'muted' }),
    }),
    row(
      { justify: 'between', width: 'grow' },
      button<BallotPress>('main', { look: 'back', label: 'Main menu' }),
      button<BallotPress>('withdraw', { look: 'cancel', label: 'Withdraw' }),
    ),
  );
}

/** What the governor has placed and been given: the ballot boxes, where each stands, and the herald's donations. */
export interface InventoryView {
  city: string;
  boxes: readonly { serial: number; x: number; y: number }[];
  donations: number;
}
export type InventoryPress = { remove: number } | { page: number } | 'donations';

/** The governor's Open Inventory: the ballot boxes over pages, each to remove, and the donations given to the herald. */
export function inventoryWindow(view: InventoryView, page: number): Laid<InventoryPress> {
  return window<InventoryPress>(
    { title: `Inventory - ${view.city}`, width: 360, kind: STONE_WINDOW, gap: 'm' },
    list<InventoryView['boxes'][number], InventoryPress>({
      items: view.boxes,
      page,
      perPage: BALLOT_PAGE,
      gap: 's',
      pager: { turn: (to) => ({ page: to }) },
      row: (box) => [
        text(`Ballot box at ${box.x}, ${box.y}`, { crop: true, width: 'grow' }),
        button<InventoryPress>({ remove: box.serial }, { look: 'cancel', label: 'Remove' }),
      ],
      empty: text('No ballot boxes are placed.', { tone: 'muted' }),
    }),
    text(`${view.donations} donations given to the herald`),
    view.donations > 0 && button<InventoryPress>('donations', { label: 'Look at the donations' }),
  );
}

/** What has been given to the herald: each thing's picture and words. */
export interface DonationsView {
  given: readonly { serial: number; graphic: number; hue: number; amount: number; name: Words }[];
}
export type DonationsPress = { take: number } | { page: number };

/** The donations given to the herald, over pages, each to take into the pack. */
export function donationsWindow(view: DonationsView, page: number): Laid<DonationsPress> {
  const box = itemBox(view.given.map((one) => one.graphic));
  return window<DonationsPress>(
    { title: 'Donations', width: 380, kind: STONE_WINDOW, gap: 'm' },
    text('What has been given to the herald:', { tone: 'heading' }),
    list<DonationsView['given'][number], DonationsPress>({
      items: view.given,
      page,
      perPage: 5,
      rowHeight: box[1],
      gap: 's',
      pager: { turn: (to) => ({ page: to }) },
      row: (one) => [
        item(one.graphic, { hue: one.hue, box }),
        one.amount > 1 && text(thousands(one.amount)),
        typeof one.name === 'string'
          ? text(one.name, { crop: true, width: 'grow' })
          : text(one.name, { width: 'grow' }),
        button<DonationsPress>({ take: one.serial }, { label: 'Take' }),
      ],
      empty: text('Nothing has been given.', { tone: 'muted' }),
    }),
  );
}

/** A trade deal's name, as the menu says it. */
const dealName = (deal: TradeDealKey): string => deal.replace(/\b\w/g, (l) => l.toUpperCase());
export type DealPress = TradeDealKey | 'none';

/** The governor's Open Trade Deal: what it costs, and the guilds, the one in force lit. */
export function dealWindow(view: { treasury: number; now?: TradeDealKey }): Laid<DealPress> {
  return window<DealPress>(
    { title: 'City Loyalty Trade Deal', width: 380, kind: STONE_WINDOW, gap: 'm' },
    text(
      `Opening a trade deal costs ${thousands(NUMBERS.dealCost)} from the City Treasury (${thousands(view.treasury)} now), and may be changed once a week.`,
      { wrap: true },
    ),
    menu<DealPress>({
      items: [
        ...TRADE_DEALS.map((one) => ({ value: one.deal, label: dealName(one.deal) })),
        { value: 'none' as const, label: 'No trade deal' },
      ],
      now: view.now ?? 'none',
    }),
  );
}

/** The confirmations of the stone and the governor: words, and Yes or No. */
const STONE_CONFIRMS = {
  remove: ['Ballot box', 'This will permanently delete the ballot box. Proceed?'],
  // 1154091
  endorse: [
    'Endorse',
    'Are you sure you wish to endorse this nominee? All endorsements are final and cannot be changed!',
  ],
  // 1153921
  vote: [
    'Vote',
    'Are you sure you wish to cast your vote for this candidate? All votes are final and cannot be changed!',
  ],
  // 1153918
  withdraw: ['Withdraw', 'Are you sure you wish to withdrawal?'],
} as const satisfies Record<string, readonly [string, string]>;
type StoneConfirm = keyof typeof STONE_CONFIRMS;
export const stoneConfirm = (which: StoneConfirm): Laid<boolean> =>
  confirmDialog({
    title: STONE_CONFIRMS[which][0],
    text: STONE_CONFIRMS[which][1],
    yes: 'Yes',
    no: 'No',
    kind: STONE_WINDOW,
  });

/** What the governor and the board ask to be typed: its title, words, and the most letters kept. */
const QUESTIONS = {
  title: [
    'City Title',
    'What title doth thou wish to bestow upon this citizen? (blank to take theirs away)',
    undefined,
  ],
  announcement: ['Announcement', "The herald's announcement (blank for none):", undefined],
  headline: ['City news', 'Enter message board headline:', 80],
  body: ['City news', 'Enter message board body:', 600],
  post: ['A post', 'Your message:', 255],
} as const satisfies Record<string, readonly [string, string, number | undefined]>;
type Question = keyof typeof QUESTIONS;
const questionOf = (question: Question, kind: number, title?: string) => {
  const [heading, words, limit] = QUESTIONS[question];
  return {
    title: title ?? heading,
    text: words,
    kind,
    ...(limit !== undefined ? { limit } : {}),
  };
};

// The previews: a citizen of Britain and the windows of the loyalty cities, from made-up values.
const SAMPLE_CITIES: LoyaltyView['cities'] = CITIES.map((city, i) => ({
  city: city.key,
  name: city.cliloc,
  rating: RATINGS[rank(i === 1 ? 'Admired' : i === 5 ? 'Disliked' : 'Unknown')]!.cliloc,
}));
const BRITAIN = cityOf('britain')!;
previews(
  'city loyalty',
  {
    'may declare': {
      draw: () => loyaltyWindow({ cities: SAMPLE_CITIES, mayDeclare: true }),
      leads: (pressed) =>
        typeof pressed === 'object'
          ? { window: 'city loyalty declare', preview: 'Britain' }
          : undefined,
    },
    'a citizen': {
      draw: () =>
        loyaltyWindow({ cities: SAMPLE_CITIES, mayDeclare: false, citizen: BRITAIN.cliloc }),
      leads: {
        titles: { window: 'city loyalty titles', preview: 'a knight' },
        renounce: { window: 'city loyalty renounce', preview: 'Britain' },
      },
    },
    'lately renounced': () =>
      loyaltyWindow({ cities: SAMPLE_CITIES, mayDeclare: false, waitDays: 6 }),
  },
  {
    description:
      "City Loyalty, from High Seas: each city's rating, and declaring or renouncing citizenship.",
    file: import.meta.url,
  },
);
previews(
  'city loyalty declare',
  {
    Britain: {
      draw: () => declareConfirm(BRITAIN.nameCliloc),
      leads: { true: { window: 'city loyalty', preview: 'a citizen' } },
    },
  },
  { description: 'A citizenship declared, from City Loyalty.', file: import.meta.url },
);
previews(
  'city loyalty renounce',
  {
    Britain: {
      draw: () => renounceConfirm({ cliloc: BRITAIN.cliloc, name: BRITAIN.nameCliloc }),
      leads: { true: { window: 'city loyalty', preview: 'lately renounced' } },
    },
  },
  { description: 'A citizenship renounced, from City Loyalty.', file: import.meta.url },
);
const titleOf = (title: TitleKey) => ({ title, cliloc: titleCliloc('britain', title, false) });
previews(
  'city loyalty titles',
  {
    'a knight': {
      draw: () =>
        titlesWindow({
          held: [titleCliloc('britain', 'citizen', false), titleCliloc('britain', 'knight', false)],
          available: TITLES.slice(2).map((one) => titleOf(one.title)),
        }),
      leads: () => ({ window: 'city loyalty obtain title', preview: 'to be had' }),
    },
    'a new citizen': () =>
      titlesWindow({
        held: [titleCliloc('britain', 'citizen', true)],
        available: TITLES.slice(1).map((one) => ({
          title: one.title,
          cliloc: titleCliloc('britain', one.title, true),
        })),
      }),
  },
  { description: "A citizen's titles, from City Loyalty.", file: import.meta.url },
);
const BARONET = TITLES[2];
const obtaining = (short?: ObtainView['short']): ObtainView => ({
  title: titleCliloc('britain', BARONET.title, false),
  least: RATINGS[rank(BARONET.least)]!.cliloc,
  cost: BARONET.cost,
  ...(short ? { short } : {}),
});
previews(
  'city loyalty obtain title',
  {
    'to be had': {
      draw: () => obtainWindow(obtaining()),
      leads: { cancel: { window: 'city loyalty titles', preview: 'a knight' } },
    },
    'short of funds': () => obtainWindow(obtaining('funds')),
    'not loyal enough': () => obtainWindow(obtaining('loyalty')),
  },
  { description: 'A citizenship title to obtain, from its titles.', file: import.meta.url },
);
previews(
  'city banner',
  {
    'its price': () => bannerConfirm(BRITAIN.banner.cliloc, NUMBERS.bannerCost),
    'which way it hangs': () => bannerFacing(BRITAIN.banner.south),
  },
  {
    description:
      "The guard captain's city banner for an Adored citizen, and which way it hangs where two walls meet.",
    file: import.meta.url,
  },
);
previews(
  'city stone',
  {
    'between elections': () =>
      stoneNotice({ city: 'Britain', governor: sample.name(2), next: 'Mon Dec 01 2014' }),
    'no governor': () => stoneNotice({ city: 'Britain', next: 'Mon Dec 01 2014' }),
    nominating: {
      draw: () => electionStone(true),
      leads: {
        nominees: { window: 'city ballot', preview: 'nominees' },
        candidates: { window: 'city ballot', preview: 'candidates' },
      },
    },
    voting: {
      draw: () => electionStone(false),
      leads: { candidates: { window: 'city ballot', preview: 'candidates' } },
    },
    'the office offered': () => officeOffer('Britain'),
  },
  {
    description:
      "A loyalty city's stone, used by its citizens: its governor and elections, and the office offered to the governor-elect.",
    file: import.meta.url,
  },
);
const NAMES = sample.names(12);
const ballot = (candidates: boolean, count: number): BallotView => ({
  candidates,
  rows: NAMES.slice(0, count).map((name, i) => ({
    serial: i + 1,
    name,
    ...(i % 3 === 0 ? { guild: 'Order of the Rose' } : {}),
    ...(candidates ? { share: `${(100 / count).toFixed(1)}%` } : {}),
  })),
});
const toTheStone = (pressed: unknown) =>
  pressed === 'main'
    ? { window: 'city stone', preview: 'nominating' }
    : typeof pressed === 'object' && pressed !== null && 'pick' in pressed
      ? { window: 'city stone confirm', preview: 'endorse' }
      : pressed === 'withdraw'
        ? { window: 'city stone confirm', preview: 'withdraw' }
        : undefined;
previews(
  'city ballot',
  {
    nominees: { draw: () => ballotWindow(ballot(false, 3), 0), leads: toTheStone },
    candidates: {
      draw: () => ballotWindow(ballot(true, 4), 0),
      leads: (pressed) =>
        typeof pressed === 'object' && pressed !== null && 'pick' in pressed
          ? { window: 'city stone confirm', preview: 'vote' }
          : toTheStone(pressed),
    },
    'two pages': () => ballotWindow(ballot(true, 12), 0),
    'the last page': () => ballotWindow(ballot(true, 12), 1),
    'nobody yet': () => ballotWindow(ballot(false, 0), 0),
  },
  {
    description: "The city stone's nominees to endorse and candidates to vote for.",
    file: import.meta.url,
  },
);
previews(
  'city stone confirm',
  Object.fromEntries(
    (Object.keys(STONE_CONFIRMS) as StoneConfirm[]).map((which) => [
      which,
      () => stoneConfirm(which),
    ]),
  ),
  {
    description:
      'Endorsing, voting and withdrawing at the city stone, and a ballot box taken away by its governor.',
    file: import.meta.url,
  },
);
previews(
  'city inventory',
  {
    'boxes and donations': {
      draw: () =>
        inventoryWindow(
          {
            city: 'Britain',
            boxes: [
              { serial: 1, x: 1450, y: 1690 },
              { serial: 2, x: 1475, y: 1702 },
            ],
            donations: 3,
          },
          0,
        ),
      leads: (pressed) =>
        pressed === 'donations'
          ? { window: 'city donations', preview: 'three' }
          : typeof pressed === 'object' && pressed !== null && 'remove' in pressed
            ? { window: 'city stone confirm', preview: 'remove' }
            : undefined,
    },
    'nothing yet': () => inventoryWindow({ city: 'Britain', boxes: [], donations: 0 }, 0),
  },
  {
    description:
      "A city governor's Open Inventory: the ballot boxes placed, and the herald's donations.",
    file: import.meta.url,
  },
);
previews(
  'city donations',
  {
    three: () =>
      donationsWindow(
        {
          given: [
            { serial: 1, graphic: 0x0e21, hue: 0, amount: 5, name: { cliloc: 1023617 } },
            { serial: 2, graphic: 0x1bf2, hue: 0x973, amount: 100, name: 'dull copper ingots' },
            { serial: 3, graphic: 0x0f0e, hue: 0, amount: 1, name: 'an empty bottle' },
          ],
        },
        0,
      ),
    'nothing left': () => donationsWindow({ given: [] }, 0),
  },
  {
    description: "What has been given to a city's herald, for its governor.",
    file: import.meta.url,
  },
);
previews(
  'city trade deal',
  {
    'none yet': () => dealWindow({ treasury: 2_500_000 }),
    "the healers'": () => dealWindow({ treasury: 750_000, now: 'guild of healers' }),
  },
  { description: "A city governor's Open Trade Deal, from the stone.", file: import.meta.url },
);
const board: BoardView = {
  city: 'Britain',
  news: {
    by: sample.name(1),
    date: 'Tue Jul 15 2014',
    headline: 'Market day',
    body: sample.words(3),
  },
  posts: NAMES.slice(0, 8).map((name, i) => ({
    at: i,
    name,
    date: 'Tue Jul 15 2014',
    text: sample.words(1),
    mayDelete: i % 2 === 0,
  })),
};
previews(
  'city board',
  {
    'news and posts': {
      draw: () => boardWindow(board),
      leads: { post: { window: 'city question', preview: 'post' } },
    },
    'no news': () => boardWindow({ city: 'Britain', posts: [] }),
  },
  { description: "A loyalty city's bulletin board, for its citizens.", file: import.meta.url },
);
previews(
  'city question',
  Object.fromEntries(
    (Object.keys(QUESTIONS) as Question[]).map((question) => [
      question,
      () => askSheet(questionOf(question, STONE_WINDOW)),
    ]),
  ),
  {
    description:
      "What a city's governor is asked to type (a citizen's title, the herald's announcement, the board's news), and a citizen's post.",
    file: import.meta.url,
  },
);

export interface CityLoyalty {
  /** The city whose region a spot is in, on the cities' facet. */
  cityAt(spot: Spot): LoyaltyCity | undefined;
  standing(who: Being, city: CityKey): Standing & { rating: Rating };
  rating(who: Being, city: CityKey): Rating;
  citizenOf(who: Being): CityKey | undefined;
  awardLove(who: Being, city: CityKey, amount: number, tell?: boolean): void;
  awardHate(who: Being, city: CityKey, amount: number): void;
  /** Gold given to a city's treasury, by someone or not. */
  addToTreasury(city: CityKey, gold: number, by?: Being): void;
  /** What a city's treasury holds. */
  treasuryOf(city: CityKey): number;
  /** Gold spent from a city's treasury, if it holds so much (the Artisan Festival's million): false, and nothing taken, if not. */
  spendFromTreasury(city: CityKey, gold: number, why: string): boolean;
  countTrade(city: CityKey): void;
  /** Whom a city's people speak through. */
  heraldSay(city: CityKey, cliloc: number, args?: string, to?: Being): void;
  /** Where a city's Minister of Trade stands, on the cities' facet. */
  ministerSpot(city: CityKey): Required<Spot> | undefined;
  /** The extra of bandages a healer's trade deal gives, in a hundred. */
  bandageBonus(healer: Being): number;
  ownsBallotBox(box: Thing, by: Being): boolean;
  /** A city's governor, by serial, if it has one (the Town Cryer's City section is theirs to write, game/features/town-cryer/index.ts). */
  governorOf(city: CityKey): number | undefined;
}

export default system(
  'city-loyalty',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    settings,
    every,
    after,
    onLogin,
    onLogout,
    onDeath,
    onGive,
    on,
    command,
  }) => {
    const mine = settings({
      electionMonths: {
        label: 'Months the city elections begin',
        help: 'The months (1 to 12) whose first day the elections of the loyalty cities begin, a week of nominations and a week of voting. From June 2014 they ran every six months; from Publish 81 until then, in March, June, September and December.',
        type: 'text',
        default: '6, 12',
      },
    });
    const now = (): number => Date.now();
    const hs = (): boolean => engine.era.atLeast('hs');
    /** The shard's time zone, its elections' months and the dates shown in: UTC's without the calendar. */
    const zone = (): string => scheduleOf(engine)?.timeZone() ?? 'UTC';
    const dateOf = (ms: number): string => dateIn(ms, zone());
    /** The cities' facet: Trammel, or Felucca in a world without it. */
    const facet = (): number => {
      const open = engine.maps().filter((one) => one.open);
      return open.some((one) => one.id === 1) ? 1 : open.some((one) => one.id === 0) ? 0 : 1;
    };
    const spotOf = (city: LoyaltyCity, where: readonly [number, number, number]) => {
      const map = facet();
      const [x, y, z] = where;
      return { map, x, y, z: engine.standableZ({ map, x, y }) ?? z };
    };
    function cityAt(spot: Spot): LoyaltyCity | undefined {
      if ((spot.map ?? 0) !== facet()) return undefined;
      const name = engine.placeAt(spot)?.name;
      return name === undefined ? undefined : CITIES.find((one) => one.region === name);
    }
    /** The city of one of its people: the region they stand in, or the nearest of the cities' spots. */
    function cityOfPerson(
      who: Being | Thing,
      spots: (c: LoyaltyCity) => readonly [number, number, number],
    ): LoyaltyCity {
      const at = 'serial' in who && 'isPlayer' in who ? who : undefined;
      const spot = at ? { x: at.x, y: at.y, z: at.z } : (who as Thing).spot;
      const map = at?.map ?? (who as Thing).map ?? facet();
      const found = spot ? cityAt({ ...spot, map }) : undefined;
      if (found) return found;
      let best = CITIES[0]!;
      let far = Infinity;
      for (const c of CITIES) {
        const [x, y] = spots(c);
        const d = Math.hypot((spot?.x ?? 0) - x, (spot?.y ?? 0) - y);
        if (d < far) [best, far] = [c, d];
      }
      return best;
    }

    // ---- a player's loyalty ---------------------------------------------------------------

    const read = (who: Being): PlayerLoyalty => settled(loyaltyOf(who.saved), now());
    const write = (who: Being, record: PlayerLoyalty): void => who.save('cityLoyalty', record);
    const standing = (who: Being, city: CityKey) => {
      const s = standingIn(read(who), city);
      return { ...s, rating: ratingOf(s) };
    };
    const rating = (who: Being, city: CityKey): Rating => ratingOf(standingIn(read(who), city));
    const atLeast = (who: Being, city: CityKey, least: Rating): boolean =>
      rank(rating(who, city)) >= rank(least);
    const citizenOf = (who: Being): CityKey | undefined => read(who).citizen;
    const isCitizen = (who: Being, city: CityKey): boolean =>
      who.isStaff || citizenOf(who) === city;

    function changed(who: Being, city: CityKey, was: Rating, record: PlayerLoyalty): void {
      const is = ratingOf(standingIn(record, city));
      if (is === was) return;
      shard.emit('rating', { ...engine.describe(who), city, rating: is, was });
      // A governor or governor-elect who falls below Unknown is out of office.
      if (rank(is) < rank('Unknown')) {
        const state = cityState(city);
        if (state.governor?.serial === who.serial) leaveOffice(city, 'hated');
        else if (state.elect?.serial === who.serial) passOver(city);
      }
    }
    function awardLove(who: Being, city: CityKey, amount: number, tell = true): void {
      if (!hs() || !who.isPlayer || amount <= 0) return;
      const record = read(who);
      const was = ratingOf(standingIn(record, city));
      const s = standingIn(record, city);
      if (s.hate > 10) {
        const turned = Math.floor(s.hate / 75);
        s.neutrality += turned;
        s.hate -= turned;
      }
      s.love += Math.floor(amount);
      record.cities = { ...record.cities, [city]: s };
      write(who, record);
      if (tell) who.tellCliloc(1152320, undefined, { args: cityOf(city)!.name }); // Your deeds in the city of ~1_name~ are worthy of praise.
      changed(who, city, was, record);
    }
    function awardHate(who: Being, city: CityKey, amount: number): void {
      if (!hs() || !who.isPlayer || amount <= 0) return;
      const record = read(who);
      const was = ratingOf(standingIn(record, city));
      const s = standingIn(record, city);
      if (s.love > 10) {
        const turned = Math.floor(s.love / 75);
        s.love -= turned;
        s.hate += turned;
      }
      s.hate += Math.floor(amount);
      record.cities = { ...record.cities, [city]: s };
      write(who, record);
      who.tellCliloc(1152321, undefined, { args: cityOf(city)!.name }); // Your deeds in the city of ~1_name~ are worthy of censure.
      changed(who, city, was, record);
    }
    /** Staff: a player's numbers in a city, set outright. */
    function setStanding(who: Being, city: CityKey, to: Partial<Standing>): void {
      const record = read(who);
      const was = ratingOf(standingIn(record, city));
      const s = { ...standingIn(record, city), ...to };
      for (const k of ['love', 'hate', 'neutrality'] as const) s[k] = Math.max(0, Math.floor(s[k]));
      record.cities = { ...record.cities, [city]: s };
      write(who, record);
      changed(who, city, was, record);
    }

    // ---- titles --------------------------------------------------------------------------------

    const rewardTitles = (who: Being): number[] =>
      Array.isArray(who.saved['rewardTitles']) ? (who.saved['rewardTitles'] as number[]) : [];
    function grantTitle(who: Being, city: CityKey, title: TitleKey): void {
      const record = read(who);
      record.titles = [...new Set([...(record.titles ?? []), title])];
      write(who, record);
      const cliloc = titleCliloc(city, title, who.female);
      if (!rewardTitles(who).includes(cliloc)) {
        who.save('rewardTitles', [...rewardTitles(who), cliloc]);
        who.tellCliloc(1073625, undefined, { args: `#${cliloc}` }); // The title "~1_TITLE~" has been bestowed upon you.
      }
      who.showAfresh();
      shard.emit('title', { ...engine.describe(who), city, title });
    }
    function takeTitles(who: Being, city: CityKey): void {
      const all = new Set(
        TITLES.flatMap((t) => [
          titleCliloc(city, t.title, false),
          titleCliloc(city, t.title, true),
        ]),
      );
      who.save(
        'rewardTitles',
        rewardTitles(who).filter((one) => !all.has(one)),
      );
      if (typeof who.saved['rewardTitle'] === 'number' && all.has(who.saved['rewardTitle']))
        who.save('rewardTitle', undefined);
      who.showAfresh();
    }
    /** A governor's title a citizen holds, while its term lasts. */
    function customTitle(record: PlayerLoyalty): string | undefined {
      if (!record.custom || !record.citizen) return undefined;
      return record.custom.term === cityState(record.citizen).term
        ? record.custom.title
        : undefined;
    }

    // ---- citizenship ---------------------------------------------------------------------------

    function declare(who: Being, city: CityKey, staff = false): void {
      const record = read(who);
      if (record.citizen || !cityOf(city)) return;
      if (!staff && !who.isStaff && (record.waitUntil ?? 0) > now()) return;
      record.citizen = city;
      record.titles = [];
      delete record.custom;
      delete record.waitUntil;
      write(who, record);
      grantTitle(who, city, 'citizen');
      shard.emit('citizen', { ...engine.describe(who), city, declared: true });
    }
    function renounce(who: Being, staff = false): void {
      const record = read(who);
      const city = record.citizen;
      if (!city) return;
      takeTitles(who, city);
      delete record.citizen;
      delete record.titles;
      delete record.custom;
      if (staff) delete record.waitUntil;
      else record.waitUntil = now() + NUMBERS.joinWaitDays * DAY;
      write(who, record);
      endDeal(who, false);
      const state = cityState(city);
      if (state.governor?.serial === who.serial) leaveOffice(city, 'renounced');
      if (state.elect?.serial === who.serial) passOver(city);
      const e = election(city);
      if (e)
        saveElection(city, {
          ...e,
          candidates: e.candidates.filter((c) => c.serial !== who.serial),
        });
      shard.emit('citizen', { ...engine.describe(who), city, declared: false });
    }

    // ---- the cities' state -------------------------------------------------------------------------

    const cityState = (city: CityKey): CityState => ({
      term: 1,
      treasury: 0,
      trades: 0,
      ...store.get<CityState>(`city:${city}`),
    });
    const saveCity = (city: CityKey, state: CityState): void => store.set(`city:${city}`, state);
    function addToTreasury(city: CityKey, gold: number, by?: Being): void {
      if (gold <= 0) return;
      const state = cityState(city);
      saveCity(city, { ...state, treasury: state.treasury + Math.floor(gold) });
      shard.emit('treasury', {
        city,
        gold: Math.floor(gold),
        treasury: state.treasury + Math.floor(gold),
        ...(by ? { by: by.serial, name: by.name } : {}),
      });
    }
    function spendFromTreasury(city: CityKey, gold: number, why: string): boolean {
      const state = cityState(city);
      const cost = Math.floor(gold);
      if (cost < 0 || state.treasury < cost) return false;
      saveCity(city, { ...state, treasury: state.treasury - cost });
      shard.emit('treasury', { city, gold: -cost, treasury: state.treasury - cost, why });
      return true;
    }
    const countTrade = (city: CityKey): void => {
      const state = cityState(city);
      saveCity(city, { ...state, trades: state.trades + 1 });
    };
    const isGovernor = (who: Being, city: CityKey): boolean =>
      who.isStaff || cityState(city).governor?.serial === who.serial;

    // ---- the people of the cities ---------------------------------------------------------------------

    const findNear = (
      city: LoyaltyCity,
      spot: readonly [number, number, number],
      kind: string,
    ): Being | undefined => {
      const at = spotOf(city, spot);
      return engine.beingsNear(at, 6).find((one) => !one.isPlayer && bare(one.kind) === kind);
    };
    const heraldOf = (city: CityKey): Being | undefined =>
      findNear(cityOf(city)!, cityOf(city)!.herald, 'cityherald');
    function heraldSay(city: CityKey, cliloc: number, args?: string, to?: Being): void {
      const herald = heraldOf(city);
      if (to) return to.tellCliloc(cliloc, herald, args === undefined ? undefined : { args });
      if (herald) sayCliloc(herald, cliloc, args);
    }
    function ministerSpot(city: CityKey): Required<Spot> | undefined {
      const c = cityOf(city);
      return c ? spotOf(c, c.minister) : undefined;
    }

    // ---- placing them ---------------------------------------------------------------------------------

    const placedOf = (city: CityKey): Placed => ({
      spawners: [],
      ...store.get<Placed>(`placed:${city}`),
    });
    function fits(map: number, x: number, y: number): boolean {
      const size = engine.maps().find((one) => one.id === map);
      return size !== undefined && x < size.width && y < size.height;
    }
    function placeThing(
      what: string | number,
      at: Required<Spot>,
      name?: string,
    ): Thing | undefined {
      const made = shard.create(what, at);
      if (!made) return undefined;
      made.setFixed(true);
      if (name) made.rename(name);
      return made;
    }
    /**
     * From Endless Journey the city's board is the freestanding one (Publish
     * 99: "Existing city bulletin boards have been removed and new
     * freestanding boards have been placed in each loyalty city"), where the
     * one of before hung by the stone; an older world's is the wall's again.
     */
    function boardOfEra(serial: number | undefined): void {
      const board = serial === undefined ? undefined : shard.thing(serial);
      if (!board) return;
      const graphic = engine.era.atLeast('ej') ? FREESTANDING_BOARD : WALL_BOARD;
      if (board.graphic !== graphic) engine.setGraphic(board, graphic);
    }
    function place(): number {
      let made = 0;
      const map = facet();
      for (const city of CITIES) {
        const p = placedOf(city.key);
        const [sx, sy] = city.stone;
        if (!fits(map, sx, sy)) continue;
        const want = (
          serial: number | undefined,
          make: () => Thing | undefined,
        ): number | undefined => {
          if (serial !== undefined && shard.thing(serial)) return serial;
          const thing = make();
          if (thing) made++;
          return thing?.serial;
        };
        p.stone = want(p.stone, () => {
          const stone = placeThing('city stone', spotOf(city, city.stone));
          stone?.set('city', city.key);
          return stone;
        });
        p.board = want(p.board, () => {
          const board = placeThing('city bulletin board', spotOf(city, city.board));
          board?.set('city', city.key);
          return board;
        });
        boardOfEra(p.board);
        const [cx, cy, cz] = city.captain;
        p.box = want(p.box, () => {
          const box = placeThing('box of ropes', spotOf(city, [cx, cy - 1, cz]));
          box?.set('city', city.key);
          return box;
        });
        p.coffer = want(p.coffer, () => {
          const coffer = placeThing(
            COFFER,
            spotOf(city, city.stone),
            `the donations to ${city.name}`,
          );
          coffer?.setHidden(true);
          coffer?.set('city', city.key);
          coffer?.set('cityDonations', true);
          return coffer;
        });
        const [mx, my, mz] = city.minister;
        p.crate = want(p.crate, () => {
          const crate = placeThing('city donation crate', spotOf(city, [mx, my - 1, mz]));
          crate?.set('city', city.key);
          return crate;
        });
        p.post = want(p.post, () => {
          const post = placeThing('city hitching post', spotOf(city, [mx, my - 2, mz]));
          post?.set('city', city.key);
          return post;
        });
        const kinds: [string, readonly [number, number, number]][] = [
          ['cityherald', city.herald],
          ['guardcaptain', city.captain],
          ['trademinister', city.minister],
        ];
        for (const [kind, where] of kinds) {
          const at = spotOf(city, where);
          if (engine.spawners(map).some((s) => s.kind === kind && s.x === at.x && s.y === at.y))
            continue;
          p.spawners.push(
            engine.addSpawner({ kind, count: 1, ...at, range: 0, respawnSeconds: 60 }).id,
          );
          made++;
        }
        store.set(`placed:${city.key}`, p);
      }
      made += use<{ placeSlim(): number }>('city-trades')?.placeSlim() ?? 0;
      return made;
    }
    function unplace(): number {
      let taken = 0;
      for (const city of CITY_KEYS) {
        const p = store.get<Placed>(`placed:${city}`);
        if (!p) continue;
        for (const serial of [p.stone, p.board, p.box, p.crate, p.post]) {
          const thing = serial === undefined ? undefined : shard.thing(serial);
          if (thing) [taken] = [taken + 1, thing.remove()];
        }
        for (const id of p.spawners) if (engine.removeSpawner(id)) taken++;
        // The donations' coffer stays, hidden, with what it holds.
        store.set(`placed:${city}`, {
          spawners: [],
          ...(p.coffer !== undefined ? { coffer: p.coffer } : {}),
        });
      }
      taken += use<{ removeSlim(): number }>('city-trades')?.removeSlim() ?? 0;
      return taken;
    }
    const placed = (): boolean =>
      CITY_KEYS.some((city) => store.get<Placed>(`placed:${city}`)?.stone !== undefined);
    const coffer = (city: CityKey): Thing | undefined => {
      const serial = placedOf(city).coffer;
      return serial === undefined ? undefined : shard.thing(serial);
    };

    if (hs()) after(1, () => void place());

    command('cityloyalty', {
      usage: 'cityloyalty [place | remove | status]',
      help: "opens your City Loyalty window; staff place or take away the loyalty cities' stones and people",
      run(by, args) {
        const sub = args[0]?.toLowerCase();
        if (!hs()) return by.tell('City Loyalty comes with High Seas.');
        if (!sub || !by.isStaff) return showLoyalty(by);
        if (sub === 'place')
          return by.tell(`Placed ${place()} of the loyalty cities' stones and people.`);
        if (sub === 'remove')
          return by.tell(`Took away ${unplace()} of the loyalty cities' stones and people.`);
        for (const c of status().cities)
          by.tell(
            `${c.name}: governor ${c.governor?.name ?? 'none'}, treasury ${thousands(c.treasury)}, ${c.citizens} citizens${c.election ? `, election ${c.election.stage}` : ''}`,
          );
      },
    });

    // ---- the loyalty window ------------------------------------------------------------------------------

    function loyaltyView(who: Being): LoyaltyView {
      const record = read(who);
      const mayDeclare = !record.citizen && (who.isStaff || (record.waitUntil ?? 0) <= now());
      return {
        cities: CITIES.map((city) => ({
          city: city.key,
          name: city.cliloc,
          rating: RATINGS[rank(ratingOf(standingIn(record, city.key)))]!.cliloc,
        })),
        mayDeclare,
        ...(record.citizen ? { citizen: cityOf(record.citizen)!.cliloc } : {}),
        ...(!record.citizen && !mayDeclare
          ? { waitDays: Math.ceil(((record.waitUntil ?? 0) - now()) / DAY) }
          : {}),
      };
    }
    function showLoyalty(who: Being): void {
      if (!hs()) return;
      loyaltyWindow(loyaltyView(who)).showThen(who, (answer) => {
        const pressed = answer?.pressed;
        if (pressed === 'titles') return showTitles(who);
        if (pressed === 'renounce') return confirmRenounce(who);
        if (typeof pressed === 'object') return confirmDeclare(who, pressed.declare);
      });
    }
    function confirmDeclare(who: Being, city: CityKey): void {
      const c = cityOf(city);
      if (!c) return;
      declareConfirm(c.nameCliloc).showThen(who, (answer) => {
        if (answer?.pressed === true) declare(who, city);
        showLoyalty(who);
      });
    }
    function confirmRenounce(who: Being): void {
      const city = citizenOf(who);
      if (!city) return;
      const c = cityOf(city)!;
      renounceConfirm({ cliloc: c.cliloc, name: c.nameCliloc }).showThen(who, (answer) => {
        if (answer?.pressed === true) renounce(who);
        showLoyalty(who);
      });
    }
    function showTitles(who: Being): void {
      const record = read(who);
      const city = record.citizen;
      if (!city) return;
      const held = record.titles ?? [];
      titlesWindow({
        held: TITLES.filter((one) => held.includes(one.title)).map((one) =>
          titleCliloc(city, one.title, who.female),
        ),
        available: TITLES.filter((one) => !held.includes(one.title)).map((one) => ({
          title: one.title,
          cliloc: titleCliloc(city, one.title, who.female),
        })),
      }).showThen(who, (answer) => {
        if (answer) showTitle(who, answer.pressed.title);
      });
    }
    function showTitle(who: Being, title: TitleKey): void {
      const city = citizenOf(who);
      const t = TITLES.find((one) => one.title === title);
      if (!city || !t) return;
      const short = bankBalance(who) < t.cost;
      const low = !atLeast(who, city, t.least);
      obtainWindow({
        title: titleCliloc(city, title, who.female),
        least: RATINGS[rank(t.least)]!.cliloc,
        cost: t.cost,
        ...(short ? { short: 'funds' as const } : low ? { short: 'loyalty' as const } : {}),
      }).showThen(who, (answer) => {
        if (answer?.pressed === 'cancel') return showTitles(who);
        if (answer?.pressed === 'gain') buyTitle(who, title);
      });
    }
    /** A title bought: from the bank, to the treasury, as a donation that wins love as any donation does. */
    function buyTitle(who: Being, title: TitleKey): string | undefined {
      const city = citizenOf(who);
      const t = TITLES.find((one) => one.title === title);
      if (!city || !t) return 'not a citizen';
      if ((read(who).titles ?? []).includes(title)) return 'held already';
      if (!atLeast(who, city, t.least)) return refuse(who, 1152903, 'loyalty');
      if (t.cost > 0 && !payFromBank(who, t.cost)) return refuse(who, 1152902, 'gold');
      grantTitle(who, city, title);
      if (t.cost > 0) {
        addToTreasury(city, t.cost, who);
        awardLove(who, city, t.cost / NUMBERS.goldPerLove);
      }
      return undefined;
    }

    // ---- logging in and out: fading, the moons' words, the trade deal ------------------------------------

    onLogin((who) => {
      if (!hs() || !who.isPlayer) return;
      const record = read(who);
      if (record.citizen) {
        const kept =
          record.seen !== undefined && now() - record.seen <= NUMBERS.keepLoveHours * HOUR;
        engine.later(0.7, () => who.tellCliloc(kept ? 1152913 : 1152912));
      }
      record.seen = now();
      write(who, record);
      applyDeal(who);
    });
    onLogout(({ serial }) => {
      const who = shard.being(serial);
      if (!who?.isPlayer) return;
      const record = read(who);
      record.seen = now();
      write(who, record);
    });
    every(600, () => {
      for (const who of shard.players()) {
        const record = read(who);
        if (record.cities === undefined && record.citizen === undefined) continue;
        record.seen = now();
        write(who, record);
      }
    });

    // ---- love won ------------------------------------------------------------------------------------------

    // A bulk order handed in to a shopkeeper in a loyalty city (Publish 77).
    on('bulkorder.completed', (data) => {
      const who = shard.being(Number(data['serial']));
      if (!who?.isPlayer || !hs()) return;
      const city = cityAt(who);
      const gold = Number(data['gold'] ?? 0);
      if (city) awardLove(who, city.key, Math.max(10, Math.floor(gold / 100)));
    });

    // A champion spawn's creature, to the city of each citizen with a share of it (Publish 77).
    onDeath((victim) => {
      const rankOfIt = victim.data['championRank'];
      if (
        !hs() ||
        victim.isPlayer ||
        victim.noKillAwards ||
        typeof rankOfIt !== 'number' ||
        victim.data['championSpawn'] === undefined
      )
        return;
      after(0, () => {
        const rights =
          use<{ lootingRights(victim: Being): number[] }>('corpses')?.lootingRights(victim) ?? [];
        for (const serial of rights) {
          const who = shard.being(serial);
          const city = who?.isPlayer ? citizenOf(who) : undefined;
          if (who && city) awardLove(who, city, rankOfIt + 2, Math.random() < 0.1);
        }
      });
    });

    // The herald takes gold and checks for the treasury, and keeps other gifts for the governor (Publish 83).
    onGive((giver, receiver, thing) => {
      if (!hs() || receiver.isPlayer || bare(receiver.kind) !== 'cityherald') return undefined;
      const city = cityOfPerson(receiver, (c) => c.herald).key;
      const gold =
        thing.graphic === GOLD
          ? thing.amount
          : thing.graphic === CHECK
            ? Number(thing.data['worth'] ?? 0)
            : 0;
      if (gold > 0) {
        thing.remove();
        addToTreasury(city, gold, giver);
        awardLove(giver, city, gold / NUMBERS.goldPerLove);
        heraldSay(city, 1152926, undefined, giver); // The City thanks you for your generosity!
        return true;
      }
      const box = coffer(city);
      if (!box || !giver.isPlayer || !thing.putIn(box)) return false;
      heraldSay(city, 1152926, undefined, giver);
      shard.emit('donated', { ...engine.describe(giver), city, item: thing.kind ?? thing.graphic });
      return true;
    });

    // ---- the herald ------------------------------------------------------------------------------------

    function heraldThink(herald: Creature): void {
      if (!hs()) return;
      const city = cityOfPerson(herald, (c) => c.herald).key;
      const a = cityState(city).announcement;
      if (!a || a.until <= now()) return;
      if (!herald.ready('announce', NUMBERS.announcementMinutes * 60)) return;
      sayCliloc(herald, 502976); // Hear ye! Hear ye!
      herald.after(3, () => herald.say(a.text));
    }
    function announce(city: CityKey, text: string | undefined, by?: Being): void {
      const state = cityState(city);
      const criers = use<TownCriers>('town-criers');
      if (state.announcement?.news !== undefined) criers?.remove(state.announcement.news);
      if (!text?.trim()) {
        delete state.announcement;
        return saveCity(city, state);
      }
      const news = criers?.add(
        [text.trim()],
        NUMBERS.announcementHours * 3600,
        cityOf(city)!.region,
      );
      state.announcement = {
        text: text.trim().slice(0, 150),
        until: now() + NUMBERS.announcementHours * HOUR,
        ...(news ? { news: news.id } : {}),
      };
      saveCity(city, state);
      const herald = heraldOf(city) as Creature | undefined;
      if (herald) {
        sayCliloc(herald, 502976);
        herald.after(3, () => herald.say(state.announcement!.text));
      }
      if (by)
        by.tell(
          `${cityOf(city)!.name}'s herald will cry it for ${NUMBERS.announcementHours} hours.`,
        );
    }

    // ---- the guard captain, the ropes and the raiders ----------------------------------------------------

    function captainThink(captain: Creature): void {
      if (!hs()) return;
      if (captain.ready('shout', 45 + Math.floor(Math.random() * 21)))
        sayCliloc(captain, 1152252 + Math.floor(Math.random() * 6));
    }
    const ropeWait = new Map<number, number>();
    onLogout(({ serial }) => void ropeWait.delete(serial));
    /** The ropes taken and not yet used, by serial: each lasts an hour, and then is gone. */
    const ropes = (): number[] => store.get<number[]>('ropes') ?? [];
    function ropesDecay(): void {
      const all = ropes();
      const left = all.filter((serial) => {
        const rope = shard.thing(serial);
        if (!rope?.exists || rope.kind !== 'guardsmans rope') return false;
        if (Number(rope.data['until'] ?? Infinity) > now()) return true;
        rope.holder?.tellCliloc(1072515, undefined, { args: '#1152261' }); // The ~1_name~ expired...
        rope.remove();
        return false;
      });
      if (left.length !== all.length) store.set('ropes', left);
    }
    every(30, ropesDecay);
    function takeRope(box: Thing, by: Being): void {
      if (!box.spot || by.distanceTo({ ...box.spot, map: box.map ?? by.map }) > 3)
        return by.tellCliloc(1019045); // I can't reach that.
      if ((ropeWait.get(by.serial) ?? 0) > now()) return by.tellCliloc(1152264); // You must wait a moment before taking another rope.
      // Waits that are over are forgotten.
      for (const [serial, until] of ropeWait) if (until <= now()) ropeWait.delete(serial);
      const rope = by.give('guardsmans rope', 1);
      if (!rope) return;
      rope.set('until', now() + HOUR);
      store.set('ropes', [...ropes(), rope.serial]);
      ropeWait.set(by.serial, now() + 60_000);
      by.tellCliloc(1152263); // You take a rope from the chest. Use it to arrest rioters and subdued raiders.
    }
    function useRope(rope: Thing, by: Being): void {
      if (!by.pack || !rope.isWithin(by.pack)) return by.tellCliloc(1116249); // That must be in your backpack for you to use it.
      if (Number(rope.data['until'] ?? Infinity) <= now()) return void rope.remove();
      by.tellCliloc(1152244); // What would you like to arrest?
      by.pickThen((picked) => {
        const raider = picked?.being;
        if (!raider || raider.isPlayer || bare(raider.kind) !== 'raider')
          return by.tellCliloc(1152243); // You cannot arrest that.
        if (by.distanceTo(raider) > 1) return by.tellCliloc(1152242); // You cannot reach that.
        if (arrest(raider as Creature, by)) rope.remove();
      });
    }
    function arrest(raider: Creature, by: Being): boolean {
      if (raider.data['arrestedBy'] !== undefined) {
        by.tellCliloc(1152247); // That person is already under arrest.
        return false;
      }
      if (shard.everyone().some((one) => one.data['arrestedBy'] === by.serial && !one.gone)) {
        by.tellCliloc(1152249); // You already have a prisoner.
        return false;
      }
      if (raider.hits > raider.hitsMax / 10) {
        by.tellCliloc(1152229); // That person won't sit still for it! A more aggressive approach is in order.
        // * ~1_player~ tries to arrest ~2_target~, but the ~3_type~ has not been subdued *, seen by everyone else near.
        by.sayCliloc(1152237, { args: `${by.name}\t${raider.name}\traider`, except: by });
        return false;
      }
      raider.stopFighting();
      raider.data['arrestedBy'] = by.serial;
      raider.data['arrestEnds'] = now() + HOUR;
      by.tellCliloc(1152236, undefined, { args: raider.name }); // You arrest the ~1_name~. Take the criminal to the guard captain.
      by.sayCliloc(1152238, { args: `${by.name}\t${raider.name}`, except: by }); // * ~1_player~ places ~2_target~ under arrest *
      shard.emit('arrest', { ...engine.describe(by), raider: raider.serial, delivered: false });
      return true;
    }
    /** A prisoner follows its captor, and is handed over beside a captain. */
    function raiderThink(raider: Creature): boolean {
      const by = raider.data['arrestedBy'];
      if (typeof by !== 'number') return false;
      const captor = shard.being(by);
      if (Number(raider.data['arrestEnds'] ?? 0) <= now() || !captor || captor.dead) {
        if (captor) captor.tellCliloc(1152248); // You did not take your prisoner to the Guard Captain in time.
        raider.remove();
        return true;
      }
      const captain = engine.beingsNear(raider, 2).find((one) => bare(one.kind) === 'guardcaptain');
      if (captain && captor.distanceTo(captain) <= 2) {
        const city = cityOfPerson(captain, (c) => c.captain).key;
        awardLove(captor, city, ARREST_LOVE);
        captor.tellCliloc(1152250, captain, { args: captor.name }); // Thank you, ~1_name~, for your assistance during these difficult times.
        shard.emit('arrest', { ...engine.describe(captor), city, delivered: true });
        raider.remove();
        return true;
      }
      if (raider.distanceTo(captor) > 1) {
        const path = raider.pathTo(captor);
        if (path?.[0] !== undefined) raider.step(path[0], raider.distanceTo(captor) > 3);
      }
      return true;
    }
    every(2, () => {
      for (const one of engine.creaturesOfKind((kind) => bare(kind) === 'raider'))
        if (one.data['arrestedBy'] !== undefined) raiderThink(one);
    });

    function captainMenu(viewer: Being, captain: Being) {
      const city = cityOfPerson(captain, (c) => c.captain).key;
      return [
        {
          cliloc: 1152366, // City Banner
          range: 3,
          enabled: citizenOf(viewer) === city,
          run: () => sellBanner(viewer, captain, city),
        },
      ];
    }
    function sellBanner(who: Being, captain: Being, city: CityKey): void {
      if (citizenOf(who) !== city) return;
      const c = cityOf(city)!;
      const record = read(who);
      if ((record.banners?.[city] ?? 0) > now())
        return who.tellCliloc(1152364, captain, { args: `#${c.banner.cliloc}` }); // I have quite a backlog of orders...
      if (!atLeast(who, city, 'Adored'))
        return who.tellCliloc(1152363, captain, { args: `#${c.nameCliloc}` }); // ...not well-enough renowned in the city of ~1_CITY~...
      bannerConfirm(c.banner.cliloc, NUMBERS.bannerCost).showThen(who, (answer) => {
        if (answer?.pressed !== true) return;
        // Asked again, now that it is to be paid for: the citizen, the week's wait, the rating.
        if (citizenOf(who) !== city || !atLeast(who, city, 'Adored')) return;
        if ((read(who).banners?.[city] ?? 0) > now())
          return who.tellCliloc(1152364, captain, { args: `#${c.banner.cliloc}` });
        if (!payFromBank(who, NUMBERS.bannerCost)) return who.tellCliloc(1152302, captain); // I am afraid your bank box does not contain the funds needed to complete this transaction.
        let deed = who.give('city banner deed', 1);
        let inBank = false;
        if (!deed) [deed, inBank] = [who.bankBox.add('city banner deed', 1, { apart: true }), true];
        // With room in neither, it lies at their feet.
        if (!deed) [deed, inBank] = [who.drop('city banner deed', 1), false];
        deed?.set('city', city);
        addToTreasury(city, NUMBERS.bannerCost, who);
        const now2 = read(who);
        now2.banners = { ...now2.banners, [city]: now() + NUMBERS.bannerWaitDays * DAY };
        write(who, now2);
        who.tell(
          inBank
            ? 'The deed has been placed in your bank box.'
            : 'The deed has been placed in your backpack.',
        );
        shard.emit('banner', { ...engine.describe(who), city });
      });
    }
    function useBannerDeed(deed: Thing, by: Being): void {
      const city = deed.data['city'] as CityKey | undefined;
      if (!by.pack || !deed.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const c = cityOf(city);
      if (!c) return;
      if (citizenOf(by) !== c.key || !atLeast(by, c.key, 'Commended'))
        return by.tellCliloc(1152361, undefined, { args: `#${c.nameCliloc}` }); // You are not sufficiently loyal to ~1_CITY~ to use this.
      by.pickThen((picked) => {
        const spot = picked?.spot ?? picked?.thing?.spot;
        if (!spot || !deed.exists) return;
        const fit = use<Addons>('addons');
        if (!fit) return;
        const at = {
          map: by.map,
          x: spot.x,
          y: spot.y,
          z: spot.z ?? engine.standableZ({ map: by.map, x: spot.x, y: spot.y }) ?? by.z,
        };
        const north = engine.wallAt({ ...at, y: at.y - 1 });
        const west = engine.wallAt({ ...at, x: at.x - 1 });
        if (!north && !west) return by.tellCliloc(500268); // This object needs to be mounted on something.
        const hang = (east: boolean): void => {
          // On any floor of the house: a thing is made on the ground, and then hung at the height picked.
          const found = fit.fitProblem(
            by,
            at,
            east ? { dx: -1, dy: 0 } : { dx: 0, dy: -1 },
            0,
            true,
          );
          if ('problem' in found) return by.tellCliloc(found.problem);
          const banner = shard.create(east ? c.banner.south + 9 : c.banner.south, at);
          if (!banner) return by.tellCliloc(500269); // You cannot build that there.
          banner.place(at);
          banner.rename(c.name === 'Magincia' ? 'a New Magincia banner' : `a ${c.name} banner`);
          fit.adopt([banner], 'city banner deed', found.house, by, {
            answers: 'city-loyalty',
            deedData: { city: c.key },
          });
          deed.consume(1);
        };
        if (north && west)
          bannerFacing(c.banner.south).showThen(by, (answer) => {
            if (answer) hang(answer.pressed === 'east');
          });
        else hang(west);
      });
    }
    function chopped(by: Being, piece: Thing): void {
      const fit = use<Addons>('addons');
      const placedOne = fit?.takeOff(piece);
      if (!placedOne) return;
      const owner = use<Houses>('houses')?.owns(by, placedOne.house) ?? false;
      if (!owner && placedOne.by !== by.serial) {
        const spot = piece.spot;
        const again = spot
          ? shard.create(piece.graphic, { map: piece.map ?? by.map, ...spot })
          : undefined;
        if (again) {
          if (spot) again.place({ map: piece.map ?? by.map, ...spot });
          again.rename(piece.givenName ?? 'a banner');
          fit?.adopt([again], placedOne.deed, placedOne.house, placedOne.by, {
            answers: 'city-loyalty',
            ...(placedOne.deedData ? { deedData: placedOne.deedData } : {}),
          });
        }
        return by.tellCliloc(1049784); // You can only re-deed this decoration if you are the house owner or originally placed the decoration.
      }
      // Into the pack, or at their feet if it will not go.
      const deed = by.give(placedOne.deed, 1) ?? by.drop(placedOne.deed, 1);
      if (deed && placedOne.deedData?.['city']) deed.set('city', placedOne.deedData['city']);
    }

    // ---- the stone -------------------------------------------------------------------------------------

    const cityOfThing = (thing: Thing): CityKey | undefined =>
      cityOf(thing.data['city'] as string | undefined)?.key;
    function useStone(stone: Thing, by: Being): void {
      const city = cityOfThing(stone);
      if (!city || !hs()) return;
      if (!stone.spot || by.distanceTo({ ...stone.spot, map: stone.map ?? by.map }) > 3)
        return by.tellCliloc(1019045);
      if (!isCitizen(by, city)) return by.tellCliloc(1153888); // Only Citizens of this City may use the Election Stone.
      showStone(by, city);
    }
    function showStone(by: Being, city: CityKey): void {
      const e = election(city);
      const c = cityOf(city)!;
      const state = cityState(city);
      if (!e) {
        const next = nextElection(now());
        return void stoneNotice({
          city: c.name,
          ...(state.governor ? { governor: state.governor.name } : {}),
          ...(next ? { next: dateOf(next) } : {}),
        }).showThen(by, () => undefined);
      }
      electionStone(e.stage === 'nominating').showThen(by, (answer) => {
        if (answer?.pressed === 'nominate') nominate(by, city);
        else if (answer?.pressed === 'nominees') showBallot(by, city, false);
        else if (answer?.pressed === 'candidates') showBallot(by, city, true);
      });
    }
    function ballotOf(city: CityKey, candidates: boolean): BallotView | undefined {
      const e = election(city);
      if (!e) return undefined;
      const list = e.candidates.filter((one) => (candidates ? one.endorsements.length > 0 : true));
      const total = list.reduce((sum, one) => sum + one.votes.length, 0);
      const guilds = use<{ guildOf(who: Being): { name: string } | undefined }>('guilds');
      return {
        candidates,
        rows: list.map((one) => {
          const them = shard.being(one.serial);
          const guild = them ? guilds?.guildOf(them)?.name : undefined;
          return {
            serial: one.serial,
            name: one.name,
            ...(guild ? { guild } : {}),
            ...(candidates
              ? {
                  share: `${total > 0 ? ((one.votes.length / total) * 100).toFixed(1) : '0.0'}%`,
                }
              : {}),
          };
        }),
      };
    }
    function showBallot(by: Being, city: CityKey, candidates: boolean): void {
      live<number, BallotPress>(by, {
        state: 0,
        draw: (page) => {
          const view = ballotOf(city, candidates);
          return view ? ballotWindow(view, page) : undefined;
        },
        answer: ({ pressed }) => {
          if (pressed === 'main') return void showStone(by, city);
          if (pressed === 'withdraw') return void withdraw(by, city);
          if ('page' in pressed) return pressed.page;
          if (candidates) void vote(by, city, pressed.pick);
          else void endorse(by, city, pressed.pick);
          return undefined;
        },
      });
    }

    function stoneTooltip(stone: Thing): TooltipLine[] {
      const city = cityOfThing(stone);
      if (!city) return [];
      const state = cityState(city);
      const e = election(city);
      const deal = dealOf(state.deal?.deal);
      return [
        state.elect
          ? { cliloc: 1154066, args: state.elect.name } // Governor-Elect: ~1_NAME~
          : {
              cliloc: 1154067,
              args: state.pending ? '#1154102' : (state.governor?.name ?? '#1154072'),
            }, // Governor: ~1_NAME~
        ...(e?.stage === 'nominating' ? [{ cliloc: 1155756, args: dateOf(e.nominationsEnd) }] : []), // Nomination period ends after: ~1_DATE~
        ...(e?.stage === 'voting' ? [{ cliloc: 1155757, args: dateOf(e.votingEnd) }] : []), // Voting Period Ends After: ~1_DATE~
        { cliloc: 1154023, args: thousands(state.treasury) }, // City Treasury Balance: ~1_AMT~
        { cliloc: 1154059, args: `#${deal ? deal.cliloc : 1011051}` }, // Current Trade Deal: ~1_GUILD~
        { cliloc: 1154907, args: String(state.trades) }, // Trade Orders Delivered: ~1_val~
      ];
    }

    function stoneMenu(viewer: Being, stone: Thing) {
      const city = cityOfThing(stone);
      if (!city || !hs() || !isCitizen(viewer, city)) return [];
      const gov = isGovernor(viewer, city);
      const state = cityState(city);
      const record = read(viewer);
      return [
        { cliloc: 1154018, range: 3, enabled: gov, run: () => grantCustom(viewer, city) }, // Grant Citizen Title
        { cliloc: 1154031, range: 3, enabled: gov, run: () => chooseDeal(viewer, city) }, // Open Trade Deal
        { cliloc: 1154277, range: 3, enabled: gov, run: () => showInventory(viewer, city) }, // Open Inventory
        { cliloc: 1154278, range: 3, enabled: gov, run: () => placeBallotBox(viewer, city) }, // Place Ballot Box
        { cliloc: 1154912, range: 3, enabled: gov, run: () => askAnnouncement(viewer, city) }, // Set New Announcement
        { cliloc: 1154913, range: 3, enabled: gov, run: () => askNews(viewer, city, 'headline') }, // Set Headline
        { cliloc: 1154914, range: 3, enabled: gov, run: () => askNews(viewer, city, 'body') }, // Set Body
        {
          cliloc: 1154060,
          range: 3,
          enabled: state.deal !== undefined,
          run: () => useDeal(viewer, city),
        }, // Utilize Trade Deal
        {
          cliloc: 1154019, // Remove City Title
          range: 3,
          enabled: customTitle(record) !== undefined,
          run: () => {
            const r = read(viewer);
            delete r.custom;
            write(viewer, r);
            viewer.showAfresh();
            viewer.tell('City Title removed.');
          },
        },
        {
          cliloc: 1154068, // Accept Office
          range: 3,
          enabled:
            state.elect?.serial === viewer.serial && rank(rating(viewer, city)) >= rank('Unknown'),
          run: () => offerOffice(viewer, city),
        },
      ];
    }

    async function grantCustom(by: Being, city: CityKey): Promise<void> {
      if (!isGovernor(by, city)) return;
      by.tellCliloc(1154027); // Which Citizen do you wish to bestow a title?
      const picked = await by.pick();
      const who = picked?.being;
      if (!who?.isPlayer) return by.tellCliloc(1154028); // You can only bestow a title on a player!
      if (citizenOf(who) !== city) return by.tellCliloc(1154029); // You may only bestow a title on citizens of this city!
      const text = await ask(by, questionOf('title', STONE_WINDOW));
      if (text === undefined) return;
      setCustomTitle(who, city, text, by);
    }
    function setCustomTitle(
      who: Being,
      city: CityKey,
      text: string,
      by?: Being,
    ): string | undefined {
      const title = text.trim();
      if (title && (!/^[a-zA-Z' -]+$/.test(title) || title.length > 25)) {
        by?.tellCliloc(501179); // That title is disallowed.
        return 'disallowed';
      }
      const record = read(who);
      if (record.citizen !== city) return 'not a citizen';
      if (!title) delete record.custom;
      else record.custom = { title, term: cityState(city).term };
      write(who, record);
      who.showAfresh();
      if (title) who.tellCliloc(1155605, undefined, { args: `${title}\t${cityOf(city)!.name}` }); // Thou hath been bestowed the title ~1_TITLE~!
      by?.tell(
        title
          ? `${who.name} is now ${title} of ${cityOf(city)!.name}.`
          : `${who.name}'s city title is taken away.`,
      );
      shard.emit('title', { ...engine.describe(who), city, title: title || null, governor: true });
      return undefined;
    }

    async function askAnnouncement(by: Being, city: CityKey): Promise<void> {
      if (!isGovernor(by, city)) return;
      const text = await ask(by, questionOf('announcement', STONE_WINDOW));
      if (text !== undefined && isGovernor(by, city)) announce(city, text, by);
    }
    async function askNews(by: Being, city: CityKey, part: 'headline' | 'body'): Promise<void> {
      if (!isGovernor(by, city)) return;
      const text = await ask(by, questionOf(part, STONE_WINDOW));
      if (text === undefined || !isGovernor(by, city)) return;
      setNews(city, part, text, by);
    }
    function setNews(city: CityKey, part: 'headline' | 'body', text: string, by?: Being): void {
      const state = cityState(city);
      const news = { ...state.news, at: now(), ...(by ? { by: by.name } : {}) };
      if (text.trim()) news[part] = text.trim().slice(0, part === 'headline' ? 80 : 600);
      else {
        delete news[part];
        if (part === 'headline') delete news.body;
      }
      saveCity(city, { ...state, news });
      by?.tell(
        `${cityOf(city)!.name} message board ${part} ${text.trim() ? 'changed' : 'removed'}!`,
      );
    }

    // ---- ballot boxes and donations -----------------------------------------------------------------------

    async function placeBallotBox(by: Being, city: CityKey): Promise<void> {
      if (!isGovernor(by, city)) return;
      const state = cityState(city);
      const boxes = (state.boxes ?? []).filter((serial) => shard.thing(serial));
      if (boxes.length >= NUMBERS.ballotBoxes)
        return by.tell('You have reached the maximum amount of ballot boxes in your city.');
      const picked = await by.pick('Where would you like to place a ballot box?');
      const spot = picked?.spot;
      if (!spot) return;
      const at = {
        map: by.map,
        x: spot.x,
        y: spot.y,
        z: spot.z ?? engine.standableZ({ map: by.map, ...spot }) ?? by.z,
      };
      if (cityAt(at)?.key !== city)
        return by.tell(
          `You can only place a ballot box within the ${cityOf(city)!.name} city limits!`,
        );
      if (by.distanceTo(at) > 3) return by.tellCliloc(500251); // That location is too far away.
      const box = shard.create('ballot box', at);
      if (!box) return by.tell('You cannot place a ballot box there!');
      box.setFixed(true);
      box.set('cityBallot', city);
      saveCity(city, { ...cityState(city), boxes: [...boxes, box.serial] });
      by.tell(`${boxes.length + 1} of ${NUMBERS.ballotBoxes} ballot boxes placed.`);
    }
    const ownsBallotBox = (box: Thing, by: Being): boolean => {
      const city = cityOf(box.data['cityBallot'] as string | undefined)?.key;
      return city !== undefined && isGovernor(by, city);
    };
    const ballotBoxes = (city: CityKey): Thing[] =>
      (cityState(city).boxes ?? []).flatMap((serial) => {
        const box = shard.thing(serial);
        return box ? [box] : [];
      });
    function showInventory(by: Being, city: CityKey): void {
      live<number, InventoryPress>(by, {
        state: 0,
        draw: (page) => {
          if (!isGovernor(by, city)) return undefined;
          return inventoryWindow(
            {
              city: cityOf(city)!.name,
              boxes: ballotBoxes(city).map((one) => ({
                serial: one.serial,
                x: one.spot?.x ?? 0,
                y: one.spot?.y ?? 0,
              })),
              donations: coffer(city)?.contents().length ?? 0,
            },
            page,
          );
        },
        answer: ({ pressed }) => {
          if (pressed === 'donations') {
            if (coffer(city)) takeDonation(by, city);
            return undefined;
          }
          if ('page' in pressed) return pressed.page;
          const one = ballotBoxes(city).find((box) => box.serial === pressed.remove);
          if (!one) return undefined;
          stoneConfirm('remove').showThen(by, (sure) => {
            if (sure?.pressed !== true || !isGovernor(by, city)) return;
            one.remove();
            saveCity(city, {
              ...cityState(city),
              boxes: (cityState(city).boxes ?? []).filter((s) => s !== one.serial),
            });
            by.tell('Ballot box deleted.');
            showInventory(by, city);
          });
          return undefined;
        },
      });
    }
    function takeDonation(by: Being, city: CityKey): void {
      live<number, DonationsPress>(by, {
        state: 0,
        draw: (page) =>
          donationsWindow(
            {
              given: (coffer(city)?.contents() ?? []).map((one) => ({
                serial: one.serial,
                graphic: one.graphic,
                hue: one.hue,
                amount: one.amount,
                // The thing's own name, or the client's words for its graphic, by number.
                name: /^\d+$/.test(one.clientName)
                  ? { cliloc: Number(one.clientName) }
                  : one.clientName,
              })),
            },
            page,
          ),
        answer: ({ pressed }, page) => {
          if ('page' in pressed) return pressed.page;
          const box = coffer(city);
          const one = box?.contents().find((thing) => thing.serial === pressed.take);
          if (!one || !one.exists || !isGovernor(by, city) || !by.pack) return undefined;
          if (!one.putIn(by.pack)) return void by.tellCliloc(500720); // You don't have enough room in your backpack!
          return page;
        },
      });
    }

    // ---- the bulletin board --------------------------------------------------------------------------------

    function useBoard(board: Thing, by: Being): void {
      const city = cityOfThing(board);
      if (!city || !hs()) return;
      if (!isCitizen(by, city)) return by.tellCliloc(1154275); // Only Citizens of this City may use this.
      if (!board.spot || by.distanceTo({ ...board.spot, map: board.map ?? by.map }) > 3)
        return by.tellCliloc(1019045);
      showBoard(by, city);
    }
    function boardView(by: Being, city: CityKey): BoardView {
      const state = cityState(city);
      const posts = state.posts ?? [];
      const gov = isGovernor(by, city);
      const first = posts.length - Math.min(8, posts.length);
      return {
        city: cityOf(city)!.name,
        ...(state.news
          ? {
              news: {
                by: state.news.by ?? 'somebody',
                date: dateOf(state.news.at),
                headline: state.news.headline ?? '',
                body: state.news.body ?? '',
              },
            }
          : {}),
        posts: posts.slice(-8).map((one, i) => ({
          at: first + i,
          name: one.name,
          date: dateOf(one.at),
          text: one.text,
          mayDelete: gov || one.serial === by.serial,
        })),
      };
    }
    function showBoard(by: Being, city: CityKey): void {
      const c = cityOf(city)!;
      boardWindow(boardView(by, city)).showThen(by, async (answer) => {
        const pressed = answer?.pressed;
        if (typeof pressed === 'object') {
          const now2 = cityState(city);
          const list = [...(now2.posts ?? [])];
          const one = list[pressed.delete];
          if (one && (isGovernor(by, city) || one.serial === by.serial))
            list.splice(pressed.delete, 1);
          saveCity(city, { ...now2, posts: list });
          return showBoard(by, city);
        }
        if (pressed !== 'post') return;
        by.tellCliloc(1062397); // Please enter your message:
        const text = (await ask(by, questionOf('post', BOARD_WINDOW, c.name)))?.trim();
        if (!text || !isCitizen(by, city)) return;
        const now2 = cityState(city);
        saveCity(city, {
          ...now2,
          posts: [
            ...(now2.posts ?? []),
            { serial: by.serial, name: by.name, text: text.slice(0, 255), at: now() },
          ].slice(-50),
        });
        showBoard(by, city);
      });
    }

    // ---- trade deals -------------------------------------------------------------------------------------

    function chooseDeal(by: Being, city: CityKey): void {
      if (!isGovernor(by, city)) return;
      const state = cityState(city);
      dealWindow({
        treasury: state.treasury,
        ...(state.deal ? { now: state.deal.deal } : {}),
      }).showThen(by, (answer) => {
        const deal = answer?.pressed;
        if (!deal || !isGovernor(by, city)) return;
        const problem = openDeal(city, deal === 'none' ? undefined : deal, by);
        if (problem) by.tell(problem);
      });
    }
    /** A governor's deal made (or ended): what stands in the way, or nothing. */
    function openDeal(
      city: CityKey,
      deal: TradeDealKey | undefined,
      by?: Being,
      staff = false,
    ): string | undefined {
      const state = cityState(city);
      if (deal !== undefined && !dealOf(deal)) return 'There is no such trade deal.';
      if (deal === state.deal?.deal) return 'That trade deal is in place already.';
      if (!staff && state.deal && state.deal.since + NUMBERS.dealWaitDays * DAY > now())
        return 'The trade deal may be changed only once a week.';
      if (deal !== undefined && !staff && state.treasury < NUMBERS.dealCost)
        return `The City Treasury has not the ${thousands(NUMBERS.dealCost)} a trade deal costs.`;
      const next: CityState = {
        ...state,
        treasury: deal !== undefined && !staff ? state.treasury - NUMBERS.dealCost : state.treasury,
      };
      if (deal === undefined) delete next.deal;
      else next.deal = { deal, since: now() };
      saveCity(city, next);
      // Whoever used the old deal no longer does.
      for (const who of shard.players()) if (read(who).deal?.city === city) endDeal(who, true);
      shard.emit('trade-deal', {
        city,
        deal: deal ?? null,
        ...(by ? { by: by.serial, name: by.name } : {}),
      });
      return undefined;
    }
    function useDeal(who: Being, city: CityKey): void {
      const state = cityState(city);
      const record = read(who);
      if (!state.deal) return heraldSay(city, 1154064, undefined, who); // The City doth nay currently have a Trade Deal in place...
      if (record.deal && dealValid(record) !== undefined)
        return heraldSay(city, 1154063, undefined, who); // Thou hath already claimed the benefit of the Trade Deal today!
      if (!atLeast(who, city, 'Respected')) return heraldSay(city, 1154062, undefined, who); // ...thou must be at least Respected within the City...
      record.deal = {
        city,
        deal: state.deal.deal,
        since: state.deal.since,
        until: now() + NUMBERS.dealHours * HOUR,
      };
      write(who, record);
      applyDeal(who);
      who.tellCliloc(1154075); // You gain the benefit of your City's Trade Deal!
    }
    /** The deal someone is using, if it still stands: their city's, the same one made, within its hours. */
    function dealValid(record: PlayerLoyalty): TradeDealKey | undefined {
      const d = record.deal;
      if (!d || d.until <= now() || record.citizen !== d.city) return undefined;
      const state = cityState(d.city);
      return state.deal?.deal === d.deal && state.deal.since === d.since ? d.deal : undefined;
    }
    function applyDeal(who: Being): void {
      const record = read(who);
      const key = dealValid(record);
      const deal = dealOf(key);
      if (!deal) {
        if (record.deal) endDeal(who, true);
        return;
      }
      const gives = deal.gives as Record<string, number>;
      const laid: Record<string, number> = {};
      for (const [k, v] of Object.entries(gives))
        if (k !== 'resists' && k !== 'bandages') laid[k] = v;
      who.data['laid trade deal'] = laid;
      who.setResistMod(
        'trade deal',
        gives['resists'] ? { physical: 1, fire: 1, cold: 1, poison: 1, energy: 1 } : undefined,
      );
      use<{ refresh(who: Being): void }>('item-properties')?.refresh(who);
      // The client's City Trade Deal icon while they enjoy it, with no count: the deal's kind, by the client's words.
      use<BuffIcons>('buff-icons')?.show(who, 'city trade deal', { args: [`#${deal.about}`] });
    }
    function endDeal(who: Being, tell: boolean): void {
      const record = read(who);
      const had = record.deal !== undefined;
      delete record.deal;
      write(who, record);
      delete who.data['laid trade deal'];
      who.setResistMod('trade deal', undefined);
      use<{ refresh(who: Being): void }>('item-properties')?.refresh(who);
      const icons = use<BuffIcons>('buff-icons');
      if (icons) icons.hide(who, 'city trade deal');
      else hideBuffs(who, 'city trade deal');
      if (had && tell && who.connected) who.tellCliloc(1154074); // The benefit from your City's Trade Deal has expired! Visit the City Stone to reclaim it.
    }
    every(30, () => {
      for (const who of shard.players()) {
        const record = read(who);
        if (record.deal && dealValid(record) === undefined) endDeal(who, true);
      }
    });
    function bandageBonus(healer: Being): number {
      return dealValid(read(healer)) === 'guild of healers' ? 5 : 0;
    }

    // ---- elections ---------------------------------------------------------------------------------------

    const election = (city: CityKey): Election | undefined =>
      store.get<Election>(`election:${city}`);
    const saveElection = (city: CityKey, e: Election | undefined): void =>
      e ? store.set(`election:${city}`, e) : store.delete(`election:${city}`);
    const months = (): number[] =>
      String(mine.electionMonths)
        .split(/[^0-9]+/)
        .map(Number)
        .filter((m) => m >= 1 && m <= 12);
    /** When the elections begin, by the shard's clock: midnight of the first of each month staff list. */
    const electionRule = () => {
      const list = months();
      return list.length > 0 ? { every: 'month' as const, day: 1, months: list } : undefined;
    };
    /** When the next scheduled election begins, after a moment. */
    function nextElection(from: number): number | undefined {
      const rule = electionRule();
      const at = rule ? nextOf(rule, from / 1000, zone()) : undefined;
      return at === undefined ? undefined : at * 1000;
    }
    /**
     * The election month a moment is in, if its elections may begin then: a
     * month staff list, within its days of nominations. Its key ("2014-06")
     * and its first day's start, by the shard's clock.
     */
    function electionMonthAt(t: number): { month: string; from: number } | undefined {
      const p = partsOf(t / 1000, zone());
      if (!months().includes(p.month) || p.day > NUMBERS.nominationDays) return undefined;
      return {
        month: `${p.year}-${String(p.month).padStart(2, '0')}`,
        from: momentOf(zone(), p.year, p.month, 1) * 1000,
      };
    }
    /** Begins the month's election in each city that has none and has not had this month's. */
    function beginDue(t: number): void {
      const due = electionMonthAt(t);
      if (!due) return;
      for (const city of CITY_KEYS)
        if (!election(city) && store.get<string>(`lastElection:${city}`) !== due.month)
          startElection(city, due.from, due.month);
    }
    function startElection(city: CityKey, at: number, month: string): void {
      saveElection(city, {
        stage: 'nominating',
        startedAt: at,
        nominationsEnd: at + NUMBERS.nominationDays * DAY,
        votingEnd: at + (NUMBERS.nominationDays + NUMBERS.votingDays) * DAY,
        month,
        candidates: [],
      });
      store.set(`lastElection:${city}`, month);
      shard.emit('election', { city, stage: 'nominating', month });
    }
    const accountOf = (who: Being): string => who.account ?? `#${who.serial}`;
    const young = (who: Being): boolean =>
      use<{ isYoung(who: Being): boolean }>('young')?.isYoung(who) === true;
    /** Whether someone is held to Endless Journey's free account's limits, which have no elections. */
    const endless = (who: Being): boolean =>
      use<EndlessAccounts>('endless-accounts')?.isEndless(who) === true;
    function nominate(who: Being, city: CityKey): string | undefined {
      const e = election(city);
      if (!e || e.stage !== 'nominating') return 'not nominating';
      if (endless(who)) return refuse(who, 1158189, 'endless'); // Endless Journey accounts cannot use this feature.
      const record = read(who);
      if (young(who))
        return refuseText(who, 'Young players cannot be nominated for the ballot!', 'young');
      if (record.citizen !== city) return refuse(who, 1153890, 'citizen'); // You must be a citizen of this City to nominate yourself for the ballot!
      if (!atLeast(who, city, 'Adored')) return refuse(who, 1153891, 'adored'); // You must at least be adored within the City to nominate yourself for the ballot.
      const account = accountOf(who);
      const own = e.candidates.find((one) => one.account === account);
      if (own) return refuse(who, own.endorsements.length > 0 ? 1153917 : 1153889, 'account'); // ...currently endorsed for Candidacy / ...already been nominated
      if (e.candidates.some((one) => one.endorsements.some((en) => en.account === account)))
        return refuse(who, 1153892, 'endorsed'); // A character from this account has already endorsed a nominee!
      const s = standingIn(record, city);
      e.candidates.push({
        serial: who.serial,
        name: who.name,
        account,
        at: now(),
        love: s.love,
        hate: s.hate,
        endorsements: [],
        votes: [],
      });
      saveElection(city, e);
      who.tellCliloc(1153905, who); // *You etch your name into the stone*
      who.tellCliloc(1154087); // You have 24 hours to get your nomination endorsed...
      shard.emit('nominated', { ...engine.describe(who), city });
      return undefined;
    }
    async function endorse(
      who: Being,
      city: CityKey,
      nominee: number,
      sure = false,
    ): Promise<string | undefined> {
      const e = election(city);
      if (!e || e.stage !== 'nominating') return 'not nominating';
      if (endless(who)) return refuse(who, 1158189, 'endless');
      if (young(who)) return refuseText(who, 'Young players cannot endorse a nominee!', 'young');
      if (!isCitizen(who, city) || who.isStaff) {
        if (citizenOf(who) !== city) return refuse(who, 1153893, 'citizen'); // You must be a citizen of this City to endorse a nominee for the ballot!
      }
      const account = accountOf(who);
      if (e.candidates.some((one) => one.endorsements.some((en) => en.account === account)))
        return refuse(who, 1153892, 'endorsed');
      if (e.candidates.some((one) => one.account === account))
        return refuse(who, 1153912, 'nominated'); // ...currently nominated for candidacy and cannot offer an endorsement.
      if (!e.candidates.some((one) => one.serial === nominee)) return 'no nominee';
      if (!sure) {
        const answer = await stoneConfirm('endorse').show(who);
        if (answer?.pressed !== true) return 'declined';
        return endorse(who, city, nominee, true);
      }
      const again = election(city);
      const one = again?.candidates.find((c) => c.serial === nominee);
      if (!again || !one) return 'no nominee';
      one.endorsements.push({ serial: who.serial, account });
      saveElection(city, again);
      who.tellCliloc(1153913, who); // *You etch your endorsement for the nominee into the stone*
      shard.emit('endorsed', { ...engine.describe(who), city, nominee });
      return undefined;
    }
    async function vote(
      who: Being,
      city: CityKey,
      candidate: number,
      sure = false,
    ): Promise<string | undefined> {
      const e = election(city);
      if (!e || e.stage !== 'voting') return refuse(who, 1153919, 'not voting'); // The stone is not currently accepting votes.
      if (endless(who)) return refuse(who, 1158189, 'endless');
      if (young(who))
        return refuseText(who, 'Young players cannot vote in a city election!', 'young');
      if (citizenOf(who) !== city) return refuse(who, 1153894, 'citizen'); // You must be a citizen of this City to vote!
      if (!atLeast(who, city, 'Respected')) return refuse(who, 1154579, 'respected'); // You must be at least respected within the city to vote.
      const account = accountOf(who);
      if (e.candidates.some((one) => one.votes.some((v) => v.account === account)))
        return refuse(who, 1153922, 'voted'); // This account has already cast a vote in this election.
      if (!e.candidates.some((one) => one.serial === candidate && one.endorsements.length > 0))
        return 'no candidate';
      if (!sure) {
        const answer = await stoneConfirm('vote').show(who);
        if (answer?.pressed !== true) return 'declined';
        return vote(who, city, candidate, true);
      }
      const again = election(city);
      const one = again?.candidates.find((c) => c.serial === candidate);
      if (!again || !one) return 'no candidate';
      one.votes.push({ serial: who.serial, account });
      saveElection(city, again);
      who.tellCliloc(1153923, who); // *You etch your vote into the stone*
      shard.emit('voted', { ...engine.describe(who), city, candidate });
      return undefined;
    }
    async function withdraw(who: Being, city: CityKey): Promise<void> {
      const e = election(city);
      if (!e?.candidates.some((one) => one.serial === who.serial)) return who.tellCliloc(1153924); // You are not currently on any ballot to withdraw from.
      const answer = await stoneConfirm('withdraw').show(who);
      if (answer?.pressed !== true) return;
      const again = election(city);
      if (!again) return;
      saveElection(city, {
        ...again,
        candidates: again.candidates.filter((one) => one.serial !== who.serial),
      });
      who.tellCliloc(1153911, who); // *You smudge your name off the stone*
    }
    /** The ballot, best first: the most votes, then the most love at nomination, then the least hate; ties after that the King's choice, by lot. */
    function ranked(candidates: readonly Ballot[]): Ballot[] {
      const lots = new Map(candidates.map((one) => [one.serial, Math.random()]));
      return [...candidates].sort(
        (a, b) =>
          b.votes.length - a.votes.length ||
          b.love - a.love ||
          a.hate - b.hate ||
          lots.get(a.serial)! - lots.get(b.serial)!,
      );
    }
    function toVoting(city: CityKey): void {
      const e = election(city);
      if (!e) return;
      saveElection(city, {
        ...e,
        stage: 'voting',
        nominationsEnd: Math.min(e.nominationsEnd, now()),
        candidates: e.candidates.filter((one) => one.endorsements.length > 0),
      });
      shard.emit('election', { city, stage: 'voting', month: e.month });
    }
    function endElection(city: CityKey): void {
      const e = election(city);
      if (!e) return;
      saveElection(city, undefined);
      const ballot = ranked(e.candidates.filter((one) => one.endorsements.length > 0));
      const state = cityState(city);
      const winner = ballot[0];
      shard.emit('election', {
        city,
        stage: 'ended',
        month: e.month,
        winner: winner?.serial ?? null,
        name: winner?.name ?? null,
      });
      if (!winner) return;
      // The term ends: the governor leaves office, and the titles they gave go with it.
      const old = state.governor ? shard.being(state.governor.serial) : undefined;
      if (old) old.tellCliloc(1154071); // King Blackthorn thanks you for your service. You have been removed from the Office of the Governor.
      const next: CityState = {
        ...state,
        term: state.term + 1,
        elect: {
          serial: winner.serial,
          name: winner.name,
          until: now() + NUMBERS.acceptDays * DAY,
        },
        ballot: ballot.slice(1).map((one) => ({ serial: one.serial, name: one.name })),
      };
      delete next.governor;
      delete next.pending;
      saveCity(city, next);
      if (state.governor)
        shard.emit('governor', { city, governor: null, was: state.governor.serial, why: 'term' });
      shard.emit('governor', { city, elect: winner.serial, name: winner.name });
    }
    /** The governor-elect passed over: the King chooses the next of the ballot, or the seat waits for him. */
    function passOver(city: CityKey): void {
      const state = cityState(city);
      const [nextOne, ...rest] = state.ballot ?? [];
      const next: CityState = { ...state, ballot: rest };
      if (nextOne)
        next.elect = {
          serial: nextOne.serial,
          name: nextOne.name,
          until: now() + NUMBERS.acceptDays * DAY,
        };
      else {
        delete next.elect;
        next.pending = true;
      }
      saveCity(city, next);
      shard.emit('governor', {
        city,
        elect: nextOne?.serial ?? null,
        ...(nextOne ? { name: nextOne.name } : { pending: true }),
      });
    }
    function offerOffice(who: Being, city: CityKey): void {
      officeOffer(cityOf(city)!.name).showThen(who, (answer) => {
        const state = cityState(city);
        if (state.elect?.serial !== who.serial) return;
        if (answer?.pressed === true) takeOffice(city, who);
        else if (answer?.pressed === false) passOver(city);
      });
    }
    function takeOffice(
      city: CityKey,
      who: Being | { serial: number; name: string },
      staff = false,
    ): void {
      const state = cityState(city);
      const next: CityState = { ...state, governor: { serial: who.serial, name: who.name } };
      if (staff && state.governor?.serial !== who.serial) next.term = state.term + 1;
      delete next.elect;
      delete next.pending;
      delete next.ballot;
      saveCity(city, next);
      heraldSay(city, 1154070, who.name); // Hear Ye! Hear Ye! ~1_NAME~ hath accepted the Office of Governor!...
      shard.emit('governor', {
        city,
        governor: who.serial,
        name: who.name,
        ...(staff ? { why: 'staff' } : {}),
      });
    }
    function leaveOffice(city: CityKey, why: string): void {
      const state = cityState(city);
      if (!state.governor) return;
      const was = state.governor.serial;
      shard.being(was)?.tellCliloc(1154071);
      const next: CityState = { ...state, term: state.term + 1, pending: true };
      delete next.governor;
      saveCity(city, next);
      shard.emit('governor', { city, governor: null, was, why });
    }

    // The elections begin as the first of an election month comes by the shard's clock; if the server was
    // down over it, as it comes back, within the week of nominations and not after. Staff doing it now on the
    // panel open nominations in every city that has no election, as each city's "start" does.
    declareJob({
      name: 'city elections',
      title: "The loyalty cities' elections begin",
      rule: electionRule,
      catchUp: 'once',
      within: (NUMBERS.nominationDays * DAY) / 1000,
      when: () => hs() && electionMonthAt(now()) !== undefined,
      // A month made an election month by staff within its week of nominations still begins.
      waits: true,
      run: ({ byStaff }) => {
        if (!byStaff) return beginDue(now());
        for (const city of CITY_KEYS) if (!election(city)) startElection(city, now(), 'staff');
      },
      file: import.meta.url,
    });

    // Each minute: an election moved on, and one begun that the job could not see (without the calendar,
    // before the job was first named, the era or the months changed within the week of nominations).
    function electionTick(): void {
      if (!hs()) return;
      const t = now();
      beginDue(t);
      for (const city of CITY_KEYS) {
        const e = election(city);
        if (e?.stage === 'nominating') {
          const kept = e.candidates.filter(
            (one) => one.endorsements.length > 0 || one.at + NUMBERS.endorseHours * HOUR > t,
          );
          if (kept.length !== e.candidates.length) saveElection(city, { ...e, candidates: kept });
          if (t >= e.nominationsEnd) toVoting(city);
        } else if (e && t >= e.votingEnd) endElection(city);
        const state = cityState(city);
        if (state.elect && state.elect.until <= t) passOver(city);
      }
    }
    every(60, electionTick);

    /** Staff move an election on: begin one now, close nominations, end it, or call it off. */
    function runElection(city: CityKey, stage: 'start' | 'voting' | 'end' | 'cancel'): string {
      const e = election(city);
      if (stage === 'start') {
        if (e) return `${cityOf(city)!.name} has an election already.`;
        startElection(city, now(), 'staff');
        return `${cityOf(city)!.name}'s nominations are open for a week.`;
      }
      if (!e) return `${cityOf(city)!.name} has no election.`;
      if (stage === 'cancel') {
        saveElection(city, undefined);
        shard.emit('election', { city, stage: 'cancelled', month: e.month });
        return `${cityOf(city)!.name}'s election is called off.`;
      }
      if (stage === 'voting') {
        if (e.stage !== 'nominating') return `${cityOf(city)!.name}'s election is voting already.`;
        toVoting(city);
        saveElection(city, { ...election(city)!, votingEnd: now() + NUMBERS.votingDays * DAY });
        return `${cityOf(city)!.name}'s nominations are closed: a week of voting.`;
      }
      endElection(city);
      return `${cityOf(city)!.name}'s election is ended.`;
    }

    // ---- menus, tooltips, the panel -------------------------------------------------------------------

    function menu(viewer: Being, target: Being) {
      if (!hs() || viewer.dead || target.isPlayer) return [];
      if (bare(target.kind) === 'guardcaptain') return captainMenu(viewer, target);
      // From Time of Legends a herald takes a donation from the bank (Publish 90: "City Heralds now take donations from your account balance").
      if (bare(target.kind) === 'cityherald' && engine.era.atLeast('tol') && viewer.isPlayer)
        return [{ cliloc: 1156237, range: 5, run: () => donateFromBank(viewer, target) }]; // Donate Gold
      return [];
    }
    /** "Donate Gold": so much typed, from the bank to the herald's city's treasury, winning love as gold given him does. */
    function donateFromBank(who: Being, herald: Being): void {
      const city = cityOfPerson(herald, (c) => c.herald).key;
      who.tellCliloc(1155865); // Enter amount to deposit:
      who.promptThen((text) => {
        const amount = Number((text ?? '').trim().replaceAll(',', ''));
        if (!Number.isSafeInteger(amount) || amount <= 0 || !payFromBank(who, amount))
          return who.tellCliloc(1155867); // The amount entered is invalid. Verify that there are sufficient funds to complete this transaction.
        who.tellCliloc(1155856, undefined, { args: amount.toLocaleString('en-US') }); // ~1_AMOUNT~ gold has been removed from your bank box.
        addToTreasury(city, amount, who);
        awardLove(who, city, amount / NUMBERS.goldPerLove);
        heraldSay(city, 1152926, undefined, who); // The City thanks you for your generosity!
      });
    }
    function thingMenu(viewer: Being, thing: Thing) {
      if (!hs() || viewer.dead) return [];
      if (thing.kind === 'city stone') return stoneMenu(viewer, thing);
      return [];
    }
    function beingTooltip(who: Being): readonly TooltipLine[] {
      // A trade order's ambusher says so (city-trades.ts; Publish 86).
      if (hs() && !who.isPlayer && who.data['ambusher'] === true) return [{ cliloc: 1155480 }]; // Ambusher
      if (!hs() || !who.isPlayer) return [];
      const record = loyaltyOf(who.saved);
      const title = customTitle(record);
      return title && record.citizen
        ? [{ cliloc: 1154017, args: `${title}\t${cityOf(record.citizen)!.name}` }]
        : []; // ~1_TITLE~ of ~2_CITY~
    }

    function citizensOf(city: CityKey): number {
      let n = 0;
      for (const who of shard.players()) if (loyaltyOf(who.saved).citizen === city) n++;
      return Math.max(n, store.get<number[]>(`citizens:${city}`)?.length ?? 0);
    }
    // Who is a citizen, kept for counting those not in the game.
    on('city-loyalty.citizen', (data) => {
      const city = data['city'] as CityKey;
      const serial = Number(data['serial']);
      const list = new Set(store.get<number[]>(`citizens:${city}`) ?? []);
      if (data['declared'] === true) list.add(serial);
      else list.delete(serial);
      store.set(`citizens:${city}`, [...list]);
    });

    function status() {
      return {
        era: hs(),
        facet: facet(),
        placed: placed(),
        electionMonths: months(),
        nextElection: nextElection(now()) ?? null,
        cities: CITIES.map((c) => {
          const state = cityState(c.key);
          const e = election(c.key);
          const p = store.get<Placed>(`placed:${c.key}`);
          return {
            key: c.key,
            name: c.name,
            stone: p?.stone ?? null,
            things: {
              stone: p?.stone ?? null,
              board: p?.board ?? null,
              box: p?.box ?? null,
              crate: p?.crate ?? null,
              post: p?.post ?? null,
            },
            governor: state.governor ?? null,
            elect: state.elect ?? null,
            pending: state.pending === true,
            term: state.term,
            treasury: state.treasury,
            deal: state.deal ? { deal: state.deal.deal, since: state.deal.since } : null,
            trades: state.trades,
            citizens: citizensOf(c.key),
            announcement:
              state.announcement && state.announcement.until > now()
                ? state.announcement.text
                : null,
            news: state.news?.headline ?? null,
            ballotBoxes: (state.boxes ?? []).filter((s) => shard.thing(s)).length,
            election: e
              ? {
                  stage: e.stage,
                  month: e.month,
                  nominationsEnd: e.nominationsEnd,
                  votingEnd: e.votingEnd,
                  candidates: e.candidates.map((one) => ({
                    serial: one.serial,
                    name: one.name,
                    endorsements: one.endorsements.length,
                    votes: one.votes.length,
                    love: one.love,
                    hate: one.hate,
                  })),
                }
              : null,
          };
        }),
      };
    }
    /** What is kept of a character, for the panel: each city's numbers and rating, citizenship and titles. */
    function of(saved: Readonly<Record<string, unknown>>) {
      const record = settled(loyaltyOf(saved), now());
      return {
        citizen: record.citizen ?? null,
        titles: record.titles ?? [],
        customTitle: customTitle(record) ?? null,
        mayDeclareAt: record.waitUntil && record.waitUntil > now() ? record.waitUntil : null,
        deal: dealValid(record) ?? null,
        cities: CITIES.map((c) => {
          const s = standingIn(record, c.key);
          return { city: c.key, name: c.name, ...s, rating: ratingOf(s) };
        }),
      };
    }
    /** Staff: a character's numbers in a city, for one not in the game, as their saved value becomes. */
    function withStanding(
      saved: Readonly<Record<string, unknown>>,
      city: CityKey,
      to: Partial<Standing>,
    ): PlayerLoyalty {
      const record = settled(loyaltyOf(saved), now());
      const s = { ...standingIn(record, city), ...to };
      for (const k of ['love', 'hate', 'neutrality'] as const) s[k] = Math.max(0, Math.floor(s[k]));
      return { ...record, cities: { ...record.cities, [city]: s } };
    }
    function setGovernor(city: CityKey, serial: number | null): string {
      if (serial === null) {
        if (!cityState(city).governor) return `${cityOf(city)!.name} has no governor.`;
        leaveOffice(city, 'staff');
        return `${cityOf(city)!.name} has no governor now; the seat waits for the King.`;
      }
      const name =
        engine.character(serial)?.name ?? shard.being(serial)?.name ?? shard.nameOf(serial);
      if (!name) return 'No such character.';
      takeOffice(city, { serial, name }, true);
      return `${name} is governor of ${cityOf(city)!.name}.`;
    }
    function setTreasury(city: CityKey, gold: number): void {
      const state = cityState(city);
      saveCity(city, { ...state, treasury: Math.max(0, Math.floor(gold)) });
      shard.emit('treasury', {
        city,
        gold: Math.floor(gold) - state.treasury,
        treasury: Math.max(0, Math.floor(gold)),
        why: 'staff',
      });
    }

    provide('city-loyalty', {
      cityAt,
      standing,
      rating,
      citizenOf,
      awardLove,
      awardHate,
      addToTreasury,
      treasuryOf: (city: CityKey) => cityState(city).treasury,
      spendFromTreasury,
      countTrade,
      heraldSay,
      ministerSpot,
      bandageBonus,
      ownsBallotBox,
      governorOf: (city: CityKey) => cityState(city).governor?.serial,
      // The game's own.
      showLoyalty,
      useStone,
      stoneTooltip,
      useBoard,
      takeRope,
      useRope,
      useBannerDeed,
      chopped,
      heraldThink,
      captainThink,
      raiderThink,
      menu,
      thingMenu,
      beingTooltip,
      declare,
      renounce,
      buyTitle,
      nominate,
      endorse,
      vote,
      useDeal,
      setCustomTitle,
      announce,
      setNews,
      // Staff's.
      place,
      unplace,
      status,
      of,
      withStanding,
      setStanding,
      setGovernor,
      setTreasury,
      openDeal: (city: CityKey, deal: TradeDealKey | undefined) =>
        openDeal(city, deal, undefined, true),
      runElection,
      electionTick,
    } satisfies CityLoyalty & Record<string, unknown>);
  },
  {
    since: 'hs',
    about:
      "City Loyalty, from High Seas on (Publishes 74 to 86): each loyalty city's love, hate and neutrality for each character and the ratings they give, citizenship and its titles, the city stones, heralds, guard captains, banners and bulletin boards, the treasuries, the governors, their elections, titles and trade deals.",
  },
);
