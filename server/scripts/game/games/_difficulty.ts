import type { Game, GameHolder, GameRun } from './_api.ts';

/**
 * Difficulty: a game gone back to, harder. Levels from 0 to the most, each opened by beating the
 * one below, on each track the game has (a field, a keep, a mode: one track if the game has no
 * more). Each level makes the game's named numbers so much more (the horde's health, the harm it
 * does, the rewards) or so much less (what mends one), in proportion; and modifiers chosen beside
 * it (a giant horde, no mending) change them further.
 *
 * A game takes it up once, as it begins (`difficulty(g, spec)`), chooses a run's level as it begins
 * (`choose`), and asks it for each number as it works it out (`factor`, `amount`). What is beaten is
 * kept for each account: in what the game keeps of it, under `difficulty`, unless the game keeps
 * it in its own record (`store`).
 */

/** What each level adds to a number: so much in proportion, held within its bounds. */
export interface DifficultyEach {
  /** So much more for each level (less, below 0). */
  each: number;
  /** Never less than this, nor more than that, in proportion. Never below 0 whatever is said. */
  least?: number;
  most?: number;
  /** What the number is, in the level's words: "the horde". Left out of the words if not said, where another is. */
  say?: string;
}

/** A modifier chosen beside the level: a twist on the game. */
export interface DifficultyModifier {
  name: string;
  /** What it does, in a few words. */
  about: string;
  /** The numbers it changes, each times so much: { toughness: 2 }. */
  scale?: Readonly<Record<string, number>>;
}

export interface DifficultySpec {
  /** The highest level. */
  most: number;
  /** A level's name: "Heat 3". "Level 3" if not said. */
  name?(level: number): string;
  /** What each level does to each of the game's numbers, by its key: { toughness: 0.2 }. */
  per: Readonly<Record<string, number | DifficultyEach>>;
  /** A level in words. If not said, its name and what it does: "Heat 3: the horde +60%, soul shards +75%". */
  words?(level: number): string;
  /** The modifiers a run may have beside its level, by key. */
  modifiers?: Readonly<Record<string, DifficultyModifier>>;
  /**
   * Where the highest level beaten is kept, for an account and a track: nothing for none beaten, not
   * even the first. What the game keeps of the account, under `difficulty`, if not said.
   */
  store?: {
    best(owner: string, track: string): number | undefined;
    set(owner: string, track: string, level: number): void;
  };
  /** Every level open to everyone (a setting of the game's). */
  all?(): boolean;
}

/** What a run is played at. */
export interface DifficultyOf {
  level: number;
  modifiers: readonly string[];
}

export interface Difficulty<R> {
  /** The highest level open to an account on a track: 0 until the track is beaten. */
  open(owner: string, track?: string): number;
  /** The highest level open, from the highest beaten (nothing: none beaten). */
  openFrom(best: number | undefined): number;
  /** The highest level an account has beaten on a track: nothing for none. */
  best(owner: string, track?: string): number | undefined;
  /** Sets the highest level an account has beaten on a track (staff's say). */
  setBest(owner: string, track: string, level: number): void;
  /** A run's level and modifiers, as it begins: whether the level is open to its party is the game's to ask (`open`). */
  choose(run: R, level: number, modifiers?: readonly string[]): void;
  /** What a run is played at: level 0 and no modifiers if never chosen. */
  of(run: R): DifficultyOf;
  level(run: R): number;
  /** Whether a run has a modifier. */
  has(run: R, modifier: string): boolean;
  /**
   * What a run's level and modifiers make of a number, in proportion: 1 and so much for each level
   * (held within its bounds), times each modifier's. `level` or `modifiers` for that alone.
   */
  factor(run: R, key: string, which?: 'all' | 'level' | 'modifiers'): number;
  /** So much for each level, as it is: a chance, or a share more (the soul shards a run earns). */
  amount(run: R, key: string): number;
  /** A level beaten on a track by those who beat it: those for whom it opened a level not open before. */
  beaten(owners: readonly string[], track: string, level: number): string[];
  name(level: number): string;
  words(level: number): string;
  /** A modifier's name and words, by key. */
  modifier(key: string): DifficultyModifier | undefined;
  /** A run's level and modifiers in a few words, for results and the Halls: "Heat 3, Giants". Empty at level 0 with none. */
  label(run: R): string;
}

/** What the library keeps of an account for difficulty: the highest level beaten on each track. */
interface DifficultyKept {
  difficulty?: Record<string, number>;
}

const eachOf = (per: number | DifficultyEach | undefined): DifficultyEach =>
  typeof per === 'number' ? { each: per } : (per ?? { each: 0 });

/** What a level alone makes of a number, by its key: 1 and so much for each level, held within its bounds. */
function levelFactorOf(spec: Pick<DifficultySpec, 'per'>, level: number, key: string): number {
  const per = eachOf(spec.per[key]);
  const raw = 1 + level * per.each;
  return Math.max(0, per.least ?? 0, Math.min(per.most ?? Infinity, raw));
}

