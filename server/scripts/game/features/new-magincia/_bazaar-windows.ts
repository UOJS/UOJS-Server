import { Sheet, escapeMarkup, previews, sample, windowKind } from '../../_ui/index.ts';

/**
 * The New Magincia Bazaar's windows, as the game draws them: a stall's sign
 * (Stall Leasing and its pages: the bids, one's own bid and match bid, the
 * renter's lease, hiring a broker in a style seen first, firing it, giving
 * the stall up), its recall rune, and its broker's (a commodity broker's
 * owner menu, its stock, its prices and limits, what it trades with a
 * customer and the trade asked first; an animal broker's owner menu, its
 * pets put in from the stables, taken back and priced, and the pets a
 * customer may look at, inspect and buy).
 *
 * Each is drawn from a plain view of what it shows, on the bazaar's backing
 * (9300) with its CLOSE in the corner, its words the client's own by number
 * where the game's are, and each button standing for what it does (bazaar.ts
 * answers them). Every button keeps the number the game gives it.
 */

/** Every bazaar window: a stall's sign's pages and its brokers'. One is open at a time. */
export const BAZAAR_WINDOW = windowKind(0x4d49, import.meta.url, 'the New Magincia Bazaar');

// The game's colours for the bazaar's words: a localised line's (in fifteen bits) and markup's.
const RED = 0x4000;
const BLUE = 0x10;
const ORANGE = 0x4100;
const GREEN = 0x208;
const DARK_GREEN = 0x200;
const YELLOW = 0xffe0;
const GRAY = 0xc618;
const RGB_RED = '#B22222';
const RGB_BLUE = '#000080';
const RGB_ORANGE = '#804000';
const RGB_GREEN = '#008040';
const RGB_DARK_GREEN = '#008000';
const RGB_YELLOW = '#FFFF00';
/** The blue a few of the game's lines give markup in the localised line's number (#000010, near black). */
const RGB_BLUE_16 = '#000010';
/** What is typed in the bazaar's boxes: the client's blue. */
const ENTRY_HUE = 0xcc;

const coloured = (words: string, rgb: string): string =>
  `<BASEFONT COLOR=${rgb}>${words}</BASEFONT>`;
/** A sum as the game writes it: 12,345. */
export const amount = (n: number): string => n.toLocaleString('en-US');
const centred = (words: string): string => `<DIV ALIGN=CENTER>${words}</DIV>`;
const right = (words: string): string => `<DIV ALIGN=RIGHT>${words}</DIV>`;
/** A shop's name, centred and in italics; a broker's, centred. */
const shopName = (name: string): string => centred(`<i>${escapeMarkup(name)}</i>`);

/** A line of the client's own, and what fills its blanks. */
export interface Line {
  cliloc: number;
  args?: string;
}

/**
 * The bazaar's backing at a size, with its CLOSE in the corner (button 0,
 * which is a close) unless `close` is false.
 */
function bazaarSheet<T>(width = 520, height = 700, close = true): Sheet<T> {
  const sheet = new Sheet<T>({
    width,
    height,
    frame: 0,
    kind: BAZAAR_WINDOW,
    at: [100, 100],
  }).panel(0, 0, width, height, 9300);
  if (close)
    sheet
      .button(width - 40, height - 30, undefined as T, [4020, 4022], { id: 0 })
      .cliloc(width - 150, height - 30, 100, 20, 1114514, { color: 0, args: '#1060675' }); // CLOSE
  return sheet;
}
/** The two lines across the top of a stall's pages: New Magincia Bazaar, Stall Leasing. */
const leasingHeading = <T>(sheet: Sheet<T>): Sheet<T> =>
  sheet
    .cliloc(10, 10, 500, 18, 1114513, { color: RED, args: '#1150385' }) // New Magincia Bazaar
    .cliloc(10, 48, 500, 18, 1114513, { color: RED, args: '#1150386' }); // Stall Leasing
/** The same two, set as the renter's pages set them. */
const leaseHeading = <T>(sheet: Sheet<T>): Sheet<T> =>
  sheet
    .cliloc(195, 5, 150, 18, 1150385, RED) // New Magincia Bazaar
    .cliloc(217, 40, 150, 18, 1150386, RED); // Stall Leasing
/** MAIN MENU, at the foot: on the art it is drawn with. */
const mainMenu = <T>(
  sheet: Sheet<T>,
  value: T,
  id: number,
  art: readonly [number, number] = [4014, 4016],
): Sheet<T> => sheet.button(10, 490, value, art, { id }).cliloc(50, 490, 200, 18, 1149777, BLUE); // MAIN MENU

// ---- a stall's sign ------------------------------------------------------------------------------------

/** A stall as its sign shows it to someone. */
export interface LeasingView {
  stall: string;
  /** Who leases it: nobody, the one looking (or another character of their account), or another's name. */
  tenant: { none: true } | { you: true } | { name: string };
  shop?: string;
  /** How many days a lease runs. */
  days: number;
  /** Whether the one looking leases it: then their lease and match bid are theirs to open. */
  owner: boolean;
}
export type LeasingPress = 'info' | 'bids' | 'lease' | 'bid' | 'match';

/** Stall Leasing (the sign's first page): the stall, its tenant, its shop, the lease's length, and the pages to go to. */
export function leasingWindow(view: LeasingView): Sheet<LeasingPress> {
  const sheet = leasingHeading(bazaarSheet<LeasingPress>(520, 520))
    .button(225, 95, 'info', [4005, 4007], { id: 1 })
    .cliloc(265, 95, 245, 22, 1150392, ORANGE) // INFORMATION
    .cliloc(10, 139, 245, 20, 1114514, { color: RED, args: '#1150534' }) // This Stall:
    .cliloc(265, 139, 245, 20, 1150541, { color: BLUE, args: view.stall }) // ~1_TOKEN~
    .cliloc(10, 159, 245, 20, 1114514, { color: RED, args: '#1150536' }); // Current Tenant:
  if ('none' in view.tenant)
    sheet.cliloc(265, 159, 245, 20, 1150542, BLUE); // Stall is Not Occupied
  else if ('you' in view.tenant)
    sheet.cliloc(265, 159, 245, 20, 1150539, BLUE); // You are Leasing This Stall
  else sheet.cliloc(265, 159, 245, 20, 1150541, { color: BLUE, args: view.tenant.name });
  sheet.cliloc(10, 179, 245, 20, 1114514, { color: RED, args: '#1062509' }); // Shop Name:
  if (view.shop)
    sheet.cliloc(265, 179, 245, 20, 1150312, { color: BLUE, args: view.shop }); // "~1_NAME~"
  else sheet.cliloc(265, 179, 245, 20, 1150314, BLUE); // This Shop Has No Name
  return sheet
    .cliloc(10, 199, 245, 20, 1114514, { color: RED, args: '#1150388' }) // Lease Duration:
    .cliloc(265, 199, 245, 20, 1150543, { color: BLUE, args: String(view.days) }) // ~1_DAYS~ Days
    .button(225, 237, 'bids', [4005, 4007], { id: 2 })
    .cliloc(265, 237, 200, 18, 1150555, ORANGE) // SEE TOP BIDS
    .button(225, 261, 'lease', [4005, 4007], { id: 3 })
    .cliloc(265, 261, 200, 18, 1150557, view.owner ? GRAY : ORANGE) // MY STALL LEASE: grey to its renter, as the game draws it
    .button(225, 285, 'bid', [4005, 4007], { id: 4 })
    .cliloc(265, 285, 200, 18, 1150556, ORANGE) // MY STALL BID
    .button(225, 309, 'match', [4005, 4007], { id: 5 })
    .cliloc(265, 309, 200, 18, 1150540, view.owner ? GRAY : ORANGE); // MY BID MATCHING: grey to its renter, as the game draws it
}

