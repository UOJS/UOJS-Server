/**
 * What a spawner may be told beyond the one kind, count, spot, range and
 * respawn time every spawner has: several kinds and items by weight, packs
 * that come together, a random wait between a least and a most, waves and
 * stages, an area of rectangles, the hours and seasons it keeps, a trigger
 * when someone comes near, sleeping while nobody is near, and what it says as
 * it spawns. Plain data, checked by `checkSpawnerSpec` wherever it comes in
 * (the panel, the API, a command, a file): no word of it is ever run as code.
 *
 * A spawner with no spec keeps its one kind, as spawners always have.
 */

/** One thing a spawner may make: a creature by its kind, or (with `item`) an item by its kind or graphic. */
export interface SpawnEntry {
  kind: string;
  /** An item, not a creature: `kind` is an item kind's name, or a graphic as a number in words ("0x0eed"). */
  item?: boolean;
  /** Its share of the picks among those not yet at their most: 1 if not said. */
  weight?: number;
  /** The most of it out at once: the spawner's count if not said. */
  max?: number;
  /** A creature's or an item's colour, in place of its kind's. */
  hue?: number;
  /** A name in place of its kind's. */
  name?: string;
  /** A creature's title, said after its name. */
  title?: string;
  /** Entries of one pack (a number above 0) come all together, within the spawner's `packRange` of one spot. */
  pack?: number;
  /** In a spawner of stages, the stage it belongs to, the first being 0. */
  stage?: number;
  /** Words handed to the creature's script as its making's (an Eodon tribesman's tribe). */
  args?: string[];
  /** Kept, but not made. */
  off?: boolean;
}

/** How a spawner fills: as they fall, all at once again when all are gone, or stage after stage. */
export type SpawnMode = 'steady' | 'wave' | 'stages';

/** A stage of a spawner of stages: how many of its creatures must be killed to go on, and how long it waits unkilled before falling back. */
export interface SpawnStage {
  kills: number;
  /** Minutes with no kill after which it begins again from the first stage (or `resetTo`): never if not said. */
  resetMinutes?: number;
  /** The stage it falls back to: the first if not said. */
  resetTo?: number;
  /** What is left of this stage is taken away when the next begins. */
  clear?: boolean;
}

/** A rectangle of the map, its corners included. */
export interface SpawnRect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** What a spawner says or shows at a moment: words over its spot, a sound, a sparkle. */
export interface SpawnCue {
  message?: string;
  sound?: number;
  /** An effect's graphic, played at the spot. */
  effect?: number;
}

export interface SpawnerSpec {
  /** Its own name for files: the same on every shard it is copied to, so that importing it again changes it rather than adding another. Given when it is made. */
  uid?: string;
  /** What staff call it. */
  name?: string;
  notes?: string;
  tags?: string[];
  /** Where it came from: "staff", "world" (the world's spawns), or a system's name. */
  source?: string;
  /** Kept, but making nothing. */
  off?: boolean;
  /** What it makes, in place of its one kind. */
  entries?: SpawnEntry[];
  /** A named spawn group, in place of its entries. */
  group?: string;
  /** The least and the most it waits, in seconds, before making another: its respawn time if not said. */
  minDelay?: number;
  maxDelay?: number;
  /** How many it may make at once when it is due: 1 if not said. */
  perSpawn?: number;
  mode?: SpawnMode;
  /** A spawner of stages' stages, by number. */
  stages?: SpawnStage[];
  /** Where it places, in place of the square of its range: rectangles, each picked by its size. */
  rects?: SpawnRect[];
  /** The lowest and highest height it places at: a floor of a dungeon of several. */
  zMin?: number;
  zMax?: number;
  /** Land (the default), water (sea creatures), or both. */
  surface?: 'land' | 'water' | 'both';
  /** How far its creatures may go from the spawner: from where each appeared, by its range, if not said. */
  wander?: number;
  /** How near to one another a pack appears: 2 if not said. */
  packRange?: number;
  /** The hours it keeps, in minutes of the day (from may be after to, over midnight), by the shard's clock or the game's. */
  hours?: { from: number; to: number; clock?: 'shard' | 'game' };
  /** A season of the calendar it keeps (the schedule's), by name. */
  season?: string;
  /** Spawns only when a player comes within range: then once, until all are gone and it has cooled down. */
  trigger?: {
    range: number;
    /** Seconds before it may be triggered again: 0 if not said. */
    cooldown?: number;
    /** Staff and creatures trigger it too, not only players. */
    anyone?: boolean;
    /** What the one who set it off is told, over them. */
    message?: string;
    sound?: number;
  };
  /** Seconds after it spawns that what it made is taken away again. */
  duration?: number;
  /** Empties while no player is within so many tiles (true: 32), and fills again when one comes. */
  sleep?: boolean | number;
  /** Said or shown as it spawns. */
  onSpawn?: SpawnCue;
}