/**
 * A level in words, from the spec alone (what a game's `difficulty(g, spec).words` says), for words
 * wanted where the game is not to hand, as a window's preview: "Heat 3: the horde +60%, soul shards +75%".
 */
/** The highest level open, from the highest beaten (nothing: none beaten), up to the most. */
export const levelOpen = (most: number, best: number | undefined): number =>
  best === undefined ? 0 : Math.min(most, Math.max(0, best) + 1);

export function difficultyWords(
  spec: Pick<DifficultySpec, 'name' | 'per' | 'words'>,
  level: number,
): string {
  if (spec.words) return spec.words(level);
  const name = spec.name?.(level) ?? `Level ${level}`;
  const entries = Object.entries(spec.per).map(([key, per]) => [key, eachOf(per)] as const);
  const said = entries.some(([, per]) => per.say !== undefined)
    ? entries.filter(([, per]) => per.say !== undefined)
    : entries;
  const changes = said.flatMap(([key, per]) => {
    const raw = level * per.each;
    const held = levelFactorOf(spec, level, key);
    const shown = Math.round((held === 1 + raw ? raw : held - 1) * 100);
    return shown === 0 ? [] : [`${per.say ?? key} ${shown > 0 ? '+' : '-'}${Math.abs(shown)}%`];
  });
  return changes.length > 0 ? `${name}: ${changes.join(', ')}` : name;
}

/** Takes up difficulty for a game's runs. Call it once, as the game begins. */
export function difficulty<R extends GameRun<H>, H extends GameHolder, O extends string>(
  g: Game<R, H, O>,
  spec: DifficultySpec,
): Difficulty<R> {
  const runs = new WeakMap<R, DifficultyOf>();
  const most = Math.max(0, Math.floor(spec.most));
  const store = spec.store ?? {
    best: (owner: string, track: string): number | undefined =>
      g.kept<DifficultyKept>(owner).difficulty?.[track],
    set: (owner: string, track: string, level: number): void =>
      g.keep<DifficultyKept>(owner, {
        difficulty: { ...g.kept<DifficultyKept>(owner).difficulty, [track]: level },
      }),
  };
  const clamp = (level: number): number => Math.max(0, Math.min(most, Math.floor(level)));

  const openFrom = (best: number | undefined): number => levelOpen(most, best);
  const best = (owner: string, track = ''): number | undefined => store.best(owner, track);
  const open = (owner: string, track = ''): number =>
    spec.all?.() ? most : openFrom(best(owner, track));

  const of = (run: R): DifficultyOf => runs.get(run) ?? { level: 0, modifiers: [] };

  function factor(run: R, key: string, which: 'all' | 'level' | 'modifiers' = 'all'): number {
    const { level, modifiers } = of(run);
    let made = which === 'modifiers' ? 1 : levelFactorOf(spec, level, key);
    if (which !== 'level')
      for (const one of modifiers) made *= spec.modifiers?.[one]?.scale?.[key] ?? 1;
    return made;
  }

  const name = (level: number): string => spec.name?.(level) ?? `Level ${level}`;
  const words = (level: number): string => difficultyWords(spec, level);

  function label(run: R): string {
    const { level, modifiers } = of(run);
    return [
      ...(level > 0 ? [name(level)] : []),
      ...modifiers.map((key) => spec.modifiers?.[key]?.name ?? key),
    ].join(', ');
  }

  function beaten(owners: readonly string[], track: string, level: number): string[] {
    const at = clamp(level);
    const opened: string[] = [];
    for (const owner of new Set(owners)) {
      const before = store.best(owner, track);
      const openBefore = openFrom(before);
      if (before === undefined || at > before) store.set(owner, track, at);
      if (openFrom(store.best(owner, track)) > openBefore) opened.push(owner);
    }
    return opened;
  }

  g.part({
    name: 'difficulty',
    line: (run) => label(run) || null,
    view: (run) => {
      const { level, modifiers } = of(run);
      return { level, name: name(level), modifiers: [...modifiers] };
    },
    ended: (run) => void runs.delete(run),
  });

  return {
    open,
    openFrom,
    best,
    setBest: (owner, track, level) => store.set(owner, track, clamp(level)),
    choose: (run, level, modifiers = []) =>
      void runs.set(run, {
        level: clamp(level),
        modifiers: [...new Set(modifiers)].filter((key) => spec.modifiers?.[key] !== undefined),
      }),
    of,
    level: (run) => of(run).level,
    has: (run, modifier) => of(run).modifiers.includes(modifier),
    factor,
    amount: (run, key) => of(run).level * eachOf(spec.per[key]).each,
    beaten,
    name,
    words,
    modifier: (key) => spec.modifiers?.[key],
    label,
  };
}