/** The bazaar's information: a heading, the client's long words on a scrolling back, and MAIN MENU back to where it was asked from. */
export function infoWindow(view: {
  title?: number;
  message: number;
  back: boolean;
}): Sheet<'back'> {
  const sheet = bazaarSheet<'back'>(520, 520).cliloc(10, 10, 500, 18, 1114513, {
    color: RED,
    args: '#1150385',
  }); // New Magincia Bazaar
  if (view.title) sheet.cliloc(10, 48, 500, 40, 1114513, { color: RED, args: `#${view.title}` });
  sheet.cliloc(10, 95, 500, 375, 1114513, {
    color: RED,
    args: `#${view.message}`,
    back: true,
    scroll: true,
  });
  if (view.back) mainMenu(sheet, 'back', 1, [0xfae, 0xfaf]);
  return sheet;
}

export type LeasePress = 'animal' | 'commodity' | 'fire' | 'abandon' | 'main';
/** My Stall Lease: the renter's stall, its lease, and hiring a broker (while there is none), firing it, or giving the stall up. */
export function leaseWindow(view: {
  stall: string;
  days: number;
  broker: boolean;
}): Sheet<LeasePress> {
  const hire = view.broker ? GRAY : ORANGE;
  const sheet = leaseHeading(bazaarSheet<LeasePress>(520, 520))
    .cliloc(138, 135, 150, 18, 1150387, RED) // Your Stall:
    .cliloc(210, 135, 150, 18, 1150530, { color: BLUE, args: view.stall }) // Stall ~1_NAME~
    .cliloc(101, 160, 150, 18, 1150388, RED) // Lease Duration:
    .cliloc(210, 160, 150, 18, 1150543, { color: BLUE, args: String(view.days) }); // ~1_DAYS~ Days
  if (!view.broker) sheet.button(175, 220, 'animal', [4005, 4007], { id: 1 });
  sheet.cliloc(210, 220, 200, 18, 1150686, hire); // HIRE ANIMAL BROKER
  if (!view.broker) sheet.button(175, 244, 'commodity', [4005, 4007], { id: 2 });
  sheet.cliloc(210, 244, 200, 18, 1150687, hire); // HIRE COMMODITY BROKER
  if (view.broker) sheet.button(175, 268, 'fire', [4005, 4007], { id: 3 });
  sheet
    .cliloc(210, 268, 200, 18, 1150688, view.broker ? ORANGE : GRAY) // FIRE BROKER
    .button(175, 292, 'abandon', [4005, 4007], { id: 4 })
    .cliloc(210, 292, 200, 18, 1150689, ORANGE); // ABANDON LEASE
  return mainMenu(sheet, 'main', 5);
}

/** Abandoning the lease, asked: only an empty stall (no broker) may be given up; one with a broker is told to fire it first. */
export function abandonWindow(view: { broker: boolean }): Sheet<'confirm'> {
  // In order to abandon your lease, your stall must be empty. ... / By clicking the CONFIRM button below, you will abandon your lease ...
  const sheet = leaseHeading(bazaarSheet<'confirm'>(520, 520)).cliloc(
    10,
    100,
    500,
    100,
    view.broker ? 1150693 : 1150694,
    RED,
  );
  if (!view.broker)
    sheet
      .cliloc(215, 350, 150, 18, 1150695, ORANGE) // CONFIRM
      .button(175, 350, 'confirm', [4005, 4007], { id: 1 });
  return sheet;
}

/** Firing the broker, asked: only one with nothing in its keeping may go. */
export function fireWindow(view: { holding: boolean }): Sheet<'confirm'> {
  // In order to fire your broker, you must empty its inventory ... / This option will release your hired broker from service ...
  const sheet = leaseHeading(bazaarSheet<'confirm'>(520, 520)).cliloc(
    10,
    100,
    500,
    100,
    view.holding ? 1150691 : 1150692,
    RED,
  );
  if (!view.holding)
    sheet
      .cliloc(215, 350, 150, 18, 1150695, ORANGE) // CONFIRM
      .button(175, 350, 'confirm', [4005, 4007], { id: 1 });
  return sheet;
}

export type HirePress = 0 | 1 | 2 | 'main';
/** Hiring a broker: one of its three stall styles, to see first. */
export function hireWindow(view: { commodity: boolean }): Sheet<HirePress> {
  const sheet = leaseHeading(bazaarSheet<HirePress>(520, 520))
    .cliloc(191, 100, 150, 18, view.commodity ? 1150687 : 1150686, RED) // HIRE COMMODITY BROKER / HIRE ANIMAL BROKER
    .cliloc(10, 130, 500, 100, 1150690, RED) // Choose a stall style from the list below to see a preview. ...
    .button(175, 244, 0, [4005, 4007], { id: 1 })
    .cliloc(210, 244, 150, 18, 1150701, RED) // STYLE 1
    .button(175, 268, 1, [4005, 4007], { id: 2 })
    .cliloc(210, 268, 150, 18, 1150702, RED) // STYLE 2
    .button(175, 292, 2, [4005, 4007], { id: 3 })
    .cliloc(210, 292, 150, 18, 1150703, RED); // STYLE 3
  return mainMenu(sheet, 'main', 4);
}

export type StylePress = 'other' | 'confirm' | 'main';
/** A style being seen in the stall: CONFIRM it, or choose another. */
export function styleWindow(view: { commodity: boolean }): Sheet<StylePress> {
  const sheet = leaseHeading(bazaarSheet<StylePress>(520, 520))
    .cliloc(200, 100, 150, 18, view.commodity ? 1150687 : 1150686, RED)
    .cliloc(10, 150, 500, 200, 1150696, RED) // The selected style is now being previewed in the stall. ...
    .cliloc(210, 370, 150, 18, 1150697, ORANGE) // CHOOSE OTHER STYLE
    .button(175, 370, 'other', [4005, 4007], { id: 1 })
    .cliloc(210, 394, 150, 18, 1150695, ORANGE) // CONFIRM
    .button(175, 394, 'confirm', [4005, 4007], { id: 2 });
  return mainMenu(sheet, 'main', 3);
}

