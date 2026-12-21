import {
  system,
  type Being,
  type Creature,
  type Spot,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import type { Pets } from '../../creatures/pets.ts';
import { stoneIcon, unpetrify } from '../../creatures/named/_sa-bosses.ts';
import { Sheet, classicConfirm, offerConfirm, previews, windowKind } from '../../_ui/index.ts';
import {
  declareInstance,
  type Instance,
  type Instances,
  type LeftWhy,
} from '../../instances/_api.ts';

/**
 * Stygian Abyss's instanced lairs, from that expansion on: Medusa's, in the
 * Abyss beyond the serpents' nests, and the Stygian Dragon's. Raised by staff
 * with "[sapeerless" (or the panel), where Ter Mur is open.
 *
 * As the expansion's publish tells it (8 September 2009): "Players gather
 * 'keys' near the lairs, and then sacrifice them on the altars inside. If an
 * instance is available, their party will have access to a moongate allowing
 * them in. If all instances are full, their party will be queued, and will be
 * offered a chance to join the next available instance. Instances last for
 * two hours, with a fifteen minute timer added to the end of a successful
 * fight. Players will be warned when leaving an instance that they cannot
 * return." Each lair is three copies of its master's chamber, side by side
 * on Ter Mur, each fought by one party at a time.
 *
 * The keys: four rare serpent eggs for Medusa, four lesser draconic orbs for
 * the Stygian Dragon, one on each of the platform's four braziers. Whoever
 * lays the first is the summoner, and only they may lay the rest ("Someone
 * else is already using this item.", 502221); a brazier that holds one says
 * so (1112701); what is not the key is refused ("I do not want that!", and a
 * bolt). A minute after the last key laid without the four in, the braziers
 * are cleared and what lay on them is lost. With the four in: if any of the
 * summoner's party is already queued with another, none of them may queue
 * (1113574, and their names), and the keys go back to the summoner (1113576);
 * otherwise, with a copy free, a moongate opens on the platform for a minute
 * for the summoner's party alone (1113573 to anyone else), each who steps in
 * asked whether to go (1072525); with none free, the party is queued
 * (1113575). Either way the keys are used up.
 *
 * A copy taken: its light on the platform turns red. A minute after the
 * moongate opens its master wakes in its chamber, and from then the party has
 * two hours; if it falls, fifteen minutes more. Whoever leaves the chamber,
 * by the moongate at its far end (asked first, 1113743, and told they cannot
 * come back), by dying and being carried off, or by leaving the game, is no
 * longer one of its party and cannot come back. Nobody may recall or make a
 * sacred journey out of it (501802). When the time is up everyone left is
 * put out by the platform, and its master, if it lives, and whatever it
 * called up are gone; a copy left with nobody in it is free at once. A free
 * copy takes the next party queued: those of it in the Abyss are asked
 * whether they would go to the master's lair (1113737, 1113738), for a minute.
 *
 * Its keys are come by in the Abyss: a serpent's nest by Medusa's lair, where
 * the world's spawns put one, is reached into ("You reach in and find a rare
 * serpent egg!!" one time in forty; else the hole is too deep, or the eggs
 * are broken and the nest collapses, or they hatch four snakes and the hand
 * is stuck five seconds), or searched by a snake charmed to it with a snake
 * charmer flute ("Can use a snake charming flute on snakes outside the
 * Medusa's Lair to obtain rare eggs from snake nests": one time in ten it
 * drags an egg out, else it hatches some, finds nothing, or finds nothing as
 * the nest collapses); a fairy dragon's body holds a draconic orb one time in
 * ten. A collapsed nest grows again where the spawn file says.
 *
 * Gorgon lenses: a tinker's, of Medusa's scales and crystal dust (of her
 * light scales an enhanced lens, of her dark ones a regular). Set into a
 * helm, something worn at the neck, a gargoyle's earrings or a shield, 28 to
 * 40 charges each; one of another sort in it already is replaced, charges and
 * all, once its wearer agrees (1112597). Against her gaze the helm is asked
 * first, then the shield, the neck and the earrings: an enhanced lens turns
 * it every time, a regular one half the time, spending a charge.
 *
 * Kept in the system's store, so it outlasts a restart: a copy's party, put
 * out of the game by it, has five minutes to come back before those still
 * away are dropped from it, and a master that was being fought is there
 * still, as it stood, with its helpers and the time that was left. Offered as
 * "sa-peerless".
 *
 * Each copy taken is an instance (game/instances) of its lair's kind ("medusa
 * lair", "stygian dragon lair"), a room for each copy: opened as the copy is
 * taken, those of its party in the chamber its members, ended as it is freed.
 * Staff see them on the panel's World page and with "[instance", and may put
 * one of a party out (put out by the platform, as when the time is up) or end
 * one (as "[sapeerless reset" does). The rest is the lair's own, as above:
 * the instance keeps nobody in, forbids no magic, carries nobody and keeps
 * no time of its own.
 */

const TER_MUR = 5;
type Point = readonly [x: number, y: number, z: number];
type Rect = readonly [x: number, y: number, width: number, height: number];
const inRect = (r: Rect, spot: { x: number; y: number }): boolean =>
  spot.x >= r[0] && spot.y >= r[1] && spot.x < r[0] + r[2] && spot.y < r[1] + r[3];
const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);

interface CopyDef {
  /** Where its party arrives, where its master wakes, and its chamber. */
  entrance: Point;
  boss: Point;
  bounds: Rect;
  /** Its moongate out, at the chamber's far end. */
  exitGate: Point;
  /** Its light on the platform, from the platform's centre. */
  light: Point;
}

interface LairDef {
  key: string;
  name: string;
  boss: string;
  /** The kind of key each brazier takes. */
  keyKind: string;
  /** The platform's centre, and where those put out stand. */
  platform: Point;
  exit: Point;
  /** Where its gates out lead. */
  exitGateTo: Point;
  /** The platform's look: its pieces, from its centre, and their colour. */
  pieces: readonly (readonly [graphic: number, dx: number, dy: number, dz: number])[];
  hue: number;
  braziers: readonly Point[];
  copies: readonly CopyDef[];
}

/** The platforms' shared look: base, stairs, blockers, the cracks and floor; each lair turns its stairs and floor its own way. */
const platformLook = (
  stairs: readonly [number, number, number],
  floor: readonly (readonly [number, number, number])[],
): LairDef['pieces'] => [
  ...[
    [-1, -1],
    [0, -1],
    [1, -1],
    [-1, 0],
    [0, 0],
    [1, 0],
    [-1, 1],
    [0, 1],
    [1, 1],
  ]
    .filter(([dx, dy]) => !(dx === stairs[1] && dy === stairs[2]))
    .map(([dx, dy]) => [0x0709, dx!, dy!, 0] as const),
  [stairs[0], stairs[1], stairs[2], 0],
  ...floor.map(([graphic, dx, dy]) => [graphic, dx, dy, 5] as const),
  [0x1b07, 0, 0, 5],
  [0x1b05, 0, 0, 5],
];
const BRAZIERS: readonly Point[] = [
  [-1, -1, 7],
  [1, -1, 8],
  [-1, 1, 8],
  [1, 1, 9],
];

