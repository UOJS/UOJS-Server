import { untilScriptsRead, type Being, type Engine } from '@uojs/server/scripting';
import type { ThemeRef } from '../_ui/index.ts';

/**
 * Currencies, unlocks and shops: what a game mode pays its players in, what
 * it holds back until it is earned or bought, and where it is spent. A
 * script names a currency (`declareCurrency`: arena tokens, event tickets,
 * soul shards), a set of unlocks (`declareUnlocks`: what opens as a player
 * earns it, buys it, or is given it by staff, each perhaps needing others
 * first), and a shop (`declareShop`: wares for a currency, each an item, an
 * unlock, a rank of an upgrade, or something of the script's own). The
 * `currencies` system (currencies/index.ts) keeps them: each balance with
 * the last changes to it and why, what has been bought and given, and the
 * shop's window; and staff see and change them on the panel, in the API and
 * in the game ("[currency").
 *
 * The game's own scripts import this as `../currencies/_api.ts`; a shard's
 * own as `@uojs/server/currencies`.
 */

/** Whose a balance (or an unlock) is: the account's, shared by its characters; each character's; or the account's, and the character's own where it has none. */
export type Scope = 'account' | 'character' | 'account-else-character';

/**
 * Whose something is, as it is kept: an account by its name, or a character
 * by its serial (with the account it is on, where it is asked of a
 * character), and the character themselves while they are in the game.
 */
export interface Holder {
  account?: string;
  serial?: number;
  being?: Being;
}

/** Whom something is asked of: someone, a character by serial, or an account by its name. */
export type Who = Being | number | string;

/** Where a currency is kept, where it is not the system's own store: so that a system may keep its saved shape. */
export interface CurrencyStore {
  /** What a holder has: nothing, as none. */
  read(holder: Holder): number | undefined;
  write(holder: Holder, value: number): void;
  /** Every holder with any, for the panel's list of who has most: only those changed through here if not said. */
  holders?(): Holder[];
}

export interface Currency {
  /** Its name, as scripts, staff and the API know it: "arena tokens". */
  name: string;
  /** What players are told it is, if not its name: "Arena Tokens". */
  title?: string;
  scope: Scope;
  /** The most one may hold: what is earned past it is lost. None if not said. */
  most?: number;
  /** The smallest part of it: 1, whole, if not said; 0.01 for hundredths. */
  step?: number;
  /** How many of its last changes are kept for each holder: 50 if not said. */
  history?: number;
  /** Kept elsewhere than the system's own store. */
  store?: CurrencyStore;
  /** Its picture, in the shop's window and on the panel. */
  graphic?: number;
  hue?: number;
  /** The file it is declared in. */
  file?: string;
}

/** One change to a balance: when (the world's clock, seconds), by how much, from what to what, why, and by which of staff. */
export interface Change {
  at: number;
  change: number;
  was: number;
  now: number;
  why: string;
  by?: string;
}

export interface UnlockEntry {
  /** Its key in its set: "veteran". */
  key: string;
  name: string;
  /** What it is listed under, in a window and on the panel. */
  group?: string;
  /** What it takes, in words for the window and the panel: "Win ten bouts." */
  needs?: string;
  /** The keys in the same set that must be open before it opens or may be bought. */
  requires?: readonly string[];
  /** What it may be bought for. */
  price?: { currency: string; amount: number };
  /** Whether it has been earned (as long as what it requires is open, it is then open). */
  earned?(holder: Holder): boolean;
  /** How far towards earning it: so many done of so many. */
  progress?(holder: Holder): readonly [done: number, of: number];
  graphic?: number;
  hue?: number;
}

export interface UnlockSet {
  name: string;
  title?: string;
  scope: Scope;
  entries: readonly UnlockEntry[];
  /** Everything open, whatever is earned or bought: a setting for a shard that would have it so, or for trying it out. */
  allOpen?(holder: Holder): boolean;
  /** Where the keys bought or given are kept, where it is not the system's own store: so that a mode keeps its saved shape. */
  store?: UnlockStore;
  file?: string;
}

/** Where a set's keys bought or given are kept, for each holder. */
export interface UnlockStore {
  read(holder: Holder): readonly string[] | undefined;
  write(holder: Holder, keys: string[]): void;
}

/** What a holder has bought of a shop, by ware: how many times (the rank, for a rank), and what was spent on it in all. */
export type Purchases = Record<string, { count: number; spent: number }>;