/** One's own bid, as My Stall Bid shows it. */
export interface BidView {
  stall: string;
  /** What their account bids on: a stall, the next available one, or nothing. */
  on?: { stall: string } | { next: true };
  amount: number;
  /** Whether they lease this stall: then they may not bid on it. */
  owner: boolean;
}
export type BidPress = 'info' | 'this' | 'next' | 'main';
/** My Stall Bid: what one bids on and how much, and a bid typed, on this stall or the first available. */
export function bidWindow(view: BidView): Sheet<BidPress> {
  const sheet = leasingHeading(bazaarSheet<BidPress>(520, 520)).cliloc(
    86,
    135,
    200,
    18,
    1150389,
    RED,
  ); // You Are Bidding On:
  if (view.on && 'stall' in view.on)
    sheet.cliloc(215, 135, 100, 18, 1150541, { color: BLUE, args: view.on.stall });
  else if (view.on)
    sheet.cliloc(215, 135, 100, 18, 1150538, BLUE); // Next Available Stall
  else sheet.cliloc(215, 135, 100, 18, 1150396, BLUE); // NONE
  sheet
    .cliloc(135, 160, 150, 18, 1150407, RED) // Bid Amount:
    .html(215, 160, 100, 18, coloured(amount(view.amount), RGB_BLUE))
    .button(260, 220, 'info', [4005, 4007], { id: 1 })
    .cliloc(300, 220, 150, 18, 1150566, ORANGE) // INSTRUCTIONS
    .cliloc(125, 265, 200, 18, 1150560, RED) // BID AMOUNT
    .panel(215, 265, 295, 22, 9350)
    .entry(216, 267, 295, 'amount', '', { hue: 0 })
    .cliloc(215, 304, 250, 18, 1150568, { color: view.owner ? GRAY : BLUE, args: view.stall }); // BID ON THIS STALL (Stall ~1_STALLID~)
  if (!view.owner) sheet.button(175, 304, 'this', [4005, 4007], { id: 2 });
  sheet
    .cliloc(215, 328, 250, 18, 1150569, BLUE) // BID ON FIRST AVAILABLE
    .button(175, 328, 'next', [4005, 4007], { id: 3 })
    .cliloc(10, 360, 500, 40, 1150792, RED); // Minimum bid 1,000gp. Bids are rounded down to nearest 1,000gp ...
  return mainMenu(sheet, 'main', 4);
}

/** The top bids for a stall: up to eleven, highest first, each for this stall or the first available. */
export function topBidsWindow(view: {
  stall: string;
  bids: readonly { amount: number; specific: boolean }[];
}): Sheet<'main'> {
  const sheet = leasingHeading(bazaarSheet<'main'>(520, 520))
    .cliloc(10, 95, 500, 18, 1150562, { color: RED, args: view.stall }) // Viewing top bids for stall ~1_STALLNAME~
    .cliloc(10, 133, 245, 18, 1150560, RED) // BID AMOUNT
    .cliloc(265, 133, 245, 18, 1150561, RED); // BID TYPE
  if (view.bids.length === 0)
    sheet.cliloc(10, 171, 500, 90, 1114513, { color: RED, args: '#1150563' }); // There are currently no bids to lease this stall.
  view.bids.slice(0, 11).forEach((bid, i) => {
    sheet
      .html(10, 171 + i * 18, 200, 18, coloured(amount(bid.amount), RGB_BLUE_16))
      .cliloc(265, 171 + i * 18, 245, 18, bid.specific ? 1150558 : 1150559, BLUE); // Specific Stall / First Available
  });
  return mainMenu(sheet, 'main', 1);
}

/** What became of a bid or a match bid: one or two of the client's lines, in green, and back to where it was made. */
export function resultWindow(view: {
  first?: Line;
  second?: Line;
  /** MY STALL BID (a bid's) or MY BID MATCHING (a match bid's). */
  back: 'bid' | 'match';
}): Sheet<'back'> {
  const sheet = leasingHeading(bazaarSheet<'back'>(520, 520));
  if (view.first)
    sheet.cliloc(10, 100, 500, 120, view.first.cliloc, {
      color: GREEN,
      ...(view.first.args !== undefined ? { args: view.first.args } : {}),
    });
  if (view.second)
    sheet.cliloc(10, 240, 500, 100, view.second.cliloc, {
      color: GREEN,
      ...(view.second.args !== undefined ? { args: view.second.args } : {}),
    });
  return view.back === 'bid'
    ? sheet
        .cliloc(50, 490, 150, 18, 1150556, BLUE) // MY STALL BID
        .button(10, 490, 'back', [4005, 4007], { id: 1 })
    : sheet
        .cliloc(50, 490, 150, 18, 1150540, BLUE) // MY BID MATCHING
        .button(10, 490, 'back', [4014, 4016], { id: 1 });
}

export type MatchPress = 'info' | 'set' | 'main';
/** My Bid Matching: the renter's stall, the match bid held, and a new one typed. */
export function matchWindow(view: { stall: string; amount: number }): Sheet<MatchPress> {
  const sheet = leasingHeading(bazaarSheet<MatchPress>(520, 520))
    .cliloc(12, 100, 150, 18, 1150387, RED) // Your Stall:
    .cliloc(12, 120, 150, 18, 1150393, RED) // Bid Match Limit:
    .html(260, 100, 150, 18, coloured(escapeMarkup(view.stall), RGB_BLUE))
    .html(260, 120, 150, 18, coloured(amount(view.amount), RGB_BLUE))
    .button(175, 175, 'info', [4005, 4007], { id: 1 })
    .cliloc(215, 175, 150, 18, 1150392, ORANGE) // INFORMATION
    .cliloc(10, 230, 200, 18, 1150587, RED) // CHANGE MATCH BID
    .panel(215, 280, 295, 22, 9350)
    .entry(216, 281, 295, 'amount', '', { hue: 0 })
    .button(175, 280, 'set', [4005, 4007], { id: 2 });
  return mainMenu(sheet, 'main', 3);
}

/** Shop Recall Rune: a rune marked for the stall, for a hundred gold from the bank. */
export function runeWindow(): Sheet<'buy'> {
  return bazaarSheet<'buy'>(520, 520)
    .cliloc(195, 5, 150, 18, 1150385, RED) // New Magincia Bazaar
    .cliloc(217, 40, 150, 18, 1151508, RED) // Shop Recall Rune
    .cliloc(10, 120, 500, 18, 1150458, RED) // For a charge of 100gp, you will receive a recall rune marked for your bazaar stall.
    .button(175, 150, 'buy', [4005, 4007], { id: 1 })
    .html(215, 150, 150, 18, coloured('PURCHASE', RGB_ORANGE));
}

// ---- a commodity broker ----------------------------------------------------------------------------------

/** A broker's shop and name, as the top of its windows shows them. */
export interface ShopHeading {
  shop?: string;
  broker: string;
}
/** Commodity Broker (or Animal Broker), the shop's name and its proprietor, across a window `width` wide. */
function shopHeading<T>(
  sheet: Sheet<T>,
  view: ShopHeading,
  width: number,
  title: number,
  split: number,
): Sheet<T> {
  sheet.cliloc(10, 10, width - 20, 18, 1114513, { color: RED, args: `#${title}` });
  if (view.shop) sheet.html(10, 37, width - 20, 18, coloured(shopName(view.shop), RGB_BLUE));
  else sheet.cliloc(10, 37, width - 20, 18, 1114513, { color: BLUE, args: '#1150314' }); // This Shop Has No Name
  return sheet
    .cliloc(10, 55, split - 10, 18, 1114514, { color: BLUE, args: '#1150313' }) // Proprietor:
    .html(split + 20, 55, width - split - 30, 18, coloured(escapeMarkup(view.broker), RGB_BLUE));
}

/** A broker's account, as its owner menu shows it. */
export interface AccountView extends ShopHeading {
  balance: number;
  bank: number;
  fee: number;
}
export type CommodityOwnerPress =
  'info' | 'name' | 'withdraw' | 'deposit' | 'add' | 'view' | 'prices';