export const LAIRS: readonly LairDef[] = [
  {
    key: 'medusa',
    name: "Medusa's lair",
    boss: 'medusa',
    keyKind: 'rare serpent egg',
    platform: [822, 756, 56],
    exit: [817, 756, 50],
    exitGateTo: [818, 755, 50],
    hue: 0,
    pieces: platformLook(
      [0x070d, -1, 0],
      [
        [0x4332, 1, 1],
        [0x4333, -1, -1],
        [0x4334, -1, 1],
        [0x4335, 1, -1],
        [0x433a, 0, -1],
        [0x433a, 1, 0],
        [0x433a, 0, 1],
      ],
    ),
    braziers: BRAZIERS,
    copies: [
      {
        entrance: [776, 928, -5],
        boss: [818, 927, -15],
        bounds: [760, 887, 95, 81],
        exitGate: [840, 927, -5],
        light: [0, -1, 7],
      },
      {
        entrance: [776, 1094, -5],
        boss: [818, 1093, -15],
        bounds: [760, 1057, 95, 81],
        exitGate: [840, 1094, -5],
        light: [1, 0, 7],
      },
      {
        entrance: [776, 1264, -5],
        boss: [818, 1263, -15],
        bounds: [760, 1230, 95, 81],
        exitGate: [840, 1264, -5],
        light: [0, 1, 7],
      },
    ],
  },
  {
    key: 'stygian dragon',
    name: "the Stygian Dragon's lair",
    boss: 'stygian dragon',
    keyKind: 'draconic orb',
    platform: [363, 157, 0],
    exit: [367, 158, 0],
    exitGateTo: [367, 158, 0],
    hue: 0x2ef,
    pieces: platformLook(
      [0x070b, 1, 0],
      [
        [0x4338, -1, -1],
        [0x4338, 1, -1],
        [0x4338, 1, 1],
        [0x4338, -1, 1],
        [0x4339, 0, -1],
        [0x4339, -1, 0],
        [0x4339, 0, 1],
      ],
    ),
    braziers: BRAZIERS,
    copies: [
      {
        entrance: [80, 366, 0],
        boss: [61, 366, 20],
        bounds: [0, 286, 136, 176],
        exitGate: [88, 362, 0],
        light: [0, -1, 7],
      },
      {
        entrance: [80, 564, 0],
        boss: [61, 564, 20],
        bounds: [0, 485, 136, 176],
        exitGate: [88, 560, 0],
        light: [-1, 0, 8],
      },
      {
        entrance: [80, 772, 0],
        boss: [61, 772, 20],
        bounds: [0, 684, 136, 176],
        exitGate: [88, 768, 0],
        light: [0, 1, 7],
      },
    ],
  },
];

/** The SA bosses that are masters of a lair, by kind. */
export const LAIR_BOSSES: ReadonlySet<string> = new Set(
  LAIRS.map((def) => def.boss.replaceAll(' ', '')),
);

/** What a copy's instance keeps: its lair and which copy it is. */
interface Held {
  lair: string;
  copy: number;
}

/** The instance kind of a lair's copies: one room for each copy, in order. */
const lairKind = (def: LairDef): string => `${def.key} lair`;

/** What the lairs' system does as the instances system tells of a copy: set as it starts. */
let lairHooks:
  | {
      left(held: Instance<Held>, who: Being | undefined, serial: number, why: LeftWhy): void;
      ended(held: Instance<Held>, why: LeftWhy): void;
    }
  | undefined;

// Each copy taken is an instance, so that staff see it beside every other. The lair does all a
// copy needs itself (the moongate in and its question, the carrying in and out with pets, the two
// hours and the fifteen minutes after with nothing said as they run out, the party dropped as they
// leave the chamber or the game, the five minutes to come back after a restart, its own words
// against recall and sacred journey), so the instance keeps nobody in, forbids no magic, takes no
// pets, limits nobody, never puts the away out, sends nobody back, never ends of itself (its time
// is shown, from the lair's own clock) and outlasts a restart. Its kinds are named as the file is read, before any system starts, so that
// one kept over a restart finds its kind as the instances system opens it again.
for (const def of LAIRS)
  declareInstance<Held>({
    name: lairKind(def),
    title: def.name,
    rooms: def.copies.map((copy) => ({
      map: TER_MUR,
      x: copy.bounds[0],
      y: copy.bounds[1],
      width: copy.bounds[2],
      height: copy.bounds[3],
    })),
    entry: {
      dx: def.copies[0]!.entrance[0] - def.copies[0]!.bounds[0],
      dy: def.copies[0]!.entrance[1] - def.copies[0]!.bounds[1],
      z: def.copies[0]!.entrance[2],
    },
    most: 1000,
    away: null,
    returnWords: null,
    sendBack: false,
    keepIn: false,
    noTravel: false,
    pets: false,
    endsEmpty: false,
    keep: true,
    onLeave: (held, who, serial, why) => lairHooks?.left(held, who, serial, why),
    onEnd: (held, why) => lairHooks?.ended(held, why),
    // The lair's own clock ends it (in silence, by the platform): the instance's time is only shown.
    onTime: () => {},
    file: import.meta.url,
  });

const START_SECONDS = 60;
const FIGHT_SECONDS = 2 * 60 * 60;
const AFTER_SLAIN = 15 * 60;
const KEY_WAIT = 60;
const GATE_SECONDS = 60;
/** How long a copy's party has to come back into the game after the shard has started again. */
const RETURN_SECONDS = 5 * 60;
const KEY_LIFESPAN = 12 * 60 * 60;
const BUSY_HUE = 0x21;
const JOIN_WINDOW = windowKind(0x7061, import.meta.url, 'a lair joined'),
  EXIT_WINDOW = windowKind(0x7062, import.meta.url, 'Instance Exit'),
  REJOIN_WINDOW = windowKind(0x7063, import.meta.url, "a monster's lair offered"),
  LENS_WINDOW = windowKind(0x7064, import.meta.url, 'gorgon lenses replaced');
/** How long the offer of a freed lair waits for its answer. */
const OFFER_SECONDS = 60;

/** The lair's gate stepped through: the game's offer on 9250, OKAY (1) and CANCEL (2). */
const joinSheet = () =>
  // Are you sure you want to teleport your party to an unknown area?
  offerConfirm({ kind: JOIN_WINDOW, at: [50, 50], text: { cliloc: 1072525 }, ids: [1, 2] });

/** A queued party offered a lair freed: OK (1) at the right, CANCEL (2) at the left; it lapses after a minute. */
const rejoinSheet = () =>
  classicConfirm({
    width: 300,
    height: 100,
    frame: 0,
    at: [50, 50],
    kind: REJOIN_WINDOW,
    closeAfter: OFFER_SECONDS,
    parts: [
      { x: 0, y: 0, panel: [300, 100], art: 0x2436 },
      { x: 9, y: 8, cliloc: 1113737, width: 280, height: 20, color: 0x7fff }, // Monster's Lair
      { x: 9, y: 35, cliloc: 1113738, width: 272, height: 40, color: 0x7fff }, // Your party has gained entrance to a monster's lair. You may choose to join the fight or stay away.
      { x: 215, y: 75, agree: true, art: [0xfa5, 0xfa7], id: 1 },
      { x: 250, y: 75, cliloc: 1006044, width: 65, height: 20, color: 0x7fff }, // OK
      { x: 5, y: 75, agree: false, art: [0xfb1, 0xfb3], id: 2 },
      { x: 40, y: 75, cliloc: 1060051, width: 100, height: 20, color: 0x7fff }, // CANCEL
    ],
  });

/**
 * The Instance Exit, as the game draws it on 0xA28: that there is no coming
 * back, a round button to go and one to stay (on), and OK. It stands for
 * `'ok'`; it goes only with Yes! I must go! on (`answer.on('go')`).
 */
const exitSheet = () =>
  new Sheet<'ok'>({ width: 395, height: 217, frame: 0, at: [100, 100], kind: EXIT_WINDOW })
    .panel(0, 0, 395, 217, 0xa28)
    .cliloc(30, 20, 360, 20, 1113742, 0xfefe40) // Instance Exit
    .cliloc(30, 50, 360, 60, 1113743, 0xffffff) // You may not return to this instance while it is still in progress. ...
    .cliloc(30, 115, 345, 40, 1113747, 0x1db2d) // Do you really wish to leave the instance?
    .radio(30, 145, 'go', { art: [0x25f8, 0x25fb] })
    .cliloc(65, 145, 300, 25, 1113745, 0xffffff) // Yes! I must go!
    .radio(30, 178, 'stay', { on: true, art: [0x25f8, 0x25fb] })
    .cliloc(65, 178, 300, 25, 1113746, 0xffffff) // No, I am not done yet...
    .button(290, 175, 'ok', [0xf7, 0xf8], { id: 2 });

