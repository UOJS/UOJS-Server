import type { Being } from '@uojs/server/scripting';
import { currenciesOf, declareUnlocks, type Currencies } from '../currencies/_api.ts';
import type { Game, GameHolder, GameRun } from './_api.ts';
import type { KeysStore, ProgressionWords } from './_progression.ts';

/**
 * Achievements: an account's record of what it has done over every run (kept
 * across runs, in its record of the game), the goals met from it, and the
 * titles it earns to wear after the name.
 *
 * The record is the game's own shape, from nothing (`zero`: every counter 0,
 * every map empty). It is read over its zero, so that a record kept before a
 * counter was added reads that counter as 0, and each map in it (`maps`) is a
 * copy: changing what is read changes nothing kept until it is kept again.
 * `update` reads it, lets the game change it, keeps it, and hands back what it
 * was and what it is now: from those two the goals newly met (`met`) and the
 * titles newly earned (`newTitles`), for the game's reckoning after a run.
 *
 * Goals are met from the record (`progress`: so far done of so many). With
 * `set`, they are a set of the shard's unlocks, so that staff see, give and
 * take them back on the panel's Currencies page, and one may be bought
 * outright (`buy`) for its price in the game's currency (`progression`'s):
 * open once earned, bought, given, or all open.
 *
 * Titles are earned from the record (`all`), and any more the game gives of
 * its own (`more`: a season's champions; listed first, so that a page of them
 * never leaves them out). The one worn is kept in the account's record
 * (`title`) unless the game keeps it elsewhere (`worn`: on the character), and
 * is shown after the name while the game's setting says so (`shown`). A game
 * wears titles through this or through the library's rewards (`rewards.titles`
 * of the game's spec), never both: each adds a title after the name.
 */

/** A goal, met from the record. */
export interface Goal<Rec> {
  key: string;
  name: string;
  /** What it takes, in words: "Slay 500 of the horde, over every run." */
  needs: string;
  graphic?: number;
  hue?: number;
  /** What buying it outright costs, in the set's currency: nothing for one that must be earned. */
  price?: number;
  /** How far along a record is, and how far it must go: met at the end. */
  progress(record: Rec): readonly [done: number, of: number];
}

/** Whether a record meets a goal: as far along as it must go (`progress`). */
export function goalMet<Rec>(record: Rec, goal: Pick<Goal<Rec>, 'progress'>): boolean {
  const [done, of] = goal.progress(record);
  return done >= of;
}

/** A title worn after the name, earned from the record. */
export interface Title<Rec> {
  key: string;
  /** As it is shown after the name: "the Survivor". */
  title: string;
  needs: string;
  earned(record: Rec): boolean;
}

/** A title as it stands for an account. */
export interface TitleStanding {
  key: string;
  title: string;
  needs: string;
  earned: boolean;
}

export interface AchievementsSpec<Rec extends object> {
  /** The record from nothing (every counter 0, every map {}). */
  zero: Rec;
  /** Fields that are maps, copied (not shared) as the record is read. */
  maps?: readonly (keyof Rec)[];
  /** Field of the account's record of the game holding it: "record" if not said. */
  field?: string;
  /** Goals met from the record. */
  goals?: readonly Goal<Rec>[];
  /** The goals as a set of the shard's unlocks: bought, earned or given by staff. */
  set?: {
    name: string;
    title: string;
    /** The currency a goal's price is in (the game's `progression` currency's name): none for sale if not said. */
    currency?: string;
    /** Everything open to them, whatever is met (a setting). */
    allOpen?(owner: string): boolean;
    /** Field of the account's record holding the keys bought or given: "bought" if not said. */
    field?: string;
    store?: KeysStore;
    /** What a goal says it takes, on the panel: its `needs` if not said. */
    needs?(goal: Goal<Rec>): string;
    /** The tab the goals are listed under. */
    group?: string;
  };
  /** Titles worn after the name, earned from the record (and any the game adds, `more`). */
  titles?: {
    all: readonly Title<Rec>[];
    /** The game's own, earned (a season's places): listed before those of the record. */
    more?(owner: string, who?: Being): readonly { key: string; title: string; needs?: string }[];
    /** Whether titles are shown after the name now (the game's setting). */
    shown(): boolean;
    /** Where the title worn is kept: the account's record (`field`) if not said. */
    worn?: {
      read(who: Being): string | undefined;
      write(who: Being, key: string | null): void;
    };
    /** Field of the account's record holding the title worn: "title" if not said. */
    field?: string;
  };
  /** What the game says of a goal bought, for its own API event: the library's `unlock-bought` if not given. */
  said?: { bought?(who: Being, key: string, cost: number): void };
  /** The game's own words for what cannot be bought. */
  words?: ProgressionWords;
  /** The game's file (`import.meta.url`), for the panel. */
  file?: string;
}