/** A commodity broker to its renter (OWNER MENU): its account, the shop's name, gold to move, and its stock to add to, look over and price. */
export function commodityOwnerWindow(view: AccountView): Sheet<CommodityOwnerPress> {
  const sheet = bazaarSheet<CommodityOwnerPress>(520, 520);
  shopHeading(sheet, view, 520, 1150636, 260); // Commodity Broker
  return sheet
    .cliloc(10, 100, 500, 18, 1114513, { color: GREEN, args: '#1150328' }) // OWNER MENU
    .button(150, 150, 'info', [4005, 4007], { id: 1 })
    .cliloc(190, 150, 200, 18, 1150392, ORANGE) // INFORMATION
    .cliloc(38, 180, 200, 18, 1150199, RED) // Broker Account Balance
    .html(190, 180, 300, 18, amount(view.balance))
    .cliloc(68, 200, 200, 18, 1150149, GREEN) // Your Bank Balance:
    .html(190, 200, 200, 18, amount(view.bank))
    .cliloc(32, 230, 200, 18, 1150329, ORANGE) // Broker Sales Comission
    .cliloc(190, 230, 100, 18, 1150330, ORANGE) // 5%
    .cliloc(109, 250, 200, 18, 1150331, ORANGE) // Weekly Fee:
    .html(190, 250, 100, 18, amount(view.fee))
    .cliloc(113, 280, 200, 18, 1150332, ORANGE) // Shop Name:
    .panel(190, 280, 285, 22, 9350)
    .entry(191, 280, 285, 'name', view.shop ?? '', { hue: ENTRY_HUE })
    .button(480, 280, 'name', [4014, 4016], { id: 2 })
    .cliloc(85, 305, 150, 18, 1150195, ORANGE) // Withdraw Funds
    .panel(190, 305, 285, 22, 9350)
    .entry(191, 305, 285, 'withdraw', '', { hue: ENTRY_HUE })
    .button(480, 305, 'withdraw', [4014, 4016], { id: 3 })
    .cliloc(97, 330, 150, 18, 1150196, ORANGE) // Deposit Funds
    .panel(190, 330, 285, 22, 9350)
    .entry(191, 330, 285, 'deposit', '', { hue: ENTRY_HUE })
    .button(480, 330, 'deposit', [4014, 4016], { id: 4 })
    .button(150, 365, 'add', [4005, 4007], { id: 5 })
    .cliloc(190, 365, 200, 18, 1150192, ORANGE) // ADD TO INVENTORY
    .button(150, 390, 'view', [4005, 4007], { id: 6 })
    .cliloc(190, 390, 300, 18, 1150193, ORANGE) // VIEW INVENTORY / REMOVE ITEMS
    .button(150, 415, 'prices', [4005, 4007], { id: 7 })
    .cliloc(190, 415, 300, 18, 1150194, ORANGE); // SET PRICES AND LIMITS
}

/** While commodities are aimed at to add: how it is done, and no buttons (the aiming is ended by Escape). */
export function addingWindow(view: ShopHeading): Sheet<never> {
  const sheet = bazaarSheet<never>(520, 520, false);
  shopHeading(sheet, view, 520, 1150636, 260);
  // Target commodity items or filled commodity deeds in your backpack to add them to the broker's inventory. ...
  return sheet.cliloc(10, 100, 500, 400, 1150209, ORANGE);
}

/** One of a broker's commodities, by the client's name for it. */
export interface GoodsRow {
  label: number;
  stock: number;
  buyPrice: number;
  buyLimit: number;
  sellPrice: number;
  sellLimit: number;
}
/** How many rows a broker's lists show to a page. */
export const PER_PAGE = 10;
/** The page a list shows: the one its chosen row is on, or the one turned to. */
export const pageOf = (selected: number, page: number): number =>
  selected > -1 ? Math.floor(selected / PER_PAGE) : page;

export type PricesPress = 'info' | 'back' | 'forward' | 'set' | 'main' | { edit: number };
/** Set Prices and Limits: each commodity's buy and sell prices and limits, one chosen to edit and its four new numbers typed. */
export function pricesWindow(view: {
  goods: readonly GoodsRow[];
  selected: number;
  page: number;
}): Sheet<PricesPress> {
  const page = pageOf(view.selected, view.page);
  const sheet = bazaarSheet<PricesPress>(520, 520)
    .cliloc(10, 10, 500, 18, 1114513, { color: RED, args: '#1150636' }) // Commodity Broker
    .button(150, 40, 'info', [4005, 4007], { id: 1 })
    .cliloc(190, 40, 200, 18, 1150392, ORANGE) // INFORMATION
    .cliloc(100, 65, 100, 18, 1150140, ORANGE) // ITEM
    .cliloc(170, 65, 100, 18, 1150204, ORANGE) // BUY AT
    .cliloc(230, 65, 100, 18, 1150645, ORANGE) // BUY LMT
    .cliloc(315, 65, 100, 18, 1150205, ORANGE) // SELL AT
    .cliloc(380, 65, 100, 18, 1150646, ORANGE) // SELL LMT
    .cliloc(475, 65, 40, 18, 1150647, ORANGE); // EDIT
  const start = page * PER_PAGE;
  view.goods.slice(start, start + PER_PAGE).forEach((one, n) => {
    const i = start + n;
    const y = 85 + n * 22;
    const [hue, rgb] = i === view.selected ? [YELLOW, RGB_YELLOW] : [ORANGE, RGB_ORANGE];
    sheet
      .cliloc(1, y, 130, 18, 1114514, { color: hue, args: `#${one.label}` })
      .html(170, y, 45, 18, coloured(right(amount(one.buyPrice)), rgb))
      .html(230, y, 80, 18, coloured(right(amount(one.buyLimit)), rgb))
      .html(315, y, 45, 18, coloured(right(amount(one.sellPrice)), rgb))
      .html(380, y, 80, 18, coloured(right(amount(one.sellLimit)), rgb))
      .button(475, y, { edit: i }, [4014, 4016], { id: 2 + i });
  });
  if (page > 0) sheet.button(162, 321, 'back', [4014, 4016], { id: 400 });
  if (view.goods.length - start > PER_PAGE)
    sheet.button(390, 321, 'forward', [4005, 4007], { id: 401 });
  const box = (y: number, x: number, label: number, name: string) =>
    sheet
      .cliloc(x, y, 100, 18, label, BLUE)
      .panel(190, y, 300, 18, 9350)
      .entry(191, y - 1, 320, name, '', { hue: ENTRY_HUE });
  box(345, 124, 1150204, 'buyPrice'); // BUY AT
  box(370, 114, 1150645, 'buyLimit'); // BUY LMT
  box(395, 118, 1150205, 'sellPrice'); // SELL AT
  box(420, 108, 1150646, 'sellLimit'); // SELL LMT
  sheet.button(140, 450, 'set', [4005, 4007], { id: 500 }).cliloc(190, 450, 200, 18, 1150232, RED); // SET PRICES
  return mainMenu(sheet, 'main', 501);
}

export type StockPress =
  | 'withdraw'
  | 'remove'
  | 'back'
  | 'forward'
  | 'main'
  | { select: number }
  | { up: number }
  | { down: number };