/** Gorgon lenses of another sort set over those in place: their charges are lost. OKAY (1) right of CANCEL (2). */
const lensSheet = () =>
  classicConfirm({
    width: 340,
    height: 160,
    kind: LENS_WINDOW,
    parts: [
      { x: 20, y: 15, cliloc: 1112597, width: 300, height: 20 }, // Replace active Gorgon Lenses
      { x: 20, y: 40, cliloc: 1112598, width: 300, height: 60 }, // The remaining charges of the active lenses will be lost. Do you wish to proceed?
      { x: 200, y: 115, agree: true, art: [0xf7, 0xf8], id: 1 },
      { x: 120, y: 115, agree: false, art: [0xf2, 0xf1], id: 2 },
    ],
  });

previews(
  'stygian lair joined',
  { 'the gate stepped through': joinSheet },
  {
    description: "A party's lair gate in Ter Mur stepped through: whether to go in.",
    file: import.meta.url,
  },
);
previews(
  'stygian lair offered',
  { 'a freed copy': rejoinSheet },
  {
    description:
      "A queued party's summoner offered the copy of a lair just freed: to join the fight, or stay away. It lapses after a minute.",
    file: import.meta.url,
  },
);
previews(
  'instance exit',
  { 'the gate out': exitSheet },
  {
    description:
      "A lair's gate out stepped through: there is no coming back while the fight goes on.",
    file: import.meta.url,
  },
);
previews(
  'gorgon lenses replaced',
  { 'of another sort': lensSheet },
  {
    description:
      'Gorgon lenses set into something worn that has lenses of another sort: the charges of those are lost.',
    file: import.meta.url,
  },
);
/** What hatches from a nest. */
const SNAKES = ['lava snake', 'snake', 'coral snake', 'giant serpent'];
/** What a snake charmer flute charms. */
const CHARMABLE = new Set(['lavasnake', 'snake', 'coralsnake', 'giantserpent', 'silverserpent']);
const CHARM_SECONDS = 20;
/** A lens's sorts and how often each turns the gaze, in per cent. */
export const LENS_POWER: Readonly<Record<string, number>> = {
  enhanced: 100,
  regular: 50,
  limited: 15,
};
/** Where lenses may go: a helm, at the neck, earrings, and (by its look) a shield. */
const HELM = 6,
  NECK = 10,
  EARRINGS = 18,
  SHIELD_HAND = 2;

export type CopyState = 'available' | 'reserved' | 'fighting' | 'looting';
interface Copy {
  state: CopyState;
  /** The party it is reserved for, and those of it inside. */
  party: number[];
  fighters: number[];
  /** Seconds left: until its master wakes, until the time is up. */
  left: number;
  boss?: number;
  bossKind?: string;
  helpers: number[];
  gate?: number;
  slain?: boolean;
  /**
   * The start of the shard it was last looked at in (`engine.run`): a restart puts everyone out of
   * the game. Its creatures are saved, but those kept from a start before creatures were saved are
   * not, and their serials are nobody's (`shard.creature` refuses them by it).
   */
  run?: number;
  /** After a restart, the seconds its party still has to come back into the game before those away are dropped from it. */
  back?: number;
  /** What its master has done once, and the waves it has left to call. */
  once?: string[];
}
interface Lair {
  summoner?: number;
  /** The key on each brazier, by serial, or nothing. */
  keys: (number | null)[];
  keyWait?: number;
  queue: number[][];
  copies: Copy[];
}
interface Built {
  braziers: number[];
  lights: number[];
  pieces: number[];
  exits: number[];
}
interface Grown {
  point: string;
  things: number[];
  wait: number;
}

export interface SaPeerlessStatus {
  key: string;
  name: string;
  raised: boolean;
  summoner: string | null;
  keysLaid: number;
  queued: number;
  copies: {
    index: number;
    state: CopyState;
    fighters: number;
    party: number;
    boss: { kind: string; hits: number; hitsMax: number } | null;
    minutesLeft: number | null;
  }[];
}

/** What the lairs' masters' scripts ask. */
export interface SaPeerlessBoss {
  /** Calls up a helper beside a spot, counted with its master's copy, so that it goes when the copy is freed. */
  helper(boss: Being, kind: string, at: Spot): Creature | undefined;
  /** A spot within so many tiles of another, where one may stand. */
  near(spot: Spot & { map: number }, range: number): Required<Spot>;
  /** The party fighting it, in its chamber. */
  fighters(boss: Being): Being[];
  /** True the first time it is asked for this boss and this name. */
  once(boss: Being, name: string): boolean;
  /** Whether a gorgon lens someone wears turns Medusa's gaze, spending a charge; they are told. */
  blockGaze(who: Being): boolean;
  /** A master has fallen: its party has fifteen minutes more. */
  slain(boss: Being): void;
}

export interface SaPeerless extends SaPeerlessBoss {
  generate(): number;
  remove(): number;
  status(): SaPeerlessStatus[];
  /** Ends a copy at once, everyone put out: by lair key and index. */
  reset(lair: string, index: number): boolean;
  kinds(): string[];
}