/** Where what a shop's holders have bought is kept, where it is not the system's own store. */
export interface ShopStore {
  read(holder: Holder): Purchases | undefined;
  write(holder: Holder, purchases: Purchases): void;
}

/** How a ware came to be had: bought (`free` where nothing was taken for it), and by which of staff if by staff. */
export interface Bought {
  free: boolean;
  by?: string;
}

/** How an unlock came to be open: all are, it was given (bought, or by staff), or it was earned. */
export type OpenHow = 'all' | 'granted' | 'earned';

/** An unlock as it stands for a holder. */
export interface UnlockStanding {
  key: string;
  name: string;
  group?: string;
  needs?: string;
  requires: readonly string[];
  price?: { currency: string; amount: number };
  open: boolean;
  how?: OpenHow;
  /** Whether everything it requires is open. */
  ready: boolean;
  progress?: readonly [done: number, of: number];
  graphic?: number;
  hue?: number;
}

/** What a ware gives. */
export type Gives =
  /** A thing into the pack, else the bank box, else at their feet. */
  | { item: string | number; amount?: number; hue?: number; name?: string }
  /** An unlock of a set, opened. */
  | { unlock: readonly [set: string, key: string] }
  /** A rank of an upgrade, bought again and again up to `most`, each rank dearer (`cost` of the rank had: the price times the rank to come if not said). */
  | { rank: { most: number; cost?(rank: number): number } }
  /** The script's own: why not, or nothing once it is done. */
  | { run(who: Being): string | undefined };

export interface Ware {
  /** Its key in its shop. */
  key: string;
  name: string;
  /** The window's tab it is under: "Wares" if not said. */
  group?: string;
  /** Its picture: an item's own for an item, a scroll if not said. */
  graphic?: number;
  hue?: number;
  price: number;
  gives: Gives;
  /** Bought once, and then owned. */
  once?: boolean;
  /** Unlocks that must be open first, as "set:key". */
  requires?: readonly string[];
  /** Whether it may be bought now: false, or words saying why not, if it may not. */
  when?(holder: Holder): boolean | string | undefined;
  /** A line more about it, under its name. */
  describe?: string;
}

export interface Shop {
  name: string;
  /** What its window is headed. */
  title: string;
  /** The currency its wares are bought with. */
  currency: string;
  wares: readonly Ware[];
  /** Asked before buying: true for every ware, or a price at which to ask. */
  confirm?: boolean | number;
  /** Whether what was spent on its ranks may be had back (on the panel, by staff, or the script's `refund`). */
  refunds?: boolean;
  /** How near (tiles) one must stay to what the shop was opened from: 12 if not said. */
  near?: number;
  /** The look of its window. */
  theme?: ThemeRef;
  /** Where what was bought is kept, where it is not the system's own store. */
  store?: ShopStore;
  /** A ware was bought, however (its window, a script, staff on the panel): for a mode's own events and records. */
  onBought?(holder: Holder, ware: Ware, cost: number, how: Bought): void;
  /** What was spent on wares was given back, those wares no longer had. */
  onRefunded?(holder: Holder, wares: readonly Ware[], amount: number, by?: string): void;
  file?: string;
}

/** Why a ware cannot be bought, or that it can. */
export type WareState = 'buy' | 'owned' | 'most' | 'locked' | 'short';

/** A ware as it stands for a holder. */
export interface WareStanding {
  key: string;
  name: string;
  group: string;
  graphic: number;
  hue?: number;
  describe?: string;
  /** What it costs now (the next rank's, for a rank). */
  cost: number;
  state: WareState;
  /** Why it is locked. */
  reason?: string;
  /** For a rank: the rank had, and the most. */
  rank?: readonly [had: number, most: number];
  /** How many times it has been bought, and what was spent on it in all (what a refund gives back). */
  count: number;
  spent: number;
}