/** View Inventory: each commodity and its stock, one chosen to take out as deeds or to remove, and the list put in order. */
export function stockWindow(view: {
  goods: readonly { label: number; stock: number }[];
  selected: number;
  page: number;
}): Sheet<StockPress> {
  const page = pageOf(view.selected, view.page);
  const sheet = bazaarSheet<StockPress>(660, 520)
    .cliloc(10, 10, 640, 18, 1114513, { color: RED, args: '#1150636' }) // Commodity Broker
    .cliloc(10, 40, 640, 60, 1150641, ORANGE) // Click the button next to the commodity ...
    .cliloc(235, 125, 150, 18, 1150140, ORANGE) // ITEM
    .cliloc(360, 125, 150, 18, 1150201, ORANGE) // IN STOCK
    .cliloc(440, 125, 150, 18, 1150639, ORANGE) // SELECT
    .cliloc(540, 125, 55, 18, 1150855, ORANGE) // DOWN
    .cliloc(600, 125, 55, 18, 1150856, ORANGE); // UP
  const start = page * PER_PAGE;
  view.goods.slice(start, start + PER_PAGE).forEach((one, n) => {
    const i = start + n;
    const y = 150 + n * 20;
    const [hue, rgb] = i === view.selected ? [YELLOW, RGB_YELLOW] : [ORANGE, RGB_ORANGE];
    sheet
      .cliloc(1, y, 260, 18, 1114514, { color: hue, args: `#${one.label}` })
      .html(360, y, 55, 18, coloured(right(amount(one.stock)), rgb))
      .button(440, y, { select: i }, [4014, 4016], { id: 1000 + i });
    if (i > 0) sheet.button(600, y, { up: i }, [250, 251], { id: 1500 + i });
    if (i < view.goods.length - 1) sheet.button(540, y, { down: i }, [252, 253], { id: 2000 + i });
  });
  if (page > 0) sheet.button(162, 350, 'back', [4014, 4016], { id: 400 });
  if (view.goods.length - start > PER_PAGE)
    sheet.button(390, 350, 'forward', [4005, 4007], { id: 401 });
  sheet
    .cliloc(160, 415, 150, 18, 1150202, ORANGE) // WITHDRAW
    .panel(250, 415, 360, 22, 9350)
    .entry(251, 415, 358, 'amount', '', { hue: ENTRY_HUE })
    .button(620, 415, 'withdraw', [4014, 4016], { id: 1 });
  if (view.selected > -1)
    sheet
      .html(50, 460, 200, 18, coloured('Remove from Inventory', RGB_RED))
      .button(10, 460, 'remove', [4020, 4022], { id: 3 });
  return mainMenu(sheet, 'main', 501);
}

/** The game's warning window, in its own words or the script's: Break (go on) or Close, then the button. */
export function warningWindow(view: { title: string; text: string }): Sheet<'confirm'> {
  return new Sheet<'confirm'>({
    width: 348,
    height: 262,
    frame: 0,
    at: [120, 50],
    closable: false,
    kind: BAZAAR_WINDOW,
  })
    .tiled(0, 0, 348, 262, 0xa8e)
    .alpha(0, 0, 348, 262)
    .picture(0, 15, 0x27a8)
    .tiled(0, 30, 17, 200, 0x27a7)
    .picture(0, 230, 0x27aa)
    .picture(15, 230, 0x280c)
    .tiled(30, 0, 300, 17, 0x280a)
    .picture(315, 0, 0x280e)
    .picture(15, 244, 0x280c)
    .tiled(30, 244, 300, 17, 0x280a)
    .picture(315, 244, 0x280e)
    .picture(330, 15, 0x27a8)
    .tiled(330, 30, 17, 200, 0x27a7)
    .picture(330, 230, 0x27aa)
    .picture(333, 2, 0x2716)
    .picture(315, 248, 0x2716)
    .picture(2, 248, 0x2716)
    .picture(2, 2, 0x2716)
    .html(25, 25, 200, 20, coloured(escapeMarkup(view.title), '#FF0000'))
    .picture(25, 40, 0xbbf)
    .html(25, 55, 300, 120, coloured(escapeMarkup(view.text), '#FFFFFF'))
    .radio(25, 175, 'break', { on: true, art: [0x25f8, 0x25fb], id: 1 })
    .radio(25, 210, 'close', { art: [0x25f8, 0x25fb], id: 0 })
    .cliloc(60, 180, 280, 20, 1074976, 0xffffff) // Break
    .cliloc(60, 215, 280, 20, 1074977, 0xffffff) // Close
    .button(265, 220, 'confirm', [0xf7, 0xf8], { id: 2 });
}

/** Removing a commodity from the broker, asked: its stock comes back. */
export const removeEntryWindow = (): Sheet<'confirm'> =>
  warningWindow({
    title: 'Remove Commodity Confirmation',
    text: 'Are you sure you want to remove this entry from your commodity broker? Any unused stock will be placed in your bankbox.',
  });

/** A commodity as a customer sees it: what the broker sells it at and how many, and what it buys at and how many. */
export interface TradeRow {
  label: number;
  sellPrice: number;
  /** Shown beside the selling price, when it sells. */
  forSale?: number;
  buyPrice: number;
  /** Shown beside the buying price, when it buys. */
  wanted?: number;
  canBuy: boolean;
  canSell: boolean;
}
export type CustomerPress = 'info' | 'back' | 'forward' | 'trade' | 'main';
/** A pick in the customer's list: a commodity to buy, or one to sell. */
export type TradePick = { buy: number } | { sell: number };
/**
 * A commodity broker to a customer: every commodity it deals in, what it
 * sells and buys each at and how many, one picked to buy (left) or sell
 * (right), and the QUANTITY to TRADE. With `notice`, the client's words of
 * why a trade cannot be made (or INFORMATION's), and MAIN MENU back.
 */
export function customerWindow(
  view: ShopHeading & {
    goods: readonly TradeRow[];
    page: number;
    notice?: number;
  },
): Sheet<CustomerPress> {
  const sheet = bazaarSheet<CustomerPress>(655, 520);
  shopHeading(sheet, view, 660, 1150636, 320);
  if (view.notice !== undefined) {
    if (view.notice === 1150654)
      sheet.cliloc(10, 127, 640, 354, 1150654, { color: ORANGE, back: true, scroll: true }); // This broker trades in commodities. ...
    else sheet.cliloc(10, 127, 640, 354, 1114513, { color: ORANGE, args: `#${view.notice}` });
    return mainMenu(sheet, 'main', 999, [0xfae, 0xfaf]);
  }
  sheet
    .button(190, 91, 'info', [4005, 4007], { id: 1 })
    .cliloc(230, 91, 420, 22, 1150392, ORANGE) // INFORMATION
    .cliloc(10, 124, 54, 20, 1150656, ORANGE) // BUY
    .cliloc(70, 124, 54, 20, 1150659, ORANGE) // PRICE
    .cliloc(130, 124, 109, 20, 1150658, ORANGE) // LIMIT
    .cliloc(245, 124, 164, 20, 1114513, { color: ORANGE, args: '#1150655' }) // COMMODITY
    .cliloc(415, 124, 54, 20, 1114514, { color: ORANGE, args: '#1150659' }) // PRICE
    .cliloc(475, 124, 109, 20, 1114514, { color: ORANGE, args: '#1150658' }) // LIMIT
    .cliloc(590, 124, 54, 20, 1114514, { color: ORANGE, args: '#1150657' }); // SELL
  if (view.goods.length === 0) {
    sheet.cliloc(10, 153, 640, 20, 1114513, { color: ORANGE, args: '#1150638' }); // There are no commodities in this broker's inventory.
    return sheet;
  }
  const start = view.page * PER_PAGE;
  view.goods.slice(start, start + PER_PAGE).forEach((one, n) => {
    const i = start + n;
    const y = 153 + n * 20;
    if (one.sellPrice > 0) sheet.html(70, y, 54, 20, coloured(amount(one.sellPrice), RGB_ORANGE));
    else sheet.cliloc(70, y, 54, 20, 1150397, ORANGE); // N/A
    if (one.forSale !== undefined)
      sheet.html(130, y, 109, 20, coloured(amount(one.forSale), RGB_ORANGE));
    sheet.cliloc(200, y, 164, 20, 1114514, { color: ORANGE, args: `#${one.label}` });
    if (one.buyPrice > 0)
      sheet.html(415, y, 54, 20, coloured(right(amount(one.buyPrice)), RGB_ORANGE));
    else sheet.cliloc(415, y, 54, 20, 1150397, ORANGE); // N/A
    if (one.wanted !== undefined)
      sheet.html(475, y, 109, 20, coloured(right(amount(one.wanted)), RGB_ORANGE));
    if (one.canBuy)
      sheet.option<TradePick>(10, y, 'pick', { buy: i }, { art: [0xfa5, 0xfa6], id: 2 + i });
    if (one.canSell)
      sheet.option<TradePick>(590, y, 'pick', { sell: i }, { art: [0xfae, 0xfaf], id: 102 + i });
  });
  if (view.page > 0)
    sheet
      .button(60, 362, 'back', [0xfae, 0xfaf], { id: 400 })
      .cliloc(100, 362, 230, 40, 1044044, ORANGE); // PREV PAGE
  if (view.goods.length - start > PER_PAGE)
    sheet
      .button(570, 362, 'forward', [0xfa5, 0xfa6], { id: 401 })
      .cliloc(330, 362, 230, 40, 1114514, { color: ORANGE, args: '#1044045' }); // NEXT PAGE
  return sheet
    .cliloc(10, 421, 210, 22, 1114514, { color: BLUE, args: '#1150662' }) // QUANTITY
    .panel(230, 421, 420, 22, 0x2486)
    .entry(232, 423, 416, 'amount', '', { hue: ENTRY_HUE })
    .button(190, 445, 'trade', [4005, 4007], { id: 500 })
    .cliloc(230, 445, 420, 22, 1077761, ORANGE); // TRADE
}

