import {
  client,
  creature,
  item,
  system,
  type Being,
  type Creature,
  type Spot,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import { Sheet, escapeMarkup, previews, sample, windowKind, type Art } from '../_ui/index.ts';
import { foundationOf } from '../housing/_foundations.ts';
import { payIntoAccountOf } from './_bank.ts';
import type { RaceEquipment } from '../people/race-equipment.ts';
import type { EndlessAccounts } from '../social/endless-accounts.ts';

/**
 * Player vendors and player barkeepers, as they are in these eras.
 *
 * A contract of employment (sold by bankers) placed in a public house makes
 * a vendor there: before Age of Shadows by a friend of the house, from it by
 * the house's owner only (1062423), and then no more than the house has
 * room for (ten for a small house up to
 * seventy-eight for a castle). Staff place one anywhere (503248). Nothing is
 * placed on top of another vendor or barkeeper (1062677).
 *
 * Its owner hands it things, or drops them into its pack, and is asked in
 * the speech bar for a price and a description for each (1043303): a number
 * and words after it, or words alone (or Escape) for not for sale, which only
 * a container (empty, or of things that are for sale), or a book, may be
 * (1043301). Each starts at 999 until priced. Within a container that is not
 * for sale each thing is priced on its own; a container that is for sale is
 * sold whole. A container that holds containers is refused (1017381), and
 * from Mondain's Legacy (Publish 51, 27 March 2008) anything insured (1080084).
 *
 * Customers double-click it (or say "vendor browse") to look in its pack;
 * prices show on what is there (1043304 and the others, and the seller's
 * description). "Vendor buy" (or "<name> buy", or Buy on a thing's menu) and
 * a pick: they are shown what it is for, and on OKAY it is theirs, paid from
 * their pack and then their bank, and the gold is the vendor's to hold for
 * its owner. Nothing may be bought in the minute after it was priced
 * (1071949), and nobody banned from the house may shop there.
 *
 * Its owner double-clicks it (or says "vendor status") for its window: what
 * it holds, what it charges and for how long it can go on; to see its goods,
 * change its hair and sex, and (from Age of Shadows on) dress it on its
 * paperdoll, rename it or its shop, collect gold, or dismiss it. From High
 * Seas the window also keeps it out of the vendor search (Opt Out of Search),
 * and from Time of Legends puts gold from the bank in its account (Deposit
 * Gold, up to a million in all; not a commission vendor's, whose account takes
 * no gold, Publish 106). What it was dressed in goes with its goods when it
 * leaves. "Vendor collect" asks how much of what it holds to put
 * in the bank (as much as the bank has room for); "vendor dismiss" lets
 * it go, but not while it holds goods (1038325), and only once its gold is
 * all in the bank; "vendor cycle" turns it to face them.
 *
 * Wages: before Age of Shadows it starts with 1,000 gold in its
 * own account, which gold handed to it adds to, and every game day (two hours)
 * charges 20 gold and a gold more for every 500 its goods come to over 500,
 * from that account first and then from the gold it holds. From Age of
 * Shadows on gold handed to it is held with its takings, and every real day it
 * charges 60 gold and three more for every 500 its goods come to. When it
 * cannot be paid it leaves. Before Age of Shadows what it held is left in a
 * pack where it stood, with the gold it held for its owner. From High Seas
 * (Publish 80, 12 December 2012: "Vendors will now charge their fees
 * incrementally over time, instead of once per day") the day's charge is
 * taken an hour's worth at a time, and a vendor that cannot be paid has "a
 * one-hour grace period before the vendor packs up": it goes on that long,
 * and stays if gold comes to it meanwhile. From Age of
 * Shadows on, in a house: its goods and gold
 * go into the house's moving crate (game/housing/houses.ts) if its owner owns the house,
 * and otherwise into a vendor inventory, kept
 * for seven days for its owner to reclaim from the house sign's menu
 * (Reclaim Vendor Inventory, within five paces: as much as fits goes into
 * their pack and then their bank, and the gold into their bank), after which
 * what is left goes into the house's crate.
 *
 * From Age of Shadows on, bankers also sell:
 * - A vendor rental contract. The owner of a
 *   public house, standing in it, places it on a spot in the house (it counts
 *   against the house's vendors), sets its length (a week, two, three or a
 *   month), its price and whether the landlord would renew it, and offers it
 *   to another player within five paces of it, who has thirty seconds to
 *   accept. Accepting pays the price from the renter's bank into the
 *   landlord's, and the contract becomes the renter's vendor, which works as
 *   any other but is the renter's to run, not the house owner's. When the
 *   rental ends it is renewed, at the landlord's renewal price from the gold
 *   the vendor holds, if both landlord and renter said so; otherwise the
 *   vendor leaves, its goods into a vendor inventory. Its menus: Contract
 *   Options for both (each sets whether they would renew; the landlord also
 *   the renewal price), and for the landlord Collect Rent (what the bank had
 *   no room for when the renter paid) and Terminate Contract (an offer of so
 *   much gold back, which the renter may take: the vendor then leaves).
 * - A commission contract of employment, placed as a contract of employment is: a
 *   vendor that draws no wages but keeps 5.25% of every sale, and whose goods
 *   count against the house's storage.
 *
 * A barkeep contract (from tavern keepers and barkeepers) placed by a house's
 * owner makes a barkeeper, two to a house. It sells drink, food of the inn,
 * and games while it is titled a barkeeper, a waiter, a baker, an innkeeper
 * or a chef, by the trade system's own shop; its owner manages it from its
 * menu (Manage Barkeep): three rumours, each told to whoever says its keyword
 * within three paces; a tip message, told to whoever hands it up to fifty gold
 * (more is refused); its title, from a list; whether male or female;
 * and dismissing it.
 *
 * What is done differently, and what is not here:
 * - Vendors are creatures, saved with the world as every creature is, with
 *   their packs. This system keeps each one's record beside it (its looks,
 *   owner, house, gold, and its prices by the serial of each thing), and its
 *   pack is marked to be saved whatever becomes of the vendor, its goods
 *   being its owner's.
 * - Customising a vendor is its hair, beard and their colours, and whether
 *   male or female (the newer window, which Age of Shadows' vendors
 *   have); the older window's colouring of each piece of clothing is not here.
 * - The teleport out of a house for a vendor managed from outside it is
 *   later than these eras' own vendors, and is left out. The vendor search is
 *   High Seas' (Publish 85.4, March 2014), and its own (vendor-search.ts), which
 *   asks this for every vendor's goods. The commission contract is Endless
 *   Journey's (Publish 106, 2019): the banker offers it from that era on.
 * - From Endless Journey an Endless Journey account has no vendor of its own
 *   (Publish 99: neither placed nor rental vendors; game/social/endless-accounts.ts): it places none, of any contract (1158189), is
 *   offered no rental, and reclaims no expired vendor's goods (1158294).
 * - A vendor's charge counts only what is for sale (a thing not for sale,
 *   priced at -1, does not take a gold off it).
 * - The Vending Penalty, from Mondain's Legacy's Publish 56 (29 October 2008)
 *   until High Seas' Publish 80 abolished it: a thing for sale its owner takes
 *   back off the vendor after its first 30 minutes there and before a day
 *   has passed is marked with what it would have cost for a day (three gold
 *   for every 500 it was priced at; 1080108), and put on a vendor again
 *   that is paid from the vendor's gold (1080109), or the thing is handed
 *   back (1080110). The mark lasts 25 hours (Publish 59: it "should vanish
 *   after 25 hours"). From High Seas it is gone, and any mark on a thing
 *   counts for nothing.
 * - Publish 80's fees for equipped items are moot: these vendors sell only
 *   what is in their pack, not what they wear.
 *
 * Offered as "player-vendors".
 */

const CONTRACT = 0x14f0;
const PACK = 0x0e75;
const GOLD = 0x0eed;
const HAIR_LAYER = 11;
const BEARD_LAYER = 16;
/** How close a customer must be for a vendor to hear them, as the crow flies. */
const HEARING = 3;
/** The most a vendor holds for its owner, and the most a thing may be priced at. */
const MOST_HELD = 1_000_000;
const MOST_PRICE = 175_000_000;
/** The price a thing has until its owner prices it. */
const DEFAULT_PRICE = 999;
/** How long after it was priced a thing may not be bought, in milliseconds. */
const SETTLING_MS = 60_000;
const GAME_DAY_MS = 2 * 3600 * 1000;
const REAL_DAY_MS = 24 * 3600 * 1000;
const HOUR_MS = 3600 * 1000;
/** From High Seas, how long a vendor that cannot be paid goes on before it packs up (Publish 80). */
const UNPAID_GRACE_MS = HOUR_MS;
/** The Vending Penalty (Publish 56): no mark for a thing taken back within this long of being put on, nor after a day; the mark lasts 25 hours (Publish 59). */
const PENALTY_FREE_MS = 30 * 60 * 1000;
const PENALTY_LASTS_MS = 25 * HOUR_MS;
/** From Age of Shadows on, how many vendors each classic house has room for, by its multi. */
const VENDORS_BY_MULTI: Readonly<Record<number, number>> = {
  0x64: 10,
  0x66: 10,
  0x68: 10,
  0x6a: 10,
  0x6c: 10,
  0x6e: 10,
  0xa0: 10,
  0xa2: 10,
  0x98: 14,
  0x9e: 24,
  0x9c: 24,
  0x9a: 24,
  0x74: 28,
  0x76: 28,
  0x78: 28,
  0x8c: 28,
  0x96: 28,
  0x7a: 42,
  0x7c: 52,
  0x7e: 78,
};
const MOST_BARKEEPERS = 2;
/** How long a rental runs: a week, two, three, and a month, with the client's words for each. */
const DURATIONS: readonly [days: number, cliloc: number, words: string][] = [
  [7, 1062361, '1 Week'],
  [14, 1062362, '2 Weeks'],
  [21, 1062363, '3 Weeks'],
  [28, 1062364, '1 Month'],
];
const DAY_MS = 24 * 3600 * 1000;
/** How long a vendor inventory waits for its owner. */
const GRACE_MS = 7 * DAY_MS;
/** What a commission vendor keeps of each sale, in hundredths. */
const COMMISSION = 5.25;
const MOST_RENT = 5_000_000;
const OFFER_SECONDS = 30;

/** The titles a barkeeper may take, and whether it sells food and drink under each. */
const TITLES: readonly [label: string, title: string | undefined, sells: boolean][] = [
  ...['Alchemist', 'Animal Tamer', 'Apothecary', 'Artist'].map(
    (t) => [t, `the ${t.toLowerCase()}`, false] as [string, string, boolean],
  ),
  ['Baker', 'the baker', true],
  ['Bard', 'the bard', false],
  ['Barkeep', 'the barkeeper', true],
  ['Beggar', 'the beggar', false],
  ...['Blacksmith', 'Bounty Hunter', 'Brigand', 'Butler', 'Carpenter'].map(
    (t) => [t, `the ${t.toLowerCase()}`, false] as [string, string, boolean],
  ),
  ['Chef', 'the chef', true],
  ...[
    'Commander',
    'Curator',
    'Drunkard',
    'Farmer',
    'Fisherman',
    'Gambler',
    'Gypsy',
    'Herald',
    'Herbalist',
    'Hermit',
  ].map((t) => [t, `the ${t.toLowerCase()}`, false] as [string, string, boolean]),
  ['Innkeeper', 'the innkeeper', true],
  ...[
    'Jailor',
    'Jester',
    'Librarian',
    'Mage',
    'Mercenary',
    'Merchant',
    'Messenger',
    'Miner',
    'Monk',
    'Noble',
    'Paladin',
    'Peasant',
    'Pirate',
    'Prisoner',
    'Prophet',
    'Ranger',
    'Sage',
    'Sailor',
    'Scholar',
    'Scribe',
    'Sentry',
    'Servant',
    'Shepherd',
    'Soothsayer',
    'Stoic',
    'Storyteller',
    'Tailor',
    'Thief',
    'Tinker',
    'Town Crier',
    'Treasure Hunter',
  ].map((t) => [t, `the ${t.toLowerCase()}`, false] as [string, string, boolean]),
  ['Waiter', 'the waiter', true],
  ...['Warrior', 'Watchman'].map(
    (t) => [t, `the ${t.toLowerCase()}`, false] as [string, string, boolean],
  ),
  ['No Title', undefined, false],
];

/** Hair and beards a vendor may be given, by graphic, with what the client calls each. */
const HAIR: readonly [graphic: number, name: string][] = [
  [0x203b, 'Short'],
  [0x203c, 'Long'],
  [0x203d, 'Ponytail'],
  [0x2044, 'Mohawk'],
  [0x2045, 'Pageboy'],
  [0x2046, 'Buns'],
  [0x2047, 'Afro'],
  [0x2048, 'Receding'],
  [0x2049, 'Two Pig Tails'],
  [0x204a, 'Topknot'],
];
const BEARDS: readonly [graphic: number, name: string][] = [
  [0x203e, 'Long Beard'],
  [0x203f, 'Short Beard'],
  [0x2040, 'Goatee'],
  [0x2041, 'Mustache'],
  [0x204b, 'Medium Short Beard'],
  [0x204c, 'Medium Long Beard'],
  [0x204d, 'Vandyke'],
];
const NAMES = {
  male: [
    'Aaron',
    'Abner',
    'Bram',
    'Cedric',
    'Dorian',
    'Edmund',
    'Felix',
    'Gareth',
    'Hugh',
    'Ivor',
    'Jasper',
    'Kendrick',
    'Lucan',
    'Merrick',
    'Nolan',
    'Osric',
    'Percival',
    'Quentin',
    'Roland',
    'Silas',
    'Tobias',
    'Ulric',
    'Victor',
    'Warren',
  ],
  female: [
    'Adela',
    'Brenna',
    'Celia',
    'Dahlia',
    'Elena',
    'Fiona',
    'Greta',
    'Helena',
    'Ingrid',
    'Juliet',
    'Katrin',
    'Leona',
    'Marian',
    'Nessa',
    'Odette',
    'Petra',
    'Rosalind',
    'Sabine',
    'Tamsin',
    'Una',
    'Vera',
    'Willa',
  ],
} as const;
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)] as T;

/** What is kept of a priced thing in a vendor's pack. */
interface Priced {
  /** In gold; -1 for not for sale, 0 for free. */
  price: number;
  description: string;
  /** When it was priced, in milliseconds since 1970. */
  created: number;
  /** When it was put on the vendor, in milliseconds since 1970, for the Vending Penalty. */
  added?: number;
}

interface Look {
  body: number;
  hue: number;
  hair?: number;
  hairHue: number;
  beard?: number;
  beardHue: number;
}

/** What is kept of each vendor and barkeeper, by its own number. */
interface Record_ extends Look {
  kind: 'vendor' | 'barkeeper';
  owner: number;
  house: number | undefined;
  name: string;
  map: number;
  x: number;
  y: number;
  z: number;
  facing: number;
  // A vendor's
  shop?: string;
  /** Before Age of Shadows: the vendor's own account, which wages are paid from first. */
  account?: number;
  /** The gold it holds for its owner. */
  held?: number;
  /** When its next wages are due, in milliseconds since 1970. */
  nextPay?: number;
  /** From High Seas: the time its wages are paid up to, in milliseconds since 1970, and since when it has been unable to pay them, if it is. */
  paidTo?: number;
  unpaidSince?: number;
  pack?: number;
  prices?: Record<string, Priced>;
  /** A rented vendor's contract: its length (by DURATIONS), what it cost and will cost to renew, who would renew it, the rent the landlord has still to collect, and when it ends. */
  rental?: {
    duration: number;
    price: number;
    renewal: number;
    landlordRenew: boolean;
    renterRenew: boolean;
    gold: number;
    ends: number;
  };
  /** A commission vendor: no wages, a cut of each sale. */
  commission?: true;
  /** From High Seas: its owner has taken its goods out of the vendor search. */
  unsearched?: true;
  /** The clothes it came in are marked as its own, by its number: one placed before owners could dress theirs is not so until it is asked about. */
  outfitted?: true;
  // A barkeeper's
  title?: string;
  rumours?: ({ message: string; keyword: string } | null)[];
  tip?: string;
}

interface Houses {
  owns(by: Being, house: number): boolean;
  befriends(by: Being, house: number): boolean;
  isPublic(house: number): boolean;
  bans(by: Being, house: number): boolean;
  dropInCrate(house: number, thing: Thing | { gold: number }): void;
  banSpotOf(house: number): Required<Spot> | undefined;
}
/** A vendor's goods kept for its owner, by its own number: whose, from which vendor and shop, the hidden pack they are in, its gold, and when it is given up. */
interface Inventory {
  house: number;
  owner: number;
  vendor: string;
  shop: string;
  holder: number;
  gold: number;
  expires: number;
}
interface Bank {
  balance(owner: Being): number;
  takeFromBank(owner: Being, amount: number): boolean;
  depositInBank(owner: Being, amount: number): number;
}
type Menu = { cliloc: number; range: number; enabled?: boolean; run: () => void }[];

// ---- the windows, as the game sends them ---------------------------------------------------------
//
// Each is the game's own window, placed part for part, drawn from a plain view
// of what it shows, its buttons numbered as the game's are (players' macros
// press them). A button numbered 0 is the client's close: pressed, it is
// answered as a right-click is, and each stands for what closing means there.

const BUY_WINDOW = windowKind(0x7d90, import.meta.url, 'player vendor: buy');
const OWNER_WINDOW = windowKind(0x7d91, import.meta.url, "player vendor: the owner's");
const CUSTOMIZE_WINDOW = windowKind(0x7d92, import.meta.url, 'player vendor: customization');
const BARKEEP_WINDOW = windowKind(0x7d93, import.meta.url, 'player barkeeper: customization');
const RECLAIM_WINDOW = windowKind(0x7d94, import.meta.url, 'reclaim vendor inventory');
const RENTAL_WINDOW = windowKind(0x7d95, import.meta.url, 'vendor rental contract');
const OFFER_WINDOW = windowKind(0x7d96, import.meta.url, 'vendor rental offer');
const REFUND_WINDOW = windowKind(0x7d97, import.meta.url, 'vendor rental refund');

