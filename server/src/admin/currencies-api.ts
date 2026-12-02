import type { ServerContext } from '../network/connection.ts';
import { HttpError, type Action, type Body, type Read } from './admin-api.ts';

/**
 * The panel's and the API's way to the currencies, unlocks and shops game
 * modes keep (the `currencies` system, scripts/game/currencies): who holds
 * how much and its history, what each has opened and bought, and staff's
 * changes to them, each with why and by whom. Reached through the service
 * the system offers; the server never imports scripts.
 */

type Scope = 'account' | 'character' | 'account-else-character';
interface Holder {
  account?: string;
  serial?: number;
}
type Who = number | string;
interface Change {
  at: number;
  change: number;
  was: number;
  now: number;
  why: string;
  by?: string;
}
interface Currency {
  name: string;
  title?: string;
  scope: Scope;
  most?: number;
  step?: number;
  history?: number;
  graphic?: number;
  hue?: number;
  file?: string;
}
interface UnlockSet {
  name: string;
  title?: string;
  scope: Scope;
  entries: readonly {
    key: string;
    name: string;
    group?: string;
    needs?: string;
    requires?: readonly string[];
    price?: { currency: string; amount: number };
  }[];
  file?: string;
}
interface Ware {
  key: string;
  name: string;
  group?: string;
  price: number;
  gives: Record<string, unknown>;
  once?: boolean;
  requires?: readonly string[];
  describe?: string;
}
interface Shop {
  name: string;
  title: string;
  currency: string;
  wares: readonly Ware[];
  confirm?: boolean | number;
  refunds?: boolean;
  file?: string;
}
interface Currencies {
  currencies(): Currency[];
  balance(name: string, who: Who): number;
  add(name: string, who: Who, amount: number, why: string, by?: string): Change | { error: string };
  set(name: string, who: Who, value: number, why: string, by?: string): Change | { error: string };
  history(name: string, who: Who): Change[];
  holders(name: string, most?: number): { holder: Holder; name: string; value: number }[];
  holderOf(scope: Scope, who: Who): Holder | { error: string };
  sets(): UnlockSet[];
  standing(
    set: string,
    who: Who,
  ): {
    key: string;
    name: string;
    group?: string;
    open: boolean;
    how?: string;
    ready: boolean;
    progress?: readonly [number, number];
  }[];
  grant(set: string, key: string, who: Who, by: string): string | undefined;
  revoke(set: string, key: string, who: Who, by: string): string | undefined;
  shops(): Shop[];
  rank(shop: string, ware: string, who: Who): number;
  spent(shop: string, ware: string, who: Who): number;
  setRank(
    shop: string,
    ware: string,
    who: Who,
    count: number,
    options?: { spent?: number; by?: string },
  ): string | undefined;
  buyWare(
    shop: string,
    ware: string,
    who: Who,
    options?: { free?: boolean; by?: string },
  ): string | undefined;
  refund(shop: string, ware: string | undefined, who: Who, by?: string): number | { error: string };
}

/** What a ware gives, in a word. */
const givesOf = (ware: Ware): string =>
  'item' in ware.gives
    ? 'item'
    : 'unlock' in ware.gives
      ? 'unlock'
      : 'rank' in ware.gives
        ? 'rank'
        : 'run';