/** A trade asked first: what is bought or sold, how many, and the gold that changes hands. */
export function tradeWindow(
  view: ShopHeading & {
    buy: boolean;
    label: number;
    amount: number;
    total: number;
  },
): Sheet<'trade' | 'main'> {
  const sheet = bazaarSheet<'trade' | 'main'>(660, 520);
  shopHeading(sheet, view, 660, 1150636, 320);
  sheet
    .cliloc(10, 127, 640, 64, 1114513, { color: RED, args: '#1150666' }) // Please review the details of this transaction. ...
    .cliloc(10, 193, 210, 18, 1114514, { color: ORANGE, args: view.buy ? '#1150144' : '#1150145' }) // You are BUYING: / You are SELLING:
    .cliloc(230, 193, 420, 18, view.label, DARK_GREEN)
    .cliloc(10, 213, 210, 18, 1114514, { color: ORANGE, args: view.buy ? '#1150152' : '#1150153' }) // Quantity to Buy: / Quantity to Sell:
    .html(230, 213, 420, 18, coloured(String(view.amount), RGB_DARK_GREEN))
    .cliloc(10, 233, 210, 18, 1114514, { color: ORANGE, args: view.buy ? '#1150246' : '#1150251' }) // Total Cost: / Gold You Will Receive:
    .html(230, 233, 420, 18, coloured(amount(view.total), RGB_DARK_GREEN))
    .cliloc(230, 253, 420, 22, 1150143, ORANGE) // TRADE
    .button(190, 253, 'trade', [0xfa5, 0xfa6], { id: view.buy ? 1 : 2 });
  return mainMenu(sheet, 'main', 3, [0xfae, 0xfaf]);
}

// ---- an animal broker ------------------------------------------------------------------------------------

export type PetOwnerPress = 'info' | 'name' | 'withdraw' | 'deposit' | 'add' | 'take' | 'prices';
/** An animal broker to its renter (Owner Menu): its account, the shop's name, gold to move, and pets to put in, take back and price. */
export function petOwnerWindow(view: AccountView): Sheet<PetOwnerPress> {
  const sheet = bazaarSheet<PetOwnerPress>().cliloc(215, 10, 200, 18, 1150311, RED); // Animal Broker
  if (view.shop) sheet.html(173, 40, 173, 18, coloured(shopName(view.shop), RGB_BLUE));
  else sheet.cliloc(180, 40, 200, 18, 1150314, BLUE); // This Shop Has No Name
  return sheet
    .html(173, 65, 173, 18, coloured(centred(`Proprietor: ${escapeMarkup(view.broker)}`), RGB_BLUE))
    .cliloc(215, 100, 200, 18, 1150328, GREEN) // Owner Menu
    .button(150, 150, 'info', [4005, 4007], { id: 1 })
    .cliloc(190, 150, 200, 18, 1150392, ORANGE) // INFORMATION
    .cliloc(39, 180, 200, 18, 1150199, RED) // Broker Account Balance
    .html(190, 180, 300, 18, amount(view.balance))
    .cliloc(68, 200, 200, 18, 1150149, GREEN) // Your Bank Balance:
    .html(190, 200, 200, 18, amount(view.bank))
    .cliloc(32, 230, 200, 18, 1150329, ORANGE) // Broker Sales Comission
    .cliloc(190, 230, 100, 18, 1150330) // 5%
    .cliloc(110, 250, 200, 18, 1150331, ORANGE) // Weekly Fee:
    .html(190, 250, 250, 18, amount(view.fee))
    .cliloc(113, 280, 200, 18, 1150332, ORANGE) // Shop Name:
    .panel(190, 280, 285, 22, 9350)
    .entry(191, 280, 285, 'name', view.shop ?? '', { hue: ENTRY_HUE })
    .button(480, 280, 'name', [4014, 4016], { id: 2 })
    .cliloc(83, 305, 150, 18, 1150195, ORANGE) // Withdraw Funds
    .panel(190, 305, 285, 22, 9350)
    .entry(191, 305, 285, 'withdraw', '', { hue: ENTRY_HUE })
    .button(480, 305, 'withdraw', [4014, 4016], { id: 3 })
    .cliloc(95, 330, 150, 18, 1150196, ORANGE) // Deposit Funds
    .panel(190, 330, 285, 22, 9350)
    .entry(191, 330, 285, 'deposit', '', { hue: ENTRY_HUE })
    .button(480, 330, 'deposit', [4014, 4016], { id: 4 })
    .button(150, 365, 'add', [4005, 4007], { id: 5 })
    .cliloc(190, 365, 320, 18, 1150276, ORANGE) // TRANSFER STABLED PETS TO MERCHANT
    .button(150, 390, 'take', [4005, 4007], { id: 6 })
    .cliloc(190, 390, 320, 18, 1150277, ORANGE) // TRANSFER MERCHANT INVENTORY TO STABLE
    .button(150, 415, 'prices', [4005, 4007], { id: 7 })
    .cliloc(190, 415, 320, 18, 1150334, ORANGE); // VIEW INVENTORY / EDIT PRICES
}

/** A pet as the broker's lists name it: its name and its kind. */
export interface PetRow {
  name: string;
  type: string;
  price?: number;
}
const petLine = (pet: PetRow): string => `${pet.name}\t${pet.type}`;