export default system(
  'sa-peerless',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    every,
    after,
    command,
    forbid,
    adjust,
    onLogin,
    onLogout,
  }) => {
    const lairs = (): Record<string, Lair> => store.get<Record<string, Lair>>('lairs') ?? {};
    const built = (): Record<string, Built> => store.get<Record<string, Built>>('built') ?? {};
    const fresh = (def: LairDef): Lair => ({
      keys: def.braziers.map(() => null),
      queue: [],
      copies: def.copies.map(() => ({
        state: 'available',
        party: [],
        fighters: [],
        left: 0,
        helpers: [],
      })),
    });
    const lairOf = (def: LairDef): Lair => lairs()[def.key] ?? fresh(def);
    const save = (def: LairDef, lair: Lair): void =>
      store.set('lairs', { ...lairs(), [def.key]: lair });
    const at = (p: Point): Required<Spot> => ({ map: TER_MUR, x: p[0], y: p[1], z: p[2] });
    const off = (def: LairDef, d: Point): Required<Spot> =>
      at([def.platform[0] + d[0], def.platform[1] + d[1], def.platform[2] + d[2]]);
    const open = (): boolean =>
      engine.era.atLeast('sa') && engine.maps().some((one) => one.id === TER_MUR && one.open);
    const alive = (serial: number | undefined): Being | undefined => {
      const one = serial === undefined ? undefined : shard.being(serial);
      return one && !one.dead && !one.gone ? one : undefined;
    };
    const pets = (): Pets | undefined => use<Pets>('pets');
    /** Makes what a master calls up, or the master itself, never born a paragon: none of these ever is. */
    const unborn = <T>(make: () => T): T =>
      use<{ notBorn<U>(make: () => U): U }>('paragons')?.notBorn(make) ?? make();
    const partyOf = (who: Being): Being[] =>
      use<{ membersOf(who: Being): Being[] }>('parties')?.membersOf(who) ?? [who];
    const inCopy = (copy: CopyDef, who: { map: number; x: number; y: number }): boolean =>
      who.map === TER_MUR && inRect(copy.bounds, who);
    /** The lair and copy someone stands in, if any. */
    const copyAt = (who: { map: number; x: number; y: number }) => {
      for (const def of LAIRS)
        for (const [index, copy] of def.copies.entries())
          if (inCopy(copy, who)) return { def, index, copy };
      return undefined;
    };
    /** The lair and copy a boss (or one of its helpers) is of. */
    const copyOfBoss = (boss: Being) => {
      for (const def of LAIRS) {
        const lair = lairOf(def);
        const index = lair.copies.findIndex(
          (one) => one.boss === boss.serial || one.helpers.includes(boss.serial),
        );
        if (index >= 0) return { def, lair, index };
      }
      return undefined;
    };

    // ---- the copies' instances ----------------------------------------------------------

    const instances = (): Instances | undefined => use<Instances>('instances');
    /** A copy's instance, if it is open; opened with nobody in it if `make` says so. */
    function heldOf(def: LairDef, index: number, make = false): Instance<Held> | undefined {
      const service = instances();
      if (!service) return undefined;
      const there = service.inRoom(lairKind(def), index) as Instance<Held> | undefined;
      if (there || !make) return there;
      const made = service.open<Held>(lairKind(def), [], {
        room: index,
        empty: true,
        data: { lair: def.key, copy: index },
      });
      return 'error' in made ? undefined : made;
    }
    /** A copy's instance as the copy stands: open while it is taken, those of its party inside its members, where the lair put them. */
    function sync(def: LairDef, index: number, copy: Copy): void {
      if (copy.state === 'available') return void heldOf(def, index)?.end('ended');
      const held = heldOf(def, index, true);
      if (!held) return;
      // The time left, as staff see it: the minute before its master wakes and the two hours after, or what is left.
      held.setEnd(Math.max(0, copy.left) + (copy.state === 'reserved' ? FIGHT_SECONDS : 0));
      for (const serial of held.members)
        if (!copy.fighters.includes(serial)) held.remove(serial, 'left');
      for (const serial of copy.fighters) {
        const who = shard.being(serial);
        if (who && !who.gone && !held.has(who)) held.add(who, 'here');
      }
    }
    const heldCopy = (held: Instance<Held>) => {
      const def = LAIRS.find((one) => one.key === held.data.lair);
      const copy = def ? lairOf(def).copies[held.data.copy] : undefined;
      return def && copy ? { def, index: held.data.copy, copy } : undefined;
    };

    lairHooks = {
      // Staff put one of a copy's party out (the panel, "[instance out"): put out by the platform, as the time up puts them.
      left(held, who, serial, why) {
        const found = heldCopy(held);
        if (!found || !found.copy.fighters.includes(serial)) return;
        const one = who ?? shard.being(serial);
        if (one) kick(found.def, found.index, one, why);
        else leave(found.def, found.index, serial, why);
      },
      // Staff ended it: freed as "[sapeerless reset" frees it.
      ended(held) {
        const found = heldCopy(held);
        if (found && found.copy.state !== 'available') free(found.def, found.index, 'reset');
      },
    };

    function near(spot: Spot & { map: number }, range: number): Required<Spot> {
      for (let i = 0; i < 10; i++) {
        const x = spot.x + between(-range, range);
        const y = spot.y + between(-range, range);
        const z = engine.standableZ({ map: spot.map, x, y, z: spot.z ?? 0 });
        if (z !== undefined) return { map: spot.map, x, y, z };
      }
      return { map: spot.map, x: spot.x, y: spot.y, z: spot.z ?? 0 };
    }

    /** Carries someone and their living pets within five tiles to a spot. */
    function carry(who: Being, to: Required<Spot>): void {
      const following = (pets()?.petsOf(who) ?? []).filter(
        (pet) => pet.map === who.map && !pet.dead && who.distanceTo(pet) <= 5,
      );
      for (const one of [...following, who]) {
        engine.sparkle({ map: one.map, x: one.x, y: one.y, z: one.z }, 0x3728, 0x1fe);
        engine.teleport(one, to);
      }
    }

    // ---- the braziers --------------------------------------------------------------

    function useBrazier(brazier: Thing, by: Being): void {
      const found = Object.entries(built()).find(([, b]) => b.braziers.includes(brazier.serial));
      const def = found && LAIRS.find((one) => one.key === found[0]);
      if (!found || !def || !open()) return;
      if (!brazier.spot || brazier.map !== by.map || by.distanceTo(brazier.spot) > 2)
        return by.tellCliloc(500446); // That is too far away.
      const lair = lairOf(def);
      const index = found[1].braziers.indexOf(brazier.serial);
      if (lair.summoner !== undefined && lair.summoner !== by.serial) return by.tellCliloc(502221); // Someone else is already using this item.
      const laid = lair.keys[index];
      if (laid && shard.thing(laid)?.exists) return by.tellCliloc(1112701); // I've already accepted your offering.
      by.pickThen((picked) => sacrifice(def, index, brazier, by, picked?.thing), undefined);
      by.tell('What would you like to sacrifice?');
    }

    function sacrifice(
      def: LairDef,
      index: number,
      brazier: Thing,
      by: Being,
      given: Thing | undefined,
    ): void {
      if (!given?.exists) return;
      if (!brazier.spot || brazier.map !== by.map || by.distanceTo(brazier.spot) > 2)
        return by.tellCliloc(500446); // That is too far away.
      const lair = lairOf(def);
      const laid = lair.keys[index];
      // Another may have laid the first key, or this brazier's, while this one was choosing.
      if (
        (lair.summoner !== undefined && lair.summoner !== by.serial) ||
        (laid && shard.thing(laid)?.exists)
      )
        return by.tellCliloc(502221); // Someone else is already using this item.
      if (!by.pack || !given.isWithin(by.pack)) return by.tellCliloc(1049486); // You can only sacrifice items that are in your backpack!
      if (given.kind !== def.keyKind) {
        by.tell('I do not want that!');
        by.lightning();
        return;
      }
      const one = given.amount > 1 ? (given.split(1) ?? given) : given;
      const spot = { ...brazier.spot, map: TER_MUR, z: (brazier.spot.z ?? 0) + 1 };
      one.place(spot);
      one.setFixed(true);
      engine.sparkle(spot, 0x3728, 0x29);
      lair.keys[index] = one.serial;
      lair.summoner = by.serial;
      save(def, lair);
      validate(def, by);
    }

    /** The keys laid: all four, and the party goes in or is queued; fewer, and a minute to finish. */
    function validate(def: LairDef, summoner: Being): void {
      const lair = lairOf(def);
      if (lair.keys.some((serial) => !serial || !shard.thing(serial)?.exists)) {
        lair.keyWait = KEY_WAIT;
        save(def, lair);
        return;
      }
      delete lair.keyWait;
      const party = partyOf(summoner).map((who) => who.serial);
      const queued = party.filter((serial) => lair.queue.some((other) => other.includes(serial)));
      if (queued.length > 0) {
        summoner.tellCliloc(1113574); // Your party cannot join the queue because the following members have already registered with another group:
        for (const serial of queued) summoner.tell(shard.nameOf(serial) ?? String(serial));
        clearKeys(def, lair, summoner);
        return;
      }
      const free = lair.copies.findIndex((copy) => copy.state === 'available');
      if (free < 0) {
        lair.queue.push(party);
        summoner.tellCliloc(1113575); // Your party has been successfully added to the queue for this instance.
        shard.emit('queued', { lair: def.key, party: party.length, queue: lair.queue.length });
        clearKeys(def, lair);
        return;
      }
      clearKeys(def, lair);
      activate(def, free, party);
      const gate = shard.create('instance enter gate', off(def, [0, 0, 5]), 1, { passing: true });
      if (gate) {
        gate.setFixed(true);
        gate.set('lair', def.key);
        gate.set('copy', free);
        const now = lairOf(def);
        now.copies[free]!.gate = gate.serial;
        save(def, now);
        after(GATE_SECONDS, () => gate.exists && gate.remove());
      }
    }

    /** The braziers emptied: the keys used up, or given back to the summoner. */
    function clearKeys(def: LairDef, lair: Lair, giveBack?: Being): void {
      for (const serial of lair.keys) {
        const key = serial ? shard.thing(serial) : undefined;
        if (!key?.exists) continue;
        if (giveBack?.pack) {
          key.setFixed(false);
          key.putIn(giveBack.pack);
        } else key.remove();
      }
      if (giveBack) giveBack.tellCliloc(1113576); // Your sacrificial keys have been returned to you.
      lair.keys = def.braziers.map(() => null);
      delete lair.summoner;
      delete lair.keyWait;
      save(def, lair);
    }

    // ---- a copy taken, fought and freed ------------------------------------------------

    function setLight(def: LairDef, index: number, busy: boolean): void {
      const serial = built()[def.key]?.lights[index];
      if (serial !== undefined) shard.thing(serial)?.setHue(busy ? BUSY_HUE : 0);
    }

    function activate(def: LairDef, index: number, party: number[]): void {
      const lair = lairOf(def);
      lair.copies[index] = {
        state: 'reserved',
        party,
        fighters: [],
        left: START_SECONDS,
        helpers: [],
        run: engine.run,
      };
      save(def, lair);
      setLight(def, index, true);
      heldOf(def, index, true);
      shard.emit('reserved', { lair: def.key, copy: index, party: party.length });
    }

    /** A copy's master wakes. `again` is for one lost with the fight under way (made before creatures were saved): the time left runs on, and nobody is told. */
    function startFight(def: LairDef, index: number, again = false): void {
      const lair = lairOf(def);
      const copy = lair.copies[index]!;
      const spot = at(def.copies[index]!.boss);
      const boss = unborn(() => shard.spawn(def.boss, spot));
      copy.state = 'fighting';
      if (!again) copy.left = FIGHT_SECONDS;
      delete copy.boss;
      delete copy.once;
      if (boss) {
        boss.setHome(spot, 15);
        copy.boss = boss.serial;
        copy.bossKind = boss.kind;
      }
      save(def, lair);
      if (again) return;
      shard.emit('awakened', {
        lair: def.key,
        copy: index,
        boss: boss?.kind ?? def.boss,
        fighters: copy.fighters.length,
      });
    }

    /** Joins someone to a copy's party inside, with their pets. */
    function enter(def: LairDef, index: number, who: Being): void {
      const lair = lairOf(def);
      const copy = lair.copies[index]!;
      if (copy.state !== 'reserved' || who.dead) return;
      carry(who, at(def.copies[index]!.entrance));
      if (!copy.fighters.includes(who.serial)) copy.fighters.push(who.serial);
      save(def, lair);
      const held = heldOf(def, index, true);
      if (held && !held.has(who)) held.add(who, 'here');
    }

    /** Puts someone out by the platform; they are no longer of the copy's party. */
    function kick(def: LairDef, index: number, who: Being, why: LeftWhy = 'left'): void {
      if (inCopy(def.copies[index]!, who)) carry(who, at(def.exit));
      leave(def, index, who.serial, why);
    }
    /** Someone no longer of a copy's party, nor of its instance. */
    function leave(def: LairDef, index: number, serial: number, why: LeftWhy = 'left'): void {
      const lair = lairOf(def);
      const copy = lair.copies[index]!;
      if (!copy.fighters.includes(serial)) return;
      copy.fighters = copy.fighters.filter((one) => one !== serial);
      save(def, lair);
      heldOf(def, index)?.remove(serial, why);
    }
    /** Why a copy's instance ends, by why the copy was freed. */
    const FREED_WHY: Record<'empty' | 'time' | 'reset' | 'removed', LeftWhy> = {
      empty: 'empty',
      time: 'time',
      reset: 'staff',
      removed: 'ended',
    };

    function free(def: LairDef, index: number, why: 'empty' | 'time' | 'reset' | 'removed'): void {
      const lair = lairOf(def);
      const copy = lair.copies[index]!;
      for (const serial of [...copy.fighters]) {
        const who = shard.being(serial);
        if (who) kick(def, index, who, FREED_WHY[why]);
      }
      // Its master and helpers, saved, go with it; those made before creatures were saved went with
      // that start of the shard, and their serials may be others' now (`shard.creature` refuses them).
      const boss = shard.creature(copy.boss, copy.bossKind, copy.run);
      if (boss && !boss.dead) engine.remove(boss);
      for (const serial of copy.helpers) {
        const helper = shard.creature(serial, undefined, copy.run);
        if (helper && !helper.dead) engine.remove(helper);
      }
      if (copy.gate !== undefined) shard.thing(copy.gate)?.remove();
      const now = lairOf(def);
      now.copies[index] = { state: 'available', party: [], fighters: [], left: 0, helpers: [] };
      save(def, now);
      setLight(def, index, false);
      // Its instance ends with it: whoever is still of it (out of the game) is put out on coming back, by the lair.
      heldOf(def, index)?.end(FREED_WHY[why]);
      shard.emit('freed', { lair: def.key, copy: index, why });
      // The next party queued is offered it.
      const next = now.queue.shift();
      save(def, now);
      if (!next) return;
      activate(def, index, next);
      for (const serial of next) {
        const who = shard.being(serial);
        if (!who?.connected || who.map !== TER_MUR) continue;
        rejoinSheet().showThen(who, (answer) => {
          if (answer?.pressed === true) enter(def, index, who);
        });
      }
    }

    every(1, () => {
      for (const def of LAIRS) {
        const lair = lairs()[def.key];
        if (!lair) continue;
        if (lair.keyWait !== undefined) {
          lair.keyWait--;
          save(def, lair);
          if (lair.keyWait <= 0) clearKeys(def, lair);
        }
        lair.copies.forEach((copy, index) => {
          if (copy.state === 'available') return;
          const area = def.copies[index]!;
          // The shard has started again since: everyone was put out of the game, and its party has
          // five minutes to come back before those away are dropped from it. Its master and helpers
          // are saved, and there as they stood; a master made before creatures were saved was lost
          // to it, and is called up again, whole, with the time that was left.
          if (copy.run !== engine.run) {
            const before = copy.run;
            copy.helpers = copy.helpers.filter(
              (serial) => shard.creature(serial, undefined, before) !== undefined,
            );
            const master =
              copy.boss === undefined
                ? undefined
                : shard.creature(copy.boss, copy.bossKind, before);
            copy.run = engine.run;
            copy.back = RETURN_SECONDS;
            if (!master) delete copy.boss;
            save(def, lair);
            if (!master && copy.state === 'fighting' && !copy.slain && copy.fighters.length > 0) {
              startFight(def, index, true);
              return;
            }
          }
          if (copy.back !== undefined && --copy.back <= 0) delete copy.back;
          // Whoever has left its chamber, by whatever way, is no longer of its party.
          const still = copy.fighters.filter((serial) => {
            const who = shard.being(serial);
            return who === undefined ? copy.back !== undefined : inCopy(area, who);
          });
          if (still.length !== copy.fighters.length) {
            const gone = copy.fighters.filter((serial) => !still.includes(serial));
            copy.fighters = still;
            save(def, lair);
            for (const serial of gone)
              heldOf(def, index)?.remove(serial, shard.being(serial) ? 'left' : 'away');
          }
          copy.left--;
          if (copy.state === 'reserved') {
            save(def, lair);
            if (copy.left <= 0) startFight(def, index);
            return;
          }
          if (copy.fighters.length === 0) return free(def, index, 'empty');
          if (copy.state === 'fighting' && !alive(copy.boss)) {
            const boss = copy.boss !== undefined ? shard.being(copy.boss) : undefined;
            // Gone from the world without dying: staff took it away.
            if (!copy.slain && !boss?.dead) return free(def, index, 'removed');
            copy.state = 'looting';
            copy.left = AFTER_SLAIN;
            save(def, lair);
            return;
          }
          save(def, lair);
          if (copy.left <= 0) free(def, index, 'time');
        });
      }
      // Each copy's instance as the copy now stands (one taken before copies were instances is given one).
      for (const def of LAIRS) lairOf(def).copies.forEach((copy, index) => sync(def, index, copy));
    });

    function slain(boss: Being): void {
      const found = copyOfBoss(boss);
      if (!found || found.lair.copies[found.index]!.boss !== boss.serial) return;
      const copy = found.lair.copies[found.index]!;
      copy.slain = true;
      copy.state = 'looting';
      copy.left = AFTER_SLAIN;
      save(found.def, found.lair);
      for (const serial of copy.fighters) shard.being(serial)?.tellCliloc(1072681); // The master of this realm has been slain! You may only stay here so long.
      shard.emit('slain', {
        lair: found.def.key,
        copy: found.index,
        boss: boss.kind,
        fighters: copy.fighters.map((serial) => shard.nameOf(serial) ?? serial),
      });
    }

    // ---- the windows -----------------------------------------------------------------

    function stepEnterGate(gate: Thing, who: Being): void {
      if (!who.isPlayer || who.dead) return;
      const def = LAIRS.find((one) => one.key === gate.data['lair']);
      const index = Number(gate.data['copy']);
      const copy = def ? lairOf(def).copies[index] : undefined;
      if (!def || !copy) return;
      if (!copy.party.includes(who.serial)) return who.tellCliloc(1113573); // This instance has been reserved for another party.
      joinSheet().showThen(who, (answer) => {
        if (answer?.pressed === true) enter(def, index, who);
      });
    }

    function stepExitGate(gate: Thing, who: Being): void {
      if (!who.isPlayer) return;
      const to = at(LAIRS.find((one) => one.key === gate.data['lair'])?.exitGateTo ?? [0, 0, 0]);
      exitSheet().showThen(who, (answer) => {
        if (answer?.pressed !== 'ok' || !answer.on('go')) return;
        if (!gate.spot || who.map !== gate.map || who.distanceTo(gate.spot) > 2)
          return who.tellCliloc(500446); // That is too far away.
        const where = copyAt(who);
        carry(who, to);
        if (where) leave(where.def, where.index, who.serial, 'left');
      });
    }

    // Nobody recalls or makes a sacred journey out of a lair.
    forbid('cast', (caster, spell) =>
      copyAt(caster) && /^(recall|sacred journey)$/i.test(spell)
        ? 'Thy spell doth not appear to work...'
        : undefined,
    );
    // Whoever leaves the game in a lair leaves its party.
    onLogout(({ serial }) => {
      for (const def of LAIRS)
        lairOf(def).copies.forEach((copy, index) => {
          if (copy.fighters.includes(serial)) leave(def, index, serial, 'away');
        });
    });
    // Whoever comes back into the game in a lair and is no longer of its party is put out.
    onLogin((who) => {
      const where = copyAt(who);
      if (!where || who.isStaff) return;
      const copy = lairOf(where.def).copies[where.index]!;
      if (copy.fighters.includes(who.serial)) return;
      engine.teleport(who, at(where.def.exit));
    });

    // ---- the keys' lifespans ---------------------------------------------------------

    const tracked = (): number[] => store.get<number[]>('lifespans') ?? [];
    function track(thing: Thing): void {
      if (thing.data['blessed'] !== true) thing.set('blessed', true);
      if (typeof thing.data['lifespan'] === 'number') return;
      thing.set('lifespan', KEY_LIFESPAN);
      store.set('lifespans', [...tracked(), thing.serial]);
    }
    every(10, () => {
      const keep: number[] = [];
      for (const serial of tracked()) {
        const thing = shard.thing(serial);
        if (!thing?.exists) continue;
        // One laid on a brazier is spent there.
        if (thing.fixed) {
          keep.push(serial);
          continue;
        }
        const left = Number(thing.data['lifespan'] ?? 0) - 10;
        if (left > 0) {
          thing.set('lifespan', left);
          keep.push(serial);
          continue;
        }
        const label = Number(thing.data['label'] ?? 0);
        thing.holder?.tellCliloc(1072515, undefined, { args: label ? `#${label}` : thing.name }); // The ~1_name~ expired...
        thing.remove();
      }
      if (keep.length !== tracked().length) store.set('lifespans', keep);
    });
    function keyTooltip(thing: Thing): TooltipLine[] {
      const left = Math.max(0, Number(thing.data['lifespan'] ?? KEY_LIFESPAN));
      const hours = Math.floor(left / 3600);
      const minutes = Math.floor((left % 3600) / 60);
      if (hours > 1) return [{ cliloc: 1153090, args: String(hours) }]; // Lifespan: ~1_val~ hours
      if (minutes > 1) return [{ cliloc: 1153089, args: String(minutes) }]; // Lifespan: ~1_val~ minutes
      return [{ cliloc: 1072517, args: String(left % 60) }]; // Lifespan: ~1_val~ seconds
    }

    // ---- the serpents' nests and the snake charmer's flute ------------------------------

    function collapse(nest: Thing, by?: Being): void {
      by?.tellCliloc(1112583); // The nest collapses.
      nest.remove();
    }
    function hatch(nest: Thing, by?: Being): void {
      by?.tellCliloc(1112577); // A swarm of snakes springs forth from the nest and attacks you!!!
      const spot = nest.spot ? { ...nest.spot, map: nest.map ?? TER_MUR } : undefined;
      if (spot)
        for (let i = 0; i < 4; i++) {
          const snake = unborn(() => shard.spawn(SNAKES[random(SNAKES.length)]!, near(spot, 1)));
          if (snake && by) snake.attack(by);
        }
      collapse(nest, by);
    }
    function useNest(nest: Thing, by: Being): void {
      if (!nest.spot || nest.map !== by.map || by.distanceTo(nest.spot) > 1)
        return by.tellCliloc(1076766); // That is too far away.
      by.reveal();
      if (Math.random() < 0.025) {
        by.give('rare serpent egg') ?? by.drop('rare serpent egg');
        by.tellCliloc(1112581); // You reach in and find a rare serpent egg!!
        shard.emit('egg', { ...engine.describe(by), how: 'hand' });
        return;
      }
      switch (random(3)) {
        case 0:
          return by.tellCliloc(1112578); // You try to reach the eggs, but the hole is too deep.
        case 1:
          by.tellCliloc(1112579); // You reach in but clumsily destroy the eggs inside the nest.
          return collapse(nest, by);
        default:
          by.tellCliloc(1112580); // Beware! You've hatched the eggs!!
          hatch(nest, by);
          by.tellCliloc(1112940, by, { hue: 33 }); // Your hand remains stuck!!!
          by.setFrozen(true);
          after(5, () => {
            if (by.gone) return;
            by.setFrozen(false);
            by.tellCliloc(1112941, by, { hue: 65 }); // You manage to free your hand!
          });
      }
    }

    /** The snakes charmed, by serial: who charmed them, where they go, and how long the charm has left. */
    const charmed = new Map<number, { by: number; to: Spot; left: number; searching?: boolean }>();
    function endCharm(snake: Being): void {
      const charm = charmed.get(snake.serial);
      if (!charm) return;
      charmed.delete(snake.serial);
      if (!snake.gone) snake.setFrozen(false);
      shard.being(charm.by)?.tellCliloc(1112181, snake); // The charm seems to wear off.
    }
    function useFlute(flute: Thing, by: Being): void {
      if (!by.pack || !flute.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      if (Number(by.data['flute rested'] ?? 0) > engine.now()) return by.tellCliloc(1072306); // You must wait a moment for it to recharge.
      by.tellCliloc(1112175); // Target the serpent you wish to entice.
      by.pickThen((picked) => {
        const snake = picked?.being;
        if (!snake || snake.isPlayer || !CHARMABLE.has(snake.kind) || snake.distanceTo(by) > 12)
          return by.tellCliloc(1112176); // That is not a snake or serpent.
        if (charmed.has(snake.serial)) return by.tellCliloc(502802, snake); // Someone else is already taming this.
        by.tellCliloc(502475); // Click where you wish the animal to go.
        by.pickThen(
          (where) => {
            const to = where?.spot ?? where?.thing?.spot;
            if (!to) return;
            if (snake.distanceTo(to) > 10) return by.tellCliloc(500643); // Target is too far away.
            charmed.set(snake.serial, { by: by.serial, to, left: CHARM_SECONDS });
            by.tellCliloc(502479); // The animal walks where it was instructed to.
            by.data['flute rested'] = engine.now() + 5;
            by.sound(0x504);
            const uses = Number(flute.data['uses'] ?? 1) - 1;
            if (uses <= 0) {
              by.tellCliloc(1112177); // You broke your snake charmer flute.
              flute.remove();
            } else flute.set('uses', uses);
          },
          undefined,
          { ground: true },
        );
      });
    }
    /** A charmed snake walks to where it was sent; at a nest it searches it. */
    every(0.5, () => {
      for (const [serial, charm] of charmed) {
        const snake = shard.being(serial);
        const master = shard.being(charm.by);
        charm.left -= 0.5;
        if (!snake || snake.dead || !master || master.distanceTo(snake) > 10 || charm.left <= 0) {
          if (snake && !charm.searching) endCharm(snake);
          else if (!snake) charmed.delete(serial);
          continue;
        }
        if (charm.searching) continue;
        const nest = shard
          .thingsAt({ map: snake.map, x: snake.x, y: snake.y })
          .find((thing) => thing.kind === 'serpent nest');
        if (nest) {
          stepNest(nest, snake);
          continue;
        }
        if (snake.x === charm.to.x && snake.y === charm.to.y) continue;
        const dx = Math.sign(charm.to.x - snake.x);
        const dy = Math.sign(charm.to.y - snake.y);
        const direction = [
          [7, 0, 1],
          [6, -1, 2],
          [5, 4, 3],
        ][dy + 1]![dx + 1]!;
        if (direction >= 0) snake.step(direction);
      }
    });
    function stepNest(nest: Thing, who: Being): void {
      const charm = charmed.get(who.serial);
      if (!charm || charm.searching) return;
      const master = shard.being(charm.by);
      master?.tellCliloc(1112588); // The snake begins searching for rare eggs.
      charm.searching = true;
      who.setFrozen(true);
      after(between(1, 5), () => {
        charmed.delete(who.serial);
        if (who.gone || who.dead) return;
        who.setFrozen(false);
        master?.tellCliloc(1112181, who); // The charm seems to wear off.
        if (!master || !nest.exists) return;
        if (Math.random() < 0.1) {
          master.tellCliloc(1112586); // The snake finds a rare egg and drags it out of the nest!
          if (nest.spot)
            shard.create('rare serpent egg', { ...nest.spot, map: nest.map ?? TER_MUR });
          shard.emit('egg', { ...engine.describe(master), how: 'charmed' });
          return collapse(nest, master);
        }
        switch (random(3)) {
          case 0:
            master.tellCliloc(1112585); // Beware! The snake has hatched some of the eggs!!
            return hatch(nest, master);
          case 1:
            return master.tellCliloc(1112584); // The snake searches the nest and finds nothing.
          default:
            master.tellCliloc(1112584);
            return collapse(nest, master);
        }
      });
    }

    const NEST_KINDS = ['serpentnest'];
    const grown = (): Grown[] => store.get<Grown[]>('nests') ?? [];
    const nestPoints = () =>
      engine
        .spawnPoints()
        .filter(
          (p) =>
            p.map === TER_MUR &&
            open() &&
            p.entries.some((e) => NEST_KINDS.includes(e.kind.toLowerCase())),
        );
    function grow(point: ReturnType<typeof nestPoints>[number], record: Grown): void {
      const nest = shard.create(
        'serpent nest',
        near({ map: point.map, x: point.x, y: point.y, z: point.z }, point.range),
      );
      if (!nest) return;
      nest.setFixed(true);
      record.things.push(nest.serial);
    }
    every(30, () => {
      const records = grown();
      if (records.length === 0) return;
      const points = nestPoints();
      for (const record of records) {
        const point = points.find((p) => p.id === record.point);
        if (!point) continue;
        record.things = record.things.filter((serial) => shard.thing(serial)?.exists);
        if (record.things.length >= 1) continue;
        record.wait -= 30;
        if (record.wait > 0) continue;
        grow(point, record);
        record.wait = between(point.minDelay, point.maxDelay);
      }
      store.set('nests', records);
    });

    // ---- gorgon lenses ---------------------------------------------------------------

    const lensSlot = (thing: Thing): boolean =>
      thing.wornOn === HELM ||
      thing.wornOn === NECK ||
      (thing.wornOn === EARRINGS && thing.arms?.armour !== undefined) ||
      (thing.wornOn === SHIELD_HAND && thing.arms?.armour !== undefined);
    function setLens(lens: Thing, into: Thing, by: Being): void {
      into.set('gorgonCharges', between(28, 40));
      into.set('gorgonLens', lens.data['lens'] ?? 'regular');
      by.tellCliloc(1112595); // You enhance the item with Gorgon Lenses!
      lens.consume(1);
    }
    function useLens(lens: Thing, by: Being): void {
      if (!by.pack || !lens.isWithin(by.pack)) return by.tellCliloc(1054107); // This item must be in your backpack.
      by.tellCliloc(1112596); // Which item do you wish to enhance with Gorgon Lenses?
      by.pickThen((picked) => {
        const into = picked?.thing;
        if (!into) return by.tellCliloc(1112594); // You cannot place gorgon lenses on this.
        if (!lens.exists || !by.pack || !lens.isWithin(by.pack) || !into.isWithin(by.pack))
          return by.tellCliloc(1054107); // This item must be in your backpack.
        if (!lensSlot(into)) return by.tellCliloc(1112594); // You cannot place gorgon lenses on this.
        const charges = Number(into.data['gorgonCharges'] ?? 0);
        if (charges > 0 && into.data['gorgonLens'] !== (lens.data['lens'] ?? 'regular')) {
          lensSheet().showThen(by, (answer) => {
            if (answer?.pressed !== true) return;
            if (!lens.exists || !by.pack || !lens.isWithin(by.pack) || !into.isWithin(by.pack))
              return by.tellCliloc(1054107); // This item must be in your backpack.
            setLens(lens, into, by);
          });
          return;
        }
        // Of the same sort, the charges add up.
        const before = charges;
        setLens(lens, into, by);
        into.set('gorgonCharges', before + Number(into.data['gorgonCharges'] ?? 0));
      });
    }

    /** Whether something worn turns Medusa's gaze: the helm first, then the shield, the neck and the earrings. */
    function blockGaze(who: Being): boolean {
      const worn = who.worn();
      for (const layer of [HELM, SHIELD_HAND, NECK, EARRINGS]) {
        const thing = worn.find((one) => one.layer === layer)?.thing;
        const charges = Number(thing?.data['gorgonCharges'] ?? 0);
        if (!thing || charges <= 0) continue;
        const power = LENS_POWER[String(thing.data['gorgonLens'] ?? 'regular')] ?? 0;
        if (power <= random(100)) continue;
        thing.set('gorgonCharges', charges - 1 > 0 ? charges - 1 : undefined);
        if (charges - 1 <= 0) thing.set('gorgonLens', undefined);
        const left = who
          .worn()
          .reduce((sum, one) => sum + Number(one.thing.data['gorgonCharges'] ?? 0), 0);
        if (left === 0)
          who.tellCliloc(1112600); // Your lenses crumble. You are no longer protected from Medusa's gaze!
        else who.tellCliloc(1112599); // Your Gorgon Lens deflect Medusa's petrifying gaze!
        return true;
      }
      return false;
    }

    // ---- what the masters ask -----------------------------------------------------------

    function helper(boss: Being, kind: string, spot: Spot): Creature | undefined {
      const where = { map: spot.map ?? boss.map, x: spot.x, y: spot.y, z: spot.z ?? boss.z };
      const one = unborn(() => shard.spawn(kind, where));
      if (!one) return undefined;
      one.setHome(where, 4);
      const found = copyOfBoss(boss);
      if (found) {
        found.lair.copies[found.index]!.helpers.push(one.serial);
        save(found.def, found.lair);
      }
      return one;
    }
    const fighters = (boss: Being): Being[] => {
      const found = copyOfBoss(boss);
      return found
        ? found.lair.copies[found.index]!.fighters.map((serial) => shard.being(serial)).filter(
            (who): who is Being => who !== undefined,
          )
        : [];
    };
    function once(boss: Being, name: string): boolean {
      const found = copyOfBoss(boss);
      if (!found) {
        if (boss.data[`sa peerless ${name}`]) return false;
        boss.data[`sa peerless ${name}`] = true;
        return true;
      }
      const copy = found.lair.copies[found.index]!;
      if (copy.once?.includes(name)) return false;
      copy.once = [...(copy.once ?? []), name];
      save(found.def, found.lair);
      return true;
    }

    /**
     * Whether someone is stone. Stone for a while, the moment it ends is kept on them by the game's
     * clock: once it is past they are free, though the wait that was to free them was lost to a
     * restart (or they were out of the game as it ran).
     */
    function stone(who: Being): boolean {
      if (!who.data['petrified']) return false;
      const until = who.data['petrified until'];
      if (typeof until === 'number' && engine.now() >= until) {
        unpetrify(who);
        return false;
      }
      return true;
    }
    // A petrified one is a statue: nothing harms it, nor does it harm anything.
    forbid('harm', (by, target) => (stone(target) || stone(by) ? true : undefined));
    adjust('harm', (target, _from, damage) => (stone(target) ? 0 : damage));
    // One stoned for a while who comes back into the game: free if the while is past, else held until it is.
    onLogin((who) => {
      if (!stone(who)) return;
      const until = who.data['petrified until'];
      if (typeof until !== 'number') return;
      who.setFrozen(true);
      stoneIcon(who, until - engine.now());
      after(until - engine.now(), () => {
        if (!who.gone && who.data['petrified until'] === until) unpetrify(who);
      });
    });

    // ---- raising it all ------------------------------------------------------------------

    function place(what: string | number, spot: Required<Spot>, hue = 0): Thing | undefined {
      const thing = shard.create(what, spot);
      if (!thing) return undefined;
      thing.place(spot);
      thing.setFixed(true);
      if (hue) thing.setHue(hue);
      return thing;
    }

    function generate(): number {
      if (!open()) return 0;
      const b = built();
      let made = 0;
      for (const def of LAIRS) {
        if (b[def.key]) continue;
        const pieces = def.pieces
          .map(([graphic, dx, dy, dz]) => place(graphic, off(def, [dx, dy, dz]), def.hue))
          .filter((one): one is Thing => one !== undefined)
          .map((one) => one.serial);
        const braziers = def.braziers
          .map((d) => place('sa peerless brazier', off(def, d)))
          .filter((one): one is Thing => one !== undefined)
          .map((one) => one.serial);
        const lights = def.copies
          .map((copy) => place('sa peerless light', off(def, copy.light)))
          .filter((one): one is Thing => one !== undefined)
          .map((one) => one.serial);
        const exits = def.copies
          .map((copy) => {
            const gate = place('instance exit gate', at(copy.exitGate));
            gate?.set('lair', def.key);
            return gate;
          })
          .filter((one): one is Thing => one !== undefined)
          .map((one) => one.serial);
        b[def.key] = { braziers, lights, pieces, exits };
        made += braziers.length + lights.length + pieces.length + exits.length;
        if (!lairs()[def.key]) save(def, fresh(def));
      }
      store.set('built', b);
      // The serpents' nests, one at each of their spawn points.
      const records = grown();
      for (const point of nestPoints()) {
        if (records.some((r) => r.point === point.id)) continue;
        const record: Grown = { point: point.id, things: [], wait: 0 };
        grow(point, record);
        record.wait = between(point.minDelay, point.maxDelay);
        records.push(record);
        made += record.things.length;
      }
      store.set('nests', records);
      return made;
    }

    function remove(): number {
      let taken = 0;
      for (const def of LAIRS) {
        const lair = lairs()[def.key];
        if (!lair) continue;
        lair.copies.forEach(
          (copy, index) => copy.state !== 'available' && free(def, index, 'reset'),
        );
        clearKeys(def, lairOf(def));
      }
      for (const b of Object.values(built()))
        for (const serial of [...b.braziers, ...b.lights, ...b.pieces, ...b.exits]) {
          const thing = shard.thing(serial);
          if (thing) [taken] = [taken + 1, thing.remove()];
        }
      for (const record of grown())
        for (const serial of record.things) {
          const thing = shard.thing(serial);
          if (thing) [taken] = [taken + 1, thing.remove()];
        }
      store.delete('built');
      store.delete('lairs');
      store.delete('nests');
      return taken;
    }

    function status(): SaPeerlessStatus[] {
      const b = built();
      return LAIRS.map((def) => {
        const lair = lairOf(def);
        return {
          key: def.key,
          name: def.name,
          raised: b[def.key] !== undefined,
          summoner: lair.summoner !== undefined ? (shard.nameOf(lair.summoner) ?? null) : null,
          keysLaid: lair.keys.filter((serial) => serial && shard.thing(serial)?.exists).length,
          queued: lair.queue.length,
          copies: lair.copies.map((copy, index) => {
            const boss = alive(copy.boss);
            return {
              index,
              state: copy.state,
              fighters: copy.fighters.length,
              party: copy.party.length,
              boss: boss ? { kind: boss.kind, hits: boss.hits, hitsMax: boss.hitsMax } : null,
              minutesLeft: copy.state === 'available' ? null : Math.ceil(copy.left / 60),
            };
          }),
        };
      });
    }

    function reset(key: string, index: number): boolean {
      const def = LAIRS.find((one) => one.key === key);
      if (!def || !def.copies[index]) return false;
      if (lairOf(def).copies[index]!.state !== 'available') free(def, index, 'reset');
      return true;
    }

    command('sapeerless', {
      access: 'gm',
      usage: 'sapeerless [status | remove | reset <medusa|dragon> <1-3>]',
      help: "raises Stygian Abyss's instanced lairs (Medusa's and the Stygian Dragon's platforms, braziers, lights and the gates out, and the serpents' nests); with remove takes them away; with status says how each copy stands; with reset frees a copy, everyone put out",
      run(by: Being, args) {
        if (args[0] === 'remove') return by.tell(`Took away ${remove()} of the lairs' things.`);
        if (args[0] === 'status') {
          for (const one of status())
            by.tell(
              `${one.name}: ${one.raised ? 'raised' : 'not raised'}, ${one.keysLaid} keys laid${one.summoner ? ` by ${one.summoner}` : ''}, ${one.queued} parties queued; ${one.copies.map((c) => `${c.index + 1} ${c.state}${c.fighters ? ` (${c.fighters})` : ''}${c.minutesLeft !== null ? ` ${c.minutesLeft}m` : ''}`).join(', ')}.`,
            );
          return;
        }
        if (args[0] === 'reset') {
          const key = args[1] === 'dragon' ? 'stygian dragon' : (args[1] ?? '');
          const index = Number(args[2] ?? 0) - 1;
          return by.tell(reset(key, index) ? 'Freed it.' : 'There is no such copy.');
        }
        if (!open())
          return by.tell('The lairs come with Stygian Abyss, on Ter Mur, which this world lacks.');
        by.tell(`Raised ${generate()} of the lairs' things.`);
      },
    });

    provide('sa-peerless', {
      generate,
      remove,
      status,
      reset,
      kinds: () => [...NEST_KINDS],
      helper,
      near,
      fighters,
      once,
      blockGaze,
      slain,
      // What the items ask.
      track,
      keyTooltip,
      useBrazier,
      stepEnterGate,
      stepExitGate,
      useNest,
      stepNest,
      useFlute,
      charmerOf: (snake: Being) => charmed.get(snake.serial)?.by,
      useLens,
    } satisfies SaPeerless & Record<string, unknown>);
  },
  {
    about:
      "Stygian Abyss's instanced lairs, Medusa's and the Stygian Dragon's: four keys on a platform's braziers, three copies of each lair fought a party at a time with a queue, two hours to slay its master and fifteen minutes after; the serpents' nests and snake charming for Medusa's eggs, and gorgon lenses against her gaze.",
    since: 'sa',
  },
);