/** The new window's light words (15 bits), and the lit choice's. */
const WHITE = 0x7fff;
const LIT = 0x421f;
/** The dark see-through panel of the newer windows. */
const BLACK_TILE = 0xa40;
/** The small arrow buttons of the newer windows, and the round ones. */
const ARROW: Art = [0x15e1, 0x15e5];
const ROUND: Art = [0xfa5, 0xfa7];
const PICK: Art = [4005, 4007];
const BACK: Art = [4014, 4016];

/** What the buy confirmation shows: the thing's description (or none) and its price. */
export interface BuyView {
  description: string;
  price: number;
}

/** "You have agreed to purchase:": OKAY (1) or CANCEL (0). */
export function buySheet(view: BuyView): Sheet<'okay' | 'cancel'> {
  const sheet = new Sheet<'okay' | 'cancel'>({
    width: 400,
    height: 160,
    frame: 0,
    kind: BUY_WINDOW,
    at: [100, 200],
  })
    .panel(100, 10, 300, 150, 5054)
    .cliloc(125, 20, 250, 24, 1019070); // You have agreed to purchase:
  const words = view.description;
  if (words) sheet.text(125, 45, words.length > 27 ? `${words.slice(0, 24)}...` : words, 0);
  else sheet.cliloc(125, 45, 250, 24, 1019072); // an item without a description
  return sheet
    .cliloc(125, 70, 250, 24, 1019071) // for the amount of:
    .text(125, 95, String(view.price), 0)
    .button(250, 130, 'cancel', PICK, { id: 0 })
    .cliloc(282, 130, 100, 24, 1011012) // CANCEL
    .button(120, 130, 'okay', PICK, { id: 1 })
    .cliloc(152, 130, 100, 24, 1011036); // OKAY
}

type OwnerPress =
  | 'goods'
  | 'customize'
  | 'shop'
  | 'name'
  | 'paperdoll'
  | 'collect'
  | 'deposit'
  | 'dismiss'
  | 'search'
  | 'cancel';

/** What the owner's window shows: before Age of Shadows, its gold and wages by game days; from it, by real days, its shop's name and any rental's end. */
export type OwnerView =
  | { older: true; held: number; account: number; perDay: number }
  | {
      older: false;
      held: number;
      perDay: number;
      /** A commission vendor's cut of each sale, in hundredths: no wages. */
      commission?: number;
      shop: string;
      /** How long a rented vendor's contract has to run. */
      rental?: { days: number; hours: number };
      /** From High Seas: whether the vendor search finds its goods. */
      searched?: boolean;
      /** From Time of Legends: gold may be put in its account from the bank. */
      deposits?: boolean;
    };

/** The owner's window: before Age of Shadows the vendor's days of work, from it the newer window on a dark panel. */
export function ownerSheet(view: OwnerView): Sheet<OwnerPress> {
  if (view.older) {
    const days = Math.floor((view.held + view.account) / view.perDay);
    return (
      new Sheet<OwnerPress>({
        width: 555,
        height: 150,
        frame: 0,
        kind: OWNER_WINDOW,
        at: [50, 200],
      })
        .panel(25, 10, 530, 140, 5054)
        .cliloc(425, 25, 120, 20, 1019068) // See goods
        .button(390, 25, 'goods', PICK, { id: 1 })
        .cliloc(425, 48, 120, 20, 1019069) // Customize
        .button(390, 48, 'customize', PICK, { id: 2 })
        .cliloc(425, 72, 120, 20, 1011012) // CANCEL
        .button(390, 71, 'cancel', PICK, { id: 0 })
        .cliloc(40, 72, 260, 20, 1038321) // Gold held for you:
        .text(300, 72, String(view.held), 0)
        .cliloc(40, 96, 260, 20, 1038322) // Gold held in my account:
        .text(300, 96, String(view.account), 0)
        // The client's words for it have changed to a real world day's: the game's own window says it in words.
        .html(40, 120, 260, 20, 'My charge per day is:')
        .text(300, 120, String(view.perDay), 0)
        .cliloc(40, 25, 260, 20, 1038318) // Amount of days I can work:
        .text(300, 25, String(days), 0)
        .cliloc(40, 48, 260, 20, 1038319) // Earth days:
        .text(300, 48, String(Math.floor(days / 12)), 0)
    );
  }
  const sheet = new Sheet<OwnerPress>({
    width: 560,
    height: 240,
    frame: 0,
    kind: OWNER_WINDOW,
    at: [50, 200],
  })
    .panel(25, 10, 530, 220, 0x13be)
    .tiled(35, 20, 510, 200, BLACK_TILE)
    .alpha(35, 20, 510, 200)
    .picture(10, 0, 0x28dc)
    .picture(537, 215, 0x28dc)
    .picture(10, 215, 0x28dc)
    .picture(537, 0, 0x28dc);
  if (view.commission === undefined) {
    if (view.held < view.perDay)
      sheet
        .cliloc(40, 35, 260, 20, 1038320, WHITE) // Gold needed for 1 day of vendor salary:
        .text(300, 35, String(view.perDay - view.held), 0x1f);
    else
      sheet
        .cliloc(40, 35, 260, 20, 1038318, WHITE) // # of days Vendor salary is paid for:
        .text(300, 35, String(Math.floor(view.held / view.perDay)), 0x480);
    sheet
      .cliloc(40, 78, 260, 20, 1038324, WHITE) // My charge per real world day is:
      .text(300, 78, String(view.perDay), 0x480);
  } else
    sheet
      .cliloc(40, 78, 260, 20, 1159157, WHITE) // My commission per sale:
      .text(300, 78, `${view.commission}%`, 0x480);
  sheet
    .cliloc(40, 102, 260, 20, 1038322, WHITE) // Gold held in my account:
    .text(300, 102, String(view.held), 0x480)
    .cliloc(40, 128, 260, 20, 1062509, WHITE) // Shop Name:
    .text(140, 128, view.shop, 0x66d);
  if (view.rental) {
    const { days, hours } = view.rental;
    sheet.text(
      40,
      154,
      `Location rental will expire in ${days} day${days !== 1 ? 's' : ''} and ${hours} hour${hours !== 1 ? 's' : ''}.`,
      0x480,
    );
  }
  // Each from its time on: before it, its place is empty.
  if (view.deposits)
    sheet.button(390, 144, 'deposit', ARROW, { id: 7 }).cliloc(408, 141, 120, 20, 1156104, WHITE); // Deposit Gold
  if (view.searched !== undefined)
    sheet
      .cliloc(40, 181, 260, 20, view.searched ? 1154633 : 1154634, WHITE) // Vendor Search Enabled / Disabled
      .button(390, 182, 'search', ARROW, { id: 9 })
      .cliloc(408, 181, 120, 20, 1154631, WHITE); // Opt Out of Search
  return sheet
    .button(390, 24, 'goods', ARROW, { id: 1 })
    .cliloc(408, 21, 120, 20, 1019068, WHITE) // See goods
    .button(390, 44, 'customize', ARROW, { id: 2 })
    .cliloc(408, 41, 120, 20, 1019069, WHITE) // Customize
    .button(390, 64, 'shop', ARROW, { id: 3 })
    .cliloc(408, 61, 120, 20, 1062434, WHITE) // Rename Shop
    .button(390, 84, 'name', ARROW, { id: 4 })
    .cliloc(408, 81, 120, 20, 3006217, WHITE) // Rename Vendor
    .button(390, 104, 'paperdoll', ARROW, { id: 5 })
    .cliloc(408, 101, 120, 20, 3006123, WHITE) // Open Paperdoll
    .button(390, 124, 'collect', ARROW, { id: 6 })
    .cliloc(408, 121, 120, 20, 1071988, WHITE) // Collect Gold
    .button(390, 162, 'dismiss', ARROW, { id: 8 })
    .cliloc(408, 161, 120, 20, 1071987, WHITE) // Dismiss Vendor
    .button(390, 202, 'cancel', ARROW, { id: 0 })
    .cliloc(408, 201, 120, 20, 1011012, WHITE); // CANCEL
}

/** The hair and beards the customization window offers, each with the client's words for it. */
const HAIR_STYLES: readonly [graphic: number, cliloc: number][] = [
  [0x203b, 1011052], // Short
  [0x203c, 1011053], // Long
  [0x203d, 1011054], // Ponytail
  [0x2044, 1011055], // Mohawk
  [0x2045, 1011047], // Pageboy
  [0x204a, 1011050], // Topknot
  [0x2047, 1011396], // Curly
  [0x2048, 1011048], // Receding
  [0x2049, 1011049], // 2-tails
];
const BEARD_STYLES: readonly [graphic: number, cliloc: number][] = [
  [0x2041, 1011062], // Mustache
  [0x203f, 1011060], // Short beard
  [0x204b, 1015321], // Short Beard & Moustache
  [0x203e, 1011061], // Long beard
  [0x204c, 1015322], // Long Beard & Moustache
  [0x2040, 1015323], // Goatee
  [0x204d, 1011401], // Vandyke
];

type CustomizePress =
  | { hair: number }
  | { beard: number }
  | 'nohair'
  | 'hairhue'
  | 'nobeard'
  | 'beardhue'
  | 'sex'
  | 'close';

/**
 * The vendor customization window (the newer one, which Age of Shadows'
 * vendors have): hair, a man's beard, their colours, man or woman. The
 * game's window changes a vendor's race too, which is not here.
 */
export function customizeSheet(view: { female: boolean }): Sheet<CustomizePress> {
  const sheet = new Sheet<CustomizePress>({
    width: 370,
    height: 370,
    frame: 0x13be,
    kind: CUSTOMIZE_WINDOW,
    at: [50, 50],
  })
    .tiled(10, 10, 350, 20, BLACK_TILE)
    .tiled(10, 40, 350, 20, BLACK_TILE)
    .tiled(10, 70, 350, 260, BLACK_TILE)
    .tiled(10, 340, 350, 20, BLACK_TILE)
    .alpha(10, 10, 350, 350)
    .cliloc(10, 12, 350, 18, 1011356, WHITE) // <center>VENDOR CUSTOMIZATION MENU</center>
    .cliloc(10, 42, 150, 18, 1062459, LIT); // <CENTER>HAIR</CENTER>
  HAIR_STYLES.forEach(([graphic, cliloc], i) =>
    sheet
      .button(10, 70 + i * 20, { hair: graphic }, ROUND, { id: 0x100 | i })
      .cliloc(45, 72 + i * 20, 110, 18, cliloc, WHITE),
  );
  const after = HAIR_STYLES.length;
  sheet
    .button(10, 70 + after * 20, 'nohair', [0xfb1, 0xfb3], { id: 2 })
    .cliloc(45, 72 + after * 20, 110, 18, 1011403, WHITE) // Remove
    .button(10, 70 + (after + 1) * 20, 'hairhue', ROUND, { id: 3 })
    .cliloc(45, 72 + (after + 1) * 20, 110, 18, 1011402, WHITE); // Color
  if (view.female)
    sheet
      .button(160, 290, 'sex', ROUND, { id: 1 })
      .cliloc(195, 292, 160, 18, 1015327, WHITE) // Male
      .cliloc(195, 312, 160, 18, 1015328, LIT); // Female
  else {
    sheet.cliloc(160, 42, 210, 18, 1062460, LIT); // <CENTER>BEARD</CENTER>
    BEARD_STYLES.forEach(([graphic, cliloc], i) =>
      sheet
        .button(160, 70 + i * 20, { beard: graphic }, ROUND, { id: 0x200 | i })
        .cliloc(195, 72 + i * 20, 160, 18, cliloc, WHITE),
    );
    const beards = BEARD_STYLES.length;
    sheet
      .button(160, 70 + beards * 20, 'nobeard', [0xfb1, 0xfb3], { id: 4 })
      .cliloc(195, 72 + beards * 20, 160, 18, 1011403, WHITE) // Remove
      .button(160, 70 + (beards + 1) * 20, 'beardhue', ROUND, { id: 5 })
      .cliloc(195, 72 + (beards + 1) * 20, 160, 18, 1011402, WHITE) // Color
      .cliloc(195, 292, 160, 18, 1015327, LIT) // Male
      .button(160, 310, 'sex', ROUND, { id: 1 })
      .cliloc(195, 312, 160, 18, 1015328, WHITE); // Female
  }
  return sheet.button(10, 340, 'close', ROUND, { id: 0 }).cliloc(45, 342, 305, 18, 1060675, WHITE); // CLOSE
}

/** What the barkeeper's menu shows: its three rumours and its tip message. */
export interface BarkeepView {
  rumours: readonly ({ message: string; keyword: string } | null)[];
  tip: string | undefined;
}

type BarkeepPress =
  | { rumour: number }
  | { forget: number }
  | 'tip'
  | 'notip'
  | 'title'
  | 'sex'
  | 'dismiss'
  | 'back'
  | 'keep';

/** The barkeeper's windows' frame: the stone border, its corner bottles, the title and the foot. */
function barkeepFrame<T>(sheet: Sheet<T>): Sheet<T> {
  sheet.page(0).panel(30, 40, 585, 410, 5054);
  for (const [x, y, picture] of [
    [30, 40, 9251],
    [180, 40, 9251],
    [30, 40, 9253],
    [30, 130, 9253],
    [598, 40, 9255],
    [598, 130, 9255],
    [30, 433, 9257],
    [180, 433, 9257],
    [30, 40, 9250],
    [598, 40, 9252],
    [598, 433, 9258],
    [30, 433, 9256],
  ] as const)
    sheet.picture(x, y, picture);
  for (const [x, y, graphic] of [
    [30, 40, 6816],
    [30, 125, 6817],
    [30, 233, 6817],
    [30, 341, 6817],
    [580, 40, 6814],
    [588, 125, 6815],
    [588, 233, 6815],
    [588, 341, 6815],
  ] as const)
    sheet.item(x, y, graphic);
  return sheet;
}

/** How far the barkeeper's windows reach, their words' boxes and all: they have no frame of their own. */
const BARKEEP_SIZE = [750, 480] as const;

/** The barkeeper's menu's numbers for its buttons, as the game's: each of a sort (0 the controls, 1 a message changed, 2 one removed, 3 the tip changed, 4 removed, 5 the appearance) and its place among them. */
const barkeepButton = (sort: number, index = 0): number => 1 + index * 6 + sort;

/** The game's own words of the barkeeper's windows, in the game's markup: what a player typed made safe for it. */
const said = (words: string): string => escapeMarkup(words);

/**
 * The barkeeper's menu (BARKEEP CUSTOMIZATION MENU), its pages turned by the
 * client: Message Control (a message and keyword added, changed or removed,
 * the tip message changed or deleted), Customize your barkeep (its title,
 * man or woman), and Dismiss your barkeep, asked again. The game's window
 * changes its clothes too (Appearance), which is not here.
 */
export function barkeepSheet(view: BarkeepView): Sheet<BarkeepPress> {
  const sheet = barkeepFrame(
    new Sheet<BarkeepPress>({
      width: BARKEEP_SIZE[0],
      height: BARKEEP_SIZE[1],
      frame: 0,
      kind: BARKEEP_WINDOW,
    }),
  )
    .panel(183, 25, 280, 30, 5054)
    .picture(180, 25, 10460)
    .picture(434, 25, 10460)
    .picture(560, 20, 1417)
    .html(223, 32, 200, 40, 'BARKEEP CUSTOMIZATION MENU')
    .panel(243, 433, 150, 30, 5054)
    .picture(240, 433, 10460)
    .picture(375, 433, 10460);
  const back = (page: number): void =>
    void sheet.turn(338, 437, page, BACK).html(290, 440, 35, 40, 'Back');
  // The categories.
  sheet
    .page(1)
    .turn(130, 120, 2, PICK)
    .html(170, 120, 200, 40, 'Message Control')
    .turn(130, 200, 8, PICK)
    .html(170, 200, 200, 40, 'Customize your barkeep')
    .turn(130, 280, 3, PICK)
    .html(170, 280, 200, 40, 'Dismiss your barkeep')
    .button(338, 437, 'back', BACK, { id: 0 })
    .html(290, 440, 35, 40, 'Back')
    .item(574, 43, 5360);
  // Message Control.
  sheet
    .page(2)
    .turn(130, 120, 4, PICK)
    .html(170, 120, 380, 20, 'Add or change a message and keyword')
    .turn(130, 200, 5, PICK)
    .html(170, 200, 380, 20, 'Remove a message and keyword from your barkeep')
    .turn(130, 280, 6, PICK)
    .html(170, 280, 380, 20, "Add or change your barkeeper's tip message")
    .turn(130, 360, 7, PICK)
    .html(170, 360, 380, 20, 'Delete your barkeepers tip message');
  back(1);
  sheet.item(580, 46, 4030);
  // Dismiss, asked again.
  sheet
    .page(3)
    .html(170, 160, 380, 20, 'Are you sure you want to dismiss your barkeeper?')
    .button(205, 280, 'dismiss', PICK, { id: barkeepButton(0) })
    .html(240, 280, 100, 20, 'Yes')
    .button(395, 280, 'keep', PICK, { id: 0 })
    .html(430, 280, 100, 20, 'No');
  back(1);
  sheet.item(574, 43, 5360).item(584, 34, 6579);
  // A message and keyword changed, or removed.
  const rumours = (
    page: number,
    heading: [x: number, words: string],
    press: 'rumour' | 'forget',
  ) => {
    sheet.page(page).html(heading[0], 60, 500, 25, heading[1]);
    for (let i = 0; i < 3; i++) {
      const rumour = view.rumours[i] ?? null;
      sheet
        .html(100, 70 + i * 120, 50, 20, 'Message')
        .html(
          100,
          90 + i * 120,
          450,
          40,
          rumour?.message ? said(rumour.message) : 'No current message',
          {
            back: true,
          },
        )
        .html(100, 130 + i * 120, 50, 20, 'Keyword')
        .html(100, 150 + i * 120, 450, 40, rumour?.keyword ? said(rumour.keyword) : 'None', {
          back: true,
        })
        .button(60, 90 + i * 120, press === 'rumour' ? { rumour: i } : { forget: i }, PICK, {
          id: barkeepButton(press === 'rumour' ? 1 : 2, i),
        });
    }
    back(2);
    sheet.item(580, 46, 4030);
  };
  rumours(4, [250, 'Add or change a message'], 'rumour');
  rumours(5, [190, 'Choose the message you would like to remove'], 'forget');
  // The tip message changed, or removed.
  const tip = (page: number, heading: string, press: 'tip' | 'notip') => {
    sheet
      .page(page)
      .html(250, 95, 500, 20, heading)
      .html(100, 190, 50, 20, 'Message')
      .html(100, 210, 450, 40, view.tip ? said(view.tip) : 'No current message', { back: true })
      .button(60, 210, press, PICK, { id: barkeepButton(press === 'tip' ? 3 : 4) });
    back(2);
    sheet.item(580, 46, 4030);
  };
  tip(6, 'Change this tip message', 'tip');
  tip(7, 'Remove this tip message', 'notip');
  // Customize your barkeep.
  sheet
    .page(8)
    .button(130, 120, 'title', PICK, { id: barkeepButton(5, 0) })
    .html(170, 120, 120, 20, 'Title')
    .button(130, 280, 'sex', PICK, { id: barkeepButton(5, 2) })
    .html(170, 280, 120, 20, 'Male / Female');
  back(1);
  return sheet.item(580, 44, 4033);
}

