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
  abandonWindow,
  addPetWindow,
  addingWindow,
  amount as gp,
  bidWindow,
  buyPetWindow,
  commodityOwnerWindow,
  customerWindow,
  fireWindow,
  hireWindow,
  infoWindow,
  leaseWindow,
  leasingWindow,
  matchWindow,
  pageOf,
  petOwnerWindow,
  petPricesWindow,
  petRefusedWindow,
  petShopWindow,
  pricesWindow,
  removeEntryWindow,
  resultWindow,
  runeWindow,
  stockWindow,
  styleWindow,
  takePetWindow,
  topBidsWindow,
  tradeWindow,
  type AccountView,
  type Line,
  type PetRow,
  type ShopHeading,
  type TradePick,
  type TradeRow,
} from './_bazaar-windows.ts';
import { commodityOf, deedable, type Commodity } from '../../economy/commodity-deed.ts';
import type { NewMagincia } from './index.ts';
import type { Pets } from '../../creatures/pets.ts';
import type { PetTraining } from '../../creatures/pet-training.ts';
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
 * double-clicked within three paces, opens Stall Leasing (_bazaar-windows.ts):
 * the stall, its tenant and shop, and pages for the top bids (each for this
 * stall or the first available, never whose), one's own bid, and to its
 * renter their lease and match bid. Its context menu sells a recall rune
 * marked for the stall at a hundred gold from the bank.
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
 * not added on top of it. A style is seen in the stall for two minutes
 * before it is confirmed; a customer may see a pet in the broker's pen for
 * two minutes, where it cannot be hurt, and look it over (its lore).
 *
 * Told as magincia-bazaar.bid, .won, .kept, .lost, .traded and .claimed;
 * offered as "magincia-bazaar", with `status()` for the panel and the API.
 */

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const FEE_MS = 23 * HOUR_MS;
const COMMISSION = 0.05;
const RUNE_COST = 100;
/** A recall rune's graphic, to see whether one fits in a pack. */
const RUNE = 0x1f14;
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

/** What a customer confirmed of a commodity: which it is, and the price per unit on the side traded. */
export interface TradeConfirmed {
  graphic: number;
  hue: number;
  kind?: string;
  price: number;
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
      /** Moves a commodity up (-1) or down (1) the broker's list. */
      move?: { entry: number; by: -1 | 1 };
      deposit?: number;
      take?: number;
      pet?: { id: number; price: number };
      petPrice?: { entry: number; price: number };
      /** Takes a pet back from the broker to the renter's stables. */
      petBack?: number;
    },
  ): string | number | undefined;
  /**
   * A customer's trade with a commodity broker: buy from it, or sell to it. Why not, or nothing. Given what the
   * customer confirmed (the commodity and its price for that side), the trade goes through only if the broker
   * still has it at that price: 1150244 if the commodity is gone, 1150158 if its price has changed.
   */
  trade(
    by: Being,
    map: number,
    stall: string,
    entry: number,
    side: 'buy' | 'sell',
    amount: number,
    confirmed?: TradeConfirmed,
  ): string | number | undefined;
  /** A customer buys an animal. Why not, or nothing. Given the pet and price that were shown, only that pet at that price. */
  buyAnimal(
    by: Being,
    map: number,
    stall: string,
    entry: number,
    shown?: { id: number; price: number },
  ): string | number | undefined;
  /** The warehouse gives back what is kept for someone. Why not, or nothing. */
  claimStorage(by: Being): string | number | undefined;
  /** A stall sign's context menu: its Shop Recall Rune. */
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; range: number; run: () => void }[];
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

