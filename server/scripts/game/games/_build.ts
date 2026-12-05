import type { Being, Creature, Spot, Thing } from '@uojs/server/scripting';
import { live, type LiveWindow, type Sheet } from '../_ui/index.ts';
import type { Game, GameHolder, GameRun } from './_api.ts';
import { inArea, type Area } from './_area.ts';

/**
 * Building on a run's field: the game's structures (a wall, a tower, a trap, someone hired to stand
 * guard) put on its tiles by those on the run. One to a tile, on the tiles the game allows; paid
 * for through the game's purse (the party's gold, a holder's own); raised a rank at a time; sold
 * back for a share of all they cost, or undone for all of it within so many seconds of building;
 * set whom to strike first; and credited with what they slay.
 *
 * Each is a thing or a creature made in the run's instance, so it goes as the field ends, and is
 * saved over a restart only as the instance saves what it made: not at all for a field that is not
 * kept, as a run's own record here is not either. A game whose field is kept takes up again what
 * its instance brought back with `adopt`, which also places what a run begins with.
 *
 * Tiles are numbered by the field's room, row by row from its corner (the game may number its own,
 * `grid`). A game with more to say of a tile than "allowed or not" (a wall that must not shut the
 * way, someone standing there) says it last, in `claim`, and is told in `freed` as the tile is let
 * go again: the making failed after all, or what stood there was sold or undone.
 *
 * Its windows are the game's own look: the build menu, which keeps a cursor out to build with again
 * and again while the purse holds out, and each structure's own window (double-clicked), to raise,
 * mend, sell, undo or aim it. The block runs them; the game draws them.
 *
 * Whose a structure is: without `shared`, anyone of the run may do anything with any of them (a
 * party's purse). With it, each is its builder's: others of the run may open the window of a kind
 * shared, raise it and mend it, but selling and undoing stay with its builder.
 *
 * Structures may take striking (`hits`): a wall battered by what hunts the party, at so many hits
 * a rank (raised, it gains the rank's more). Struck to nothing, it breaks: taken away, its tile let
 * go, and the game told (`broken`). `facing` finds the one before someone, for a game whose players
 * batter what they face. Mended from its window (`repair`): so many hits for so much, with a rest
 * between one mending of it and the next.
 *
 * What it costs: nothing between doings. Building looks at one tile; `of`, `at` and `owns` are one
 * look-up each.
 */

/** A kind of structure, as the game lists them: its own data beside. */
export interface BuildKind {
  readonly key: string;
  readonly name: string;
}

/** One structure standing on a run's field. */
export interface Built<K extends BuildKind, A extends string = string, D = undefined> {
  /** Its thing's or creature's serial. */
  readonly serial: number;
  readonly kind: K;
  /** Its tile, and the spot of it. */
  readonly tile: number;
  readonly spot: Required<Spot>;
  /** Its rank, from 1. */
  readonly rank: number;
  /** All it has cost: building it, and each rank raised. */
  readonly spent: number;
  /** What it has slain (`credit`). */
  readonly kills: number;
  /** Whom it strikes first. */
  readonly aim: A;
  /** When it was built, by the game's clock (for undoing). */
  readonly at: number;
  /** Who built it, by serial, if anyone did. */
  readonly by: number | undefined;
  /** For a kind that takes striking (`hits`): what it has left, and its most at its rank. */
  readonly hits?: number;
  readonly hitsMax?: number;
  readonly thing?: Thing;
  readonly creature?: Creature;
  /** The game's own of it: when it next strikes, and the like. */
  data: D;
}

/** Why money is spent or given back. */
export type BuildSpent = 'build' | 'raise' | 'mend';
export type BuildBack = 'sell' | 'undo';

/** The purse building is paid from: the party's, or each holder's own. */
export interface BuildPurse<R, H> {
  have(run: R, holder: H): number;
  spend(run: R, holder: H, amount: number, why: BuildSpent): void;
  refund(run: R, holder: H, amount: number, why: BuildBack): void;
}

/** What the build menu is drawn from. */
export interface BuildMenuView<K extends BuildKind> {
  /** What the purse holds. */
  have: number;
  /** Each kind, in the game's order: what building it costs now, and whether it is open to the run. */
  kinds: readonly { kind: K; key: K['key']; cost: number; open: boolean }[];
}
export type BuildMenuPress<K extends BuildKind> = { build: K['key'] } | 'close';

/** What a structure's own window is drawn from. */
export interface StructureView<K extends BuildKind, A extends string, D> {
  built: Built<K, A, D>;
  have: number;
  /** What selling it brings back. */
  sellsFor: number;
  /** What raising it a rank costs, if it can be raised. */
  next: number | undefined;
  /** Seconds it may still be undone in: 0 for none. */
  undo: number;
  /** Whether it is theirs: its builder (or anyone's, without `shared`). Only then may they sell or undo it. */
  yours: boolean;
  /** Hurt, and a kind that may be mended now (`repair`): what a mending gives and costs, and whether it is ready (not resting). */
  mend?: { hits: number; cost: number; ready: boolean };
}
export type StructurePress<A extends string> =
  'raise' | 'mend' | 'sell' | 'undo' | 'close' | { aim: A };