/** How many titles to a page of the title window. */
const TITLES_PER_PAGE = 20;

/** The barkeeper's titles, twenty to a page the client turns (More Job Titles), each numbered from 2; a title marked with a plate of food sells food and drink. Back (1) returns to its menu. */
export function titlesSheet(): Sheet<{ title: number } | 'back'> {
  const sheet = barkeepFrame(
    new Sheet<{ title: number } | 'back'>({
      width: BARKEEP_SIZE[0],
      height: BARKEEP_SIZE[1],
      frame: 0,
      kind: BARKEEP_WINDOW,
    }),
  )
    .picture(560, 20, 1417)
    .item(580, 44, 4033)
    .panel(183, 25, 280, 30, 5054)
    .picture(180, 25, 10460)
    .picture(434, 25, 10460)
    .html(223, 32, 200, 40, 'BARKEEP CUSTOMIZATION MENU')
    .panel(243, 433, 150, 30, 5054)
    .picture(240, 433, 10460)
    .picture(375, 433, 10460)
    .picture(80, 398, 2151)
    .item(72, 406, 2543)
    .html(110, 412, 180, 25, 'sells food and drink')
    // Back, the same on every page: drawn once, for them all.
    .button(338, 437, 'back', BACK, { id: 1 })
    .html(290, 440, 35, 40, 'Back');
  const pages = Math.ceil(TITLES.length / TITLES_PER_PAGE);
  for (let page = 0; page < pages; page++) {
    sheet.page(1 + page).html(430, 70, 180, 25, `Page ${page + 1} of ${pages}`);
    for (let count = 0; count < TITLES_PER_PAGE; count++) {
      const i = page * TITLES_PER_PAGE + count;
      const entry = TITLES[i];
      if (!entry) break;
      const [label, , sells] = entry;
      const x = Math.floor(count / 10) * 260;
      const y = (count % 10) * 30;
      sheet
        .button(80 + x, 100 + y, { title: i }, PICK, { id: 2 + i })
        .html(120 + x, 100 + y, sells ? 148 : 180, 25, label, { back: true });
      if (sells) sheet.picture(270 + x, 98 + y, 2151).item(262 + x, 106 + y, 2543);
    }
    sheet.turn(340, 400, 1 + ((page + 1) % pages), PICK).html(380, 400, 180, 25, 'More Job Titles');
  }
  return sheet;
}

/** What Reclaim Vendor Inventory shows: each of the house's inventories, the hours left, and whether it is the viewer's to take. */
export interface ReclaimView {
  inventories: readonly { id: string; shop: string; vendor: string; hours: number; own: boolean }[];
}

/** Reclaim Vendor Inventory: a row for each, with a button for the viewer's own. */
export function reclaimSheet(view: ReclaimView): Sheet<{ reclaim: string }> {
  const count = view.inventories.length;
  const sheet = new Sheet<{ reclaim: string }>({
    width: 420,
    height: 50 + 20 * count,
    frame: 0x13be,
    kind: RECLAIM_WINDOW,
    at: [50, 50],
  })
    .tiled(10, 10, 400, 20, BLACK_TILE)
    .cliloc(15, 10, 200, 20, 1062435, WHITE) // Reclaim Vendor Inventory
    .cliloc(330, 10, 50, 20, 1062465, WHITE); // Expires
  if (count > 0) sheet.tiled(10, 40, 400, 20 * count, BLACK_TILE);
  view.inventories.forEach((one, i) => {
    const y = 40 + 20 * i;
    if (one.own) sheet.button(10, y, { reclaim: one.id }, ROUND, { id: i + 1 });
    sheet
      .text(45, y, `${one.shop} (${one.vendor})`, 0x481)
      .text(320, y, String(one.hours), 0x481)
      .cliloc(350, y, 50, 20, 1062466, WHITE); // hour(s)
  });
  return sheet;
}

/** Which of the rental windows: the contract carried or placed, the offer, or a rented vendor's Contract Options for its landlord or renter. */
export type RentalLook = 'unlocked' | 'locked' | 'offer' | 'landlord' | 'renter';

/** What a rental window shows. */
export interface RentalView {
  look: RentalLook;
  /** By DURATIONS. */
  duration: number;
  price: number;
  renewal: number;
  landlord: string;
  renter: string;
  landlordRenew: boolean;
  renterRenew: boolean;
}

type RentalPress =
  | { duration: number }
  | 'price'
  | 'accept'
  | 'decline'
  | 'landlord'
  | 'renter'
  | 'offer'
  | 'renewal';

/**
 * The Vendor Rental Contract, on the scroll: the landlord, its length (a
 * page the client turns to choose another, the contract's own), its price,
 * and whether it renews; offered, "I accept!" or "No thanks, I decline."
 * (not to be closed); a rented vendor's, its renewal price and renter too.
 */
export function rentalSheet(view: RentalView): Sheet<RentalPress> {
  const { look } = view;
  const contract = look === 'unlocked' || look === 'locked';
  const sheet = new Sheet<RentalPress>({
    // As far as its widest words' boxes reach: the scroll is a picture, and the window has no frame of its own.
    width: 500,
    height: 365,
    frame: 0,
    kind: look === 'offer' ? OFFER_WINDOW : RENTAL_WINDOW,
    at: [100, 100],
    ...(look === 'offer' ? { closable: false } : {}),
  })
    .page(0)
    .picture(0, 0, 0x1f40)
    .tiled(20, 37, 300, 308, 0x1f42)
    .picture(20, 325, 0x1f43)
    .picture(35, 8, 0x39)
    .tiled(65, 8, 257, 10, 0x3a)
    .picture(290, 8, 0x3b)
    .tiled(70, 55, 230, 2, 0x23c5)
    .picture(32, 33, 0x2635)
    .cliloc(70, 35, 270, 20, 1062353, 0x1) // Vendor Rental Contract
    .page(1);
  if (look !== 'unlocked')
    sheet
      .picture(65, 60, 0x827)
      .cliloc(79, 58, 270, 20, 1062370, 0x1) // Landlord:
      .text(150, 58, view.landlord, 0x64)
      .tiled(70, 80, 230, 2, 0x23c5);
  if (contract) sheet.turn(30, 96, 2, ARROW);
  const length = DURATIONS[view.duration] ?? DURATIONS[0]!;
  sheet
    .cliloc(50, 95, 150, 20, 1062354, 0x1) // Contract Length
    .cliloc(230, 95, 270, 20, length[1], 0x1);
  if (contract) sheet.button(30, 116, 'price', ARROW, { id: 1 });
  sheet
    .cliloc(50, 115, 150, 20, 1062356, 0x1) // Price Per Rental
    .text(230, 115, view.price > 0 ? String(view.price) : 'FREE', 0x64)
    .tiled(50, 160, 250, 2, 0x23bf);
  if (look === 'offer')
    sheet
      .button(67, 180, 'accept', [0x482, 0x483], { id: 2 })
      .cliloc(100, 180, 270, 20, 1049011, 0x28) // I accept!
      .button(67, 210, 'decline', [0x47f, 0x480], { id: 0 })
      .cliloc(100, 210, 270, 20, 1049012, 0x28); // No thanks, I decline.
  else {
    sheet.picture(49, 170, 0x61).cliloc(60, 170, 250, 20, 1062355, 0x1); // Renew On Expiration?
    if (look !== 'renter') sheet.button(30, 192, 'landlord', ARROW, { id: 3 });
    sheet
      .cliloc(85, 190, 250, 20, 1062359, 0x1) // Landlord:
      .cliloc(230, 190, 270, 20, view.landlordRenew ? 1049717 : 1049718, 0x1); // YES / NO
    if (look === 'renter') sheet.button(30, 212, 'renter', ARROW, { id: 4 });
    sheet
      .cliloc(85, 210, 250, 20, 1062360, 0x1) // Renter:
      .cliloc(230, 210, 270, 20, view.renterRenew ? 1049717 : 1049718, 0x1); // YES / NO
    const renews = !contract && view.landlordRenew && view.renterRenew;
    sheet
      .picture(49, 233, renews ? 0x939 : 0x938)
      .cliloc(70, 230, 250, 20, renews ? 1062482 : 1062483, 0x1); // Contract WILL (NOT) renew
  }
  sheet.tiled(30, 283, 257, 30, 0x5d).picture(285, 283, 0x5e).picture(20, 288, 0x232c);
  if (look === 'locked')
    sheet.button(67, 295, 'offer', ARROW, { id: 5 }).cliloc(85, 294, 270, 20, 1062358, 0x28); // Offer Contract To Someone
  else if (look === 'landlord' || look === 'renter') {
    if (look === 'landlord') sheet.button(30, 250, 'renewal', [0x15e1, 0x15e1], { id: 6 });
    sheet
      .cliloc(85, 250, 250, 20, 1062499, 0x1) // Renewal Price
      .text(230, 250, String(view.renewal), 0x64)
      .cliloc(60, 294, 270, 20, 1062369, 0x1) // Renter:
      .text(120, 293, view.renter, 0x64);
  }
  if (contract) {
    sheet.page(2);
    DURATIONS.forEach(([, cliloc], i) =>
      sheet
        .button(30, 76 + i * 20, { duration: i }, ARROW, { id: 0x10 | i })
        .cliloc(50, 75 + i * 20, 150, 20, cliloc, 0x1),
    );
  }
  return sheet;
}

/** What the refund offer shows. */
export interface RefundView {
  vendor: string;
  shop: string;
  amount: number;
}

/** The landlord's offer of a refund for ending the rental now: agree (1) or keep the vendor (0). */
export function refundSheet(view: RefundView): Sheet<'agree' | 'keep'> {
  return new Sheet<'agree' | 'keep'>({
    width: 420,
    height: 320,
    frame: 0x13be,
    kind: REFUND_WINDOW,
    at: [50, 50],
  })
    .tiled(10, 10, 400, 300, BLACK_TILE)
    .alpha(10, 10, 400, 300)
    .cliloc(10, 10, 400, 150, 1062501, { color: WHITE, scroll: true }) // The landlord for this vendor is offering you a partial refund...
    .cliloc(10, 180, 150, 20, 1062508, WHITE) // Vendor Name:
    .text(160, 180, view.vendor, 0x480)
    .cliloc(10, 200, 150, 20, 1062509, WHITE) // Shop Name:
    .text(160, 200, view.shop, 0x480)
    .cliloc(10, 220, 150, 20, 1062510, WHITE) // Refund Amount:
    .text(160, 220, String(view.amount), 0x480)
    .button(10, 268, 'agree', ROUND, { id: 1 })
    .cliloc(45, 268, 350, 20, 1062511, WHITE) // Agree, and dismiss vendor
    .button(10, 288, 'keep', ROUND, { id: 0 })
    .cliloc(45, 288, 350, 20, 1062512, WHITE); // No, I want to keep my vendor
}

const rentalSample: RentalView = {
  look: 'locked',
  duration: 1,
  price: 1000,
  renewal: 1000,
  landlord: sample.name(1),
  renter: sample.name(2),
  landlordRenew: true,
  renterRenew: false,
};

previews(
  'player vendor',
  {
    'buy, described': {
      draw: () => buySheet({ description: 'a fine blade', price: 500 }),
    },
    'buy, a long description': () =>
      buySheet({ description: 'a very finely wrought silver candelabrum', price: 175_000_000 }),
    'buy, no description': () => buySheet({ description: '', price: 20 }),
    'owner, before Age of Shadows': {
      draw: () => ownerSheet({ older: true, held: 500, account: 980, perDay: 21 }),
      leads: { customize: 'customize, a man' },
    },
    'owner, wages paid': {
      draw: () => ownerSheet({ older: false, held: 1200, perDay: 63, shop: 'Fine Blades' }),
      leads: { customize: 'customize, a man' },
    },
    'owner, wages owed, rented': () =>
      ownerSheet({
        older: false,
        held: 20,
        perDay: 63,
        shop: sample.name(3),
        rental: { days: 1, hours: 5 },
      }),
    'owner, Time of Legends': {
      draw: () =>
        ownerSheet({
          older: false,
          held: 1200,
          perDay: 63,
          shop: 'Fine Blades',
          searched: true,
          deposits: true,
        }),
      leads: { customize: 'customize, a man' },
    },
    'owner, commission': () =>
      ownerSheet({
        older: false,
        held: 948,
        perDay: 0,
        commission: COMMISSION,
        shop: '',
        searched: false,
      }),
    'customize, a man': {
      draw: () => customizeSheet({ female: false }),
      leads: { sex: 'customize, a woman' },
    },
    'customize, a woman': {
      draw: () => customizeSheet({ female: true }),
      leads: { sex: 'customize, a man' },
    },
  },
  {
    description:
      "A player vendor's windows: the buy confirmation, the owner's window (before and from Age of Shadows) and the customization menu.",
    file: import.meta.url,
  },
);

previews(
  'player barkeeper',
  {
    'no messages': {
      draw: () => barkeepSheet({ rumours: [null, null, null], tip: undefined }),
      leads: { title: 'titles' },
    },
    'messages and a tip': {
      draw: () =>
        barkeepSheet({
          rumours: [
            { message: 'The orcs are coming!', keyword: 'orcs' },
            null,
            { message: sample.words(1), keyword: 'news' },
          ],
          tip: 'The mayor is a fraud.',
        }),
      leads: { title: 'titles' },
    },
    titles: { draw: () => titlesSheet(), leads: { back: 'no messages' } },
  },
  {
    description:
      "A player barkeeper's menu (messages, tip, title, dismissing it) and its titles, three pages the client turns.",
    file: import.meta.url,
  },
);

previews(
  'vendor rental',
  {
    'contract, carried': { draw: () => rentalSheet({ ...rentalSample, look: 'unlocked' }) },
    'contract, placed': {
      draw: () => rentalSheet(rentalSample),
      leads: { offer: 'offer' },
    },
    offer: () => rentalSheet({ ...rentalSample, look: 'offer' }),
    "landlord's options": () =>
      rentalSheet({ ...rentalSample, look: 'landlord', renterRenew: true }),
    "renter's options": () => rentalSheet({ ...rentalSample, look: 'renter', price: 0 }),
    refund: () => refundSheet({ vendor: sample.name(2), shop: 'Fine Blades', amount: 100 }),
    'reclaim, none': () => reclaimSheet({ inventories: [] }),
    reclaim: () =>
      reclaimSheet({
        inventories: [
          { id: '1', shop: 'Fine Blades', vendor: sample.name(4), hours: 160, own: true },
          { id: '2', shop: sample.name(5), vendor: sample.name(6), hours: 3, own: false },
        ],
      }),
  },
  {
    description:
      'Vendor rentals: the contract carried and placed (its length on a page of its own), the offer to a renter, Contract Options for landlord and renter, the refund offer, and Reclaim Vendor Inventory at the house sign.',
    file: import.meta.url,
  },
);

const outfit = (
  more: readonly (readonly [number, number, number])[],
): readonly (readonly [number, number, number])[] => [
  [0x1efd, 5, 0x3b9], // a fancy shirt
  [0x1539, 4, 0x3b9], // long pants
  [0x170b, 3, 0x0], // boots
  ...more,
];

const playerVendor = creature('player vendor', {
  name: 'a vendor',
  bodies: [400, 401],
  hue: 0x83ea,
  hits: [100, 100],
  damage: [1, 1],
  aggroRange: 0,
  invulnerable: true,
  wears: outfit([
    [0x1541, 10, 0x3b9],
    [0x1515, 20, 0x3b9],
  ]), // a body sash, a cloak
});

