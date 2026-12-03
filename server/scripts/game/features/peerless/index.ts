import {
  system,
  type Being,
  type Creature,
  type Spot,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import { conditionOf } from '../../combat/combat.ts';
import type { Pets } from '../../creatures/pets.ts';
import {
  declareInstance,
  type Instance,
  type Instances,
  type LeftWhy,
} from '../../instances/_api.ts';
import { previews, questionConfirm, windowKind } from '../../_ui/index.ts';
import { warningSheet } from './items-drops.ts';

/**
 * The peerless of Mondain's Legacy: the six masters of its dungeons, each
 * called up at an altar by an offering of keys. Raised by staff with
 * "[peerless" (or the panel), and only in a world of Mondain's Legacy or later.
 *
 * The altars: Bedlam's (Malas), for the Monstrous Interred Grizzle, takes the
 * librarian's key; the Blighted Grove's (Trammel and Felucca), for Lady
 * Melisande, the dryad's blessing; the Citadel's (Malas), for Travesty, the
 * Black Order's three keys; the Palace of Paroxysmus's (Trammel and
 * Felucca), for Chief Paroxysmus, the coagulated legs, partially digested
 * torso, gelatanous skull and the Putrefier's spleen; the Prism of Light's
 * (Trammel and Felucca, unseen), for the Shimmering Effusion, six crystals,
 * each on a pillar of its own; the Twisted Weald's (Ilshenar), for the Dread
 * Horn, six things of the Weald.
 *
 * The offering: whoever drops the first key becomes the altar's owner ("You
 * have activated this object!"), and only they may drop the rest, in any
 * order, each kind once; anyone else is told the master is already fighting,
 * or that the owner has begun. What is not one of its keys is refused. The
 * owner has thirty seconds for each kind of key to finish, or the offering is
 * reset and what was offered is lost. All in, the master appears at once in
 * its room, and the owner is handed the altar's master keys (three, or the
 * Palace's sixteen ointments).
 *
 * Going in: a master key, double-clicked in the pack within its dungeon (or
 * by the Grove's entrance), asks its holder's party within twenty-five tiles,
 * in a window that closes itself after a minute, whether they would go; each
 * who says yes is carried in with their living pets within five tiles (not
 * one being ridden) and is one of the fighters. The key is used up as its
 * holder goes in. In the Palace the ointment is rubbed on instead, by the
 * owner or one of the owner's party: it makes them a fighter and keeps the
 * acid river off them five minutes, and they walk to the iron gate, which
 * lets fighters through.
 *
 * The fight: ninety minutes to slay the master, checked every five; with
 * less than half an hour left the fighters are told how long, and past it
 * they have failed and are put out. A fighter away from the game more than
 * ten minutes is put out, and finds themselves outside on coming back. Each
 * master's helpers come in waves as its health falls (each boss's own
 * script), and are cleared away with it. The master and its helpers are
 * saved, so a fight under way goes on after a restart as it stood; one that
 * staff take away ends it. Slain, its fighters are told they
 * may stay a while: fifteen minutes later the body goes, everyone is put
 * out and the altar is free again. The master keys are gone once it is
 * slain. A pad by each room's way in carries out whoever steps on it, once
 * they say so (a ghost at once), with their pets; the last fighter out,
 * with no master key left, ends it all, though the master's body, if it has
 * fallen, is left for its loot.
 *
 * The bosses' drops shared by all: eight of the six peerless resources,
 * up to four talismans (asked of "talismans"), a minor artifact one time in
 * two from four of them (asked of "ml-artifacts", `bossDrop`), the fey
 * leggings that anyone may wear one time in ten, the crimson cincture one in
 * forty (game/features/peerless/items-artifacts.ts), and one time in twenty one of
 * thirty-five pieces of the item sets (game/items/_item-sets.ts): the
 * game's thirty-two, and the three pieces nothing else gives, without which
 * their sets could never be whole (the Elven Leafweave's chest, the Myrmidon
 * bascinet and Evocaricus, Maleki's Honor's sword).
 *
 * The Twisted Weald's blighted cotton and thorny briar grow where the
 * world's spawns say, kept here.
 *
 * Each fight is an instance (game/instances): its master's room, one of its
 * altar's kind for each facet, opened as the master wakes and ended as the
 * altar is free again, its fighters its members. Staff see it on the panel's
 * World page and with "[instance", and may put a fighter out (carried out
 * as by the pad) or end it (as "[peerless reset" does). The instance moves
 * nobody and keeps no time of its own: the carrying in and out, the ninety
 * minutes, the away and the restart are the altar's, as told above.
 *
 * Kept in the system's store, so it outlasts a reload and a restart. Offered
 * as "peerless".
 */

const FELUCCA = 0,
  TRAMMEL = 1,
  ILSHENAR = 2,
  MALAS = 3,
  TOKUNO = 4;
type Rect = readonly [x: number, y: number, width: number, height: number];
type Point = readonly [x: number, y: number, z: number];
const inRect = (r: Rect, spot: { x: number; y: number }): boolean =>
  spot.x >= r[0] && spot.y >= r[1] && spot.x < r[0] + r[2] && spot.y < r[1] + r[3];
const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);

interface AltarDef {
  key: string;
  name: string;
  maps: readonly number[];
  boss: string;
  /** The pieces of its offering, by kind; the Prism's in the order of its pillars. */
  keys: readonly string[];
  master: string;
  masterCount: number;
  altar: Point;
  graphic: number;
  hue?: number;
  hidden?: boolean;
  pad: Point;
  padGraphic?: number;
  bossAt: Point;
  arrive: Point;
  exit: Point;
  /** The facet the way out leads to, where it is not the altar's. */
  exitMap?: number;
  bounds: Rect;
  /** The dungeon a master key is used in, and any other place it may be (the Grove's entrance). */
  dungeon: readonly Rect[];
  pillars?: readonly (readonly [x: number, y: number, z: number, hue: number])[];
  gate?: Point;
  /** The Prism's altar says "the Prism" to whoever would offer while another has begun. */
  prism?: boolean;
}