export interface BuildWords<K extends BuildKind> {
  /** Not a spot of the field: "That is not on the field." */
  off?: string;
  /** A spot where the kind may not go: "Nothing can be built there." */
  nowhere?: string;
  /** One built there already: "Something is built there already." */
  taken?: string;
  /** A kind not open to the run: "The tower is not open to you here." */
  shut?(kind: K): string;
  /** More than the purse holds: "That costs 30: there is 12 to spend." */
  short?(cost: number, have: number): string;
  /** The thing or creature could not be made: "It could not be built there." */
  failed?: string;
  /** The cursor's words: "Where is the tower to go? (30)" */
  where?(kind: K, cost: number): string;
  /** At its highest rank already ('' says nothing): "The tower is at its highest rank." */
  most?(kind: K): string;
  /** Sold: "Sold for 22." */
  sold?(back: number): string;
  /** Undone: "Undone: 30 back." */
  undone?(back: number): string;
  /** Past undoing: "It has stood too long to be undone." */
  late?: string;
  /** A structure of another run, or someone not on one: "That is not yours to change." */
  notYours?: string;
  /** Not its builder, where that is theirs alone (`shared`): "Only the one who built it may do that." */
  notBuilder?: string;
  /** Nothing to mend, or a kind not mended: "It needs no mending." */
  whole?: string;
  /** Mended a moment ago: "It was mended a moment ago: 2 more seconds." */
  resting?(seconds: number): string;
}

export interface BuildSpec<R, H, K extends BuildKind, A extends string = string, D = undefined> {
  /** Every kind, in the order the menu lists them. */
  kinds: readonly K[];
  /** What it is made as: a creature kind (facing a way, if said) or an item kind, made in the run's instance. */
  made(kind: K): { creature: string; face?: number } | { thing: string };
  /** How many ranks a kind has: 1 if not said. */
  ranks?(kind: K): number;
  /** What a rank costs: the first, building it; later ones, raising it to that rank. Nothing if not said. */
  cost?(run: R, kind: K, rank: number): number;
  /** Where the money comes from: everything is free without one. */
  purse?: BuildPurse<R, H>;
  /** Whether a kind is open to a run: every kind if not said. */
  open?(run: R, kind: K): boolean;
  /** Where a kind may go (in the map's places): anywhere on the field if not said. */
  where?(run: R, kind: K): Area | undefined;
  /** The field's tiles: the run's room, row by row from its corner, if not said. */
  grid?: {
    tile(run: R, at: { x: number; y: number }): number | undefined;
    spot(run: R, tile: number): Required<Spot>;
  };
  /** The last word on a tile, after the purse: why not, or nothing (and the tile may be taken up, given back in `freed`). */
  claim?(run: R, holder: H, kind: K, tile: number, spot: Required<Spot>): string | undefined;
  /** A tile claimed let go: the making failed after the claim, or what stood there was sold, undone or taken away. */
  freed?(run: R, kind: K, tile: number): void;
  /** The game's own data for one built (made before it is). */
  data?(run: R, kind: K, holder: H | undefined): D;
  /** The aims to choose from, and the one each is built with. Any aim is taken if not said. */
  aims?: { all: readonly A[]; first: A | ((kind: K) => A) };
  /** In per cent of all it cost, what selling brings back (no more than 100): 100 if not said. */
  sellBack?(run: R): number;
  /** Seconds after building in which it may be undone for all it cost: none if not said. */
  undo?: number;
  /** Built, paid for and counted: the game's sounds, windows drawn again and the like. */
  built?(run: R, built: Built<K, A, D>, holder: H): void;
  /** Raised a rank and paid for: its new look, sounds, windows drawn again. */
  raised?(run: R, built: Built<K, A, D>, holder: H): void;
  /**
   * How much striking a kind takes at a rank before it breaks: none (it cannot be struck) if not
   * said, or for a kind given 0. Raised a rank, it gains what the rank adds.
   */
  hits?(run: R, kind: K, rank: number): number;
  /** Struck and still standing: so much harm taken, by whom (if anyone). */
  struck?(run: R, built: Built<K, A, D>, harm: number, by: Being | undefined): void;
  /** Struck to nothing: taken away already, its tile let go. */
  broken?(run: R, built: Built<K, A, D>, by: Being | undefined): void;
  /**
   * What one mending gives and costs, from its window: so many hits (no more than it lacks are
   * mended), so much from the purse, and seconds before the same one may be mended again (none if
   * not said). Nothing: it cannot be mended now. None of it without this. With `each`, the rest is
   * each mender's own: several may mend the same one, each as often as the rest lets them.
   */
  repair?(
    run: R,
    built: Built<K, A, D>,
  ): { hits: number; cost: number; rest?: number; each?: boolean } | undefined;
  /** Mended and paid for, by someone: so many hits. */
  mended?(run: R, built: Built<K, A, D>, holder: H, hits: number): void;
  /**
   * Whether others of the run, not only its builder, may open a kind's window, raise it and mend it
   * (a door the whole village keeps). Given at all, each structure is its builder's otherwise, and
   * selling and undoing are its builder's alone. Without it, anyone of the run may do anything.
   */
  shared?(run: R, kind: K): boolean;
  /** Sold or undone and the money given back: windows drawn again. */
  sold?(run: R, built: Built<K, A, D>, holder: H, back: number, why: BuildBack): void;
  /** The build menu: the game draws it, the block answers it. */
  menu?: {
    draw(view: BuildMenuView<K>, run: R, holder: H): Sheet<BuildMenuPress<K>> | undefined;
  };
  /** A structure's own window, opened by double-clicking it: the game draws it, the block answers it. */
  window?: {
    draw(view: StructureView<K, A, D>, run: R, holder: H): Sheet<StructurePress<A>> | undefined;
  };
  words?: BuildWords<K>;
}