const playerBarkeeper = creature('player barkeeper', {
  name: 'the barkeeper',
  bodies: [400],
  hue: 0x83f4,
  hits: [100, 100],
  damage: [1, 1],
  aggroRange: 0,
  invulnerable: true,
  wears: outfit([[0x153b, 12, 0x5c]]), // a half apron
  // Sold only under a title of the inn (see the rule on buying below).
  sells: [
    { item: 0x099f, price: 7, stock: 20 }, // bottle of ale
    { item: 0x09c7, price: 7, stock: 20 }, // bottle of wine
    { item: 0x099b, price: 7, stock: 20 }, // bottle of liquor
    { item: 0x09c8, price: 13, stock: 20 }, // jug of cider
    { item: 0x09f0, price: 7, stock: 20 }, // pitcher of milk
    { item: 0x1f95, price: 11, stock: 20 }, // pitcher of ale
    { item: 0x1f97, price: 11, stock: 20 }, // pitcher of cider
    { item: 0x1f99, price: 11, stock: 20 }, // pitcher of liquor
    { item: 0x1f9b, price: 11, stock: 20 }, // pitcher of wine
    { item: 0x1f9d, price: 11, stock: 20 }, // pitcher of water
    { item: 'chessboard', price: 2, stock: 20 },
    { item: 'checkerboard', price: 2, stock: 20 },
    { item: 0x0e1c, price: 2, stock: 20 }, // backgammon
    { item: 0x0fa7, price: 2, stock: 20 }, // dice
  ],
});

/** A vendor rental contract: placed in a public house by its owner, and offered to a renter. */
const rentalContract = item('vendor rental contract', {
  name: 'a vendor rental contract',
  graphic: CONTRACT,
  hue: 0x672,
  since: 'aos',
  reach: 5,
  onUse: (deed, by) =>
    by.engine
      .service<{ useContract(contract: Thing, by: Being): void }>('player-vendors')
      ?.useContract(deed, by),
  tooltip: (deed) =>
    typeof deed.data['offeree'] === 'string'
      ? [{ cliloc: 1062368, args: deed.data['offeree'] }]
      : [], // Being Offered To ~1_NAME~
});

/** A commission contract of employment: a vendor paid by commission. */
const commissionContract = item('commission contract of employment', {
  name: 'a commission contract of employment',
  graphic: CONTRACT,
  hue: 0x672,
  // Publish 106 (2019), Endless Journey's.
  since: 'ej',
  onUse: (deed, by) =>
    by.engine
      .service<{
        place(deed: Thing, by: Being, kind: 'vendor' | 'barkeeper', commission?: boolean): void;
      }>('player-vendors')
      ?.place(deed, by, 'vendor', true),
});

const contract = item('contract of employment', {
  name: 'a contract of employment',
  graphic: CONTRACT,
  onUse: (deed, by) =>
    by.engine
      .service<{ place(deed: Thing, by: Being, kind: 'vendor' | 'barkeeper'): void }>(
        'player-vendors',
      )
      ?.place(deed, by, 'vendor'),
});

const barkeepContract = item('barkeep contract', {
  name: 'a barkeep contract',
  graphic: CONTRACT,
  onCreate: (deed) => deed.set('blessed', true),
  onUse: (deed, by) =>
    by.engine
      .service<{ place(deed: Thing, by: Being, kind: 'vendor' | 'barkeeper'): void }>(
        'player-vendors',
      )
      ?.place(deed, by, 'barkeeper'),
});