/** A goal as it stands for an account, for the game's pages. */
export interface GoalRow {
  key: string;
  name: string;
  needs: string;
  graphic?: number;
  hue?: number;
  done: number;
  of: number;
  open: boolean;
  price?: number;
}

export interface Achievements<Rec extends object> {
  /** An account's record, read over its zero, its maps copied: nothing kept, the zero's. */
  recordOf(owner: string | undefined): Rec;
  /** A record copied, its maps too. */
  copy(record: Rec): Rec;
  /** Changes an account's record and keeps it: what it was, and what it is now. */
  update(owner: string, change: (record: Rec) => void): { before: Rec; after: Rec };
  /** The goals met in `after` that were not in `before`: not those bought or given to the account, if said. */
  met(before: Rec, after: Rec, owner?: string): Goal<Rec>[];
  /** Every goal as it stands for an account. */
  progress(owner: string): GoalRow[];
  /** Whether a goal is open: met, bought, given, or all open. */
  open(owner: string, key: string): boolean;
  /** The goals bought or given (not met). */
  bought(owner: string): string[];
  /** Every title, the game's own first, and whether each is earned. */
  titlesOf(owner: string, who?: Being): TitleStanding[];
  /** The titles of the record earned in `after` and not in `before`. */
  newTitles(before: Rec, after: Rec): Title<Rec>[];
  /** Wears a title earned (or none, for null or ""): why not, or nothing. */
  wear(who: Being, key: string | null): string | undefined;
  /** The key of the title worn, if it is still earned. */
  wornKey(who: Being): string | undefined;
  /** The title worn, if still earned, as it is shown: whether or not titles are shown now. */
  titleOf(who: Being): string | undefined;
  /** Buys a goal outright, through the shard's unlocks: why not, or nothing. */
  buy(who: Being, key: string): string | undefined;
  /** Gives every goal, by staff: why not, or nothing. */
  grantAll(owner: string, by: string): string | undefined;
  /** The library's events it emits (none the game says itself through `said`). */
  readonly events: Readonly<Record<string, string>>;
}

/** Takes up a record, its goals and titles for a game. */
export function achievements<
  Rec extends object,
  R extends GameRun<H>,
  H extends GameHolder,
  O extends string,