export interface Building<R, H, K extends BuildKind, A extends string = string, D = undefined> {
  /** Builds a kind on a spot of a run's field for someone: why not, if it cannot be. */
  build(run: R, holder: H, kind: K, at: Spot | { x: number; y: number }): string | undefined;
  /**
   * A cursor out to build a kind with: again each time one is built while the purse holds out,
   * the menu again (if there is one) as it is put away or the money runs short.
   */
  place(run: R, holder: H, kind: K): void;
  /** The build menu for someone on a run. */
  menu(run: R, holder: H): void;
  /** The build menus open on a run drawn again: what the purse holds has changed. */
  redraw(run: R): void;
  /** A structure's own window, for one who double-clicked it (its thing or creature, or serial). */
  use(target: Thing | Being | number, by: Being): void;
  /** Raises one a rank, paid by someone on the run: why not ('' for at its highest, said or not as the words say). */
  raise(run: R, built: Built<K, A, D>, holder: H): string | undefined;
  /** What selling one brings back now. */
  sellsFor(run: R, built: Built<K, A, D>): number;
  /** Sells one for its share back: what came back. */
  sell(run: R, built: Built<K, A, D>, holder: H): number;
  /** Seconds one may still be undone in: 0 for none. */
  undoable(built: Built<K, A, D>): number;
  /** Undoes one built a moment ago, for all it cost: why not. */
  undo(run: R, built: Built<K, A, D>, holder: H): string | undefined;
  /** Takes one away with nothing given back (knocked down, say): whether it stood. */
  remove(run: R, built: Built<K, A, D>): boolean;
  /** Sets whom one strikes first: whether that aim is one of the game's. */
  aim(built: Built<K, A, D>, aim: A): boolean;
  /**
   * Strikes one that takes striking (`hits`), by so much: the harm it took (0 for one that cannot
   * be struck, or is gone). At nothing left it breaks: taken away, and the game's `broken` told.
   */
  strike(run: R, built: Built<K, A, D>, amount: number, by?: Being): number;
  /** Mends one that takes striking, up to its most: how much it was mended. */
  mend(run: R, built: Built<K, A, D>, amount: number): number;
  /** Mends one as its window's Mend does (`repair`), paid by someone on the run: why not. */
  mendFor(run: R, built: Built<K, A, D>, holder: H): string | undefined;
  /** Whether one is someone's own: its builder's (or anyone's, without `shared`). */
  yours(built: Built<K, A, D>, holder: H): boolean;
  /** The one standing on the tile before someone, the way they face (or the way said): nothing if none. */
  facing(
    run: R,
    who: { x: number; y: number; facing?: number },
    way?: number,
  ): Built<K, A, D> | undefined;
  /** Credits one with what it slew. */
  credit(built: Built<K, A, D>, count?: number): void;
  /**
   * Takes up a thing or creature already made as one built (what a run begins with, or what a
   * kept field brought back), free: one there already, or off the field, and it is not.
   */
  adopt(
    run: R,
    kind: K,
    made: Thing | Creature,
    options?: {
      rank?: number;
      spent?: number;
      kills?: number;
      aim?: A;
      by?: H;
      data?: D;
    },
  ): Built<K, A, D> | string;
  /** Those standing on a run, in the order built. */
  of(run: R): readonly Built<K, A, D>[];
  /** The one on a tile. */
  at(run: R, tile: number): Built<K, A, D> | undefined;
  /** One by its thing's or creature's serial, and its run. */
  bySerial(serial: number): { run: R; built: Built<K, A, D> } | undefined;
  /** Whether a serial is one built (for the game's `owns`). */
  owns(serial: number): boolean;
  /** How many stand on a run, by kind, in the order first built. */
  counts(run: R): Record<string, number>;
  /** How many have been built on a run all told (sold ones too). */
  total(run: R): number;
  /** How many someone has built. */
  count(holder: H): number;
  /** The tile of a spot of a run's field, and the spot of a tile. */
  tile(run: R, at: { x: number; y: number }): number | undefined;
  spot(run: R, tile: number): Required<Spot>;
}