/** What the `currencies` system offers, as `engine.service<Currencies>('currencies')`. */
export interface Currencies {
  /** Every currency named. */
  currencies(): Currency[];
  /** What someone has. */
  balance(name: string, who: Who): number;
  /** Adds to what someone has (or takes, below nothing): no more than the most, no less than none. What changed, or why not. */
  add(name: string, who: Who, amount: number, why: string, by?: string): Change | { error: string };
  /** Takes what something costs, all or nothing: why not, if they have too little. */
  spend(name: string, who: Who, amount: number, why: string): string | undefined;
  /** Sets what someone has: what changed, or why not (below none, past the most). */
  set(name: string, who: Who, value: number, why: string, by?: string): Change | { error: string };
  /** The last changes to what someone has, the latest last. */
  history(name: string, who: Who): Change[];
  /** Who has most, the most first (all if not said how many). */
  holders(name: string, most?: number): { holder: Holder; name: string; value: number }[];
  /** Whose it is: the holder something is kept for, or why there is none (an account asked of one with none). */
  holderOf(scope: Scope, who: Who): Holder | { error: string };

  /** Every set of unlocks named. */
  sets(): UnlockSet[];
  isOpen(set: string, key: string, who: Who): boolean;
  /** The keys open. */
  openOf(set: string, who: Who): string[];
  /** Each of a set's unlocks as it stands for someone. */
  standing(set: string, who: Who): UnlockStanding[];
  /** Buys one: why not, or nothing once it is open. */
  buy(set: string, key: string, who: Who): string | undefined;
  /**
   * Opens one, whatever it needs: why not (no such, or given already), or
   * nothing. Said as granted by staff, or (`how: 'bought'`) as bought: for
   * one paid for elsewhere, or moved from a mode's older saves.
   */
  grant(
    set: string,
    key: string,
    who: Who,
    by: string,
    options?: { how?: 'bought' | 'granted' },
  ): string | undefined;
  /** Takes one given back: why not (not given), or nothing. What is earned stays open. */
  revoke(set: string, key: string, who: Who, by: string): string | undefined;
  /**
   * What has opened since this was last asked of them, kept for each holder:
   * for "You have unlocked …" after a run. Asked the first time, nothing: what
   * is open then is taken as it stands, so a mode asks once as a run or a
   * bout begins, and again as it ends.
   */
  newlyOpen(set: string, who: Who): UnlockStanding[];

  /** Every shop named. */
  shops(): Shop[];
  /** Opens a shop's window to them, kept near what it was opened from, if said. Why not, if it cannot be. */
  showShop(
    name: string,
    who: Being,
    options?: { near?: Being | { serial: number } },
  ): string | undefined;
  /** Each ware as it stands for someone. */
  wares(shop: string, who: Who): WareStanding[];
  /**
   * Buys a ware: why not, or nothing once it is bought and given. With
   * `free`, nothing is taken for it (staff's gift, a mode's own reward), and
   * `by` says which of staff. Of one away from the game (a serial, an
   * account), only what needs nobody in the world: a rank, an unlock.
   */
  buyWare(
    shop: string,
    ware: string,
    who: Who,
    options?: { free?: boolean; by?: string },
  ): string | undefined;
  /** The rank someone has of a rank ware: how many times it was bought. */
  rank(shop: string, ware: string, who: Who): number;
  /** What someone has spent on a ware in all (what a refund would give back). */
  spent(shop: string, ware: string, who: Who): number;
  /**
   * Says how many times a ware has been bought (the rank, for a rank), with
   * nothing taken or given: for staff, and for a mode moving its older saves.
   * `spent` is what was paid for it; if not said, what was paid for the ranks
   * kept (nothing for those added). Why not, or nothing.
   */
  setRank(
    shop: string,
    ware: string,
    who: Who,
    count: number,
    options?: { spent?: number; by?: string },
  ): string | undefined;
  /** Gives back what was spent on a rank ware, or on every one bought (`ware` not said), the ranks gone: what was given back, or why not. */
  refund(shop: string, ware: string | undefined, who: Who, by?: string): number | { error: string };
}

/**
 * What scripts have declared, by name, with the reading of the scripts each
 * was declared in. A shard's own file is read afresh at each reading (as
 * `?v=` and the reading's number in its `import.meta.url`), and declares
 * again; but where the file is not read again (a reading that finds it
 * already read, as a second server in one process does), its declarations
 * are those it made the first time, which may not be the last made. So each
 * reading's are kept, and the one asked for is the reading's in force: what
 * a declaration's functions reach (a module's variables, set as its system
 * starts) is then of the same reading as the system running. Declarations of
 * the game's own files and of a test (no reading in their address) hold in
 * every reading. One declared in a system's start is taken back as the
 * scripts are read again, so that a system switched off leaves none behind.
 */