export const ALTARS: readonly AltarDef[] = [
  {
    key: 'bedlam',
    name: 'Bedlam',
    maps: [MALAS],
    boss: 'monstrous interred grizzle',
    keys: ['librarians key'],
    master: 'bedlam key',
    masterCount: 3,
    altar: [86, 1627, 0],
    graphic: 0x207e,
    pad: [99, 1617, 50],
    bossAt: [106, 1615, 90],
    arrive: [101, 1623, 50],
    exit: [2068, 1372, -75],
    bounds: [99, 1609, 14, 18],
    dungeon: [[80, 1590, 130, 100]],
  },
  {
    key: 'grove',
    name: 'the Blighted Grove',
    maps: [TRAMMEL, FELUCCA],
    boss: 'lady melisande',
    keys: ['dryads blessing'],
    master: 'blighted grove key',
    masterCount: 3,
    altar: [6502, 875, 0],
    graphic: 0x207b,
    pad: [6511, 949, 26],
    bossAt: [6483, 947, 23],
    arrive: [6518, 946, 36],
    exit: [587, 1641, -1],
    bounds: [6456, 922, 84, 47],
    dungeon: [
      [6440, 820, 160, 150],
      [574, 1630, 20, 15],
      [579, 1645, 12, 4],
    ],
  },
  {
    key: 'citadel',
    name: 'the Citadel',
    maps: [MALAS],
    boss: 'travesty',
    keys: ['tiger claw key', 'serpent fang key', 'dragon flame key'],
    master: 'citadel key',
    masterCount: 3,
    altar: [89, 1885, 0],
    graphic: 0x207e,
    // At the far end of the room from its master, past where fighters arrive, so that nobody arrives on it.
    pad: [116, 1955, 0],
    bossAt: [86, 1955, 0],
    arrive: [111, 1955, 0],
    exit: [1355, 779, 17],
    exitMap: TOKUNO,
    bounds: [66, 1936, 51, 39],
    dungeon: [[65, 1865, 130, 125]],
  },
  {
    key: 'palace',
    name: 'the Palace of Paroxysmus',
    maps: [TRAMMEL, FELUCCA],
    boss: 'chief paroxysmus',
    keys: [
      'coagulated legs',
      'partially digested torso',
      'gelatanous skull',
      'spleen of the putrefier',
    ],
    master: 'paroxysmus key',
    masterCount: 16,
    altar: [6511, 506, -34],
    graphic: 0x207a,
    hue: 0x465,
    pad: [6518, 365, 46],
    bossAt: [6517, 357, 0],
    arrive: [6519, 381, 0],
    exit: [5623, 3038, 15],
    bounds: [6501, 351, 35, 48],
    dungeon: [[6191, 311, 370, 360]],
    gate: [6518, 492, -50],
  },
  {
    key: 'prism',
    name: 'the Prism of Light',
    maps: [TRAMMEL, FELUCCA],
    boss: 'shimmering effusion',
    keys: [
      'jagged crystals',
      'broken crystals',
      'pieces of crystal',
      'crushed crystals',
      'scattered crystals',
      'shattered crystals',
    ],
    master: 'prism of light key',
    masterCount: 3,
    altar: [6509, 167, 6],
    graphic: 0x2206,
    hidden: true,
    pad: [6501, 137, -20],
    padGraphic: 0x0dda,
    bossAt: [6520, 122, -20],
    arrive: [6520, 139, -20],
    exit: [3785, 1107, 20],
    bounds: [6500, 111, 45, 35],
    dungeon: [[6400, 0, 221, 255]],
    pillars: [
      [6506, 167, 0, 0x581],
      [6509, 164, 0, 0x581],
      [6506, 164, 0, 0x581],
      [6512, 167, 0, 0x481],
      [6509, 170, 0, 0x481],
      [6512, 170, 0, 0x481],
    ],
    prism: true,
  },
  {
    key: 'weald',
    name: 'the Twisted Weald',
    maps: [ILSHENAR],
    boss: 'dread horn',
    keys: [
      'blighted cotton',
      'gnaws fang',
      'irks brain',
      'lissiths silk',
      'sabrixs eye',
      'thorny briar',
    ],
    master: 'twisted weald key',
    masterCount: 3,
    altar: [2170, 1255, -60],
    graphic: 0x207c,
    pad: [2139, 1271, -57],
    bossAt: [2137, 1247, -60],
    arrive: [2151, 1261, -60],
    exit: [1448, 1537, -28],
    bounds: [2126, 1237, 33, 38],
    dungeon: [[2107, 1145, 147, 135]],
  },
];

/** What a fight's instance keeps: its altar. */
interface Lair {
  altar: string;
}

/** The instance kind of an altar's fights: one room for each facet it is on, in the order of its maps. */
const lairKind = (def: AltarDef): string => `peerless ${def.key}`;

/** What the peerless system does as the instances system tells of its lairs: set as it starts. */
let lairs:
  | {
      left(lair: Instance<Lair>, who: Being | undefined, serial: number, why: LeftWhy): void;
      ended(lair: Instance<Lair>, why: LeftWhy): void;
      restored(lair: Instance<Lair>, restarted: boolean): void;
    }
  | undefined;

// Each altar's fights are instances, so that staff see them beside every other. The altar does
// all a fight needs itself (the carrying in and out with pets, the ninety minutes, the away, its
// master and helpers), so the instance keeps nobody in, forbids no magic,
// takes no pets, limits nobody (a thousand), never puts the away out, sends nobody back, never
// ends of itself (its time is shown, from the altar's own clock) and outlasts a restart. Its kinds are named as the file is read, before any system starts, so that one kept
// over a restart finds its kind as the instances system opens it again.
for (const def of ALTARS)
  declareInstance<Lair>({
    name: lairKind(def),
    title: def.name,
    rooms: def.maps.map((map) => ({
      map,
      x: def.bounds[0],
      y: def.bounds[1],
      width: def.bounds[2],
      height: def.bounds[3],
    })),
    entry: {
      dx: def.arrive[0] - def.bounds[0],
      dy: def.arrive[1] - def.bounds[1],
      z: def.arrive[2],
    },
    most: 1000,
    away: null,
    sendBack: false,
    keepIn: false,
    noTravel: false,
    pets: false,
    endsEmpty: false,
    keep: true,
    onLeave: (lair, who, serial, why) => lairs?.left(lair, who, serial, why),
    onEnd: (lair, why) => lairs?.ended(lair, why),
    onRestore: (lair, restarted) => lairs?.restored(lair, restarted),
    // The altar's own clock ends it, with its own words: the instance's time is only shown.
    onTime: () => {},
    file: import.meta.url,
  });

/** The peerless bosses, by kind. */
export const PEERLESS_KINDS: ReadonlySet<string> = new Set(
  ALTARS.map((def) => def.boss.replaceAll(' ', '')),
);

/** The minor artifact one time in two: four of the six. */
const GIVES_MINOR = new Set([
  'ladymelisande',
  'monstrousinterredgrizzle',
  'dreadhorn',
  'chiefparoxysmus',
]);

const SLAY_SECONDS = 90 * 60;
const AFTER_SLAIN = 15 * 60;
const CHECK_EVERY = 5 * 60;
const AWAY_SECONDS = 10 * 60;
const PIECE_LIFESPAN = 604800;
const OINTMENT_SECONDS = 5 * 60;
const RESOURCES = ['blight', 'scourge', 'taint', 'putrefaction', 'corruption', 'muculent'];
/** One of these, one time in twenty, from every peerless boss: the game's thirty-two, and the three set pieces nothing else gives. */
export const SPECIALS = [
  'assassin chest',
  'assassin arms',
  'assassin legs',
  'assassin gloves',
  'death chest',
  'death arms',
  'death legs',
  'death bone helm',
  'death gloves',
  'myrmidon arms',
  'myrmidon legs',
  'myrmidon gorget',
  'myrmidon chest',
  'leafweave gloves',
  'leafweave legs',
  'leafweave pauldrons',
  'paladin gloves',
  'paladin gorget',
  'paladin arms',
  'paladin legs',
  'paladin helm',
  'paladin chest',
  'hunter arms',
  'hunter gloves',
  'hunter legs',
  'hunter chest',
  'greymist arms',
  'greymist gloves',
  'greymist legs',
  'malekis honor',
  'feathernock',
  'swiftflight',
  'leafweave chest',
  'myrmidon bascinet',
  'evocaricus',
];

/** The windows' kinds, so the party's and the way out's stay apart. */
const PARTY_WINDOW = windowKind(0x7051, import.meta.url, "a peerless master key's party"),
  ENTRANCE_WINDOW = windowKind(0x7052, import.meta.url, 'a peerless entrance'),
  EXIT_WINDOW = windowKind(0x7053, import.meta.url, "a peerless lair's way out");

/** A master key's question, the game's small one on 9250: the client's words, OKAY (1) and CANCEL (2). */
const keySheet = (text: number, kind: number, closeAfter?: number) =>
  questionConfirm({
    kind,
    at: [50, 50],
    text: { cliloc: text },
    ids: [1, 2],
    ...(closeAfter !== undefined ? { closeAfter } : {}),
  });