/** One built, as kept here: its fields written only here. */
interface Mine<K extends BuildKind, A extends string, D> {
  serial: number;
  kind: K;
  tile: number;
  spot: Required<Spot>;
  rank: number;
  spent: number;
  kills: number;
  aim: A;
  at: number;
  by: number | undefined;
  hits?: number;
  hitsMax?: number;
  thing?: Thing;
  creature?: Creature;
  data: D;
  /** When it may be mended again, by the game's clock: by anyone, or by each mender (`each`). */
  mendAt?: number;
  mendersAt?: Map<number, number>;
}

/** The way one faces as a step: north round by the east to north-west. */
const STEPS: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
];

/** What is held for one run. */
interface Held<K extends BuildKind, A extends string, D> {
  byTile: Map<number, Mine<K, A, D>>;
  total: number;
}

/** Takes up building on a game's runs' fields. */
export function building<
  R extends GameRun<H>,
  H extends GameHolder,
  O extends string,
  K extends BuildKind,
  A extends string = string,
  D = undefined,
>(g: Game<R, H, O>, spec: BuildSpec<R, H, K, A, D>): Building<R, H, K, A, D> {
  const { engine, shard } = g.tools;
  const words = spec.words ?? {};
  const say = {
    off: words.off ?? 'That is not on the field.',
    nowhere: words.nowhere ?? 'Nothing can be built there.',
    taken: words.taken ?? 'Something is built there already.',
    shut: (kind: K) =>
      words.shut?.(kind) ?? `The ${kind.name.toLowerCase()} is not open to you here.`,
    short: (cost: number, have: number) =>
      words.short?.(cost, have) ?? `That costs ${cost}: there is ${have} to spend.`,
    failed: words.failed ?? 'It could not be built there.',
    where: (kind: K, cost: number) =>
      words.where?.(kind, cost) ??
      `Where is the ${kind.name.toLowerCase()} to go?${cost > 0 ? ` (${cost})` : ''}`,
    most: (kind: K) =>
      words.most?.(kind) ?? `The ${kind.name.toLowerCase()} is at its highest rank.`,
    sold: (back: number) => words.sold?.(back) ?? `Sold for ${back}.`,
    undone: (back: number) => words.undone?.(back) ?? `Undone: ${back} back.`,
    late: words.late ?? 'It has stood too long to be undone.',
    notYours: words.notYours ?? 'That is not yours to change.',
    notBuilder: words.notBuilder ?? 'Only the one who built it may do that.',
    whole: words.whole ?? 'It needs no mending.',
    resting: (seconds: number) =>
      words.resting?.(seconds) ??
      `It was mended a moment ago: ${seconds} more second${seconds === 1 ? '' : 's'}.`,
  };

  const ofRun = new Map<R, Held<K, A, D>>();
  const bySerial = new Map<number, { run: R; built: Mine<K, A, D> }>();
  const counted = new WeakMap<H, number>();
  const menus = new Map<R, Map<H, LiveWindow<null>>>();

  const heldOf = (run: R): Held<K, A, D> | undefined => {
    if (run.ending) return undefined;
    let held = ofRun.get(run);
    if (!held) ofRun.set(run, (held = { byTile: new Map(), total: 0 }));
    return held;
  };

  /** A game's own doing after the block's is done, kept apart so one that fails undoes nothing. */
  const call = (run: R, what: string, fn: () => void): void =>
    void engine.attempt(`${g.spec.system} building, field ${run.field.number}, ${what}`, fn);

  // ---- tiles

  const tileOf = (run: R, at: { x: number; y: number }): number | undefined => {
    if (spec.grid) return spec.grid.tile(run, at);
    const room = run.instance.room;
    const x = at.x - room.x;
    const y = at.y - room.y;
    if (x < 0 || y < 0 || x >= room.width || y >= room.height) return undefined;
    return y * room.width + x;
  };
  const spotOf = (run: R, tile: number): Required<Spot> => {
    if (spec.grid) return spec.grid.spot(run, tile);
    const room = run.instance.room;
    return {
      map: room.map,
      x: room.x + (tile % room.width),
      y: room.y + Math.floor(tile / room.width),
      z: 0,
    };
  };

  // ---- costs and the purse

  const ranksOf = (kind: K): number => Math.max(1, spec.ranks?.(kind) ?? 1);
  const costOf = (run: R, kind: K, rank: number): number => spec.cost?.(run, kind, rank) ?? 0;
  const have = (run: R, holder: H): number =>
    spec.purse ? spec.purse.have(run, holder) : Number.POSITIVE_INFINITY;
  const spend = (run: R, holder: H, amount: number, why: BuildSpent): void =>
    spec.purse?.spend(run, holder, amount, why);
  const refund = (run: R, holder: H, amount: number, why: BuildBack): void =>
    spec.purse?.refund(run, holder, amount, why);
  const isOpen = (run: R, kind: K): boolean => spec.open?.(run, kind) ?? true;
  /** What striking a kind takes at a rank: 0 for one that cannot be struck. */
  const hitsAt = (run: R, kind: K, rank: number): number =>
    Math.max(0, Math.round(spec.hits?.(run, kind, rank) ?? 0));
  /** Its hits set as it stands at a rank, if it takes striking. */
  const withHits = (run: R, one: Mine<K, A, D>): void => {
    const most = hitsAt(run, one.kind, one.rank);
    if (most <= 0) return;
    one.hitsMax = most;
    one.hits = most;
  };
  const firstAim = (kind: K): A => {
    const first = spec.aims?.first;
    if (first === undefined) return '' as A;
    return typeof first === 'function' ? first(kind) : first;
  };

  // ---- building

  /** One built recorded as standing on its tile. */
  function record(run: R, held: Held<K, A, D>, made: Mine<K, A, D>, holder: H | undefined): void {
    held.byTile.set(made.tile, made);
    bySerial.set(made.serial, { run, built: made });
    held.total++;
    if (holder) counted.set(holder, (counted.get(holder) ?? 0) + 1);
  }

  function build(
    run: R,
    holder: H,
    kind: K,
    at: Spot | { x: number; y: number },
  ): string | undefined {
    const held = heldOf(run);
    if (!held) return say.off;
    const tile = tileOf(run, at);
    const map = (at as Spot).map;
    if (tile === undefined) return say.off;
    const spot = spotOf(run, tile);
    if (map !== undefined && map !== spot.map) return say.off;
    const where = spec.where?.(run, kind);
    if (where && !inArea(where, spot)) return say.nowhere;
    if (held.byTile.has(tile)) return say.taken;
    if (!isOpen(run, kind)) return say.shut(kind);
    const cost = costOf(run, kind, 1);
    const purse = have(run, holder);
    if (purse < cost) return say.short(cost, purse);
    const claimed = spec.claim?.(run, holder, kind, tile, spot);
    if (claimed !== undefined) return claimed;
    const made: Mine<K, A, D> = {
      serial: 0,
      kind,
      tile,
      spot,
      rank: 1,
      spent: cost,
      kills: 0,
      aim: firstAim(kind),
      at: engine.now(),
      by: holder.serial,
      data: spec.data ? spec.data(run, kind, holder) : (undefined as D),
    };
    withHits(run, made);
    const as = spec.made(kind);
    if ('creature' in as) {
      const creature = run.instance.spawn(as.creature, spot)[0];
      if (!creature) return unclaim(run, kind, tile);
      if (as.face !== undefined) creature.face(as.face);
      made.creature = creature;
      made.serial = creature.serial;
    } else {
      const thing = run.instance.create(as.thing, spot);
      if (!thing) return unclaim(run, kind, tile);
      made.thing = thing;
      made.serial = thing.serial;
    }
    spend(run, holder, cost, 'build');
    record(run, held, made, holder);
    if (spec.built) call(run, 'built', () => spec.built!(run, made, holder));
    return undefined;
  }

  /** The making failed after the tile was claimed: let go again. */
  function unclaim(run: R, kind: K, tile: number): string {
    spec.freed?.(run, kind, tile);
    return say.failed;
  }

  function place(run: R, holder: H, kind: K): void {
    const who = shard.being(holder.serial);
    if (!who) return;
    if (!isOpen(run, kind)) return who.tell(say.shut(kind));
    const cost = costOf(run, kind, 1);
    who.pickThen(
      (picked) => {
        if (holder.left || run.ending) return;
        if (!picked?.spot) return back(run, holder);
        const said = build(run, holder, kind, picked.spot);
        if (said) who.tell(said);
        if (have(run, holder) >= costOf(run, kind, 1)) place(run, holder, kind);
        else back(run, holder);
      },
      say.where(kind, cost),
      { ground: true },
    );
  }
  /** The cursor put away, or the money short: the menu again, where there is one. */
  const back = (run: R, holder: H): void => {
    if (spec.menu) menu(run, holder);
  };

  // ---- the build menu

  const kindByKey = (key: string): K | undefined => spec.kinds.find((k) => k.key === key);

  function menu(run: R, holder: H): void {
    const draw = spec.menu?.draw;
    const who = shard.being(holder.serial);
    if (!draw || !who || run.ending) return;
    const window = live<null, BuildMenuPress<K>>(who, {
      state: null,
      draw: () =>
        holder.left || run.ending
          ? undefined
          : draw(
              {
                have: have(run, holder),
                kinds: spec.kinds.map((kind) => ({
                  kind,
                  key: kind.key,
                  cost: costOf(run, kind, 1),
                  open: isOpen(run, kind),
                })),
              },
              run,
              holder,
            ),
      answer: ({ pressed }) => {
        if (pressed === 'close' || holder.left || run.ending) return undefined;
        const kind = kindByKey(pressed.build);
        if (kind) place(run, holder, kind);
        return undefined;
      },
    });
    let open = menus.get(run);
    if (!open) menus.set(run, (open = new Map()));
    open.set(holder, window);
  }

  function redraw(run: R): void {
    for (const window of menus.get(run)?.values() ?? []) if (window.open) window.show();
  }

  const closeMenu = (run: R, holder: H): void => {
    const open = menus.get(run);
    open?.get(holder)?.close();
    open?.delete(holder);
  };

  // ---- each one's own window

  const standing = (run: R, built: Mine<K, A, D>): boolean =>
    !run.ending && ofRun.get(run)?.byTile.get(built.tile) === built;

  const sellsFor = (run: R, built: Built<K, A, D>): number =>
    Math.floor((built.spent * Math.min(100, spec.sellBack?.(run) ?? 100)) / 100);

  const undoable = (built: Built<K, A, D>): number =>
    spec.undo === undefined ? 0 : Math.max(0, built.at + spec.undo - engine.now());

  const nextCost = (run: R, built: Built<K, A, D>): number | undefined =>
    built.rank < ranksOf(built.kind) ? costOf(run, built.kind, built.rank + 1) : undefined;

  /** Whether one is someone's own: its builder's, or anyone's without `shared`. */
  const yours = (built: Built<K, A, D>, holder: H): boolean =>
    !spec.shared || built.by === undefined || built.by === holder.serial;

  /** What mending one now gives and costs, and its rest after: nothing if whole, or not mended. */
  function mending(
    run: R,
    built: Mine<K, A, D>,
    holder: H,
  ): { hits: number; cost: number; ready: boolean; rest: number; each: boolean } | undefined {
    if (!spec.repair || built.hits === undefined || built.hitsMax === undefined) return undefined;
    if (built.hits >= built.hitsMax) return undefined;
    const one = spec.repair(run, built);
    if (!one || one.hits <= 0) return undefined;
    const each = one.each ?? false;
    return {
      hits: Math.min(Math.round(one.hits), built.hitsMax - built.hits),
      cost: Math.max(0, Math.round(one.cost)),
      ready: engine.now() >= mendsAt(built, holder, each),
      rest: Math.max(0, one.rest ?? 0),
      each,
    };
  }
  /** When one may be mended again by someone: its own rest, or theirs for it (`each`). */
  const mendsAt = (built: Mine<K, A, D>, holder: H, each: boolean): number =>
    (each ? built.mendersAt?.get(holder.serial) : built.mendAt) ?? -Infinity;

  function use(target: Thing | Being | number, by: Being): void {
    const serial = typeof target === 'number' ? target : target.serial;
    const found = bySerial.get(serial);
    const on = g.holderOf(by);
    if (!found || !on || on.run !== found.run) return by.tell(say.notYours);
    const { run, built } = found;
    const draw = spec.window?.draw;
    if (!draw) return;
    if (!yours(built, on.holder) && !(spec.shared?.(run, built.kind) ?? false))
      return by.tell(say.notBuilder);
    const window = live<null, StructurePress<A>>(by, {
      state: null,
      draw: () => {
        if (!standing(run, built) || on.holder.left) return undefined;
        const can = mending(run, built, on.holder);
        return draw(
          {
            built,
            have: have(run, on.holder),
            sellsFor: sellsFor(run, built),
            next: nextCost(run, built),
            undo: undoable(built),
            yours: yours(built, on.holder),
            ...(can ? { mend: { hits: can.hits, cost: can.cost, ready: can.ready } } : {}),
          },
          run,
          on.holder,
        );
      },
      answer: ({ pressed }) => {
        if (!standing(run, built)) return undefined;
        if (typeof pressed === 'object') {
          aim(built, pressed.aim);
          return null;
        }
        if (pressed === 'raise') {
          const why = raise(run, built, on.holder);
          if (why) by.tell(why);
          return null;
        }
        if (pressed === 'mend') {
          const why = mendFor(run, built, on.holder);
          if (why) by.tell(why);
          // Drawn again as its rest is over, Mend ready again.
          const each = spec.repair?.(run, built)?.each ?? false;
          const rest = mendsAt(built, on.holder, each) - engine.now();
          if (!why && rest > 0)
            engine.later(rest, () => {
              if (window.open && standing(run, built)) window.show();
            });
          return null;
        }
        if ((pressed === 'sell' || pressed === 'undo') && !yours(built, on.holder)) {
          by.tell(say.notBuilder);
          return null;
        }
        if (pressed === 'sell') {
          const back = sellOut(run, built, on.holder, 'sell');
          by.tell(say.sold(back));
          if (spec.sold) call(run, 'sold', () => spec.sold!(run, built, on.holder, back, 'sell'));
          return undefined;
        }
        if (pressed === 'undo') {
          const why = undo(run, built, on.holder);
          if (why) {
            by.tell(why);
            return null;
          }
        }
        return undefined;
      },
    });
  }

  // ---- ranks, selling, undoing

  function raise(run: R, one: Built<K, A, D>, holder: H): string | undefined {
    const built = one as Mine<K, A, D>;
    if (!standing(run, built)) return say.off;
    const cost = nextCost(run, built);
    if (cost === undefined) return say.most(built.kind);
    const purse = have(run, holder);
    if (purse < cost) return say.short(cost, purse);
    spend(run, holder, cost, 'raise');
    built.spent += cost;
    built.rank++;
    // What the new rank adds, on top of what it has left.
    const most = hitsAt(run, built.kind, built.rank);
    if (most > 0) {
      built.hits = Math.min(most, (built.hits ?? 0) + most - (built.hitsMax ?? 0));
      built.hitsMax = most;
    }
    if (spec.raised) call(run, 'raised', () => spec.raised!(run, built, holder));
    return undefined;
  }

  /** Takes one away and gives back what it brings: how much. Told to nobody. */
  function sellOut(run: R, built: Mine<K, A, D>, holder: H, why: BuildBack): number {
    const back = why === 'undo' ? built.spent : sellsFor(run, built);
    takeAway(run, built);
    refund(run, holder, back, why);
    return back;
  }

  function sell(run: R, one: Built<K, A, D>, holder: H): number {
    const built = one as Mine<K, A, D>;
    if (!standing(run, built)) return 0;
    const back = sellOut(run, built, holder, 'sell');
    if (spec.sold) call(run, 'sold', () => spec.sold!(run, built, holder, back, 'sell'));
    return back;
  }

  function undo(run: R, one: Built<K, A, D>, holder: H): string | undefined {
    const built = one as Mine<K, A, D>;
    if (!standing(run, built)) return say.off;
    if (undoable(built) <= 0) return say.late;
    const back = sellOut(run, built, holder, 'undo');
    shard.being(holder.serial)?.tell(say.undone(back));
    if (spec.sold) call(run, 'undone', () => spec.sold!(run, built, holder, back, 'undo'));
    return undefined;
  }

  /** Off its tile, its tile let go, and its thing or creature taken away. */
  function takeAway(run: R, built: Mine<K, A, D>): void {
    ofRun.get(run)?.byTile.delete(built.tile);
    bySerial.delete(built.serial);
    spec.freed?.(run, built.kind, built.tile);
    if (built.creature && !built.creature.gone) built.creature.remove();
    if (built.thing?.exists) built.thing.remove();
  }

  function remove(run: R, one: Built<K, A, D>): boolean {
    const built = one as Mine<K, A, D>;
    if (!standing(run, built)) return false;
    takeAway(run, built);
    return true;
  }

  function strike(run: R, one: Built<K, A, D>, amount: number, by?: Being): number {
    const built = one as Mine<K, A, D>;
    if (!standing(run, built) || built.hits === undefined || amount <= 0) return 0;
    const harm = Math.min(built.hits, Math.max(1, Math.round(amount)));
    built.hits -= harm;
    if (built.hits > 0) {
      if (spec.struck) call(run, 'struck', () => spec.struck!(run, built, harm, by));
      return harm;
    }
    takeAway(run, built);
    if (spec.broken) call(run, 'broken', () => spec.broken!(run, built, by));
    return harm;
  }

  function mendFor(run: R, one: Built<K, A, D>, holder: H): string | undefined {
    const built = one as Mine<K, A, D>;
    if (!standing(run, built)) return say.off;
    const now = engine.now();
    const can = mending(run, built, holder);
    if (!can) return say.whole;
    const at = mendsAt(built, holder, can.each);
    if (now < at) return say.resting(Math.ceil(at - now));
    const purse = have(run, holder);
    if (purse < can.cost) return say.short(can.cost, purse);
    spend(run, holder, can.cost, 'mend');
    const hits = mend(run, built, can.hits);
    if (can.rest > 0 && can.each)
      (built.mendersAt ??= new Map()).set(holder.serial, now + can.rest);
    else if (can.rest > 0) built.mendAt = now + can.rest;
    if (spec.mended) call(run, 'mended', () => spec.mended!(run, built, holder, hits));
    return undefined;
  }

  function mend(run: R, one: Built<K, A, D>, amount: number): number {
    const built = one as Mine<K, A, D>;
    if (!standing(run, built) || built.hits === undefined || built.hitsMax === undefined) return 0;
    const before = built.hits;
    built.hits = Math.min(built.hitsMax, built.hits + Math.max(0, Math.round(amount)));
    return built.hits - before;
  }

  function facing(
    run: R,
    who: { x: number; y: number; facing?: number },
    way?: number,
  ): Built<K, A, D> | undefined {
    const step = STEPS[(way ?? who.facing ?? 0) & 7]!;
    const tile = tileOf(run, { x: who.x + step[0], y: who.y + step[1] });
    return tile === undefined ? undefined : ofRun.get(run)?.byTile.get(tile);
  }

  function aim(one: Built<K, A, D>, to: A): boolean {
    if (spec.aims && !spec.aims.all.includes(to)) return false;
    (one as Mine<K, A, D>).aim = to;
    return true;
  }

  function adopt(
    run: R,
    kind: K,
    made: Thing | Creature,
    options: { rank?: number; spent?: number; kills?: number; aim?: A; by?: H; data?: D } = {},
  ): Built<K, A, D> | string {
    const held = heldOf(run);
    const creature = 'isPlayer' in made ? made : undefined;
    const at = creature ?? (made as Thing).spot;
    if (!held || !at) return say.off;
    const tile = tileOf(run, at);
    if (tile === undefined) return say.off;
    if (held.byTile.has(tile)) return say.taken;
    run.instance.keep(made);
    const rank = Math.min(ranksOf(kind), Math.max(1, Math.floor(options.rank ?? 1)));
    let spent = options.spent;
    if (spent === undefined) {
      spent = 0;
      for (let r = 1; r <= rank; r++) spent += costOf(run, kind, r);
    }
    const one: Mine<K, A, D> = {
      serial: made.serial,
      kind,
      tile,
      spot: spotOf(run, tile),
      rank,
      spent,
      kills: Math.max(0, options.kills ?? 0),
      aim:
        options.aim !== undefined && (!spec.aims || spec.aims.all.includes(options.aim))
          ? options.aim
          : firstAim(kind),
      at: engine.now() - (spec.undo ?? 0),
      by: options.by?.serial,
      ...(creature ? { creature } : { thing: made as Thing }),
      data:
        options.data !== undefined
          ? options.data
          : spec.data
            ? spec.data(run, kind, options.by)
            : (undefined as D),
    };
    withHits(run, one);
    record(run, held, one, options.by);
    return one;
  }

  // ---- what is shown, and letting go

  const of = (run: R): readonly Built<K, A, D>[] => [...(ofRun.get(run)?.byTile.values() ?? [])];

  function counts(run: R): Record<string, number> {
    const out: Record<string, number> = {};
    for (const one of ofRun.get(run)?.byTile.values() ?? [])
      out[one.kind.key] = (out[one.kind.key] ?? 0) + 1;
    return out;
  }

  // A double-clicked creature built: its own window.
  if (spec.window)
    g.tools.onUseBeing((by, target) => {
      if (!bySerial.has(target.serial)) return undefined;
      use(target.serial, by);
      return true;
    });

  g.part({
    name: 'building',
    line: (run) => {
      const held = ofRun.get(run);
      if (!held || held.byTile.size === 0) return null;
      const byKind = new Map<K, number>();
      for (const one of held.byTile.values()) byKind.set(one.kind, (byKind.get(one.kind) ?? 0) + 1);
      const kinds = [...byKind].map(([kind, n]) => `${n} ${kind.name.toLowerCase()}`);
      return `${held.byTile.size} built: ${kinds.join(', ')}`;
    },
    view: (run) => {
      const held = ofRun.get(run);
      if (!held) return null;
      let hits = 0;
      let most = 0;
      for (const one of held.byTile.values()) {
        hits += one.hits ?? 0;
        most += one.hitsMax ?? 0;
      }
      return {
        standing: held.byTile.size,
        built: held.total,
        kinds: counts(run),
        ...(most > 0 ? { hits, hitsMax: most } : {}),
      };
    },
    left: (run, holder) => closeMenu(run, holder),
    ended: (run) => {
      for (const window of menus.get(run)?.values() ?? []) window.close();
      menus.delete(run);
      for (const one of ofRun.get(run)?.byTile.values() ?? []) bySerial.delete(one.serial);
      ofRun.delete(run);
    },
  });

  return {
    build,
    place,
    menu,
    redraw,
    use,
    raise,
    sellsFor,
    sell,
    undoable,
    undo,
    remove,
    aim,
    strike,
    mend,
    mendFor,
    yours,
    facing,
    credit(one, count = 1) {
      (one as Mine<K, A, D>).kills += Math.max(0, count);
    },
    adopt,
    of,
    at: (run, tile) => ofRun.get(run)?.byTile.get(tile),
    bySerial: (serial) => bySerial.get(serial),
    owns: (serial) => bySerial.has(serial),
    counts,
    total: (run) => ofRun.get(run)?.total ?? 0,
    count: (holder) => counted.get(holder) ?? 0,
    tile: tileOf,
    spot: spotOf,
  };
}