export type AddPetPress = 'add' | 'main' | { pick: number };
/** Add Pet to Broker Inventory: the pets in one's stables, one picked, and the price it is offered at. */
export function addPetWindow(view: {
  pets: readonly PetRow[];
  selected: number;
}): Sheet<AddPetPress> {
  const sheet = bazaarSheet<AddPetPress>()
    .cliloc(215, 10, 200, 18, 1150311, RED) // Animal Broker
    .cliloc(145, 50, 250, 18, 1150337, RED) // ADD PET TO BROKER INVENTORY
    .cliloc(10, 100, 500, 40, 1150338, GREEN); // Click the button next to a pet to select it. ...
  view.pets.forEach((pet, i) => {
    sheet
      .button(10, 150 + i * 22, { pick: i }, [4005, 4007], { id: i + 1 })
      .cliloc(60, 150 + i * 22, 200, 18, 1150340, {
        color: i === view.selected ? YELLOW : ORANGE,
        args: petLine(pet),
      }); // ~1_NAME~ (~2_type~)
  });
  sheet
    .cliloc(215, 380, 100, 18, 1150339, ORANGE) // ADD PET
    .button(175, 405, 'add', [4005, 4007], { id: 501 })
    .panel(215, 405, 295, 22, 9350)
    .entry(216, 405, 294, 'price', '', { hue: 0 });
  return mainMenu(sheet, 'main', 500);
}

export type TakePetPress = 'take' | 'main' | { pick: number };
/** The broker's pets, one picked to go back to one's stables (REMOVE PET). */
export function takePetWindow(view: {
  pets: readonly PetRow[];
  selected: number;
}): Sheet<TakePetPress> {
  const sheet = bazaarSheet<TakePetPress>()
    .cliloc(215, 10, 200, 18, 1150311, RED) // Animal Broker
    .cliloc(145, 50, 250, 18, 1150337, RED) // ADD PET TO BROKER INVENTORY (as the game heads it)
    .cliloc(10, 80, 500, 40, 1150633, GREEN); // Click the button next to a pet to select it, then click the REMOVE PET button below ...
  view.pets.forEach((pet, i) => {
    sheet
      .button(10, 130 + i * 20, { pick: i }, [4005, 4007], { id: i + 1 })
      .cliloc(50, 130 + i * 20, 200, 18, 1150340, {
        color: i === view.selected ? YELLOW : ORANGE,
        args: petLine(pet),
      });
  });
  sheet
    .cliloc(215, 405, 150, 18, 1150632, ORANGE) // REMOVE PET
    .button(175, 405, 'take', [4014, 4016], { id: 501 });
  return mainMenu(sheet, 'main', 500);
}

export type PetPricesPress = 'set' | 'main' | { pick: number };
/** The broker's pets with their names, kinds and prices, one picked and its new price typed (SET PRICE). */
export function petPricesWindow(view: {
  pets: readonly PetRow[];
  selected: number;
}): Sheet<PetPricesPress> {
  const sheet = bazaarSheet<PetPricesPress>()
    .cliloc(215, 10, 200, 18, 1150311, RED) // Animal Broker
    .cliloc(60, 90, 100, 18, 1150347, ORANGE) // NAME
    .cliloc(220, 90, 100, 18, 1150348, ORANGE) // TYPE
    .cliloc(400, 90, 100, 18, 1150349, ORANGE); // PRICE
  view.pets.forEach((pet, i) => {
    const rgb = i === view.selected ? RGB_YELLOW : RGB_ORANGE;
    const y = 130 + i * 22;
    sheet
      .html(60, y, 200, 18, coloured(escapeMarkup(pet.name || 'Unknown'), rgb))
      .html(220, y, 200, 18, coloured(escapeMarkup(pet.type), rgb))
      .html(400, y, 110, 18, coloured(amount(pet.price ?? 0), rgb))
      .button(10, y, { pick: i }, [4005, 4007], { id: i + 3 });
  });
  const price = view.pets[view.selected]?.price ?? 0;
  sheet
    .cliloc(215, 380, 150, 18, 1150627, BLUE) // SET PRICE
    .panel(215, 405, 295, 22, 9350)
    .entry(216, 405, 294, 'price', amount(price), { hue: 0 })
    .button(175, 405, 'set', [4005, 4007], { id: 500 });
  return mainMenu(sheet, 'main', 1);
}

export type PetShopPress = 'main' | { lore: number } | { view: number } | { buy: number };
/** An animal broker to a customer: the pets for sale, each to look over (LORE), see in the pen (VIEW) or BUY. */
export function petShopWindow(
  view: ShopHeading & { pets: readonly PetRow[] },
): Sheet<PetShopPress> {
  const sheet = bazaarSheet<PetShopPress>();
  shopHeading(sheet, view, 520, 1150311, 250); // Animal Broker
  if (view.pets.length === 0) {
    sheet.cliloc(10, 127, 500, 534, 1114513, { color: ORANGE, args: '#1150336' }); // The animal broker has no pets in its inventory.
    return mainMenu(sheet, 'main', 1, [0xfae, 0xfaf]);
  }
  sheet
    .cliloc(10, 91, 500, 18, 1114513, { color: GREEN, args: '#1150346' }) // PETS FOR SALE
    .cliloc(10, 118, 500, 72, 1114513, { color: GREEN, args: '#1150352' }) // LORE: See the animal's ...
    .cliloc(10, 199, 52, 18, 1150351, ORANGE) // LORE
    .cliloc(68, 199, 52, 18, 1150353, ORANGE) // VIEW
    .cliloc(126, 199, 104, 18, 1150347, ORANGE) // NAME
    .cliloc(236, 199, 104, 18, 1150348, ORANGE) // TYPE
    .cliloc(346, 199, 104, 18, 1114514, { color: ORANGE, args: '#1150349' }) // PRICE
    .cliloc(456, 199, 52, 18, 1150350, ORANGE); // BUY
  view.pets.forEach((pet, i) => {
    const y = 219 + i * 20;
    sheet
      .button(10, y, { lore: i }, [4011, 4013], { id: 100 + i })
      .button(68, y, { view: i }, [4008, 4010], { id: 200 + i })
      .html(126, y, 104, 14, coloured(escapeMarkup(pet.name), RGB_BLUE))
      .html(236, y, 104, 20, coloured(escapeMarkup(pet.type), RGB_BLUE))
      .html(346, y, 104, 20, coloured(right(amount(pet.price ?? 0)), RGB_GREEN))
      .button(456, y, { buy: i }, [4014, 4016], { id: 300 + i });
  });
  return sheet;
}

/** A pet's purchase asked first: its name, kind and price, and ACCEPT. */
export function buyPetWindow(view: ShopHeading & PetRow): Sheet<'accept' | 'main'> {
  const sheet = bazaarSheet<'accept' | 'main'>();
  shopHeading(sheet, view, 520, 1150311, 250);
  sheet
    .cliloc(10, 91, 500, 18, 1114513, { color: GREEN, args: '#1150375' }) // PURCHASE PET
    .cliloc(10, 118, 500, 72, 1114513, { color: GREEN, args: '#1150370' }) // Please confirm your purchase order below ...
    .cliloc(10, 235, 245, 18, 1114514, { color: ORANGE, args: '#1150372' }) // Animal Name:
    .cliloc(10, 255, 245, 18, 1114514, { color: ORANGE, args: '#1150371' }) // Animal Type:
    .cliloc(10, 275, 245, 18, 1114514, { color: ORANGE, args: '#1150373' }) // Sale Price:
    .html(265, 235, 245, 18, coloured(escapeMarkup(view.name), RGB_BLUE))
    .html(265, 255, 245, 18, coloured(escapeMarkup(view.type), RGB_BLUE))
    .html(265, 275, 245, 18, coloured(amount(view.price ?? 0), RGB_BLUE))
    .cliloc(265, 295, 245, 22, 1150374, ORANGE) // ACCEPT
    .button(225, 295, 'accept', [4005, 4007], { id: 1 });
  return mainMenu(sheet, 'main', 2, [0xfae, 0xfaf]);
}

