import type { Being, Shard, Thing } from '@uojs/server/scripting';
import {
  currenciesOf,
  declareCurrency,
  declareShop,
  declareUnlocks,
  rankCost,
  type Bought,
  type Currencies,
  type Holder,
  type Purchases,
  type UnlockEntry,
  type Ware,
} from '../currencies/_api.ts';
import type { Game, GameHolder, GameRun } from './_api.ts';

/**
 * Progression: what a game pays its players in, what they spend it on at its
 * gate, and what it holds back until it is bought or given. A game names its
 * currency (soul shards, renown), a shop of its gate (upgrades bought a rank
 * at a time, each rank dearer; wares bought for looks or for use as often as
 * one likes; rewards taken for nothing, once, when their goal is met), and a
 * set of unlocks (defences opened with renown). All three are the shard's own
 * currencies, unlocks and shops (`../currencies/_api.ts`), so staff see and
 * change them on the panel's Currencies page with every change kept and why;
 * what this adds is what every game wrote for itself on top of them: kept in
 * each account's record of the game (`g.kept`) rather than in the
 * currencies' own store, the checks said to the player in the game's words,
 * and the game's own events of what was bought.
 *
 * Each is kept in the account's record in the library's shape:
 *
 *   { points: 120,                       // the balance (`currency.field`)
 *     ranks: { vigour: 2 },             // the rank of each upgrade
 *     spent: { vigour: 300 },           // what each upgrade cost, given back by a refund
 *     wares: { cloak: { count, spent } },
 *     taken: { banner: <serial> },      // rewards taken, by the serial of the thing made
 *     unlocked: ['ballista'] }          // unlocks bought, or given by staff
 *
 * Every field's name may be changed, and a game that kept another shape
 * before keeps it, through `store`: what it reads and writes is turned to and
 * from the shop's `Purchases`, and nothing an older shard holds is moved.
 * `spentKept: false` works out what was spent from each rank's cost instead of
 * keeping it (a game whose ranks are never given back).
 *
 * The balance is read straight from the record, so a game reads it whether
 * the shard's currencies are running or not; it is changed through them, so
 * that each change is kept, and written straight to the record where they
 * are not running (or will not take the change). What is bought is bought
 * only through them.
 *
 * The declarations are made as `progression` is called: in the system's
 * start, so that what they read and write through is always this reading's
 * (made again at each reading, each takes the place of the last).
 */

/** An upgrade of the gate's shop: bought a rank at a time, each rank dearer. */
export interface ProgressionUpgrade {
  key: string;
  name: string;
  /** What it does, in a line. */
  about: string;
  graphic?: number;
  hue?: number;
  /** The shop window's tab: "Upgrades" if not said. */
  group?: string;
  /** What the first rank costs: each after it the first's price times the rank to come, unless `costs` says. */
  price: number;
  /** The highest rank: 1 if not said, or as many as `costs` has. */
  most?: number;
  /** What each rank costs, in turn: the highest rank is as many as there are. */
  costs?: readonly number[];
}

/** A ware of the gate's shop: bought as often as one likes, for looks or for use. */
export interface ProgressionWare {
  key: string;
  name: string;
  /** A line under its name. */
  describe?: string;
  graphic?: number;
  hue?: number;
  /** The shop window's tab: "Wares" if not said. */
  group?: string;
  price: number;
  /** A thing made for them (`g.make`), into the pack or at their feet. */
  kind?: string;
  /** Or the game's own: why not (the price given back), or nothing once given. */
  give?(who: Being): string | undefined;
}

/** A reward of the gate's shop: taken for nothing, once, when its goal is met. */
export interface ProgressionReward {
  key: string;
  name: string;
  /** What it takes, in words: "Survive until dawn." */
  needs: string;
  graphic?: number;
  hue?: number;
  /** The shop window's tab: "Rewards" if not said. */
  group?: string;
  /** Whether an account has met its goal. */
  met(owner: string): boolean;
  /** A thing made for them (`g.make`), with `feat` written on it: kept by its serial, and brought back if taken again. */
  kind?: string;
  /** What it was earned for, written on it: its name if not said. */
  feat?: string;
  /** Or the game's own: why not, the thing made (kept by its serial), or nothing. */
  give?(who: Being): string | Thing | undefined;
  /** Taken again after the first time: what is said of it (the game's own bringing back). */
  again?(who: Being): string;
}

