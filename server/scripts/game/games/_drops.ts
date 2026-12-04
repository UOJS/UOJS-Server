import type { Being, Spot, Thing } from '@uojs/server/scripting';
import type { Game, GameHolder, GameRun } from './_api.ts';
import { apart } from './_area.ts';

/**
 * Drops: things laid on a run's field to be picked up by walking over them
 * (or by coming within reach of them): gems scattered about, what one of the
 * horde leaves as it dies, what a crate holds. Each kind is the game's own:
 * what it is made as, what it is worth, how near one must come, and what
 * taking it does. They are fixed where they lie, never saved, and taken away
 * as the run ends.
 *
 * Picking up goes on by itself each quarter of a second for everyone on a
 * run (unless the game would do it from its own round, `pace: false`, then
 * `gather`), kind by kind in the order the game lists them. An item kind's
 * own step or use may take one at once too (`pick`). A kind may keep no more
 * than so many on a field: past that the oldest go, or are gathered into one
 * that holds all their worth.
 */

type Room = readonly [x: number, y: number, width: number, height: number];

/** Something lying on a field. */
export interface Drop {
  /** Its serial: its first piece's. */
  readonly serial: number;
  /** Its kind's key. */
  readonly key: string;
  /** What it is worth (a gem's experience, its points): the kind's, or as laid. */
  worth: number;
  /** When it was laid, by the game's clock. */
  readonly laid: number;
  /** What it is made of: one thing, or more for one that stands on more tiles (an ankh). */
  readonly pieces: readonly Thing[];
  /** Whether it holds the worth of others gathered into it, past the most a kind may keep. */
  readonly merged: boolean;
}

/** A kind of drop: what it is made as, and what taking it does. */
export interface DropKind<R, H> {
  key: string;
  /** What it is made as: an item kind or a graphic, or one by its worth (a gem by its experience). */
  kind?: string | number | ((worth: number) => string | number);
  /** Makes it, instead of `kind`: its pieces, the first standing for it (one standing on more tiles). */
  make?(run: R, at: Spot, worth: number): Thing | readonly Thing[] | undefined;
  hue?: number;
  /** What one is worth if not said as it is laid: 1 if not said. */
  worth?: number;
  /** Its chance to be rolled for (`roll`), from 0 to 1. */
  chance?: number;
  /** How near one must come to pick it up, in tiles: the game's `reach` if not said (0, onto it). */
  reach?: number | ((run: R, holder: H) => number);
  /** The most of it on a run's field: past it, the oldest go (or are gathered, by `merge`). */
  most?: number;
  /** Past the most, the oldest so many are gathered into one made as this, holding all their worth. */
  merge?: { kind: string | number; batch: number };
  /** Seconds it lies before it goes, picked up or not: for ever if not said (and one merged, always). */
  lasts?: number;
  /** One picked up, as it is: it is gone from the field already. */
  taken?(run: R, holder: H, who: Being, drop: Drop, at: Spot | undefined): void;
  /** Those of it one picked up at once (each tick), together, after each one's `taken`: one sound for a handful of gems. */
  gathered?(run: R, holder: H, who: Being, drops: readonly Drop[]): void;
}

export interface DropsSpec<R, H> {
  /** The kinds, in the order they are picked up. */
  kinds: readonly DropKind<R, H>[];
  /** How near one must come to pick up a kind that does not say: 0 (onto it) if not said. */
  reach?: number;
  /** Seconds between picking up's own ticks: 0.25 if not said. False: the game calls `gather` itself. */
  pace?: number | false;
  /** Whether someone on a run may pick things up now: anyone in the world and alive if not said (not the fallen). */
  can?(run: R, holder: H): boolean;
  /** Whether the field holds still now (someone choosing): nothing is picked up while it does. */
  still?(run: R): boolean;
}