/** Why a pet could not be bought, in the client's words. */
export function petRefusedWindow(view: ShopHeading & { cliloc: number }): Sheet<'main'> {
  const sheet = bazaarSheet<'main'>();
  shopHeading(sheet, view, 520, 1150311, 250);
  sheet.cliloc(10, 127, 500, 534, 1114513, { color: ORANGE, args: `#${view.cliloc}` });
  return mainMenu(sheet, 'main', 1, [0xfae, 0xfaf]);
}

// ---- the previews ----------------------------------------------------------------------------------------

const SHOP = { shop: 'The Ingot Exchange', broker: 'Brutus' };
const GOODS: GoodsRow[] = [
  1027154, 1027127, 1044458, 1023964, 1047016, 1023902, 1044486, 1015001, 1027133, 1028106, 1044587,
].map((label, i) => ({
  label,
  stock: 100 + i * 40,
  buyPrice: i === 4 ? 0 : 4 + i,
  buyLimit: 400,
  sellPrice: i === 2 ? 0 : 6 + i,
  sellLimit: 20,
}));
const PETS: PetRow[] = [
  { name: 'Dobbin', type: 'pack horse', price: 2500 },
  { name: 'a horse', type: 'horse', price: 1500 },
];
const leads = (window: string, preview: string) => () => ({ window, preview });
previews(
  'bazaar stall sign',
  {
    'not leased': () =>
      leasingWindow({ stall: 'A-1', tenant: { none: true }, days: 7, owner: false }),
    'another leases it': () =>
      leasingWindow({
        stall: 'A-1',
        tenant: { name: sample.name(2) },
        shop: SHOP.shop,
        days: 7,
        owner: false,
      }),
    'its renter': () =>
      leasingWindow({ stall: 'A-1', tenant: { you: true }, shop: SHOP.shop, days: 7, owner: true }),
    information: () => infoWindow({ title: 1150386, message: 1150391, back: true }),
    'the top bids': () =>
      topBidsWindow({
        stall: 'A-1',
        bids: [
          { amount: 12000, specific: true },
          { amount: 9000, specific: false },
          { amount: 3000, specific: true },
        ],
      }),
    'no bids': () => topBidsWindow({ stall: 'A-1', bids: [] }),
    'my stall bid': () =>
      bidWindow({ stall: 'A-1', on: { next: true }, amount: 3000, owner: false }),
    'my stall bid, leasing it': () => bidWindow({ stall: 'A-1', amount: 0, owner: true }),
    'a bid placed': () =>
      resultWindow({
        first: { cliloc: 1150578, args: `\t3,000\t\t10,000\t7,000` },
        second: { cliloc: 1150585, args: 'A-1' },
        back: 'bid',
      }),
    'my bid matching': () => matchWindow({ stall: 'A-1', amount: 5000 }),
    'a match bid raised': () =>
      resultWindow({
        first: { cliloc: 1150589, args: '5,000\t8,000\t3,000\t10,000\t7,000' },
        back: 'match',
      }),
    'my stall lease': () => leaseWindow({ stall: 'A-1', days: 7, broker: false }),
    'my stall lease, a broker hired': () => leaseWindow({ stall: 'A-1', days: 7, broker: true }),
    'hire a broker': {
      draw: () => hireWindow({ commodity: true }),
      leads: (pressed) =>
        typeof pressed === 'number'
          ? { window: 'bazaar stall sign', preview: 'a style seen' }
          : undefined,
    },
    'a style seen': () => styleWindow({ commodity: true }),
    'fire the broker': () => fireWindow({ holding: false }),
    'fire the broker, holding stock': () => fireWindow({ holding: true }),
    'abandon the lease': () => abandonWindow({ broker: false }),
    'abandon the lease, a broker hired': () => abandonWindow({ broker: true }),
    'a recall rune': () => runeWindow(),
  },
  {
    description:
      "A New Magincia Bazaar stall's sign, as the game draws it: Stall Leasing and its pages (top bids, one's bid and match bid, the renter's lease, hiring, firing and abandoning) and the recall rune.",
    file: import.meta.url,
  },
);
previews(
  'bazaar broker',
  {
    'commodities, to its renter': () =>
      commodityOwnerWindow({ ...SHOP, balance: 2190, bank: 48000, fee: 84 }),
    'adding commodities': () => addingWindow(SHOP),
    'prices and limits': () => pricesWindow({ goods: GOODS, selected: 1, page: 0 }),
    'prices, the last page': () => pricesWindow({ goods: GOODS, selected: -1, page: 1 }),
    'its stock': () => stockWindow({ goods: GOODS, selected: 2, page: 0 }),
    'a commodity removed, asked': () => removeEntryWindow(),
    'commodities, to a customer': {
      draw: () =>
        customerWindow({
          ...SHOP,
          page: 0,
          goods: GOODS.map((one) => ({
            label: one.label,
            sellPrice: one.sellPrice,
            buyPrice: one.buyPrice,
            ...(one.sellPrice > 0 ? { forSale: one.stock - one.sellLimit } : {}),
            ...(one.buyPrice > 0 ? { wanted: one.buyLimit - one.stock } : {}),
            canBuy: one.sellPrice > 0,
            canSell: one.buyPrice > 0,
          })),
        }),
      leads: (pressed) =>
        pressed === 'trade' ? { window: 'bazaar broker', preview: 'a trade asked' } : undefined,
    },
    'nothing to trade': () => customerWindow({ broker: 'Brutus', page: 0, goods: [] }),
    'a trade refused': () => customerWindow({ ...SHOP, page: 0, goods: [], notice: 1150252 }),
    'a trade asked': () =>
      tradeWindow({ ...SHOP, buy: true, label: 1027154, amount: 20, total: 200 }),
    'animals, to its renter': () =>
      petOwnerWindow({
        shop: 'Stable of the South',
        broker: 'Ada',
        balance: 0,
        bank: 5000,
        fee: 200,
      }),
    'a pet put in': () => addPetWindow({ pets: PETS, selected: 0 }),
    'a pet taken back': () => takePetWindow({ pets: PETS, selected: -1 }),
    'pet prices': () => petPricesWindow({ pets: PETS, selected: 1 }),
    'animals, to a customer': {
      draw: () => petShopWindow({ shop: 'Stable of the South', broker: 'Ada', pets: PETS }),
      leads: leads('bazaar broker', 'a pet bought, asked'),
    },
    'no animals': () => petShopWindow({ broker: 'Ada', pets: [] }),
    'a pet bought, asked': () => buyPetWindow({ broker: 'Ada', ...PETS[0]! }),
    'a pet not bought': () => petRefusedWindow({ broker: 'Ada', cliloc: 1150376 }),
  },
  {
    description:
      "A New Magincia Bazaar broker, as the game draws it: a commodity broker's owner menu, stock, prices and customer list; an animal broker's owner menu, pets and customer list; and each trade asked first.",
    file: import.meta.url,
  },
);