/** Where what an account has bought of the shop is kept, where the game keeps an older shape. */
export interface PurchasesStore {
  read(owner: string): Purchases | undefined;
  write(owner: string, purchases: Purchases): void;
}

/** Where the keys of a set's unlocks bought or given are kept, where the game keeps an older shape. */
export interface KeysStore {
  read(owner: string): readonly string[] | undefined;
  write(owner: string, keys: string[]): void;
}

/** What the player is told as something cannot be bought, in the game's own words. */
export interface ProgressionWords {
  /** The shard's currencies are switched off: "The shard's currencies are not running." */
  notRunning?: string;
  /** Too little to pay: "<name> costs <cost> <currency>; you have <have>." */
  short?(name: string, cost: number, have: number): string;
  /** An upgrade at its highest rank: "<name> is as high as it goes." */
  most?(name: string): string;
  /** An unlock open already: "<name> is open to you already." */
  open?(name: string): string;
  /** An unlock with no price, to be earned: "<name> must be earned: <needs, in small letters>" */
  earned?(name: string, needs: string): string;
  /** A reward taken already, with no way back said: "You have taken <name> already." */
  taken?(name: string): string;
  /** Nothing by that key: "There is no such thing." */
  none?(key: string): string;
}

export interface ProgressionSpec {
  /** What the game pays in. */
  currency: {
    /** Its name, as scripts, staff and the API know it: "soul shards". */
    name: string;
    /** What players are told it is: "Soul Shards". */
    title: string;
    graphic?: number;
    hue?: number;
    /** Field of the account's record holding the balance: "points" if not said. */
    field?: string;
    /** The most one may hold: none if not said. */
    most?: number;
    /** How many of its last changes are kept for each: 50 if not said. */
    history?: number;
  };
  /** A shop of the game's gate: ranked upgrades, wares bought for looks or use, rewards taken once. */
  shop?: {
    name: string;
    title: string;
    /** Whether what was spent on the upgrades may be had back: not if not said. */
    refunds?: boolean;
    upgrades?: readonly ProgressionUpgrade[];
    wares?: readonly ProgressionWare[];
    rewards?: readonly ProgressionReward[];
    /** How purchases are kept: the library's shape (in `fields`) unless the game keeps an older one. */
    store?: PurchasesStore;
    /** The library's shape's field names: `ranks`, `spent`, `wares`, `taken`. */
    fields?: { ranks?: string; spent?: string; wares?: string; taken?: string };
    /** Whether `spent` is kept, or worked out from the cost of each rank had: kept if not said. */
    spentKept?: boolean;
  };
  /** A set of the shard's unlocks: bought, earned or given by staff. */
  unlocks?: {
    name: string;
    title: string;
    /** In the shard's unlocks' own shape: `earned` and `progress` are asked of a holder (`g.ownerOfHolder`). */
    entries: readonly UnlockEntry[];
    /** Everything open to them, whatever is bought (a setting, or given by staff). */
    allOpen?(owner: string): boolean;
    /** Field of the account's record holding the keys bought or given: "unlocked" if not said. */
    field?: string;
    store?: KeysStore;
  };
  /** What the game says of each change, for its own API events: the library's events (`events`) if not given. */
  said?: {
    /** Anything of the shop bought, however (the gate, a script, staff on the panel). */
    bought?(holder: Holder, ware: Ware, cost: number, how: Bought): void;
    /** The upgrades given back. */
    refunded?(holder: Holder, wares: readonly Ware[], amount: number, by?: string): void;
    /** An unlock bought at the gate (`unlock`). */
    unlocked?(who: Being, key: string, cost: number): void;
  };
  /** The game's own words for what cannot be bought. */
  words?: ProgressionWords;
  /** The game's file (`import.meta.url`), for the panel. */
  file?: string;
}

/** One upgrade as it stands for an account, for the gate's pages. */
export interface UpgradeRow {
  key: string;
  name: string;
  about: string;
  graphic?: number;
  hue?: number;
  rank: number;
  most: number;
  /** The next rank's cost: null at the highest. */
  cost: number | null;
}
export interface UnlockRow {
  key: string;
  name: string;
  needs?: string;
  done: number;
  of: number;
  open: boolean;
  price?: number;
}
export interface WareRow {
  key: string;
  name: string;
  describe?: string;
  graphic?: number;
  hue?: number;
  price: number;
  /** How many times bought. */
  count: number;
}
export interface RewardRow {
  key: string;
  name: string;
  needs: string;
  graphic?: number;
  hue?: number;
  met: boolean;
  taken: boolean;
}