export interface Drops<R, H> {
  /** One laid at a spot on a run's field, worth the kind's (or so much): nothing if it could not be made. */
  place(run: R, key: string, at: Spot, worth?: number): Drop | undefined;
  /** One rolled for by chance (each kind's `chance` if no table), and laid: nothing if none came up. */
  roll(
    run: R,
    at: Spot,
    table?: readonly { key: string; chance: number }[],
    random?: () => number,
  ): Drop | undefined;
  /**
   * So many laid about an area of the field (`[x, y, width, height]`), each on a tile of its own
   * where none lies and nobody on the run stands, of a kind (or one chosen each time): how many.
   */
  scatter(
    run: R,
    key: string | (() => string),
    count: number,
    area: Room,
    options?: { tries?: number; random?: () => number },
  ): number;
  /** Someone on a run picks up what is within reach of them now. */
  gather(run: R, holder: H, who?: Being): void;
  /** A drop stepped on or used: taken at once by whoever did, if they are on its run and may. Whether it was. */
  pick(thing: Thing, by: Being): boolean;
  /** What lies on a run's field (of a kind), oldest first. */
  lying(run: R, key?: string): Drop[];
  /** The drop a thing is (any of its pieces). */
  of(run: R, serial: number): Drop | undefined;
  /** One taken away, with nothing done for it: what it was. */
  take(run: R, serial: number): Drop | undefined;
  /** Every one (of a kind) taken away, with nothing done for them: what they were (an orb drawing every gem). */
  sweep(run: R, key?: string): Drop[];
  /** Everything taken away. */
  clear(run: R): void;
}