/** The most a spawner keeps at once, and the most of anything in its spec. */
export const SPAWNER_LIMITS = {
  count: 200,
  range: 300,
  entries: 40,
  delaySeconds: 7 * 24 * 3600,
  perSpawn: 50,
  stages: 20,
  rects: 20,
  triggerRange: 30,
  sleepRange: 64,
  duration: 7 * 24 * 3600,
  words: 200,
  tags: 12,
} as const;

/** What a check found: the spec as it is to be kept, or why it will not do. */
export type SpecCheck = { spec: SpawnerSpec } | { problem: string };

/**
 * Checks a spawner's spec as it comes in, and gives it back as it is to be
 * kept: every number within its bounds and whole where it must be, every
 * word within its length, nothing unknown kept. `known` says whether a
 * creature kind (or, with `item`, an item kind or graphic) exists; `group`
 * whether a named spawn group does.
 */
export function checkSpawnerSpec(
  given: unknown,
  known: (kind: string, item: boolean) => boolean,
  group: (name: string) => boolean = () => false,
): SpecCheck {
  if (given === undefined || given === null) return { spec: {} };
  if (typeof given !== 'object' || Array.isArray(given))
    return { problem: 'A spawner is described by a record.' };
  const g = given as Record<string, unknown>;
  const spec: SpawnerSpec = {};
  const L = SPAWNER_LIMITS;
  const problem = (why: string): SpecCheck => ({ problem: why });
  const words = (value: unknown, what: string, most: number = L.words): string | undefined => {
    if (value === undefined || value === null || value === '') return undefined;
    if (typeof value !== 'string') throw new SpecError(`${what} must be words.`);
    const said = value.trim();
    if (said.length > most) throw new SpecError(`${what} may be at most ${most} letters.`);
    return said || undefined;
  };
  const number = (
    value: unknown,
    what: string,
    least: number,
    most: number,
    whole = true,
  ): number | undefined => {
    if (value === undefined || value === null || value === '') return undefined;
    const n = typeof value === 'string' ? Number(value) : value;
    if (typeof n !== 'number' || !Number.isFinite(n))
      throw new SpecError(`${what} must be a number.`);
    if (whole && !Number.isInteger(n)) throw new SpecError(`${what} must be a whole number.`);
    if (n < least || n > most) throw new SpecError(`${what} must be from ${least} to ${most}.`);
    return n;
  };
  const truth = (value: unknown, what: string): boolean | undefined => {
    if (value === undefined || value === null) return undefined;
    if (typeof value !== 'boolean') throw new SpecError(`${what} must be true or false.`);
    return value;
  };
  const cue = (value: unknown, what: string): SpawnCue | undefined => {
    if (value === undefined || value === null) return undefined;
    if (typeof value !== 'object') throw new SpecError(`${what} must be a record.`);
    const c = value as Record<string, unknown>;
    const made: SpawnCue = {};
    const message = words(c['message'], `${what}'s message`);
    const sound = number(c['sound'], `${what}'s sound`, 0, 0xffff);
    const effect = number(c['effect'], `${what}'s effect`, 0, 0xffff);
    if (message !== undefined) made.message = message;
    if (sound !== undefined) made.sound = sound;
    if (effect !== undefined) made.effect = effect;
    return Object.keys(made).length > 0 ? made : undefined;
  };
  try {
    const uid = words(g['uid'], 'Its file name', 64);
    if (uid !== undefined) {
      if (!/^[A-Za-z0-9_.:-]+$/.test(uid))
        return problem('Its file name may be letters, digits, and - _ . : only.');
      spec.uid = uid;
    }
    const name = words(g['name'], 'Its name', 80);
    const notes = words(g['notes'], 'Its notes', 2000);
    const source = words(g['source'], 'Where it came from', 40);
    if (name) spec.name = name;
    if (notes) spec.notes = notes;
    if (source) spec.source = source;
    if (g['tags'] !== undefined) {
      if (!Array.isArray(g['tags'])) return problem('Its tags must be a list of words.');
      const tags = [
        ...new Set(g['tags'].map((one, i) => words(one, `Tag ${i + 1}`, 40)).filter(Boolean)),
      ] as string[];
      if (tags.length > L.tags) return problem(`It may have at most ${L.tags} tags.`);
      if (tags.length > 0) spec.tags = tags;
    }
    const off = truth(g['off'], 'Off');
    if (off) spec.off = true;

    if (g['entries'] !== undefined) {
      if (!Array.isArray(g['entries'])) return problem('Its entries must be a list.');
      if (g['entries'].length > L.entries)
        return problem(`It may have at most ${L.entries} entries.`);
      const entries: SpawnEntry[] = [];
      for (const [i, one] of g['entries'].entries()) {
        const at = `Entry ${i + 1}`;
        if (!one || typeof one !== 'object') return problem(`${at} must be a record.`);
        const e = one as Record<string, unknown>;
        const item = truth(e['item'], `${at}'s item`) === true;
        const kind = words(e['kind'], `${at}'s kind`, 80)?.toLowerCase();
        if (!kind) return problem(`${at} needs a kind.`);
        if (!known(kind, item))
          return problem(`${at}: there is no ${item ? 'item' : 'creature'} kind "${kind}".`);
        const entry: SpawnEntry = { kind };
        if (item) entry.item = true;
        const weight = number(e['weight'], `${at}'s weight`, 0, 1000, false);
        const max = number(e['max'], `${at}'s most`, 0, L.count);
        const hue = number(e['hue'], `${at}'s hue`, 0, 0xffff);
        const entryName = words(e['name'], `${at}'s name`, 80);
        const title = words(e['title'], `${at}'s title`, 80);
        const pack = number(e['pack'], `${at}'s pack`, 0, 100);
        const stage = number(e['stage'], `${at}'s stage`, 0, L.stages - 1);
        if (weight !== undefined && weight !== 1) entry.weight = weight;
        if (max !== undefined) entry.max = max;
        if (hue !== undefined) entry.hue = hue;
        if (entryName) entry.name = entryName;
        if (title) entry.title = title;
        if (pack) entry.pack = pack;
        if (stage !== undefined) entry.stage = stage;
        if (e['args'] !== undefined) {
          if (!Array.isArray(e['args']) || e['args'].length > 8)
            return problem(`${at}'s words for its script must be a list of at most 8.`);
          const args = e['args'].map((arg, j) => words(arg, `${at}'s word ${j + 1}`, 80) ?? '');
          if (args.length > 0) entry.args = args;
        }
        if (truth(e['off'], `${at}'s off`)) entry.off = true;
        entries.push(entry);
      }
      if (entries.length > 0) spec.entries = entries;
    }
    const groupName = words(g['group'], 'Its spawn group', 80);
    if (groupName) {
      if (!group(groupName)) return problem(`There is no spawn group "${groupName}".`);
      spec.group = groupName;
    }

    const minDelay = number(g['minDelay'], 'The least wait', 0, L.delaySeconds);
    const maxDelay = number(g['maxDelay'], 'The most wait', 0, L.delaySeconds);
    if (minDelay !== undefined && maxDelay !== undefined && minDelay > maxDelay)
      return problem('The least wait must be no more than the most.');
    if (minDelay !== undefined) spec.minDelay = minDelay;
    if (maxDelay !== undefined) spec.maxDelay = maxDelay;
    const perSpawn = number(g['perSpawn'], 'How many at once', 1, L.perSpawn);
    if (perSpawn !== undefined && perSpawn !== 1) spec.perSpawn = perSpawn;

    if (g['mode'] !== undefined) {
      if (g['mode'] !== 'steady' && g['mode'] !== 'wave' && g['mode'] !== 'stages')
        return problem('Its mode must be steady, wave or stages.');
      if (g['mode'] !== 'steady') spec.mode = g['mode'];
    }
    if (g['stages'] !== undefined) {
      if (!Array.isArray(g['stages']) || g['stages'].length > L.stages)
        return problem(`Its stages must be a list of at most ${L.stages}.`);
      spec.stages = g['stages'].map((one, i) => {
        const s = (one ?? {}) as Record<string, unknown>;
        const stage: SpawnStage = {
          kills: number(s['kills'], `Stage ${i + 1}'s kills`, 0, 10_000) ?? 0,
        };
        const reset = number(s['resetMinutes'], `Stage ${i + 1}'s reset`, 0, 7 * 24 * 60);
        const to = number(s['resetTo'], `Stage ${i + 1}'s fallback`, 0, L.stages - 1);
        if (reset) stage.resetMinutes = reset;
        if (to) stage.resetTo = to;
        if (truth(s['clear'], `Stage ${i + 1}'s clear`)) stage.clear = true;
        return stage;
      });
    }
    if (spec.mode === 'stages') {
      const highest = Math.max(0, ...(spec.entries ?? []).map((one) => one.stage ?? 0));
      if ((spec.stages?.length ?? 0) < highest + 1)
        return problem(
          `Its entries go to stage ${highest + 1}: say how many kills each stage needs.`,
        );
    }

    if (g['rects'] !== undefined) {
      if (!Array.isArray(g['rects']) || g['rects'].length > L.rects)
        return problem(`Its areas must be a list of at most ${L.rects} rectangles.`);
      const rects = g['rects'].map((one, i) => {
        const r = (one ?? {}) as Record<string, unknown>;
        const at = `Area ${i + 1}`;
        const x1 = number(r['x1'], `${at}'s x1`, 0, 10_000);
        const y1 = number(r['y1'], `${at}'s y1`, 0, 10_000);
        const x2 = number(r['x2'], `${at}'s x2`, 0, 10_000);
        const y2 = number(r['y2'], `${at}'s y2`, 0, 10_000);
        if (x1 === undefined || y1 === undefined || x2 === undefined || y2 === undefined)
          throw new SpecError(`${at} needs all four corners.`);
        return {
          x1: Math.min(x1, x2),
          y1: Math.min(y1, y2),
          x2: Math.max(x1, x2),
          y2: Math.max(y1, y2),
        };
      });
      if (rects.length > 0) spec.rects = rects;
    }
    const zMin = number(g['zMin'], 'The lowest height', -128, 127);
    const zMax = number(g['zMax'], 'The highest height', -128, 127);
    if (zMin !== undefined && zMax !== undefined && zMin > zMax)
      return problem('The lowest height must be no more than the highest.');
    if (zMin !== undefined) spec.zMin = zMin;
    if (zMax !== undefined) spec.zMax = zMax;
    if (g['surface'] !== undefined) {
      if (g['surface'] !== 'land' && g['surface'] !== 'water' && g['surface'] !== 'both')
        return problem('Its surface must be land, water or both.');
      if (g['surface'] !== 'land') spec.surface = g['surface'];
    }
    const wander = number(g['wander'], 'How far they wander', 0, L.range);
    if (wander !== undefined) spec.wander = wander;
    const packRange = number(g['packRange'], 'How near a pack appears', 0, 20);
    if (packRange !== undefined) spec.packRange = packRange;

    if (g['hours'] !== undefined && g['hours'] !== null) {
      const h = g['hours'] as Record<string, unknown>;
      const from = number(h['from'], 'The hours it begins', 0, 24 * 60 - 1);
      const to = number(h['to'], 'The hours it ends', 0, 24 * 60);
      if (from === undefined || to === undefined)
        return problem('Its hours need a start and an end.');
      if (h['clock'] !== undefined && h['clock'] !== 'shard' && h['clock'] !== 'game')
        return problem("Its hours' clock must be shard or game.");
      spec.hours = { from, to, ...(h['clock'] === 'game' ? { clock: 'game' as const } : {}) };
    }
    const season = words(g['season'], 'Its season', 80);
    if (season) spec.season = season;

    if (g['trigger'] !== undefined && g['trigger'] !== null) {
      const t = g['trigger'] as Record<string, unknown>;
      const range = number(t['range'], "The trigger's range", 1, L.triggerRange);
      if (range === undefined) return problem('A trigger needs a range.');
      const cooldown = number(t['cooldown'], "The trigger's cooldown", 0, L.delaySeconds);
      const message = words(t['message'], "The trigger's message");
      const sound = number(t['sound'], "The trigger's sound", 0, 0xffff);
      spec.trigger = {
        range,
        ...(cooldown ? { cooldown } : {}),
        ...(truth(t['anyone'], "The trigger's anyone") ? { anyone: true } : {}),
        ...(message ? { message } : {}),
        ...(sound !== undefined ? { sound } : {}),
      };
    }
    const duration = number(g['duration'], 'How long it lasts', 1, L.duration);
    if (duration !== undefined) spec.duration = duration;
    if (g['sleep'] !== undefined && g['sleep'] !== false && g['sleep'] !== null) {
      if (g['sleep'] === true) spec.sleep = true;
      else
        spec.sleep =
          number(g['sleep'], 'How near a player keeps it awake', 1, L.sleepRange) ?? true;
    }
    const onSpawn = cue(g['onSpawn'], 'What it says as it spawns');
    if (onSpawn) spec.onSpawn = onSpawn;
  } catch (error) {
    if (error instanceof SpecError) return problem(error.message);
    throw error;
  }
  return { spec };
}

class SpecError extends Error {}

/** A spawner's whole spec as it acts: its own, with its one kind as its entry where it says none. */
export function effectiveEntries(
  record: { kind: string; spec?: SpawnerSpec },
  groupEntries: (name: string) => readonly SpawnEntry[] | undefined = () => undefined,
): SpawnEntry[] {
  const spec = record.spec;
  if (spec?.group) return [...(groupEntries(spec.group) ?? [])];
  if (spec?.entries && spec.entries.length > 0) return spec.entries;
  return [{ kind: record.kind }];
}

/** The most a spawner sleeps at, said as `sleep: true`. */
export const SLEEP_RANGE = 32;
