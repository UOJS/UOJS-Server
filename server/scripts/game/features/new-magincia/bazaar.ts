import {
  creature,
  item,
  system,
  type Being,
  type Creature,
  type Spot,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import {
  button,
  column,
  confirmDialog,
  dataTable,
  entry,
  grid,
  list,
  live,
  pickFromThen,
  previews,
  row,
  sample,
  tabs,
  text,
  window,
  windowKind,
  type Laid,
  type Node,
} from '../../_ui/index.ts';
import { commodityOf, deedable, type Commodity } from '../../economy/commodity-deed.ts';
import type { NewMagincia } from './index.ts';
import type { Pets } from '../../creatures/pets.ts';
import { stallsFor } from '../../creatures/stables.ts';
import { FACET_NAMES, MAGINCIA_FACETS, STALLS, signOf, type Stall } from './_data.ts';
import { bankBalance, payFromBank } from '../../economy/_bank.ts';

/**
 * The New Magincia Bazaar, from High Seas: fifty stalls on each of Felucca
 * and Trammel, leased a week at a time to the highest bidder, each with a
 * broker of its renter's hiring who trades commodities or animals for them.
 * It is High Seas': Publish 70.0.4 (6 June 2011) brought "a variety of fixes
 * for New Magincia Bazaar", and its brokers were the Rustic and Gothic theme
 * packs' "Encampment System" of the same publish. The rules are uo.com's
 * page on the bazaar ("The New Magincia Bazaar") and the game's numbers.
 *
 * A stall is a patch of dirt with a signpost on its north edge. Its sign,
 * double-clicked within three paces, shows the stall, its shop's name and
 * proprietor, when the auction for its lease ends, the top bid and whether
 * it is for this stall or the next one free (never whose), and one's own;
 * and offers to bid, to retract, to set one's match bid, and a recall rune
 * marked for the stall at a hundred gold.
 *
 * Bidding: an account has one bid at a time, on a stall or on the next stall
 * free, a multiple of 1,000 gold and at least 1,000, held from the bank box
 * until it wins or is retracted (retracting and changing cost nothing). An
 * unleased stall's auction ends within twelve hours (690 to 750 minutes); a
 * leased one's runs with the lease, a week and up to twelve hours more
 * (168 to 180 hours), its end never told exactly. At the end the highest bid
 * wins, of the stall's own and every next-available bid; among equals a bid
 * for the stall itself, then the oldest. The stall's other bidders are paid
 * back to the bank (or as they next come in); next-available bids wait for
 * the next stall. The renter of a leased stall keeps it if their match bid
 * (a hidden reserve of their account's, set at any sign, 0 to cancel) is at
 * least the top bid and they have no other bid: the top bid comes off the
 * reserve and the lease runs another week. Otherwise the lease ends: the
 * broker goes, taking the stock and the funds to the warehouse. A winner who
 * leases another stall already moves there with their broker and shop, and
 * the old stall's auction begins again within twelve hours.
 *
 * The renter names the shop (forty letters at most) and hires a broker, of
 * commodities or of animals, in one of three stalls' styles each (the
 * game's multis 0x1772 to 0x177B); a broker with no stock and no funds may be
 * dismissed, or the stall given up. Brokers stand on the stall and cannot
 * be hurt.
 *
 * A commodity broker keeps up to fifty commodities, each with its stock, the
 * price it sells one at and the least it keeps back (its sell limit), and the
 * price it buys one at and the most it will hold (its buy limit). The renter
 * puts in a sample or stock from the pack (things or commodity deeds), takes
 * stock out as commodity deeds, and moves gold between the bank and the
 * broker's account. Customers buy from it into a commodity deed, paying from
 * the bank, and sell to it from the pack (things or deeds), paid into the
 * bank. The broker takes five in a hundred of every trade from its account,
 * and each day a seventh of a weekly fee of five in a hundred of the asking
 * price of what it holds for sale; an account may run into debt.
 *
 * An animal broker keeps the renter's pets, put in from the stables, each at
 * a price; customers look at each (its kind, health and loyalty) and buy it
 * from the bank into their own stables, if they have room. Five in a hundred
 * of each sale is the broker's, and a weekly fee of five in a hundred of the
 * prices asked, taken a seventh a day.
 *
 * The warehouse: what a broker held when its lease ended (stock, pets and
 * the account's gold, or its debt) is kept for its renter a week by the
 * Warehouse Superintendent by the bank (3795, 2259); double-clicked, they
 * hand it back, once any debt is paid from the bank. After the week the
 * pets go to the renter's stables where there is room, and the rest is
 * given to charity (1150673).
 *
 * What happens is told to the renter and bidders as the town's messages
 * (index.ts): leases won, moved, kept and lost, and the warehouse's.
 *
 * All fifty stalls are open from the first: no period source tells of their
 * opening in phases. The broker's five in a hundred is taken out of a sale,
 * not added on top of it. A style chosen is put up at once, with no preview
 * of a stall's styles first.
 *
 * Told as magincia-bazaar.bid, .won, .kept, .lost, .traded and .claimed;
 * offered as "magincia-bazaar", with `status()` for the panel and the API.
 */

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const FEE_MS = 23 * HOUR_MS;
const COMMISSION = 0.05;
const RUNE_COST = 100;
const PACK_FULL = 'Your backpack cannot hold the commodity deeds.';
const MAX_COMMODITIES = 50;
const MAX_ANIMALS = 10;
const DEED_MOST = 60_000;
const SIGN = 3025;
const POSTS = [2592, 2969] as const;
const WAREHOUSE: readonly [number, number, number] = [3795, 2259, 20];
/** The stall styles: the game's multis, three for each kind of broker. */
export const STYLES = {
  commodity: [0x1772, 0x1773, 0x1774],
  animal: [0x1775, 0x1777, 0x177b],
} as const;
type BrokerKind = keyof typeof STYLES;

interface Bid {
  serial: number;
  account?: string;
  amount: number;
  at: number;
}

interface CommodityEntry {
  graphic: number;
  hue: number;
  kind?: string;
  label: number;
  stock: number;
  sellPrice: number;
  sellLimit: number;
  buyPrice: number;
  buyLimit: number;
}

interface AnimalEntry {
  /** The number the pet is kept under, out of the world. */
  id: number;
  name: string;
  kind: string;
  price: number;
}

interface Broker {
  kind: BrokerKind;
  style: number;
  name: string;
  balance: number;
  nextFee: number;
  commodities: CommodityEntry[];
  animals: AnimalEntry[];
}

interface StallRecord {
  owner?: number;
  ownerName?: string;
  ownerAccount?: string;
  shopName?: string;
  endsAt: number;
  bids: Bid[];
  broker?: Broker;
}

interface Storage {
  owner: number;
  funds: number;
  commodities: CommodityEntry[];
  animals: AnimalEntry[];
  expires: number;
}

/** What the system offers under "magincia-bazaar". */
export interface MaginciaBazaar {
  status(): {
    era: boolean;
    stalls: {
      stall: string;
      map: number;
      facet: string;
      owner?: string;
      shop?: string;
      broker?: BrokerKind;
      endsInHours: number;
      bids: number;
      topBid: number;
      balance?: number;
      stock?: number;
    }[];
    nextAvailable: number;
    stored: number;
    superintendents: number;
  };
  /** Places a bid for someone: on a stall, or on the next free (`stall` nothing). Why not, or nothing. */
  bid(
    by: Being,
    map: number,
    stall: string | undefined,
    amount: number,
  ): string | number | undefined;
  /** Gives back someone's bid, wherever it is. False if they had none. */
  retract(by: Being): boolean;
  /** Sets someone's account's match bid, from the bank. Why not, or nothing. */
  setMatch(by: Being, amount: number): string | number | undefined;
  /** Ends a stall's auction now (staff), or every stall's on a facet, or all: how many ended. */
  endAuction(map?: number, stall?: string): number;
  /** The renter's: names the shop, hires or dismisses a broker, gives the stall up. Why not, or nothing. */
  manage(
    by: Being,
    map: number,
    stall: string,
    what: {
      name?: string;
      hire?: BrokerKind;
      style?: number;
      dismiss?: boolean;
      abandon?: boolean;
    },
  ): string | number | undefined;
  /** A broker's stock and account, by its renter: put in from the pack, take out as deeds, set prices, move gold. Why not, or nothing. */
  stock(
    by: Being,
    map: number,
    stall: string,
    what: {
      add?: Thing;
      withdraw?: { entry: number; amount: number };
      prices?: {
        entry: number;
        sellPrice?: number;
        sellLimit?: number;
        buyPrice?: number;
        buyLimit?: number;
      };
      remove?: number;
      deposit?: number;
      take?: number;
      pet?: { id: number; price: number };
      petPrice?: { entry: number; price: number };
    },
  ): string | number | undefined;
  /** A customer's trade with a commodity broker: buy from it, or sell to it. Why not, or nothing. */
  trade(
    by: Being,
    map: number,
    stall: string,
    entry: number,
    side: 'buy' | 'sell',
    amount: number,
  ): string | number | undefined;
  /** A customer buys an animal. Why not, or nothing. */
  buyAnimal(by: Being, map: number, stall: string, entry: number): string | number | undefined;
  /** The warehouse gives back what is kept for someone. Why not, or nothing. */
  claimStorage(by: Being): string | number | undefined;
}

const stallKey = (map: number, id: string): string => `stall:${map}:${id}`;
const roundDown = (n: number): number => Math.floor(n);
const randomBetween = (low: number, high: number): number =>
  low + Math.floor(Math.random() * (high - low + 1));
const shortAuction = (): number => randomBetween(690, 750) * 60_000;
const longAuction = (): number => randomBetween(168, 180) * HOUR_MS;
const thousands = (n: number): string => n.toLocaleString('en-US');
const NAMES = {
  female: ['Ada', 'Bryn', 'Cora', 'Della', 'Elsa', 'Fay', 'Greta', 'Hilda', 'Ilse', 'Jenna'],
  male: ['Aldo', 'Bram', 'Cyril', 'Dorn', 'Edric', 'Fenn', 'Garth', 'Hob', 'Ivo', 'Jory'],
};
const oneOf = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;

// ---- the windows --------------------------------------------------------------------------------------

/** A stall's sign and its broker, and what they ask first. */
const BAZAAR_WINDOW = windowKind(0x4d49, import.meta.url, 'the New Magincia Bazaar');

/** What a stall's sign shows someone: the stall, its auction, their own bid, and to its renter, the stall. */
export interface StallView {
  stall: string;
  facet: string;
  shop?: string;
  proprietor?: string;
  leasedBy?: string;
  /** Hours within which the auction for its lease ends. */
  hours: number;
  top?: { amount: number; specific: boolean };
  /** Their own bid: how much, and on what. */
  mine?: { amount: number; on: string };
  match: number;
  /** Whether they rent it: then the stall is theirs to name, staff and give up. */
  renter: boolean;
  hasBroker: boolean;
}
export type StallPress =
  | 'bid'
  | 'next'
  | 'retract'
  | 'match'
  | 'rune'
  | 'name'
  | 'dismiss'
  | 'abandon'
  | { hire: BrokerKind; style: number };

/** A fact of a window: its words muted, its value beside them. */
const fact = (label: string, value: string) => [
  text(label, { tone: 'muted' }),
  text(value, { crop: true, width: 'grow' }),
];
const facts = (lines: readonly (readonly [string, string])[]) =>
  grid(
    { columns: ['fit', { share: 1 }], gaps: ['m', 'xs'], width: 'grow' },
    lines.flatMap(([label, value]) => fact(label, value)),
  );

/** The bidding part of a stall's sign: the auction, one's own bid, the amount to bid and what to do with it. */
function bidding(view: StallView): Node<StallPress> {
  return column<StallPress>(
    { gap: 'm', width: 'grow' },
    facts([
      ['Shop Name:', view.shop ?? 'none'],
      ['Proprietor:', view.proprietor ?? 'none'],
      ['Leased by:', view.leasedBy ?? 'nobody'],
      [
        'Top bid:',
        view.top
          ? `${thousands(view.top.amount)}gp, ${view.top.specific ? 'for this stall' : 'for the next available stall'}`
          : 'There are no bids.',
      ],
      ['Your bid:', view.mine ? `${thousands(view.mine.amount)}gp, ${view.mine.on}` : 'none'],
      ['Your match bid:', `${thousands(view.match)}gp`],
    ]),
    text(`Auction for Lease Ends Within ${view.hours} Hours`, { wrap: true }),
    row(
      { gap: 'm', align: 'center', width: 'grow' },
      text('Amount (gp)'),
      entry('amount', { value: view.mine ? String(view.mine.amount) : '1000', limit: 9 }),
    ),
    button<StallPress>('bid', { label: 'Bid on this stall' }),
    button<StallPress>('next', { label: 'Bid on the next available stall' }),
    view.mine && button<StallPress>('retract', { label: 'Retract my bid' }),
    button<StallPress>('match', { label: 'Set my match bid to the amount' }),
    button<StallPress>('rune', { label: `Buy a recall rune for this stall (${RUNE_COST}gp)` }),
  );
}

/** The renter's part: the shop's name, a broker to hire in one of its styles, and giving it up. */
function renting(view: StallView): Node<StallPress> {
  const hire = (kind: BrokerKind, label: string) =>
    column<StallPress>(
      { gap: 's' },
      text(label, { tone: 'muted' }),
      row<StallPress>(
        { gap: 'l' },
        [0, 1, 2].map((style) =>
          button<StallPress>({ hire: kind, style }, { label: `Style ${style + 1}` }),
        ),
      ),
    );
  return column<StallPress>(
    { gap: 'm', width: 'grow' },
    row(
      { gap: 'm', align: 'center', width: 'grow' },
      text('Shop name'),
      entry('name', { value: view.shop ?? '', limit: 40 }),
    ),
    button<StallPress>('name', { label: 'Rename the shop' }),
    text('Hire a broker:'),
    hire('commodity', 'Of commodities'),
    hire('animal', 'Of animals'),
    view.hasBroker && button<StallPress>('dismiss', { label: 'Dismiss my broker' }),
    button<StallPress>('abandon', { look: 'cancel', label: 'Give up this stall' }),
  );
}

/** A stall's sign: its auction and the bidding, and to its renter, a page of their stall. */
export function stallWindow(view: StallView): Laid<StallPress> {
  return window<StallPress>(
    { title: `Stall ${view.stall}`, width: 440, kind: BAZAAR_WINDOW, gap: 'm' },
    text(`Stall ${view.stall}, ${view.facet} New Magincia Bazaar`),
    view.renter
      ? tabs<StallPress>({
          tabs: [
            { title: 'The auction', body: bidding(view) },
            { title: 'Your stall', body: renting(view) },
          ],
        })
      : bidding(view),
  );
}

/** A commodity of a broker's, as its renter or a customer sees it. */
export interface GoodsView {
  name: string;
  stock: number;
  sellPrice: number;
  sellLimit: number;
  buyPrice: number;
  buyLimit: number;
}
/** A broker, as its renter sees it: its account, and its commodities or its animals. */
export interface BrokerView {
  name: string;
  shop: string;
  balance: number;
  fee: number;
  kind: BrokerKind;
  goods: readonly GoodsView[];
  animals: readonly { name: string; kind: string; price: number }[];
}
export type OwnerPress =
  | 'deposit'
  | 'take'
  | 'add'
  | 'stable'
  | { prices: number }
  | { withdraw: number }
  | { remove: number }
  | { petPrice: number }
  | { page: number };
const GOODS_PAGE = 3;
const ANIMALS_PAGE = 5;

/** One of a broker's commodities to its renter: its prices and limits to set, stock to take out, and removing it. */
const ownGoods = (one: GoodsView, i: number): Node<OwnerPress> =>
  column<OwnerPress>(
    { gap: 's', width: 'grow' },
    text(`${one.name}: ${thousands(one.stock)} in stock`, {
      tone: 'heading',
      crop: true,
      width: 'grow',
    }),
    grid<OwnerPress>(
      {
        columns: [{ share: 1 }, { share: 1 }, { share: 1 }, { share: 1 }],
        gaps: ['s', 'xs'],
        width: 'grow',
      },
      text('Sell price', { tone: 'muted' }),
      text('Sell limit', { tone: 'muted' }),
      text('Buy price', { tone: 'muted' }),
      text('Buy limit', { tone: 'muted' }),
      entry(`sell:${i}`, { value: String(one.sellPrice), limit: 9 }),
      entry(`sellLimit:${i}`, { value: String(one.sellLimit), limit: 9 }),
      entry(`buy:${i}`, { value: String(one.buyPrice), limit: 9 }),
      entry(`buyLimit:${i}`, { value: String(one.buyLimit), limit: 9 }),
    ),
    row<OwnerPress>(
      { gap: 'l', align: 'center' },
      button<OwnerPress>({ prices: i }, { label: 'Set these' }),
      button<OwnerPress>({ remove: i }, { look: 'cancel', label: 'Remove it' }),
    ),
    row<OwnerPress>(
      { gap: 'm', align: 'center', width: 'grow' },
      text('Take out', { tone: 'muted' }),
      entry(`out:${i}`, { value: '0', limit: 9, width: 70 }),
      button<OwnerPress>({ withdraw: i }, { label: 'As deeds' }),
    ),
  );

/** A broker, to its renter: its account and the gold to move, and its commodities (or animals) over pages, each to set. */
export function rentersWindow(view: BrokerView, page: number): Laid<OwnerPress> {
  const goods = view.kind === 'commodity';
  return window<OwnerPress>(
    { title: 'Your broker', width: 480, kind: BAZAAR_WINDOW, gap: 'm' },
    text(`${view.name}, broker of ${view.shop}`, { tone: 'heading', crop: true, width: 'grow' }),
    text(`Account: ${thousands(view.balance)}gp; weekly fee ${thousands(view.fee)}gp`),
    row<OwnerPress>(
      { gap: 'm', align: 'center', width: 'grow' },
      text('Gold'),
      entry('gold', { value: '0', limit: 9, width: 90 }),
    ),
    row<OwnerPress>(
      { gap: 'l', align: 'center' },
      button<OwnerPress>('deposit', { label: 'Deposit from my bank' }),
      button<OwnerPress>('take', { label: 'Withdraw to my bank' }),
    ),
    goods
      ? button<OwnerPress>('add', { label: 'Add a commodity from my pack' })
      : column<OwnerPress>(
          { gap: 's', width: 'grow' },
          row<OwnerPress>(
            { gap: 'm', align: 'center', width: 'grow' },
            text('Price for a pet put in'),
            entry('price', { value: '1000', limit: 9, width: 90 }),
          ),
          button<OwnerPress>('stable', { label: 'Put one in from my stables' }),
        ),
    goods
      ? list<GoodsView, OwnerPress>({
          items: view.goods,
          page,
          perPage: GOODS_PAGE,
          gap: 'm',
          pager: { turn: (to) => ({ page: to }) },
          row: (one, i) => ownGoods(one, page * GOODS_PAGE + i),
          empty: text('It has no commodities yet.', { tone: 'muted' }),
        })
      : list<BrokerView['animals'][number], OwnerPress>({
          items: view.animals,
          page,
          perPage: ANIMALS_PAGE,
          gap: 's',
          pager: { turn: (to) => ({ page: to }) },
          row: (one, i) => {
            const at = page * ANIMALS_PAGE + i;
            return [
              text(`${one.name} (${one.kind}): ${thousands(one.price)}gp`, {
                crop: true,
                width: 'grow',
              }),
              entry(`price:${at}`, { value: String(one.price), limit: 9, width: 80 }),
              button<OwnerPress>({ petPrice: at }, { label: 'Set its price' }),
            ];
          },
          empty: text('It has no animals yet.', { tone: 'muted' }),
        }),
  );
}

/** A broker, as a customer sees it: its shop, and what it trades. */
export interface ShopView {
  shop: string;
  kind: BrokerKind;
  /** Its commodities, each by its place among them all. */
  goods: readonly (GoodsView & { at: number })[];
  animals: readonly { at: number; name: string; kind: string; price: number }[];
}
export type CustomerPress = { buy: number } | { sell: number } | { pet: number } | { page: number };
const SHOP_PAGE = 8;

/** A broker, to a customer: what it sells and buys, a quantity to trade of each, over pages; or its animals to buy. */
export function shopWindow(view: ShopView, page: number): Laid<CustomerPress> {
  const pager = { turn: (to: number): CustomerPress => ({ page: to }) };
  return window<CustomerPress>(
    { title: 'Broker', width: 560, kind: BAZAAR_WINDOW, gap: 'm' },
    text(view.shop, { tone: 'heading', crop: true, width: 'grow' }),
    view.kind === 'commodity'
      ? dataTable<ShopView['goods'][number], CustomerPress>({
          columns: [
            { title: 'Commodity' },
            { title: 'Selling', width: 'fit' },
            { title: 'Buying', width: 'fit' },
            { title: 'How many', width: 70 },
            { width: 'fit' },
          ],
          rows: view.goods,
          page,
          perPage: SHOP_PAGE,
          stripes: true,
          pager,
          cells: (one) => {
            const forSale = Math.max(0, one.stock - one.sellLimit);
            const wanted = Math.max(0, one.buyLimit - one.stock);
            return [
              text(one.name, { crop: true, width: 'grow' }),
              text(
                one.sellPrice > 0 ? `${thousands(forSale)} at ${one.sellPrice}gp` : 'Not selling',
              ),
              text(one.buyPrice > 0 ? `${thousands(wanted)} at ${one.buyPrice}gp` : 'Not buying'),
              entry(`n:${one.at}`, { value: '1', limit: 9 }),
              row<CustomerPress>(
                { gap: 's' },
                one.sellPrice > 0 &&
                  button<CustomerPress>({ buy: one.at }, { look: 'small', label: 'Buy' }),
                one.buyPrice > 0 &&
                  button<CustomerPress>({ sell: one.at }, { look: 'small', label: 'Sell' }),
              ),
            ];
          },
          empty: text('This broker has nothing to trade.', { tone: 'muted' }),
        })
      : dataTable<ShopView['animals'][number], CustomerPress>({
          columns: [{ title: 'Animal' }, { title: 'Price', width: 'fit' }, { width: 'fit' }],
          rows: view.animals,
          page,
          perPage: SHOP_PAGE,
          stripes: true,
          pager,
          cells: (one) => [
            text(`${one.name} (${one.kind})`, { crop: true, width: 'grow' }),
            text(`${thousands(one.price)}gp`),
            button<CustomerPress>({ pet: one.at }, { look: 'small', label: 'Buy' }),
          ],
          empty: text('This broker has nothing to trade.', { tone: 'muted' }),
        }),
  );
}

/** A stall given up by its renter, asked first. */
export const abandonConfirm = (): Laid<boolean> =>
  confirmDialog({
    title: 'Give up this stall?',
    text: 'Your broker and what it holds go to the warehouse, and the stall is auctioned again.',
    yes: 'Give it up',
    no: 'Keep it',
    kind: BAZAAR_WINDOW,
  });

/** A trade with a broker, asked first: what is bought or sold, how many, and for how much. */
export const tradeConfirm = (trade: {
  side: 'buy' | 'sell';
  amount: number;
  name: string;
  total: number;
}): Laid<boolean> =>
  confirmDialog({
    title: 'Confirm the trade',
    text: `${trade.side === 'buy' ? 'Buy' : 'Sell'} ${thousands(trade.amount)} ${trade.name} for ${thousands(trade.total)}gp?`,
    yes: 'TRADE',
    no: 'Cancel',
    kind: BAZAAR_WINDOW,
  });

const SAMPLE_STALL: StallView = {
  stall: 'A-1',
  facet: 'Felucca',
  hours: 9,
  match: 0,
  renter: false,
  hasBroker: false,
};
const TO_GIVE_UP = (pressed: unknown) =>
  pressed === 'abandon' ? { window: 'bazaar confirm', preview: 'give up the stall' } : undefined;
previews(
  'bazaar stall sign',
  {
    'no bids': () => stallWindow(SAMPLE_STALL),
    'a bid of ones own': () =>
      stallWindow({
        ...SAMPLE_STALL,
        top: { amount: 4000, specific: true },
        mine: { amount: 3000, on: 'on the next available stall' },
      }),
    'its renter': {
      draw: () =>
        stallWindow({
          ...SAMPLE_STALL,
          top: { amount: 4000, specific: false },
          shop: 'The Ingot Exchange',
          proprietor: 'Brutus the broker',
          leasedBy: sample.name(2),
          hours: 170,
          match: 5000,
          renter: true,
          hasBroker: true,
        }),
      leads: TO_GIVE_UP,
    },
  },
  {
    description:
      "A New Magincia Bazaar stall's sign: its auction and bids, and to its renter, the shop, its broker and giving it up.",
    file: import.meta.url,
  },
);
const GOODS: (GoodsView & { at: number })[] = [
  'iron ingots',
  'boards',
  'cut cloth',
  'spined leather',
  'blank scrolls',
  'arrows',
].map((name, i) => ({
  at: i,
  name,
  stock: 100 + i * 40,
  sellPrice: i === 2 ? 0 : 6 + i,
  sellLimit: 20,
  buyPrice: i === 4 ? 0 : 4 + i,
  buyLimit: 400,
}));
const BROKER: BrokerView = {
  name: 'Brutus',
  shop: 'The Ingot Exchange',
  balance: 2190,
  fee: 84,
  kind: 'commodity',
  goods: GOODS,
  animals: [],
};
previews(
  'bazaar broker',
  {
    'commodities, to its renter': () => rentersWindow(BROKER, 0),
    'the last page': () => rentersWindow(BROKER, 1),
    'animals, to its renter': () =>
      rentersWindow(
        {
          ...BROKER,
          kind: 'animal',
          goods: [],
          animals: [
            { name: 'a horse', kind: 'horse', price: 1500 },
            { name: 'Dobbin', kind: 'pack horse', price: 2500 },
          ],
        },
        0,
      ),
    'new, to its renter': () => rentersWindow({ ...BROKER, goods: [], balance: 0, fee: 0 }, 0),
    'commodities, to a customer': {
      draw: () =>
        shopWindow({ shop: BROKER.shop, kind: 'commodity', goods: GOODS, animals: [] }, 0),
      leads: (pressed) =>
        typeof pressed === 'object' && pressed !== null && !('page' in pressed)
          ? { window: 'bazaar confirm', preview: 'a trade' }
          : undefined,
    },
    'animals, to a customer': () =>
      shopWindow(
        {
          shop: 'Stable of the South',
          kind: 'animal',
          goods: [],
          animals: [{ at: 0, name: 'a horse', kind: 'horse', price: 1500 }],
        },
        0,
      ),
    'nothing to trade': () =>
      shopWindow({ shop: 'An unnamed shop', kind: 'commodity', goods: [], animals: [] }, 0),
  },
  {
    description:
      "A New Magincia Bazaar broker: its renter's account and stock, and what it trades with customers.",
    file: import.meta.url,
  },
);
previews(
  'bazaar confirm',
  {
    'give up the stall': () => abandonConfirm(),
    'a trade': () => tradeConfirm({ side: 'buy', amount: 20, name: 'iron ingots', total: 200 }),
  },
  { description: 'What the bazaar asks first.', file: import.meta.url },
);

const bazaar = system(
  'magincia-bazaar',
  ({ engine, shard, store, use, provide, every, onUseBeing, onLogin }) => {
    const town = (): NewMagincia | undefined => use<NewMagincia>('new-magincia');
    const pets = (): Pets | undefined => use<Pets>('pets');
    const facets = (): number[] =>
      MAGINCIA_FACETS.filter((map) => engine.maps().some((one) => one.id === map));
    const fits = (map: number, x: number, y: number): boolean => {
      const size = engine.maps().find((one) => one.id === map);
      return size !== undefined && x < size.width && y < size.height;
    };
    const stallNamed = (id: string | undefined): Stall | undefined =>
      STALLS.find((one) => one.id.toLowerCase() === id?.toLowerCase());
    const read = (map: number, stall: Stall): StallRecord =>
      store.get<StallRecord>(stallKey(map, stall.id)) ?? {
        endsAt: Date.now() + shortAuction(),
        bids: [],
      };
    const write = (map: number, stall: Stall, record: StallRecord): void =>
      store.set(stallKey(map, stall.id), record);
    const all = (): [number, Stall][] =>
      facets().flatMap((map) => STALLS.map((stall): [number, Stall] => [map, stall]));
    const placed = (map: number, id: string): number[] =>
      store.get<number[]>(`placed:${map}:${id}`) ?? [];

    const tell = (serial: number, body: number | string, args?: string): void =>
      town()?.message(serial, { body, ...(args !== undefined ? { args } : {}) });
    const payBack = (serial: number, gold: number): void => town()?.credit(serial, gold);
    const sameAccount = (who: Being, serial: number, account: string | undefined): boolean =>
      who.serial === serial || (account !== undefined && who.account === account);

    // ---- bids ------------------------------------------------------------------------

    const nextAvailable = (): Bid[] => store.get<Bid[]>('next') ?? [];
    const reserves = (): Record<string, number> =>
      store.get<Record<string, number>>('reserves') ?? {};
    const reserveOf = (account: string | undefined): number =>
      account === undefined ? 0 : (reserves()[account] ?? 0);

    /** Where someone's account has its one bid, if anywhere. */
    function bidOf(by: Being): { map: number; stall?: Stall; bid: Bid } | undefined {
      const mine = (bid: Bid): boolean => sameAccount(by, bid.serial, bid.account);
      const next = nextAvailable().find(mine);
      if (next) return { map: -1, bid: next };
      for (const [map, stall] of all()) {
        const bid = read(map, stall).bids.find(mine);
        if (bid) return { map, stall, bid };
      }
      return undefined;
    }

    function retract(by: Being): boolean {
      const held = bidOf(by);
      if (!held) return false;
      if (held.stall) {
        const record = read(held.map, held.stall);
        record.bids = record.bids.filter(
          (one) => one !== held.bid && one.serial !== held.bid.serial,
        );
        write(held.map, held.stall, record);
      } else
        store.set(
          'next',
          nextAvailable().filter((one) => one.serial !== held.bid.serial),
        );
      payBack(held.bid.serial, held.bid.amount);
      return true;
    }

    function bid(
      by: Being,
      map: number,
      id: string | undefined,
      amount: number,
    ): string | number | undefined {
      if (!engine.era.atLeast('hs')) return 'The bazaar is not open.';
      if (!Number.isInteger(amount) || amount < 1000 || amount % 1000 !== 0)
        return 'Bids must be an even multiple of 1,000gp, and at least 1,000gp.';
      const stall = id === undefined ? undefined : stallNamed(id);
      if (id !== undefined && (!stall || !facets().includes(map))) return 'There is no such stall.';
      // Changing a bid gives the old one back first.
      const had = bidOf(by);
      engine.showBankBox(by);
      if (bankBalance(by) + (had?.bid.amount ?? 0) < amount) return 1150252; // You do not have the funds needed to make this trade available in your bank box...
      if (had) retract(by);
      if (!payFromBank(by, amount)) return 1150252;
      const entry: Bid = {
        serial: by.serial,
        ...(by.account !== undefined ? { account: by.account } : {}),
        amount,
        at: Date.now(),
      };
      if (stall) {
        const record = read(map, stall);
        record.bids.push(entry);
        write(map, stall, record);
      } else store.set('next', [...nextAvailable(), entry]);
      shard.emit('bid', {
        ...engine.describe(by),
        stall: stall?.id ?? 'next available',
        ...(stall ? { map } : {}),
        amount,
      });
      return undefined;
    }

    function setMatch(by: Being, amount: number): string | number | undefined {
      const account = by.account;
      if (!account) return 'Only a player may set a match bid.';
      if (!Number.isInteger(amount) || amount < 0 || amount % 1000 !== 0)
        return 'A match bid must be an even multiple of 1,000gp, or 0 to cancel it.';
      const now = reserveOf(account);
      if (amount > now) {
        engine.showBankBox(by);
        if (!payFromBank(by, amount - now)) return 1150252;
      } else if (amount < now) payBack(by.serial, now - amount);
      const rest = { ...reserves() };
      if (amount > 0) rest[account] = amount;
      else delete rest[account];
      store.set('reserves', rest);
      return undefined;
    }

    // ---- the auction's end -----------------------------------------------------------

    function endAuction(map: number, stall: Stall): void {
      const record = read(map, stall);
      const next = nextAvailable();
      const candidates = [
        ...record.bids.map((one) => ({ ...one, specific: true })),
        ...next.map((one) => ({ ...one, specific: false })),
      ];
      const highest = candidates.reduce((most, one) => Math.max(most, one.amount), 0);
      let winner: (Bid & { specific: boolean }) | undefined;
      let kept = false;
      if (record.owner !== undefined) {
        const matching = reserveOf(record.ownerAccount);
        const busy = candidates.some(
          (one) =>
            one.serial === record.owner ||
            (record.ownerAccount !== undefined && one.account === record.ownerAccount),
        );
        if (record.ownerAccount !== undefined && matching > 0 && matching >= highest && !busy) {
          const rest = { ...reserves(), [record.ownerAccount]: matching - highest };
          if (rest[record.ownerAccount] === 0) delete rest[record.ownerAccount];
          store.set('reserves', rest);
          kept = true;
          // You extended your lease on Stall ~1~ at the ~2~ New Magincia Bazaar. You matched the top bid of ~3~gp ...
          tell(
            record.owner,
            1150427,
            `${stall.id}\t${FACET_NAMES[map]}\t${thousands(highest)}\t${thousands(matching)}\t${thousands(matching - highest)}`,
          );
          shard.emit('kept', { stall: stall.id, map, owner: record.owner, matched: highest });
        } else if (matching > 0)
          tell(record.owner, 1150528, `${stall.id}\t${FACET_NAMES[map]}\t${thousands(matching)}`); // You lost the bid to extend your lease ... Your match bid ... is held in escrow
        else tell(record.owner, 1150430, `${stall.id}\t${FACET_NAMES[map]}`); // Your lease has expired on Stall ~1~ at the ~2~ New Magincia Bazaar.
      }
      if (!kept && highest > 0) {
        const top = candidates.filter((one) => one.amount >= highest);
        const specifics = top.filter((one) => one.specific);
        const pool = specifics.length > 0 ? specifics : top;
        winner = pool.reduce((oldest, one) => (one.at < oldest.at ? one : oldest));
      }
      // The stall's own bidders who did not win are paid back.
      for (const one of record.bids)
        if (one !== winner && one.serial !== winner?.serial) payBack(one.serial, one.amount);
      record.bids = [];
      if (kept) {
        record.endsAt = Date.now() + longAuction();
        write(map, stall, record);
        return;
      }
      if (!winner) {
        if (record.owner !== undefined) lose(map, stall, record);
        record.endsAt = Date.now() + shortAuction();
        write(map, stall, record);
        return;
      }
      if (!winner.specific)
        store.set(
          'next',
          nextAvailable().filter((one) => one.serial !== winner!.serial),
        );
      award(map, stall, record, winner, highest);
    }

    /** The lease ends: the broker goes, to the warehouse with what it held; the stall is free. */
    function lose(map: number, stall: Stall, record: StallRecord): void {
      if (record.owner !== undefined && record.broker) toWarehouse(record.owner, record.broker);
      takeShop(map, stall);
      shard.emit('lost', { stall: stall.id, map, owner: record.owner });
      delete record.owner;
      delete record.ownerName;
      delete record.ownerAccount;
      delete record.shopName;
      delete record.broker;
    }

    function award(
      map: number,
      stall: Stall,
      record: StallRecord,
      winner: Bid,
      amount: number,
    ): void {
      const name = shard.nameOf(winner.serial) ?? 'someone';
      // One who leases another stall already moves there, broker, shop and all.
      const from = all().find(
        ([m, s]) => !(m === map && s.id === stall.id) && sameRenter(read(m, s), winner),
      );
      if (record.owner !== undefined && !sameRenter(record, winner)) lose(map, stall, record);
      const moved = from ? read(from[0], from[1]) : undefined;
      const fresh: StallRecord = {
        owner: winner.serial,
        ownerName: name,
        ...(winner.account !== undefined ? { ownerAccount: winner.account } : {}),
        ...(sameRenter(record, winner) && record.shopName ? { shopName: record.shopName } : {}),
        ...(sameRenter(record, winner) && record.broker ? { broker: record.broker } : {}),
        endsAt: Date.now() + longAuction(),
        bids: [],
      };
      if (from && moved) {
        if (moved.shopName) fresh.shopName = moved.shopName;
        if (moved.broker) fresh.broker = moved.broker;
        takeShop(from[0], from[1]);
        write(from[0], from[1], { endsAt: Date.now() + shortAuction(), bids: moved.bids });
        // You won a lease and moved to Stall ~1~ at the ~2~ New Magincia Bazaar. ...
        tell(winner.serial, 1150428, `${stall.id}\t${FACET_NAMES[map]}\t${thousands(amount)}`);
      } else if (!sameRenter(record, winner))
        tell(winner.serial, 1150426, `${stall.id}\t${FACET_NAMES[map]}\t${thousands(amount)}`); // You won a lease on Stall ~1~ ... Your lease begins immediately and will continue for 7 days.
      write(map, stall, fresh);
      if (fresh.broker) putUpShop(map, stall, fresh);
      shard.emit('won', { stall: stall.id, map, owner: winner.serial, name, amount });
    }
    const sameRenter = (record: StallRecord, bidder: Bid): boolean =>
      record.owner !== undefined &&
      (record.owner === bidder.serial ||
        (record.ownerAccount !== undefined && record.ownerAccount === bidder.account));

    // ---- the stalls' things ------------------------------------------------------------

    function placeStall(map: number, stall: Stall): void {
      const [sx, sy, sz] = signOf(stall);
      if (!fits(map, sx, sy)) return;
      const have = store.get<number>(`sign:${map}:${stall.id}`);
      if (have !== undefined && shard.thing(have)) return;
      const post = shard.create(POSTS[0], { map, x: sx - 1, y: sy, z: sz });
      const pole = shard.create(POSTS[1], { map, x: sx, y: sy, z: sz });
      const sign = shard.create('bazaar stall sign', { map, x: sx, y: sy, z: sz });
      for (const one of [post, pole, sign]) one?.setFixed(true);
      if (!sign) return;
      sign.set('stall', stall.id);
      sign.rename(`Stall ${stall.id}`);
      store.set(`sign:${map}:${stall.id}`, sign.serial);
      store.set(
        `posts:${map}:${stall.id}`,
        [post?.serial, pole?.serial].filter((one) => one !== undefined),
      );
    }

    const BROKER_KINDS = ['commoditybroker', 'animalbroker'] as const;
    /** The stall's style and its broker, where the record has one. */
    function putUpShop(map: number, stall: Stall, record: StallRecord): void {
      takeShop(map, stall);
      const broker = record.broker;
      if (!broker) return;
      const [x, y, z] = stall.at;
      const made: number[] = [];
      const multi = STYLES[broker.kind][broker.style] ?? STYLES[broker.kind][0];
      for (const piece of engine.multiPieces(multi)?.pieces ?? []) {
        const at = { map, x: x + piece.x, y: y + piece.y, z: z + 2 + piece.z };
        if (!fits(map, at.x, at.y)) continue;
        const thing = shard.create(piece.graphic, at);
        if (!thing) continue;
        thing.setFixed(true);
        made.push(thing.serial);
      }
      const at = { map, x: x + 1, y: y + 1 };
      if (fits(map, at.x, at.y)) {
        const who = engine.makeCreature(
          broker.kind === 'commodity' ? 'commoditybroker' : 'animalbroker',
          { ...at, z: engine.standableZ(at) ?? z },
          0,
        );
        if (who) {
          who.setName(broker.name);
          who.data['stall'] = `${map}:${stall.id}`;
          who.face(2);
          store.set(`broker:${map}:${stall.id}`, who.serial);
        }
      }
      store.set(`placed:${map}:${stall.id}`, made);
    }
    function takeShop(map: number, stall: Stall): void {
      for (const serial of placed(map, stall.id)) shard.thing(serial)?.remove();
      store.delete(`placed:${map}:${stall.id}`);
      const broker = store.get<number>(`broker:${map}:${stall.id}`);
      // The broker by its kept serial and kind (saved, it is there after a restart, to be taken down as the shop is put up again).
      const who = shard.creature(broker, BROKER_KINDS);
      if (who) engine.remove(who);
      store.delete(`broker:${map}:${stall.id}`);
    }

    /** A superintendent by a serial kept, while it lives: saved, it is there after a restart too. */
    const superintendent = (serial: number): Creature | undefined =>
      shard.creature(serial, 'warehousesuperintendent');
    function placeSuperintendents(): void {
      const kept = (store.get<number[]>('superintendents') ?? []).filter((one) =>
        superintendent(one),
      );
      for (const map of facets()) {
        const [x, y, z] = WAREHOUSE;
        if (!fits(map, x, y) || kept.some((one) => superintendent(one)?.map === map)) continue;
        const made = engine.makeCreature('warehousesuperintendent', { map, x, y, z }, 12);
        if (made) kept.push(made.serial);
      }
      store.set('superintendents', kept);
    }

    function takeAll(): void {
      for (const [map, stall] of MAGINCIA_FACETS.flatMap((map) =>
        STALLS.map((s): [number, Stall] => [map, s]),
      )) {
        takeShop(map, stall);
        const sign = store.get<number>(`sign:${map}:${stall.id}`);
        if (sign !== undefined) shard.thing(sign)?.remove();
        for (const serial of store.get<number[]>(`posts:${map}:${stall.id}`) ?? [])
          shard.thing(serial)?.remove();
        store.delete(`sign:${map}:${stall.id}`);
        store.delete(`posts:${map}:${stall.id}`);
      }
      for (const serial of store.get<number[]>('superintendents') ?? []) {
        const one = superintendent(serial);
        if (one) engine.remove(one);
      }
      store.delete('superintendents');
    }

    // ---- the warehouse ------------------------------------------------------------------

    const storageOf = (serial: number): Storage | undefined =>
      store.get<Storage>(`storage:${serial}`);
    function toWarehouse(owner: number, broker: Broker): void {
      const had = storageOf(owner);
      const kept: Storage = {
        owner,
        funds: (had?.funds ?? 0) + broker.balance,
        commodities: [
          ...(had?.commodities ?? []),
          ...broker.commodities.filter((one) => one.stock > 0),
        ],
        animals: [...(had?.animals ?? []), ...broker.animals],
        expires: Date.now() + 7 * DAY_MS,
      };
      if (kept.funds === 0 && kept.commodities.length === 0 && kept.animals.length === 0) return;
      store.set(`storage:${owner}`, kept);
      // Your hired broker has transferred any remaining inventory and funds from your stall ... into storage at the New Magincia Warehouse ...
      town()?.message(owner, { title: 1150676, body: 1150674, expires: kept.expires });
    }

    function claimStorage(by: Being): string | number | undefined {
      const kept = storageOf(by.serial);
      if (!kept) return 'There is nothing in storage for you.';
      if (kept.funds < 0) {
        const owed = -kept.funds;
        engine.showBankBox(by);
        if (!payFromBank(by, owed))
          return `It looks like you owe ${thousands(owed)}gp as back fees. Please put that much in your bank box and come back.`;
        kept.funds = 0;
      }
      if (kept.funds > 0) payBack(by.serial, kept.funds);
      kept.funds = 0;
      for (const entry of [...kept.commodities]) {
        if (!giveDeeds(by, entry, entry.stock)) {
          store.set(`storage:${by.serial}`, kept);
          return 1150678; // Some personal possessions ... still remain in storage, because your backpack cannot hold them.
        }
        kept.commodities = kept.commodities.filter((one) => one !== entry);
      }
      for (const animal of [...kept.animals]) {
        if ((pets()?.stalled(by).length ?? 0) >= stallsFor(by)) {
          store.set(`storage:${by.serial}`, kept);
          return 1150678;
        }
        backToStable(animal, by.serial, by);
        kept.animals = kept.animals.filter((one) => one !== animal);
      }
      store.delete(`storage:${by.serial}`);
      shard.emit('claimed', { ...engine.describe(by) });
      return undefined;
    }
    function backToStable(animal: AnimalEntry, owner: number, near: Spot): void {
      const pet = pets()?.uncoop(animal.id, near);
      if (pet) pets()?.board(pet, { serial: owner });
    }

    function expireStorage(): void {
      for (const key of store.keys().filter((one) => one.startsWith('storage:'))) {
        const kept = store.get<Storage>(key);
        if (!kept || kept.expires > Date.now()) continue;
        const owner = shard.being(kept.owner);
        for (const animal of kept.animals) {
          const room = owner ? (pets()?.stalled(owner).length ?? 0) < stallsFor(owner) : true;
          if (room)
            backToStable(
              animal,
              kept.owner,
              owner ?? { map: 0, x: WAREHOUSE[0], y: WAREHOUSE[1], z: WAREHOUSE[2] },
            );
          else pets()?.forgetCooped(animal.id);
        }
        store.delete(key);
        // Your broker inventory and/or funds in storage at the New Magincia Warehouse have been donated to charity ...
        town()?.message(kept.owner, { title: 1150676, body: 1150673 });
      }
    }

    // ---- brokers' stock -------------------------------------------------------------------

    const sameGoods = (
      entry: CommodityEntry,
      of: { graphic: number; hue: number; kind?: string },
    ): boolean =>
      entry.graphic === of.graphic &&
      entry.hue === of.hue &&
      (entry.kind ?? '') === (of.kind ?? '');

    /** Puts so many of a commodity into the pack as commodity deeds of sixty thousand at most. False if the pack cannot hold them. */
    function giveDeeds(by: Being, entry: CommodityEntry, amount: number): boolean {
      const deeds = Math.ceil(amount / DEED_MOST);
      if (!by.pack?.fits(0x14f0, deeds)) return false;
      const given: Thing[] = [];
      for (let left = amount; left > 0; left -= DEED_MOST) {
        const deed = by.give('commodity deed');
        // All of them or none: what was given before one would not go is taken back.
        if (!deed) {
          for (const one of given) one.remove();
          return false;
        }
        given.push(deed);
        const held: Commodity = {
          graphic: entry.graphic,
          hue: entry.hue,
          amount: Math.min(DEED_MOST, left),
          label: entry.label,
          ...(entry.kind ? { kind: entry.kind } : {}),
        };
        deed.set('commodity', held);
        deed.setHue(0x592);
      }
      return true;
    }

    /** Every pile and deed of a commodity in the pack, however deep. */
    function holdings(
      by: Being,
      entry: CommodityEntry,
    ): { piles: Thing[]; deeds: Thing[]; total: number } {
      const everything = (where: Thing | undefined): Thing[] =>
        (where?.contents() ?? []).flatMap((one) => [one, ...everything(one)]);
      const inPack = everything(by.pack);
      const piles = inPack.filter(
        (one) =>
          !one.isContainer &&
          sameGoods(entry, {
            graphic: one.graphic,
            hue: one.hue,
            ...(one.madeAs ? { kind: one.madeAs } : {}),
          }),
      );
      const deeds = inPack.filter((one) => {
        const held = commodityOf(one);
        return held !== undefined && sameGoods(entry, held);
      });
      const total =
        piles.reduce((sum, one) => sum + one.amount, 0) +
        deeds.reduce((sum, one) => sum + (commodityOf(one)?.amount ?? 0), 0);
      return { piles, deeds, total };
    }
    function takeFrom(by: Being, entry: CommodityEntry, amount: number): void {
      const { piles, deeds } = holdings(by, entry);
      let left = amount;
      for (const pile of piles) {
        if (left <= 0) break;
        const take = Math.min(left, pile.amount);
        pile.consume(take);
        left -= take;
      }
      for (const deed of deeds) {
        if (left <= 0) break;
        const held = commodityOf(deed)!;
        const take = Math.min(left, held.amount);
        if (take === held.amount) deed.remove();
        else deed.set('commodity', { ...held, amount: held.amount - take });
        left -= take;
      }
    }

    function brokerOf(
      map: number,
      id: string,
    ): { stall: Stall; record: StallRecord; broker: Broker } | undefined {
      const stall = stallNamed(id);
      if (!stall) return undefined;
      const record = read(map, stall);
      return record.broker ? { stall, record, broker: record.broker } : undefined;
    }
    const renter = (by: Being, record: StallRecord): boolean =>
      by.isStaff ||
      (record.owner !== undefined && sameAccount(by, record.owner, record.ownerAccount));
    const empty = (broker: Broker): boolean =>
      broker.balance === 0 &&
      broker.commodities.every((one) => one.stock === 0) &&
      broker.animals.length === 0;

    function manage(
      by: Being,
      map: number,
      id: string,
      what: {
        name?: string;
        hire?: BrokerKind;
        style?: number;
        dismiss?: boolean;
        abandon?: boolean;
      },
    ): string | number | undefined {
      const stall = stallNamed(id);
      if (!stall) return 'There is no such stall.';
      const record = read(map, stall);
      if (!renter(by, record)) return 'You do not lease this stall.';
      if (what.name !== undefined) {
        const name = what.name.trim();
        if (name.length === 0 || name.length > 40) return 'A shop name is one to forty letters.';
        record.shopName = name;
        write(map, stall, record);
        if (record.broker) putUpShop(map, stall, record);
        by.tellCliloc(1150333); // Your shop has been renamed.
      }
      if (what.hire) {
        if (record.broker && !empty(record.broker))
          return 'Your broker must have no stock and no funds before you may change it.';
        const style = Math.max(0, Math.min(2, what.style ?? 0));
        const female = Math.random() < 0.5;
        record.broker = {
          kind: what.hire,
          style,
          name: oneOf(female ? NAMES.female : NAMES.male),
          balance: 0,
          nextFee: Date.now() + FEE_MS,
          commodities: [],
          animals: [],
        };
        write(map, stall, record);
        putUpShop(map, stall, record);
      }
      if (what.dismiss) {
        if (!record.broker) return 'You have no broker to dismiss.';
        if (!empty(record.broker))
          return 'Your broker must have no stock and no funds before you may dismiss it.';
        delete record.broker;
        takeShop(map, stall);
        write(map, stall, record);
      }
      if (what.abandon) {
        lose(map, stall, record);
        record.endsAt = Date.now() + shortAuction();
        write(map, stall, record);
      }
      return undefined;
    }

    function stock(
      by: Being,
      map: number,
      id: string,
      what: Parameters<MaginciaBazaar['stock']>[3],
    ): string | number | undefined {
      const found = brokerOf(map, id);
      if (!found) return 'This stall has no broker.';
      const { stall, record, broker } = found;
      if (!renter(by, record)) return 'You do not lease this stall.';
      const save = (): void => write(map, stall, { ...record, broker });
      if (what.add) {
        const thing = what.add;
        if (!by.pack || !thing.isWithin(by.pack)) return 1042664; // You must have the object in your backpack to use it.
        if (broker.kind !== 'commodity') return 'An animal broker deals only in pets.';
        const held = commodityOf(thing);
        const goods =
          held ??
          (deedable(thing) && !thing.isContainer
            ? {
                graphic: thing.graphic,
                hue: thing.hue,
                amount: thing.amount,
                label: thing.label,
                ...(thing.madeAs ? { kind: thing.madeAs } : {}),
              }
            : undefined);
        if (!goods) return 'That is not a commodity that a broker can trade.';
        let entry = broker.commodities.find((one) => sameGoods(one, goods));
        if (!entry) {
          if (broker.commodities.length >= MAX_COMMODITIES)
            return 'This broker keeps no more commodities.';
          entry = {
            graphic: goods.graphic,
            hue: goods.hue,
            label: goods.label,
            ...(goods.kind ? { kind: goods.kind } : {}),
            stock: 0,
            sellPrice: 0,
            sellLimit: 0,
            buyPrice: 0,
            buyLimit: 0,
          };
          broker.commodities.push(entry);
        }
        entry.stock += goods.amount;
        thing.remove();
        // You have added ~1_QUANTITY~ units of ~2_ITEMNAME~ to the inventory of "~3_SHOPNAME~"
        by.tellCliloc(1150220, undefined, {
          args: `${goods.amount}\t#${goods.label}\t${record.shopName ?? 'an unnamed shop'}`,
        });
      }
      if (what.withdraw) {
        const entry = broker.commodities[what.withdraw.entry];
        const amount = Math.min(what.withdraw.amount, entry?.stock ?? 0);
        if (!entry || amount <= 0) return 'There is not so much in stock.';
        if (!giveDeeds(by, entry, amount)) return PACK_FULL;
        entry.stock -= amount;
        // You have removed ~1_QUANTITY~ units of ~2_ITEMNAME~ from the inventory of "~3_SHOPNAME~"
        by.tellCliloc(1150221, undefined, {
          args: `${amount}\t#${entry.label}\t${record.shopName ?? 'a shop with no name'}`,
        });
      }
      if (what.prices) {
        const entry = broker.commodities[what.prices.entry];
        if (!entry) return 'There is no such commodity.';
        const fields = ['sellPrice', 'sellLimit', 'buyPrice', 'buyLimit'] as const;
        // Looked at before any is set: the record is the broker's own, and what is put in it stays.
        const next = { ...entry };
        for (const field of fields) {
          const value = what.prices[field];
          if (value === undefined) continue;
          if (!Number.isInteger(value) || value < 0) return 1150215; // You have entered an invalid value, or a non-numeric value.
          next[field] = value;
        }
        // Buying and selling the same commodity: only where the asking price is above the bid.
        if (next.sellPrice > 0 && next.buyPrice > 0 && next.buyPrice >= next.sellPrice)
          return 'The price you buy at must be less than the price you sell at.';
        for (const field of fields) entry[field] = next[field];
      }
      if (what.remove !== undefined) {
        const entry = broker.commodities[what.remove];
        if (!entry) return 'There is no such commodity.';
        if (entry.stock > 0 && !giveDeeds(by, entry, entry.stock)) return PACK_FULL;
        broker.commodities.splice(what.remove, 1);
      }
      if (what.deposit !== undefined) {
        const gold = what.deposit;
        engine.showBankBox(by);
        if (!Number.isInteger(gold) || gold <= 0 || !payFromBank(by, gold)) return 1150215;
        broker.balance += gold;
        by.tell(`You deposit ${gold}gp to your brokers account.`);
      }
      if (what.take !== undefined) {
        const gold = what.take;
        if (!Number.isInteger(gold) || gold <= 0 || broker.balance < gold) return 1150214; // Transfer of funds from the broker to your bank box failed...
        broker.balance -= gold;
        payBack(by.serial, gold);
        by.tell(`You withdraw ${gold}gp to your broker.`);
      }
      if (what.pet) {
        if (broker.kind !== 'animal') return 'A commodity broker deals only in commodities.';
        if (broker.animals.length >= MAX_ANIMALS) return 'This broker keeps no more animals.';
        const stalled = pets()
          ?.stalled(by)
          .find((one) => one.id === what.pet!.id);
        if (!stalled) return 'That animal is not in your stables.';
        if (!Number.isInteger(what.pet.price) || what.pet.price <= 0) return 1150215;
        const pet = pets()?.claim(stalled.id, { map: by.map, x: by.x, y: by.y, z: by.z });
        if (!pet) return 'That animal is not in your stables.';
        const kind = pet.kind;
        const kept = pets()!.coop(pet, by);
        broker.animals.push({ id: kept, name: stalled.name, kind, price: what.pet.price });
      }
      if (what.petPrice) {
        const entry = broker.animals[what.petPrice.entry];
        if (!entry) return 'There is no such animal.';
        if (!Number.isInteger(what.petPrice.price) || what.petPrice.price <= 0) return 1150215;
        entry.price = what.petPrice.price;
      }
      save();
      return undefined;
    }

    function trade(
      by: Being,
      map: number,
      id: string,
      index: number,
      side: 'buy' | 'sell',
      amount: number,
    ): string | number | undefined {
      const found = brokerOf(map, id);
      if (!found || found.broker.kind !== 'commodity') return 'This stall has no commodity broker.';
      const { stall, record, broker } = found;
      const entry = broker.commodities[index];
      if (!entry) return 'There is no such commodity.';
      if (!Number.isInteger(amount) || amount <= 0) return 1150215;
      if (side === 'buy') {
        if (entry.sellPrice <= 0) return 'That is not for sale.';
        if (amount > entry.stock - entry.sellLimit)
          return 'The broker does not have so many for sale.';
        const cost = entry.sellPrice * amount;
        engine.showBankBox(by);
        if (bankBalance(by) < cost) return 1150252;
        if (!by.pack?.fits(0x14f0, Math.ceil(amount / DEED_MOST))) return PACK_FULL;
        // Paid for first, and the gold given back if the deeds will not go after all.
        if (!payFromBank(by, cost)) return 1150252;
        if (!giveDeeds(by, entry, amount)) {
          payBack(by.serial, cost);
          return PACK_FULL;
        }
        entry.stock -= amount;
        broker.balance += cost - roundDown(cost * COMMISSION);
        by.tellCliloc(1150643, undefined, { args: `${thousands(amount)}\t#${entry.label}` }); // A commodity deed worth ~1_AMOUNT~ ~2_ITEM~ has been placed in your backpack.
      } else {
        if (entry.buyPrice <= 0) return 'The broker is not buying that.';
        if (entry.stock + amount > entry.buyLimit) return 'The broker will not buy so many.';
        const paid = entry.buyPrice * amount;
        const owes = paid + roundDown(paid * COMMISSION);
        if (broker.balance < owes) return 'The broker does not have the funds to buy so many.';
        if (holdings(by, entry).total < amount) return 1150667; // You do not have the requested amount of that commodity ... in your backpack to trade.
        takeFrom(by, entry, amount);
        entry.stock += amount;
        broker.balance -= owes;
        payBack(by.serial, paid);
        by.tellCliloc(1150668, undefined, { args: `${amount}\t#${entry.label}` }); // You have sold ~1_QUANTITY~ units of ~2_COMMODITY~ to the broker.
      }
      write(map, stall, { ...record, broker });
      shard.emit('traded', {
        ...engine.describe(by),
        stall: stall.id,
        map,
        side,
        amount,
        graphic: entry.graphic,
      });
      return undefined;
    }

    function buyAnimal(
      by: Being,
      map: number,
      id: string,
      index: number,
    ): string | number | undefined {
      const found = brokerOf(map, id);
      if (!found || found.broker.kind !== 'animal') return 'This stall has no animal broker.';
      const { stall, record, broker } = found;
      const entry = broker.animals[index];
      if (!entry) return 'There is no such animal.';
      if ((pets()?.stalled(by).length ?? 0) >= stallsFor(by)) return 1042565; // You have too many pets in the stables!
      engine.showBankBox(by);
      if (!payFromBank(by, entry.price)) return 1150252;
      const pet = pets()?.uncoop(entry.id, { map: by.map, x: by.x, y: by.y, z: by.z });
      if (!pet) {
        // Not there after all: the gold is given back, and the broker has it no longer.
        payBack(by.serial, entry.price);
        broker.animals.splice(index, 1);
        write(map, stall, { ...record, broker });
        return 'That animal is no longer here.';
      }
      pets()!.adopt(pet, by);
      pets()!.board(pet, by);
      broker.animals.splice(index, 1);
      broker.balance += entry.price - roundDown(entry.price * COMMISSION);
      write(map, stall, { ...record, broker });
      by.tell(`${entry.name} has been placed in your stables.`);
      shard.emit('traded', {
        ...engine.describe(by),
        stall: stall.id,
        map,
        side: 'buy',
        animal: entry.kind,
        amount: entry.price,
      });
      return undefined;
    }

    // ---- fees and the clock ------------------------------------------------------------

    const weeklyFee = (broker: Broker): number =>
      roundDown(
        COMMISSION *
          (broker.kind === 'commodity'
            ? broker.commodities.reduce(
                (sum, one) => sum + (one.sellPrice > 0 ? one.stock * one.sellPrice : 0),
                0,
              )
            : broker.animals.reduce((sum, one) => sum + one.price, 0)),
      );

    function tick(): void {
      if (!engine.era.atLeast('hs')) return;
      for (const [map, stall] of all()) {
        const record = read(map, stall);
        const broker = record.broker;
        if (broker && broker.nextFee <= Date.now()) {
          broker.balance -= roundDown(weeklyFee(broker) / 7);
          broker.nextFee = Date.now() + FEE_MS;
          write(map, stall, record);
        }
        if (record.endsAt <= Date.now()) endAuction(map, stall);
      }
      expireStorage();
    }
    every(60, tick);

    // ---- the windows ---------------------------------------------------------------------

    function signWindow(by: Being, sign: Thing): void {
      const stall = stallNamed(sign.data['stall'] as string | undefined);
      const map = sign.map ?? by.map;
      if (!stall || !engine.era.atLeast('hs')) return;
      if (!sign.spot || by.distanceTo({ map, ...sign.spot }) > 3) return by.tellCliloc(500446);
      const record = read(map, stall);
      const top = [
        ...record.bids.map((one) => ({ amount: one.amount, specific: true })),
        ...nextAvailable().map((one) => ({ amount: one.amount, specific: false })),
      ].sort((a, b) => b.amount - a.amount || Number(b.specific) - Number(a.specific))[0];
      const mine = bidOf(by);
      stallWindow({
        stall: stall.id,
        facet: FACET_NAMES[map] ?? String(map),
        ...(record.shopName !== undefined ? { shop: record.shopName } : {}),
        ...(record.broker ? { proprietor: record.broker.name } : {}),
        ...(record.ownerName !== undefined ? { leasedBy: record.ownerName } : {}),
        hours: Math.max(1, Math.ceil((record.endsAt - Date.now()) / HOUR_MS)),
        ...(top ? { top } : {}),
        ...(mine
          ? {
              mine: {
                amount: mine.bid.amount,
                on: mine.stall
                  ? `on Stall ${mine.stall.id} (${FACET_NAMES[mine.map]})`
                  : 'on the next available stall',
              },
            }
          : {}),
        match: reserveOf(by.account),
        renter: renter(by, record) && record.owner !== undefined,
        hasBroker: record.broker !== undefined,
      }).showThen(by, (answer) => {
        if (!answer || !sign.exists) return;
        const amount = Number(answer.typed('amount'));
        const said = (no: string | number | undefined): void => {
          if (typeof no === 'string') by.tell(no);
          else if (typeof no === 'number') by.tellCliloc(no);
        };
        const pressed = answer.pressed;
        if (typeof pressed === 'object')
          return said(manage(by, map, stall.id, { hire: pressed.hire, style: pressed.style }));
        if (pressed === 'bid') said(bid(by, map, stall.id, amount));
        else if (pressed === 'next') said(bid(by, map, undefined, amount));
        else if (pressed === 'retract') {
          if (retract(by))
            by.tell('Your bid has been retracted, and its gold put back in your bank box.');
        } else if (pressed === 'match') said(setMatch(by, amount));
        else if (pressed === 'rune') said(buyRune(by, map, stall));
        else if (pressed === 'name')
          said(manage(by, map, stall.id, { name: answer.typed('name') }));
        else if (pressed === 'dismiss') said(manage(by, map, stall.id, { dismiss: true }));
        else if (pressed === 'abandon')
          abandonConfirm().showThen(by, (sure) => {
            if (sure?.pressed === true) said(manage(by, map, stall.id, { abandon: true }));
          });
      });
    }

    function buyRune(by: Being, map: number, stall: Stall): string | number | undefined {
      if (!by.pay(RUNE_COST)) {
        engine.showBankBox(by);
        if (!payFromBank(by, RUNE_COST)) return 'You cannot afford a recall rune.';
      }
      const rune = by.give('recall rune');
      if (!rune) return undefined;
      const [x, y, z] = stall.at;
      engine.markRune(rune, { map, x, y, z }, `New Magincia Bazaar Stall ${stall.id}`);
      by.tell('A recall rune marked for the stall has been placed in your backpack.');
      return undefined;
    }

    function brokerWindow(by: Being, broker: Being): void {
      const [mapText, id] = String(broker.data['stall'] ?? '').split(':');
      const map = Number(mapText);
      const found = brokerOf(map, id ?? '');
      if (!found) return;
      if (by.distanceTo(broker) > 4) return by.tellCliloc(500446);
      const { stall, record } = found;
      const said = (no: string | number | undefined): void => {
        if (typeof no === 'string') by.tell(no);
        else if (typeof no === 'number') by.tellCliloc(no);
        else brokerWindow(by, broker);
      };
      if (renter(by, record)) return ownerWindow(by, map, stall, said);
      return customerWindow(by, map, stall, said);
    }

    const goodsOf = (one: CommodityEntry): GoodsView => ({
      name: engine.clientNameOf(one.graphic),
      stock: one.stock,
      sellPrice: one.sellPrice,
      sellLimit: one.sellLimit,
      buyPrice: one.buyPrice,
      buyLimit: one.buyLimit,
    });

    function ownerWindow(
      by: Being,
      map: number,
      stall: Stall,
      said: (no: string | number | undefined) => void,
    ): void {
      live<number, OwnerPress>(by, {
        state: 0,
        draw: (page) => {
          const record = read(map, stall);
          const broker = record.broker;
          if (!broker || !renter(by, record)) return undefined;
          return rentersWindow(
            {
              name: broker.name,
              shop: record.shopName ?? 'an unnamed shop',
              balance: broker.balance,
              fee: weeklyFee(broker),
              kind: broker.kind,
              goods: broker.commodities.map(goodsOf),
              animals: broker.animals.map((one) => ({
                name: one.name,
                kind: one.kind,
                price: one.price,
              })),
            },
            page,
          );
        },
        answer: (answer) => {
          const pressed = answer.pressed;
          const n = (name: string): number => Number(answer.typed(name));
          if (typeof pressed === 'object' && 'page' in pressed) return pressed.page;
          if (pressed === 'deposit') said(stock(by, map, stall.id, { deposit: n('gold') }));
          else if (pressed === 'take') said(stock(by, map, stall.id, { take: n('gold') }));
          else if (pressed === 'add')
            by.pickThen(
              (picked) => {
                if (picked?.thing) said(stock(by, map, stall.id, { add: picked.thing }));
              },
              'Target the commodity, or the commodity deed, to add to your broker.',
              { ground: false },
            );
          else if (pressed === 'stable') {
            const price = n('price');
            pickFromThen(
              by,
              {
                title: 'Put in from my stables',
                items: pets()?.stalled(by) ?? [],
                label: (one) => one.name,
                empty: 'You have nothing in the stables.',
                kind: BAZAAR_WINDOW,
              },
              (one) => {
                if (one) said(stock(by, map, stall.id, { pet: { id: one.id, price } }));
              },
            );
          } else if ('prices' in pressed) {
            const i = pressed.prices;
            said(
              stock(by, map, stall.id, {
                prices: {
                  entry: i,
                  sellPrice: n(`sell:${i}`),
                  sellLimit: n(`sellLimit:${i}`),
                  buyPrice: n(`buy:${i}`),
                  buyLimit: n(`buyLimit:${i}`),
                },
              }),
            );
          } else if ('withdraw' in pressed)
            said(
              stock(by, map, stall.id, {
                withdraw: { entry: pressed.withdraw, amount: n(`out:${pressed.withdraw}`) },
              }),
            );
          else if ('remove' in pressed) said(stock(by, map, stall.id, { remove: pressed.remove }));
          else
            said(
              stock(by, map, stall.id, {
                petPrice: { entry: pressed.petPrice, price: n(`price:${pressed.petPrice}`) },
              }),
            );
          return undefined;
        },
      });
    }

    function customerWindow(
      by: Being,
      map: number,
      stall: Stall,
      said: (no: string | number | undefined) => void,
    ): void {
      live<number, CustomerPress>(by, {
        state: 0,
        draw: (page) => {
          const record = read(map, stall);
          const broker = record.broker;
          if (!broker) return undefined;
          return shopWindow(
            {
              shop: record.shopName ?? 'An unnamed shop',
              kind: broker.kind,
              goods: broker.commodities.flatMap((one, at) =>
                one.sellPrice <= 0 && one.buyPrice <= 0 ? [] : [{ ...goodsOf(one), at }],
              ),
              animals: broker.animals.map((one, at) => ({
                at,
                name: one.name,
                kind: one.kind,
                price: one.price,
              })),
            },
            page,
          );
        },
        answer: (answer) => {
          const pressed = answer.pressed;
          if ('page' in pressed) return pressed.page;
          if ('pet' in pressed) {
            said(buyAnimal(by, map, stall.id, pressed.pet));
            return undefined;
          }
          const side = 'buy' in pressed ? 'buy' : 'sell';
          const i = 'buy' in pressed ? pressed.buy : pressed.sell;
          const amount = Number(answer.typed(`n:${i}`));
          const one = read(map, stall).broker?.commodities[i];
          if (!one) return undefined;
          tradeConfirm({
            side,
            amount,
            name: engine.clientNameOf(one.graphic),
            total: (side === 'buy' ? one.sellPrice : one.buyPrice) * amount,
          }).showThen(by, (sure) => {
            if (sure?.pressed === true) said(trade(by, map, stall.id, i, side, amount));
          });
          return undefined;
        },
      });
    }

    onUseBeing((by, target) => {
      if (!by.isPlayer) return undefined;
      if (target.kind === 'commoditybroker' || target.kind === 'animalbroker') {
        brokerWindow(by, target);
        return true;
      }
      if (target.kind === 'warehousesuperintendent') {
        if (by.distanceTo(target) > 3) return true;
        const no = claimStorage(by);
        if (no === undefined)
          by.tellCliloc(1150677); // There are no longer any items or funds in storage for your former bazaar stall...
        else if (typeof no === 'number') by.tellCliloc(no);
        else target.say(no);
        return true;
      }
      return undefined;
    });

    // ---- the era -------------------------------------------------------------------------

    if (engine.era.atLeast('hs')) {
      for (const [map, stall] of all()) {
        placeStall(map, stall);
        const record = store.get<StallRecord>(stallKey(map, stall.id));
        if (!record) write(map, stall, read(map, stall));
        else if (record.broker) putUpShop(map, stall, record);
      }
      placeSuperintendents();
    } else takeAll();

    onLogin((who) => {
      if (!engine.era.atLeast('hs')) return;
      if (storageOf(who.serial))
        who.tell(
          'The New Magincia Warehouse holds what your broker kept: see the Warehouse Superintendent by the bank.',
        );
    });

    function status(): ReturnType<MaginciaBazaar['status']> {
      return {
        era: engine.era.atLeast('hs'),
        stalls: all().map(([map, stall]) => {
          const record = read(map, stall);
          return {
            stall: stall.id,
            map,
            facet: FACET_NAMES[map] ?? String(map),
            ...(record.ownerName ? { owner: record.ownerName } : {}),
            ...(record.shopName ? { shop: record.shopName } : {}),
            ...(record.broker ? { broker: record.broker.kind } : {}),
            endsInHours: Math.max(0, Math.ceil((record.endsAt - Date.now()) / HOUR_MS)),
            bids: record.bids.length,
            topBid: record.bids.reduce((most, one) => Math.max(most, one.amount), 0),
            ...(record.broker
              ? {
                  balance: record.broker.balance,
                  stock:
                    record.broker.kind === 'commodity'
                      ? record.broker.commodities.reduce((sum, one) => sum + one.stock, 0)
                      : record.broker.animals.length,
                }
              : {}),
          };
        }),
        nextAvailable: nextAvailable().length,
        stored: store.keys().filter((one) => one.startsWith('storage:')).length,
        superintendents: (store.get<number[]>('superintendents') ?? []).filter((one) =>
          superintendent(one),
        ).length,
      };
    }

    provide('magincia-bazaar', {
      status,
      bid,
      retract,
      setMatch,
      endAuction: (map, id) => {
        const chosen = all().filter(
          ([m, s]) =>
            (map === undefined || m === map) && (id === undefined || s.id === stallNamed(id)?.id),
        );
        for (const [m, s] of chosen) endAuction(m, s);
        return chosen.length;
      },
      manage,
      stock,
      trade,
      buyAnimal,
      claimStorage,
      // For the sign below.
      signWindow,
      signTooltip,
    } satisfies MaginciaBazaar & Record<string, unknown>);

    function signTooltip(sign: Thing): TooltipLine[] {
      const stall = stallNamed(sign.data['stall'] as string | undefined);
      if (!stall || sign.map === undefined) return [];
      const record = read(sign.map, stall);
      const hours = Math.max(1, Math.ceil((record.endsAt - Date.now()) / HOUR_MS));
      return [
        ...(record.shopName ? [{ cliloc: 1062449, args: record.shopName }] : []), // Shop Name: ~1_NAME~
        ...(record.broker ? [{ cliloc: 1150529, args: record.broker.name }] : []), // Proprietor: ~1_NAME~
        { cliloc: 1150533, args: String(hours) }, // Auction for Lease Ends Within ~1_HOURS~ Hours
      ];
    }
  },
  {
    about:
      'The New Magincia Bazaar, from High Seas: fifty stalls on each facet leased weekly by auction, with match bids, commodity and animal brokers, and the warehouse that keeps what a broker held.',
    since: 'hs',
  },
);

type Own = MaginciaBazaar & {
  signWindow(by: Being, sign: Thing): void;
  signTooltip(sign: Thing): TooltipLine[];
};
const own = (thing: Thing): Own | undefined => thing.engine.service<Own>('magincia-bazaar');

/** A broker or the superintendent: a townsperson who stands still and cannot be hurt. */
const standing = (name: string, title?: string): Parameters<typeof creature>[1] => ({
  name: title ? `${name} ${title}` : name,
  since: 'hs',
  bodies: [400, 401],
  hue: 0x83ea,
  hits: [100, 100],
  damage: [1, 1],
  aggroRange: 0,
  invulnerable: true,
  wears: [
    [0x1efd, 5, 0x1bb], // a fancy shirt
    [0x1539, 4, 0x1bb], // long pants
    [0x170f, 3, 0], // shoes
  ],
});

export default [
  bazaar,
  item('bazaar stall sign', {
    name: 'a stall sign',
    graphic: SIGN,
    since: 'hs',
    onUse: (sign, by) => own(sign)?.signWindow(by, sign),
    tooltip: (sign) => own(sign)?.signTooltip(sign) ?? [],
  }),
  creature('commodity broker', standing('a commodity broker')),
  creature('animal broker', standing('an animal broker')),
  creature('warehouse superintendent', {
    ...standing('the Warehouse Superintendent'),
    wears: [
      [0x1fa1, 5, 0x1bb], // a tunic
      [0x1539, 4, 0x1bb], // long pants
      [0x170b, 3, 0], // boots
    ],
  }),
];
