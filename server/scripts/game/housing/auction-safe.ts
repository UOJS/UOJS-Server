import {
  item,
  system,
  type Being,
  type Spot,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import {
  Sheet,
  accessWindow,
  confirmSheet,
  confirmThen,
  live,
  previews,
  sample,
  windowKind,
  type Choice,
  type ConfirmOptions,
} from '../_ui/index.ts';
import type { Addons } from './addons.ts';
import type { Houses } from './houses.ts';
import type { Maps } from '../items/maps.ts';
import type { NewMagincia } from '../features/new-magincia/index.ts';
import { bankBalance, payFromBank } from '../economy/_bank.ts';
import type { EndlessAccounts } from '../social/endless-accounts.ts';

/**
 * Time of Legends' auction safe (Publish 91, 17 November 2015).
 *
 * - A veteran's reward of the first year (game/features/veteran-rewards/index.ts), claimed as
 *   three deeds. A deed is placed as an add-on in a public house its user
 *   owns or co-owns (1156437 in a private one); its owner and co-owners may
 *   set who may bid ("Set Access": anyone at first).
 * - The house's owner sets up an auction at it: an item from the pack, put
 *   on show on the safe (not gold or a check, not a container but a quiver,
 *   nor a thing of 400 stones or more, nor one a vendor would not sell: a
 *   blessed or quest item); a starting bid and a length (an hour, three,
 *   five or seven days), which cannot be changed once it has begun; a
 *   description of up to 140 characters, which can be changed at any time;
 *   and a Buy Now price if they like. An auction with no bids may be
 *   stopped, and its item comes back to the pack.
 * - A bid is the most the bidder will pay, in platinum and gold, taken from
 *   their bank (the account's gold first) when it is placed. One above the
 *   winning bid's most becomes the winning bid, and the current bid is the
 *   old winning bid's most and one; the bid it beats is given back, and its
 *   bidder told by in-game mail. The winning bidder may raise their most.
 *   Each who bids is given a map to the safe (1156478), which takes them
 *   there for 1,000 gold, and back for nothing within thirty minutes.
 * - Buy Now ends the auction at the Buy Now price, its item to the buyer at
 *   once; the seller is paid all but a fee of 5%, and the winning bid there
 *   was is given back.
 * - When it ends, the seller's account is paid the current bid at once and
 *   both are told by mail; the winner has three days to claim the item from
 *   the safe, and is given back what their most was over the price as they
 *   do. Not claimed by then, it reverts to the seller, on show at the safe,
 *   and the winner is given back that change still. An auction with no bids
 *   ends with its item still on show.
 * - The house coming down gives the winning bid back (or, after the auction
 *   has ended, the item to the winner's bank box with their change), and
 *   the item otherwise to the seller's bank box.
 * - The safe will not be chopped while an item is on show or an auction is
 *   running (1156452).
 *
 * What is ours: the seller is paid the price, not the winner's most (which
 * paid the seller more than the winner gave); the bid a Buy Now beats is
 * given back; the house coming down after an auction has ended gives the
 * winner their item, not their money as well as the seller's; and the map's
 * name says the item before the house, as its words have them.
 *
 * From Endless Journey an Endless Journey account has no auction safe
 * (Publish 99; game/social/endless-accounts.ts): it places none, and neither opens nor
 * bids at a house's (1158189); the public safes below are every account's.
 *
 * From Endless Journey a safe may also stand in no house, kept by a system
 * of the game: the auction vaults of Britain Commons' auction gazebo, where
 * an unpaid account vault's contents are sold (game/features/account-vaults/index.ts). Anyone
 * may bid there, the auction has no seller, Buy Now or map, and its keeper
 * says what becomes of the prize when it is claimed, nobody bids, or its
 * winner never claims it ("...or it will be lost", 1158078).
 *
 * Offered as "auction-safe"; its events are `auction-safe.started`, `.bid`,
 * `.ended`, `.claimed` and `.returned`.
 */

const SAFE = 0x9c18;
const MAP = 0x14ec;
const DAY = 24 * 60 * 60 * 1000;
const CLAIM_DAYS = 3;
const TELEPORT_COST = 1000;
const RETURN_MINUTES = 30;
/** The fee on a Buy Now: a twentieth, kept from the seller. */
const BUY_NOW_FEE = 0.05;
const PLATINUM = 1_000_000_000;
const LENGTHS = [
  ['hour', 60, 1156455],
  ['three', 4320, 1156418],
  ['five', 7200, 1156419],
  ['seven', 10080, 1156420],
] as const;
const DEFAULT_MINUTES = 10080;

/** The gump colours (15-bit): blue, yellow, white, grey. */
const BLUE = 0x1ff,
  YELLOW = 0x6b45,
  WHITE = 0x7fff,
  GRAY = 0x4e73;
/** Its windows' kinds, claimed: once 0x7a10 to 0x7a14, which crafting's and Vice vs Virtue's windows have. */
const KIND = {
  owner: windowKind(0x7aa0, import.meta.url, "an auction safe's owner's window"),
  bid: windowKind(0x7aa1, import.meta.url, "an auction safe's bidding window"),
  info: windowKind(0x7aa2, import.meta.url, "an auction safe's Information"),
  history: windowKind(0x7aa3, import.meta.url, "an auction safe's history"),
  teleport: windowKind(0x7aa4, import.meta.url, 'a teleport to an auction safe'),
};
const ACCESS_WINDOW = windowKind(0x6f40, import.meta.url, "an auction safe's Set Access");

type Level = 'owner' | 'co-owner' | 'friend' | 'guild' | 'anyone';
/** The levels, in the client's words: Guild Members from Samurai Empire on. */
const LEVELS: readonly Choice<Level>[] = [
  ['owner', 1061277], // Owner Only
  ['co-owner', 1061278], // Co-Owners
  ['friend', 1061279], // Friends
  ['guild', 1063455], // Guild Members
  ['anyone', 1061626], // Anyone
];

/** An auction at a safe, kept in the safe's data. Sums are in whole gold; times in milliseconds since 1970. */
export interface Auction {
  item?: number;
  description: string;
  startBid: number;
  buyout: number;
  minutes: number;
  /** Who started it, and is paid. */
  seller?: number;
  startedAt?: number;
  endsAt?: number;
  /** While running: the winning bid's bidder and the most they gave, which is held. */
  highest?: { serial: number; most: number };
  /** The current bid. */
  current: number;
  history: { serial: number; name: string; bid: number; at: number }[];
  /** Once ended with a winner: who, what they paid, and until when they may claim it. */
  winner?: { serial: number; price: number; change: number; until: number };
  /** Set up from Endless Journey's Publish 107 on: found by the vendor search (game/economy/vendor-search.ts). */
  searchable?: boolean;
}

const fresh = (): Auction => ({
  description: '',
  startBid: 0,
  buyout: 0,
  minutes: DEFAULT_MINUTES,
  current: 0,
  history: [],
});

const counted = (n: number): string => n.toLocaleString('en-US');
const split = (n: number): { platinum: number; gold: number } => ({
  platinum: Math.floor(n / PLATINUM),
  gold: n % PLATINUM,
});

// ---- the windows, drawn from what they show ------------------------------------------

/** A sum in platinum and gold, as the windows show it. */
interface Sum {
  platinum: number;
  gold: number;
}
/** A line of the client's words and what fills its blanks: how long is left, or that it has ended. */
interface Line {
  cliloc: number;
  args: string;
}
/** The item on show: its picture, and its serial for its tooltip. */
interface Shown {
  graphic: number;
  hue: number;
  serial: number;
}
/** What both the owner's and the bidder's windows begin with: whose window it is, and the viewer's account. */
interface HeaderView {
  owner: boolean;
  account: Sum;
}
/** What the owner's window shows. */
interface OwnerView {
  header: HeaderView;
  item?: Shown;
  description: string;
  time: Line;
  start: Sum;
  buy: Sum;
  /** Start Auction: an item on show, none running nor won. */
  begin: boolean;
  /** Stop Auction: running, with no bids. */
  stop: boolean;
}
/** What the bidder's window shows. */
interface BidView {
  header: HeaderView;
  item?: Shown;
  description: string;
  time: Line;
  current: Sum;
  /** The Buy Now price, offered while it runs to one not winning it. */
  buyNow?: Sum;
}
/** A line of the history: the bidder as a letter and stars, the bid, and when. */
interface HistoryRow {
  name: string;
  bid: Sum;
  when: string;
}

type Common = 'info' | 'history';
type OwnerPress =
  | Common
  | 'item'
  | 'describe'
  | 'start bid'
  | 'buyout'
  | 'begin'
  | 'stop'
  | { length: (typeof LENGTHS)[number][0] };
type BidPress = Common | 'bid' | 'buy';

/** How long is left, or that it has ended, as the windows say it. */
function timeLine(auction: Auction, now: number): Line {
  if (auction.startedAt === undefined) {
    const minutes = auction.minutes;
    return minutes > 60
      ? { cliloc: 1153091, args: String(minutes / 1440) } // Lifespan: ~1_val~ days
      : { cliloc: 1153089, args: String(minutes) }; // Lifespan: ~1_val~ minutes
  }
  const left = (auction.endsAt ?? 0) - now;
  if (left <= 0 || auction.winner) return { cliloc: 1114513, args: '#1156438' }; // Auction Ended
  const [cliloc, value] =
    left >= DAY
      ? [1153091, left / DAY]
      : left >= 3_600_000
        ? [1153090, left / 3_600_000]
        : [1153089, left / 60_000];
  return { cliloc, args: String(Math.floor(value)) };
}

/** The lines both windows begin with: the safe's name, whose window it is, Information, History, and the viewer's account. */
function header<T>(sheet: Sheet<T | Common>, view: HeaderView): void {
  sheet
    .cliloc(15, 25, 360, 18, 1114513, { args: '#1156371', color: WHITE }) // Auction Safe
    .cliloc(15, 52, 360, 18, 1114513, {
      args: view.owner ? '#1150328' : '#1156442',
      color: BLUE,
    })
    .cliloc(80, 88, 110, 22, 3000098, YELLOW) // Information
    .button(40, 88, 'info', [4005, 4007])
    .cliloc(265, 88, 110, 22, 3010004, YELLOW) // History
    .button(225, 88, 'history', [4005, 4007])
    .cliloc(15, 117, 175, 18, 1114514, { args: '#1156044', color: YELLOW }) // Total Gold:
    .text(200, 117, counted(view.account.gold), 0x3b2)
    .cliloc(15, 137, 175, 18, 1114514, { args: '#1156045', color: YELLOW }) // Total Platinum:
    .text(200, 137, counted(view.account.platinum), 0x3b2);
}

/** The time line at a place, in grey. */
const time = <T>(sheet: Sheet<T>, x: number, y: number, line: Line): Sheet<T> =>
  sheet.cliloc(x, y, 175, 18, line.cliloc, { args: line.args, color: GRAY });

/** A sum's box to type in: on the light entry box, its words a little down where `drop` says. */
function sumEntry<T>(
  sheet: Sheet<T>,
  y: number,
  label: number,
  name: string,
  value: number,
  drop = 0,
): void {
  sheet
    .cliloc(15, y, 175, 22, 1114514, { args: `#${label}`, color: YELLOW })
    .panel(200, y, 175, 22, 9350)
    .entry(202, y + drop, 171, name, value ? String(value) : '');
}

/** The owner's window: the item to put up, its description, how long, the starting bid and Buy Now price, and starting or stopping it. */
function ownerSheet(view: OwnerView): Sheet<OwnerPress> {
  const sheet = new Sheet<OwnerPress>({
    width: 400,
    height: 600,
    frame: 39925,
    kind: KIND.owner,
    at: [100, 100],
  });
  header(sheet, view.header);
  let y = 166;
  sheet
    .cliloc(200, y, 175, 22, 1156421, YELLOW) // Select New Auction Item
    .button(160, y, 'item', [4005, 4007]);
  y += 24;
  sheet
    .cliloc(15, y, 175, 110, 1114514, { args: '#1156400', color: YELLOW }) // Description:
    .button(345, y, 'describe', [4014, 4016])
    .panel(200, y, 140, 110, 9350)
    .entry(202, y + 2, 136, 'description', view.description);
  if (view.item)
    sheet.item(102, 212, view.item.graphic, { hue: view.item.hue, properties: view.item.serial });
  y += 112;
  sheet.cliloc(15, y, 175, 18, 1114514, { args: '#1156404', color: YELLOW }); // Time Remaining:
  time(sheet, 200, y, view.time);
  for (const [key, , cliloc] of LENGTHS) {
    y += 20;
    sheet
      .cliloc(200, y, 140, 20, 1114514, { args: `#${cliloc}`, color: YELLOW })
      .button(345, y, { length: key }, [4014, 4016]);
  }
  y += 24;
  sumEntry(sheet, y, 1156410, 'start plat', view.start.platinum); // Item Starting Bid Plat:
  y += 24;
  sumEntry(sheet, y, 1156411, 'start gold', view.start.gold); // Item Starting Bid Gold:
  y += 24;
  sheet
    .cliloc(200, y, 175, 22, 1156416, YELLOW) // Set Starting Bids
    .button(160, y, 'start bid', [4005, 4007]);
  y += 26;
  sumEntry(sheet, y, 1156413, 'buy plat', view.buy.platinum, 2); // Buy Now Plat Price:
  y += 26;
  sumEntry(sheet, y, 1156412, 'buy gold', view.buy.gold); // Buy Now Gold Price:
  y += 24;
  sheet
    .cliloc(200, y, 175, 22, 1156417, YELLOW) // Set Buy Now Price
    .button(160, y, 'buyout', [4005, 4007]);
  y += 24;
  if (view.begin)
    sheet
      .cliloc(200, y, 175, 22, 1156414, YELLOW) // Start Auction
      .button(160, y, 'begin', [4005, 4007]);
  if (view.stop)
    sheet
      .cliloc(200, y, 175, 22, 1156415, YELLOW) // Stop Auction
      .button(160, y, 'stop', [4005, 4007]);
  return sheet;
}

/** The bidder's window: the item, its description, how long is left, the current bid, a bid to place, and Buy Now. */
function bidSheet(view: BidView): Sheet<BidPress> {
  const sheet = new Sheet<BidPress>({
    width: 400,
    height: 600,
    frame: 39925,
    kind: KIND.bid,
    at: [100, 100],
  });
  header(sheet, view.header);
  if (view.item)
    sheet.item(200, 166, view.item.graphic, { hue: view.item.hue, properties: view.item.serial });
  sheet
    .cliloc(15, 238, 175, 90, 1114514, { args: '#1156400', color: YELLOW }) // Description:
    .html(200, 238, 175, 90, view.description, { scroll: true, back: true })
    .cliloc(15, 330, 175, 18, 1114514, { args: '#1156404', color: YELLOW }); // Time Remaining:
  time(sheet, 200, 330, view.time)
    .cliloc(15, 350, 175, 18, 1114514, { args: '#1156436', color: YELLOW }) // Current Platinum Bid:
    .text(200, 350, counted(view.current.platinum), 0x3b2)
    .cliloc(15, 370, 175, 18, 1114514, { args: '#1156435', color: YELLOW }) // Current Gold Bid:
    .text(200, 370, counted(view.current.gold), 0x3b2)
    .cliloc(15, 392, 175, 22, 1114514, { args: '#1156406', color: YELLOW }) // Your Current Platinum Bid:
    .panel(200, 392, 175, 22, 9350)
    .entry(202, 394, 171, 'plat')
    .cliloc(15, 418, 175, 22, 1114514, { args: '#1156405', color: YELLOW }) // Your Current Gold Bid:
    .panel(200, 418, 175, 22, 9350)
    .entry(202, 420, 171, 'gold')
    .cliloc(200, 442, 175, 22, 1156407, YELLOW) // Place Bid
    .button(160, 442, 'bid', [4005, 4007]);
  if (view.buyNow)
    sheet
      .cliloc(15, 484, 175, 18, 1114514, { args: '#1156413', color: YELLOW }) // Buy Now Plat Price:
      .text(200, 484, counted(view.buyNow.platinum), 0x3b2)
      .cliloc(15, 502, 175, 18, 1114514, { args: '#1156412', color: YELLOW }) // Buy Now Gold Price:
      .text(200, 502, counted(view.buyNow.gold), 0x3b2)
      .cliloc(200, 520, 175, 22, 1156409, YELLOW) // Buy Now
      .button(160, 520, 'buy', [4005, 4007]);
  return sheet;
}

/** Information: the auction safe's rules, in the client's words. */
const infoSheet = (): Sheet<never> =>
  new Sheet<never>({ width: 600, height: 400, frame: 0x9bf5, kind: KIND.info, at: [100, 200] })
    .cliloc(50, 10, 500, 18, 1114513, { args: '#1156371', color: WHITE }) // Auction Safe
    .cliloc(50, 37, 500, 313, 1156441, { color: 0x4100, back: true, scroll: true });

/** History: the latest bids, thirteen at most, as the game lists them. */
function historySheet(rows: readonly HistoryRow[]): Sheet<never> {
  const green = 0x208;
  const sheet = new Sheet<never>({
    width: 600,
    height: 400,
    frame: 0x9bf5,
    kind: KIND.history,
    at: [100, 200],
  })
    .cliloc(50, 10, 500, 18, 1114513, { args: '#1156422', color: green }) // Bid History
    .cliloc(50, 46, 58, 22, 1078924, green) // Name:
    .cliloc(118, 46, 117, 22, 1156423, green) // Platinum Bid:
    .cliloc(245, 46, 117, 22, 1156424, green) // Gold Bid:
    .cliloc(372, 46, 176, 22, 1156425, green); // Bid Time:
  rows.forEach((row, i) => {
    const y = 70 + i * 24;
    sheet
      .text(50, y, row.name, 0x3b2)
      .text(118, y, counted(row.bid.platinum), 0x3b2)
      .text(245, y, counted(row.bid.gold), 0x3b2)
      .text(372, y, row.when, 0x3b2);
  });
  return sheet;
}

/**
 * The history as the window lists it: the latest first, thirteen at most,
 * each bidder their first letter and stars; the winning bid shows the
 * current bid, not its most.
 */
function historyRows(auction: Auction): HistoryRow[] {
  // The winning bidder's latest bid, wherever it stands among the bids it has since beaten.
  const winning = auction.highest
    ? auction.history.map((entry) => entry.serial).lastIndexOf(auction.highest.serial)
    : -1;
  return auction.history
    .map((entry, at) => ({ entry, shown: at === winning ? auction.current : entry.bid }))
    .slice(-13)
    .reverse()
    .map(({ entry, shown }) => {
      const when = new Date(entry.at);
      return {
        name: `${entry.name.trim()[0] ?? '?'}*****`,
        bid: split(shown),
        when: `${when.getUTCFullYear()}-${when.getUTCMonth() + 1}-${when.getUTCDate()} ${String(when.getUTCHours()).padStart(2, '0')}:${String(when.getUTCMinutes()).padStart(2, '0')}`,
      };
    });
}

/** The levels offered: Guild Members from Samurai Empire on, where the window is 20 taller. */
const levelsOf = (guild: boolean): Choice<Level>[] =>
  LEVELS.filter(([level]) => level !== 'guild' || guild);

/** Set Access, as the game's houses set what is secured: the house's owner named. */
const accessSheet = (now: Level, owner: string, guild: boolean) =>
  accessWindow<Level>({
    look: 'house',
    kind: ACCESS_WINDOW,
    choices: levelsOf(guild),
    now,
    owner,
    extra: guild ? 20 : 0,
  });

/** The map's fare: Accept to pay it and go. */
const fareOptions = (house: string): ConfirmOptions => ({
  look: 'accept',
  kind: KIND.teleport,
  text: {
    cliloc: 1156475, // Please select 'Accept' if you would like to pay ~1_cost~ gold to teleport to auction house ~2_name~...
    args: `${TELEPORT_COST}\t${house}\t${RETURN_MINUTES}`,
  },
  colors: { cancel: GRAY },
});

// The previews: a sample thing's serial for the item's tooltip, sums and lines as the windows have them.
const sampleItem: Shown = { graphic: 0x170b, hue: 0, serial: 0x40000001 };
const sampleHeader = (owner: boolean): HeaderView => ({
  owner,
  account: { platinum: 2, gold: 1_234_567 },
});
const lifespan = (minutes: number): Line => timeLine({ ...fresh(), minutes }, 0);
const left = (ms: number): Line =>
  timeLine({ ...fresh(), startedAt: 0, endsAt: ms, minutes: 10080 }, 0);
const ENDED: Line = { cliloc: 1114513, args: '#1156438' };
const PENDING: Line = { cliloc: 1114513, args: '#1156440' };
const toInformation = { window: 'auction safe information', preview: 'the rules' };
const toHistory = { window: 'auction safe history', preview: 'thirteen bids' };
const ownerLeads = { info: toInformation, history: toHistory };

previews(
  'auction safe owner',
  {
    'nothing on show': {
      draw: () =>
        ownerSheet({
          header: sampleHeader(true),
          description: '',
          time: lifespan(10080),
          start: { platinum: 0, gold: 0 },
          buy: { platinum: 0, gold: 0 },
          begin: false,
          stop: false,
        }),
      leads: ownerLeads,
    },
    'ready to start': {
      draw: () =>
        ownerSheet({
          header: sampleHeader(true),
          item: sampleItem,
          description: 'Fine boots, worn once.',
          time: lifespan(60),
          start: { platinum: 0, gold: 1000 },
          buy: { platinum: 1, gold: 500_000 },
          begin: true,
          stop: false,
        }),
      leads: ownerLeads,
    },
    'running, no bids': {
      draw: () =>
        ownerSheet({
          header: sampleHeader(true),
          item: sampleItem,
          description: sample.words(1).slice(0, 140),
          time: left(3 * DAY),
          start: { platinum: 0, gold: 1000 },
          buy: { platinum: 0, gold: 0 },
          begin: false,
          stop: true,
        }),
      leads: ownerLeads,
    },
  },
  {
    description:
      "Time of Legends' auction safe, for the house's owner: an item put up, its starting bid, length and Buy Now price.",
    file: import.meta.url,
  },
);

previews(
  'auction safe bid',
  {
    'with Buy Now': {
      draw: () =>
        bidSheet({
          header: sampleHeader(false),
          item: sampleItem,
          description: 'Fine boots, worn once.',
          time: left(5 * 3_600_000),
          current: { platinum: 0, gold: 2001 },
          buyNow: { platinum: 0, gold: 8000 },
        }),
      leads: ownerLeads,
    },
    'winning it': {
      draw: () =>
        bidSheet({
          header: sampleHeader(false),
          item: sampleItem,
          description: sample.words(1).slice(0, 140),
          time: left(25 * 60_000),
          current: { platinum: 1, gold: 250_000 },
        }),
      leads: ownerLeads,
    },
    pending: {
      draw: () =>
        bidSheet({
          header: sampleHeader(false),
          description: '',
          time: PENDING,
          current: { platinum: 0, gold: 0 },
        }),
      leads: ownerLeads,
    },
    ended: {
      draw: () =>
        bidSheet({
          header: sampleHeader(false),
          item: sampleItem,
          description: 'Fine boots, worn once.',
          time: ENDED,
          current: { platinum: 0, gold: 5000 },
        }),
      leads: ownerLeads,
    },
  },
  {
    description: "An auction safe's window for a bidder: the item, the current bid, and Buy Now.",
    file: import.meta.url,
  },
);

previews(
  'auction safe information',
  { 'the rules': infoSheet },
  { description: "The auction safe's rules, from its Information button.", file: import.meta.url },
);

previews(
  'auction safe history',
  {
    'no bids': () => historySheet([]),
    'thirteen bids': () =>
      historySheet(
        Array.from({ length: 13 }, (_, i) => ({
          name: `${sample.name(i)[0] ?? '?'}*****`,
          bid: split((14 - i) * 1000 + (i === 0 ? 1 : 0)),
          when: `2026-11-20 12:${String(14 - i).padStart(2, '0')}`,
        })),
      ),
  },
  {
    description: "An auction's latest thirteen bids, from its History button.",
    file: import.meta.url,
  },
);

previews(
  'auction safe set access',
  {
    'before Samurai Empire': () => accessSheet('anyone', sample.name(0), false),
    'Guild Members offered': () => accessSheet('friend', sample.name(0), true),
  },
  {
    description: "Who may bid at an auction safe, set by its house's owner or a co-owner.",
    file: import.meta.url,
  },
);

previews(
  'auction map fare',
  { 'to a house': () => confirmSheet(fareOptions(sample.name(2))) },
  {
    description: "An auction safe map's Teleport To Vendor: the fare, to accept.",
    file: import.meta.url,
  },
);

/** What the system offers. */
export interface AuctionSafes {
  auctionOf(safe: Thing): Auction | undefined;
  /** Every safe in the world, with its auction. */
  status(): {
    safes: {
      serial: number;
      map: number | undefined;
      x: number | undefined;
      y: number | undefined;
      house: number | undefined;
      level: Level;
      /** The system that keeps it, for a public safe of no house (account-vaults); null for a house's. */
      public: string | null;
      auction: Auction;
    }[];
  };
  /** Ends a running auction now, as its time running out would (staff). False if none is running. */
  endNow(safe: Thing): boolean;
  /**
   * A safe of no house, kept by a system of the game (`owner`, the name it
   * offers itself by): Endless Journey's auction vaults in Britain Commons,
   * where an unpaid account vault's contents are sold. Placed at a spot,
   * named as `nameLine` says.
   */
  placePublic(at: Required<Spot>, owner: string, nameLine?: TooltipLine): Thing | undefined;
  /** Whether a safe is free for another auction: nothing on show, none running, no win waiting to be claimed. */
  free(safe: Thing): boolean;
  /**
   * From Endless Journey (Publish 107: "New auctions setup using the auction
   * safe will now be searchable in Vendor Search"): every running auction set
   * up since, at a house's safe, with its thing and its price there: the Buy
   * Now price where there is one, else the current bid.
   */
  searchable(): { safe: Thing; thing: Thing; price: number; house: number | undefined }[];
  /** Whether a thing is still up at a safe's running auction. */
  onAuction(safe: Thing, thing: Thing): boolean;
  /**
   * Puts a thing up at a public safe, on show and running at once: from a
   * starting bid, for so many minutes, with no seller and no Buy Now. False,
   * and nothing done, if the safe is not public or not free.
   */
  startPublic(
    safe: Thing,
    thing: Thing,
    options: { startBid: number; minutes: number; description: string },
  ): boolean;
}

/**
 * What the system that keeps a public safe is asked (by the name it keeps
 * it under): its winner claiming, and what becomes of a thing nobody bid on
 * or its winner never claimed.
 */
export interface PublicSafeOwner {
  /** The winner claims it: true once it is theirs (in their pack, or put by for them). */
  auctionClaim?(safe: Thing, thing: Thing, by: Being): boolean;
  /** Its auction ended with no bids, or its win went unclaimed: what becomes of the thing. */
  auctionUnsold?(safe: Thing, thing: Thing | undefined, why: 'no bids' | 'unclaimed'): void;
}

const auctionSafes = system(
  'auction-safe',
  ({ engine, shard, store, provide, use, every, forbid }) => {
    const houses = () => use<Houses>('houses');
    const addons = () => use<Addons>('addons');
    const maps = () => use<Maps>('maps');
    const mail = () => use<NewMagincia>('new-magincia');
    const accounts = () =>
      use<{
        balance(who: Being): number;
        deposit(who: Being, amount: number, why: string): boolean;
      }>('account-gold');

    const safes = (): number[] => store.get<number[]>('safes') ?? [];
    const auctionOf = (safe: Thing): Auction =>
      (safe.data['auction'] as Auction | undefined) ?? fresh();
    const save = (safe: Thing, auction: Auction): void => safe.set('auction', auction);
    const levelOf = (safe: Thing): Level =>
      LEVELS.find(([one]) => one === safe.data['level'])?.[0] ?? 'anyone';
    const houseOf = (safe: Thing): number | undefined =>
      safe.spot && safe.map !== undefined
        ? engine.houseAt({ map: safe.map, ...safe.spot })?.serial
        : undefined;
    /** The system that keeps a public safe, which stands in no house; nothing for a house's. */
    const publicOf = (safe: Thing): string | undefined =>
      typeof safe.data['public'] === 'string' ? safe.data['public'] : undefined;
    const ownerOf = (safe: Thing): PublicSafeOwner | undefined => {
      const name = publicOf(safe);
      return name === undefined ? undefined : use<PublicSafeOwner>(name);
    };
    const itemOf = (auction: Auction): Thing | undefined =>
      auction.item === undefined ? undefined : shard.thing(auction.item);
    const running = (auction: Auction): boolean =>
      auction.startedAt !== undefined && auction.winner === undefined;
    const onShow = (safe: Thing, auction: Auction): boolean => {
      const thing = itemOf(auction);
      return thing !== undefined && thing.exists && thing.spot !== undefined && thing.fixed;
    };
    const nameOf = (thing: Thing | undefined): string =>
      thing ? (thing.givenName ?? `#${thing.label}`) : 'Unknown Item';
    const words = (n: number): string => `${counted(split(n).platinum)}\t${counted(split(n).gold)}`;

    /** Gold to a character's bank, in the game or not: their account from Time of Legends, else as the town's credit. */
    function refund(serial: number, gold: number, why: string): void {
      if (gold <= 0) return;
      const who = shard.being(serial);
      if (who?.isPlayer && accounts()?.deposit(who, gold, why)) return;
      const account = engine.accountOfCharacter(serial);
      const was = account ? engine.accountGold(account) : undefined;
      if (account && was !== undefined && engine.setAccountGold(account, was + gold)) {
        engine.announce('account.gold', { serial, account, change: gold, gold: was + gold, why });
        return;
      }
      mail()?.credit(serial, gold);
    }
    const tell = (serial: number, body: number, args: string): void =>
      mail()?.message(serial, { body, args, expires: Date.now() + DAY });

    // ---- placing, chopping, and the house coming down ------------------------------

    function placeSafe(deed: Thing, by: Being): void {
      if (!by.pack || !deed.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      if (use<EndlessAccounts>('endless-accounts')?.refuse(by) === true) return;
      const standing = engine.houseAt(by)?.serial;
      if (standing === undefined || !(houses()?.coOwns(by, standing) ?? false))
        return by.tellCliloc(500274); // You can only place this in a house that you own!
      if (!(houses()?.isPublic(standing) ?? false)) return by.tellCliloc(1156437); // Auction Safes can only be placed in public type houses.
      by.pickThen(
        (picked) => {
          const spot = picked?.spot;
          if (!spot || !deed.exists || !by.pack || !deed.isWithin(by.pack)) return;
          const at = {
            map: by.map,
            x: spot.x,
            y: spot.y,
            z: spot.z ?? engine.standableZ({ map: by.map, x: spot.x, y: spot.y }) ?? by.z,
          };
          const fit = addons()?.fitProblem(by, at, undefined, 0, true);
          if (!fit) return;
          if ('problem' in fit) return by.tellCliloc(fit.problem);
          if (fit.house !== standing) return by.tellCliloc(500269); // You cannot build that there.
          const safe = shard.create('auction safe', at);
          if (!safe) return by.tellCliloc(500269);
          // Made on the ground, then put on the floor it was aimed at.
          safe.place(at);
          save(safe, fresh());
          safe.set('level', 'anyone');
          addons()?.adopt([safe], 'auction safe deed', fit.house, by, {
            answers: 'auction-safe',
          });
          store.set('safes', [...new Set([...safes(), safe.serial])]);
          deed.remove();
        },
        'Where would you like to place it?',
        { ground: true },
      );
    }

    function chopped(by: Being, piece: Thing): void {
      if (piece.kind !== 'auction safe') return;
      const auction = auctionOf(piece);
      if (onShow(piece, auction) || running(auction) || auction.winner)
        return by.tellCliloc(1156452); // You can't use a bladed item on an auction safe that has an auction item or is currently active.
      const house = houseOf(piece);
      const placer = addons()?.placedBy(piece) === by.serial;
      if (house === undefined || !((houses()?.owns(by, house) ?? false) || placer))
        return by.tellCliloc(1113134); // You can only redeed items in your own house!
      const kept = addons()?.takeOff(piece);
      if (!kept) return;
      store.set(
        'safes',
        safes().filter((one) => one !== piece.serial),
      );
      engine.soundAt({ map: by.map, ...(piece.spot ?? { x: by.x, y: by.y, z: by.z }) }, 0x3b3);
      by.tellCliloc(500461); // You destroy the item.
      by.give('auction safe deed', 1);
      engine.announce('house.addon.redeeded', {
        ...engine.describe(by),
        addon: 'auction safe',
        house: kept.house,
      });
    }

    /** To a character's bank box, in the game or not. */
    function toBank(serial: number, thing: Thing): void {
      thing.setFixed(false);
      const who = shard.being(serial);
      const box = who?.isPlayer ? who.bankBox : engine.bankBoxOf(serial);
      if (box) thing.putIn(box);
    }

    function falling(pieces: readonly Thing[]): void {
      for (const safe of pieces) {
        if (safe.kind !== 'auction safe') continue;
        const auction = auctionOf(safe);
        const thing = itemOf(auction);
        const name = nameOf(thing);
        if (auction.highest) {
          refund(auction.highest.serial, auction.highest.most, 'auction');
          // Your winning bid amount of ~1_BIDAMT~plat and ~2_BIDAMT~gp for ~3_ITEMNAME~ has been refunded to you due to house collapse.
          tell(auction.highest.serial, 1156454, `${words(auction.highest.most)}\t${name}`);
        }
        if (auction.winner) {
          refund(auction.winner.serial, auction.winner.change, 'auction');
          if (thing) toBank(auction.winner.serial, thing);
        } else if (thing && auction.seller !== undefined) toBank(auction.seller, thing);
        else if (thing && onShow(safe, auction)) thing.setFixed(false);
        save(safe, fresh());
        store.set(
          'safes',
          safes().filter((one) => one !== safe.serial),
        );
        engine.announce('auction-safe.returned', {
          safe: safe.serial,
          why: 'house',
          ...(thing ? { item: thing.serial } : {}),
        });
      }
    }

    // ---- using it ------------------------------------------------------------------

    function useSafe(safe: Thing, by: Being): void {
      if (!by.isPlayer || !safe.spot) return;
      if (by.distanceTo({ map: safe.map ?? by.map, ...safe.spot }) > 3)
        return by.tellCliloc(500332); // I am too far away to do that.
      if (publicOf(safe) !== undefined) {
        // A public safe: anyone may bid, and its winner claims there.
        settle(safe);
        const auction = auctionOf(safe);
        if (auction.winner?.serial === by.serial) return claim(safe, by);
        if (!running(auction)) return by.tellCliloc(1156432); // There is no active auction to complete this action.
        return bidWindow(safe, by);
      }
      const house = houseOf(safe);
      if (house === undefined) return;
      // A house's auction safe is no Endless Journey account's (Publish 99; game/social/endless-accounts.ts): the public safes are.
      if (use<EndlessAccounts>('endless-accounts')?.refuse(by) === true) return;
      settle(safe);
      if (houses()?.owns(by, house)) return ownerWindow(safe, by);
      const auction = auctionOf(safe);
      if (!(houses()?.secureAccess(by, house, levelOf(safe)) ?? false))
        return by.tellCliloc(1156447); // This auction is private.
      if (auction.winner?.serial === by.serial) return claim(safe, by);
      if (!running(auction) && !auction.winner) return by.tellCliloc(1156432); // There is no active auction to complete this action.
      bidWindow(safe, by);
    }

    /** What both windows begin with, for a viewer: whose window it is, and their account. */
    const headerOf = (by: Being, owner: boolean): HeaderView => ({
      owner,
      account: split(accounts()?.balance(by) ?? 0),
    });
    /** The item on show, for its picture and tooltip. */
    const shownOf = (auction: Auction): Shown | undefined => {
      const thing = itemOf(auction);
      return thing?.exists
        ? { graphic: thing.graphic, hue: thing.hue, serial: thing.serial }
        : undefined;
    };

    /** Platinum and gold typed into two boxes, as a sum; nothing for what is not a number from none up. */
    function typed(text: Readonly<Record<string, string>>, plat: string, gold: string) {
      const read = (s: string | undefined): number | undefined => {
        const t = (s ?? '').trim().replaceAll(',', '');
        if (t === '') return 0;
        const n = Number(t);
        return Number.isInteger(n) && n >= 0 && n <= 0x7fffffff ? n : undefined;
      };
      const [p, g] = [read(text[plat]), read(text[gold])];
      if (p === undefined || g === undefined) return undefined;
      const total = p * PLATINUM + g;
      return Number.isSafeInteger(total) ? total : undefined;
    }

    /** What the owner's window shows of a safe's auction. */
    function ownerView(safe: Thing, by: Being): OwnerView {
      const auction = auctionOf(safe);
      const item = shownOf(auction);
      return {
        header: headerOf(by, true),
        ...(item ? { item } : {}),
        description: auction.description,
        time: timeLine(auction, Date.now()),
        start: split(auction.startBid),
        buy: split(auction.buyout),
        begin: onShow(safe, auction) && auction.startedAt === undefined && !auction.winner,
        stop: running(auction) && !auction.highest,
      };
    }

    /** The owner's window, drawn again after each press but Select New Auction Item (which asks for the item first). */
    function ownerWindow(safe: Thing, by: Being): void {
      live<null, OwnerPress>(by, {
        state: null,
        draw: () => (safe.exists ? ownerSheet(ownerView(safe, by)) : undefined),
        answer: ({ pressed, text }) => (ownerPressed(safe, by, pressed, text) ? null : undefined),
      });
    }

    /** A press of the owner's window: whether it is drawn again. */
    function ownerPressed(
      safe: Thing,
      by: Being,
      pressed: OwnerPress,
      text: Readonly<Record<string, string>>,
    ): boolean {
      if (!safe.exists) return false;
      const now = auctionOf(safe);
      const house = houseOf(safe);
      if (house === undefined || !(houses()?.owns(by, house) ?? false)) return false;
      /** Whether the auction may be changed: not while one runs, nor before its item is claimed. */
      const mayChange = (adding = false): boolean => {
        if (now.winner) {
          by.tellCliloc(adding ? 1156429 : 1156430); // You must wait for your auctioned item to be claimed before adding a new item. / ...before modifying this auction safe.
          return false;
        }
        if (running(now)) {
          by.tellCliloc(1156431); // You cannot modify this while an auction is in progress.
          return false;
        }
        return true;
      };
      if (typeof pressed === 'object') {
        const length = LENGTHS.find(([key]) => key === pressed.length);
        if (length && mayChange()) save(safe, { ...now, minutes: length[1] });
        return true;
      }
      switch (pressed) {
        case 'info':
          info(by);
          return true;
        case 'history':
          history(by, now);
          return true;
        case 'item':
          if (!mayChange(true)) return true;
          // The item on show comes back to the pack first.
          takeBack(safe, now, by);
          chooseItem(safe, by);
          return false;
        case 'describe': {
          const words = (text['description'] ?? '').replace(/[<>]/g, '').slice(0, 140);
          save(safe, { ...now, description: words.trim() });
          return true;
        }
        case 'start bid':
        case 'buyout': {
          if (!mayChange()) return true;
          const sum =
            pressed === 'start bid'
              ? typed(text, 'start plat', 'start gold')
              : typed(text, 'buy plat', 'buy gold');
          if (sum === undefined) {
            by.tellCliloc(1150315); // That text is unacceptable.
            return true;
          }
          save(safe, pressed === 'start bid' ? { ...now, startBid: sum } : { ...now, buyout: sum });
          return true;
        }
        case 'begin':
          if (!mayChange()) return true;
          if (!onShow(safe, now)) return true;
          if (now.startBid <= 0) {
            by.tellCliloc(1156434); // You must set a starting bid.
            return true;
          }
          begin(safe, by);
          return true;
        case 'stop':
          if (!running(now) || now.highest) return true;
          save(safe, { ...fresh(), description: now.description });
          takeBack(safe, now, by);
          engine.announce('auction-safe.returned', {
            ...engine.describe(by),
            safe: safe.serial,
            why: 'stopped',
          });
          return true;
      }
    }

    /** The item on show back to someone's pack (their bank box if it will not go). */
    function takeBack(safe: Thing, auction: Auction, by: Being): void {
      const thing = itemOf(auction);
      save(safe, { ...auctionOf(safe), item: undefined } as Auction);
      if (!thing?.exists) return;
      thing.setFixed(false);
      if (!by.pack || !thing.putIn(by.pack)) thing.putIn(by.bankBox);
      by.tellCliloc(1152339, undefined, { args: nameOf(thing) }); // A reward of ~1_ITEM~ has been placed in your backpack.
    }

    /** What may not be put up for auction, as a vendor would not sell it. */
    const unfit = (thing: Thing): boolean =>
      thing.graphic === 0x0eed ||
      thing.kind === 'bank check' ||
      (thing.isContainer && thing.kind !== undefined && !/quiver/.test(thing.kind)) ||
      (thing.isContainer && thing.kind === undefined) ||
      thing.contents().length > 0 ||
      thing.weight >= 400 ||
      thing.questItem ||
      thing.data['blessed'] === true ||
      !thing.movable;

    function chooseItem(safe: Thing, by: Being): void {
      by.pickThen(
        (picked) => {
          const thing = picked?.thing;
          if (!safe.exists) return;
          if (!thing) {
            by.tellCliloc(1149667); // Invalid target.
            return ownerWindow(safe, by);
          }
          if (unfit(thing)) return chooseItem(safe, by);
          if (!by.pack || !thing.isWithin(by.pack)) {
            by.tellCliloc(1042001); // That must be in your pack for you to use it.
            return chooseItem(safe, by);
          }
          const now = auctionOf(safe);
          if (running(now) || now.winner || !safe.spot) return ownerWindow(safe, by);
          thing.place({
            map: safe.map ?? by.map,
            x: safe.spot.x,
            y: safe.spot.y,
            z: (safe.spot.z ?? 0) + 7,
          });
          thing.setFixed(true);
          save(safe, { ...now, item: thing.serial });
          ownerWindow(safe, by);
        },
        undefined,
        { ground: false },
      );
    }

    function begin(safe: Thing, by: Being): void {
      const now = auctionOf(safe);
      const at = Date.now();
      save(safe, {
        ...now,
        seller: by.serial,
        startedAt: at,
        endsAt: at + now.minutes * 60_000,
        current: now.startBid,
        history: [],
        ...(engine.era.atLeast('ej') ? { searchable: true } : {}),
      });
      engine.announce('auction-safe.started', {
        ...engine.describe(by),
        safe: safe.serial,
        item: now.item,
        startBid: now.startBid,
        buyout: now.buyout,
        minutes: now.minutes,
      });
    }

    // ---- bidding -------------------------------------------------------------------

    /** What the bidder's window shows of a safe's auction. */
    function bidView(safe: Thing, by: Being): BidView {
      const auction = auctionOf(safe);
      const item = shownOf(auction);
      return {
        header: headerOf(by, false),
        ...(item ? { item } : {}),
        description: auction.description,
        time:
          auction.startedAt === undefined
            ? { cliloc: 1114513, args: '#1156440' } // Auction Pending
            : timeLine(auction, Date.now()),
        current: split(auction.current),
        ...(auction.buyout > 0 && running(auction) && auction.highest?.serial !== by.serial
          ? { buyNow: split(auction.buyout) }
          : {}),
      };
    }

    /** The bidder's window, drawn again after each press while the auction runs. */
    function bidWindow(safe: Thing, by: Being): void {
      live<null, BidPress>(by, {
        state: null,
        draw: () => (safe.exists ? bidSheet(bidView(safe, by)) : undefined),
        answer: ({ pressed, text }) => {
          if (!safe.exists) return undefined;
          if (pressed === 'info') info(by);
          else if (pressed === 'history') history(by, auctionOf(safe));
          else if (pressed === 'bid') placeBid(safe, by, typed(text, 'plat', 'gold') ?? 0);
          else buyNow(safe, by);
          return shard.being(by.serial) && running(auctionOf(safe)) ? null : undefined;
        },
      });
    }

    /** Whether someone may still bid here: where they stand, and let in. */
    function mayBid(safe: Thing, by: Being): boolean {
      if (publicOf(safe) !== undefined)
        return (
          safe.spot !== undefined && by.distanceTo({ map: safe.map ?? by.map, ...safe.spot }) <= 3
        );
      const house = houseOf(safe);
      return (
        house !== undefined &&
        use<EndlessAccounts>('endless-accounts')?.isEndless(by) !== true &&
        safe.spot !== undefined &&
        by.distanceTo({ map: safe.map ?? by.map, ...safe.spot }) <= 3 &&
        (houses()?.secureAccess(by, house, levelOf(safe)) ?? false)
      );
    }

    function placeBid(safe: Thing, by: Being, bid: number): boolean {
      settle(safe);
      const auction = auctionOf(safe);
      if (!running(auction)) {
        by.tellCliloc(1156432); // There is no active auction to complete this action.
        return false;
      }
      if (!mayBid(safe, by)) return false;
      const highest = auction.highest;
      const raising = highest?.serial === by.serial;
      const room = bankBalance(by) + (raising ? highest.most : 0);
      if (bid <= 0 || room < bid) {
        by.tellCliloc(1155867); // The amount entered is invalid. Verify that there are sufficient funds to complete this transaction.
        return false;
      }
      if (raising ? bid <= highest.most : highest ? bid <= highest.most : bid < auction.current) {
        by.tellCliloc(1156445); // You have been out bid.
        // A bid the winning bid's most still beats raises the current bid to itself: the winner pays that much at least.
        if (!raising && highest && bid > auction.current)
          save(safe, {
            ...auction,
            current: bid,
            history: [
              ...auction.history,
              { serial: by.serial, name: by.name, bid, at: Date.now() },
            ],
          });
        return false;
      }
      if (raising) {
        // The winning bidder raises their most: the difference is taken.
        if (!payFromBank(by, bid - highest.most)) {
          by.tellCliloc(1155867);
          return false;
        }
        save(safe, { ...auction, highest: { serial: by.serial, most: bid } });
        by.tellCliloc(1156433); // Your bid has been placed.
        return true;
      }
      if (!payFromBank(by, bid)) {
        by.tellCliloc(1155867);
        return false;
      }
      const name = nameOf(itemOf(auction));
      const current = highest ? highest.most + 1 : auction.current;
      if (highest) {
        refund(highest.serial, highest.most, 'auction');
        // You have been out bid in an auction for ~1_ITEMNAME~. The current winning bid amount is ~2_BIDAMT~plat and ~3_BIDAMT~gp.
        tell(highest.serial, 1156427, `${name}\t${words(current)}`);
      }
      save(safe, {
        ...auction,
        highest: { serial: by.serial, most: bid },
        current,
        history: [...auction.history, { serial: by.serial, name: by.name, bid, at: Date.now() }],
      });
      by.tellCliloc(1156433); // Your bid has been placed.
      // A map leads to a house's safe; a public one stands where all may find it.
      if (publicOf(safe) === undefined) giveMap(safe, by);
      engine.announce('auction-safe.bid', {
        ...engine.describe(by),
        safe: safe.serial,
        current,
      });
      return true;
    }

    function buyNow(safe: Thing, by: Being): boolean {
      settle(safe);
      const auction = auctionOf(safe);
      if (!running(auction) || auction.buyout <= 0) return false;
      if (!mayBid(safe, by) || auction.highest?.serial === by.serial) return false;
      if (!payFromBank(by, auction.buyout)) {
        by.tellCliloc(1155867); // The amount entered is invalid. Verify that there are sufficient funds to complete this transaction.
        return false;
      }
      if (auction.highest) {
        refund(auction.highest.serial, auction.highest.most, 'auction');
        tell(
          auction.highest.serial,
          1156427,
          `${nameOf(itemOf(auction))}\t${words(auction.buyout)}`,
        );
      }
      const paid = auction.buyout - Math.floor(auction.buyout * BUY_NOW_FEE);
      save(safe, {
        ...auction,
        current: auction.buyout,
        history: [
          ...auction.history,
          { serial: by.serial, name: by.name, bid: auction.buyout, at: Date.now() },
        ],
        highest: undefined,
        winner: {
          serial: by.serial,
          price: auction.buyout,
          change: 0,
          until: Date.now() + CLAIM_DAYS * DAY,
        },
      } as Auction);
      pay(safe, auction, by.serial, auction.buyout, paid);
      claim(safe, by);
      return true;
    }

    /** The seller paid, and both told: the auction is over. */
    function pay(safe: Thing, auction: Auction, winner: number, price: number, paid: number): void {
      const name = nameOf(itemOf(auction));
      if (auction.seller !== undefined) refund(auction.seller, paid, 'auction');
      // You have won an auction for ~1_ITEMNAME~! Your bid amount of ~2_BIDAMT~plat and ~3_BIDAMT~gp won the auction. You have 3 days...
      // (a public safe's says the prize is lost if not claimed in those days, 1158078).
      tell(winner, publicOf(safe) !== undefined ? 1158078 : 1156426, `${name}\t${words(price)}`);
      // Your auction for ~1_ITEMNAME~ has ended with a winning bid of ~2_BIDAMT~plat and ~3_BIDAMT~gp. The winning bid has been deposited into your currency account.
      if (auction.seller !== undefined) tell(auction.seller, 1156428, `${name}\t${words(price)}`);
      engine.announce('auction-safe.ended', {
        safe: safe.serial,
        winner,
        price,
        paid,
        ...(auction.seller !== undefined ? { seller: auction.seller } : {}),
      });
    }

    /** The winner takes the item: into the pack (the bank box if it will not go), with their change. */
    function claim(safe: Thing, by: Being): void {
      const auction = auctionOf(safe);
      const won = auction.winner;
      if (!won || won.serial !== by.serial) return;
      const thing = itemOf(auction);
      refund(by.serial, won.change, 'auction');
      const owner = ownerOf(safe);
      if (owner?.auctionClaim && thing?.exists) {
        // A public safe's keeper hands its prize over, or puts it by for the winner.
        thing.setFixed(false);
        owner.auctionClaim(safe, thing, by);
      } else if (thing?.exists) {
        thing.setFixed(false);
        if (by.pack && thing.putIn(by.pack))
          by.tellCliloc(1152339, undefined, { args: nameOf(thing) }); // A reward of ~1_ITEM~ has been placed in your backpack.
        else {
          thing.putIn(by.bankBox);
          by.tellCliloc(1156322, undefined, { args: nameOf(thing) }); // A reward of ~1_ITEM~ has been placed in your bank.
        }
      }
      save(safe, fresh());
      engine.announce('auction-safe.claimed', {
        ...engine.describe(by),
        safe: safe.serial,
        ...(thing ? { item: thing.serial } : {}),
      });
    }

    /** An auction whose time is up ends; a win not claimed in time reverts to the seller. */
    function settle(safe: Thing): void {
      const auction = auctionOf(safe);
      const at = Date.now();
      if (running(auction) && (auction.endsAt ?? Infinity) <= at) {
        const highest = auction.highest;
        if (!highest) {
          const owner = ownerOf(safe);
          if (owner) {
            // A public safe's keeper says what becomes of what nobody bid on.
            save(safe, fresh());
            owner.auctionUnsold?.(safe, itemOf(auction), 'no bids');
            engine.announce('auction-safe.ended', { safe: safe.serial, winner: null });
            return;
          }
          // No bids: it ends, the item still on show.
          save(safe, { ...fresh(), item: auction.item, description: auction.description });
          engine.announce('auction-safe.ended', { safe: safe.serial, winner: null });
          return;
        }
        save(safe, {
          ...auction,
          highest: undefined,
          winner: {
            serial: highest.serial,
            price: auction.current,
            change: highest.most - auction.current,
            until: at + CLAIM_DAYS * DAY,
          },
        } as Auction);
        pay(safe, auction, highest.serial, auction.current, auction.current);
        return;
      }
      if (auction.winner && auction.winner.until <= at) {
        // Not claimed: the change still goes back, and the item reverts to the seller, on show
        // (a public safe's keeper says what becomes of it: an unpaid vault's contents are lost).
        refund(auction.winner.serial, auction.winner.change, 'auction');
        const owner = ownerOf(safe);
        if (owner) {
          save(safe, fresh());
          owner.auctionUnsold?.(safe, itemOf(auction), 'unclaimed');
          engine.announce('auction-safe.returned', { safe: safe.serial, why: 'unclaimed' });
          return;
        }
        save(safe, { ...fresh(), item: auction.item, description: auction.description });
        engine.announce('auction-safe.returned', { safe: safe.serial, why: 'unclaimed' });
      }
    }
    every(60, () => {
      for (const serial of safes()) {
        const safe = shard.thing(serial);
        if (safe?.exists) settle(safe);
      }
    });

    // ---- the other windows -----------------------------------------------------------

    function info(by: Being): void {
      infoSheet().showThen(by, () => undefined);
    }

    function history(by: Being, auction: Auction): void {
      historySheet(historyRows(auction)).showThen(by, () => undefined);
    }

    // ---- the map to the safe ---------------------------------------------------------

    const mapsOut = (): number[] => store.get<number[]>('maps') ?? [];
    function giveMap(safe: Thing, by: Being): void {
      if (!by.pack?.fits(MAP, 1) || !safe.spot || safe.map === undefined) return;
      const map = by.give('auction map', 1);
      if (!map) return;
      const size = safe.map === 4 ? 300 : safe.map === 5 ? 200 : 200;
      maps()?.show(
        map,
        safe.map,
        [
          safe.spot.x - size / 2,
          safe.spot.y - size / 2,
          safe.spot.x + size / 2,
          safe.spot.y + size / 2,
        ],
        400,
        400,
      );
      maps()?.pinWorld(map, safe.spot.x, safe.spot.y);
      const house = engine.houseAt({ map: safe.map, ...safe.spot });
      map.set('safe', safe.serial);
      map.set('safeItem', auctionOf(safe).item);
      map.set('houseName', house?.name ?? 'Unknown');
      map.set('protected', true);
      map.set('nameLine', {
        cliloc: 1156474,
        args: `${nameOf(itemOf(auctionOf(safe)))}\t${house?.name ?? 'Unknown'}`,
      }); // Map to Auction ~1_ITEMNAME~: ~2_HOUSE~
      map.setHue([0x51, 0x0a, 0x44, 0x5, 0x2, 0x8][safe.map] ?? 0);
      store.set('maps', [...mapsOut(), map.serial]);
      by.tellCliloc(1156478); // The auction safe map has been placed in your backpack.
    }

    const safeOfMap = (map: Thing): Thing | undefined => {
      const safe = shard.thing(Number(map.data['safe']));
      return safe?.exists && safe.kind === 'auction safe' ? safe : undefined;
    };
    /** Whether what the map was made for is still for sale there. */
    const forSale = (map: Thing): boolean => {
      const safe = safeOfMap(map);
      if (!safe) return false;
      const auction = auctionOf(safe);
      return (
        running(auction) &&
        auction.item === Number(map.data['safeItem']) &&
        houseOf(safe) !== undefined
      );
    };
    const returnOf = (map: Thing): (Required<Spot> & { until: number }) | undefined => {
      const back = map.data['returnTo'] as (Required<Spot> & { until: number }) | undefined;
      return back && back.until > Date.now() ? back : undefined;
    };

    function mapTooltip(map: Thing): TooltipLine[] {
      const safe = safeOfMap(map);
      const back = returnOf(map);
      const at =
        back ??
        (safe?.spot && safe.map !== undefined ? { map: safe.map, ...safe.spot } : undefined);
      const where = at
        ? use<{ coordinates(at: { map: number; x: number; y: number }): string | undefined }>(
            'fishing',
          )?.coordinates({ map: at.map, x: at.x, y: at.y })
        : undefined;
      const facet = at ? engine.mapName(at.map) : 'Unknown';
      return [
        { cliloc: 1154639, args: `${where ?? 'an unknown location'}\t${facet}` }, // Vendor Located at ~1_loc~ (~2_facet~)
        ...(forSale(map) ? [] : [{ cliloc: 1154700 }]), // Item no longer for sale.
        { cliloc: 1075269 }, // Destroyed when dropped
      ];
    }

    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; enabled?: boolean; run: () => void }[] {
      if (thing.kind === 'auction safe') {
        if (publicOf(thing) !== undefined) return [];
        const house = houseOf(thing);
        if (house === undefined || !(houses()?.coOwns(viewer, house) ?? false)) return [];
        return [{ cliloc: 6203, range: 3, run: () => setAccess(thing, viewer) }]; // Set Access
      }
      if (thing.kind !== 'auction map' || !thing.holder?.is(viewer)) return [];
      const back = returnOf(thing);
      return [
        { cliloc: 3006150, range: 2, run: () => maps()?.open(thing, viewer) }, // Open Map
        back
          ? { cliloc: 1154636, range: 2, run: () => travel(thing, viewer) } // Return to Previous Location
          : {
              cliloc: 1154558, // Teleport To Vendor
              range: 2,
              enabled: forSale(thing),
              run: () => confirmTravel(thing, viewer),
            },
      ];
    }

    /**
     * Set Access: Guild Members offered from Samurai Empire on, and then only
     * to the house's owner, ranked above ronin in a guild, as the game's
     * window has it.
     */
    function setAccess(safe: Thing, by: Being): void {
      const house = houseOf(safe);
      const owner = engine.allHouses().find((one) => one.serial === house)?.owner;
      const guilds = use<{ rankOf?(serial: number): number | undefined }>('guilds');
      const guild =
        engine.era.atLeast('se') && owner === by.serial && (guilds?.rankOf?.(by.serial) ?? 0) >= 1;
      accessSheet(
        levelOf(safe),
        owner === undefined ? '' : (shard.nameOf(owner) ?? ''),
        guild,
      ).showThen(by, (answer) => {
        const level = answer?.pressed;
        if (!level || !safe.exists) return;
        if (level === levelOf(safe)) return by.tellCliloc(1061281); // Access level unchanged.
        safe.set('level', level);
        by.tellCliloc(1061280); // New access level set.
      });
    }

    function confirmTravel(map: Thing, by: Being): void {
      if (!forSale(map)) return by.tellCliloc(1154643); // That item is no longer for sale.
      confirmThen(by, fareOptions(String(map.data['houseName'] ?? 'Unknown')), (yes) => {
        if (yes) travel(map, by);
      });
    }

    /** To the safe's house, below its sign, for the fare; or back, free, within the half hour. */
    function travel(map: Thing, by: Being): void {
      if (!map.exists || !map.holder?.is(by)) return;
      const back = returnOf(map);
      const from: Required<Spot> = { map: by.map, x: by.x, y: by.y, z: by.z };
      const magic = use<{ travelForbidden(how: string, spot: Spot): string | undefined }>('magic');
      if (by.dead || by.criminal) return by.tellCliloc(501035); // You cannot teleport from here to the destination.
      let to: Required<Spot> | undefined;
      if (back) to = { map: back.map, x: back.x, y: back.y, z: back.z };
      else {
        const safe = safeOfMap(map);
        if (!safe || !forSale(map)) return by.tellCliloc(1154643); // That item is no longer for sale.
        if (bankBalance(by) < TELEPORT_COST) return by.tellCliloc(1154672); // You cannot afford to teleport to the vendor.
        const house = houseOf(safe);
        to = house !== undefined ? houses()?.banSpotOf(house) : undefined;
        if (!to) return by.tellCliloc(501035);
      }
      const problem =
        magic?.travelForbidden('recallFrom', from) ?? magic?.travelForbidden('recallTo', to);
      if (problem) return by.tell(problem);
      if (!back) {
        if (!payFromBank(by, TELEPORT_COST)) return by.tellCliloc(1154672);
        by.tellCliloc(1060398, undefined, { args: String(TELEPORT_COST) }); // ~1_AMOUNT~ gold has been withdrawn from your bank box.
        by.tellCliloc(1070905); // Strong magics have redirected you to a safer location!
      }
      engine.soundAt(from, 0x1fc);
      engine.teleport(by, { ...to, z: engine.standableZ(to) ?? to.z });
      engine.soundAt({ map: by.map, x: by.x, y: by.y, z: by.z }, 0x1fc);
      map.set(
        'returnTo',
        back ? undefined : { ...from, until: Date.now() + RETURN_MINUTES * 60_000 },
      );
    }

    // An auction map is not to be traded.
    forbid('trade', (by, offer) => {
      const { thing } = offer as { thing?: Thing };
      return (
        thing !== undefined &&
        by.isPlayer &&
        (thing.kind === 'auction map' || thing.contents().some((one) => one.kind === 'auction map'))
      );
    });

    function endNow(safe: Thing): boolean {
      const auction = auctionOf(safe);
      if (!running(auction)) return false;
      save(safe, { ...auction, endsAt: Date.now() });
      settle(safe);
      return true;
    }

    function status(): ReturnType<AuctionSafes['status']> {
      return {
        safes: safes().flatMap((serial) => {
          const safe = shard.thing(serial);
          if (!safe?.exists) return [];
          return [
            {
              serial,
              map: safe.map,
              x: safe.spot?.x,
              y: safe.spot?.y,
              house: houseOf(safe),
              level: levelOf(safe),
              public: publicOf(safe) ?? null,
              auction: auctionOf(safe),
            },
          ];
        }),
      };
    }

    function placePublic(
      at: Required<Spot>,
      owner: string,
      nameLine?: TooltipLine,
    ): Thing | undefined {
      const safe = shard.create('auction safe', at);
      if (!safe) return undefined;
      safe.setFixed(true);
      save(safe, fresh());
      safe.set('public', owner);
      if (nameLine) safe.set('nameLine', nameLine);
      store.set('safes', [...new Set([...safes(), safe.serial])]);
      return safe;
    }

    const free = (safe: Thing): boolean => {
      settle(safe);
      const auction = auctionOf(safe);
      return !running(auction) && !auction.winner && !onShow(safe, auction);
    };

    function startPublic(
      safe: Thing,
      thing: Thing,
      options: { startBid: number; minutes: number; description: string },
    ): boolean {
      if (publicOf(safe) === undefined || !safe.spot || !free(safe)) return false;
      thing.place({
        map: safe.map ?? 0,
        x: safe.spot.x,
        y: safe.spot.y,
        z: (safe.spot.z ?? 0) + 7,
      });
      thing.setFixed(true);
      const at = Date.now();
      save(safe, {
        ...fresh(),
        item: thing.serial,
        description: options.description.slice(0, 140),
        startBid: Math.max(0, Math.floor(options.startBid)),
        minutes: Math.max(1, Math.floor(options.minutes)),
        startedAt: at,
        endsAt: at + Math.max(1, Math.floor(options.minutes)) * 60_000,
        current: Math.max(0, Math.floor(options.startBid)),
      });
      engine.announce('auction-safe.started', {
        safe: safe.serial,
        item: thing.serial,
        startBid: Math.max(0, Math.floor(options.startBid)),
        buyout: 0,
        minutes: Math.max(1, Math.floor(options.minutes)),
        public: publicOf(safe),
      });
      return true;
    }

    function searchable(): ReturnType<AuctionSafes['searchable']> {
      if (!engine.era.atLeast('ej')) return [];
      return safes().flatMap((serial) => {
        const safe = shard.thing(serial);
        if (!safe?.exists || publicOf(safe) !== undefined) return [];
        const auction = auctionOf(safe);
        const thing = itemOf(auction);
        if (!auction.searchable || !running(auction) || !thing?.exists) return [];
        const price = auction.buyout > 0 ? auction.buyout : auction.current;
        return [{ safe, thing, price, house: houseOf(safe) }];
      });
    }
    const onAuction = (safe: Thing, thing: Thing): boolean =>
      safe.exists &&
      thing.exists &&
      running(auctionOf(safe)) &&
      auctionOf(safe).item === thing.serial;

    /** Whether a house has an auction safe with something on show, an auction running, or a win waiting to be claimed. */
    const activeIn = (house: number): boolean =>
      safes().some((serial) => {
        const safe = shard.thing(serial);
        if (!safe?.exists || publicOf(safe) !== undefined || houseOf(safe) !== house) return false;
        const auction = auctionOf(safe);
        return running(auction) || auction.winner !== undefined || onShow(safe, auction);
      });

    provide('auction-safe', {
      activeIn,
      auctionOf,
      searchable,
      onAuction,
      status,
      endNow,
      placePublic,
      free,
      startPublic,
      placeSafe,
      useSafe,
      placeBid,
      buyNow,
      chopped,
      falling,
      thingMenu,
      mapTooltip,
    } satisfies AuctionSafes & Record<string, unknown>);
  },
  {
    about:
      "Time of Legends' auction safe (Publish 91): a veteran's reward placed in a public house, where its owner auctions an item to bidders paying from the account, with a Buy Now price, three days to claim, and a map to the safe.",
    since: 'tol',
  },
);

type Safes = { placeSafe(deed: Thing, by: Being): void; useSafe(safe: Thing, by: Being): void };
const safes = (by: Being): Safes | undefined => by.engine.service<Safes>('auction-safe');

const deed = item('auction safe deed', {
  graphic: 0x14f0,
  since: 'tol',
  onCreate: (thing) => {
    thing.set('cliloc', 1156371); // Auction Safe
    thing.set('blessed', true);
  },
  onUse: (thing, by) => safes(by)?.placeSafe(thing, by),
});

const safe = item('auction safe', {
  graphic: SAFE,
  alsoGraphics: [0x9c19],
  since: 'tol',
  onCreate: (thing) => thing.set('cliloc', 1156371), // Auction Safe
  onUse: (thing, by) => safes(by)?.useSafe(thing, by),
  tooltip: () => [{ cliloc: 501643 }], // locked down
});

const auctionMap = item('auction map', {
  graphic: MAP,
  name: 'an auction safe map',
  since: 'tol',
  passing: true,
  onCreate: (thing) => thing.set('blessed', true),
  onUse: (thing, by) => {
    if (thing.holder?.is(by)) by.engine.service<Maps>('maps')?.open(thing, by);
  },
  onDrop: (thing, by) => {
    by.tellCliloc(500424); // You destroyed the item.
    thing.remove();
  },
  tooltip: (thing) =>
    thing.engine
      .service<{ mapTooltip(map: Thing): TooltipLine[] }>('auction-safe')
      ?.mapTooltip(thing) ?? [],
});

export default [auctionSafes, deed, safe, auctionMap];