export function buildCurrenciesApi(deps: { ctx: ServerContext }): {
  reads: Record<string, Read>;
  actions: Record<string, Action>;
} {
  const { ctx } = deps;
  const found = (): Currencies | undefined =>
    ctx.world.services.get('currencies') as Currencies | undefined;
  const currencies = (): Currencies => {
    const one = found();
    if (!one) throw new HttpError(409, 'The currencies system is switched off.');
    return one;
  };
  const words = (value: unknown, what: string): string => {
    if (typeof value !== 'string' || value.trim() === '')
      throw new HttpError(400, `Say which ${what}.`);
    return value.trim();
  };
  /** Whose: a character by `serial`, or an account by its name. */
  const whoOf = (serial: unknown, account: unknown): Who => {
    if (serial !== undefined && serial !== null && serial !== '') {
      const n = Number(serial);
      if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, 'Say which, by its serial.');
      if (!ctx.world.characters.get(n))
        throw new HttpError(404, 'There is no character with that serial.');
      return n;
    }
    if (typeof account === 'string' && account.trim() !== '') return account.trim();
    throw new HttpError(400, 'Say whose: a character (`serial`) or an account (`account`).');
  };
  const whoOfQuery = (query: URLSearchParams): Who =>
    whoOf(query.get('serial') ?? undefined, query.get('account') ?? undefined);
  const whoOfBody = (body: Body): Who => whoOf(body['serial'], body['account']);
  const currencyOf = (name: string): Currency => {
    const one = currencies()
      .currencies()
      .find((c) => c.name.toLowerCase() === name.toLowerCase());
    if (!one) throw new HttpError(404, `There is no currency called ${name}.`);
    return one;
  };
  const numberOf = (value: unknown, what: string): number => {
    const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    if (typeof n !== 'number' || !Number.isFinite(n))
      throw new HttpError(400, `The ${what} is to be a number.`);
    return n;
  };
  /** Whether a value is a whole number of a currency's steps. */
  const onStep = (currency: Currency, value: number): boolean => {
    const steps = value / (currency.step ?? 1);
    return Math.abs(steps - Math.round(steps)) < 1e-6;
  };
  const whyOf = (body: Body, otherwise: string): string =>
    typeof body['why'] === 'string' && body['why'].trim() !== ''
      ? body['why'].trim().slice(0, 200)
      : otherwise;
  /** How an owner is said back: an account, or a character by name. */
  const ownerWords = (who: Who): string =>
    typeof who === 'string' ? `account ${who}` : (ctx.world.characters.get(who)?.name ?? 'them');
  const said = (problem: string | undefined): void => {
    if (!problem) return;
    throw new HttpError(
      problem.startsWith('There is no') || problem.includes(' has no ') ? 404 : 409,
      problem,
    );
  };

  const reads: Record<string, Read> = {
    '/api/currencies': () => {
      const service = found();
      if (!service) return { available: false, currencies: [], unlocks: [], shops: [] };
      return {
        available: true,
        currencies: service.currencies().map((currency) => {
          const holders = service.holders(currency.name);
          return {
            name: currency.name,
            title: currency.title ?? currency.name,
            scope: currency.scope,
            most: currency.most ?? null,
            step: currency.step ?? 1,
            history: currency.history ?? 50,
            graphic: currency.graphic ?? null,
            hue: currency.hue ?? null,
            file: currency.file ?? null,
            holders: holders.length,
            total: holders.reduce((sum, one) => sum + one.value, 0),
            top: holders.slice(0, 20).map((one) => ({
              name: one.name,
              account: one.holder.account ?? null,
              serial: one.holder.serial ?? null,
              value: one.value,
            })),
          };
        }),
        unlocks: service.sets().map((set) => ({
          name: set.name,
          title: set.title ?? set.name,
          scope: set.scope,
          file: set.file ?? null,
          entries: set.entries.map((entry) => ({
            key: entry.key,
            name: entry.name,
            group: entry.group ?? null,
            needs: entry.needs ?? null,
            requires: [...(entry.requires ?? [])],
            price: entry.price ?? null,
          })),
        })),
        shops: service.shops().map((shop) => ({
          name: shop.name,
          title: shop.title,
          currency: shop.currency,
          confirm: shop.confirm ?? false,
          refunds: shop.refunds ?? false,
          file: shop.file ?? null,
          wares: shop.wares.map((ware) => ({
            key: ware.key,
            name: ware.name,
            group: ware.group ?? 'Wares',
            price: ware.price,
            gives: givesOf(ware),
            most: 'rank' in ware.gives ? (ware.gives['rank'] as { most: number }).most : null,
            once: ware.once ?? false,
            requires: [...(ware.requires ?? [])],
            describe: ware.describe ?? null,
          })),
        })),
      };
    },
    '/api/currencies/of': (_admin, query) => {
      const who = whoOfQuery(query);
      const service = found();
      if (!service) return { available: false, balances: [], unlocks: [], ranks: [] };
      const whose = (scope: Scope): { whose: string; owner: string } | { error: string } => {
        const holder = service.holderOf(scope, who);
        if ('error' in holder) return holder;
        return holder.account !== undefined && scope !== 'character'
          ? { whose: 'account', owner: holder.account }
          : {
              whose: 'character',
              owner: ctx.world.characters.get(holder.serial ?? 0)?.name ?? String(holder.serial),
            };
      };
      return {
        available: true,
        account:
          typeof who === 'string' ? who : (ctx.scripts.engine.accountOfCharacter(who) ?? null),
        balances: service.currencies().map((currency) => {
          const owner = whose(currency.scope);
          return {
            currency: currency.name,
            title: currency.title ?? currency.name,
            scope: currency.scope,
            most: currency.most ?? null,
            step: currency.step ?? 1,
            file: currency.file ?? null,
            ...('error' in owner
              ? { value: null, error: owner.error }
              : { value: service.balance(currency.name, who), ...owner }),
          };
        }),
        unlocks: service.sets().map((set) => {
          const owner = whose(set.scope);
          return {
            set: set.name,
            title: set.title ?? set.name,
            scope: set.scope,
            file: set.file ?? null,
            ...('error' in owner
              ? { error: owner.error, entries: [] }
              : {
                  ...owner,
                  entries: service.standing(set.name, who).map((one) => ({
                    key: one.key,
                    name: one.name,
                    group: one.group ?? null,
                    open: one.open,
                    how: one.how ?? null,
                    ready: one.ready,
                    progress: one.progress ?? null,
                  })),
                }),
          };
        }),
        ranks: service.shops().flatMap((shop) => {
          const currency = service
            .currencies()
            .find((c) => c.name.toLowerCase() === shop.currency.toLowerCase());
          if (!currency || 'error' in whose(currency.scope)) return [];
          return shop.wares
            .filter((ware) => 'rank' in ware.gives)
            .map((ware) => ({
              shop: shop.name,
              shopTitle: shop.title,
              ware: ware.key,
              name: ware.name,
              rank: service.rank(shop.name, ware.key, who),
              spent: service.spent(shop.name, ware.key, who),
              most: (ware.gives['rank'] as { most: number }).most,
              refunds: shop.refunds ?? false,
              file: shop.file ?? null,
            }));
        }),
      };
    },
    '/api/currencies/history': (_admin, query) => {
      const currency = currencyOf(words(query.get('currency'), 'currency'));
      const who = whoOfQuery(query);
      return { currency: currency.name, changes: currencies().history(currency.name, who) };
    },
  };

  const actions: Record<string, Action> = {
    '/api/currencies/add': {
      run: (body, admin) => {
        const currency = currencyOf(words(body['currency'], 'currency'));
        const who = whoOfBody(body);
        const amount = numberOf(body['amount'], 'amount');
        if (!onStep(currency, amount))
          throw new HttpError(
            400,
            `${currency.name} is counted in steps of ${currency.step ?? 1}.`,
          );
        const now = currencies().balance(currency.name, who) + amount;
        if (now < 0)
          throw new HttpError(400, 'That would leave less than nothing: set it to none instead.');
        if (currency.most !== undefined && now > currency.most)
          throw new HttpError(400, `None may hold more than ${currency.most}.`);
        const done = currencies().add(
          currency.name,
          who,
          amount,
          whyOf(body, 'staff added'),
          admin,
        );
        if ('error' in done) said(done.error);
        const change = done as Change;
        return `${ownerWords(who)} has ${change.now} ${currency.title ?? currency.name} (${change.change >= 0 ? '+' : ''}${change.change}).`;
      },
    },
    '/api/currencies/set': {
      run: (body, admin) => {
        const currency = currencyOf(words(body['currency'], 'currency'));
        const who = whoOfBody(body);
        const value = numberOf(body['value'], 'value');
        if (!onStep(currency, value))
          throw new HttpError(
            400,
            `${currency.name} is counted in steps of ${currency.step ?? 1}.`,
          );
        if (value < 0) throw new HttpError(400, 'None may have less than nothing.');
        if (currency.most !== undefined && value > currency.most)
          throw new HttpError(400, `None may hold more than ${currency.most}.`);
        const done = currencies().set(currency.name, who, value, whyOf(body, 'staff set'), admin);
        if ('error' in done) said(done.error);
        return `${ownerWords(who)} has ${value} ${currency.title ?? currency.name}.`;
      },
    },
    '/api/currencies/grant': {
      run: (body, admin) => {
        const set = words(body['set'], 'set of unlocks');
        const key = words(body['key'], 'unlock');
        const who = whoOfBody(body);
        said(currencies().grant(set, key, who, admin));
        return `${key} is given to ${ownerWords(who)}.`;
      },
    },
    '/api/currencies/revoke': {
      run: (body, admin) => {
        const set = words(body['set'], 'set of unlocks');
        const key = words(body['key'], 'unlock');
        const who = whoOfBody(body);
        said(currencies().revoke(set, key, who, admin));
        return `${key} is taken back from ${ownerWords(who)}.`;
      },
    },
    '/api/currencies/refund': {
      run: (body, admin) => {
        const shop = words(body['shop'], 'shop');
        const ware =
          typeof body['ware'] === 'string' && body['ware'].trim() !== ''
            ? body['ware'].trim()
            : undefined;
        const who = whoOfBody(body);
        const done = currencies().refund(shop, ware, who, admin);
        if (typeof done !== 'number') {
          said(done.error);
          return '';
        }
        return `${ownerWords(who)} has ${done} back, the ranks given up.`;
      },
    },
    '/api/currencies/rank': {
      run: (body, admin) => {
        const shop = words(body['shop'], 'shop');
        const ware = words(body['ware'], 'ware');
        const who = whoOfBody(body);
        const count = numberOf(body['rank'], 'rank');
        const spent =
          body['spent'] === undefined || body['spent'] === null || body['spent'] === ''
            ? undefined
            : numberOf(body['spent'], 'spent');
        const problem = currencies().setRank(shop, ware, who, count, {
          by: admin,
          ...(spent !== undefined ? { spent } : {}),
        });
        if (problem?.startsWith('It is to be') || problem?.startsWith('What was spent'))
          throw new HttpError(400, problem);
        said(problem);
        return `${ownerWords(who)} has ${ware} at ${count}.`;
      },
    },
    '/api/currencies/give': {
      run: (body, admin) => {
        const shop = words(body['shop'], 'shop');
        const ware = words(body['ware'], 'ware');
        const who = whoOfBody(body);
        said(currencies().buyWare(shop, ware, who, { free: true, by: admin }));
        return `${ownerWords(who)} is given ${ware}, for nothing.`;
      },
    },
  };
  return { reads, actions };
}