/** Its master not up, the key's holder is asked whether to take the party. */
// Are you sure you want to teleport your party to an unknown area?
const partySheet = () => keySheet(1072525, PARTY_WINDOW);
/** Each of the party near is asked whether to go in: the question lapses after a minute. */
// If you die in a teleported place, your corpse will remain there and you may not be able to recover items. Is this ok?
const entranceSheet = () => keySheet(1072526, ENTRANCE_WINDOW, 60);
/** The pad's way out: the game's warning, in white. */
// Are you sure you wish to teleport?
const exitSheet = () => warningSheet({ text: 1075026, color: 0xffffff, kind: EXIT_WINDOW });

previews(
  'peerless master key',
  {
    'the party asked': {
      draw: partySheet,
      leads: (pressed) => (pressed === true ? 'going in' : undefined),
    },
    'going in': entranceSheet,
  },
  {
    description:
      'A peerless master key used in its dungeon: its master not up, whether to take the party (the key used up); then each of the party near asked whether to go in.',
    file: import.meta.url,
  },
);
previews(
  'peerless way out',
  { 'the pad stepped on': exitSheet },
  {
    description: "A fighter steps on a peerless lair's pad out: break the crystal to go, or close.",
    file: import.meta.url,
  },
);

interface AltarState {
  /** The owner, by serial, from the first key until it is all over. */
  owner?: number;
  ownerName?: string;
  /** The kinds offered so far, and the seconds left to finish. */
  offered: string[];
  offerLeft?: number;
  boss?: number;
  bossKind?: string;
  /**
   * The start of the shard its master was made in (`engine.run`), kept for masters made before
   * creatures were saved, whose serials were handed out again: one made since is saved, and has none.
   */
  bossRun?: number;
  corpse?: number;
  slain?: boolean;
  /** Seconds left: to slay it, and after it is slain. */
  slayLeft?: number;
  sinceCheck?: number;
  finishLeft?: number;
  fighters: number[];
  /** When each fighter away from the game was last seen in it, in seconds of the fight. */
  away: Record<string, number>;
  keys: number[];
  helpers: number[];
  /** The helper waves its master has left to call, and what it has done once. */
  waves?: number;
  once?: string[];
  /** Who has the Palace's ointment on, and for how many seconds more. */
  ointed?: Record<string, number>;
}

interface Built {
  altar: number;
  pad: number;
  pillars: number[];
  gate?: number;
}

/** The Twisted Weald's growing things, by spawn point. */
interface Grown {
  point: string;
  things: number[];
  wait: number;
}

export interface PeerlessStatus {
  id: string;
  key: string;
  name: string;
  map: number;
  raised: boolean;
  state: 'idle' | 'offering' | 'awake' | 'slain';
  owner: string | null;
  offered: number;
  keysWanted: number;
  boss: { kind: string; hits: number; hitsMax: number } | null;
  fighters: number;
  minutesLeft: number | null;
  masterKeys: number;
}

/** What the peerless bosses' scripts ask. */
export interface PeerlessBoss {
  /** Calls up a helper beside a spot (its home four tiles about it), counted with its master's altar. */
  helper(boss: Being, kind: string, at: Spot, target?: Being): Creature | undefined;
  /** A spot within so many tiles of another, where one may stand. */
  near(spot: Spot & { map: number }, range: number): Required<Spot>;
  /** Whether a wave of helpers is due (the health below the next wave's share, and the roll): its count of waves goes down. */
  waveDue(boss: Being, waves: number, chance: number): boolean;
  /** True the first time it is asked for this boss and this name, never again. */
  once(boss: Being, name: string): boolean;
  /** The fighters in its master's room, in the order they came. */
  fighters(boss: Being): Being[];
  /** The altar that called it up, if one did. */
  altarOf(boss: Being): string | undefined;
  /** The shared drops, and the altar told. */
  slain(boss: Being, corpse: Thing | undefined): void;
  /** The Grizzle's acid, about it. */
  spillAcid(boss: Being, count: number): void;
}

export interface Peerless extends PeerlessBoss {
  generate(): number;
  remove(): number;
  status(): PeerlessStatus[];
  /** Ends an altar's encounter at once, as it ends when the time is up: everyone out, the master and its helpers gone. */
  reset(id: string): boolean;
  /** The altar one of its things is of (its altar, a pillar, its gate, its pad), by serial. */
  altarOfThing(serial: number): string | undefined;
  /** Whether someone has the Palace's slimy ointment on them, against the acid river. */
  protected(who: Being): boolean;
  ointment(who: Being): boolean;
  /** The Twisted Weald's growing things, for the world's spawns. */
  kinds(): string[];
}