export interface Progression {
  /** The names the shard's currencies know them by. */
  readonly names: { currency: string; shop?: string; unlocks?: string };
  /** What the `game` read shows of it, for the Games page to point staff at the Currencies page. */
  overview(): {
    currency: { name: string; title: string };
    shop?: string;
    unlocks?: string;
  };

  /** What an account holds, from its record. */
  balance(owner: string): number;
  /** Adds to it (or takes, below nothing: never past nothing), said why: what it holds now. */
  add(owner: string, amount: number, why: string, by?: string): number;
  /** Sets it, said why: what it holds now. */
  set(owner: string, value: number, why: string, by?: string): number;

  /** What an account has bought of the shop, as the shop counts it. */
  purchases(owner: string): Purchases;
  /** The rank an account has of an upgrade. */
  rank(owner: string, key: string): number;
  /** Every upgrade's rank it has (those above nothing). */
  ranks(owner: string): Record<string, number>;
  /** What it has spent on the upgrades in all: what a refund gives back. */
  spent(owner: string): number;
  /** The rewards it has taken. */
  taken(owner: string): string[];
  /** What the next rank of an upgrade costs (nothing at the highest), a ware's price, or an unlock's (nothing if open or not for sale). */
  cost(owner: string, key: string): number | undefined;
  /** Whether an unlock is open: bought, earned, given, or all open. */
  open(owner: string, key: string): boolean;
  /** The unlocks open. */
  openOf(owner: string): string[];

  /** Buys the next rank of an upgrade, or a ware (a reward is taken: `takeReward`): why not, or nothing. */
  buy(who: Being, key: string): string | undefined;
  /** Buys an unlock: why not, or nothing. */
  unlock(who: Being, key: string): string | undefined;
  /** Gives back every upgrade: what was given back, or why not. */
  refund(who: Being | string | number, by?: string): number | string;
  /** Takes a reward whose goal is met: nothing as it is taken; else why not, or (taken before) what is said of bringing it back. */
  takeReward(who: Being, key: string): string | undefined;

  /** Everything as it stands for an account, for the gate's pages. */
  rows(owner: string): {
    upgrades: UpgradeRow[];
    unlocks: UnlockRow[];
    wares: WareRow[];
    rewards: RewardRow[];
  };
  /** The library's events it emits (none the game says itself through `said`): name, and what it says. */
  readonly events: Readonly<Record<string, string>>;
}

/**
 * Who did something, as the library's events say: the character (its serial and name, the name
 * looked up where only the serial is known), or the account where staff named only that
 * (`serial: null`, with the account), or "someone".
 */
export function whoSaid(
  shard: Pick<Shard, 'nameOf'>,
  holder: Holder,
): { serial: number | null; name: string; account?: string } {
  const serial = holder.being?.serial ?? holder.serial ?? null;
  const name =
    holder.being?.name ??
    (serial !== null ? shard.nameOf(serial) : undefined) ??
    holder.account ??
    'someone';
  return {
    serial,
    name,
    ...(serial === null && holder.account ? { account: holder.account } : {}),
  };
}

