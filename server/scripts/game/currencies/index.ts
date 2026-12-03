import { system, type Being, type Thing } from '@uojs/server/scripting';
import { confirmThen, live } from '../_ui/index.ts';
import {
  allCurrencies as currenciesIn,
  currencyNamed as currencyIn,
  rankCost,
  shopNamed as shopIn,
  shopsList as shopsIn,
  titleOf,
  unlockSets as setsIn,
  unlocksNamed as setIn,
  type Change,
  type Currencies,
  type Currency,
  type Holder,
  type OpenHow,
  type Purchases,
  type Scope,
  type Shop,
  type UnlockSet,
  type UnlockStanding,
  type Ware,
  type WareStanding,
  type Who,
} from './_api.ts';
import { SCROLL, buyQuestion, shopSheet, type ShopPress } from './_shop.ts';

/**
 * Keeps the currencies, unlocks and shops scripts name (`_api.ts`): each
 * balance, by account or by character, with its last changes and why; the
 * unlocks bought or given, and those earned as they are first seen; what
 * each has bought of each shop and spent on it; and a shop's window.
 *
 * What is kept is kept by its holder, an account or a character, whether
 * they are in the game or not: so staff change it on the panel for one who
 * is away, and an account's is the same for each of its characters. What can
 * be worked out is not kept: an unlock earned is open while what earns it
 * holds, and a rank is how many times it was bought.
 *
 * Staff see each on the panel's World page (Currencies) and on a
 * character's page, and change them there and in the API; in the game,
 * "[currency".
 */

/** A holder as it is kept: whose, its key in the store, and what it is called. */
interface Held {
  holder: Holder;
  key: string;
  label: string;
}

/** How many decimal places a step has: 0 for whole, 2 for hundredths. */
const decimalsOf = (step: number): number =>
  step >= 1 ? 0 : Math.min(6, Math.ceil(-Math.log10(step) - 1e-9));