>(g: Game<R, H, O>, spec: AchievementsSpec<Rec>): Achievements<Rec> {
  const { engine, shard } = g.tools;
  const field = spec.field ?? 'record';
  const maps = (spec.maps ?? []) as readonly string[];
  const goals = spec.goals ?? [];
  const set = spec.set;
  const titles = spec.titles;
  const words = spec.words ?? {};
  const label = `${g.spec.system} achievements`;
  const service = (): Currencies | undefined => currenciesOf(engine);
  const notRunning = words.notRunning ?? "The shard's currencies are not running.";
  const none = words.none ?? (() => 'There is no such thing.');
  const openAlready = words.open ?? ((name: string) => `${name} is open to you already.`);
  const toEarn =
    words.earned ??
    ((name: string, needs: string) => `${name} must be earned: ${needs.toLowerCase()}`);
  const short =
    words.short ??
    ((name: string, cost: number, have: number) =>
      `${name} costs ${cost} ${set?.currency ?? ''}; you have ${have}.`);

  type Kept = Record<string, unknown>;
  const keptOf = (owner: string): Kept => g.kept<Kept>(owner);
  const whoOf = (owner: string) => g.whoOf(owner);

  // ---- the record ----------------------------------------------------------------------------

  function copy(record: Rec): Rec {
    const one: Kept = { ...(record as Kept) };
    for (const name of maps) {
      const map = one[name];
      one[name] = map && typeof map === 'object' ? { ...(map as object) } : {};
    }
    return one as Rec;
  }
  function recordOf(owner: string | undefined): Rec {
    const kept = owner === undefined ? undefined : keptOf(owner)[field];
    return copy({
      ...spec.zero,
      ...(kept && typeof kept === 'object' ? (kept as Partial<Rec>) : {}),
    } as Rec);
  }
  function update(owner: string, change: (record: Rec) => void): { before: Rec; after: Rec } {
    const before = recordOf(owner);
    const after = copy(before);
    change(after);
    g.keep<Kept>(owner, { [field]: after });
    return { before, after: copy(after) };
  }

  // ---- the goals -----------------------------------------------------------------------------

  const goalOf = (key: string) => goals.find((one) => one.key === key);
  const isMet = (goal: Goal<Rec>, record: Rec): boolean => goalMet(record, goal);

  const keysField = set?.field ?? 'bought';
  const keysStore: KeysStore = set?.store ?? {
    read: (owner) => {
      const keys = keptOf(owner)[keysField];
      return Array.isArray(keys) ? (keys as string[]) : undefined;
    },
    write: (owner, keys) => g.keep<Kept>(owner, { [keysField]: keys }),
  };
  const bought = (owner: string): string[] =>
    set ? [...(engine.attempt(`${label} read`, () => keysStore.read(owner)) ?? [])] : [];
  const allOpen = (owner: string): boolean =>
    set?.allOpen !== undefined &&
    engine.attempt(`${label} allOpen`, () => set.allOpen!(owner)) === true;

  if (set)
    declareUnlocks({
      name: set.name,
      title: set.title,
      scope: 'account-else-character',
      entries: goals.map((goal) => ({
        key: goal.key,
        name: goal.name,
        ...(set.group !== undefined ? { group: set.group } : {}),
        needs: set.needs ? set.needs(goal) : goal.needs,
        ...(goal.price !== undefined && set.currency !== undefined
          ? { price: { currency: set.currency, amount: goal.price } }
          : {}),
        // Earned by what the account has done, over every run.
        earned: (holder) => isMet(goal, recordOf(g.ownerOfHolder(holder))),
        progress: (holder) => goal.progress(recordOf(g.ownerOfHolder(holder))),
        ...(goal.graphic !== undefined ? { graphic: goal.graphic } : {}),
        ...(goal.hue !== undefined ? { hue: goal.hue } : {}),
      })),
      allOpen: (holder) => {
        const owner = g.ownerOfHolder(holder);
        return owner !== undefined && allOpen(owner);
      },
      store: {
        read: (holder) => {
          const owner = g.ownerOfHolder(holder);
          return owner === undefined ? undefined : bought(owner);
        },
        write: (holder, keys) => {
          const owner = g.ownerOfHolder(holder);
          if (owner !== undefined) keysStore.write(owner, keys);
        },
      },
      ...(spec.file !== undefined ? { file: spec.file } : {}),
    });

  function open(owner: string, key: string): boolean {
    const goal = goalOf(key);
    if (!goal) return false;
    const running = set && service();
    if (set && running) return running.isOpen(set.name, key, whoOf(owner));
    return allOpen(owner) || bought(owner).includes(key) || isMet(goal, recordOf(owner));
  }

  function met(before: Rec, after: Rec, owner?: string): Goal<Rec>[] {
    const given = owner === undefined ? [] : bought(owner);
    return goals.filter((goal) => {
      if (given.includes(goal.key)) return false;
      const [was, of] = goal.progress(before);
      const [is] = goal.progress(after);
      return was < of && is >= of;
    });
  }

  function progress(owner: string): GoalRow[] {
    const record = recordOf(owner);
    return goals.map((goal) => {
      const [done, of] = goal.progress(record);
      return {
        key: goal.key,
        name: goal.name,
        needs: goal.needs,
        ...(goal.graphic !== undefined ? { graphic: goal.graphic } : {}),
        ...(goal.hue !== undefined ? { hue: goal.hue } : {}),
        done,
        of,
        open: open(owner, goal.key),
        ...(goal.price !== undefined ? { price: goal.price } : {}),
      };
    });
  }

  function buy(who: Being, key: string): string | undefined {
    const goal = goalOf(key);
    if (!set || !goal) return none(key);
    const running = service();
    if (!running) return notRunning;
    const owner = g.ownerOf(who);
    if (open(owner, key)) return openAlready(goal.name);
    if (goal.price === undefined || set.currency === undefined)
      return toEarn(goal.name, goal.needs);
    const have = running.balance(set.currency, who);
    if (have < goal.price) return short(goal.name, goal.price, have);
    const problem = running.buy(set.name, key, who);
    if (problem) return problem;
    if (spec.said?.bought) spec.said.bought(who, key, goal.price);
    else
      shard.emit('unlock-bought', {
        serial: who.serial,
        name: who.name,
        unlock: key,
        cost: goal.price,
      });
    return undefined;
  }

  function grantAll(owner: string, by: string): string | undefined {
    if (!set) return none('');
    const running = service();
    if (!running) return notRunning;
    // Given by staff, as the shard's unlocks say: each may be taken back again on the panel.
    for (const goal of goals) running.grant(set.name, goal.key, whoOf(owner), by);
    return undefined;
  }

  // ---- titles --------------------------------------------------------------------------------

  const titleField = titles?.field ?? 'title';
  const worn = titles?.worn ?? {
    read: (who: Being) => {
      const key = keptOf(g.ownerOf(who))[titleField];
      return typeof key === 'string' ? key : undefined;
    },
    write: (who: Being, key: string | null) => g.keep<Kept>(g.ownerOf(who), { [titleField]: key }),
  };

  function titlesOf(owner: string, who?: Being): TitleStanding[] {
    if (!titles) return [];
    const record = recordOf(owner);
    const more = titles.more
      ? (engine.attempt(`${label} more titles`, () => titles.more!(owner, who)) ?? [])
      : [];
    return [
      ...more.map((one) => ({
        key: one.key,
        title: one.title,
        needs: one.needs ?? '',
        earned: true,
      })),
      ...titles.all.map((one) => ({
        key: one.key,
        title: one.title,
        needs: one.needs,
        earned: one.earned(record),
      })),
    ];
  }
  const newTitles = (before: Rec, after: Rec): Title<Rec>[] =>
    (titles?.all ?? []).filter((one) => one.earned(after) && !one.earned(before));

  function wear(who: Being, key: string | null): string | undefined {
    if (!titles) return none(key ?? '');
    if (key === null || key === '') {
      worn.write(who, null);
      return undefined;
    }
    const title = titlesOf(g.ownerOf(who), who).find((one) => one.key === key && one.earned);
    if (!title) return 'You have not earned that title.';
    worn.write(who, key);
    return undefined;
  }
  function wornTitle(who: Being): TitleStanding | undefined {
    if (!titles) return undefined;
    const key = worn.read(who);
    if (typeof key !== 'string' || key === '') return undefined;
    return titlesOf(g.ownerOf(who), who).find((one) => one.key === key && one.earned);
  }

  if (titles)
    g.tools.nameAs((who) => {
      if (!titles.shown() || !who.isPlayer) return undefined;
      const title = wornTitle(who)?.title;
      return title ? { after: title } : undefined;
    });

  // The goals and titles counted in the `game` read, for the panel's Games page; nothing to say of
  // a game that keeps only a record (Siege's), whose rewards are the library's.
  g.part({
    name: 'achievements',
    about: () =>
      goals.length > 0 || titles || set
        ? {
            goals: goals.length,
            titles: titles?.all.length ?? 0,
            ...(set ? { unlocks: { name: set.name, title: set.title } } : {}),
          }
        : null,
  });

  const events: Record<string, string> = {};
  if (set && set.currency !== undefined && !spec.said?.bought)
    events['unlock-bought'] = 'A goal bought outright (`serial`, `name`, `unlock`, `cost`).';

  return {
    recordOf,
    copy,
    update,
    met,
    progress,
    open,
    bought,
    titlesOf,
    newTitles,
    wear,
    wornKey: (who) => wornTitle(who)?.key,
    titleOf: (who) => wornTitle(who)?.title,
    buy,
    grantAll,
    events,
  };
}