export default system(
  'peerless',
  ({ engine, shard, store, provide, use, every, after, command, forbid, onLogin }) => {
    const idOf = (def: AltarDef, map: number): string => `${def.key}:${map}`;
    const all = (): { def: AltarDef; map: number; id: string }[] =>
      ALTARS.flatMap((def) => def.maps.map((map) => ({ def, map, id: idOf(def, map) })));
    const find = (id: string): { def: AltarDef; map: number; id: string } | undefined =>
      all().find((one) => one.id === id);
    const built = (): Record<string, Built> => store.get<Record<string, Built>>('built') ?? {};
    const fresh = (): AltarState => ({
      offered: [],
      fighters: [],
      away: {},
      keys: [],
      helpers: [],
    });
    const states = (): Record<string, AltarState> =>
      store.get<Record<string, AltarState>>('altars') ?? {};
    const stateOf = (id: string): AltarState => states()[id] ?? fresh();
    const save = (id: string, state: AltarState): void =>
      store.set('altars', { ...states(), [id]: state });
    const open = (map: number): boolean =>
      engine.era.atLeast('ml') && engine.maps().some((one) => one.id === map && one.open);
    const at = (p: Point, map: number): Required<Spot> => ({ map, x: p[0], y: p[1], z: p[2] });
    const exitOf = (def: AltarDef, map: number): Required<Spot> => at(def.exit, def.exitMap ?? map);
    const inBounds = (def: AltarDef, map: number, who: { map: number; x: number; y: number }) =>
      who.map === map && inRect(def.bounds, who);
    const pets = (): Pets | undefined => use<Pets>('pets');
    /** Makes what a master calls up, or the master itself, never born a paragon: none of these ever is. */
    const unborn = <T>(make: () => T): T =>
      use<{ notBorn<U>(make: () => U): U }>('paragons')?.notBorn(make) ?? make();
    const party = (who: Being): Being[] =>
      use<{ membersOf(who: Being): Being[] }>('parties')?.membersOf(who) ?? [who];
    const sameParty = (a: Being, b: number): boolean =>
      a.serial === b ||
      use<{ together(who: Being, other: number): boolean }>('parties')?.together(a, b) === true;
    /** An altar's master, living: by the serial kept, if that is still it. */
    const bossOf = (s: AltarState): Creature | undefined => {
      const one = shard.creature(s.boss, s.bossKind, s.bossRun);
      return one && !one.dead ? one : undefined;
    };
    /** Whether an altar's master's serial is still its own: always, but for one kept from before creatures were saved. */
    const ownSerials = (s: AltarState): boolean =>
      s.bossRun === undefined || s.bossRun === engine.run;
    // A master kept with the start it was made in, from a start since creatures were saved, is saved too: its serial is its own.
    for (const [id, s] of Object.entries(states()))
      if (!ownSerials(s) && shard.creature(s.boss, s.bossKind, s.bossRun)) {
        delete s.bossRun;
        save(id, s);
      }
    /** The altar a boss, a key or a fixture is of. */
    const altarOfBoss = (boss: Being): string | undefined =>
      Object.entries(states()).find(([, s]) => s.boss === boss.serial && ownSerials(s))?.[0];

    // ---- the fights' instances --------------------------------------------------------

    const instances = (): Instances | undefined => use<Instances>('instances');
    /** A fight under way, or its master lying slain, or its fighters or master keys still about. */
    const active = (s: AltarState): boolean =>
      s.boss !== undefined || s.slain === true || s.fighters.length > 0 || s.keys.length > 0;

    /** An altar's instance, if it is open; opened (with its fighters in it) if `make` says so. */
    function lairOf(id: string, make = false): Instance<Lair> | undefined {
      const found = find(id);
      const service = instances();
      if (!found || !service) return undefined;
      const kind = lairKind(found.def);
      const room = found.def.maps.indexOf(found.map);
      const there = service.inRoom(kind, room) as Instance<Lair> | undefined;
      if (there || !make) return there;
      const made = service.open<Lair>(kind, [], { room, empty: true, data: { altar: id } });
      if ('error' in made) return undefined;
      for (const serial of stateOf(id).fighters) {
        const who = shard.being(serial);
        if (who) join(made, who);
      }
      return made;
    }

    /** Someone made a member of an altar's instance where they stand (the altar carries its fighters out itself: `sendBack` is off). */
    function join(lair: Instance<Lair> | undefined, who: Being): void {
      if (!lair || lair.has(who)) return;
      lair.add(who, 'here');
    }

    /** Someone no longer a member of an altar's instance: the altar has already carried them out, or left them where they are. */
    function leave(id: string, serial: number, why: LeftWhy): void {
      const lair = lairOf(id);
      if (!lair?.has(serial)) return;
      lair.remove(serial, why);
    }

    lairs = {
      // Staff put a fighter out (the panel, "[instance out"): carried out as by the pad.
      left(lair, who, serial, why) {
        const id = lair.data.altar;
        if (!find(id) || !stateOf(id).fighters.includes(serial)) return;
        const one = who ?? shard.being(serial);
        if (one) return exit(id, one, why);
        const now = stateOf(id);
        now.fighters = now.fighters.filter((other) => other !== serial);
        delete now.away[serial];
        save(id, now);
      },
      // Staff ended it: it ends as "[peerless reset" ends it.
      ended(lair, why) {
        const id = lair.data.altar;
        if (find(id) && active(stateOf(id))) end(id, false, why);
      },
      // After a restart its master is there as it was saved; one from before creatures were saved is called up again at once.
      restored(lair, restarted) {
        if (restarted && find(lair.data.altar)) callUpAgain(lair.data.altar);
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

    /** Carries someone (and their living pets within five tiles, not one being ridden) to a spot. */
    function carry(who: Being, to: Required<Spot>, petsToo: (pet: Being) => boolean): void {
      const following = (pets()?.petsOf(who) ?? []).filter(
        (pet) => pet.map === who.map && petsToo(pet),
      );
      for (const one of [...following, who]) {
        one.effect(0x376a, { speed: 9, duration: 32 });
        one.sound(0x1fe);
        engine.teleport(one, to);
      }
    }

    // ---- the offering -----------------------------------------------------------

    function offer(id: string, by: Being, given: Thing): boolean {
      const found = find(id);
      if (!found) return false;
      const { def, map } = found;
      const s = stateOf(id);
      if (s.owner !== undefined && s.owner !== by.serial) {
        if (bossOf(s))
          by.tellCliloc(1075213); // The master of this realm has already been summoned and is engaged in combat.  Your opportunity will come after he has squashed the current batch of intruders!
        else if (def.prism)
          by.tellCliloc(1072683, undefined, { args: s.ownerName ?? '' }); // ~1_NAME~ has already activated the Prism, please wait...
        else by.tell(`${s.ownerName ?? 'Another'} has already activated the altar, please wait...`);
        return false;
      }
      const kind = given.kind ?? '';
      // Not one of its keys, one offered already, or while its master is awake or lies slain.
      if (
        !def.keys.includes(kind) ||
        s.offered.includes(kind) ||
        s.boss !== undefined ||
        s.keys.length > 0
      ) {
        by.tellCliloc(1072682); // This is not the proper key.
        return false;
      }
      if (s.offered.length === 0) {
        s.owner = by.serial;
        s.ownerName = by.name;
        s.offerLeft = 30 * def.keys.length;
        by.tellCliloc(1074575); // You have activated this object!
      }
      s.offered.push(kind);
      if (s.offered.length < def.keys.length) {
        save(id, s);
        return true;
      }
      delete s.offerLeft;
      by.tellCliloc(1072678); // You have awakened the master of this realm. You need to hurry to defeat it in time!
      save(id, s);
      spawnBoss(id);
      const keys: number[] = [];
      for (let i = 0; i < def.masterCount; i++) {
        by.tellCliloc(1072680); // You have been given the key to the boss.
        const key = by.give(def.master) ?? by.drop(def.master);
        if (!key) continue;
        key.set('altar', id);
        key.set('keyMap', map);
        keys.push(key.serial);
      }
      const now = stateOf(id);
      now.keys = keys;
      now.offered = [];
      save(id, now);
      // The altar empties itself a moment later, the Prism's pillars back to their own colours.
      after(1, () => pillarsBack(id));
      return true;
    }

    function pillarsBack(id: string): void {
      const def = find(id)?.def;
      (built()[id]?.pillars ?? []).forEach((serial, i) =>
        shard.thing(serial)?.setHue(def?.pillars?.[i]?.[3] ?? 0),
      );
    }

    function offerAtPillar(pillar: Thing, given: Thing, by: Being): boolean {
      const entry = Object.entries(built()).find(([, b]) => b.pillars.includes(pillar.serial));
      if (!entry) return false;
      const [id, b] = entry;
      const def = find(id)?.def;
      const index = b.pillars.indexOf(pillar.serial);
      if (!def || given.kind !== def.keys[index]) {
        by.tellCliloc(1072682); // This is not the proper key.
        return false;
      }
      const taken = offer(id, by, given);
      if (taken && stateOf(id).boss === undefined) pillar.setHue(36);
      return taken;
    }

    function offerAtAltar(altar: Thing, given: Thing, by: Being): boolean {
      const id = Object.entries(built()).find(([, b]) => b.altar === altar.serial)?.[0];
      if (!id) return false;
      // The Prism's altar is unseen: its offering is made at its pillars.
      if (find(id)?.def.pillars) {
        by.tellCliloc(1072682); // This is not the proper key.
        return false;
      }
      return offer(id, by, given);
    }

    // ---- the master ---------------------------------------------------------------

    /** Makes an altar's master. `again` is for one lost with a fight under way: the time left to slay it runs on, and nobody is told. */
    function spawnBoss(id: string, again = false): Creature | undefined {
      const found = find(id);
      if (!found) return undefined;
      const { def, map } = found;
      const s = stateOf(id);
      if (bossOf(s)) return undefined;
      const spot = at(def.bossAt, map);
      const boss = unborn(() => shard.spawn(def.boss, spot));
      if (!boss) return undefined;
      boss.setHome(spot, 12);
      s.boss = boss.serial;
      s.bossKind = boss.kind;
      delete s.bossRun;
      if (!again || s.slayLeft === undefined) {
        s.slayLeft = SLAY_SECONDS;
        s.sinceCheck = 0;
      }
      delete s.slain;
      delete s.corpse;
      delete s.waves;
      delete s.once;
      save(id, s);
      lairOf(id, true);
      if (again) return boss;
      shard.emit('awakened', {
        altar: id,
        boss: boss.kind,
        serial: boss.serial,
        owner: s.owner ?? null,
        ownerName: s.ownerName ?? null,
      });
      return boss;
    }

    // ---- going in ---------------------------------------------------------------

    /** Where a master key may be used: in its dungeon, on its altar's facet. */
    const mayOffer = (def: AltarDef, map: number, who: Being): boolean =>
      who.map === map && def.dungeon.some((r) => inRect(r, who));

    function useMasterKey(key: Thing, by: Being): void {
      if (!by.pack || !key.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const id = key.data['altar'];
      const found = typeof id === 'string' ? find(id) : undefined;
      if (!found) return;
      const { def, map } = found;
      const s = stateOf(found.id);
      if (s.fighters.includes(by.serial)) return by.tellCliloc(1063296); // You may not use that teleporter at this time.
      if (!mayOffer(def, map, by)) return;
      if (!bossOf(s)) {
        // Its master not up: the holder is asked whether to take their party, and the key is used up.
        partySheet().showThen(by, (answer) => {
          if (answer?.pressed !== true || !key.exists) return;
          const now = stateOf(found.id);
          save(found.id, { ...now, keys: now.keys.filter((serial) => serial !== key.serial) });
          key.remove();
          if (!bossOf(stateOf(found.id))) spawnBoss(found.id);
          summonParty(found.id, by, undefined);
        });
        return;
      }
      summonParty(found.id, by, key);
    }

    /** Asks the party within twenty-five tiles whether they would go in; a key is used up as its holder goes. */
    function summonParty(id: string, by: Being, key: Thing | undefined): void {
      for (const mate of party(by)) {
        if (mate.map !== by.map || mate.distanceTo(by) > 25) continue;
        entranceSheet().showThen(mate, (answer) => {
          if (answer?.pressed !== true) return;
          const s = stateOf(id);
          if (!bossOf(s)) return;
          enter(id, mate);
          if (key && mate.is(by) && key.exists) {
            save(id, { ...stateOf(id), keys: stateOf(id).keys.filter((k) => k !== key.serial) });
            key.remove();
          }
        });
      }
    }

    function enter(id: string, who: Being): void {
      const found = find(id);
      if (!found) return;
      // A mount being ridden is out of the world while it is ridden, and goes with its rider as it is.
      carry(
        who,
        at(found.def.arrive, found.map),
        (pet) => !pet.dead && !pet.gone && who.distanceTo(pet) <= 5,
      );
      const s = stateOf(id);
      if (!s.fighters.includes(who.serial)) s.fighters.push(who.serial);
      save(id, s);
      join(lairOf(id, true), who);
    }

    // ---- the Palace's ointment and gate ------------------------------------------

    function useOintment(thing: Thing, by: Being): void {
      if (!by.pack || !thing.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const id = thing.data['altar'];
      if (typeof id !== 'string' || !find(id)) return;
      const s = stateOf(id);
      // The owner, or one of the owner's party.
      if (s.owner === undefined || !sameParty(by, s.owner)) return;
      if (!bossOf(s) && !s.slain) spawnBoss(id);
      const now = stateOf(id);
      if (!now.fighters.includes(by.serial)) now.fighters.push(by.serial);
      now.ointed = { ...(now.ointed ?? {}), [by.serial]: OINTMENT_SECONDS };
      now.keys = now.keys.filter((serial) => serial !== thing.serial);
      save(id, now);
      join(lairOf(id, true), by);
      by.tellCliloc(1074603, by, { hue: 58 }); // You rub the slimy ointment on your body, temporarily protecting yourself from the corrosive river.
      thing.remove();
    }

    const ointed = (who: Being): boolean =>
      Object.values(states()).some((s) => (s.ointed?.[who.serial] ?? 0) > 0);

    function useGate(gate: Thing, by: Being): void {
      if (by.dead) return;
      if (!gate.spot || by.distanceTo(gate.spot) > 2) return by.tellCliloc(1019045, by); // I can't reach that.
      const id = Object.entries(built()).find(([, b]) => b.gate === gate.serial)?.[0];
      const found = id ? find(id) : undefined;
      if (!found || !stateOf(found.id).fighters.includes(by.serial)) return;
      by.tellCliloc(1075070); // The rusty gate cracks open as you step through...
      engine.teleport(by, at(found.def.arrive, found.map));
    }

    // ---- going out ----------------------------------------------------------------

    function exit(id: string, who: Being, why: LeftWhy = 'left'): void {
      const found = find(id);
      if (!found) return;
      const { def, map } = found;
      const to = exitOf(def, map);
      if (inBounds(def, map, who)) {
        carry(
          who,
          to,
          (pet) => (!pet.dead || pets()?.isBonded(pet) === true) && inBounds(def, map, pet),
        );
      }
      const s = stateOf(id);
      s.fighters = s.fighters.filter((serial) => serial !== who.serial);
      delete s.away[who.serial];
      save(id, s);
      leave(id, who.serial, why);
      who.tellCliloc(1072677); // You have been transported out of this room.
      // The last one out, with no master key left: it is over, though a fallen master's body is left for its loot.
      if (s.keys.length === 0 && s.fighters.length === 0 && s.owner !== undefined)
        end(id, true, 'empty');
    }

    function stepPad(pad: Thing, who: Being): void {
      if (!who.isPlayer) return;
      const id = Object.entries(built()).find(([, b]) => b.pad === pad.serial)?.[0];
      if (!id) return;
      if (who.dead) return exit(id, who);
      exitSheet().showThen(who, (answer) => {
        if (answer?.pressed === 'confirm' && answer.on('break')) exit(id, who);
      });
    }

    // ---- the end -----------------------------------------------------------------

    /**
     * It is over: its master and helpers gone, everyone out, the keys gone, the
     * altar free. The body of a slain master goes too, unless the last fighter
     * has just walked out, when it is left for its loot.
     */
    function end(id: string, keepBody = false, why: LeftWhy = 'ended'): void {
      const found = find(id);
      if (!found) return;
      const s = stateOf(id);
      const boss = bossOf(s);
      if (boss) engine.remove(boss);
      if (!keepBody && s.corpse !== undefined) shard.thing(s.corpse)?.remove();
      // Helpers kept from before creatures were saved went with that start; their serials may be others' now.
      for (const serial of ownSerials(s) ? s.helpers : []) {
        const helper = shard.creature(serial);
        if (helper && !helper.dead) engine.remove(helper);
      }
      for (const serial of s.keys) shard.thing(serial)?.remove();
      save(id, { ...fresh(), ...(s.ointed ? { ointed: s.ointed } : {}) });
      pillarsBack(id);
      for (const serial of s.fighters) {
        const who = shard.being(serial);
        if (who) exit(id, who, why);
      }
      // Its instance ends with it: whoever is still of it (out of the game) is put out on coming back, by the altar.
      lairOf(id)?.end(why);
    }

    function slain(boss: Being, corpse: Thing | undefined): void {
      if (corpse) shared(boss, corpse);
      primer(boss, corpse);
      const id = altarOfBoss(boss);
      if (!id) return;
      const s = stateOf(id);
      for (const serial of s.fighters) shard.being(serial)?.tellCliloc(1072681); // The master of this realm has been slain! You may only stay here so long.
      for (const serial of s.keys) shard.thing(serial)?.remove();
      s.keys = [];
      s.slain = true;
      if (corpse) s.corpse = corpse.serial;
      delete s.slayLeft;
      s.finishLeft = AFTER_SLAIN;
      save(id, s);
      shard.emit('slain', {
        altar: id,
        boss: boss.kind,
        fighters: s.fighters.map((serial) => shard.nameOf(serial) ?? serial),
      });
    }

    function fail(id: string): void {
      const s = stateOf(id);
      for (const serial of s.fighters) shard.being(serial)?.tellCliloc(1072258); // You failed to complete an objective in time!
      shard.emit('failed', { altar: id, boss: s.bossKind ?? null, fighters: s.fighters.length });
      end(id, false, 'time');
    }

    // ---- the bosses' shared drops --------------------------------------------------

    const has = (kind: string): boolean => engine.itemKindNames().includes(kind);
    function shared(boss: Being, corpse: Thing): void {
      for (let i = 0; i < 8; i++) corpse.add(RESOURCES[random(RESOURCES.length)]!);
      const talismans = use<{ random(into: Thing | Being): Thing | undefined }>('talismans');
      for (let i = 0, n = random(5); i < n; i++) talismans?.random(corpse);
      if (GIVES_MINOR.has(boss.kind))
        use<{ bossDrop?(corpse: Thing, boss: Being): void }>('ml-artifacts')?.bossDrop?.(
          corpse,
          boss,
        );
      const drop = (kind: string): void => void (has(kind) && corpse.add(kind));
      if (Math.random() < 0.1) drop('human fey leggings');
      if (Math.random() < 0.025) drop('crimson cincture');
      if (Math.random() < 0.05) drop(SPECIALS[random(SPECIALS.length)]!);
    }

    /**
     * From Time of Legends (Publish 90) a peerless master gives one mastery primer, to one of those with a right
     * to its loot, chosen at random: into their pack, or their bank if it is full (1156209). With nobody to give
     * it to, it lies in the body.
     */
    function primer(boss: Being, corpse: Thing | undefined): void {
      if (!engine.era.atLeast('tol')) return;
      const masteries = use<{
        givePrimer(to: Being): Thing | undefined;
        primerInto?(container: Thing): Thing | undefined;
      }>('masteries');
      if (!masteries) return;
      const rights = (
        use<{ lootingRights(victim: Being): number[] }>('corpses')?.lootingRights(boss) ?? []
      )
        .map((serial) => shard.being(serial))
        .filter((one): one is Being => one !== undefined && one.isPlayer);
      if (rights.length === 0) {
        if (corpse) masteries.primerInto?.(corpse);
        return;
      }
      const to = rights[random(rights.length)]!;
      if (masteries.givePrimer(to)) to.tellCliloc(1156209); // You have received a mastery primer!
    }

    // ---- helpers ---------------------------------------------------------------

    function helper(boss: Being, kind: string, spot: Spot, target?: Being): Creature | undefined {
      const where = { map: spot.map ?? boss.map, x: spot.x, y: spot.y, z: spot.z ?? boss.z };
      const one = unborn(() => shard.spawn(kind, where));
      if (!one) return undefined;
      one.setHome(where, 4);
      if (target) one.attack(target);
      const id = altarOfBoss(boss);
      if (id) {
        const s = stateOf(id);
        s.helpers.push(one.serial);
        save(id, s);
      }
      return one;
    }

    function waveDue(boss: Being, waves: number, chance: number): boolean {
      const id = altarOfBoss(boss);
      const s = id ? stateOf(id) : undefined;
      const left = s ? (s.waves ?? waves) : Number(boss.data['peerlessWaves'] ?? waves);
      if (left <= 0 || boss.hits / boss.hitsMax >= left / (waves + 1)) return false;
      if (Math.random() >= chance) return false;
      if (s && id) save(id, { ...s, waves: left - 1 });
      else boss.data['peerlessWaves'] = left - 1;
      return true;
    }

    function once(boss: Being, name: string): boolean {
      const id = altarOfBoss(boss);
      if (!id) {
        if (boss.data[`peerless ${name}`]) return false;
        boss.data[`peerless ${name}`] = true;
        return true;
      }
      const s = stateOf(id);
      if (s.once?.includes(name)) return false;
      save(id, { ...s, once: [...(s.once ?? []), name] });
      return true;
    }

    const fighters = (boss: Being): Being[] => {
      const id = altarOfBoss(boss);
      return id
        ? stateOf(id)
            .fighters.map((serial) => shard.being(serial))
            .filter((who): who is Being => who !== undefined)
        : [];
    };

    // ---- the Grizzle's infernal ooze ------------------------------------------------

    const oozes = new Map<number, { owner: number; corrosive: boolean; age: number }>();
    function spillAcid(boss: Being, count: number): void {
      for (let i = 0; i < count; i++) {
        const spot = near({ map: boss.map, x: boss.x, y: boss.y, z: boss.z }, 2);
        const ooze = shard.create('infernal ooze', spot);
        if (!ooze) continue;
        ooze.setFixed(true);
        oozes.set(ooze.serial, { owner: boss.serial, corrosive: Math.random() < 0.5, age: 0 });
      }
    }
    function burn(ooze: Thing, who: Being): void {
      const pool = oozes.get(ooze.serial);
      if (!pool || who.dead || !(who.isPlayer || who.master?.isPlayer)) return;
      if (pool.corrosive) {
        // It eats at what is worn: ten points of each piece's condition one time in four, or the last of it.
        for (const { thing } of who.worn()) {
          if (!thing.arms || Math.random() >= 0.25) continue;
          const state = conditionOf(thing) ?? { hits: between(31, 80), most: 0 };
          const most = state.most || state.hits;
          const hits = Math.max(0, state.hits > 10 ? state.hits - 10 : state.hits - 1);
          thing.set('hits', hits);
          thing.set('maxHits', most);
        }
        return;
      }
      const owner = shard.being(pool.owner);
      use<{
        harm(target: Being, amount: number, kinds: Record<string, number>, from?: Being): void;
      }>('combat')?.harm(who, 40, { poison: 100 }, owner);
    }
    every(1, () => {
      for (const [serial, pool] of oozes) {
        const ooze = shard.thing(serial);
        if (!ooze?.exists || !ooze.spot) {
          oozes.delete(serial);
          continue;
        }
        pool.age++;
        if (pool.age > 35) {
          ooze.remove();
          oozes.delete(serial);
          continue;
        }
        if (pool.age > 30 && ooze.graphic === 0x122a) engine.setGraphic(ooze, 0x122b);
        for (const who of shard.at({ map: ooze.map ?? 0, ...ooze.spot })) burn(ooze, who);
      }
    });

    // ---- the keys' lifespans --------------------------------------------------------

    const tracked = (): number[] => store.get<number[]>('lifespans') ?? [];
    const lifespanOf = (thing: Thing): number => {
      const kind = thing.kind ?? '';
      if (kind === 'prism of light key') return 480;
      return ALTARS.some((def) => def.master === kind) ? 600 : PIECE_LIFESPAN;
    };
    function track(thing: Thing): void {
      if (thing.data['blessed'] !== true) thing.set('blessed', true);
      if (typeof thing.data['lifespan'] === 'number') return;
      thing.set('lifespan', lifespanOf(thing));
      store.set('lifespans', [...tracked(), thing.serial]);
    }
    every(10, () => {
      const keep: number[] = [];
      for (const serial of tracked()) {
        const thing = shard.thing(serial);
        if (!thing?.exists) continue;
        const left = Number(thing.data['lifespan'] ?? 0) - 10;
        if (left > 0) {
          thing.set('lifespan', left);
          keep.push(serial);
          continue;
        }
        const holder = thing.holder;
        const label = Number(thing.data['label'] ?? 0);
        holder?.tellCliloc(1072515, undefined, { args: label ? `#${label}` : thing.name }); // The ~1_name~ expired...
        const where = holder
          ? { map: holder.map, x: holder.x, y: holder.y, z: holder.z }
          : thing.spot
            ? { map: thing.map ?? 0, ...thing.spot }
            : undefined;
        if (where) engine.sparkle(where, 0x3728, 0x201);
        thing.remove();
      }
      if (keep.length !== tracked().length) store.set('lifespans', keep);
      // A master key gone with nobody inside ends it.
      for (const { id } of all()) {
        const s = stateOf(id);
        if (s.keys.length === 0) continue;
        const still = s.keys.filter((serial) => shard.thing(serial)?.exists);
        if (still.length === s.keys.length) continue;
        save(id, { ...s, keys: still });
        if (still.length === 0 && s.fighters.length === 0) end(id, false, 'empty');
      }
    });

    function keyTooltip(thing: Thing): TooltipLine[] {
      const lines: TooltipLine[] = [];
      const map = thing.data['keyMap'];
      const facet: Record<number, number> = {
        [FELUCCA]: 1012001,
        [TRAMMEL]: 1012000,
        [ILSHENAR]: 1012002,
        [MALAS]: 1060643,
        [TOKUNO]: 1063258,
      };
      if (typeof map === 'number' && facet[map]) lines.push({ cliloc: facet[map]! });
      const left = Math.max(0, Number(thing.data['lifespan'] ?? lifespanOf(thing)));
      const days = Math.floor(left / 86400);
      const hours = Math.floor((left % 86400) / 3600);
      const minutes = Math.floor((left % 3600) / 60);
      if (Math.floor(days / 7) > 1)
        lines.push({ cliloc: 1153092, args: String(Math.floor(days / 7)) });
      else if (days > 1) lines.push({ cliloc: 1153091, args: String(days) });
      else if (hours > 1) lines.push({ cliloc: 1153090, args: String(hours) });
      else if (minutes > 1) lines.push({ cliloc: 1153089, args: String(minutes) });
      else lines.push({ cliloc: 1072517, args: String(left % 60) });
      return lines;
    }

    // ---- the clock ----------------------------------------------------------------

    every(1, () => {
      for (const { id } of all()) {
        const s = states()[id];
        if (!s) continue;
        // Its instance open while its fight is (one begun before fights were instances is given one), and not after.
        const lair = lairOf(id);
        if (active(s) && !lair) lairOf(id, true);
        else if (!active(s) && lair) lair.end('ended');
        // The time left, as staff see it: to slay the master, or before its body goes.
        lairOf(id)?.setEnd((s.slain ? s.finishLeft : s.slayLeft) ?? null);
        let changed = false;
        if (s.ointed) {
          for (const [serial, left] of Object.entries(s.ointed))
            if (left <= 1) delete s.ointed[serial];
            else s.ointed[serial] = left - 1;
          if (Object.keys(s.ointed).length === 0) delete s.ointed;
          changed = true;
        }
        if (s.offerLeft !== undefined) {
          s.offerLeft--;
          changed = true;
          if (s.offerLeft <= 0) {
            if (s.owner !== undefined) shard.being(s.owner)?.tellCliloc(1072679); // Your realm offering has reset. You will need to start over.
            save(id, { ...fresh(), ...(s.ointed ? { ointed: s.ointed } : {}) });
            pillarsBack(id);
            continue;
          }
        }
        if (s.slain && s.finishLeft !== undefined) {
          s.finishLeft--;
          save(id, s);
          if (s.finishLeft <= 0) end(id, false, 'time');
          continue;
        }
        if (s.boss !== undefined && !s.slain) {
          if (!bossOf(s)) {
            save(id, s);
            if (!ownSerials(s) && callUpAgain(id)) continue;
            // Gone from the world without dying: staff took it away. It is over.
            end(id);
            continue;
          }
          s.slayLeft = (s.slayLeft ?? SLAY_SECONDS) - 1;
          s.sinceCheck = (s.sinceCheck ?? 0) + 1;
          changed = true;
          if (s.sinceCheck >= CHECK_EVERY) {
            s.sinceCheck = 0;
            save(id, s);
            if (deadlineCheck(id)) continue;
          }
        }
        if (changed) save(id, s);
      }
    });

    /**
     * A master made before creatures were saved, and so lost to a restart, is called up again where
     * the fight was, with the time that was left; its helpers went with it. Whether it was. One made
     * since is saved, and is there after a restart as it stood.
     */
    function callUpAgain(id: string): boolean {
      const s = stateOf(id);
      if (s.boss === undefined || s.slain || ownSerials(s) || bossOf(s)) return false;
      s.helpers = [];
      save(id, s);
      return spawnBoss(id, true) !== undefined;
    }

    /** Every five minutes of a fight: past the time, it has failed; nearly so, the fighters are told; whoever is long away is put out. True if it is over. */
    function deadlineCheck(id: string): boolean {
      const s = stateOf(id);
      const left = s.slayLeft ?? 0;
      if (left <= 0) {
        fail(id);
        return true;
      }
      if (left < 30 * 60)
        for (const serial of s.fighters)
          shard.being(serial)?.tellCliloc(1075611, undefined, { args: String(Math.trunc(left)) }); // Hurry! You have ~1_val~ seconds left!
      const spent = SLAY_SECONDS - left;
      for (const serial of [...s.fighters]) {
        const who = shard.being(serial);
        if (who?.connected) {
          delete s.away[serial];
          continue;
        }
        const since = s.away[serial] ?? spent - CHECK_EVERY;
        s.away[serial] = since;
        if (spent - since > AWAY_SECONDS) {
          if (who) exit(id, who, 'away');
          else {
            // Away from the world altogether: no longer a fighter, and put out on coming back.
            const now = stateOf(id);
            now.fighters = now.fighters.filter((one) => one !== serial);
            delete now.away[serial];
            save(id, now);
            leave(id, serial, 'away');
            continue;
          }
        }
      }
      // Only of those still fighting: one put out, or a fight that ended as the last was, keeps no count.
      const now = stateOf(id);
      const away: Record<string, number> = {};
      for (const serial of now.fighters) {
        const since = s.away[serial] ?? now.away[serial];
        if (since !== undefined) away[serial] = since;
      }
      save(id, { ...now, away });
      return false;
    }

    // Whoever comes back into the game in a boss's room and is no fighter of it is put out.
    onLogin((who) => {
      for (const { def, map, id } of all()) {
        if (!inBounds(def, map, who) || who.isStaff) continue;
        const s = stateOf(id);
        if (s.fighters.includes(who.serial) && s.boss !== undefined) continue;
        engine.teleport(who, exitOf(def, map));
        who.tellCliloc(1072677); // You have been transported out of this room.
      }
    });

    // Lady Melisande keeps to her branches: she goes no lower than ten below the ground.
    forbid('creatureStep', (who, to) => who.kind === 'ladymelisande' && (to.z ?? 0) <= -10);

    // ---- the Twisted Weald's growing things ------------------------------------------

    const GROWN_KINDS = ['blightedcotton', 'thornybriar'];
    const grown = (): Grown[] => store.get<Grown[]>('grown') ?? [];
    const growingPoints = () =>
      engine
        .spawnPoints()
        .filter(
          (p) => open(p.map) && p.entries.some((e) => GROWN_KINDS.includes(e.kind.toLowerCase())),
        );
    function grow(point: ReturnType<typeof growingPoints>[number], record: Grown): void {
      const entry = point.entries.find((e) => GROWN_KINDS.includes(e.kind.toLowerCase()))!;
      const kind =
        entry.kind.toLowerCase() === 'blightedcotton' ? 'blighted cotton' : 'thorny briar';
      const spot = near({ map: point.map, x: point.x, y: point.y, z: point.z }, point.range);
      const thing = shard.create(kind, spot);
      if (!thing) return;
      thing.set('grown', true);
      record.things.push(thing.serial);
    }
    every(30, () => {
      const records = grown();
      if (records.length === 0) return;
      const points = growingPoints();
      for (const record of records) {
        const point = points.find((p) => p.id === record.point);
        if (!point) continue;
        // What has been picked, or has gone, is no longer the point's.
        record.things = record.things.filter((serial) => {
          const thing = shard.thing(serial);
          return thing?.exists && thing.spot !== undefined && thing.holder === undefined;
        });
        if (record.things.length >= point.max) continue;
        record.wait -= 30;
        if (record.wait > 0) continue;
        grow(point, record);
        record.wait = between(point.minDelay, point.maxDelay);
      }
      store.set('grown', records);
    });

    // ---- raising it all ----------------------------------------------------------

    function place(
      kind: string,
      spot: Required<Spot>,
      graphic?: number,
      hue = 0,
    ): Thing | undefined {
      const thing = shard.create(kind, spot);
      if (!thing) return undefined;
      thing.place(spot);
      thing.setFixed(true);
      if (graphic !== undefined && thing.graphic !== graphic) engine.setGraphic(thing, graphic);
      if (hue) thing.setHue(hue);
      return thing;
    }

    function generate(): number {
      const b = built();
      let made = 0;
      for (const { def, map, id } of all()) {
        if (b[id] || !open(map)) continue;
        const altar = place('peerless altar', at(def.altar, map), def.graphic, def.hue ?? 0);
        const pad = place('peerless teleporter', at(def.pad, map), def.padGraphic);
        if (!altar || !pad) continue;
        if (def.hidden) altar.setHidden(true);
        if (!def.padGraphic) pad.setHidden(true);
        const pillars = (def.pillars ?? [])
          .map(([x, y, z, hue]) =>
            place('prism of light pillar', at([x, y, z], map), undefined, hue),
          )
          .filter((one): one is Thing => one !== undefined)
          .map((one) => one.serial);
        const gate = def.gate ? place('paroxysmus iron gate', at(def.gate, map)) : undefined;
        b[id] = {
          altar: altar.serial,
          pad: pad.serial,
          pillars,
          ...(gate ? { gate: gate.serial } : {}),
        };
        made += 2 + pillars.length + (gate ? 1 : 0);
      }
      store.set('built', b);
      // The Weald's cotton and briar, full at first.
      const records = grown();
      for (const point of growingPoints()) {
        if (records.some((r) => r.point === point.id)) continue;
        const record: Grown = { point: point.id, things: [], wait: 0 };
        for (let i = 0; i < point.max; i++) grow(point, record);
        record.wait = between(point.minDelay, point.maxDelay);
        records.push(record);
        made += record.things.length;
      }
      store.set('grown', records);
      return made;
    }

    function remove(): number {
      let taken = 0;
      for (const { id } of all()) if (states()[id]) end(id, false, 'staff');
      for (const b of Object.values(built()))
        for (const serial of [b.altar, b.pad, ...b.pillars, ...(b.gate ? [b.gate] : [])]) {
          const thing = shard.thing(serial);
          if (thing) [taken] = [taken + 1, thing.remove()];
        }
      for (const record of grown())
        for (const serial of record.things) {
          const thing = shard.thing(serial);
          if (thing?.spot) [taken] = [taken + 1, thing.remove()];
        }
      store.delete('built');
      store.delete('altars');
      store.delete('grown');
      return taken;
    }

    function status(): PeerlessStatus[] {
      const b = built();
      return all().map(({ def, map, id }) => {
        const s = stateOf(id);
        const boss = bossOf(s);
        const state: PeerlessStatus['state'] = s.slain
          ? 'slain'
          : boss && !boss.dead
            ? 'awake'
            : s.offered.length > 0
              ? 'offering'
              : 'idle';
        return {
          id,
          key: def.key,
          name: def.name,
          map,
          raised: b[id] !== undefined,
          state,
          owner: s.ownerName ?? null,
          offered: s.offered.length,
          keysWanted: def.keys.length,
          boss:
            boss && !boss.dead ? { kind: boss.kind, hits: boss.hits, hitsMax: boss.hitsMax } : null,
          fighters: s.fighters.length,
          minutesLeft:
            state === 'awake'
              ? Math.ceil((s.slayLeft ?? 0) / 60)
              : state === 'slain'
                ? Math.ceil((s.finishLeft ?? 0) / 60)
                : null,
          masterKeys: s.keys.length,
        };
      });
    }

    function reset(id: string): boolean {
      if (!find(id)) return false;
      end(id, false, 'staff');
      return true;
    }

    command('peerless', {
      access: 'admin',
      usage: 'peerless [status | remove | reset <altar>]',
      help: "raises the peerless altars of Mondain's Legacy's dungeons (their altars, pillars, gate and the pads out of the bosses' rooms); with remove takes them away; with status says how each stands; with reset ends an altar's encounter (bedlam:3, grove:1, citadel:3, palace:0, prism:1, weald:2)",
      run(by: Being, args) {
        if (args[0] === 'remove')
          return by.tell(`Took away ${remove()} of the peerless altars' things.`);
        if (args[0] === 'status') {
          for (const one of status())
            by.tell(
              `${one.id} ${one.name}: ${one.raised ? one.state : 'not raised'}${one.owner ? `, ${one.owner}'s` : ''}${one.boss ? `, ${one.boss.hits}/${one.boss.hitsMax}` : ''}, ${one.fighters} fighters${one.minutesLeft !== null ? `, ${one.minutesLeft} minutes left` : ''}, ${one.masterKeys} master keys out.`,
            );
          return;
        }
        if (args[0] === 'reset') {
          const id = args[1] ?? '';
          return by.tell(reset(id) ? `Reset ${id}.` : `There is no altar ${id}.`);
        }
        if (!engine.era.atLeast('ml'))
          return by.tell("The peerless come with Mondain's Legacy, which this world is not.");
        by.tell(`Raised ${generate()} of the peerless altars' things.`);
      },
    });

    provide('peerless', {
      generate,
      remove,
      status,
      reset,
      altarOfThing: (serial: number) =>
        Object.entries(built()).find(
          ([, b]) =>
            b.altar === serial ||
            b.pad === serial ||
            b.gate === serial ||
            b.pillars.includes(serial),
        )?.[0],
      protected: ointed,
      ointment: ointed,
      kinds: () => [...GROWN_KINDS],
      helper,
      near,
      waveDue,
      once,
      fighters,
      altarOf: altarOfBoss,
      slain,
      spillAcid,
      // What the keys and fixtures ask.
      track,
      keyTooltip,
      useMasterKey,
      useOintment,
      offer: offerAtAltar,
      offerAtPillar,
      stepPad,
      useGate,
      stepOoze: burn,
    } satisfies Peerless & Record<string, unknown>);
  },
  "Mondain's Legacy's peerless: the six altars and their offerings, the master keys and going in, the ninety minutes to slay each master, its helpers and drops, and the way out.",
);