/** Takes up a currency, a shop and a set of unlocks for a game, kept in its records. */
export function progression<R extends GameRun<H>, H extends GameHolder, O extends string>(
  g: Game<R, H, O>,
  spec: ProgressionSpec,
): Progression {
  const { engine, shard } = g.tools;
  const currency = spec.currency;
  const field = currency.field ?? 'points';
  const shop = spec.shop;
  const set = spec.unlocks;
  const said = spec.said ?? {};
  const words = spec.words ?? {};
  const upgrades = shop?.upgrades ?? [];
  const wares = shop?.wares ?? [];
  const rewards = shop?.rewards ?? [];
  const fields = {
    ranks: shop?.fields?.ranks ?? 'ranks',
    spent: shop?.fields?.spent ?? 'spent',
    wares: shop?.fields?.wares ?? 'wares',
    taken: shop?.fields?.taken ?? 'taken',
  };
  const spentKept = shop?.spentKept !== false;
  const label = `${g.spec.system} progression`;

  const service = (): Currencies | undefined => currenciesOf(engine);
  const notRunning = words.notRunning ?? "The shard's currencies are not running.";
  const short =
    words.short ??
    ((name: string, cost: number, have: number) =>
      `${name} costs ${cost} ${currency.name}; you have ${have}.`);
  const atMost = words.most ?? ((name: string) => `${name} is as high as it goes.`);
  const openAlready = words.open ?? ((name: string) => `${name} is open to you already.`);
  const toEarn =
    words.earned ??
    ((name: string, needs: string) => `${name} must be earned: ${needs.toLowerCase()}`);
  const takenAlready = words.taken ?? ((name: string) => `You have taken ${name} already.`);
  const none = words.none ?? (() => 'There is no such thing.');

  type Kept = Record<string, unknown>;
  const keptOf = (owner: string): Kept => g.kept<Kept>(owner);
  const mapOf = <T>(owner: string, name: string): Record<string, T> => {
    const one = keptOf(owner)[name];
    return one && typeof one === 'object' ? { ...(one as Record<string, T>) } : {};
  };
  /** Whom the shard's currencies ask of, for an account: as the game keeps it. */
  const whoOf = (owner: string) => g.whoOf(owner);
  /** A holder of the shard's currencies for an account, for what is asked of one (an unlock's `earned`). */
  const holderOfOwner = (owner: string): Holder => {
    const who = whoOf(owner);
    return typeof who === 'number' ? { serial: who } : { account: who };
  };

  // ---- the currency --------------------------------------------------------------------------

  const balance = (owner: string): number => {
    const value = keptOf(owner)[field];
    return typeof value === 'number' && Number.isFinite(value) ? value : 0;
  };
  const writeBalance = (owner: string, value: number): void =>
    g.keep<Kept>(owner, { [field]: value });

  declareCurrency({
    name: currency.name,
    title: currency.title,
    scope: 'account-else-character',
    ...(currency.most !== undefined ? { most: currency.most } : {}),
    ...(currency.history !== undefined ? { history: currency.history } : {}),
    ...(currency.graphic !== undefined ? { graphic: currency.graphic } : {}),
    ...(currency.hue !== undefined ? { hue: currency.hue } : {}),
    // Kept in the account's record of the game, where the game reads it.
    store: {
      read: (holder) => {
        const owner = g.ownerOfHolder(holder);
        return owner === undefined ? undefined : balance(owner);
      },
      write: (holder, value) => {
        const owner = g.ownerOfHolder(holder);
        if (owner !== undefined) writeBalance(owner, value);
      },
      holders: () => g.owners().map(holderOfOwner),
    },
    ...(spec.file !== undefined ? { file: spec.file } : {}),
  });

  function add(owner: string, amount: number, why: string, by?: string): number {
    if (amount === 0 || !Number.isFinite(amount)) return balance(owner);
    const done = service()?.add(currency.name, whoOf(owner), amount, why, by);
    if (!done || 'error' in done) writeBalance(owner, Math.max(0, balance(owner) + amount));
    return balance(owner);
  }
  function setBalance(owner: string, value: number, why: string, by?: string): number {
    const done = service()?.set(currency.name, whoOf(owner), value, why, by);
    if (!done || 'error' in done) writeBalance(owner, Math.max(0, value));
    return balance(owner);
  }

  // ---- the shop ------------------------------------------------------------------------------

  const upgradeOf = (key: string) => upgrades.find((one) => one.key === key);
  const wareOf = (key: string) => wares.find((one) => one.key === key);
  const rewardOf = (key: string) => rewards.find((one) => one.key === key);
  const mostOf = (u: ProgressionUpgrade): number => (u.costs ? u.costs.length : (u.most ?? 1));

  /** An upgrade as the shard's shop sells it: on the shop's own linear cost, or each rank's. */
  const upgradeWare = (u: ProgressionUpgrade): Ware => {
    const costs = u.costs;
    return {
      key: u.key,
      name: u.name,
      group: u.group ?? 'Upgrades',
      ...(u.graphic !== undefined ? { graphic: u.graphic } : {}),
      ...(u.hue !== undefined ? { hue: u.hue } : {}),
      describe: u.about,
      price: costs ? costs[0]! : u.price,
      gives: {
        rank: {
          most: mostOf(u),
          ...(costs ? { cost: (had: number) => costs[had] ?? costs.at(-1)! } : {}),
        },
      },
    };
  };
  const upgradeWares = new Map(upgrades.map((u) => [u.key, upgradeWare(u)]));
  /** What the ranks had of an upgrade cost, one after another. */
  const workedOut = (u: ProgressionUpgrade, count: number): number => {
    const ware = upgradeWares.get(u.key)!;
    let sum = 0;
    for (let rank = 0; rank < count; rank++) sum += rankCost(ware, rank);
    return sum;
  };

  /** The library's own shape, in the account's record. */
  const ownStore: PurchasesStore = {
    read(owner) {
      const ranks = mapOf<number>(owner, fields.ranks);
      const spent = mapOf<number>(owner, fields.spent);
      const bought = mapOf<{ count: number; spent: number }>(owner, fields.wares);
      const taken = mapOf<number>(owner, fields.taken);
      const all: Purchases = {};
      for (const u of upgrades) {
        const count = ranks[u.key] ?? 0;
        const paid = spent[u.key] ?? 0;
        if (count > 0 || paid > 0) all[u.key] = { count, spent: paid };
      }
      for (const w of wares) {
        const one = bought[w.key];
        if (one) all[w.key] = { count: one.count, spent: one.spent };
      }
      for (const r of rewards) if (taken[r.key] !== undefined) all[r.key] = { count: 1, spent: 0 };
      return all;
    },
    write(owner, purchases) {
      const had = mapOf<number>(owner, fields.taken);
      const ranks: Record<string, number> = {};
      const spent: Record<string, number> = {};
      const bought: Record<string, { count: number; spent: number }> = {};
      const taken: Record<string, number> = {};
      for (const u of upgrades) {
        const one = purchases[u.key];
        if (one && one.count > 0) ranks[u.key] = one.count;
        if (one && one.spent > 0) spent[u.key] = one.spent;
      }
      for (const w of wares) {
        const one = purchases[w.key];
        if (one) bought[w.key] = { count: one.count, spent: one.spent };
      }
      // A reward taken is kept by the serial of the thing made (written as it was made), or nothing.
      for (const r of rewards)
        if ((purchases[r.key]?.count ?? 0) > 0) taken[r.key] = had[r.key] ?? 0;
      g.keep<Kept>(owner, {
        [fields.ranks]: ranks,
        ...(spentKept ? { [fields.spent]: spent } : {}),
        [fields.wares]: bought,
        [fields.taken]: taken,
      });
    },
  };
  const purchaseStore = shop?.store ?? ownStore;

  function purchases(owner: string): Purchases {
    const kept = engine.attempt(`${label} read`, () => purchaseStore.read(owner)) ?? {};
    const all: Purchases = {};
    for (const [key, one] of Object.entries(kept))
      all[key] = { count: one.count, spent: one.spent };
    // Worked out from each rank's cost, where it is not kept.
    if (!spentKept)
      for (const u of upgrades) {
        const one = all[u.key];
        if (one) one.spent = workedOut(u, one.count);
      }
    return all;
  }

  if (shop) {
    /** A thing made for someone, into the pack (or at their feet): why not, if there was nowhere. */
    const made = (who: Being, kind: string, written?: Record<string, unknown>): Thing | string =>
      g.make(who, kind, written) ?? 'There is nowhere to put it.';
    declareShop({
      name: shop.name,
      title: shop.title,
      currency: currency.name,
      ...(shop.refunds ? { refunds: true } : {}),
      wares: [
        ...upgrades.map((u) => upgradeWares.get(u.key)!),
        ...wares.map((w): Ware => ({
          key: w.key,
          name: w.name,
          group: w.group ?? 'Wares',
          ...(w.graphic !== undefined ? { graphic: w.graphic } : {}),
          ...(w.hue !== undefined ? { hue: w.hue } : {}),
          ...(w.describe !== undefined ? { describe: w.describe } : {}),
          price: w.price,
          gives: {
            run: (who) => {
              if (w.give) return w.give(who);
              if (w.kind === undefined) return undefined;
              const one = made(who, w.kind);
              return typeof one === 'string' ? one : undefined;
            },
          },
        })),
        ...rewards.map((r): Ware => ({
          key: r.key,
          name: r.name,
          group: r.group ?? 'Rewards',
          ...(r.graphic !== undefined ? { graphic: r.graphic } : {}),
          ...(r.hue !== undefined ? { hue: r.hue } : {}),
          describe: r.needs,
          price: 0,
          once: true,
          when: (holder) => {
            const owner = g.ownerOfHolder(holder);
            return (owner !== undefined && r.met(owner)) || `Not yet: ${r.needs.toLowerCase()}`;
          },
          gives: {
            run: (who) => {
              const one = r.give
                ? r.give(who)
                : r.kind !== undefined
                  ? made(who, r.kind, { feat: r.feat ?? r.name })
                  : undefined;
              if (typeof one === 'string') return one;
              // Kept by its serial, in the library's own shape: what is brought back if it is taken again.
              if (one && !shop.store) {
                const owner = g.ownerOf(who);
                g.keep<Kept>(owner, {
                  [fields.taken]: { ...mapOf<number>(owner, fields.taken), [r.key]: one.serial },
                });
              }
              return undefined;
            },
          },
        })),
      ],
      store: {
        read: (holder) => {
          const owner = g.ownerOfHolder(holder);
          return owner === undefined ? undefined : purchases(owner);
        },
        write: (holder, all) => {
          const owner = g.ownerOfHolder(holder);
          if (owner !== undefined) purchaseStore.write(owner, all);
        },
      },
      // However it was bought (the gate, a script, staff on the panel), the game's events say so.
      onBought: (holder, ware, cost, how) => {
        if (said.bought) return said.bought(holder, ware, cost, how);
        const who = whoSaid(shard, holder);
        const by = how.by !== undefined ? { by: how.by } : {};
        const owner = g.ownerOfHolder(holder);
        if (upgradeOf(ware.key))
          shard.emit('upgrade-bought', {
            ...who,
            upgrade: ware.key,
            rank: owner === undefined ? 0 : (purchases(owner)[ware.key]?.count ?? 0),
            cost,
            ...by,
          });
        else if (rewardOf(ware.key))
          shard.emit('reward-taken', { ...who, reward: ware.key, ...by });
        else shard.emit('ware-bought', { ...who, ware: ware.key, cost, ...by });
      },
      onRefunded: (holder, given, amount, by) => {
        if (said.refunded) return said.refunded(holder, given, amount, by);
        shard.emit('upgrades-refunded', {
          ...whoSaid(shard, holder),
          amount,
          ...(by !== undefined ? { by } : {}),
        });
      },
      ...(spec.file !== undefined ? { file: spec.file } : {}),
    });
  }

  const rank = (owner: string, key: string): number => purchases(owner)[key]?.count ?? 0;
  function ranks(owner: string): Record<string, number> {
    const all = purchases(owner);
    const out: Record<string, number> = {};
    for (const u of upgrades) {
      const count = all[u.key]?.count ?? 0;
      if (count > 0) out[u.key] = count;
    }
    return out;
  }
  const spent = (owner: string): number => {
    const all = purchases(owner);
    return upgrades.reduce((sum, u) => sum + (all[u.key]?.spent ?? 0), 0);
  };
  const taken = (owner: string): string[] => {
    const all = purchases(owner);
    return rewards.filter((r) => (all[r.key]?.count ?? 0) > 0).map((r) => r.key);
  };
  /** The next rank's cost: nothing at the highest. */
  function nextCost(owner: string, u: ProgressionUpgrade): number | undefined {
    const had = rank(owner, u.key);
    return had >= mostOf(u) ? undefined : rankCost(upgradeWares.get(u.key)!, had);
  }

  // ---- the unlocks ---------------------------------------------------------------------------

  const keysField = set?.field ?? 'unlocked';
  const keysStore: KeysStore = set?.store ?? {
    read: (owner) => {
      const keys = keptOf(owner)[keysField];
      return Array.isArray(keys) ? (keys as string[]) : undefined;
    },
    write: (owner, keys) => g.keep<Kept>(owner, { [keysField]: keys }),
  };
  const keysOf = (owner: string): string[] => [
    ...(engine.attempt(`${label} unlocks read`, () => keysStore.read(owner)) ?? []),
  ];
  const allOpen = (owner: string): boolean =>
    set?.allOpen !== undefined &&
    engine.attempt(`${label} allOpen`, () => set.allOpen!(owner)) === true;
  const entryOf = (key: string): UnlockEntry | undefined =>
    set?.entries.find((one) => one.key === key);

  if (set)
    declareUnlocks({
      name: set.name,
      title: set.title,
      scope: 'account-else-character',
      entries: set.entries,
      allOpen: (holder) => {
        const owner = g.ownerOfHolder(holder);
        return owner !== undefined && allOpen(owner);
      },
      store: {
        read: (holder) => {
          const owner = g.ownerOfHolder(holder);
          return owner === undefined ? undefined : keysOf(owner);
        },
        write: (holder, keys) => {
          const owner = g.ownerOfHolder(holder);
          if (owner !== undefined) keysStore.write(owner, keys);
        },
      },
      ...(spec.file !== undefined ? { file: spec.file } : {}),
    });

  /** Whether an unlock is open, as the shard's unlocks would say, where they are not running. */
  function openHere(owner: string, key: string, asking: Set<string> = new Set()): boolean {
    const entry = entryOf(key);
    if (!entry || asking.has(key)) return false;
    if (allOpen(owner) || keysOf(owner).includes(key)) return true;
    if (!entry.earned) return false;
    asking.add(key);
    const earned =
      engine.attempt(`${label} ${key} earned`, () => entry.earned!(holderOfOwner(owner))) === true;
    return earned && (entry.requires ?? []).every((one) => openHere(owner, one, asking));
  }
  function open(owner: string, key: string): boolean {
    if (!set || !entryOf(key)) return false;
    const running = service();
    return running ? running.isOpen(set.name, key, whoOf(owner)) : openHere(owner, key);
  }
  const openOf = (owner: string): string[] =>
    set ? set.entries.filter((entry) => open(owner, entry.key)).map((entry) => entry.key) : [];

  function cost(owner: string, key: string): number | undefined {
    const u = upgradeOf(key);
    if (u) return nextCost(owner, u);
    const w = wareOf(key);
    if (w) return w.price;
    const entry = entryOf(key);
    if (entry?.price && !open(owner, key)) return entry.price.amount;
    return undefined;
  }

  // ---- buying --------------------------------------------------------------------------------

  function buy(who: Being, key: string): string | undefined {
    if (rewardOf(key)) return takeReward(who, key);
    const u = upgradeOf(key);
    const w = wareOf(key);
    if (!shop || (!u && !w)) return none(key);
    const owner = g.ownerOf(who);
    const name = (u ?? w)!.name;
    const price = u ? nextCost(owner, u) : w!.price;
    if (price === undefined) return atMost(name);
    const have = balance(owner);
    if (have < price) return short(name, price, have);
    const running = service();
    if (!running) return notRunning;
    return running.buyWare(shop.name, key, who);
  }

  function unlock(who: Being, key: string): string | undefined {
    const entry = entryOf(key);
    if (!set || !entry) return none(key);
    const owner = g.ownerOf(who);
    if (open(owner, key)) return openAlready(entry.name);
    if (!entry.price) return toEarn(entry.name, entry.needs ?? '');
    const have = balance(owner);
    if (have < entry.price.amount) return short(entry.name, entry.price.amount, have);
    const running = service();
    if (!running) return notRunning;
    const problem = running.buy(set.name, key, who);
    if (problem) return problem;
    if (said.unlocked) said.unlocked(who, key, entry.price.amount);
    else
      shard.emit('unlock-bought', {
        serial: who.serial,
        name: who.name,
        unlock: key,
        cost: entry.price.amount,
      });
    return undefined;
  }

  function refund(who: Being | string | number, by?: string): number | string {
    if (!shop) return none('');
    const running = service();
    if (!running) return notRunning;
    const back = running.refund(shop.name, undefined, who, by);
    return typeof back === 'number' ? back : back.error;
  }

  function takeReward(who: Being, key: string): string | undefined {
    const r = rewardOf(key);
    if (!shop || !r) return none(key);
    const running = service();
    if (!running) return notRunning;
    const owner = g.ownerOf(who);
    if ((purchases(owner)[key]?.count ?? 0) > 0) {
      if (r.again) return r.again(who);
      if (r.kind !== undefined && !shop.store) {
        const kind = r.kind;
        return g.bringBack(who, {
          name: r.name,
          kind,
          serial: mapOf<number>(owner, fields.taken)[key] || undefined,
          remember: (serial) =>
            g.keep<Kept>(owner, {
              [fields.taken]: { ...mapOf<number>(owner, fields.taken), [key]: serial },
            }),
          make: () => {
            const one = g.make(who, kind, { feat: r.feat ?? r.name });
            if (!one) return 'There is nowhere to put it.';
            g.keep<Kept>(owner, {
              [fields.taken]: { ...mapOf<number>(owner, fields.taken), [key]: one.serial },
            });
            return one.serial;
          },
          told: (item, fresh) =>
            shard.emit('reward-reclaimed', {
              serial: who.serial,
              name: who.name,
              reward: key,
              item,
              made: fresh,
            }),
        });
      }
      return takenAlready(r.name);
    }
    return running.buyWare(shop.name, key, who);
  }

  // ---- the gate's pages ----------------------------------------------------------------------

  function rows(owner: string) {
    const all = purchases(owner);
    return {
      upgrades: upgrades.map((u): UpgradeRow => ({
        key: u.key,
        name: u.name,
        about: u.about,
        ...(u.graphic !== undefined ? { graphic: u.graphic } : {}),
        ...(u.hue !== undefined ? { hue: u.hue } : {}),
        rank: all[u.key]?.count ?? 0,
        most: mostOf(u),
        cost: nextCost(owner, u) ?? null,
      })),
      unlocks: (set?.entries ?? []).map((entry): UnlockRow => {
        const isOpen = open(owner, entry.key);
        const progress = entry.progress
          ? engine.attempt(`${label} ${entry.key} progress`, () =>
              entry.progress!(holderOfOwner(owner)),
            )
          : undefined;
        const [done, of] = progress ?? [isOpen ? 1 : 0, 1];
        return {
          key: entry.key,
          name: entry.name,
          ...(entry.needs !== undefined ? { needs: entry.needs } : {}),
          done,
          of,
          open: isOpen,
          ...(entry.price ? { price: entry.price.amount } : {}),
        };
      }),
      wares: wares.map((w): WareRow => ({
        key: w.key,
        name: w.name,
        ...(w.describe !== undefined ? { describe: w.describe } : {}),
        ...(w.graphic !== undefined ? { graphic: w.graphic } : {}),
        ...(w.hue !== undefined ? { hue: w.hue } : {}),
        price: w.price,
        count: all[w.key]?.count ?? 0,
      })),
      rewards: rewards.map((r): RewardRow => ({
        key: r.key,
        name: r.name,
        needs: r.needs,
        ...(r.graphic !== undefined ? { graphic: r.graphic } : {}),
        ...(r.hue !== undefined ? { hue: r.hue } : {}),
        met: engine.attempt(`${label} ${r.key} met`, () => r.met(owner)) === true,
        taken: (all[r.key]?.count ?? 0) > 0,
      })),
    };
  }

  // ---- the events ----------------------------------------------------------------------------

  const events: Record<string, string> = {};
  const whose = '`serial` and `name` (null and the `account`, where staff named only that)';
  if (shop && !said.bought) {
    if (upgrades.length > 0)
      events['upgrade-bought'] =
        `An upgrade bought a rank higher: ${whose}, \`upgrade\`, the \`rank\` now, \`cost\`, and \`by\` for staff.`;
    if (wares.length > 0)
      events['ware-bought'] =
        `A ware bought at the gate: ${whose}, \`ware\`, \`cost\`, and \`by\` for staff.`;
    if (rewards.length > 0)
      events['reward-taken'] = `A reward taken: ${whose}, \`reward\`, and \`by\` for staff.`;
  }
  if (shop?.refunds && upgrades.length > 0 && !said.refunded)
    events['upgrades-refunded'] =
      `The upgrades given back: ${whose}, the \`amount\` given back, and \`by\` for staff.`;
  if (shop && rewards.some((r) => r.kind !== undefined && !r.again) && !shop.store)
    events['reward-reclaimed'] =
      'A reward taken before, brought back (`serial`, `name`, `reward`, `item`, `made` if a new one).';
  if (set && !said.unlocked)
    events['unlock-bought'] = 'An unlock bought at the gate (`serial`, `name`, `unlock`, `cost`).';

  const names = {
    currency: currency.name,
    ...(shop ? { shop: shop.name } : {}),
    ...(set ? { unlocks: set.name } : {}),
  };

  // The game's currency, shop and unlocks named in the `game` read, for the panel's Games page.
  g.part({
    name: 'progression',
    about: () => ({
      currency: { name: currency.name, title: currency.title },
      ...(shop ? { shop: { name: shop.name, title: shop.title } } : {}),
      ...(set ? { unlocks: { name: set.name, title: set.title } } : {}),
    }),
  });

  return {
    names,
    overview: () => ({
      currency: { name: currency.name, title: currency.title },
      ...(shop ? { shop: shop.name } : {}),
      ...(set ? { unlocks: set.name } : {}),
    }),
    balance,
    add,
    set: setBalance,
    purchases,
    rank,
    ranks,
    spent,
    taken,
    cost,
    open,
    openOf,
    buy,
    unlock,
    refund,
    takeReward,
    rows,
    events,
  };
}