const vendors = system(
  'player-vendors',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    every,
    after,
    onSpeech,
    onGive,
    onUseBeing,
    onLogin,
    onHandle,
    forbid,
    on,
  }) => {
    const aos = (): boolean => engine.era.atLeast('aos');
    const records = (): Record<string, Record_> =>
      store.get<Record<string, Record_>>('vendors') ?? {};
    const keep = (id: number, record: Record_ | undefined): void => {
      const all = { ...records() };
      if (record) all[id] = record;
      else delete all[id];
      store.set('vendors', all);
    };
    const nextId = (): number => {
      const id = store.get<number>('next') ?? 1;
      store.set('next', id + 1);
      return id;
    };
    const idOf = (who: Being): number | undefined =>
      typeof who.data['playerVendor'] === 'number'
        ? (who.data['playerVendor'] as number)
        : undefined;
    const recordOf = (who: Being): Record_ | undefined => {
      const id = idOf(who);
      return id === undefined ? undefined : records()[id];
    };
    const update = (who: Being, change: (record: Record_) => void): void => {
      const id = idOf(who);
      const record = id === undefined ? undefined : records()[id];
      if (id === undefined || !record) return;
      const copy = structuredClone(record);
      change(copy);
      keep(id, copy);
    };
    const isVendor = (who: Being): boolean => recordOf(who)?.kind === 'vendor';
    const isBarkeeper = (who: Being): boolean => recordOf(who)?.kind === 'barkeeper';
    const live = (): Creature[] =>
      engine.creaturesWith('playerVendor').filter((one) => idOf(one) !== undefined);
    const bank = (): Bank | undefined => use<Bank>('trade');
    const houses = (): Houses | undefined => use<Houses>('houses');
    /** Whether someone is held to Endless Journey's free account's limits: no vendor of their own, placed or rented (Publish 99; game/social/endless-accounts.ts). */
    const endless = (who: Being): boolean =>
      use<EndlessAccounts>('endless-accounts')?.isEndless(who) === true;

    /** Who may run it: staff; before Age of Shadows whoever placed it; from it the house's owner; a rented vendor its renter. */
    function isOwner(vendor: Being, who: Being): boolean {
      const record = recordOf(vendor);
      if (!record || !who.isPlayer) return false;
      if (who.isStaff) return true;
      if (record.rental) return who.serial === record.owner;
      if (record.kind === 'vendor' && aos() && record.house !== undefined)
        return houses()?.owns(who, record.house) ?? who.serial === record.owner;
      return who.serial === record.owner;
    }

    // ---- what is in a vendor's pack, and its prices -------------------------------

    const packOf = (vendor: Being): Thing | undefined => vendor.pack;
    /** The vendor whose pack a thing is in, however deep, if it is in one. */
    function vendorHolding(thing: Thing): Being | undefined {
      const holder = thing.holder;
      if (!holder || holder.isPlayer || !isVendor(holder)) return undefined;
      const pack = packOf(holder);
      return pack && thing.isWithin(pack) ? holder : undefined;
    }
    /** What a thing in a vendor's pack is priced at, if it is one of its goods: in the pack itself, or in a container there that is not for sale. */
    function pricing(vendor: Being, thing: Thing): Priced | undefined {
      const record = recordOf(vendor);
      const pack = packOf(vendor);
      if (!record || !pack || !thing.isWithin(pack) || thing.serial === pack.serial)
        return undefined;
      const parent = thing.container;
      if (!parent) return undefined;
      if (parent.serial !== pack.serial) {
        const outer = pricing(vendor, parent);
        if (!outer || outer.price >= 0) return undefined;
      }
      return record.prices?.[thing.serial] ?? { price: DEFAULT_PRICE, description: '', created: 0 };
    }
    function setPrice(
      vendor: Being,
      thing: Thing,
      price: number,
      description: string,
      created = Date.now(),
    ): void {
      update(vendor, (record) => {
        const added = record.prices?.[thing.serial]?.added ?? Date.now();
        record.prices = {
          ...(record.prices ?? {}),
          [thing.serial]: { price, description, created, added },
        };
      });
    }
    /** The vendor's goods: what is priced and still in its pack. What is no longer there is forgotten. */
    function goods(vendor: Being): { thing: Thing; priced: Priced }[] {
      const record = recordOf(vendor);
      const pack = packOf(vendor);
      if (!record || !pack) return [];
      const found: { thing: Thing; priced: Priced }[] = [];
      const look = (inside: Thing, depth: number): void => {
        for (const thing of inside.contents()) {
          const priced = pricing(vendor, thing);
          if (!priced) continue;
          found.push({ thing, priced });
          if (priced.price < 0 && depth < 8) look(thing, depth + 1);
        }
      };
      look(pack, 0);
      const known = new Set(found.map(({ thing }) => String(thing.serial)));
      if (Object.keys(record.prices ?? {}).some((serial) => !known.has(serial))) {
        update(vendor, (copy) => {
          copy.prices = Object.fromEntries(
            Object.entries(copy.prices ?? {}).filter(([serial]) => known.has(serial)),
          );
        });
      }
      return found;
    }
    /** What its goods come to, for its wages. */
    const worth = (vendor: Being): number =>
      goods(vendor).reduce((sum, { priced }) => sum + Math.max(0, priced.price), 0);
    /** Before Age of Shadows: its charge each game day. From it: each real day. */
    function charge(vendor: Being): number {
      if (recordOf(vendor)?.commission) return 0;
      const total = worth(vendor);
      return aos()
        ? 60 + Math.floor(total / 500) * 3
        : 20 + Math.floor(Math.max(0, total - 500) / 500);
    }
    const payInterval = (): number => (aos() ? REAL_DAY_MS : GAME_DAY_MS);
    const highSeas = (): boolean => engine.era.atLeast('hs');

    /**
     * From High Seas (Publish 80): the day's charge taken an hour's worth at a time, as much of it
     * as has come due since it was last paid. A vendor that cannot pay has an hour's grace, and
     * stays if gold comes to it meanwhile. True if its hour is up and it must pack up.
     */
    function payAsItGoes(vendor: Being, record: Record_, now: number): boolean {
      // Paid until now by the older reckoning: a day's wages are paid a day in arrears.
      const paidTo = record.paidTo ?? (record.nextPay ?? now) - REAL_DAY_MS;
      const perDay = charge(vendor);
      const held = record.held ?? 0;
      const owed = Math.floor((perDay * Math.max(0, now - paidTo)) / REAL_DAY_MS);
      if (now - paidTo < HOUR_MS || owed < 1) {
        if (record.paidTo === undefined) update(vendor, (copy) => void (copy.paidTo = paidTo));
        return record.unpaidSince !== undefined && now - record.unpaidSince >= UNPAID_GRACE_MS;
      }
      const pay = Math.min(owed, held);
      // Paid up to as far as the gold went; unpaid from the moment it ran out.
      const paidUntil = paidTo + Math.floor((pay * REAL_DAY_MS) / perDay);
      const since = pay < owed ? (record.unpaidSince ?? paidUntil) : undefined;
      update(vendor, (copy) => {
        copy.held = held - pay;
        copy.paidTo = paidUntil;
        if (since !== undefined) copy.unpaidSince = since;
        else delete copy.unpaidSince;
        delete copy.nextPay;
      });
      if (pay > 0)
        engine.announce('player-vendor.paid', {
          id: idOf(vendor),
          vendor: vendor.name,
          wages: pay,
        });
      return since !== undefined && now - since >= UNPAID_GRACE_MS;
    }
    const thingName = (thing: Thing): string => thing.givenName ?? `#${thing.label}`;

    /** Asks the owner for a thing's price and description, in the speech bar. */
    function askPrice(vendor: Being, owner: Being, thing: Thing): void {
      owner.tellCliloc(1043303, undefined, { args: thingName(thing) }); // Type in a price and description for ~1_ITEM~ (ESC=not for sale)
      owner.promptThen((text) => {
        if (vendor.gone || !thing.exists || !pricing(vendor, thing) || !isOwner(vendor, owner))
          return;
        const said = (text ?? '').trim();
        // A number first is the price, and what follows it the description; words alone are a description of something not for sale.
        const first = /^[^ ,]*/.exec(said)?.[0] ?? '';
        const numeric = text !== undefined && /^-?\d+$/.test(first);
        const price = numeric ? Number(first) : -1;
        const description = (numeric ? said.slice(first.length + 1) : said).trim().slice(0, 200);
        settle(vendor, owner, thing, price, description);
      });
    }
    function settle(
      vendor: Being,
      owner: Being,
      thing: Thing,
      wanted: number,
      description: string,
    ): void {
      let price = wanted;
      if (price < 0) {
        // Not for sale: only a container or a book.
        if (thing.isContainer) {
          // Only an empty one: what is put in it afterwards is then priced thing by thing.
          if (thing.contents().length > 0) {
            owner.tellCliloc(1043299, vendor); // To be not for sale, all items in a container must be for sale.
            return keepDescription(vendor, thing, description);
          }
        } else if (!isBook(thing)) {
          owner.tellCliloc(1043301, vendor); // Only the following may be made not-for-sale: books, containers, keyrings, and items in for-sale containers.
          return keepDescription(vendor, thing, description);
        }
        price = -1;
      } else if (price > MOST_PRICE) {
        price = MOST_PRICE;
        owner.tellCliloc(1071986); // You cannot price items above 175,000,000 gold...
      }
      setPrice(vendor, thing, price, description);
    }
    function keepDescription(vendor: Being, thing: Thing, description: string): void {
      const now = pricing(vendor, thing);
      if (now) setPrice(vendor, thing, now.price, description, now.created);
    }
    /**
     * A book, which may be not for sale: a book written in, a bulk order book
     * (game/features/bulk-orders/books.ts) or a recipe book
     * (game/crafting/recipe-books.ts), whose deeds or scrolls are priced and
     * sold one by one.
     */
    const isBook = (thing: Thing): boolean =>
      thing.kind === 'book' ||
      thing.kind === 'bulk order book' ||
      thing.kind === 'recipe book' ||
      thing.data['book'] !== undefined;

    // ---- placing ---------------------------------------------------------------

    function occupied(at: Spot): boolean {
      return engine
        .beingsNear(at, 0)
        .some((one) => idOf(one) !== undefined && Math.abs(one.z - (at.z ?? 0)) <= 16);
    }
    /** A rental contract on a spot. */
    const contractAt = (at: Spot): boolean =>
      shard
        .thingsAt(at)
        .some(
          (thing) =>
            thing.kind === 'vendor rental contract' &&
            thing.fixed &&
            Math.abs((thing.spot?.z ?? 0) - (at.z ?? 0)) <= 16,
        );

    function place(deed: Thing, by: Being, kind: 'vendor' | 'barkeeper', commission = false): void {
      if (!by.pack || !deed.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      if (endless(by)) return by.tellCliloc(1158189); // Endless Journey accounts cannot use this feature.
      const house = engine.houseAt(by);
      if (by.isStaff) {
        by.tellCliloc(503248); // Your godly powers allow you to place this vendor whereever you wish.
        return void make(deed, by, kind, house?.serial);
      }
      if (kind === 'barkeeper') {
        if (!house || !houses()?.owns(by, house.serial))
          return by.tell('You are not the full owner of this house.');
        if (
          live().filter(
            (one) => recordOf(one)?.kind === 'barkeeper' && recordOf(one)?.house === house.serial,
          ).length >= MOST_BARKEEPERS
        )
          return by.tellCliloc(1062490); // That action would exceed the maximum number of barkeeps for this house.
      } else {
        if (!house) return by.tellCliloc(503240); // Vendors can only be placed in houses.
        if (!aos() && !houses()?.befriends(by, house.serial)) return by.tellCliloc(503242); // You must ask the owner of this building to name you a friend...
        if (aos() && !houses()?.owns(by, house.serial)) return by.tellCliloc(1062423); // Only the house owner can directly place vendors...
        if (!houses()?.isPublic(house.serial) || !roomFor(house.serial))
          return by.tellCliloc(503241); // You cannot place this vendor or barkeep. Make sure the house is public and has sufficient storage available.
      }
      if (occupied(by)) return by.tellCliloc(1062677); // You cannot place a vendor or barkeep at this location.
      if (contractAt(by)) return by.tellCliloc(1062678); // You cannot place a vendor or barkeep on top of a rental contract!
      make(deed, by, kind, house.serial, commission ? { commission: true } : undefined);
    }
    /** Whether a house has room for another vendor: before Age of Shadows always; from it, by its kind. */
    function roomFor(house: number): boolean {
      const room = vendorRoom(house);
      return room === undefined || room.used < room.most;
    }
    /**
     * From Age of Shadows, a house's vendors and the most it may have, as its
     * sign's Vendor Count shows them: its vendors, the rental contracts
     * standing in it and from High Seas its stewards
     * (game/features/cleanup-britannia/index.ts); the most by its kind, and as
     * much more as its storage is raised (a fifth from Mondain's Legacy, two
     * fifths from High Seas). Before it there is no such count.
     */
    function vendorRoom(house: number): { used: number; most: number } | undefined {
      if (!aos()) return undefined;
      const multi = engine.house(house)?.multi;
      const kind =
        multi === undefined ? 0 : (VENDORS_BY_MULTI[multi] ?? foundationOf(multi)?.vendors ?? 0);
      const bonus = engine.era.atLeast('hs') ? 1.4 : engine.era.atLeast('ml') ? 1.2 : 1;
      const stewards =
        use<{ stewardsIn?(house: number): number }>('cleanup-britannia')?.stewardsIn?.(house) ?? 0;
      const vendors = live().filter(
        (one) => recordOf(one)?.kind === 'vendor' && recordOf(one)?.house === house,
      ).length;
      return {
        used: vendors + contractsIn(house).length + stewards,
        most: Math.floor(kind * bonus),
      };
    }

    function make(
      deed: Thing,
      by: Being,
      kind: 'vendor' | 'barkeeper',
      house: number | undefined,
      extra?: Partial<Record_>,
      at0?: Required<Spot>,
    ): Creature | undefined {
      const at = at0 ?? { map: by.map, x: by.x, y: by.y, z: by.z };
      const made = engine.makeCreature(
        kind === 'vendor' ? 'playervendor' : 'playerbarkeeper',
        at,
        0,
      );
      if (!made) return undefined;
      const female = kind === 'vendor' && Math.random() < 0.5;
      // A random skin and hair: a skin hue, a hair of any style in a hair colour, and for a man half the time a beard of the same.
      const hairHue = 0x44e + Math.floor(Math.random() * 0x30);
      const beard = !female && Math.random() < 0.5 ? pick(BEARDS)[0] : undefined;
      const look: Look = {
        body: female ? 401 : 400,
        hue: kind === 'vendor' ? 0x83ea + Math.floor(Math.random() * 0x30) : 0x83f4,
        hair: pick(HAIR)[0],
        hairHue,
        ...(beard ? { beard } : {}),
        beardHue: hairHue,
      };
      const id = nextId();
      const record: Record_ = {
        kind,
        owner: by.serial,
        house,
        name: pick(female ? NAMES.female : NAMES.male),
        map: at.map,
        x: at.x,
        y: at.y,
        z: at.z,
        facing: by.facing & 7,
        ...look,
        ...(kind === 'vendor'
          ? {
              shop: 'Shop Not Yet Named',
              account: aos() ? 0 : 1000,
              held: aos() ? 3 : 0,
              nextPay: Date.now() + payInterval(),
              prices: {},
            }
          : { title: 'the barkeeper', rumours: [null, null, null] }),
        ...(extra ?? {}),
      };
      if (record.commission) delete record.nextPay;
      made.data['playerVendor'] = id;
      // The clothes it comes in are its own: only what its owner dresses it in goes back to them.
      for (const { thing } of made.worn()) thing.set('vendorOutfit', id);
      record.outfitted = true;
      if (kind === 'vendor') {
        const pack = made.dress(PACK, client.layers.backpack);
        // A vendor's pack has no weight limit.
        pack.setHolds(1_000_000);
        pack.keep();
        record.pack = pack.serial;
      }
      keep(id, record);
      dressAsKept(made, record);
      deed.remove();
      if (kind === 'vendor') made.say('Ah! it feels good to be working again.');
      engine.announce('player-vendor.placed', {
        id,
        kind,
        owner: engine.describe(by),
        house: house ?? null,
        map: at.map,
        x: at.x,
        y: at.y,
        z: at.z,
        ...(record.rental ? { rented: true } : {}),
        ...(record.commission ? { commission: true } : {}),
      });
      return made;
    }

    /** Gives a vendor the name, body, colour and hair its record says, and faces it as it was. */
    function dressAsKept(made: Creature, record: Record_): void {
      made.rename(
        record.kind === 'barkeeper' && record.title
          ? `${record.name} ${record.title}`
          : record.name,
      );
      made.setBody(record.body);
      made.setHue(record.hue);
      for (const { thing, layer } of made.worn())
        if (layer === HAIR_LAYER || layer === BEARD_LAYER) thing.remove();
      if (record.hair) made.dress(record.hair, HAIR_LAYER, { hue: record.hairHue });
      if (record.beard && record.body === 400)
        made.dress(record.beard, BEARD_LAYER, { hue: record.beardHue });
      made.face(record.facing);
      made.redraw();
    }

    // ---- buying ------------------------------------------------------------------

    function mayShop(vendor: Being, who: Being): boolean {
      const record = recordOf(vendor);
      if (!record || who.dead || vendor.map !== who.map || who.distanceTo(vendor) > 18)
        return false;
      if (
        record.house !== undefined &&
        !isOwner(vendor, who) &&
        houses()?.bans(who, record.house)
      ) {
        who.tellCliloc(1062674); // You can't shop from this home as you have been banned from this establishment.
        return false;
      }
      return true;
    }

    function tryToBuy(thing: Thing, buyer: Being): void {
      const vendor = vendorHolding(thing);
      if (!vendor || !mayShop(vendor, buyer)) return;
      if (isOwner(vendor, buyer)) return buyer.tellCliloc(503212, vendor); // You own this shop, just take what you want.
      const priced = pricing(vendor, thing);
      if (!priced) return buyer.tellCliloc(503216, vendor); // You can't buy that.
      if (priced.price < 0) return buyer.tellCliloc(503202, vendor); // This item is not for sale.
      if (priced.created + SETTLING_MS > Date.now()) return buyer.tellCliloc(1071949); // You cannot buy this item right now. Please wait one minute and try again.
      buySheet({ description: priced.description, price: priced.price }).showThen(
        buyer,
        (answer) => {
          if (answer?.pressed !== 'okay') return buyer.tellCliloc(503207); // Cancelled purchase.
          buy(vendor, buyer, thing, priced);
        },
      );
    }

    /** The purchase agreed to: `agreed` is what the buyer was shown, and a thing priced again since is not sold at a price they never saw. */
    function buy(vendor: Being, buyer: Being, thing: Thing, agreed: Priced): void {
      if (vendor.gone || !mayShop(vendor, buyer)) return;
      if (isOwner(vendor, buyer)) return buyer.tellCliloc(503212, vendor);
      vendor.say(buyer.name);
      const priced = thing.exists ? pricing(vendor, thing) : undefined;
      if (
        !priced ||
        priced.price < 0 ||
        priced.price !== agreed.price ||
        priced.created !== agreed.created
      )
        return buyer.tellCliloc(503216, vendor); // You can't buy that.
      const pack = buyer.pack;
      const purse = pack?.gold ?? 0;
      const banked = bank()?.balance(buyer) ?? 0;
      if (purse + banked < priced.price) return buyer.tellCliloc(503205, vendor); // You cannot afford this item.
      // As it is, with all it holds: a full bag sold whole must fit as the bag it is.
      if (!pack || !pack.canHold(thing)) return buyer.tellCliloc(503204, vendor); // You do not have room in your backpack for this.
      const fromPurse = Math.min(purse, priced.price);
      if (fromPurse > 0) pack.takeGold(fromPurse);
      if (priced.price > fromPurse) bank()?.takeFromBank(buyer, priced.price - fromPurse);
      thing.putIn(pack);
      // A commission vendor keeps its cut.
      const cut = recordOf(vendor)?.commission ? Math.trunc((priced.price * COMMISSION) / 100) : 0;
      update(vendor, (record) => {
        record.held = Math.min(Number.MAX_SAFE_INTEGER, (record.held ?? 0) + priced.price - cut);
        if (record.prices) delete record.prices[thing.serial];
      });
      buyer.refreshStatus();
      buyer.tellCliloc(503201); // You take the item.
      engine.announce('player-vendor.sold', {
        id: idOf(vendor),
        vendor: vendor.name,
        buyer: engine.describe(buyer),
        price: priced.price,
        item: { serial: thing.serial, itemId: thing.graphic, amount: thing.amount },
      });
    }

    function openPack(vendor: Being, who: Being): void {
      const pack = packOf(vendor);
      if (!pack) return;
      who.tellCliloc(isOwner(vendor, who) ? 1010642 : 503208, vendor); // Take a look at my/your goods.
      who.lookIn(pack);
    }

    // ---- gold ----------------------------------------------------------------------

    /** Puts so much of what a vendor holds into its owner's bank. How much went in. */
    function giveGold(vendor: Being, to: Being, amount: number): number {
      const record = recordOf(vendor);
      if (!record || amount <= 0) return 0;
      const held = record.held ?? 0;
      if (amount > held) {
        to.tellCliloc(1071950, vendor, { args: String(held) }); // I'm sorry, but I'm only holding ~1_VAL~ gold for you.
        return 0;
      }
      const given = bank()?.depositInBank(to, amount) ?? 0;
      update(vendor, (copy) => void (copy.held = held - given));
      const left = held - given;
      if (given === 0)
        to.tellCliloc(1070755, vendor); // Your bank box cannot hold the gold you are requesting. I will keep the gold until you can take it.
      else if (amount > given)
        to.tellCliloc(1070756, vendor); // I can only give you part of the gold now...
      else if (left > 0)
        to.tellCliloc(1042639, vendor); // Your gold has been transferred.
      else to.tellCliloc(503234, vendor); // All the gold I have been carrying for you has been deposited into your bank account.
      return given;
    }

    function collect(vendor: Being, owner: Being): void {
      const held = recordOf(vendor)?.held ?? 0;
      if (held <= 0) return owner.tellCliloc(503215, vendor); // I am holding no gold for you.
      owner.tellCliloc(1079008, vendor, { args: String(held) }); // How much of the ~1_gold~ gold that I'm holding would you like?
      owner.tellCliloc(1079007); // Enter the amount of gold you wish to withdraw (ESC = CANCEL):
      owner.promptThen((text) => {
        if (vendor.gone || !isOwner(vendor, owner)) return;
        const amount = /^\s*\d+\s*$/.test(text ?? '') ? Number(text) : 0;
        if (amount <= 0) return owner.tellCliloc(1071951, vendor); // Very well. I will hold on to the money for now then.
        giveGold(vendor, owner, amount);
      });
    }

    function dismiss(vendor: Being, by: Being): void {
      const record = recordOf(vendor);
      if (!record) return;
      if (record.kind === 'vendor') {
        if ((packOf(vendor)?.contents().length ?? 0) > 0) return by.tellCliloc(1038325, vendor); // You cannot dismiss me while I am holding your goods.
        if ((record.held ?? 0) > 0) {
          giveGold(vendor, by, record.held ?? 0);
          if ((recordOf(vendor)?.held ?? 0) > 0) return;
        }
      }
      leave(vendor, 'dismissed');
    }

    /** Marks the clothes of one placed before owners could dress theirs, before anyone does: all it wears is its own. */
    function markOutfit(vendor: Being): void {
      const record = recordOf(vendor);
      if (!record || record.outfitted) return;
      for (const { thing } of vendor.worn()) thing.set('vendorOutfit', idOf(vendor));
      update(vendor, (copy) => void (copy.outfitted = true));
    }

    /** What its owner has dressed a vendor in, over the clothes it came with. */
    const dressedIn = (vendor: Being): Thing[] => {
      markOutfit(vendor);
      return vendor
        .worn()
        .filter(
          ({ thing, layer }) =>
            layer !== HAIR_LAYER &&
            layer !== BEARD_LAYER &&
            layer !== client.layers.backpack &&
            thing.data['vendorOutfit'] !== idOf(vendor),
        )
        .map(({ thing }) => thing);
    };

    /**
     * Takes a vendor out of the world: what it held, goods and the gold it
     * held for its owner, left in a pack where it stood (as before
     * Age of Shadows, and here from it too: see above). From Time of Legends
     * the gold goes to its owner's account instead, and a rented vendor's
     * uncollected rent to its landlord's (account gold, Publish 90). The rent
     * of a rented vendor whose house is gone is left in the pack too.
     */
    function leave(vendor: Being, why: 'dismissed' | 'unpaid' | 'homeless' | 'rental'): void {
      const id = idOf(vendor);
      const record = recordOf(vendor);
      if (id === undefined || !record) return;
      const pack = packOf(vendor);
      const things = [...(pack?.contents() ?? []), ...dressedIn(vendor)];
      const held = record.held ?? 0;
      const house =
        record.house !== undefined && engine.house(record.house) !== undefined
          ? record.house
          : undefined;
      // A rented vendor gone, however it went: the rent the landlord has not collected goes into the house's crate, from Time of Legends to the landlord's account.
      const rent = record.rental?.gold ?? 0;
      if (rent > 0 && house !== undefined) {
        const landlord = engine.house(house)?.owner;
        if (!(landlord !== undefined && payIntoAccountOf(engine, landlord, rent, 'vendor')))
          houses()?.dropInCrate(house, { gold: rent });
      }
      // With the house gone there is neither crate nor landlord to be found: the rent is left with what the vendor held, where it stood.
      const stray = house === undefined ? rent : 0;
      // From Age of Shadows on, a vendor sent away in a house: its goods and gold into the crate or a vendor inventory.
      if (aos() && house !== undefined && (why === 'unpaid' || why === 'rental')) {
        // From Time of Legends what the vendor held goes to its owner's account (account gold).
        const banked = held > 0 && payIntoAccountOf(engine, record.owner, held, 'vendor');
        const gold = banked ? 0 : held;
        if (things.length > 0 || gold > 0) {
          const owner = shard.being(record.owner);
          if (owner && houses()?.owns(owner, house) && !owner.isStaff) {
            for (const thing of things) houses()?.dropInCrate(house, thing);
            if (gold > 0) houses()?.dropInCrate(house, { gold });
          } else keepInventory(house, record, things, gold);
        }
      } else if (things.length > 0 || held > 0 || stray > 0) {
        // From Time of Legends what it held goes to its owner's account, and only its goods into the pack.
        const banked = held > 0 && payIntoAccountOf(engine, record.owner, held, 'vendor');
        const left =
          things.length > 0 || (held > 0 && !banked) || stray > 0
            ? shard.create(PACK, { map: vendor.map, x: vendor.x, y: vendor.y, z: vendor.z })
            : undefined;
        if (left) {
          for (const thing of things) thing.putIn(left);
          let gold = (banked ? 0 : held) + stray;
          while (gold > 0) {
            const part = gold < 5000 ? gold : Math.min(gold, 1_000_000);
            if (part < 5000) left.add(GOLD, part);
            else left.add('bank check')?.set('worth', part);
            gold -= part;
          }
        }
      }
      pack?.keep(false);
      keep(id, undefined);
      engine.announce('player-vendor.left', {
        id,
        kind: record.kind,
        vendor: vendor.name,
        owner: record.owner,
        why,
      });
      engine.remove(vendor);
    }

    // ---- an owner deleted -------------------------------------------------------------

    // A vendor or barkeeper whose owner's character is deleted is let go as one that cannot be paid:
    // in a house, from Age of Shadows, its goods go into a vendor inventory and in time the house's
    // moving crate, and from Time of Legends what it held to the account it was of; otherwise all of
    // it is left in a pack where it stood. A renter deleted ends their rental the same way.
    on('character.deleted', (event) => {
      const serial = Number(event['serial']);
      if (!Number.isInteger(serial)) return;
      for (const vendor of live()) if (recordOf(vendor)?.owner === serial) leave(vendor, 'unpaid');
    });

    // ---- wages ---------------------------------------------------------------------

    every(60, () => {
      const now = Date.now();
      for (const vendor of live()) {
        let record = recordOf(vendor);
        if (!record) continue;
        // A vendor whose house is gone leaves.
        if (record.house !== undefined && engine.house(record!.house) === undefined) {
          leave(vendor, 'homeless');
          continue;
        }
        // A rental at its end: renewed if both would and the vendor holds the renewal, or the vendor leaves.
        if (record.rental && record.rental.ends <= now) {
          const rental = record.rental;
          const renewal = rental.renewal;
          if (rental.landlordRenew && rental.renterRenew && (record.held ?? 0) >= renewal) {
            update(vendor, (copy) => {
              copy.held = (copy.held ?? 0) - renewal;
              copy.rental = {
                ...rental,
                gold: rental.gold + renewal,
                price: renewal,
                ends: now + (DURATIONS[rental.duration]?.[0] ?? 7) * DAY_MS,
              };
            });
            engine.announce('player-vendor.renewed', {
              id: idOf(vendor),
              vendor: vendor.name,
              price: renewal,
            });
            record = recordOf(vendor)!;
          } else {
            leave(vendor, 'rental');
            continue;
          }
        }
        if (record.kind !== 'vendor' || record.commission) continue;
        if (highSeas()) {
          if (payAsItGoes(vendor, record, now)) leave(vendor, 'unpaid');
          continue;
        }
        if ((record.nextPay ?? now) > now) continue;
        const pay = charge(vendor);
        const account = aos() ? 0 : (record.account ?? 0);
        const held = record.held ?? 0;
        if (pay > account + held) {
          leave(vendor, 'unpaid');
          continue;
        }
        update(vendor, (copy) => {
          const fromAccount = Math.min(account, pay);
          if (!aos()) copy.account = account - fromAccount;
          copy.held = held - (pay - fromAccount);
          copy.nextPay = now + payInterval();
        });
        engine.announce('player-vendor.paid', {
          id: idOf(vendor),
          vendor: vendor.name,
          wages: pay,
        });
      }
    });

    // ---- the owner's windows ---------------------------------------------------------

    function ownerWindow(vendor: Being, owner: Being): void {
      const record = recordOf(vendor);
      if (!record) return;
      const perDay = charge(vendor);
      const held = record.held ?? 0;
      const left = record.rental ? Math.max(0, record.rental.ends - Date.now()) : undefined;
      const view: OwnerView =
        !record.commission && !aos()
          ? { older: true, held, account: record.account ?? 0, perDay }
          : {
              older: false,
              held,
              perDay,
              ...(record.commission ? { commission: COMMISSION } : {}),
              shop: record.shop ?? '',
              ...(highSeas() ? { searched: !record.unsearched } : {}),
              ...(engine.era.atLeast('tol') && !record.commission ? { deposits: true } : {}),
              ...(left !== undefined
                ? {
                    rental: {
                      days: Math.floor(left / DAY_MS),
                      hours: Math.floor((left % DAY_MS) / 3600_000),
                    },
                  }
                : {}),
            };
      ownerSheet(view).showThen(owner, (answer) => {
        if (vendor.gone || !isOwner(vendor, owner)) return;
        switch (answer?.pressed) {
          case 'goods':
            return openPack(vendor, owner);
          case 'customize':
            return customize(vendor, owner);
          case 'shop':
            owner.tellCliloc(1062433); // Enter a new name for your shop (20 chars max):
            return owner.promptThen((text) => renamed(vendor, owner, text, 'shop'));
          case 'name':
            owner.tellCliloc(1062494); // Enter a new name for your vendor (20 characters max):
            return owner.promptThen((text) => renamed(vendor, owner, text, 'name'));
          case 'paperdoll':
            return owner.showPaperdoll(vendor);
          case 'collect':
            return collect(vendor, owner);
          case 'deposit':
            return depositGold(vendor, owner);
          case 'dismiss':
            return dismiss(vendor, owner);
          case 'search':
            update(vendor, (copy) => {
              if (copy.unsearched) delete copy.unsearched;
              else copy.unsearched = true;
            });
            return ownerWindow(vendor, owner);
        }
      });
    }

    /** From Time of Legends: gold from its owner's bank into its account, to fund its services. */
    function depositGold(vendor: Being, owner: Being): void {
      owner.tellCliloc(1156105); // Enter the amount of gold you wish to deposit (ESC = CANCEL):
      owner.promptThen((text) => {
        const record = vendor.gone ? undefined : recordOf(vendor);
        if (!record || record.commission || !isOwner(vendor, owner) || owner.dead) return;
        const amount = /^\s*\d+\s*$/.test(text ?? '') ? Number(text) : 0;
        if (amount <= 0 || amount > (bank()?.balance(owner) ?? 0)) return owner.tellCliloc(1155867); // The amount entered is invalid. Verify that there are sufficient funds to complete this transaction.
        if ((record.held ?? 0) + amount > MOST_HELD) return owner.tellCliloc(1062671); // That would exceed your vendors account limit (1 million gold).
        if (!bank()?.takeFromBank(owner, amount)) return owner.tellCliloc(1155867);
        update(vendor, (copy) => void (copy.held = (copy.held ?? 0) + amount));
        owner.tellCliloc(503210, vendor); // I'll take that to fund my services.
      });
    }

    /** A name of up to twenty letters, spaces, hyphens and apostrophes. */
    function renamed(
      vendor: Being,
      owner: Being,
      text: string | undefined,
      what: 'shop' | 'name',
    ): void {
      if (text === undefined || vendor.gone || !isOwner(vendor, owner)) return;
      const name = text.trim();
      if (!/^[A-Za-z][A-Za-z '-]{0,19}$/.test(name)) return owner.tellCliloc(501173, vendor); // That name is disallowed.
      update(vendor, (record) => {
        if (what === 'shop') record.shop = name;
        else record.name = name;
      });
      if (what === 'name') {
        (vendor as Creature).rename(name);
        owner.tellCliloc(1062496); // Your vendor has been renamed.
      }
      ownerWindow(vendor, owner);
    }

    /** Hair, beard and their colours, and whether male or female. */
    function customize(vendor: Being, owner: Being): void {
      const record = recordOf(vendor);
      if (!record) return;
      const male = record.body === 400;
      customizeSheet({ female: !male }).showThen(owner, (answer) => {
        if (!answer || vendor.gone || !isOwner(vendor, owner)) return;
        const what = answer.pressed;
        const restyle = (change: (copy: Record_) => void): void => {
          update(vendor, change);
          const now = recordOf(vendor);
          if (now) dressAsKept(vendor as Creature, now);
        };
        if (what === 'close')
          return void vendor.say(
            pick(['Thank you!', 'I feel like a new person!', 'Do I look good?']),
          );
        if (typeof what === 'object')
          restyle((copy) => {
            if ('hair' in what) copy.hair = what.hair;
            else if (male) copy.beard = what.beard;
          });
        else if (what === 'nohair') restyle((copy) => void (copy.hair = undefined));
        else if (what === 'nobeard') restyle((copy) => void (copy.beard = undefined));
        else if (what === 'sex')
          restyle((copy) => {
            copy.body = copy.body === 400 ? 401 : 400;
            copy.name = pick(copy.body === 401 ? NAMES.female : NAMES.male);
            if (copy.body === 401) delete copy.beard;
          });
        else if (what === 'hairhue' || what === 'beardhue') {
          return owner.pickHue(
            what === 'hairhue' ? (record.hair ?? HAIR[0]![0]) : (record.beard ?? BEARDS[0]![0]),
            (hue) => {
              if (!vendor.gone && isOwner(vendor, owner))
                restyle(
                  (copy) =>
                    void (what === 'hairhue' ? (copy.hairHue = hue) : (copy.beardHue = hue)),
                );
              customize(vendor, owner);
            },
          );
        }
        customize(vendor, owner);
      });
    }

    // ---- barkeepers ------------------------------------------------------------------

    function manageBarkeeper(keeper: Being, owner: Being): void {
      const record = recordOf(keeper);
      if (!record) return;
      const rumours = record.rumours ?? [null, null, null];
      barkeepSheet({ rumours, tip: record.tip }).showThen(owner, (answer) => {
        if (!answer || keeper.gone || !isOwner(keeper, owner)) return;
        const pressed = answer.pressed;
        const what =
          typeof pressed === 'object' ? ('rumour' in pressed ? 'rumour' : 'forget') : pressed;
        const index =
          typeof pressed === 'object' ? ('rumour' in pressed ? pressed.rumour : pressed.forget) : 0;
        if (what === 'rumour') {
          keeper.say('Say what news you would like me to tell our guests.');
          return owner.promptThen((message) => {
            if (keeper.gone || !isOwner(keeper, owner)) return;
            update(keeper, (copy) => {
              const list = copy.rumours ?? [null, null, null];
              list[index] = {
                message: (message ?? '').slice(0, 130),
                keyword: list[index]?.keyword ?? '',
              };
              copy.rumours = list;
            });
            keeper.say('What keyword should a guest say to me to get this news?');
            owner.promptThen((keyword) => {
              if (keeper.gone || !isOwner(keeper, owner)) return;
              update(keeper, (copy) => {
                const list = copy.rumours ?? [null, null, null];
                list[index] = {
                  message: list[index]?.message ?? '',
                  keyword: (keyword ?? '').slice(0, 130),
                };
                copy.rumours = list;
              });
              keeper.say("I'll pass on the message.");
            });
          });
        }
        if (what === 'forget') {
          return update(keeper, (copy) => {
            const list = copy.rumours ?? [null, null, null];
            list[index] = null;
            copy.rumours = list;
          });
        }
        if (what === 'tip') {
          keeper.say('Say what you want me to tell guests when they give me a good tip.');
          return owner.promptThen((tip) => {
            if (keeper.gone || !isOwner(keeper, owner)) return;
            update(keeper, (copy) => void (copy.tip = (tip ?? '').slice(0, 130)));
            keeper.say("I'll say that to anyone who gives me a good tip.");
          });
        }
        if (what === 'notip') return update(keeper, (copy) => void delete copy.tip);
        if (what === 'sex') {
          update(keeper, (copy) => {
            copy.body = copy.body === 400 ? 401 : 400;
            copy.name = pick(copy.body === 401 ? NAMES.female : NAMES.male);
            if (copy.body === 401) delete copy.beard;
          });
          const now = recordOf(keeper);
          return void (now && dressAsKept(keeper as Creature, now));
        }
        if (what === 'title') return chooseTitle(keeper, owner);
        // Asked again on a page of the window's own: Yes.
        if (what === 'dismiss') return leave(keeper, 'dismissed');
      });
    }

    function chooseTitle(keeper: Being, owner: Being): void {
      titlesSheet().showThen(owner, (answer) => {
        const pressed = answer?.pressed;
        const chosen = typeof pressed === 'object' ? TITLES[pressed.title] : undefined;
        if (!chosen || keeper.gone || !isOwner(keeper, owner))
          return manageBarkeeper(keeper, owner);
        update(keeper, (copy) => {
          if (chosen[1] === undefined) delete copy.title;
          else copy.title = chosen[1];
        });
        const now = recordOf(keeper);
        if (now) dressAsKept(keeper as Creature, now);
      });
    }

    /** Whether a barkeeper sells, under its title: one of the inn's. */
    const sellsFood = (keeper: Being): boolean =>
      TITLES.some(([, title, sells]) => sells && title === recordOf(keeper)?.title);

    // A barkeeper titled otherwise does not sell.
    forbid('buy', (buyer, vendor) =>
      isBarkeeper(vendor) && !sellsFood(vendor) ? 'I have nothing to sell thee.' : undefined,
    );

    // ---- what is heard, given and double-clicked -------------------------------------

    onSpeech((speaker, text, keywords) => {
      if (!speaker.isPlayer || speaker.dead) return;
      const said = text.trim().toLowerCase();
      for (const keeper of speaker.nearby(HEARING)) {
        const record = recordOf(keeper);
        if (record?.kind !== 'barkeeper') continue;
        if (/\bnews\b/.test(said)) {
          const crier = use<{ news?(): readonly string[] | undefined }>('town-crier');
          const lines = crier?.news?.();
          if (!lines || lines.length === 0) keeper.say('I have no news at this time.');
          else keeper.say('Some of the latest news!');
          if (lines)
            lines.forEach((line, i) =>
              engine.later(1 + i * 3, () => keeper.gone || keeper.say(line)),
            );
        }
        for (const rumour of record.rumours ?? []) {
          const keyword = rumour?.keyword.trim().toLowerCase();
          if (keyword && keyword === said && rumour?.message.trim())
            keeper.say(rumour.message.trim());
        }
      }
      const vendor = speaker
        .nearby(HEARING)
        .find(
          (one) =>
            isVendor(one) &&
            (/^vendor\b/.test(said) || said.startsWith(`${one.name.toLowerCase()} `)),
        );
      if (!vendor) return;
      const verb =
        /\b(buy|browse|view|collect|status|dismiss|cycle)\b/.exec(said)?.[1] ??
        (keywords.includes(0x3c) ? 'buy' : undefined);
      const owner = isOwner(vendor, speaker);
      switch (verb) {
        case 'buy':
          if (owner) return speaker.tellCliloc(503212, vendor); // You own this shop, just take what you want.
          if (!mayShop(vendor, speaker)) return;
          speaker.tellCliloc(503213); // Select the item you wish to buy.
          return speaker.pickThen(
            (picked) => picked?.thing && tryToBuy(picked.thing, speaker),
            undefined,
            { ground: false },
          );
        case 'browse':
        case 'view':
          if (mayShop(vendor, speaker)) openPack(vendor, speaker);
          return;
        case 'collect':
          if (owner) collect(vendor, speaker);
          return;
        case 'status':
          if (owner) ownerWindow(vendor, speaker);
          else speaker.tellCliloc(503226, vendor); // What do you care? You don't run this shop.
          return;
        case 'dismiss':
          if (owner) dismiss(vendor, speaker);
          return;
        case 'cycle':
          if (owner) {
            vendor.face(directionTo(vendor, speaker));
            update(vendor, (copy) => void (copy.facing = vendor.facing));
          }
      }
    });

    const directionTo = (from: Spot, to: Spot): number => {
      const dx = Math.sign(to.x - from.x);
      const dy = Math.sign(to.y - from.y);
      return (
        [
          [7, 0, 1],
          [6, 0, 2],
          [5, 4, 3],
        ] as const
      )[dy + 1]![dx + 1]!;
    };

    onUseBeing((by, target) => {
      const record = recordOf(target);
      if (!record || !by.isPlayer) return undefined;
      if (record.kind === 'barkeeper') {
        if (isOwner(target, by)) manageBarkeeper(target, by);
        return isOwner(target, by) ? true : undefined;
      }
      if (isOwner(target, by)) ownerWindow(target, by);
      else if (mayShop(target, by)) openPack(target, by);
      return true;
    });

    onGive((giver, receiver, thing) => {
      const record = recordOf(receiver);
      if (!record || !giver.isPlayer) return undefined;
      if (record.kind === 'barkeeper') {
        if (thing.graphic !== GOLD) return false;
        if (thing.amount > 50) {
          giver.tell('I cannot accept so large a tip!');
          return false;
        }
        const tip = record.tip?.trim();
        if (!tip) {
          giver.tell(
            'It would not be fair of me to take your money and not offer you information in return.',
          );
          return false;
        }
        receiver.face(directionTo(receiver, giver));
        giver.tell(tip);
        thing.remove();
        return true;
      }
      if (!isOwner(receiver, giver)) {
        giver.tellCliloc(503209, receiver); // I can only take item from the shop owner.
        return false;
      }
      if (thing.graphic === GOLD) {
        const into = aos() ? 'held' : 'account';
        // A commission vendor draws no wages, and its account takes no gold (Publish 106).
        if (record.commission || (record[into] ?? 0) >= MOST_HELD) {
          giver.tellCliloc(1062493); // Your vendor has sufficient funds for operation and cannot accept this gold.
          return false;
        }
        receiver.say("I'll take that to fund my services.");
        update(receiver, (copy) => void (copy[into] = (copy[into] ?? 0) + thing.amount));
        thing.remove();
        return true;
      }
      const pack = packOf(receiver);
      if (!pack || containsContainers(thing)) {
        if (pack) giver.tellCliloc(1017381, receiver); // You cannot place a container that has other containers in it on a vendor.
        return false;
      }
      if (isInsured(thing)) {
        giver.tellCliloc(1080084, receiver); // I cannot accept an insured item.
        return false;
      }
      if (!pack.fits(thing.graphic, thing.amount) || !thing.putIn(pack)) {
        giver.tellCliloc(503211, receiver); // I can't carry any more.
        return false;
      }
      newGoods(receiver, giver, thing);
      return true;
    });
    const containsContainers = (thing: Thing): boolean =>
      thing.isContainer && thing.contents().some((inside) => inside.isContainer);
    /** From Mondain's Legacy (Publish 51): insured, or a container with something insured in it, which no vendor takes. */
    const isInsured = (thing: Thing): boolean =>
      engine.era.atLeast('ml') &&
      (thing.data['insured'] === true ||
        (thing.isContainer && thing.contents().some((inside) => isInsured(inside))));

    // ---- the Vending Penalty (Publish 56 until Publish 80) --------------------------

    const penaltyEra = (): boolean => engine.era.atLeast('ml') && !highSeas();
    interface PenaltyMark {
      gold: number;
      until: number;
      /** The vendor it was taken from, and when: put back on it within a minute, it never left. */
      vendor: number;
      at: number;
    }
    const markOf = (thing: Thing): PenaltyMark | undefined => {
      const mark = thing.data['vendingPenalty'] as PenaltyMark | undefined;
      return mark && typeof mark.gold === 'number' && mark.until > Date.now() ? mark : undefined;
    };
    /** The penalty marked on a thing, while it stands. */
    const penaltyOf = (thing: Thing): number | undefined =>
      penaltyEra() ? markOf(thing)?.gold : undefined;
    /** Put back on the vendor it was lifted from within the minute: moved about in its pack, not taken off it. */
    function movedWithin(vendor: Being, thing: Thing): boolean {
      const mark = markOf(thing);
      if (!mark || mark.vendor !== idOf(vendor) || Date.now() - mark.at >= SETTLING_MS)
        return false;
      thing.set('vendingPenalty', undefined);
      return true;
    }
    // Taken back off the vendor by its owner, for sale, after its first half hour there and within a day: marked with a day's charge for it.
    onHandle((by, thing, how, from) => {
      if (how !== 'lift' || !from || !penaltyEra()) return;
      const vendor = from.holder;
      if (!vendor || vendor.isPlayer || !isVendor(vendor) || !isOwner(vendor, by)) return;
      const priced = recordOf(vendor)?.prices?.[thing.serial];
      if (!priced || priced.price <= 0 || priced.added === undefined) return;
      const age = Date.now() - priced.added;
      const gold = Math.floor(priced.price / 500) * 3;
      if (age < PENALTY_FREE_MS || age >= REAL_DAY_MS || gold < 1) return;
      const id = idOf(vendor);
      if (id === undefined) return;
      thing.set('vendingPenalty', {
        gold,
        until: Date.now() + PENALTY_LASTS_MS,
        vendor: id,
        at: Date.now(),
      } satisfies PenaltyMark);
    });
    /** A thing marked with a penalty put on a vendor: paid from the vendor's gold, or handed back. False if it was handed back. */
    function payPenalty(vendor: Being, owner: Being, thing: Thing): boolean {
      const gold = penaltyOf(thing);
      if (gold === undefined || movedWithin(vendor, thing)) return true;
      const held = recordOf(vendor)?.held ?? 0;
      if (held < gold) {
        owner.tellCliloc(1080110); // The vendor lacks sufficient funds to pay off the item's vending penalty.
        if (!owner.pack || !thing.putIn(owner.pack)) {
          const spot = { map: owner.map, x: owner.x, y: owner.y, z: owner.z };
          thing.place(spot);
        }
        return false;
      }
      update(vendor, (copy) => void (copy.held = held - gold));
      thing.set('vendingPenalty', undefined);
      owner.tellCliloc(1080109); // The item's vending penalty has been paid off from this vendor's account.
      return true;
    }

    /** Something has come into a vendor's pack: priced at the default until its owner says, and they are asked. */
    function newGoods(vendor: Being, owner: Being, thing: Thing): void {
      if (!pricing(vendor, thing)) return;
      if (!payPenalty(vendor, owner, thing)) return;
      if (!recordOf(vendor)?.prices?.[thing.serial]) setPrice(vendor, thing, DEFAULT_PRICE, '');
      askPrice(vendor, owner, thing);
    }

    // Dropped into a vendor's pack, or a container in it: the owner's alone, and no container of containers.
    forbid('put', (by, { thing, into }) => {
      const vendor =
        'graphic' in into
          ? into.holder && isVendor(into.holder)
            ? into.holder
            : undefined
          : undefined;
      const pack = vendor && packOf(vendor);
      if (
        !vendor ||
        !pack ||
        !('graphic' in into) ||
        !(into.serial === pack.serial || into.isWithin(pack))
      )
        return undefined;
      if (!isOwner(vendor, by)) return 'I can only take item from the shop owner.';
      if (containsContainers(thing))
        return 'You cannot place a container that has other containers in it on a vendor.';
      // What was there already may be moved about in it.
      if (isInsured(thing) && !recordOf(vendor)?.prices?.[thing.serial])
        return 'I cannot accept an insured item.';
      // Once it is in, it is priced.
      engine.later(0, () => {
        if (!thing.exists || !pricing(vendor, thing)) return;
        if (!recordOf(vendor)?.prices?.[thing.serial]) newGoods(vendor, by, thing);
        else movedWithin(vendor, thing);
      });
      return undefined;
    });

    // ---- prices, as they are shown ------------------------------------------------------

    function priceLines(thing: Thing): TooltipLine[] {
      const vendor = vendorHolding(thing);
      const priced = vendor && pricing(vendor, thing);
      if (!priced) return [];
      const lines: TooltipLine[] = [
        priced.price < 0
          ? { cliloc: 1043307 }
          : priced.price === 0
            ? { cliloc: 1043306 }
            : { cliloc: 1043304, args: String(priced.price) },
      ]; // Price: Not for sale. / FREE! / ~1_COST~
      if (priced.description) lines.push({ cliloc: 1043305, args: priced.description }); // <br>Seller's Description:<br>"~1_DESC~"
      return lines;
    }

    // ---- vendor inventories ---------------------------------------------------------------

    const inventories = (): Record<string, Inventory> =>
      store.get<Record<string, Inventory>>('inventories') ?? {};
    const countIn = (thing: Thing | undefined): number =>
      (thing?.contents() ?? []).reduce((sum, one) => sum + 1 + countIn(one), 0);

    /** A vendor inventory: the goods in a pack out of sight where the banned are put, with the gold, for seven days. */
    function keepInventory(
      house: number,
      record: Record_,
      things: readonly Thing[],
      gold: number,
    ): void {
      const spot = houses()?.banSpotOf(house);
      const holder = spot ? shard.create(PACK, spot) : undefined;
      if (!holder) return;
      holder.setHidden(true);
      holder.setFixed(true);
      holder.setHolds(1_000_000);
      holder.set('vendorInventory', true);
      for (const thing of things) thing.putIn(holder);
      const id = nextId();
      store.set('inventories', {
        ...inventories(),
        [id]: {
          house,
          owner: record.owner,
          vendor: record.name,
          shop: record.shop ?? '',
          holder: holder.serial,
          gold,
          expires: Date.now() + GRACE_MS,
        } satisfies Inventory,
      });
      engine.announce('player-vendor.inventory', {
        id,
        house,
        owner: record.owner,
        vendor: record.name,
        items: things.length,
        gold,
      });
    }
    function dropInventory(id: string): void {
      const all = { ...inventories() };
      const gone = all[id];
      delete all[id];
      store.set('inventories', all);
      if (gone) shard.thing(gone.holder)?.remove();
    }

    // An inventory unclaimed for seven days goes into the house's moving crate.
    every(60, () => {
      for (const [id, one] of Object.entries(inventories())) {
        if (one.expires > Date.now()) continue;
        if (engine.house(one.house) !== undefined) {
          for (const thing of shard.thing(one.holder)?.contents() ?? [])
            houses()?.dropInCrate(one.house, thing);
          // From Time of Legends its gold to its owner's account (account gold).
          if (one.gold > 0 && !payIntoAccountOf(engine, one.owner, one.gold, 'vendor'))
            houses()?.dropInCrate(one.house, { gold: one.gold });
        }
        dropInventory(id);
      }
    });

    /** The Reclaim Vendor Inventory window: each of the house's inventories, and the hours left; their own may be taken. */
    function reclaimWindow(by: Being, sign: Thing, house: number): void {
      if (!sign.spot || by.distanceTo(sign.spot) > 5) return by.tellCliloc(1062429); // You must be within five paces of the house sign to use this option.
      if (endless(by)) return by.tellCliloc(1158294); // Endless Journey account players cannot reclaim expired vendors.
      const listed = Object.entries(inventories()).filter(([, one]) => one.house === house);
      reclaimSheet({
        inventories: listed.map(([id, one]) => ({
          id,
          shop: one.shop,
          vendor: one.vendor,
          hours: Math.max(0, Math.floor((one.expires - Date.now()) / 3600_000)),
          own: one.owner === by.serial,
        })),
      }).showThen(by, (answer) => {
        const id = answer?.pressed.reclaim;
        const one = id !== undefined ? inventories()[id] : undefined;
        if (id === undefined || !one || one.owner !== by.serial || by.dead) return;
        if (!sign.exists || !sign.spot || by.distanceTo(sign.spot) > 5)
          return by.tellCliloc(1062429);
        const holder = shard.thing(one.holder);
        let total = 0;
        let toPack = 0;
        let toBank = 0;
        for (const thing of holder?.contents() ?? []) {
          const count = 1 + countIn(thing);
          total += count;
          if (by.pack?.fits(thing.graphic, thing.amount) && thing.putIn(by.pack)) toPack += count;
          else {
            const bank = engine.showBankBox(by);
            if (bank.fits(thing.graphic, thing.amount) && thing.putIn(bank)) toBank += count;
          }
        }
        by.tellCliloc(1062436, undefined, { args: `${total}\t${one.gold}` }); // The vendor you selected had ~1_COUNT~ items in its inventory, and ~2_AMOUNT~ gold in its account.
        const given = one.gold > 0 ? (bank()?.depositInBank(by, one.gold) ?? 0) : 0;
        by.tellCliloc(1060397, undefined, { args: String(given) }); // ~1_AMOUNT~ gold has been deposited into your bank box.
        by.tellCliloc(1062437, undefined, { args: `${toPack}\t${toBank}` }); // ~1_COUNT~ items have been removed from the shop inventory and placed in your backpack.  ~2_BANKCOUNT~ items were removed from the shop inventory and placed in your bank box.
        const left = one.gold - given;
        if (left > 0 || (holder?.contents().length ?? 0) > 0) {
          store.set('inventories', { ...inventories(), [id]: { ...one, gold: left } });
          by.tellCliloc(1062440); // Some of the shop inventory would not fit in your backpack or bank box.  Please free up some room and try again.
        } else {
          dropInventory(id);
          by.tellCliloc(1062438); // The shop is now empty of inventory and funds, so it has been deleted.
        }
      });
    }

    // ---- vendor rental contracts -------------------------------------------------------------

    const contractsIn = (house: number): Thing[] => {
      const found = engine.house(house);
      if (!found) return [];
      return (store.get<number[]>('contracts') ?? [])
        .map((serial) => shard.thing(serial))
        .filter(
          (thing): thing is Thing =>
            thing?.exists === true &&
            thing.spot !== undefined &&
            thing.map !== undefined &&
            engine.houseAt({ map: thing.map, ...thing.spot })?.serial === house,
        );
    };
    const durationOf = (contract: Thing): number => Number(contract.data['duration'] ?? 0);
    const rentOf = (contract: Thing): number =>
      typeof contract.data['price'] === 'number' ? (contract.data['price'] as number) : 1500;
    /** The landlord of a placed contract: the owner of the house it stands in. */
    const isLandlord = (contract: Thing, who: Being): boolean => {
      const house =
        contract.fixed && contract.spot && contract.map !== undefined
          ? engine.houseAt({ map: contract.map, ...contract.spot })
          : undefined;
      return house !== undefined && (houses()?.owns(who, house.serial) ?? false);
    };
    const offered = new Map<number, { to: number; cancel: () => void }>();
    // An offer is not saved, its thirty seconds being a timer's: one left open at a restart (or a reload) is gone, and its contract no longer says to whom.
    for (const serial of store.get<number[]>('contracts') ?? []) {
      const contract = shard.thing(serial);
      if (contract?.exists && contract.data['offeree'] !== undefined)
        contract.set('offeree', undefined);
    }

    /** A vendor rental contract double-clicked. */
    function useContract(contract: Thing, by: Being): void {
      if (offered.has(contract.serial)) return by.tellCliloc(1062343); // That item is currently in use.
      if (contract.fixed) {
        if (!isLandlord(contract, by)) return;
        if (!contract.spot || by.distanceTo(contract.spot) > 5) return by.tellCliloc(501853); // Target is too far away.
        return contractWindow(contract, by);
      }
      if (!by.pack || !contract.isWithin(by.pack)) return by.tellCliloc(1062334); // This item must be in your backpack to be used.
      const house = engine.houseAt(by);
      if (!house || !houses()?.owns(by, house.serial)) return by.tellCliloc(1062333); // You must be standing inside of a house that you own to make use of this contract.
      if (!houses()?.isPublic(house.serial)) return by.tellCliloc(1062335); // Rental contracts can only be placed in public houses.
      if (!roomFor(house.serial)) return by.tellCliloc(1062352); // You do not have enought storage available to place this contract.
      by.tellCliloc(1062337); // Target the exact location you wish to rent out.
      by.pickThen((picked) => {
        if (!picked || !contract.exists || !by.pack || !contract.isWithin(by.pack))
          return by.tellCliloc(1062336); // You decide not to place the contract at this time.
        const spot = picked.being ?? picked.thing?.spot ?? picked.spot;
        if (!spot) return;
        const at = { map: by.map, x: spot.x, y: spot.y, z: spot.z ?? by.z };
        const there = engine.houseAt(at);
        if (!there || !houses()?.owns(by, there.serial)) return by.tellCliloc(1062338); // The location being rented out must be inside of your house.
        if (engine.houseAt(by)?.serial !== there.serial) return by.tellCliloc(1062339); // You must be located inside of the house in which you are trying to place the contract.
        if (!houses()?.isPublic(there.serial)) return by.tellCliloc(1062335);
        if (!roomFor(there.serial)) return by.tellCliloc(1062352);
        if (engine.standableZ(at) === undefined) return by.tellCliloc(1062486); // A vendor cannot exist at that location.  Please try again.
        if (occupied(at)) return by.tellCliloc(1062342); // You may not place a rental contract at this location while other beings occupy it.
        if (contractAt(at)) return by.tellCliloc(1062341); // That location is cluttered.  Please clear out any objects there and try again.
        contract.place(at);
        contract.setFixed(true);
        store.set('contracts', [
          ...(store.get<number[]>('contracts') ?? []).filter((one) => shard.thing(one)?.exists),
          contract.serial,
        ]);
        engine.announce('player-vendor.contract', {
          ...engine.describe(by),
          house: there.serial,
          map: at.map,
          x: at.x,
          y: at.y,
          z: at.z,
        });
      });
    }

    /** Its menu: Contract Options, for the landlord (or, carried, its holder). */
    function contractMenu(viewer: Being, contract: Thing): Menu {
      if (offered.has(contract.serial)) return [];
      const usable =
        (viewer.pack !== undefined && contract.isWithin(viewer.pack)) ||
        isLandlord(contract, viewer);
      return usable
        ? [{ cliloc: 6209, range: 5, run: () => contractWindow(contract, viewer) }]
        : [];
    }

    /** The rental contract's window: its length, price and renewal. */
    function contractWindow(contract: Thing, by: Being): void {
      const price = rentOf(contract);
      const renew = contract.data['landlordRenew'] === true;
      rentalSheet({
        look: contract.fixed ? 'locked' : 'unlocked',
        duration: durationOf(contract),
        price,
        renewal: price,
        landlord: by.name,
        renter: '',
        landlordRenew: renew,
        renterRenew: false,
      }).showThen(by, (answer) => {
        if (!answer || !contract.exists || offered.has(contract.serial)) return;
        if (!((by.pack && contract.isWithin(by.pack)) || isLandlord(contract, by))) return;
        const pressed = answer.pressed;
        // Its length, chosen on the window's second page.
        if (typeof pressed === 'object') {
          if (DURATIONS[pressed.duration]) contract.set('duration', pressed.duration);
          return contractWindow(contract, by);
        }
        if (pressed === 'price') {
          by.tellCliloc(1062365); // Please enter the amount of gold that should be charged for this contract (ESC to cancel):
          return by.promptThen((text) => {
            if (text === undefined || !contract.exists) return contractWindow(contract, by);
            const wanted = /^\s*\d+\s*$/.test(text) ? Number(text) : -1;
            if (wanted < 0) by.tellCliloc(1062485); // Invalid entry.  Rental fee set to 0.
            contract.set('price', Math.min(MOST_RENT, Math.max(0, wanted)));
            contractWindow(contract, by);
          });
        }
        if (pressed === 'landlord') {
          contract.set('landlordRenew', !renew);
          return contractWindow(contract, by);
        }
        if (pressed === 'offer' && isLandlord(contract, by)) {
          by.tellCliloc(1062371); // Please target the person you wish to offer this contract to.
          by.pickThen(
            (picked) => {
              const renter = picked?.being;
              if (!picked) return by.tellCliloc(1062380); // You decide against offering the contract to anyone.
              if (!renter || !renter.isPlayer || renter.dead || renter.is(by))
                return by.tellCliloc(1071984); // That is not a valid target for a rental contract!
              // An Endless Journey account rents no vendor (Publish 99).
              if (endless(renter)) return by.tellCliloc(1071984);
              if (!contract.spot || renter.distanceTo(contract.spot) > 5)
                return by.tellCliloc(501853); // Target is too far away.
              by.tellCliloc(1062372); // Please wait while that person considers your offer.
              renter.tellCliloc(1062373, undefined, { args: by.name }); // ~1_NAME~ is offering you a vendor rental.   If you choose to accept this offer, you have 30 seconds to do so.
              offer(contract, by, renter);
            },
            undefined,
            { ground: false },
          );
        }
      });
    }

    /** The offer to a renter: thirty seconds to accept. */
    function offer(contract: Thing, landlord: Being, renter: Being): void {
      contract.set('offeree', renter.name);
      const price = rentOf(contract);
      const close = rentalSheet({
        look: 'offer',
        duration: durationOf(contract),
        price,
        renewal: price,
        landlord: landlord.name,
        renter: '',
        landlordRenew: contract.data['landlordRenew'] === true,
        renterRenew: false,
      }).showThen(renter, (answer) => {
        const wait = offered.get(contract.serial);
        if (!wait || wait.to !== renter.serial) return;
        wait.cancel();
        offered.delete(contract.serial);
        contract.set('offeree', undefined);
        if (!contract.exists || !isLandlord(contract, landlord) || renter.dead) return;
        if (answer?.pressed !== 'accept') {
          renter.tellCliloc(1062375); // You decline the offer for a vendor space rental.
          return landlord.tellCliloc(1062374, undefined, { args: renter.name }); // ~1_NAME~ has declined your vendor rental offer.
        }
        accept(contract, landlord, renter);
      });
      const cancel = after(OFFER_SECONDS, () => {
        if (offered.get(contract.serial)?.to !== renter.serial) return;
        offered.delete(contract.serial);
        contract.set('offeree', undefined);
        close();
      });
      offered.set(contract.serial, { to: renter.serial, cancel });
    }

    function accept(contract: Thing, landlord: Being, renter: Being): void {
      const at =
        contract.spot && contract.map !== undefined
          ? { map: contract.map, x: contract.spot.x, y: contract.spot.y, z: contract.spot.z ?? 0 }
          : undefined;
      const house = at && engine.houseAt(at);
      if (!at || !house) return;
      if (occupied(at)) return landlord.tellCliloc(1062486); // A vendor cannot exist at that location.  Please try again.
      const price = rentOf(contract);
      let gold = 0;
      if (price > 0) {
        if ((bank()?.balance(renter) ?? 0) < price || !bank()?.takeFromBank(renter, price)) {
          renter.tellCliloc(1062378); // You do not have enough gold in your bank account to cover the cost of the contract.
          return landlord.tellCliloc(1062374, undefined, { args: renter.name });
        }
        renter.tellCliloc(1060398, undefined, { args: String(price) }); // ~1_AMOUNT~ gold has been withdrawn from your bank box.
        const deposited = bank()?.depositInBank(landlord, price) ?? 0;
        gold = price - deposited;
        if (deposited > 0) landlord.tellCliloc(1060397, undefined, { args: String(deposited) }); // ~1_AMOUNT~ gold has been deposited into your bank box.
        if (gold > 0) landlord.tellCliloc(500390); // Your bank box is full.
      }
      const duration = durationOf(contract);
      const rental = {
        duration,
        price,
        renewal: price,
        landlordRenew: contract.data['landlordRenew'] === true,
        renterRenew: false,
        gold,
        ends: Date.now() + (DURATIONS[duration]?.[0] ?? 7) * DAY_MS,
      };
      store.set(
        'contracts',
        (store.get<number[]>('contracts') ?? []).filter((one) => one !== contract.serial),
      );
      make(contract, renter, 'vendor', house.serial, { rental }, at);
      renter.tellCliloc(1062377); // You have accepted the offer and now own a vendor in this house...
      landlord.tellCliloc(1062376, undefined, { args: renter.name }); // ~1_NAME~ has accepted your vendor rental offer...
    }

    /** A rented vendor's menus. */
    function rentalMenu(viewer: Being, vendor: Being): Menu {
      const record = recordOf(vendor);
      if (!record?.rental || viewer.dead) return [];
      const landlord =
        record.house !== undefined && (houses()?.owns(viewer, record.house) ?? false);
      if (isOwner(vendor, viewer))
        return [{ cliloc: 6209, range: 12, run: () => rentalWindow(vendor, viewer, 'renter') }];
      if (!landlord) return [];
      return [
        ...(record.rental.gold > 0
          ? [{ cliloc: 6212, range: 12, run: () => collectRent(vendor, viewer) }]
          : []),
        { cliloc: 6218, range: 12, run: () => terminate(vendor, viewer) },
        { cliloc: 6209, range: 12, run: () => rentalWindow(vendor, viewer, 'landlord') },
      ];
    }
    const expiryMessage = (vendor: Being, to: Being): void => {
      const left = Math.max(0, (recordOf(vendor)?.rental?.ends ?? 0) - Date.now());
      to.tellCliloc(1062464, undefined, {
        args: `${Math.floor(left / DAY_MS)}\t${Math.floor((left % DAY_MS) / 3600_000)}`,
      }); // The rental contract on this vendor will expire in ~1_DAY~ day(s) and ~2_HOUR~ hour(s).
    };

    /** Contract Options, for the renter or the landlord. */
    function rentalWindow(vendor: Being, by: Being, as: 'renter' | 'landlord'): void {
      const record = recordOf(vendor);
      const rental = record?.rental;
      if (!record || !rental) return;
      if (as === 'renter') expiryMessage(vendor, by);
      const landlordName =
        record.house !== undefined
          ? (shard.nameOf(engine.house(record.house)?.owner ?? 0) ?? '')
          : '';
      rentalSheet({
        look: as,
        duration: rental.duration,
        price: rental.price,
        renewal: rental.renewal,
        landlord: landlordName,
        renter: shard.nameOf(record.owner) ?? '',
        landlordRenew: rental.landlordRenew,
        renterRenew: rental.renterRenew,
      }).showThen(by, (answer) => {
        const now = recordOf(vendor)?.rental;
        if (!answer || vendor.gone || !now) return;
        const landlord = record.house !== undefined && (houses()?.owns(by, record.house) ?? false);
        if (answer.pressed === 'renter' && isOwner(vendor, by)) {
          update(vendor, (copy) => void (copy.rental = { ...now, renterRenew: !now.renterRenew }));
          return rentalWindow(vendor, by, as);
        }
        if (answer.pressed === 'landlord' && landlord) {
          update(
            vendor,
            (copy) => void (copy.rental = { ...now, landlordRenew: !now.landlordRenew }),
          );
          return rentalWindow(vendor, by, as);
        }
        if (answer.pressed === 'renewal' && landlord) {
          by.tellCliloc(1062500); // Enter contract renewal price:
          by.promptThen((text) => {
            const kept = recordOf(vendor)?.rental;
            if (text === undefined || vendor.gone || !kept) return rentalWindow(vendor, by, as);
            const wanted = /^\s*\d+\s*$/.test(text) ? Number(text) : -1;
            if (wanted < 0) by.tellCliloc(1062485); // Invalid entry.  Rental fee set to 0.
            // A new price, and the renter has to say again that they would renew.
            update(
              vendor,
              (copy) =>
                void (copy.rental = {
                  ...kept,
                  renewal: Math.min(MOST_RENT, Math.max(0, wanted)),
                  renterRenew: false,
                }),
            );
            rentalWindow(vendor, by, as);
          });
        }
      });
    }

    /** Collect Rent: what the landlord's bank had no room for when the renter paid. */
    function collectRent(vendor: Being, landlord: Being): void {
      const rental = recordOf(vendor)?.rental;
      if (!rental || rental.gold <= 0) return;
      const deposited = bank()?.depositInBank(landlord, rental.gold) ?? 0;
      update(vendor, (copy) => void (copy.rental = { ...rental, gold: rental.gold - deposited }));
      if (deposited > 0) landlord.tellCliloc(1060397, undefined, { args: String(deposited) });
      if (rental.gold - deposited > 0) landlord.tellCliloc(500390); // Your bank box is full.
    }

    /** Terminate Contract: an offer of gold back for ending it now. */
    function terminate(vendor: Being, landlord: Being): void {
      landlord.tellCliloc(1062503); // Enter the amount of gold you wish to offer the renter in exchange for immediate termination of this contract?
      landlord.promptThen((text) => {
        const record = recordOf(vendor);
        if (
          text === undefined ||
          vendor.gone ||
          !record?.rental ||
          record.house === undefined ||
          !houses()?.owns(landlord, record.house)
        )
          return;
        const amount = /^\s*\d+\s*$/.test(text) ? Number(text) : -1;
        const renter = shard.being(record.owner);
        if (amount < 0) return landlord.tellCliloc(1062506); // You did not enter a valid amount.  Offer canceled.
        if ((bank()?.balance(landlord) ?? 0) < amount) return landlord.tellCliloc(1062507); // You do not have that much money in your bank account.
        if (!renter || renter.map !== vendor.map || renter.distanceTo(vendor) > 5)
          return landlord.tellCliloc(1062505); // The renter must be closer to the vendor in order for you to make this offer.
        landlord.tellCliloc(1062504); // Please wait while the renter considers your offer.
        refundSheet({ vendor: vendor.name, shop: record.shop ?? '', amount }).showThen(
          renter,
          (answer) => {
            const now = recordOf(vendor);
            if (
              vendor.gone ||
              !now?.rental ||
              now.house === undefined ||
              !houses()?.owns(landlord, now.house)
            )
              return;
            if (answer?.pressed !== 'agree') return landlord.tellCliloc(1062513); // The renter declined your offer.
            if (amount > 0 && !bank()?.takeFromBank(landlord, amount))
              return landlord.tellCliloc(1062507);
            if (amount > 0) landlord.tellCliloc(1060398, undefined, { args: String(amount) });
            const deposited = amount > 0 ? (bank()?.depositInBank(renter, amount) ?? 0) : 0;
            if (deposited > 0) renter.tellCliloc(1060397, undefined, { args: String(deposited) });
            update(vendor, (copy) => void (copy.held = (copy.held ?? 0) + amount - deposited));
            leave(vendor, 'rental');
            renter.tellCliloc(1071990); // Remember to claim your vendor's belongings from the house sign!
          },
        );
      });
    }

    provide('player-vendors', {
      place,
      tryToBuy,
      /** Whether a house has room for another vendor: what a steward asks as it is placed (game/features/cleanup-britannia/index.ts). */
      roomFor,
      /** From Age of Shadows, a house's vendors and the most it may have: its sign's Vendor Count (game/housing/houses.ts). */
      vendorRoom,
      /** Whether someone may lift from, and drop into, a vendor's pack: its owner. */
      mayHandle: (vendor: Being, who: Being) => isVendor(vendor) && isOwner(vendor, who),
      /** Whether someone may dress a vendor or barkeeper on its paperdoll, and (`thing`) put a thing on it: its owner, from Age of Shadows on, in what a person of its sex may wear. */
      mayDress(wearer: Being, who: Being, thing?: Thing): boolean {
        const record = recordOf(wearer);
        if (!record || !aos() || who.dead || !isOwner(wearer, who)) return false;
        markOutfit(wearer);
        if (!thing) return true;
        if (isInsured(thing)) {
          who.tellCliloc(1080084, wearer); // I cannot accept an insured item.
          return false;
        }
        const why = use<RaceEquipment>('race-equipment')?.fits('human', record.body === 401, thing);
        if (why !== undefined) who.tell(why);
        return why === undefined;
      },
      /**
       * Whether a customer may use something in a vendor's pack, which they
       * could not otherwise reach: a bulk order book, to buy its deeds, which
       * anyone may use (and a container, which
       * is browsed instead). Those banned from the house may not.
       */
      mayUse(by: Being, thing: Thing): boolean {
        const vendor = vendorHolding(thing);
        return (
          vendor !== undefined &&
          // A bulk order book, or from Endless Journey a recipe book (game/crafting/recipe-books.ts).
          (thing.kind === 'bulk order book' || thing.kind === 'recipe book') &&
          pricing(vendor, thing) !== undefined &&
          mayShop(vendor, by)
        );
      },
      /** The vendor whose pack a thing is in, and its price if it is one of its goods (below nothing for not for sale), and whether its owner keeps it out of the vendor search. */
      wares(thing: Thing): { vendor: Being; price?: number; unsearched?: true } | undefined {
        const vendor = vendorHolding(thing);
        const priced = vendor && pricing(vendor, thing);
        if (!vendor) return undefined;
        return {
          vendor,
          ...(priced ? { price: priced.price } : {}),
          ...(recordOf(vendor)?.unsearched ? { unsearched: true } : {}),
        };
      },
      /**
       * Something a vendor has sold that is not one of its goods but in one: a
       * deed out of a bulk order book (game/features/bulk-orders/books.ts), paid for already.
       * The gold is held for its owner, less a commission vendor's cut, and the
       * sale told as any other.
       */
      sold(
        vendor: Being,
        buyer: Being,
        price: number,
        thing: { serial: number; itemId: number; amount: number },
      ): void {
        const cut = recordOf(vendor)?.commission ? Math.trunc((price * COMMISSION) / 100) : 0;
        update(vendor, (record) => {
          record.held = Math.min(Number.MAX_SAFE_INTEGER, (record.held ?? 0) + price - cut);
        });
        engine.announce('player-vendor.sold', {
          id: idOf(vendor),
          vendor: vendor.name,
          buyer: engine.describe(buyer),
          price,
          item: thing,
        });
      },
      /**
       * Every vendor in the world with what it has for sale, for the vendor
       * search (vendor-search.ts): each of its goods at its price, and what is
       * inside a container that is sold whole, at the container's price
       * (`inContainer`). Nothing not for sale, nor of a vendor that is gone
       * or whose owner has taken it out of the search.
       */
      allGoods(): {
        vendor: Being;
        shop: string;
        house: number | undefined;
        goods: { thing: Thing; price: number; inContainer: boolean }[];
      }[] {
        return live()
          .filter((one) => isVendor(one) && !one.gone && !recordOf(one)?.unsearched)
          .map((one) => {
            const record = recordOf(one)!;
            const goodsOf: { thing: Thing; price: number; inContainer: boolean }[] = [];
            for (const { thing, priced } of goods(one)) {
              if (priced.price < 0) continue;
              goodsOf.push({ thing, price: priced.price, inContainer: false });
              const inside = (container: Thing, depth: number): void => {
                for (const held of container.contents()) {
                  goodsOf.push({ thing: held, price: priced.price, inContainer: true });
                  if (depth < 8) inside(held, depth + 1);
                }
              };
              if (thing.isContainer) inside(thing, 0);
            }
            return { vendor: one, shop: record.shop ?? '', house: record.house, goods: goodsOf };
          });
      },
      /** Opens to a customer every container from a vendor's pack down to the one a thing is in, as browsing it would. False if it is not in a vendor's pack, or they may not shop there. */
      openTo(by: Being, thing: Thing): boolean {
        const vendor = vendorHolding(thing);
        const pack = vendor && packOf(vendor);
        if (!vendor || !pack || !mayShop(vendor, by)) return false;
        const chain: Thing[] = [];
        for (let at = thing.container; at && chain.length < 16; at = at.container) {
          chain.unshift(at);
          if (at.serial === pack.serial) break;
        }
        if (chain[0]?.serial !== pack.serial) return false;
        openPack(vendor, by);
        for (const container of chain.slice(1)) by.lookIn(container);
        return true;
      },
      /** A customer looks into a container in a vendor's pack: shown it, as a vendor's pack is shown to anyone. */
      browse(by: Being, container: Thing): boolean {
        const vendor = vendorHolding(container);
        if (!vendor) return false;
        if (mayShop(vendor, by)) by.lookIn(container);
        return true;
      },
      /** What is shown over a thing in a vendor's pack when it is clicked: its price, and the seller's description. */
      labels(thing: Thing): (string | TooltipLine)[] {
        const lines = priceLines(thing);
        return lines.map((line) =>
          line.cliloc === 1043305 ? `Description: ${line.args ?? ''}` : line,
        );
      },
      /** The same, for a tooltip, from Age of Shadows on; and a Vending Penalty marked on it, from Mondain's Legacy until High Seas. */
      tooltip: (thing: Thing): TooltipLine[] => {
        const penalty = penaltyOf(thing);
        return [
          ...priceLines(thing),
          ...(penalty !== undefined ? [{ cliloc: 1080108, args: String(penalty) }] : []),
        ]; // Vending Penalty: ~1_VALUE~gp
      },
      /** What a vendor's own tooltip adds: its shop's name, from Age of Shadows on. */
      beingTooltip: (who: Being): TooltipLine[] => {
        const record = recordOf(who);
        return record?.kind === 'vendor' && aos()
          ? [{ cliloc: 1062449, args: record.shop ?? '' }]
          : []; // Shop Name: ~1_NAME~
      },
      /** A thing's menu: Buy, for what a vendor sells. */
      thingMenu(viewer: Being, thing: Thing): Menu {
        if (thing.kind === 'vendor rental contract') return contractMenu(viewer, thing);
        const signHouse = engine.houseOf(thing);
        if (
          signHouse &&
          aos() &&
          Object.values(inventories()).some((one) => one.house === signHouse.serial)
        ) {
          // The house sign: Reclaim Vendor Inventory.
          if (thing.graphic >= 0x0ba3 && thing.graphic <= 0x0c0e)
            return [
              {
                cliloc: 6213,
                range: 18,
                run: () => reclaimWindow(viewer, thing, signHouse.serial),
              },
            ];
        }
        const vendor = vendorHolding(thing);
        if (!vendor || isOwner(vendor, viewer) || !pricing(vendor, thing)) return [];
        return [{ cliloc: 3006103, range: 18, run: () => tryToBuy(thing, viewer) }];
      },
      /** A barkeeper's menu, for its owner: Manage Barkeep. A rented vendor's, for its renter and its landlord. */
      menu(viewer: Being, target: Being): Menu {
        if (recordOf(target)?.rental) return rentalMenu(viewer, target);
        if (!isBarkeeper(target) || !isOwner(target, viewer)) return [];
        return [{ cliloc: 3006151, range: 12, run: () => manageBarkeeper(target, viewer) }];
      },
      useContract,
      standingIn: (house: number) => live().filter((one) => recordOf(one)?.house === house),
      /**
       * A house's vendors alone, no barkeepers: all of them, or only its
       * owner's own ('personal': those not rented, which bar the house from
       * being traded), or only the rented ones.
       */
      vendorsIn: (house: number, which?: 'personal' | 'rented'): Being[] =>
        live().filter((one) => {
          const record = recordOf(one);
          if (record?.kind !== 'vendor' || record.house !== house || one.gone) return false;
          if (which === 'personal') return record.rental === undefined;
          if (which === 'rented') return record.rental !== undefined;
          return true;
        }),
      rentedIn: (house: number) =>
        live().some((one) => recordOf(one)?.house === house && recordOf(one)?.rental !== undefined),
      contractsIn,
      inventoriesIn: (house: number) =>
        Object.values(inventories()).filter((one) => one.house === house).length,
      /** A house replaced by another (made customizable): its vendors and their inventories go with it. */
      rehouse(from: number, to: number): void {
        for (const one of live())
          if (recordOf(one)?.house === from) update(one, (copy) => void (copy.house = to));
        const all = inventories();
        for (const key of Object.keys(all))
          if (all[key]!.house === from) all[key] = { ...all[key]!, house: to };
        store.set('inventories', all);
      },
      /** What a house's commission vendors hold, counted against its storage. */
      storageIn: (house: number) =>
        live()
          .filter((one) => recordOf(one)?.house === house && recordOf(one)?.commission)
          .reduce((sum, one) => sum + countIn(packOf(one)), 0),
      /** Every vendor and barkeeper there is, for staff and the API. */
      list: () =>
        Object.entries(records()).map(([id, record]) => ({
          id: Number(id),
          kind: record.kind,
          name: record.name,
          owner: record.owner,
          ownerName: shard.nameOf(record.owner) ?? null,
          house: record.house ?? null,
          map: record.map,
          x: record.x,
          y: record.y,
          z: record.z,
          ...(record.kind === 'vendor'
            ? {
                shop: record.shop ?? '',
                held: record.held ?? 0,
                account: record.account ?? 0,
                goods: Object.keys(record.prices ?? {}).length,
                rented: record.rental !== undefined,
                commission: record.commission === true,
                // From High Seas: whether the vendor search finds its goods.
                ...(highSeas() ? { searched: !record.unsearched } : {}),
                ...(record.rental ? { rentalEnds: record.rental.ends } : {}),
                // From High Seas: since when it has been unable to pay its wages, an hour's grace from then.
                ...(record.unpaidSince !== undefined ? { unpaidSince: record.unpaidSince } : {}),
              }
            : { title: record.title ?? null }),
        })),
      /** Has staff take a vendor or barkeeper out of the world by its number, its goods left where it stood. False if there is none. */
      remove(id: number): boolean {
        const found = live().find((one) => idOf(one) === id);
        if (found) leave(found, 'dismissed');
        else if (records()[id]) keep(id, undefined);
        else return false;
        return true;
      },
    });

    // ---- when the server starts, and when the scripts are read again ---------------------

    // Vendors and barkeepers come back with the world, as every creature does. Those kept by this system alone, from before
    // creatures were saved, are put back where they stood, with their packs, once; from then on they are saved with the
    // world. One already standing (by its number) is not made twice.
    const standing = new Set(live().map((one) => idOf(one)));
    const lost: number[] = [];
    for (const [key, record] of Object.entries(records())) {
      const id = Number(key);
      if (standing.has(id)) continue;
      if (store.get<boolean>('creaturesSaved')) {
        lost.push(id);
        continue;
      }
      const made = engine.makeCreature(
        record.kind === 'vendor' ? 'playervendor' : 'playerbarkeeper',
        { map: record.map, x: record.x, y: record.y, z: record.z },
        0,
      );
      if (!made) {
        shard.warn(
          `a player ${record.kind} (number ${id}) is kept, and there is no such kind of creature now; it is left out`,
        );
        continue;
      }
      made.data['playerVendor'] = id;
      const pack = record.pack === undefined ? undefined : shard.thing(record.pack);
      if (pack?.exists) {
        made.pack?.remove();
        made.putOn(pack, client.layers.backpack);
      }
      dressAsKept(made, record);
    }
    store.set('creaturesSaved', true);
    // One whose record is kept and who did not come back was taken out of the world some other way than by leaving:
    // staff see it in the list, and take its record away there; its pack, marked to be saved, is where it was left.
    if (lost.length > 0)
      shard.warn(
        `player vendors kept with no vendor in the world: ${lost.join(', ')} (see the player vendors list)`,
      );

    // Their own vendors are seen as they are when a player comes back.
    onLogin((player) => {
      for (const one of live()) if (recordOf(one)?.owner === player.serial) one.showTo(player);
    });
  },
  'Player vendors and barkeepers: contracts placed in a house, goods priced in the speech bar and bought, wages, gold collected, rumours and tips.',
);

export default [
  vendors,
  playerVendor,
  playerBarkeeper,
  contract,
  barkeepContract,
  rentalContract,
  commissionContract,
];