const bazaar = system(
  'magincia-bazaar',
  ({ engine, shard, store, use, provide, on, every, after, forbid, onUseBeing, onLogin }) => {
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
      // Changing a bid gives the old one back first, to whoever placed it. When another character of the account
      // placed it, its gold goes back to that character's bank, so the new bid is paid for before the old is
      // given back: a bid that cannot be paid leaves the old one standing.
      const had = bidOf(by);
      engine.showBankBox(by);
      const mine = had !== undefined && had.bid.serial === by.serial;
      if (bankBalance(by) + (mine ? had.bid.amount : 0) < amount) return 1150252; // You do not have the funds needed to make this trade available in your bank box...
      if (mine) {
        retract(by);
        if (!payFromBank(by, amount)) return 1150252;
      } else {
        if (!payFromBank(by, amount)) return 1150252;
        if (had) retract(by);
      }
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
      const standing = have !== undefined ? shard.thing(have) : undefined;
      if (standing) {
        // One laid where the map was misread (at the ground, under the stall's height) is put back up, its posts too.
        if (standing.map === map && (standing.spot?.z ?? sz) < sz - 4) {
          standing.place({ map, x: sx, y: sy, z: sz });
          const posts = store.get<number[]>(`posts:${map}:${stall.id}`) ?? [];
          posts.forEach((serial, i) =>
            shard.thing(serial)?.place({ map, x: sx - (i === 0 ? 1 : 0), y: sy, z: sz }),
          );
        }
        return;
      }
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
    /** A stall style's pieces put up on a stall: what was made. */
    function raise(map: number, stall: Stall, multi: number): number[] {
      const [x, y, z] = stall.at;
      const made: number[] = [];
      for (const piece of engine.multiPieces(multi)?.pieces ?? []) {
        const at = { map, x: x + piece.x, y: y + piece.y, z: z + 2 + piece.z };
        if (!fits(map, at.x, at.y)) continue;
        const thing = shard.create(piece.graphic, at);
        if (!thing) continue;
        thing.setFixed(true);
        made.push(thing.serial);
      }
      return made;
    }
    /** The stall's style and its broker, where the record has one. */
    function putUpShop(map: number, stall: Stall, record: StallRecord): void {
      takeShop(map, stall);
      endPreview(map, stall);
      const broker = record.broker;
      if (!broker) return;
      const [x, y, z] = stall.at;
      const made = raise(map, stall, STYLES[broker.kind][broker.style] ?? STYLES[broker.kind][0]);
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
      // A pet out in the pen goes back to the broker's keeping first.
      for (const one of [...broker.animals]) endView(one.id);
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
      // A pet to be taken back comes in from the pen first.
      if (what.petBack !== undefined) endView(brokerOf(map, id)?.broker.animals[what.petBack]?.id);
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
      if (what.move) {
        const from = what.move.entry;
        const to = from + what.move.by;
        const one = broker.commodities[from];
        if (!one || !broker.commodities[to]) return 'There is no such commodity.';
        broker.commodities.splice(from, 1);
        broker.commodities.splice(to, 0, one);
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
        // Your pet ~1_TYPE~ named ~2_NAME~ has been transferred to the inventory of your animal broker named ~3_SHOP~ with an asking price of ~4_PRICE~.
        by.tellCliloc(1150345, undefined, {
          args: `${kind}\t${stalled.name}\t${broker.name}\t${gp(what.pet.price)}`,
        });
      }
      if (what.petBack !== undefined) {
        const entry = broker.animals[what.petBack];
        // Failed to transfer the selected pet to your stables. Either the pet is no longer in the broker's inventory, or you do not have any available stable slots.
        if (!entry || (pets()?.stalled(by).length ?? 0) >= stallsFor(by)) return 1150634;
        const pet = pets()?.uncoop(entry.id, { map: by.map, x: by.x, y: by.y, z: by.z });
        broker.animals.splice(what.petBack, 1);
        if (!pet) {
          save();
          return 1150634;
        }
        pets()!.adopt(pet, by);
        pets()!.board(pet, by);
        by.tellCliloc(1150635, undefined, { args: `${entry.kind}\t${entry.name}` }); // Your pet ~1_TYPE~ named ~2_NAME~ has been transferred to the stables.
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
      confirmed?: TradeConfirmed,
    ): string | number | undefined {
      const found = brokerOf(map, id);
      if (!found || found.broker.kind !== 'commodity') return 'This stall has no commodity broker.';
      const { stall, record, broker } = found;
      const same = (one: CommodityEntry | undefined): boolean =>
        !!one &&
        (!confirmed ||
          (one.graphic === confirmed.graphic &&
            one.hue === confirmed.hue &&
            (one.kind ?? '') === (confirmed.kind ?? '')));
      // The one confirmed, wherever it now stands in the list (the renter may have taken another away).
      const at = same(broker.commodities[index])
        ? index
        : confirmed
          ? broker.commodities.findIndex((one) => same(one))
          : -1;
      const entry = broker.commodities[at];
      if (!entry) return confirmed ? 1150244 : 'There is no such commodity.'; // Transaction no longer available
      if (confirmed && (side === 'buy' ? entry.sellPrice : entry.buyPrice) !== confirmed.price)
        return 1150158; // The price of the selected item has been changed from the value you confirmed. ...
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
      shown?: { id: number; price: number },
    ): string | number | undefined {
      // One out in the pen comes back in to be sold.
      endView(shown?.id ?? brokerOf(map, id)?.broker.animals[index]?.id);
      const found = brokerOf(map, id);
      if (!found || found.broker.kind !== 'animal') return 'This stall has no animal broker.';
      const { stall, record, broker } = found;
      // The pet shown, wherever it now stands in the list.
      if (shown && broker.animals[index]?.id !== shown.id)
        index = broker.animals.findIndex((one) => one.id === shown.id);
      const entry = broker.animals[index];
      if (!entry) return shown ? 1150244 : 'There is no such animal.'; // Transaction no longer available
      if (shown && entry.price !== shown.price) return 1150158; // The price of the selected item has been changed from the value you confirmed. ...
      if ((pets()?.stalled(by).length ?? 0) >= stallsFor(by)) return 1150376; // You do not have any available stable slots. ...
      engine.showBankBox(by);
      if (!payFromBank(by, entry.price)) return 1150252;
      const pet = pets()?.uncoop(entry.id, { map: by.map, x: by.x, y: by.y, z: by.z });
      if (!pet) {
        // Not there after all: the gold is given back, and the broker has it no longer.
        payBack(by.serial, entry.price);
        broker.animals.splice(index, 1);
        write(map, stall, { ...record, broker });
        return 1150377; // Unable to complete the desired transaction at this time.
      }
      pets()!.adopt(pet, by);
      pets()!.board(pet, by);
      broker.animals.splice(index, 1);
      broker.balance += entry.price - roundDown(entry.price * COMMISSION);
      write(map, stall, { ...record, broker });
      // You have purchased ~1_TYPE~ named "~2_NAME~". The animal is now in the stables and you may retrieve it there.
      by.tellCliloc(1150380, undefined, { args: `${entry.kind}\t${entry.name}` });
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
      // What is seen in a stall, or in a broker's pen, past its time (as a timer would have ended it).
      for (const key of store.keys()) {
        const shown = key.startsWith('preview:') ? store.get<Preview>(key) : undefined;
        if (shown && shown.until <= Date.now()) {
          const [, map, id] = key.split(':');
          const stall = stallNamed(id);
          if (stall) endPreview(Number(map), stall);
        }
        const seen = key.startsWith('viewing:') ? store.get<Viewing>(key) : undefined;
        if (seen && seen.until <= Date.now()) endView(Number(key.slice('viewing:'.length)));
      }
    }
    every(60, tick);

    // ---- a renter or bidder deleted ----------------------------------------------------------

    /**
     * A character deleted. Their bids are gone, the gold with them, as their bank is. A lease of theirs is the
     * account's: another character of the account takes it on, broker, stock and what the warehouse keeps; with none,
     * the lease ends, and what the broker and the warehouse kept is gone, nobody being left to claim it.
     */
    function characterGone(serial: number): void {
      store.set(
        'next',
        nextAvailable().filter((one) => one.serial !== serial),
      );
      const heirOf = (account: string | undefined): number | undefined =>
        account === undefined
          ? undefined
          : engine.charactersOf(account).find((one) => one !== serial);
      const stored = storageOf(serial);
      let storedTo: number | undefined;
      for (const [map, stall] of all()) {
        const record = read(map, stall);
        const bids = record.bids.filter((one) => one.serial !== serial);
        if (record.owner !== serial) {
          if (bids.length !== record.bids.length) write(map, stall, { ...record, bids });
          continue;
        }
        record.bids = bids;
        const heir = heirOf(record.ownerAccount);
        if (heir !== undefined) {
          record.owner = heir;
          record.ownerName = shard.nameOf(heir) ?? record.ownerName;
          for (const one of record.broker?.animals ?? []) pets()?.passCooped(one.id, heir);
          storedTo ??= heir;
          write(map, stall, record);
          continue;
        }
        for (const one of record.broker?.animals ?? []) {
          store.delete(`viewing:${one.id}`);
          pets()?.letGoCooped(one.id);
        }
        delete record.broker;
        lose(map, stall, record);
        write(map, stall, record);
      }
      if (!stored) return;
      store.delete(`storage:${serial}`);
      const heir = storedTo ?? heirOf(engine.accountOfCharacter(serial));
      if (heir === undefined) {
        for (const one of stored.animals) pets()?.letGoCooped(one.id);
        return;
      }
      for (const one of stored.animals) pets()?.passCooped(one.id, heir);
      const had = storageOf(heir);
      store.set(`storage:${heir}`, {
        owner: heir,
        funds: (had?.funds ?? 0) + stored.funds,
        commodities: [...(had?.commodities ?? []), ...stored.commodities],
        animals: [...(had?.animals ?? []), ...stored.animals],
        expires: Math.max(had?.expires ?? 0, stored.expires),
      } satisfies Storage);
    }
    on('character.deleted', (event) => {
      const serial = Number(event['serial']);
      if (Number.isInteger(serial) && serial > 0) characterGone(serial);
    });
    // As the server starts (the pets kept going first): renters and bidders deleted while this was not there to hear it.
    after(1, () => {
      const deleted = (serial: number): boolean =>
        engine.character(serial) === undefined &&
        shard.being(serial) === undefined &&
        !engine.characterLeftOut(serial);
      const seen = new Set<number>();
      for (const [map, stall] of all()) {
        const record = read(map, stall);
        if (record.owner !== undefined) seen.add(record.owner);
        for (const one of record.bids) seen.add(one.serial);
      }
      for (const one of nextAvailable()) seen.add(one.serial);
      for (const key of store.keys())
        if (key.startsWith('storage:')) seen.add(Number(key.slice('storage:'.length)));
      for (const serial of seen) if (deleted(serial)) characterGone(serial);
    });

    // ---- the windows (_bazaar-windows.ts draws them) ------------------------------------------

    /** How many days a lease runs, as Stall Leasing tells it. */
    const LEASE_DAYS = 7;
    /** How long a style is seen in a stall, and a pet in a broker's pen: two minutes each. */
    const PREVIEW_MS = 120_000;
    const VIEW_MS = 120_000;
    const NO_BIDS: Line = { cliloc: 1150541, args: 'You have no active bids.' };

    const say = (by: Being, no: string | number | undefined): void => {
      if (typeof no === 'string') by.tell(no);
      else if (typeof no === 'number') by.tellCliloc(no);
    };
    /** A whole number typed (commas let be); `fallback` for nothing or what is not one. */
    const whole = (typed: string, fallback = 0): number => {
      const words = typed.replace(/[,\s]/g, '');
      const n = Number(words);
      return words !== '' && Number.isInteger(n) ? n : fallback;
    };
    /** Whether someone leases a stall now, as its renter's pages ask each time. */
    const leases = (by: Being, map: number, stall: Stall): boolean => {
      const record = read(map, stall);
      return record.owner !== undefined && renter(by, record);
    };
    /** The bazaar's information, and MAIN MENU back to where it was asked from. */
    function info(by: Being, view: { title?: number; message: number }, back?: () => void): void {
      infoWindow({ ...view, back: back !== undefined }).showThen(by, (answer) => {
        if (answer && back) back();
      });
    }

    function signWindow(by: Being, sign: Thing): void {
      const stall = stallNamed(sign.data['stall'] as string | undefined);
      const map = sign.map ?? by.map;
      if (!stall || !engine.era.atLeast('hs')) return;
      if (!sign.spot || by.distanceTo({ map, ...sign.spot }) > 3) return by.tellCliloc(500446);
      leasing(by, map, stall);
    }

    /** Stall Leasing: the sign's first page. */
    function leasing(by: Being, map: number, stall: Stall): void {
      const record = read(map, stall);
      leasingWindow({
        stall: stall.id,
        tenant:
          record.owner === undefined
            ? { none: true }
            : sameAccount(by, record.owner, record.ownerAccount)
              ? { you: true }
              : { name: record.ownerName ?? '' },
        ...(record.shopName !== undefined ? { shop: record.shopName } : {}),
        days: LEASE_DAYS,
        owner: leases(by, map, stall),
      }).showThen(by, (answer) => {
        if (!answer) return;
        const pressed = answer.pressed;
        if (pressed === 'info')
          return info(by, { title: 1150386, message: 1150391 }, () => leasing(by, map, stall));
        if (pressed === 'bids') return topBids(by, map, stall);
        if (pressed === 'bid') return bidding(by, map, stall);
        // You are currently viewing a stall that you are not leasing. In order to set up or modify your stall, please use that stall's sign.
        if (!leases(by, map, stall)) return by.tellCliloc(1150685);
        if (pressed === 'lease') return lease(by, map, stall);
        matching(by, map, stall);
      });
    }

    function topBids(by: Being, map: number, stall: Stall): void {
      const bids = [
        ...read(map, stall).bids.map((one) => ({ amount: one.amount, specific: true })),
        ...nextAvailable().map((one) => ({ amount: one.amount, specific: false })),
      ].sort((a, b) => b.amount - a.amount || Number(b.specific) - Number(a.specific));
      topBidsWindow({ stall: stall.id, bids: bids.slice(0, 11) }).showThen(by, (answer) => {
        if (answer) leasing(by, map, stall);
      });
    }

    // ---- a bid ----

    function bidding(by: Being, map: number, stall: Stall): void {
      const mine = bidOf(by);
      bidWindow({
        stall: stall.id,
        ...(mine ? { on: mine.stall ? { stall: mine.stall.id } : { next: true as const } } : {}),
        amount: mine?.bid.amount ?? 0,
        owner: leases(by, map, stall),
      }).showThen(by, (answer) => {
        if (!answer) return;
        const pressed = answer.pressed;
        if (pressed === 'main') return leasing(by, map, stall);
        if (pressed === 'info')
          return info(by, { message: 1150567 }, () => bidding(by, map, stall));
        // Rounded down to the thousand, and at least a thousand; nothing (or less) retracts a bid on the first available.
        const typed = whole(answer.typed('amount'));
        const amount = typed > 0 ? Math.max(1000, Math.floor(typed / 1000) * 1000) : 0;
        if (pressed === 'this') {
          if (leases(by, map, stall)) return;
          if (amount <= 0) return bidding(by, map, stall);
          return placeBid(by, map, stall, stall, amount);
        }
        if (amount <= 0 && !bidOf(by)) return bidding(by, map, stall);
        placeBid(by, map, stall, undefined, amount);
      });
    }

    /**
     * A bid placed, changed or retracted (`amount` 0) from a sign, and what became of it told in
     * the game's words: the first line what was done with the gold, the second where the bid now
     * stands.
     */
    function placeBid(
      by: Being,
      map: number,
      here: Stall,
      target: Stall | undefined,
      amount: number,
    ): void {
      const before = bankBalance(by);
      const had = bidOf(by);
      const old = had?.bid.amount ?? 0;
      const still = (): Line =>
        had?.stall
          ? { cliloc: 1150583, args: `\t${had.stall.id}` } // You are still bidding on Stall ~2_NEWSTALL~.
          : had
            ? { cliloc: 1150581 } // You are still bidding on the next available stall.
            : NO_BIDS;
      const now = (): Line =>
        target
          ? { cliloc: 1150585, args: target.id } // You are now bidding on Stall ~1_NEWSTALL~
          : { cliloc: 1150584 }; // You are now bidding on the next available stall.
      const moved = (): Line =>
        had?.stall
          ? target
            ? { cliloc: 1150582, args: `${had.stall.id}\t${target.id}` } // You were previously bidding on Stall ~1_OLDSTALL~ and now you are bidding on Stall ~2_NEWSTALL~.
            : { cliloc: 1150580, args: had.stall.id } // ... and now you are bidding on the first available stall.
          : had && target
            ? { cliloc: 1150579, args: `\t${target.id}` } // ... and now you are bidding specifically for Stall ~2_NEWSTALL~.
            : now();
      let first: Line;
      let second: Line | undefined;
      if (amount <= 0) {
        // You have canceled your stall bid of ~1_OLDBID~gp. The funds have been deposited into your bank box. ...
        if (had && retract(by))
          first = {
            cliloc: 1150576,
            args: `${gp(old)}\t\t\t${gp(before)}\t${gp(bankBalance(by))}`,
          };
        else first = NO_BIDS;
      } else {
        const samePlace =
          had !== undefined &&
          (target ? had.stall?.id === target.id && had.map === map : had.stall === undefined);
        if (samePlace && old === amount) {
          first = { cliloc: 1150570, args: gp(amount) }; // Your bid amount of ~1_BID~gp has not changed.
          second = still();
        } else {
          const no = bid(by, map, target?.id, amount);
          const after = bankBalance(by);
          if (no === 1150252) {
            first = had
              ? {
                  // You are attempting to increase your stall bid from ~1_OLDBID~gp to ~2_NEWBID~gp. The difference ... cannot be withdrawn ...
                  cliloc: 1150571,
                  args: `${gp(old)}\t${gp(amount)}\t${gp(amount - old)}\t${gp(before)}`,
                }
              : { cliloc: 1150577, args: `\t${gp(amount)}\t\t${gp(before)}` }; // You are attempting to place a new bid of ~2_NEWBID~gp. This amount exceeds your current bank balance ...
            second = still();
          } else if (no !== undefined) {
            say(by, no);
            return bidding(by, map, here);
          } else if (old === amount) {
            first = moved();
            second = now();
          } else if (samePlace) {
            first = {
              // You are increasing (decreasing) your stall bid from ~1_OLDBID~gp to ~2_NEWBID~gp. ...
              cliloc: amount > old ? 1150572 : 1150574,
              args: `${gp(old)}\t${gp(amount)}\t${gp(Math.abs(amount - old))}\t${gp(before)}\t${gp(after)}`,
            };
            second = still();
          } else {
            // You have posted a new bid of ~2_NEWBID~gp. The funds have been withdrawn from your bank box. ...
            first = { cliloc: 1150578, args: `\t${gp(amount)}\t\t${gp(before)}\t${gp(after)}` };
            second = moved();
          }
        }
      }
      resultWindow({ first, ...(second ? { second } : {}), back: 'bid' }).showThen(by, (answer) => {
        if (answer) bidding(by, map, here);
      });
    }

    // ---- the match bid ----

    function matching(by: Being, map: number, stall: Stall): void {
      matchWindow({ stall: stall.id, amount: reserveOf(by.account) }).showThen(by, (answer) => {
        if (!answer || !leases(by, map, stall)) return;
        const pressed = answer.pressed;
        if (pressed === 'main') return leasing(by, map, stall);
        if (pressed === 'info')
          return info(by, { title: 1150399, message: 1150398 }, () => matching(by, map, stall));
        const amount = Math.floor(Math.max(0, whole(answer.typed('amount'))) / 1000) * 1000;
        const current = reserveOf(by.account);
        const before = bankBalance(by);
        const dif = Math.abs(amount - current);
        let first: Line;
        if (amount === current)
          first = { cliloc: 1150592 }; // You have not changed your match bid.
        else {
          const no = setMatch(by, amount);
          if (no === 1150252)
            // Your attempt to increase your Match Bid from ~1_OLDBID~gp to ~2_NEWBID~gp failed. ... Your current bank balance is ~5_NEWBAL~gp.
            first = {
              cliloc: 1150588,
              args: `${gp(current)}\t${gp(amount)}\t${gp(dif)}\t\t${gp(before)}`,
            };
          else if (no !== undefined) {
            say(by, no);
            return matching(by, map, stall);
          } else
            first = {
              // You have increased (decreased) your Match Bid from ~1_OLDBID~gp to ~2_NEWBID~gp. ...
              cliloc: amount > current ? 1150589 : 1150591,
              args: `${gp(current)}\t${gp(amount)}\t${gp(dif)}\t${gp(before)}\t${gp(bankBalance(by))}`,
            };
        }
        resultWindow({ first, back: 'match' }).showThen(by, (back) => {
          if (back) matching(by, map, stall);
        });
      });
    }

    // ---- the renter's lease ----

    function lease(by: Being, map: number, stall: Stall): void {
      leaseWindow({
        stall: stall.id,
        days: LEASE_DAYS,
        broker: read(map, stall).broker !== undefined,
      }).showThen(by, (answer) => {
        if (!answer || !leases(by, map, stall)) return;
        const pressed = answer.pressed;
        const broker = read(map, stall).broker;
        if (pressed === 'main') return leasing(by, map, stall);
        if (pressed === 'animal' || pressed === 'commodity') {
          if (broker) return lease(by, map, stall);
          // A style already being seen is asked about again.
          const shown = store.get<Preview>(previewKey(map, stall));
          return shown && shown.kind === pressed
            ? confirmStyle(by, map, stall, shown)
            : hire(by, map, stall, pressed);
        }
        if (pressed === 'fire') {
          if (!broker) return lease(by, map, stall);
          return fireWindow({ holding: !empty(broker) }).showThen(by, (sure) => {
            if (sure?.pressed !== 'confirm' || !leases(by, map, stall)) return;
            say(by, manage(by, map, stall.id, { dismiss: true }));
            lease(by, map, stall);
          });
        }
        abandonWindow({ broker: broker !== undefined }).showThen(by, (sure) => {
          if (sure?.pressed !== 'confirm' || !leases(by, map, stall) || read(map, stall).broker)
            return;
          say(by, manage(by, map, stall.id, { abandon: true }));
        });
      });
    }

    /** A style seen in a stall before it is hired: its pieces, put up for two minutes. */
    interface Preview {
      kind: BrokerKind;
      style: number;
      until: number;
      pieces: number[];
    }
    const previewKey = (map: number, stall: Stall): string => `preview:${map}:${stall.id}`;
    function endPreview(map: number, stall: Stall): void {
      const shown = store.get<Preview>(previewKey(map, stall));
      if (!shown) return;
      for (const serial of shown.pieces) shard.thing(serial)?.remove();
      store.delete(previewKey(map, stall));
    }

    function hire(by: Being, map: number, stall: Stall, kind: BrokerKind): void {
      hireWindow({ commodity: kind === 'commodity' }).showThen(by, (answer) => {
        if (!answer || !leases(by, map, stall) || read(map, stall).broker) return;
        if (answer.pressed === 'main') return lease(by, map, stall);
        endPreview(map, stall);
        const style = answer.pressed;
        const until = Date.now() + PREVIEW_MS;
        const shown: Preview = {
          kind,
          style,
          until,
          pieces: raise(map, stall, STYLES[kind][style]),
        };
        store.set(previewKey(map, stall), shown);
        after(PREVIEW_MS / 1000, () => {
          if (store.get<Preview>(previewKey(map, stall))?.until === until) endPreview(map, stall);
        });
        confirmStyle(by, map, stall, shown);
      });
    }

    function confirmStyle(by: Being, map: number, stall: Stall, shown: Preview): void {
      styleWindow({ commodity: shown.kind === 'commodity' }).showThen(by, (answer) => {
        if (!answer || !leases(by, map, stall) || read(map, stall).broker) return;
        const still = store.get<Preview>(previewKey(map, stall))?.until === shown.until;
        if (answer.pressed !== 'confirm') {
          if (still) endPreview(map, stall);
          return answer.pressed === 'other'
            ? hire(by, map, stall, shown.kind)
            : lease(by, map, stall);
        }
        if (!still) {
          by.tell(
            'The current preview has timed out. Preview the stall style again, and select confirm.',
          );
          return hire(by, map, stall, shown.kind);
        }
        endPreview(map, stall);
        say(by, manage(by, map, stall.id, { hire: shown.kind, style: shown.style }));
      });
    }

    // ---- the recall rune ----

    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (thing.kind !== 'bazaar stall sign' || !engine.era.atLeast('hs')) return [];
      const stall = stallNamed(thing.data['stall'] as string | undefined);
      const map = thing.map;
      if (!stall || map === undefined) return [];
      return [{ cliloc: 1151508, range: 2, run: () => runeOffer(viewer, thing, map, stall) }]; // Shop Recall Rune
    }
    function runeOffer(by: Being, sign: Thing, map: number, stall: Stall): void {
      runeWindow().showThen(by, (answer) => {
        if (!answer) return;
        if (!sign.spot || by.distanceTo({ map, ...sign.spot }) > 2)
          return by.tell('You must be within 2 tiles of the stall sign to mark a rune.');
        say(by, buyRune(by, map, stall));
      });
    }
    function buyRune(by: Being, map: number, stall: Stall): string | number | undefined {
      if (!payFromBank(by, RUNE_COST))
        return `You must have ${RUNE_COST} gold in your bankbox to purchase a recall rune to this plot.`;
      const inPack = by.pack?.fits(RUNE, 1) === true;
      const rune = inPack ? by.give('recall rune') : by.bankBox.add('recall rune');
      if (!rune) {
        payBack(by.serial, RUNE_COST);
        return undefined;
      }
      const [x, y, z] = stall.at;
      engine.markRune(rune, { map, x, y, z }, `Lot: ${stall.id}`);
      if (inPack)
        by.tellCliloc(1153657); // An item has been placed in your backpack.
      else by.tell('An item has been placed in your bankbox.');
      return undefined;
    }

    // ---- the brokers ----

    function brokerWindow(by: Being, broker: Being): void {
      const [mapText, id] = String(broker.data['stall'] ?? '').split(':');
      const map = Number(mapText);
      const found = brokerOf(map, id ?? '');
      if (!found) return;
      if (by.distanceTo(broker) > 4) return by.tellCliloc(500446);
      const { stall, record } = found;
      const kind = found.broker.kind;
      if (renter(by, record))
        return kind === 'commodity' ? commodityOwner(by, map, stall) : petOwner(by, map, stall);
      return kind === 'commodity' ? commodityShop(by, map, stall, 0) : petShop(by, map, stall);
    }

    /** The broker its renter is working with, while they lease the stall and it is of that kind. */
    const ownBroker = (
      by: Being,
      map: number,
      stall: Stall,
      kind: BrokerKind,
    ): { record: StallRecord; broker: Broker } | undefined => {
      const record = read(map, stall);
      return record.broker?.kind === kind && renter(by, record)
        ? { record, broker: record.broker }
        : undefined;
    };
    const headingOf = (record: StallRecord, broker: Broker): ShopHeading => ({
      ...(record.shopName !== undefined ? { shop: record.shopName } : {}),
      broker: broker.name,
    });
    const accountOf = (by: Being, record: StallRecord, broker: Broker): AccountView => ({
      ...headingOf(record, broker),
      balance: broker.balance,
      bank: bankBalance(by),
      fee: weeklyFee(broker),
    });
    /** A broker in debt deals in nothing until it is paid: true (and the game's words) if so. */
    const inDebt = (by: Being, broker: Broker): boolean => {
      if (broker.balance >= 0) return false;
      info(by, { title: 1150623, message: 1150615 });
      return true;
    };
    /** The shop's name and the gold moved, the same at either broker's owner menu: false for another press. */
    function accountPress(
      by: Being,
      map: number,
      stall: Stall,
      pressed: string,
      typed: (name: string) => string,
    ): boolean {
      if (pressed === 'name') {
        // Shop names are limited to 40 characters in length. ... The text you have entered is not valid.
        if (manage(by, map, stall.id, { name: typed('name') }) !== undefined)
          by.tellCliloc(1150775);
      } else if (pressed === 'withdraw') {
        const gold = whole(typed('withdraw'));
        if (gold > 0) say(by, stock(by, map, stall.id, { take: gold }));
      } else if (pressed === 'deposit') {
        const gold = whole(typed('deposit'));
        if (gold > 0) say(by, stock(by, map, stall.id, { deposit: gold }));
      } else return false;
      return true;
    }

    // ---- a commodity broker ----

    function commodityOwner(by: Being, map: number, stall: Stall): void {
      const found = ownBroker(by, map, stall, 'commodity');
      if (!found) return;
      commodityOwnerWindow(accountOf(by, found.record, found.broker)).showThen(by, (answer) => {
        const now = answer && ownBroker(by, map, stall, 'commodity');
        if (!answer || !now) return;
        const again = (): void => commodityOwner(by, map, stall);
        const pressed = answer.pressed;
        if (pressed === 'info') return info(by, { message: 1150637 }, again);
        if (accountPress(by, map, stall, pressed, answer.typed)) return again();
        if (inDebt(by, now.broker)) return;
        if (pressed === 'add') return adding(by, map, stall);
        if (pressed === 'view') return stockList(by, map, stall, -1, 0);
        prices(by, map, stall, -1, 0);
      });
    }

    /** Commodities aimed at, one after another, until the aiming is ended: then their prices, if any went in. */
    function adding(by: Being, map: number, stall: Stall): void {
      const found = ownBroker(by, map, stall, 'commodity');
      if (!found) return;
      let added = false;
      const take = addingWindow(headingOf(found.record, found.broker)).showThen(
        by,
        () => undefined,
      );
      const aim = (): void =>
        by.pickThen(
          (picked) => {
            if (!picked?.thing || !ownBroker(by, map, stall, 'commodity')) {
              take();
              if (!ownBroker(by, map, stall, 'commodity')) return;
              return added ? prices(by, map, stall, -1, 0) : commodityOwner(by, map, stall);
            }
            const no = stock(by, map, stall.id, { add: picked.thing });
            if (no === undefined) added = true;
            else say(by, no);
            aim();
          },
          undefined,
          { ground: false },
        );
      aim();
    }

    function prices(by: Being, map: number, stall: Stall, selected: number, page: number): void {
      const found = ownBroker(by, map, stall, 'commodity');
      if (!found) return;
      const goods = found.broker.commodities;
      pricesWindow({ goods, selected, page }).showThen(by, (answer) => {
        const now = answer && ownBroker(by, map, stall, 'commodity');
        if (!answer || !now) return;
        const pressed = answer.pressed;
        const at = pageOf(selected, page);
        if (pressed === 'main') return commodityOwner(by, map, stall);
        if (pressed === 'info')
          return info(by, { message: 1150644 }, () => prices(by, map, stall, selected, page));
        if (pressed === 'back') return prices(by, map, stall, -1, at - 1);
        if (pressed === 'forward') return prices(by, map, stall, -1, at + 1);
        if (typeof pressed === 'object') return prices(by, map, stall, pressed.edit, at);
        const entry = now.broker.commodities[selected];
        if (!entry || entry.graphic !== goods[selected]?.graphic) {
          by.tellCliloc(1150642); // You did not select a commodity.
          return prices(by, map, stall, -1, at);
        }
        // What is left empty, or is not a number, stays as it was.
        const next = {
          buyPrice: whole(answer.typed('buyPrice'), entry.buyPrice),
          buyLimit: whole(answer.typed('buyLimit'), entry.buyLimit),
          sellPrice: whole(answer.typed('sellPrice'), entry.sellPrice),
          sellLimit: whole(answer.typed('sellLimit'), entry.sellLimit),
        };
        const limit = (n: number): boolean => n >= 0 && n <= DEED_MOST;
        // You have entered an invalid numeric value. Negative values are not allowed. Trade quantities are limited to 60,000 per transaction.
        if (!limit(next.buyLimit) || !limit(next.sellLimit)) by.tellCliloc(1150776);
        else say(by, stock(by, map, stall.id, { prices: { entry: selected, ...next } }));
        prices(by, map, stall, selected, at);
      });
    }

    function stockList(by: Being, map: number, stall: Stall, selected: number, page: number): void {
      const found = ownBroker(by, map, stall, 'commodity');
      if (!found) return;
      const goods = found.broker.commodities;
      stockWindow({ goods, selected, page }).showThen(by, (answer) => {
        const now = answer && ownBroker(by, map, stall, 'commodity');
        if (!answer || !now) return;
        const pressed = answer.pressed;
        const at = pageOf(selected, page);
        const same = (i: number): boolean =>
          now.broker.commodities[i] !== undefined &&
          now.broker.commodities[i]!.graphic === goods[i]?.graphic &&
          now.broker.commodities[i]!.hue === goods[i]?.hue;
        if (pressed === 'main') return commodityOwner(by, map, stall);
        if (pressed === 'back') return stockList(by, map, stall, -1, at - 1);
        if (pressed === 'forward') return stockList(by, map, stall, -1, at + 1);
        if (typeof pressed === 'object') {
          if ('select' in pressed) return stockList(by, map, stall, pressed.select, at);
          const i = 'up' in pressed ? pressed.up : pressed.down;
          if (same(i))
            stock(by, map, stall.id, { move: { entry: i, by: 'up' in pressed ? -1 : 1 } });
          return stockList(by, map, stall, selected, page);
        }
        if (!same(selected)) {
          by.tellCliloc(1150642); // You did not select a commodity.
          return stockList(by, map, stall, -1, at);
        }
        if (pressed === 'withdraw') {
          const count = whole(answer.typed('amount'));
          const entry = now.broker.commodities[selected]!;
          // You have entered an invalid value, or a non-numeric value. Please try again.
          if (count <= 0 || count > entry.stock) by.tellCliloc(1150215);
          else say(by, stock(by, map, stall.id, { withdraw: { entry: selected, amount: count } }));
          return stockList(by, map, stall, selected, page);
        }
        const entry = now.broker.commodities[selected]!;
        removeEntryWindow().showThen(by, (sure) => {
          const then = sure && ownBroker(by, map, stall, 'commodity');
          if (!sure || !then || !sure.on('break')) return stockList(by, map, stall, selected, page);
          const i = then.broker.commodities.indexOf(
            then.broker.commodities.find(
              (one) =>
                one.graphic === entry.graphic && one.hue === entry.hue && one.kind === entry.kind,
            )!,
          );
          if (i >= 0) say(by, stock(by, map, stall.id, { remove: i }));
          stockList(by, map, stall, -1, at);
        });
      });
    }

    /** A customer at a commodity broker: what it trades, a trade picked, and why one cannot be made (`notice`). */
    function commodityShop(
      by: Being,
      map: number,
      stall: Stall,
      page: number,
      notice?: number,
    ): void {
      const found = brokerOf(map, stall.id);
      if (!found || found.broker.kind !== 'commodity') return;
      const { record, broker } = found;
      // What the window showed, so that a trade is only of what the customer saw.
      const shown = broker.commodities.map((one) => ({ ...one }));
      const goods: TradeRow[] = shown.map((one) => {
        const forSale = Math.max(0, one.stock - one.sellLimit);
        const wanted = Math.max(0, one.buyLimit - one.stock);
        return {
          label: one.label,
          sellPrice: one.sellPrice,
          buyPrice: one.buyPrice,
          ...(one.sellPrice > 0 ? { forSale } : {}),
          ...(one.buyPrice > 0 ? { wanted } : {}),
          canBuy: one.sellPrice > 0 && forSale > 0,
          canSell: one.buyPrice > 0 && wanted > 0 && one.buyPrice <= broker.balance,
        };
      });
      customerWindow({
        ...headingOf(record, broker),
        goods,
        page,
        ...(notice !== undefined ? { notice } : {}),
      }).showThen(by, (answer) => {
        if (!answer) return;
        const pressed = answer.pressed;
        const again = (why?: number): void => commodityShop(by, map, stall, page, why);
        if (pressed === 'main') return again();
        if (pressed === 'info') return again(1150654);
        if (pressed === 'back') return commodityShop(by, map, stall, page - 1);
        if (pressed === 'forward') return commodityShop(by, map, stall, page + 1);
        const pick = answer.choice<TradePick>('pick');
        if (!pick) return again(1150642); // You did not select a commodity.
        const buy = 'buy' in pick;
        const i = buy ? pick.buy : pick.sell;
        const one = shown[i];
        const row = goods[i];
        const now = brokerOf(map, stall.id)?.broker.commodities.find(
          (entry) =>
            one &&
            entry.graphic === one.graphic &&
            entry.hue === one.hue &&
            entry.kind === one.kind,
        );
        if (!one || !row || !now) return again(1150244); // Transaction no longer available
        const count = whole(answer.typed('amount'));
        if (count <= 0) return again(1150215);
        const price = buy ? one.sellPrice : one.buyPrice;
        // You do not have the funds needed to make this trade available in your bank box. ...
        if (buy && bankBalance(by) < price * count) return again(1150252);
        // You do not have the requested amount of that commodity (either in item or deed form) in your backpack to trade. ...
        if (!buy && holdings(by, now).total < count) return again(1150667);
        if (count > ((buy ? row.forSale : row.wanted) ?? 0)) return again(1150215);
        tradeWindow({
          ...headingOf(record, broker),
          buy,
          label: one.label,
          amount: count,
          total: price * count,
        }).showThen(by, (sure) => {
          if (!sure) return;
          if (sure.pressed === 'main') return commodityShop(by, map, stall, page);
          const confirmed: TradeConfirmed = {
            graphic: one.graphic,
            hue: one.hue,
            ...(one.kind !== undefined ? { kind: one.kind } : {}),
            price,
          };
          const no = trade(by, map, stall.id, i, buy ? 'buy' : 'sell', count, confirmed);
          if (typeof no === 'number') return commodityShop(by, map, stall, page, no);
          say(by, no);
        });
      });
    }

    // ---- an animal broker ----

    function petOwner(by: Being, map: number, stall: Stall): void {
      const found = ownBroker(by, map, stall, 'animal');
      if (!found) return;
      petOwnerWindow(accountOf(by, found.record, found.broker)).showThen(by, (answer) => {
        const now = answer && ownBroker(by, map, stall, 'animal');
        if (!answer || !now) return;
        const again = (): void => petOwner(by, map, stall);
        const pressed = answer.pressed;
        if (pressed === 'info') return info(by, { title: 1150311, message: 1150614 }, again);
        if (accountPress(by, map, stall, pressed, answer.typed)) return again();
        if (pressed === 'add') {
          // You currently have no pets in your stables that can be traded via an animal broker.
          if ((pets()?.stalled(by).length ?? 0) === 0) {
            by.tellCliloc(1150335);
            return again();
          }
          return addPet(by, map, stall, -1);
        }
        if (now.broker.animals.length === 0) {
          by.tellCliloc(1150336); // The animal broker has no pets in its inventory.
          return again();
        }
        if (inDebt(by, now.broker)) return;
        if (pressed === 'take') return takePet(by, map, stall, -1);
        petPrices(by, map, stall, -1);
      });
    }
    const petRows = (broker: Broker): PetRow[] =>
      broker.animals.map((one) => ({ name: one.name, type: one.kind, price: one.price }));

    function addPet(by: Being, map: number, stall: Stall, selected: number): void {
      const stalled = pets()?.stalled(by) ?? [];
      addPetWindow({
        pets: stalled.map((one) => ({ name: one.name, type: '' })),
        selected,
      }).showThen(by, (answer) => {
        const now = answer && ownBroker(by, map, stall, 'animal');
        if (!answer || !now) return;
        const pressed = answer.pressed;
        if (pressed === 'main') return petOwner(by, map, stall);
        if (typeof pressed === 'object') return addPet(by, map, stall, pressed.pick);
        const pet = stalled[selected];
        if (!pet) {
          by.tellCliloc(1150341); // You did not select a pet.
          return addPet(by, map, stall, -1);
        }
        if (inDebt(by, now.broker)) return;
        const price = whole(answer.typed('price'));
        if (price <= 0) {
          by.tellCliloc(1150343); // You have entered an invalid price.
          return addPet(by, map, stall, selected);
        }
        const no = stock(by, map, stall.id, { pet: { id: pet.id, price } });
        if (no !== undefined) {
          say(by, no);
          return addPet(by, map, stall, -1);
        }
        petPrices(by, map, stall, -1);
      });
    }

    function takePet(by: Being, map: number, stall: Stall, selected: number): void {
      const found = ownBroker(by, map, stall, 'animal');
      if (!found) return;
      const shown = found.broker.animals.map((one) => one.id);
      takePetWindow({ pets: petRows(found.broker), selected }).showThen(by, (answer) => {
        const now = answer && ownBroker(by, map, stall, 'animal');
        if (!answer || !now) return;
        const pressed = answer.pressed;
        if (pressed === 'main') return petOwner(by, map, stall);
        if (typeof pressed === 'object') return takePet(by, map, stall, pressed.pick);
        const at = now.broker.animals.findIndex((one) => one.id === shown[selected]);
        if (selected < 0) {
          by.tellCliloc(1150341); // You did not select a pet.
          return takePet(by, map, stall, -1);
        }
        const no = at < 0 ? 1150634 : stock(by, map, stall.id, { petBack: at });
        if (no !== undefined) {
          say(by, no);
          return takePet(by, map, stall, -1);
        }
        petOwner(by, map, stall);
      });
    }

    function petPrices(by: Being, map: number, stall: Stall, selected: number): void {
      const found = ownBroker(by, map, stall, 'animal');
      if (!found) return;
      const shown = found.broker.animals.map((one) => one.id);
      petPricesWindow({ pets: petRows(found.broker), selected }).showThen(by, (answer) => {
        const now = answer && ownBroker(by, map, stall, 'animal');
        if (!answer || !now) return;
        const pressed = answer.pressed;
        if (pressed === 'main') return petOwner(by, map, stall);
        if (typeof pressed === 'object') return petPrices(by, map, stall, pressed.pick);
        const at = now.broker.animals.findIndex((one) => one.id === shown[selected]);
        if (at < 0)
          by.tellCliloc(1150341); // You did not select a pet.
        else {
          const price = whole(answer.typed('price'));
          if (price <= 0)
            by.tellCliloc(1150343); // You have entered an invalid price.
          else say(by, stock(by, map, stall.id, { petPrice: { entry: at, price } }));
        }
        petPrices(by, map, stall, -1);
      });
    }

    /** A customer at an animal broker: its pets, each to look over, see in the pen, or buy. */
    function petShop(by: Being, map: number, stall: Stall): void {
      const found = brokerOf(map, stall.id);
      if (!found || found.broker.kind !== 'animal') return;
      const shown = found.broker.animals.map((one) => ({ ...one }));
      petShopWindow({
        ...headingOf(found.record, found.broker),
        pets: petRows(found.broker),
      }).showThen(by, (answer) => {
        if (!answer) return;
        const pressed = answer.pressed;
        if (pressed === 'main') return petShop(by, map, stall);
        const i = 'lore' in pressed ? pressed.lore : 'view' in pressed ? pressed.view : pressed.buy;
        const pet = shown[i];
        const still =
          pet && brokerOf(map, stall.id)?.broker.animals.some((one) => one.id === pet.id);
        if ('buy' in pressed) {
          if (pet && still) return buyPet(by, map, stall, pet);
          return petShop(by, map, stall);
        }
        if (!pet || !still)
          by.tellCliloc(1150368); // The selected animal is not available.
        else if ('lore' in pressed) {
          if (!lore(by, map, stall, pet.id)) by.tellCliloc(1150368);
        } else if (view(map, stall, pet.id))
          // The ~1_TYPE~ named "~2_NAME~" is now in the animal broker's pen for inspection.
          by.tellCliloc(1150369, undefined, { args: `${pet.kind}\t${pet.name}` });
        else by.tellCliloc(1150368);
        petShop(by, map, stall);
      });
    }

    function buyPet(by: Being, map: number, stall: Stall, pet: AnimalEntry): void {
      const found = brokerOf(map, stall.id);
      if (!found) return;
      const heading = headingOf(found.record, found.broker);
      buyPetWindow({ ...heading, name: pet.name, type: pet.kind, price: pet.price }).showThen(
        by,
        (answer) => {
          if (!answer) return;
          if (answer.pressed === 'main') return petShop(by, map, stall);
          const index =
            brokerOf(map, stall.id)?.broker.animals.findIndex((one) => one.id === pet.id) ?? -1;
          const no = buyAnimal(by, map, stall.id, index, { id: pet.id, price: pet.price });
          if (typeof no === 'number')
            return petRefusedWindow({ ...heading, cliloc: no }).showThen(by, (back) => {
              if (back) petShop(by, map, stall);
            });
          say(by, no);
        },
      );
    }

    /** Where a broker's pen is: by the broker, or the stall's corner where it is not standing. */
    const penOf = (map: number, stall: Stall): Spot => {
      const broker = shard.creature(store.get<number>(`broker:${map}:${stall.id}`), BROKER_KINDS);
      if (broker && !broker.gone) return { map, x: broker.x, y: broker.y, z: broker.z };
      const [x, y, z] = stall.at;
      return { map, x: x + 1, y: y + 1, z };
    };

    /** The animal's lore, as Animal Lore shows it in the era: the pet brought out a moment to be looked over. */
    function lore(by: Being, map: number, stall: Stall, id: number): boolean {
      const training = use<PetTraining>('pet-training');
      const show =
        use<{ lore(by: Being, animal: Being): void }>('animal-lore')?.lore ??
        (training?.on
          ? (who: Being, animal: Being) => training.lore(who, animal as Creature)
          : undefined);
      if (!show) return false;
      // One already out in the pen is looked over where it stands.
      const seen = store.get<Viewing>(`viewing:${id}`);
      const there = seen ? shard.creature(seen.serial) : undefined;
      if (there && !there.gone) {
        show(by, there);
        return true;
      }
      const pet = pets()?.uncoop(id, penOf(map, stall));
      if (!pet) return false;
      show(by, pet);
      pets()!.coop(pet, { serial: pet.masterSerial ?? 0 } as unknown as Being);
      return true;
    }

    /** A pet out in a broker's pen to be seen, until its time is up. */
    interface Viewing {
      map: number;
      stall: string;
      serial: number;
      owner: number;
      until: number;
    }
    function view(map: number, stall: Stall, id: number): boolean {
      // One out in the pen already is not to be had twice; one whose seeing was cut short is taken in first.
      const seen = store.get<Viewing>(`viewing:${id}`);
      const out = seen ? shard.creature(seen.serial) : undefined;
      if (out && !out.gone) return false;
      endView(id);
      const pet = pets()?.uncoop(id, penOf(map, stall));
      if (!pet) return false;
      pet.setFrozen(true);
      pet.data['bazaarView'] = true;
      const until = Date.now() + VIEW_MS;
      store.set(`viewing:${id}`, {
        map,
        stall: stall.id,
        serial: pet.serial,
        owner: pet.masterSerial ?? 0,
        until,
      } satisfies Viewing);
      after(VIEW_MS / 1000, () => {
        if (store.get<Viewing>(`viewing:${id}`)?.until === until) endView(id);
      });
      return true;
    }
    /** A pet seen in the pen goes back into the broker's keeping; one gone from it, or given away by its owner, is the broker's no longer. */
    function endView(id: number | undefined): void {
      // Without the pets (not yet started, as the shard comes up) it waits: it is ended once they are.
      if (id === undefined || !pets()) return;
      const seen = store.get<Viewing>(`viewing:${id}`);
      if (!seen) return;
      store.delete(`viewing:${id}`);
      let pet = shard.creature(seen.serial);
      const found = brokerOf(seen.map, seen.stall);
      const at = found ? found.broker.animals.findIndex((one) => one.id === id) : -1;
      // Its owner gone from the game meanwhile, it was stabled for them: it comes back from the stables.
      const owner = { serial: seen.owner } as unknown as Being;
      if (
        (!pet || pet.gone) &&
        at >= 0 &&
        pets()
          ?.stalled(owner)
          .some((one) => one.id === id)
      ) {
        const stall = stallNamed(seen.stall);
        pet = stall ? pets()?.claim(id, penOf(seen.map, stall)) : undefined;
      }
      if (pet && !pet.gone) {
        pet.setFrozen(false);
        delete pet.data['bazaarView'];
      }
      if (!pet || pet.gone || pet.masterSerial !== seen.owner || at < 0) {
        if (found && at >= 0) {
          found.broker.animals.splice(at, 1);
          write(seen.map, found.stall, { ...found.record, broker: found.broker });
        }
        return;
      }
      const kept = pets()?.coop(pet, owner);
      if (found && kept !== undefined && kept !== id) {
        found.broker.animals[at]!.id = kept;
        write(seen.map, found.stall, { ...found.record, broker: found.broker });
      }
    }
    // What is in a broker's pen cannot be hurt.
    forbid('harm', (_by, target) => (target.data['bazaarView'] === true ? true : undefined));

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

    // A style seen in a stall, and a pet seen in a pen, are timed: not kept through a restart. A pet stabled
    // meanwhile (its owner not in the game) comes back from the stables, once the pets are about.
    const viewed = (): number[] =>
      store
        .keys()
        .flatMap((key) =>
          key.startsWith('viewing:') ? [Number(key.slice('viewing:'.length))] : [],
        );
    for (const id of viewed()) endView(id);
    after(1, () => {
      for (const id of viewed()) endView(id);
    });
    for (const key of store.keys()) {
      if (key.startsWith('preview:')) {
        const shown = store.get<Preview>(key);
        for (const serial of shown?.pieces ?? []) shard.thing(serial)?.remove();
        store.delete(key);
      }
    }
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
      thingMenu,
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
    reach: 3,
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