export default system(
  'currencies',
  ({ engine, shard, store, provide, command }) => {
    // What scripts declared, as this reading has it: a file read in another reading may have declared it last.
    const currencyNamed = (name: string) => currencyIn(name, engine.reading);
    const unlocksNamed = (name: string) => setIn(name, engine.reading);
    const shopNamed = (name: string) => shopIn(name, engine.reading);
    const allCurrencies = () => currenciesIn(engine.reading);
    const unlockSets = () => setsIn(engine.reading);
    const shopsList = () => shopsIn(engine.reading);

    // ---- holders ------------------------------------------------------------------------------

    /** The character someone is, by a handle or a serial; and their account. */
    function holderOf(scope: Scope, who: Who): Held | { error: string } {
      let serial: number | undefined;
      let account: string | undefined;
      let being: Being | undefined;
      if (typeof who === 'string') {
        account = who.trim();
        if (!account) return { error: 'Say which account.' };
      } else if (typeof who === 'number') {
        serial = who;
        const one = shard.being(serial);
        if (one && one.isPlayer && !one.gone) being = one;
        account = engine.accountOfCharacter(serial);
      } else {
        if (!who.isPlayer) return { error: `${who.name} is no player.` };
        being = who;
        serial = who.serial;
        account = who.account;
      }
      const characterName = (): string =>
        being?.name ??
        (serial !== undefined ? shard.nameOf(serial) : undefined) ??
        `0x${(serial ?? 0).toString(16)}`;
      const asAccount = (name: string): Held => ({
        holder: {
          account: name,
          ...(serial !== undefined ? { serial } : {}),
          ...(being ? { being } : {}),
        },
        key: `a:${name.toLowerCase()}`,
        label: name,
      });
      const asCharacter = (at: number): Held => ({
        holder: { serial: at, ...(account ? { account } : {}), ...(being ? { being } : {}) },
        key: `c:${at}`,
        label: characterName(),
      });
      if (scope === 'account') {
        if (account) return asAccount(account);
        return { error: `${characterName()} has no account.` };
      }
      if (scope === 'character') {
        if (serial !== undefined) return asCharacter(serial);
        return { error: 'It is kept for each character, not for an account: say which character.' };
      }
      if (account) return asAccount(account);
      if (serial !== undefined) return asCharacter(serial);
      return { error: 'Say whose.' };
    }

    /** A holder back from its key, for the lists of who has most. */
    function heldOfKey(key: string): Held {
      if (key.startsWith('a:')) {
        const lower = key.slice(2);
        const name = engine.accountNames().find((one) => one.toLowerCase() === lower) ?? lower;
        return { holder: { account: name }, key, label: name };
      }
      const serial = Number(key.slice(2));
      const being = shard.being(serial);
      return {
        holder: { serial, ...(being && being.isPlayer ? { being } : {}) },
        key,
        label: being?.name ?? shard.nameOf(serial) ?? `0x${serial.toString(16)}`,
      };
    }

    /** What is said of a holder in the events: an account's name, a character's serial and name. */
    const describeHeld = (held: Held): Record<string, unknown> => ({
      owner: held.label,
      ...(held.key.startsWith('a:') ? { account: held.holder.account } : {}),
      ...(held.key.startsWith('c:') ? { serial: held.holder.serial } : {}),
    });

    // ---- currencies ---------------------------------------------------------------------------

    const currencyOf = (name: string): Currency | { error: string } =>
      currencyNamed(name) ?? { error: `There is no currency called ${name}.` };
    const fit = (currency: Currency, value: number): number => {
      const step = currency.step ?? 1;
      return Number((Math.round(value / step) * step).toFixed(decimalsOf(step)));
    };
    const amountOf = (currency: Currency, value: number): string =>
      value.toLocaleString('en', { maximumFractionDigits: decimalsOf(currency.step ?? 1) });
    const said = (currency: Currency, value: number): string =>
      `${amountOf(currency, value)} ${titleOf(currency)}`;
    const keyOf = (what: string, name: string, held: Held): string =>
      `${what}|${name.toLowerCase()}|${held.key}`;

    function read(currency: Currency, held: Held): number {
      const kept = currency.store
        ? engine.attempt(`currencies: ${currency.name} read`, () =>
            currency.store!.read(held.holder),
          )
        : store.get<number>(keyOf('b', currency.name, held));
      return typeof kept === 'number' && Number.isFinite(kept) ? kept : 0;
    }

    function write(currency: Currency, held: Held, value: number): void {
      if (currency.store) {
        engine.attempt(`currencies: ${currency.name} write`, () =>
          currency.store!.write(held.holder, value),
        );
        // Those written through here, for the list of who has most where the store cannot say.
        const listKey = `w|${currency.name.toLowerCase()}`;
        const written = store.get<string[]>(listKey) ?? [];
        if (!written.includes(held.key)) store.set(listKey, [...written, held.key]);
        return;
      }
      const key = keyOf('b', currency.name, held);
      if (value === 0) store.delete(key);
      else store.set(key, value);
    }

    /** Changes a balance, writes the change down and says so. */
    function change(currency: Currency, held: Held, now: number, why: string, by?: string): Change {
      const was = read(currency, held);
      const done: Change = {
        at: Math.floor(engine.wallClock()),
        change: fit(currency, now - was),
        was,
        now,
        why,
        ...(by !== undefined ? { by } : {}),
      };
      if (now === was) return done;
      write(currency, held, now);
      const historyKey = keyOf('h', currency.name, held);
      const kept = currency.history ?? 50;
      if (kept > 0)
        store.set(historyKey, [...(store.get<Change[]>(historyKey) ?? []), done].slice(-kept));
      engine.announce('currency.changed', {
        currency: currency.name,
        ...describeHeld(held),
        was,
        now,
        change: done.change,
        why,
        ...(by !== undefined ? { by } : {}),
      });
      return done;
    }

    const most = (currency: Currency): number => currency.most ?? Infinity;

    // ---- unlocks ------------------------------------------------------------------------------

    const setOf = (name: string): UnlockSet | { error: string } =>
      unlocksNamed(name) ?? { error: `There is no set of unlocks called ${name}.` };
    /** The keys bought or given: in the set's own store, if it keeps one. */
    const granted = (set: UnlockSet, held: Held): string[] => {
      const kept = set.store
        ? engine.attempt(`currencies: ${set.name} read`, () => set.store!.read(held.holder))
        : store.get<string[]>(keyOf('u', set.name, held));
      return Array.isArray(kept) ? [...kept] : [];
    };
    const setGranted = (set: UnlockSet, held: Held, keys: string[]): void => {
      if (set.store)
        engine.attempt(`currencies: ${set.name} write`, () => set.store!.write(held.holder, keys));
      else if (keys.length === 0) store.delete(keyOf('u', set.name, held));
      else store.set(keyOf('u', set.name, held), keys);
    };

    /** How each of a set's unlocks is open for a holder, if it is. */
    function openings(set: UnlockSet, held: Held): Map<string, OpenHow | null> {
      const given = new Set(granted(set, held));
      const all =
        set.allOpen !== undefined &&
        engine.attempt(`currencies: ${set.name} allOpen`, () => set.allOpen!(held.holder)) === true;
      const byKey = new Map(set.entries.map((entry) => [entry.key, entry]));
      const found = new Map<string, OpenHow | null>();
      const how = (key: string): OpenHow | null => {
        if (found.has(key)) return found.get(key)!;
        // Asked again while being worked out: one that requires itself, round about, is not open by it.
        found.set(key, null);
        const entry = byKey.get(key);
        let result: OpenHow | null = null;
        if (!entry) result = null;
        else if (all) result = 'all';
        else if (given.has(key)) result = 'granted';
        else if (
          entry.earned &&
          engine.attempt(`currencies: ${set.name} ${key} earned`, () =>
            entry.earned!(held.holder),
          ) === true &&
          (entry.requires ?? []).every((one) => how(one) !== null)
        )
          result = 'earned';
        found.set(key, result);
        return result;
      };
      for (const entry of set.entries) how(entry.key);
      // What is earned is said as it is first seen open, once; what is no longer earned is forgotten quietly.
      // The first time a holder's set is looked at, what is open then is taken as it stands, unsaid.
      const knownKey = keyOf('k', set.name, held);
      const seen = store.get<string[]>(knownKey);
      const known = seen ?? [];
      const earnedNow = set.entries
        .filter((entry) => {
          const one = found.get(entry.key);
          return one === 'earned' || one === 'granted';
        })
        .map((entry) => entry.key);
      for (const key of earnedNow)
        if (seen && !known.includes(key) && found.get(key) === 'earned')
          engine.announce('unlock.opened', {
            set: set.name,
            key,
            how: 'earned',
            ...describeHeld(held),
          });
      if (
        !seen ||
        earnedNow.length !== known.length ||
        earnedNow.some((key) => !known.includes(key))
      )
        store.set(knownKey, earnedNow);
      return found;
    }

    function standingOf(set: UnlockSet, held: Held): UnlockStanding[] {
      const open = openings(set, held);
      return set.entries.map((entry) => {
        const how = open.get(entry.key) ?? null;
        const progress = entry.progress
          ? engine.attempt(`currencies: ${set.name} ${entry.key} progress`, () =>
              entry.progress!(held.holder),
            )
          : undefined;
        return {
          key: entry.key,
          name: entry.name,
          ...(entry.group !== undefined ? { group: entry.group } : {}),
          ...(entry.needs !== undefined ? { needs: entry.needs } : {}),
          requires: [...(entry.requires ?? [])],
          ...(entry.price ? { price: { ...entry.price } } : {}),
          open: how !== null,
          ...(how !== null ? { how } : {}),
          ready: (entry.requires ?? []).every((key) => (open.get(key) ?? null) !== null),
          ...(progress ? { progress: [progress[0], progress[1]] as const } : {}),
          ...(entry.graphic !== undefined ? { graphic: entry.graphic } : {}),
          ...(entry.hue !== undefined ? { hue: entry.hue } : {}),
        };
      });
    }

    /** Gives one, kept, and says how it opened. */
    function give(
      set: UnlockSet,
      key: string,
      held: Held,
      how: 'bought' | 'granted',
      by?: string,
    ): void {
      // Looked at first, so that a first look takes what was open before as it stood.
      openings(set, held);
      const had = granted(set, held);
      if (!had.includes(key)) setGranted(set, held, [...had, key]);
      const knownKey = keyOf('k', set.name, held);
      const known = store.get<string[]>(knownKey) ?? [];
      if (!known.includes(key)) store.set(knownKey, [...known, key]);
      engine.announce('unlock.opened', {
        set: set.name,
        key,
        how,
        ...describeHeld(held),
        ...(by !== undefined ? { by } : {}),
      });
    }

    // ---- shops --------------------------------------------------------------------------------

    const shopOf = (name: string): Shop | { error: string } =>
      shopNamed(name) ?? { error: `There is no shop called ${name}.` };
    /** What a holder has bought of a shop: in the shop's own store, if it keeps one. */
    const boughtOf = (shop: Shop, held: Held): Purchases => {
      const kept = shop.store
        ? engine.attempt(`currencies: ${shop.name} read`, () => shop.store!.read(held.holder))
        : store.get<Purchases>(keyOf('p', shop.name, held));
      return kept && typeof kept === 'object' ? { ...kept } : {};
    };
    const setBought = (shop: Shop, held: Held, purchases: Purchases): void => {
      const kept: Purchases = {};
      for (const [key, one] of Object.entries(purchases))
        if (one.count > 0 || one.spent > 0) kept[key] = { count: one.count, spent: one.spent };
      if (shop.store)
        engine.attempt(`currencies: ${shop.name} write`, () =>
          shop.store!.write(held.holder, kept),
        );
      else if (Object.keys(kept).length === 0) store.delete(keyOf('p', shop.name, held));
      else store.set(keyOf('p', shop.name, held), kept);
    };
    const groupOf = (ware: Ware): string => ware.group ?? 'Wares';

    /** A ware's picture: its own, its item's, its unlock's, or a scroll. */
    function pictureOf(ware: Ware): { graphic: number; hue?: number } {
      const gives = ware.gives;
      let graphic = ware.graphic;
      let hue = ware.hue;
      if ('item' in gives) {
        graphic ??= typeof gives.item === 'number' ? gives.item : engine.named(gives.item)?.graphic;
        hue ??= gives.hue;
      } else if ('unlock' in gives) {
        const entry = unlocksNamed(gives.unlock[0])?.entries.find(
          (one) => one.key === gives.unlock[1],
        );
        graphic ??= entry?.graphic;
        hue ??= entry?.hue;
      }
      return { graphic: graphic ?? SCROLL, ...(hue !== undefined ? { hue } : {}) };
    }

    /** Why the unlocks a ware requires keep it locked, if they do. */
    function requiresOf(ware: Ware, who: Who): string | undefined {
      for (const wanted of ware.requires ?? []) {
        const at = wanted.lastIndexOf(':');
        const [setName, key] = [wanted.slice(0, at), wanted.slice(at + 1)];
        if (!service.isOpen(setName, key, who)) {
          const entry = unlocksNamed(setName)?.entries.find((one) => one.key === key);
          return `Needs ${entry?.name ?? key}.`;
        }
      }
      return undefined;
    }

    function wareStanding(
      shop: Shop,
      ware: Ware,
      held: Held,
      who: Who,
      balance: number,
    ): WareStanding {
      const had = boughtOf(shop, held)[ware.key];
      const n = had?.count ?? 0;
      const gives = ware.gives;
      const cost = 'rank' in gives ? rankCost(ware, n) : ware.price;
      const base = {
        key: ware.key,
        name: ware.name,
        group: groupOf(ware),
        ...pictureOf(ware),
        ...(ware.describe !== undefined ? { describe: ware.describe } : {}),
        cost,
        ...('rank' in gives ? { rank: [n, gives.rank.most] as const } : {}),
        count: n,
        spent: had?.spent ?? 0,
      };
      if ('rank' in gives && n >= gives.rank.most) return { ...base, state: 'most' };
      if ('unlock' in gives && service.isOpen(gives.unlock[0], gives.unlock[1], who))
        return { ...base, state: 'owned' };
      if (ware.once && n > 0) return { ...base, state: 'owned' };
      const needs = requiresOf(ware, who);
      if (needs) return { ...base, state: 'locked', reason: needs };
      if (ware.when) {
        const may = engine.attempt(`currencies: ${shop.name} ${ware.key} when`, () =>
          ware.when!(held.holder),
        );
        if (may === false || typeof may === 'string')
          return { ...base, state: 'locked', reason: may === false ? 'Not now.' : may };
      }
      return { ...base, state: balance < cost ? 'short' : 'buy' };
    }

    /** Puts what a ware gives in their pack, else their bank box, else at their feet, and says where if not the pack. */
    function deliver(
      who: Being,
      gives: { item: string | number; amount?: number; hue?: number; name?: string },
    ): string | undefined {
      const graphic =
        typeof gives.item === 'number' ? gives.item : engine.named(gives.item)?.graphic;
      if (graphic === undefined) return 'That is not to be had: there is no such thing.';
      const amount = Math.max(1, Math.floor(gives.amount ?? 1));
      const piles = engine.stacks(graphic);
      const each = piles ? [amount] : Array.from({ length: amount }, () => 1);
      const pack = who.pack;
      const where = pack?.fits(graphic, amount)
        ? pack
        : who.bankBox.fits(graphic, amount)
          ? who.bankBox
          : undefined;
      const made: Thing[] = [];
      for (const count of each) {
        const one = where
          ? where.add(gives.item, count, {
              apart: !piles || gives.hue !== undefined || gives.name !== undefined,
            })
          : who.drop(gives.item, count);
        if (!one) continue;
        if (gives.hue !== undefined) one.setHue(gives.hue);
        if (gives.name !== undefined) one.rename(gives.name);
        made.push(one);
      }
      if (made.length === 0) return 'It could not be made.';
      if (where && where !== pack) who.tell('Your pack is full: it has been put in your bank box.');
      else if (!where) who.tell('Your pack and bank box are full: it lies at your feet.');
      return undefined;
    }

    // ---- the window ---------------------------------------------------------------------------

    interface ShopState {
      group: number;
      page: number;
    }

    function showShopWindow(
      shop: Shop,
      who: Being,
      near: { serial: number } | undefined,
      state: ShopState,
    ): void {
      const currency = currencyNamed(shop.currency);
      if (!currency) return;
      const reach = shop.near ?? 12;
      /** Whether they are still near what it was opened from (its keeper, its stone). */
      const nearEnough = (): boolean => {
        if (!near) return true;
        const one = shard.being(near.serial);
        if (one) return !one.gone && who.distanceTo(one) <= reach;
        const thing = shard.thing(near.serial);
        const at = thing?.holder ?? thing?.spot;
        return at !== undefined && who.distanceTo(at) <= reach;
      };
      const buyNow = (key: string): void => {
        if (!nearEnough()) return who.tell('You are too far away to buy anything.');
        const ware = shop.wares.find((one) => one.key === key);
        const before = ware && service.wares(shop.name, who).find((one) => one.key === key);
        const problem = service.buyWare(shop.name, key, who);
        if (problem) return who.tell(problem);
        if (ware && before) who.tell(`You buy ${ware.name} for ${said(currency, before.cost)}.`);
      };
      live<ShopState, ShopPress>(who, {
        state,
        draw: (now) => {
          if (!nearEnough()) {
            who.tell('You are too far away.');
            return undefined;
          }
          const held = holderOf(currency.scope, who);
          const wares = service.wares(shop.name, who);
          const groups = [...new Set(wares.map((one) => one.group))];
          const group = Math.min(Math.max(0, now.group), Math.max(0, groups.length - 1));
          return shopSheet(
            {
              title: shop.title,
              currency: titleOf(currency),
              graphic: currency.graphic ?? 0x0eed,
              ...(currency.hue !== undefined ? { hue: currency.hue } : {}),
              balance: amountOf(currency, 'error' in held ? 0 : read(currency, held)),
              groups,
              group,
              page: now.page,
              wares: wares
                .filter((one) => one.group === groups[group])
                .map((one) => ({ ...one, price: amountOf(currency, one.cost) })),
            },
            shop.theme,
          );
        },
        answer: ({ pressed }, now) => {
          if ('tab' in pressed) return { group: pressed.tab, page: 0 };
          if ('page' in pressed) return { ...now, page: pressed.page };
          const standing = service.wares(shop.name, who).find((one) => one.key === pressed.buy);
          if (!standing) return now;
          const ask =
            shop.confirm === true ||
            (typeof shop.confirm === 'number' && standing.cost >= shop.confirm);
          if (!ask || standing.state !== 'buy') {
            buyNow(pressed.buy);
            return now;
          }
          confirmThen(
            who,
            buyQuestion(standing, said(currency, standing.cost), shop.theme),
            (yes) => {
              if (yes) buyNow(pressed.buy);
              showShopWindow(shop, who, near, now);
            },
          );
          return undefined;
        },
      });
    }

    // ---- the service --------------------------------------------------------------------------

    const service: Currencies = {
      currencies: allCurrencies,
      holderOf(scope, who) {
        const held = holderOf(scope, who);
        return 'error' in held ? held : held.holder;
      },
      balance(name, who) {
        const currency = currencyNamed(name);
        const held = currency && holderOf(currency.scope, who);
        return currency && held && !('error' in held) ? read(currency, held) : 0;
      },
      add(name, who, amount, why, by) {
        const currency = currencyOf(name);
        if ('error' in currency) return currency;
        if (!Number.isFinite(amount)) return { error: 'The amount is to be a number.' };
        const held = holderOf(currency.scope, who);
        if ('error' in held) return held;
        const was = read(currency, held);
        const now = Math.min(most(currency), Math.max(0, fit(currency, was + amount)));
        return change(currency, held, now, why, by);
      },
      spend(name, who, amount, why) {
        const currency = currencyOf(name);
        if ('error' in currency) return currency.error;
        if (!Number.isFinite(amount) || amount < 0)
          return 'The amount is to be a number, none or more.';
        const held = holderOf(currency.scope, who);
        if ('error' in held) return held.error;
        const cost = fit(currency, amount);
        const was = read(currency, held);
        if (was < cost)
          return `You have only ${said(currency, was)}: it takes ${amountOf(currency, cost)}.`;
        change(currency, held, fit(currency, was - cost), why);
        return undefined;
      },
      set(name, who, value, why, by) {
        const currency = currencyOf(name);
        if ('error' in currency) return currency;
        if (!Number.isFinite(value)) return { error: 'The value is to be a number.' };
        const now = fit(currency, value);
        if (now < 0) return { error: 'None may have less than nothing.' };
        if (now > most(currency))
          return { error: `None may hold more than ${said(currency, most(currency))}.` };
        const held = holderOf(currency.scope, who);
        if ('error' in held) return held;
        return change(currency, held, now, why, by);
      },
      history(name, who) {
        const currency = currencyNamed(name);
        const held = currency && holderOf(currency.scope, who);
        if (!currency || !held || 'error' in held) return [];
        return [...(store.get<Change[]>(keyOf('h', currency.name, held)) ?? [])];
      },
      holders(name, count) {
        const currency = currencyNamed(name);
        if (!currency) return [];
        const prefix = `b|${currency.name.toLowerCase()}|`;
        const keys = currency.store
          ? currency.store.holders
            ? []
            : (store.get<string[]>(`w|${currency.name.toLowerCase()}`) ?? [])
          : store
              .keys()
              .filter((key) => key.startsWith(prefix))
              .map((key) => key.slice(prefix.length));
        const helds: Held[] = keys.map(heldOfKey);
        if (currency.store?.holders)
          for (const holder of engine.attempt(`currencies: ${currency.name} holders`, () =>
            currency.store!.holders!(),
          ) ?? []) {
            const held = holder.account
              ? holderOf('account', holder.account)
              : holder.serial !== undefined
                ? holderOf('character', holder.serial)
                : undefined;
            if (held && !('error' in held)) helds.push(held);
          }
        return helds
          .map((held) => ({ holder: held.holder, name: held.label, value: read(currency, held) }))
          .filter((one) => one.value > 0)
          .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
          .slice(0, count ?? Infinity);
      },

      sets: unlockSets,
      isOpen(setName, key, who) {
        const set = unlocksNamed(setName);
        const held = set && holderOf(set.scope, who);
        if (!set || !held || 'error' in held) return false;
        return (openings(set, held).get(key) ?? null) !== null;
      },
      openOf(setName, who) {
        const set = unlocksNamed(setName);
        const held = set && holderOf(set.scope, who);
        if (!set || !held || 'error' in held) return [];
        return [...openings(set, held)].filter(([, how]) => how !== null).map(([key]) => key);
      },
      standing(setName, who) {
        const set = unlocksNamed(setName);
        const held = set && holderOf(set.scope, who);
        if (!set || !held || 'error' in held) return [];
        return standingOf(set, held);
      },
      buy(setName, key, who) {
        const set = setOf(setName);
        if ('error' in set) return set.error;
        const entry = set.entries.find((one) => one.key === key);
        if (!entry) return `There is no ${key} among ${set.title ?? set.name}.`;
        const held = holderOf(set.scope, who);
        if ('error' in held) return held.error;
        const now = standingOf(set, held).find((one) => one.key === key)!;
        if (now.open) return `${entry.name} is open to you already.`;
        if (!now.ready) {
          const names = now.requires
            .filter((one) => !service.isOpen(set.name, one, who))
            .map((one) => set.entries.find((e) => e.key === one)?.name ?? one);
          return `${entry.name} needs ${names.join(' and ')} first.`;
        }
        if (!entry.price) return `${entry.name} cannot be bought: it is to be earned.`;
        const problem = service.spend(
          entry.price.currency,
          who,
          entry.price.amount,
          `${set.title ?? set.name}: ${entry.name}`,
        );
        if (problem) return problem;
        give(set, key, held, 'bought');
        return undefined;
      },
      grant(setName, key, who, by, options = {}) {
        const set = setOf(setName);
        if ('error' in set) return set.error;
        if (!set.entries.some((one) => one.key === key))
          return `There is no ${key} among ${set.title ?? set.name}.`;
        const held = holderOf(set.scope, who);
        if ('error' in held) return held.error;
        if (granted(set, held).includes(key)) return 'It is given already.';
        give(set, key, held, options.how ?? 'granted', by);
        return undefined;
      },
      revoke(setName, key, who, by) {
        const set = setOf(setName);
        if ('error' in set) return set.error;
        const held = holderOf(set.scope, who);
        if ('error' in held) return held.error;
        const had = granted(set, held);
        if (!had.includes(key)) return 'It was never given (what is earned cannot be taken back).';
        setGranted(
          set,
          held,
          had.filter((one) => one !== key),
        );
        engine.announce('unlock.revoked', { set: set.name, key, ...describeHeld(held), by });
        // Seen again as it stands now: still open if earned.
        openings(set, held);
        return undefined;
      },
      newlyOpen(setName, who) {
        const set = unlocksNamed(setName);
        const held = set && holderOf(set.scope, who);
        if (!set || !held || 'error' in held) return [];
        const now = standingOf(set, held).filter((one) => one.open);
        const toldKey = keyOf('t', set.name, held);
        const told = store.get<string[]>(toldKey);
        store.set(
          toldKey,
          now.map((one) => one.key),
        );
        // Asked the first time: what is open now is where they begin, and nothing is new.
        return told ? now.filter((one) => !told.includes(one.key)) : [];
      },

      shops: shopsList,
      showShop(name, who, options = {}) {
        const shop = shopOf(name);
        if ('error' in shop) return shop.error;
        if (!currencyNamed(shop.currency)) return `There is no currency called ${shop.currency}.`;
        if (!who.isPlayer) return `${who.name} is no player.`;
        showShopWindow(shop, who, options.near, { group: 0, page: 0 });
        return undefined;
      },
      wares(name, who) {
        const shop = shopNamed(name);
        const currency = shop && currencyNamed(shop.currency);
        const held = currency && holderOf(currency.scope, who);
        if (!shop || !currency || !held || 'error' in held) return [];
        const balance = read(currency, held);
        return shop.wares.map((ware) => wareStanding(shop, ware, held, who, balance));
      },
      buyWare(name, key, who, options = {}) {
        const shop = shopOf(name);
        if ('error' in shop) return shop.error;
        const currency = currencyOf(shop.currency);
        if ('error' in currency) return currency.error;
        const ware = shop.wares.find((one) => one.key === key);
        if (!ware) return `${shop.title} has no ${key} for sale.`;
        const held = holderOf(currency.scope, who);
        if ('error' in held) return held.error;
        const free = options.free === true;
        const now = wareStanding(shop, ware, held, who, read(currency, held));
        const whose = typeof who === 'object' ? 'You have' : `${held.label} has`;
        if (now.state === 'owned') return `${whose} ${ware.name} already.`;
        if (now.state === 'most') return `${whose} the highest rank of ${ware.name}.`;
        if (now.state === 'locked') return now.reason ?? 'That may not be bought now.';
        const gives = ware.gives;
        // A thing, or the script's own, is given to someone in the world.
        const being = typeof who === 'object' ? who : held.holder.being;
        if (('item' in gives || 'run' in gives) && !being)
          return `${held.label} is to be in the game to be given ${ware.name}.`;
        const cost = free ? 0 : now.cost;
        const why = `${shop.title}: ${ware.name}`;
        if (cost > 0) {
          const problem = service.spend(currency.name, who, cost, why);
          if (problem) return problem;
        }
        // Given: what cannot be is paid back, and said.
        let failed: string | undefined;
        if ('item' in gives) failed = deliver(being!, gives);
        else if ('unlock' in gives) {
          const set = unlocksNamed(gives.unlock[0]);
          const setHeld = set && holderOf(set.scope, who);
          if (!set || !set.entries.some((one) => one.key === gives.unlock[1]))
            failed = 'That unlock is no more.';
          else if (!setHeld || 'error' in setHeld) failed = setHeld?.error ?? 'Whose?';
          else if (!granted(set, setHeld).includes(gives.unlock[1]))
            give(set, gives.unlock[1], setHeld, 'bought', options.by);
        } else if ('run' in gives) {
          let answer: string | undefined;
          let threw = true;
          engine.attempt(`currencies: ${shop.name} ${ware.key} run`, () => {
            answer = gives.run(being!);
            threw = false;
          });
          failed = threw ? 'Something went wrong: you have your money back.' : answer;
        }
        if (failed) {
          // Paid back whole: the cap limits what is earned, not what is given back.
          if (cost > 0)
            change(currency, held, fit(currency, read(currency, held) + cost), `returned: ${why}`);
          return failed;
        }
        const record = boughtOf(shop, held);
        const had = record[ware.key] ?? { count: 0, spent: 0 };
        setBought(shop, held, {
          ...record,
          [ware.key]: { count: had.count + 1, spent: fit(currency, had.spent + cost) },
        });
        engine.announce('shop.bought', {
          shop: shop.name,
          ware: ware.key,
          cost,
          currency: currency.name,
          ...('rank' in gives ? { rank: had.count + 1 } : {}),
          ...(free ? { free: true } : {}),
          ...(options.by !== undefined ? { by: options.by } : {}),
          ...describeHeld(held),
          ...(being ? engine.describe(being) : {}),
        });
        if (shop.onBought)
          engine.attempt(`currencies: ${shop.name} onBought`, () =>
            shop.onBought!(held.holder, ware, cost, {
              free,
              ...(options.by !== undefined ? { by: options.by } : {}),
            }),
          );
        return undefined;
      },
      rank(name, key, who) {
        const shop = shopNamed(name);
        const currency = shop && currencyNamed(shop.currency);
        const held = currency && holderOf(currency.scope, who);
        if (!shop || !currency || !held || 'error' in held) return 0;
        return boughtOf(shop, held)[key]?.count ?? 0;
      },
      spent(name, key, who) {
        const shop = shopNamed(name);
        const currency = shop && currencyNamed(shop.currency);
        const held = currency && holderOf(currency.scope, who);
        if (!shop || !currency || !held || 'error' in held) return 0;
        return boughtOf(shop, held)[key]?.spent ?? 0;
      },
      setRank(name, key, who, count, options = {}) {
        const shop = shopOf(name);
        if ('error' in shop) return shop.error;
        const currency = currencyOf(shop.currency);
        if ('error' in currency) return currency.error;
        const ware = shop.wares.find((one) => one.key === key);
        if (!ware) return `${shop.title} has no ${key}.`;
        const top = 'rank' in ware.gives ? ware.gives.rank.most : ware.once ? 1 : Infinity;
        if (!Number.isInteger(count) || count < 0 || count > top)
          return `It is to be a whole number from none to ${top}.`;
        if (options.spent !== undefined && !(Number.isFinite(options.spent) && options.spent >= 0))
          return 'What was spent is to be a number, none or more.';
        const held = holderOf(currency.scope, who);
        if ('error' in held) return held.error;
        const record = boughtOf(shop, held);
        const had = record[ware.key] ?? { count: 0, spent: 0 };
        // What was paid for the ranks kept, if not said: those added cost nothing.
        let paidFor = 0;
        for (let rank = 0; rank < count; rank++) paidFor += rankCost(ware, rank);
        const spent = fit(
          currency,
          options.spent ?? (count >= had.count ? had.spent : Math.min(had.spent, paidFor)),
        );
        setBought(shop, held, { ...record, [ware.key]: { count, spent } });
        engine.announce('shop.set', {
          shop: shop.name,
          ware: ware.key,
          was: had.count,
          count,
          spent,
          currency: currency.name,
          ...describeHeld(held),
          ...(options.by !== undefined ? { by: options.by } : {}),
        });
        return undefined;
      },
      refund(name, key, who, by) {
        const shop = shopOf(name);
        if ('error' in shop) return shop;
        if (!shop.refunds) return { error: `${shop.title} gives nothing back.` };
        const currency = currencyOf(shop.currency);
        if ('error' in currency) return currency;
        const held = holderOf(currency.scope, who);
        if ('error' in held) return held;
        const record = boughtOf(shop, held);
        const ranks = shop.wares.filter((ware) => 'rank' in ware.gives);
        // Every rank they have, or the one said.
        const which =
          key === undefined
            ? ranks.filter((ware) => (record[ware.key]?.count ?? 0) > 0)
            : ranks.filter((ware) => ware.key === key);
        if (key !== undefined && which.length === 0)
          return shop.wares.some((ware) => ware.key === key)
            ? { error: 'Only a rank is given back.' }
            : { error: `${shop.title} has no ${key}.` };
        if (which.length === 0) return { error: 'They have no rank to give back.' };
        const back = fit(
          currency,
          which.reduce((sum, ware) => sum + (record[ware.key]?.spent ?? 0), 0),
        );
        if (back <= 0) return { error: 'Nothing was spent on it.' };
        const left = { ...record };
        for (const ware of which) delete left[ware.key];
        setBought(shop, held, left);
        const done = change(
          currency,
          held,
          // Given back whole, past the cap: it was spent, not earned.
          fit(currency, read(currency, held) + back),
          `refund: ${shop.title}, ${which.map((ware) => ware.name).join(', ')}`,
          by,
        );
        engine.announce('shop.refunded', {
          shop: shop.name,
          wares: which.map((ware) => ware.key),
          amount: done.change,
          currency: currency.name,
          ...describeHeld(held),
          ...(by !== undefined ? { by } : {}),
        });
        if (shop.onRefunded)
          engine.attempt(`currencies: ${shop.name} onRefunded`, () =>
            shop.onRefunded!(held.holder, which, done.change, by),
          );
        return done.change;
      },
    };
    provide<Currencies>('currencies', service);

    // ---- staff, in the game -------------------------------------------------------------------

    /** The longest run of words from `from` that names something, and where the words after it begin. */
    function nameIn<T>(
      args: readonly string[],
      from: number,
      find: (name: string) => T | undefined,
      leave = 0,
    ): [T, number] | undefined {
      for (let end = args.length - leave; end > from; end--) {
        const found = find(args.slice(from, end).join(' '));
        if (found) return [found, end];
      }
      return undefined;
    }

    /** Asks staff to click a player, then does something to them. */
    const onPicked = (by: Being, prompt: string, then: (who: Being) => void): void =>
      by.pickThen((picked) => {
        const who = picked?.being;
        if (!who || !who.isPlayer) return by.tell('That is no player.');
        then(who);
      }, prompt);

    const balanceLine = (currency: Currency, who: Being): string => {
      const held = holderOf(currency.scope, who);
      return 'error' in held
        ? `${titleOf(currency)}: ${held.error}`
        : `${titleOf(currency)}: ${amountOf(currency, read(currency, held))}${currency.most !== undefined ? ` of ${amountOf(currency, currency.most)}` : ''} (${held.key.startsWith('a:') ? `account ${held.label}` : held.label})`;
    };

    command('currency', {
      access: 'gm',
      usage:
        'currency [list | balance [currency] | add <currency> <amount> [why] | set <currency> <value> | history <currency> | grant <set> <key> | revoke <set> <key> | shop <shop>]',
      help: 'lists the currencies, unlocks and shops; shows, adds to or sets what whoever you click has, and its history; grants or revokes an unlock; opens a shop to you, to try it',
      run(by, args) {
        const what = args[0]?.toLowerCase() ?? 'list';
        const staff = by.name;
        if (what === 'list') {
          const currencies = allCurrencies();
          const sets = unlockSets();
          const shops = shopsList();
          if (currencies.length + sets.length + shops.length === 0)
            return by.tell('No script names a currency, an unlock or a shop.');
          for (const one of currencies)
            by.tell(
              `Currency ${one.name}: by ${one.scope}, ${service.holders(one.name).length} hold some.`,
            );
          for (const one of sets)
            by.tell(`Unlocks ${one.name}: ${one.entries.length}, by ${one.scope}.`);
          for (const one of shops)
            by.tell(`Shop ${one.name}: ${one.wares.length} wares, for ${one.currency}.`);
          return;
        }
        if (what === 'balance') {
          const named = args.length > 1 ? nameIn(args, 1, currencyNamed) : undefined;
          if (args.length > 1 && !named)
            return by.tell(`There is no currency called ${args.slice(1).join(' ')}.`);
          return onPicked(by, 'Whose?', (who) => {
            const list = named ? [named[0]] : allCurrencies();
            if (list.length === 0) return by.tell('No script names a currency.');
            for (const one of list) by.tell(balanceLine(one, who));
          });
        }
        if (what === 'add' || what === 'set') {
          const named = nameIn(args, 1, currencyNamed, 1);
          if (!named) return by.tell(`Say ${what} <currency> <amount>.`);
          const [currency, at] = named;
          const amount = Number(args[at]);
          if (!Number.isFinite(amount)) return by.tell(`Say how much, after ${currency.name}.`);
          const why = args.slice(at + 1).join(' ') || `staff ${what === 'add' ? 'added' : 'set'}`;
          return onPicked(by, what === 'add' ? 'To whom?' : 'Whose?', (who) => {
            const done =
              what === 'add'
                ? service.add(currency.name, who, amount, why, staff)
                : service.set(currency.name, who, amount, why, staff);
            if ('error' in done) return by.tell(done.error);
            by.tell(balanceLine(currency, who));
          });
        }
        if (what === 'history') {
          const named = nameIn(args, 1, currencyNamed);
          if (!named) return by.tell('Say history <currency>.');
          const currency = named[0];
          return onPicked(by, 'Whose?', (who) => {
            const changes = service.history(currency.name, who).slice(-10);
            if (changes.length === 0)
              return by.tell(`No change to their ${titleOf(currency)} is kept.`);
            for (const one of changes)
              by.tell(
                `${new Date(one.at * 1000).toISOString().slice(0, 16).replace('T', ' ')}: ${one.change >= 0 ? '+' : ''}${amountOf(currency, one.change)} to ${amountOf(currency, one.now)}, ${one.why}${one.by ? ` (${one.by})` : ''}`,
              );
          });
        }
        if (what === 'grant' || what === 'revoke') {
          const key = args[args.length - 1];
          const named = args.length > 2 ? nameIn(args, 1, unlocksNamed, 1) : undefined;
          if (!named || !key) return by.tell(`Say ${what} <set> <key>.`);
          const set = named[0];
          return onPicked(by, 'Whose?', (who) => {
            const problem =
              what === 'grant'
                ? service.grant(set.name, key, who, staff)
                : service.revoke(set.name, key, who, staff);
            by.tell(
              problem ??
                `${key} is ${what === 'grant' ? 'given to' : 'taken back from'} ${who.name}.`,
            );
          });
        }
        if (what === 'shop') {
          const named = nameIn(args, 1, shopNamed);
          if (!named)
            return by.tell(
              `Say shop <shop>: ${
                shopsList()
                  .map((one) => one.name)
                  .join(', ') || 'none is named'
              }.`,
            );
          const problem = service.showShop(named[0].name, by);
          if (problem) by.tell(problem);
          return;
        }
        by.tell('Say list, balance, add, set, history, grant, revoke or shop.');
      },
    });
  },
  'Currencies, unlocks and shops for game modes: balances by account or character with their history, unlocks earned or bought, and shops.',
);