class Declared<T extends { name: string }> {
  private readonly byName = new Map<
    string,
    { one: T; reading: number | undefined; order: number }[]
  >();
  private order = 0;

  declare(one: T): T {
    const key = one.name.toLowerCase();
    const reading = readingOfCaller();
    const entry = { one, reading, order: ++this.order };
    const had = (this.byName.get(key) ?? []).filter((other) => other.reading !== reading);
    // A few readings back are enough: a server in a test may begin again at an early one.
    this.byName.set(key, [...had, entry].slice(-8));
    version++;
    untilScriptsRead(() => {
      const now = this.byName.get(key);
      if (!now?.includes(entry)) return;
      const left = now.filter((other) => other !== entry);
      if (left.length === 0) this.byName.delete(key);
      else this.byName.set(key, left);
      version++;
    });
    return one;
  }

  /** The one in force in a reading: that reading's own, else one of no reading; the last declared if no reading is said. */
  named(name: string, reading?: number): T | undefined {
    const all = this.byName.get(name.toLowerCase()) ?? [];
    let best: (typeof all)[number] | undefined;
    for (const one of all) {
      if (reading !== undefined && one.reading !== reading && one.reading !== undefined) continue;
      const mine = reading !== undefined && one.reading === reading;
      const bestMine = reading !== undefined && best?.reading === reading;
      if (!best || (mine && !bestMine) || (mine === bestMine && one.order > best.order)) best = one;
    }
    return best?.one;
  }

  all(reading?: number): T[] {
    return [...this.byName.keys()].flatMap((key) => {
      const one = this.named(key, reading);
      return one ? [one] : [];
    });
  }
}

/** The reading of the scripts the file declaring something was read in, from where it was called: none for the game's own and a test's. */
function readingOfCaller(): number | undefined {
  for (const line of (new Error().stack ?? '').split('\n').slice(1)) {
    const url = /(file:\/\/[^\s()]+?)(?::\d+){1,2}\)?\s*$/.exec(line.trim())?.[1];
    // Past this file, and past the games library's blocks that declare for a game: the game's own file says the reading.
    if (!url || /\/currencies\/_api\.ts(\?|$)/.test(url) || /\/games\/_[^/]+\.ts(\?|$)/.test(url))
      continue;
    const said = new URL(url).searchParams.get('v');
    return said === null || !/^\d+$/.test(said) ? undefined : Number(said);
  }
  return undefined;
}

let version = 0;
const currencyList = new Declared<Currency>();
const setList = new Declared<UnlockSet>();
const shopList = new Declared<Shop>();

/**
 * Names a currency. A name given again replaces it (the scripts read
 * again). Declare at a file's top, or in a system's start: either holds
 * after the scripts are read again.
 */
export const declareCurrency = (currency: Currency): Currency => currencyList.declare(currency);
/** Names a set of unlocks. */
export const declareUnlocks = (set: UnlockSet): UnlockSet => setList.declare(set);
/** Names a shop. */
export const declareShop = (shop: Shop): Shop => shopList.declare(shop);

/** Each by its name, as the reading said has it (`engine.reading`); the last declared if none is said. */
export const currencyNamed = (name: string, reading?: number): Currency | undefined =>
  currencyList.named(name, reading);
export const unlocksNamed = (name: string, reading?: number): UnlockSet | undefined =>
  setList.named(name, reading);
export const shopNamed = (name: string, reading?: number): Shop | undefined =>
  shopList.named(name, reading);
export const allCurrencies = (reading?: number): Currency[] => currencyList.all(reading);
export const unlockSets = (reading?: number): UnlockSet[] => setList.all(reading);
export const shopsList = (reading?: number): Shop[] => shopList.all(reading);
/** How many times any has been named: the panel asks again when it changes. */
export const currenciesVersion = (): number => version;

/** What a currency is called to players. */
export const titleOf = (currency: Currency): string => currency.title ?? currency.name;

/** What a rank ware's next rank costs, from the rank had. */
export function rankCost(ware: Ware, had: number): number {
  const gives = ware.gives;
  if (!('rank' in gives)) return ware.price;
  return gives.rank.cost ? gives.rank.cost(had) : ware.price * (had + 1);
}

/** The `currencies` system's service, from any engine. */
export const currenciesOf = (engine: Engine): Currencies | undefined =>
  engine.service<Currencies>('currencies');