/** Takes up drops for a game's runs. */
export function drops<R extends GameRun<H>, H extends GameHolder, O extends string>(
  g: Game<R, H, O>,
  spec: DropsSpec<R, H>,
): Drops<R, H> {
  const { engine, shard, every } = g.tools;
  const kinds = new Map(spec.kinds.map((kind) => [kind.key, kind]));

  /** What lies on each run's field, by serial (in the order laid), and each piece's drop. */
  interface Lying {
    drops: Map<number, Drop>;
    pieces: Map<number, Drop>;
  }
  const ofRun = new WeakMap<R, Lying>();
  const lyingOf = (run: R): Lying => {
    let one = ofRun.get(run);
    if (!one) ofRun.set(run, (one = { drops: new Map(), pieces: new Map() }));
    return one;
  };

  /** Lets one go from a run: its pieces taken away. */
  function forget(run: R, drop: Drop): void {
    const lying = ofRun.get(run);
    if (!lying?.drops.delete(drop.serial)) return;
    for (const piece of drop.pieces) {
      lying.pieces.delete(piece.serial);
      if (piece.exists) piece.remove();
    }
  }

  function make(
    run: R,
    kind: DropKind<R, H>,
    at: Spot,
    worth: number,
    as?: string | number,
  ): Thing[] {
    if (kind.make && as === undefined) {
      const made = kind.make(run, at, worth);
      const pieces = (made === undefined ? [] : Array.isArray(made) ? made : [made]) as Thing[];
      for (const piece of pieces) {
        piece.setFixed(true);
        if (kind.hue !== undefined) piece.setHue(kind.hue);
        run.instance.keep(piece);
      }
      return pieces;
    }
    const what =
      as ?? (typeof kind.kind === 'function' ? kind.kind(worth) : (kind.kind ?? kind.key));
    const thing = run.instance.create(what, at, kind.hue !== undefined ? { hue: kind.hue } : {});
    return thing ? [thing] : [];
  }

  function lay(
    run: R,
    kind: DropKind<R, H>,
    at: Spot,
    worth: number,
    merged = false,
    as?: string | number,
  ): Drop | undefined {
    const pieces = make(run, kind, at, worth, as);
    if (pieces.length === 0) return undefined;
    const drop: Drop = {
      serial: pieces[0]!.serial,
      key: kind.key,
      worth,
      laid: engine.now(),
      pieces,
      merged,
    };
    const lying = lyingOf(run);
    lying.drops.set(drop.serial, drop);
    for (const piece of pieces) lying.pieces.set(piece.serial, drop);
    return drop;
  }

  const lying = (run: R, key?: string): Drop[] =>
    [...(ofRun.get(run)?.drops.values() ?? [])].filter((d) => key === undefined || d.key === key);

  /** Past the most of a kind: the oldest go, or are gathered into the one that holds their worth. */
  function overflow(run: R, kind: DropKind<R, H>): void {
    if (kind.most === undefined) return;
    const all = lying(run, kind.key);
    if (all.length <= kind.most) return;
    const oldest = all.filter((d) => !d.merged).sort((a, b) => a.laid - b.laid);
    if (!kind.merge) {
      for (const drop of oldest.slice(0, all.length - kind.most)) forget(run, drop);
      return;
    }
    const batch = oldest.slice(0, kind.merge.batch);
    if (batch.length === 0) return;
    const sum = batch.reduce((total, d) => total + d.worth, 0);
    const kept = all.find((d) => d.merged);
    if (kept && kept.pieces.every((p) => p.exists)) kept.worth += sum;
    else {
      const spot = batch.find((d) => d.pieces[0]?.spot !== undefined)?.pieces[0]!.spot;
      if (!spot) return;
      const map = run.instance.room.map;
      if (!lay(run, kind, { map, ...spot }, sum, true, kind.merge.kind)) return;
      if (kept) forget(run, kept);
    }
    for (const drop of batch) forget(run, drop);
  }

  function place(run: R, key: string, at: Spot, worth?: number): Drop | undefined {
    const kind = kinds.get(key);
    if (!kind || run.ending) return undefined;
    const drop = lay(run, kind, at, worth ?? kind.worth ?? 1);
    if (drop) overflow(run, kind);
    return drop;
  }

  function roll(
    run: R,
    at: Spot,
    table: readonly { key: string; chance: number }[] = spec.kinds.flatMap((kind) =>
      kind.chance ? [{ key: kind.key, chance: kind.chance }] : [],
    ),
    random: () => number = Math.random,
  ): Drop | undefined {
    const roll = random();
    let edge = 0;
    for (const { key, chance } of table) {
      edge += chance;
      if (roll < edge) return place(run, key, at);
    }
    return undefined;
  }

  function scatter(
    run: R,
    key: string | (() => string),
    count: number,
    area: Room,
    options: { tries?: number; random?: () => number } = {},
  ): number {
    const random = options.random ?? Math.random;
    const map = run.instance.room.map;
    const taken = new Set<string>();
    for (const drop of lying(run))
      for (const piece of drop.pieces) {
        const spot = piece.spot;
        if (spot) taken.add(`${spot.x},${spot.y}`);
      }
    for (const h of g.present(run)) {
      const who = shard.being(h.serial);
      if (who) taken.add(`${who.x},${who.y}`);
    }
    const [ax, ay, width, height] = area;
    let laid = 0;
    const tries = options.tries ?? count * 8;
    for (let tried = 0; laid < count && tried < tries; tried++) {
      const x = ax + Math.floor(random() * width);
      const y = ay + Math.floor(random() * height);
      if (taken.has(`${x},${y}`)) continue;
      if (!place(run, typeof key === 'function' ? key() : key, { map, x, y })) continue;
      taken.add(`${x},${y}`);
      laid++;
    }
    return laid;
  }

  const reachOf = (run: R, holder: H, kind: DropKind<R, H>): number =>
    typeof kind.reach === 'function' ? kind.reach(run, holder) : (kind.reach ?? spec.reach ?? 0);
  const done = (run: R, holder: H): boolean => run.ending || holder.left !== undefined;

  /** One taken by someone: gone from the field, then its kind's `taken`. */
  function takeBy(run: R, holder: H, who: Being, drop: Drop): void {
    // Where it lay, noted before it is taken away: a crate leaves what it held there.
    const lay = drop.pieces[0];
    const at = lay?.spot && lay.map !== undefined ? { map: lay.map, ...lay.spot } : undefined;
    forget(run, drop);
    kinds.get(drop.key)?.taken?.(run, holder, who, drop, at);
  }

  function gather(run: R, holder: H, who?: Being): void {
    const one = who ?? shard.being(holder.serial);
    if (!one || one.gone || done(run, holder) || !ofRun.get(run)) return;
    for (const kind of spec.kinds) {
      const reach = reachOf(run, holder, kind);
      const got: Drop[] = [];
      for (const drop of lying(run, kind.key)) {
        if (!ofRun.get(run)?.drops.has(drop.serial)) continue;
        // One broken (a piece of it gone) is let go, and nothing comes of it.
        if (!drop.pieces.every((p) => p.exists && p.spot !== undefined)) {
          forget(run, drop);
          continue;
        }
        const near = drop.pieces.some(
          (p) => (p.map ?? one.map) === one.map && apart(p.spot!, one) <= reach,
        );
        if (!near) continue;
        takeBy(run, holder, one, drop);
        got.push(drop);
        if (done(run, holder)) break;
      }
      if (got.length > 0) kind.gathered?.(run, holder, one, got);
      if (done(run, holder)) return;
    }
  }

  function pick(thing: Thing, by: Being): boolean {
    const on = g.holderOf(by);
    if (!on || on.run.ending) return false;
    const drop = ofRun.get(on.run)?.pieces.get(thing.serial);
    if (!drop || (spec.can && !spec.can(on.run, on.holder))) return false;
    takeBy(on.run, on.holder, by, drop);
    kinds.get(drop.key)?.gathered?.(on.run, on.holder, by, [drop]);
    return true;
  }

  const can = (run: R, holder: H, who: Being): boolean =>
    !who.dead && (spec.can?.(run, holder) ?? true);

  if (spec.pace !== false)
    every(spec.pace ?? 0.25, () => {
      for (const run of [...g.runs.values()]) {
        if (run.ending || !ofRun.get(run)?.drops.size || spec.still?.(run)) continue;
        engine.attempt(`${g.spec.system} drops, field ${run.field.number}`, () => {
          for (const holder of g.present(run)) {
            if (run.ending) return;
            if (holder.offline) continue;
            const who = shard.being(holder.serial);
            if (who && !who.gone && can(run, holder, who)) gather(run, holder, who);
          }
        });
      }
    });

  // Those that last only so long go when their time is up.
  if (spec.kinds.some((kind) => kind.lasts !== undefined))
    every(1, () => {
      const now = engine.now();
      for (const run of [...g.runs.values()])
        for (const drop of lying(run)) {
          const lasts = kinds.get(drop.key)?.lasts;
          if (lasts !== undefined && !drop.merged && now - drop.laid >= lasts) forget(run, drop);
        }
    });

  const clear = (run: R): void => {
    for (const drop of lying(run)) forget(run, drop);
    ofRun.delete(run);
  };

  g.part({
    name: 'drops',
    line: (run) => {
      const n = ofRun.get(run)?.drops.size ?? 0;
      return n > 0 ? `${n} lying` : null;
    },
    view: (run) => {
      const counts: Record<string, number> = {};
      for (const drop of lying(run)) counts[drop.key] = (counts[drop.key] ?? 0) + 1;
      return { lying: ofRun.get(run)?.drops.size ?? 0, kinds: counts };
    },
    ended: clear,
  });

  return {
    place,
    roll,
    scatter,
    gather,
    pick,
    lying,
    of: (run, serial) => ofRun.get(run)?.pieces.get(serial),
    take: (run, serial) => {
      const drop = ofRun.get(run)?.pieces.get(serial);
      if (drop) forget(run, drop);
      return drop;
    },
    sweep: (run, key) => {
      const all = lying(run, key);
      for (const drop of all) forget(run, drop);
      return all;
    },
    clear,
  };
}
