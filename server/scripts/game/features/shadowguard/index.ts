import {
  system,
  type Being,
  type Creature,
  type Spot,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import { weaponKinds } from '../../combat/combat.ts';
import type { Pets } from '../../creatures/pets.ts';
import { Sheet, previews, reader, windowKind } from '../../_ui/index.ts';
import { declareInstance, instancesOf, type Instance as Opened } from '../../instances/_api.ts';
import {
  ANKH,
  ANKH_GRAPHICS,
  ARMORY_BRAZIERS,
  ARTIFACT_DROPS,
  BALL,
  BELL_PIECES,
  BELLS,
  BONES,
  BOTTLES,
  BRAZIER_GRAPHIC,
  CANALS,
  DEFS,
  DOOR_HUE,
  DOORS,
  ENCOUNTER_CLILOC,
  ENCOUNTERS,
  INSTANCES,
  KICK,
  LIEUTENANTS,
  LIFESPANS,
  LOBBY,
  MAX_ELEMENTALS,
  QUEUE_HOLD_SECONDS,
  READY_SECONDS,
  ROOF_EXIT_SECONDS,
  ROOF_PIECE,
  ROOF_TITLE,
  SPIGOTS,
  SUMMON_COUNTS,
  TER_MUR,
  TOWER_EXIT_SECONDS,
  TOWER_SECONDS,
  TOWERS,
  VIRTUE_PAIRS,
  WARNING_SECONDS,
  artifactChance,
  flowOf,
  flowPath,
  inRect,
  instanceAt,
  isLieutenant,
  opposes,
  type EncounterType,
  type Flow,
  type Instance,
  type Point,
  type Rect,
} from './_data.ts';
import { ROOMS } from './_rooms.ts';

/**
 * Shadowguard, from Time of Legends (Publish 90, 8 October 2015): "The
 * mysterious fortress of the vile Enchantress Minax is perched high above
 * the Valley of Eodon." Raised by staff with "[shadowguard" (or the panel),
 * where Ter Mur is open: the lobby's crystal ball, its two red metal doors
 * and its ankh, and the rooftops' centrepieces (_data.ts).
 *
 * The crystal ball (an enchanting crystal ball, used from within three
 * tiles) lists the six encounters, green for those its user has bested and
 * red for the rest, and "Exit Shadowguard Queues" while they wait in one.
 * "You must complete the Bar, Orchard, Armory, Fountain, and Belfry before
 * attempting the Roof", and in a party every member must have; "Only the
 * party leader may initiate an encounter when players are partied"; none of
 * the party may be in another encounter or queued already. With one of the
 * thirteen towers free (a rooftop, for the Roof), the encounter is prepared
 * at once while all the party waits in the lobby ("All members of your
 * party must remain in the lobby"): thirty seconds later those of it still
 * there, alive, are carried in with their pets, if the leader is still by
 * the ball. With none free, the party is queued and told its place; as an
 * instance frees, those queued are told theirs, and the first whose kind it
 * is has it held two minutes: chosen again at the ball it is theirs, and at
 * the end of the two minutes it begins for them if their leader waits in
 * the lobby, else they lose their place.
 *
 * "There is a 30 minute time limit for each encounter", with a warning at
 * five minutes left; the Roof has none. Bested, a tower puts its people out
 * a minute later ("The exit time for Shadowguard Towers has been changed to
 * 60 seconds"), the Roof three minutes later. "If your entire party dies or
 * logs out you will fail the encounter." Anyone may leave by "Exit
 * Shadowguard" on their own context menu. Put out, all stand by the lobby's
 * ankh, with the bodies of the players who fell; what was fought, and what
 * lies loose, is gone. No magic carries anyone into or out of an instance in
 * use but teleporting within it; and whoever comes into the game in one that
 * is not theirs is put out.
 *
 * The encounters:
 *
 * - The Bar: waves of pirates (three for each of the party, three at least),
 *   each wave when the last falls, four in all, then Shanty the pirate. A
 *   pirate gives back a share of the harm it takes. Ten bottles of liquor
 *   stand on the tables, each a minute, put back as they go: thrown at a
 *   pirate (from ten tiles) one does three hundred to it; "a player who
 *   attempts to throw a bottle ... may be persuaded to drink it instead and
 *   become drunk" (one time in ten), and the drunk, a time in four, hit
 *   themselves.
 * - The Orchard: sixteen cypresses, each of a virtue or of the dungeon of
 *   its opposite. An enchanted apple is picked from one (one at a time, half
 *   a minute) and thrown at another: at the tree of its opposite both trees
 *   are destroyed; at any other tree, or let fall unthrown, a vile treefellow
 *   rises at each of the party. Bested when no tree stands. A withered
 *   adventurer's bones hold his tattered book.
 * - The Armory: twenty-eight cursed suits of armour on their stands, and
 *   ensorcelled armour walking the wings (one, and two for each of the
 *   party), each replaced five to fifteen seconds after it falls. Two times
 *   in three one leaves a corrupt phylactery (a minute), purified in the
 *   purifying flames on three braziers and thrown at a suit it can be seen
 *   from: the suit is destroyed. Bested when none stands.
 * - The Fountain: four spigots and two drains. Vile water elementals rise
 *   in its courts (three, and two for each of the party, half a minute in;
 *   then one every thirty to forty-five seconds, and each one slain is
 *   replaced a moment later), "capped at 30", and each slain leaves a piece
 *   of canal (half an hour) that is laid to join a spigot to a drain. A
 *   spigot opened runs if its canal reaches a drain, else a hurricane
 *   elemental comes at whoever opened it; "while 30 water elementals exist
 *   the next elemental wave will have a chance to spawn a hurricane
 *   elemental". An axe takes a piece up; one dropped outside a tower is
 *   destroyed. Bested when all four run.
 * - The Belfry: a greater dragon on its perch, harmed only from its own
 *   height, which pushes those it strikes back; four feeding bells, each
 *   rung with no drake about calling vile drakes (two, and three for each of
 *   the party) at whoever rang it. A drake slain there leaves a magic drake
 *   wing (ninety seconds), used to fly up to the perch. Bested when the
 *   dragon falls.
 * - The Roof: Minax, whom nothing harms ("Minax laughs as she deflects your
 *   puny attacks!"), and her four lieutenants, one after another in an order
 *   of chance: Anon, Virtuebane, Ozymandias and Juo'nar. Each calls up help
 *   once hurt to three quarters, while few enough of its own helpers stand;
 *   "Only the final monster encountered in the Shadowguard finale has
 *   substantial loot": the last showers gold about it, and each who has a
 *   right to its loot has a chance (one in five, more with luck) of
 *   an artifact in their pack. Bested when the last falls: everyone there is
 *   Destroyer of the Time Rift (a reward title), and must best the five
 *   towers again before another Roof.
 *
 * A restart ends what was being fought: those inside are put out as they
 * come back into the game. Offered as "shadowguard".
 *
 * Each encounter is an instance (instances/_api.ts) of one of two kinds,
 * "shadowguard tower" (the thirteen towers) and "shadowguard roof" (the four
 * rooftops), opened empty as it is prepared, its encounter in its data: those
 * carried in are its members, and whoever is put out, or is in it as it ends,
 * is sent to the lobby's ankh by it. Staff see each on the panel's World page
 * under Instances, and end one or put someone out there, as with
 * "[instance"; that ends the encounter as "[shadowguard reset" does. The
 * rest is Shadowguard's own, as the instances' rules differ from it: its
 * thirty minutes begin only as the party is carried in; one out of the game
 * keeps their place for as long as anyone of the party is still there; the
 * last to leave fails it a moment later, not at once; magic is forbidden by
 * where it would go, not by who casts it; and none is kept within the walls
 * but by the walls.
 */

type Phase = 'preparing' | 'running' | 'bested' | 'ending';

interface Tree {
  serial: number;
  foliage: number;
  virtue: string;
}
interface Spigot {
  serial: number;
  facing: 'south' | 'east';
  running: boolean;
}
/** What an encounter's instance keeps: which encounter it holds. */
interface Held {
  encounter: EncounterType;
}

interface Encounter {
  type: EncounterType;
  instance: number;
  /** Its instance, whose members are those carried in (none if the instances system is not running). */
  room?: Opened<Held>;
  /** Its thirty minutes ran out. */
  timeUp?: boolean;
  leader: number;
  /** The party as it was chosen, and those carried in. */
  party: number[];
  participants: number[];
  phase: Phase;
  /** Seconds left in the phase; the Roof's running phase has no end of its own. */
  left: number;
  /** Seconds since it was prepared. */
  elapsed: number;
  warned: boolean;
  /** What it laid down and what it called up, to go with it. */
  things: number[];
  creatures: number[];
  /** Creatures to come, each in so many seconds. */
  pending: { kind: string; left: number }[];
  wave: number;
  pirates: number[];
  bottles: number[];
  trees: Tree[];
  apple?: number;
  suits: number[];
  walkers: number[];
  spigots: Spigot[];
  drains: number[];
  elementals: number[];
  nextSpawn: number;
  /** The hurricane a wave brought at the cap, while it lives. */
  waveHurricane?: number;
  dragon?: number;
  drakes: number[];
  minax?: number;
  order: string[];
  boss?: number;
  /** The harm each player has done each lieutenant, by the lieutenant's serial. */
  harm: Record<number, Record<number, number>>;
}

interface Queued {
  leader: number;
  type: EncounterType;
  party: number[];
  /** The instance held for it, and for how long more. */
  held?: { instance: number; left: number };
}

export interface ShadowguardStatus {
  open: boolean;
  raised: boolean;
  queue: { leader: string; type: EncounterType; party: number; held: number | null }[];
  instances: {
    index: number;
    roof: boolean;
    room: EncounterType | null;
    encounter: {
      type: EncounterType;
      phase: Phase;
      leader: string;
      participants: number;
      inside: number;
      secondsLeft: number | null;
      detail: string;
    } | null;
  }[];
  bested: number;
  expired: number;
  artifacts: number;
}

export interface Shadowguard {
  generate(): number;
  remove(): number;
  status(): ShadowguardStatus;
  /** Ends an instance's encounter at once, everyone put out: by its number from 1. */
  reset(instance: number): boolean;
  /** The towers someone has bested since their last Roof. */
  progressOf(who: Being): EncounterType[];
  /** Gives someone the towers (all five if none is said), or takes them all away with an empty list. */
  setProgress(who: Being, towers: readonly EncounterType[]): void;
  /** A lieutenant of the Roof has been struck by a player: it may call up help (its script asks). */
  summonFor(boss: Creature, by: Being): void;
  /** Whether a lieutenant is the last of its Roof. */
  isLast(boss: Being): boolean;
  /** A creature of an encounter has died (its script tells): what it leaves, and what that means. */
  died(self: Being, corpse: Thing | undefined): void;
  /** Whether a spot is in an instance in use. */
  inUse(spot: Spot & { map?: number }): boolean;
}

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);
const bare = (kind: string): string => kind.toLowerCase().replace(/[^a-z]/g, '');
const RED = 0xf800,
  GREEN = 0x07e0;
const BALL_WINDOW = windowKind(0x7071, import.meta.url, "Shadowguard's crystal ball"),
  BOOK_WINDOW = windowKind(0x7072, import.meta.url, "the adventurer's tattered book");

/** What the crystal ball shows someone: the towers they have bested, and whether they wait in a queue. */
interface BallView {
  bested: readonly EncounterType[];
  queued: boolean;
}

/**
 * The enchanting crystal ball: "Shadowguard", "Select the area of
 * Shadowguard you wish to explore...", and a button for each of the six, in
 * green where bested (the Roof never), red where not; for one waiting in a
 * queue, "Exit Shadowguard Queues". Its buttons keep the game's numbers, 1
 * to 6 and 123, which players' macros press.
 */
function ballWindow(view: BallView): Sheet<EncounterType | 'leave'> {
  const sheet = new Sheet<EncounterType | 'leave'>({
    width: 400,
    height: 400,
    frame: 0,
    at: [100, 50],
    kind: BALL_WINDOW,
  })
    .panel(0, 0, 400, 400, 83)
    .cliloc(0, 10, 400, 16, 1154645, { color: 0xffff, args: '#1156164' }) // Shadowguard
    .cliloc(0, 45, 400, 16, 1154645, { color: 0xffff, args: '#1156181' }); // Select the area of Shadowguard you wish to explore...
  ENCOUNTERS.forEach((type, i) =>
    sheet
      .button(15, 80 + i * 20, type, [1209, 1210], { id: i + 1 })
      .cliloc(50, 78 + i * 20, 200, 16, ENCOUNTER_CLILOC[type], {
        color: type !== 'roof' && view.bested.includes(type) ? GREEN : RED,
      }),
  );
  if (view.queued)
    sheet
      .button(15, 360, 'leave', [1209, 1210], { id: 123 })
      .cliloc(50, 358, 200, 16, 1156247, { color: 0xffffff }); // Exit Shadowguard Queues
  return sheet;
}

/** The withered adventurer's tattered book in the Orchard: what he found of Minax's enchantments. */
const minaxJournal = () =>
  reader({
    width: 400,
    height: 300,
    frame: 0,
    kind: BOOK_WINDOW,
    at: [100, 150],
    panel: { art: 9380 },
    body: { x: 40, y: 45, cliloc: 1156216, width: 330, height: 200, color: 1, scroll: true }, // I've finally found...this vile orchard is the key to Minax's enchantments!...
  });

previews(
  'shadowguard crystal ball',
  {
    'none bested': () => ballWindow({ bested: [], queued: false }),
    'the Bar and the Armory bested': () => ballWindow({ bested: ['bar', 'armory'], queued: false }),
    'every tower bested, waiting in a queue': () =>
      ballWindow({ bested: ['bar', 'orchard', 'armory', 'fountain', 'belfry'], queued: true }),
  },
  {
    description:
      "Shadowguard's lobby: the enchanting crystal ball, where an encounter is chosen (or a queue left).",
    file: import.meta.url,
  },
);
previews(
  'shadowguard tattered book',
  { 'the journal': () => minaxJournal() },
  {
    description: "Shadowguard's Orchard: the tattered book beside a withered adventurer's bones.",
    file: import.meta.url,
  },
);
const PIRATES = new Set(['shadowguardpirate', 'shantythepirate']);

export default system(
  'shadowguard',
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
    settings,
    onLogin,
    onDeath,
    onHurt,
  }) => {
    const mine = settings({
      hurricaneChance: {
        label: 'Hurricane chance at the cap',
        help: 'Publish 92: "While 30 water elementals exist the next elemental wave will have a chance to spawn a hurricane elemental." The publish gives no number; this is the chance, in per cent, at each wave while the Fountain holds thirty.',
        type: 'number',
        default: 25,
        min: 0,
        max: 100,
        unit: '%',
      },
    });

    const tol = (): boolean => engine.era.atLeast('tol');
    const open = (): boolean =>
      tol() && engine.maps().some((one) => one.id === TER_MUR && one.open);
    const at = (p: Point): Required<Spot> => ({ map: TER_MUR, x: p[0], y: p[1], z: p[2] });
    const off = (inst: Instance, d: Point): Required<Spot> =>
      at([inst.centre[0] + d[0], inst.centre[1] + d[1], inst.centre[2] + d[2]]);
    const offRect = (inst: Instance, r: Rect): Rect => [
      inst.centre[0] + r[0],
      inst.centre[1] + r[1],
      r[2],
      r[3],
    ];
    const alive = (serial: number | undefined): Being | undefined => {
      const one = serial === undefined ? undefined : shard.being(serial);
      return one && !one.dead && !one.gone ? one : undefined;
    };
    const exists = (serial: number | undefined): Thing | undefined => {
      const thing = serial === undefined ? undefined : shard.thing(serial);
      return thing?.exists ? thing : undefined;
    };
    const pets = (): Pets | undefined => use<Pets>('pets');
    const parties = () =>
      use<{ membersOf(who: Being): Being[]; leaderOf?(who: Being): number | undefined }>('parties');
    const partyOf = (who: Being): Being[] => parties()?.membersOf(who) ?? [who];
    const counts = (): { bested: number; expired: number; artifacts: number } =>
      store.get('counts') ?? { bested: 0, expired: 0, artifacts: 0 };
    const count = (what: 'bested' | 'expired' | 'artifacts', by = 1): void => {
      const c = counts();
      store.set('counts', { ...c, [what]: c[what] + by });
    };

    /** The encounters under way, by instance. A restart ends them. */
    const encounters = new Map<number, Encounter>();
    let queue: Queued[] = [];

    /** Everyone and everything in an instance. */
    const beingsIn = (inst: Instance): Being[] =>
      engine
        .beingsNear(
          off(inst, [0, 0, 0]),
          Math.ceil(Math.max(inst.bounds[2], inst.bounds[3]) / 2) + 2,
        )
        .filter((one) => one.map === TER_MUR && inRect(inst.bounds, one));
    const playersIn = (inst: Instance): Being[] => beingsIn(inst).filter((one) => one.isPlayer);
    const encounterAt = (spot: { map?: number; x: number; y: number }): Encounter | undefined => {
      const inst = instanceAt(spot);
      return inst ? encounters.get(inst.index) : undefined;
    };
    const partySize = (enc: Encounter): number => {
      const inside = playersIn(INSTANCES[enc.instance]!).length;
      if (inside > 0) return inside;
      const leader = shard.being(enc.leader);
      return leader ? partyOf(leader).length : 1;
    };
    /** Tells the party: before it begins, every member; after, everyone inside. */
    function tellParty(enc: Encounter, cliloc: number, hue?: number, args?: string): void {
      const options = { ...(hue !== undefined ? { hue } : {}), ...(args ? { args } : {}) };
      if (enc.phase !== 'preparing') {
        for (const who of playersIn(INSTANCES[enc.instance]!))
          who.tellCliloc(cliloc, undefined, options);
        return;
      }
      for (const serial of enc.party) shard.being(serial)?.tellCliloc(cliloc, undefined, options);
    }

    /** A spot within so many tiles of another where one may stand, or the spot itself. */
    function near(spot: Required<Spot>, range: number): Required<Spot> {
      for (let i = 0; i < 10; i++) {
        const x = spot.x + between(-range, range);
        const y = spot.y + between(-range, range);
        const z = engine.standableZ({ map: spot.map, x, y, z: spot.z });
        if (z !== undefined && Math.abs(z - spot.z) <= 4) return { map: spot.map, x, y, z };
      }
      return spot;
    }
    /** A spot in a rectangle where one may stand, at the instance's floor, or its first corner. */
    function inside(rect: Rect, z: number): Required<Spot> {
      for (let i = 0; i < 20; i++) {
        const x = between(rect[0], rect[0] + rect[2]);
        const y = between(rect[1], rect[1] + rect[3]);
        const found = engine.standableZ({ map: TER_MUR, x, y, z });
        if (found !== undefined && Math.abs(found - z) <= 4)
          return { map: TER_MUR, x, y, z: found };
      }
      return { map: TER_MUR, x: rect[0], y: rect[1], z };
    }

    /** Someone's living pets within five tiles of them. */
    const following = (who: Being): Being[] =>
      (pets()?.petsOf(who) ?? []).filter(
        (pet) => pet.map === who.map && !pet.dead && who.distanceTo(pet) <= 5,
      );
    /** Carries someone and their living pets within five tiles (or those given) to a spot. */
    function carry(who: Being, to: Required<Spot>, along = following(who)): void {
      for (const one of [...along, who]) {
        // One there already (sent there by their instance) is not moved again.
        if (!(one.map === to.map && one.x === to.x && one.y === to.y && one.z === to.z))
          engine.teleport(one, to);
        engine.sparkle(to, 0x3728, 0x1fe);
      }
    }
    /** Puts someone out by the lobby's ankh, with their pets near them: out of their instance too, if they are in one. */
    const kick = (who: Being): void => {
      const along = following(who);
      roomOf(who)?.remove(who, 'left');
      carry(who, at(KICK), along);
    };

    // ---- the instances --------------------------------------------------------------------------------

    const TOWER = 'shadowguard tower',
      ROOF = 'shadowguard roof';
    const instances = () => instancesOf(engine);
    const kindName = (inst: Instance): string => (inst.roof ? ROOF : TOWER);
    /** An instance's room among its kind's: the towers from 0, and the rooftops from 0. */
    const roomNumber = (inst: Instance): number =>
      inst.roof ? inst.index - INSTANCES.filter((one) => !one.roof).length : inst.index;
    /** Whether an instance's room is open in the instances system (by staff, or left open). */
    const roomTaken = (inst: Instance): boolean =>
      instances()?.inRoom(kindName(inst), roomNumber(inst)) !== undefined;
    /** The Shadowguard instance someone is a member of, if any. */
    const roomOf = (who: Being): Opened<Held> | undefined => {
      const one = instances()?.of(who);
      return one && (one.kind === TOWER || one.kind === ROOF)
        ? (one as unknown as Opened<Held>)
        : undefined;
    };
    for (const roof of [false, true]) {
      const all = INSTANCES.filter((one) => one.roof === roof);
      const [first] = all;
      if (!first) continue;
      declareInstance<Held>({
        name: roof ? ROOF : TOWER,
        title: roof ? 'Shadowguard rooftop' : 'Shadowguard tower',
        rooms: all.map((one) => ({
          map: TER_MUR,
          x: one.bounds[0],
          y: one.bounds[1],
          width: one.bounds[2],
          height: one.bounds[3],
        })),
        entry: {
          dx: first.centre[0] - first.bounds[0],
          dy: first.centre[1] - first.bounds[1],
          z: first.centre[2],
        },
        // A party, at its largest.
        most: 10,
        // Shadowguard's own rules, not the instances': a member out of the game keeps their place
        // while any of the party is still there (the encounter fails once none is); the tower's walls
        // keep them in; magic is forbidden by where it would carry them (travelForbidden); pets are
        // carried with them; and the last to leave fails it a moment later.
        away: null,
        // One whose encounter ended while they were away is put out by the ankh without a word, as ever.
        returnWords: null,
        keepIn: false,
        noTravel: false,
        pets: false,
        endsEmpty: false,
        returnTo: at(KICK),
        onLeave(room, who, _serial, why) {
          // Put out by staff: their pets in the instance with them.
          if (!who || why !== 'staff') return;
          for (const pet of pets()?.petsOf(who) ?? [])
            if (!pet.gone && room.contains(pet)) engine.teleport(pet, at(KICK));
        },
        // Its own clock ends it, with its own words: the instance's time is only shown.
        onTime: () => {},
        onEnd(room, why) {
          // Ended by staff, or the scripts read again: its encounter ends with it.
          const enc = [...encounters.values()].find((one) => one.room === room);
          if (enc) end(enc, why === 'interrupted' ? 'restart' : 'reset');
        },
        file: import.meta.url,
      });
    }

    // ---- what an encounter lays down and calls up --------------------------------------------

    function lay(
      enc: Encounter,
      what: string | number,
      spot: Required<Spot>,
      fixed = true,
    ): Thing | undefined {
      // Of the encounter alone, which a restart ends: never saved.
      const thing = shard.create(what, spot, 1, { passing: true });
      if (!thing) return undefined;
      thing.place(spot);
      if (fixed) thing.setFixed(true);
      enc.things.push(thing.serial);
      return thing;
    }
    function call(
      enc: Encounter,
      kind: string,
      spot: Required<Spot>,
      range = 6,
    ): Creature | undefined {
      // Of the encounter alone, which a restart ends: never saved (a lieutenant's summons too).
      const one = shard.spawn(kind, spot, { passing: true });
      if (!one) return undefined;
      one.setHome(spot, range);
      enc.creatures.push(one.serial);
      return one;
    }

    /** What an encounter has laid is kept by its instance, so that it may be taken away when the scripts are read again (which forgets the encounter but not its things; a restart keeps none of them). */
    const keepLaid = (enc: Encounter): void => store.set(`laid:${enc.instance}`, enc.things);

    /** The room of a sort laid in an instance, where another sort's stands or none does. */
    const rooms = (): Record<string, { type: EncounterType; pieces: number[] }> =>
      store.get('rooms') ?? {};
    function layRoom(inst: Instance, type: EncounterType): void {
      if (type === 'roof') return;
      const all = rooms();
      const there = all[inst.index];
      if (there?.type === type && there.pieces.every((serial) => exists(serial))) return;
      for (const serial of there?.pieces ?? []) shard.thing(serial)?.remove();
      const pieces: number[] = [];
      // Laid from a tile north and west of the centre.
      const [cx, cy, cz] = [inst.centre[0] - 1, inst.centre[1] - 1, inst.centre[2]];
      for (const [graphic, z, hue, xy] of ROOMS[type]) {
        for (let i = 0; i < xy.length; i += 2) {
          const spot = { map: TER_MUR, x: cx + xy[i]!, y: cy + xy[i + 1]!, z: cz + z };
          const piece = shard.create(graphic, spot);
          if (!piece) continue;
          piece.place(spot);
          piece.setFixed(true);
          if (hue) piece.setHue(hue);
          pieces.push(piece.serial);
        }
      }
      store.set('rooms', { ...all, [inst.index]: { type, pieces } });
    }

    // ---- lifespans ----------------------------------------------------------------------------

    // Counted down in memory, and written to the store when something is tracked or goes, and every ten seconds.
    let spans: Record<string, number> | undefined;
    const lifespans = (): Record<string, number> =>
      (spans ??= { ...(store.get<Record<string, number>>('lifespans') ?? {}) });
    function track(thing: Thing, seconds?: number): void {
      const span = seconds ?? LIFESPANS[thing.kind ?? ''] ?? 60;
      thing.set('lifespan', span);
      lifespans()[thing.serial] = span;
      store.set('lifespans', { ...lifespans() });
    }
    function lifespanTooltip(thing: Thing): TooltipLine[] {
      const left = Math.max(0, Number(thing.data['lifespan'] ?? 0));
      const hours = Math.floor(left / 3600);
      const minutes = Math.floor((left % 3600) / 60);
      if (hours > 1) return [{ cliloc: 1153090, args: String(hours) }]; // Lifespan: ~1_val~ hours
      if (minutes > 1) return [{ cliloc: 1153089, args: String(minutes) }]; // Lifespan: ~1_val~ minutes
      return [{ cliloc: 1072517, args: String(left) }]; // Lifespan: ~1_val~ seconds
    }

    every(1, () => {
      const all = lifespans();
      const keys = Object.keys(all);
      if (keys.length === 0) return;
      const keep: Record<string, number> = {};
      let write = false;
      for (const key of keys) {
        const thing = exists(Number(key));
        // A filled canal is part of the flow, and stays.
        if (!thing || thing.fixed) {
          write = true;
          continue;
        }
        const left = all[key]! - 1;
        if (left > 0) {
          keep[key] = left;
          if (left % 10 === 0) write = true;
          if (left % 10 === 0 || left < 10) thing.set('lifespan', left);
          continue;
        }
        write = true;
        const label = Number(thing.data['cliloc'] ?? 0);
        thing.holder?.tellCliloc(1072515, undefined, { args: label ? `#${label}` : thing.name }); // The ~1_name~ expired...
        const enc = encounterOf(thing);
        thing.remove();
        if (enc) gone(enc, thing.serial);
      }
      // What was tracked while this ran (a bottle put back as one went) is kept too.
      const before = new Set(keys);
      for (const key of Object.keys(all))
        if (!before.has(key)) [keep[key], write] = [all[key]!, true];
      spans = keep;
      if (write) store.set('lifespans', { ...keep });
    });

    /** The encounter a thing is of, wherever it is now. */
    function encounterOf(thing: Thing): Encounter | undefined {
      for (const enc of encounters.values())
        if (
          enc.bottles.includes(thing.serial) ||
          enc.apple === thing.serial ||
          enc.things.includes(thing.serial)
        )
          return enc;
      const where = thing.holder ?? thing.spot;
      return where
        ? encounterAt({ map: thing.map ?? where.map, x: where.x, y: where.y })
        : undefined;
    }

    /** Something of an encounter has gone (used, thrown, decayed): what that means. */
    function gone(enc: Encounter, serial: number, thrown = false): void {
      if (enc.bottles.includes(serial)) {
        enc.bottles = enc.bottles.filter((one) => one !== serial);
        if (enc.phase === 'running' || enc.phase === 'preparing') refillBottles(enc);
      }
      if (enc.apple === serial) {
        delete enc.apple;
        // The trees bear again.
        for (const tree of enc.trees) {
          const foliage = exists(tree.foliage);
          if (foliage) engine.setGraphic(foliage, foliage.graphic + 1);
        }
        if (!thrown) ambush(enc);
      }
    }

    // ---- the encounters' setting up --------------------------------------------------------------

    function setUp(enc: Encounter): void {
      const inst = INSTANCES[enc.instance]!;
      const def = DEFS[enc.type];
      layRoom(inst, enc.type);
      switch (enc.type) {
        case 'bar': {
          const toCall = Math.max(3, partySize(enc) * 3);
          for (let i = 0; i < toCall; i++) callPirate(enc);
          refillBottles(enc);
          break;
        }
        case 'orchard': {
          const spots = def.points.map((p) => off(inst, p));
          const virtues = VIRTUE_PAIRS.flat();
          for (const virtue of virtues) {
            const spot = spots.splice(random(spots.length), 1)[0]!;
            const tree = lay(enc, 'shadowguard cypress', spot);
            const foliage = lay(enc, 'shadowguard foliage', { ...spot, z: spot.z + 6 });
            if (!tree || !foliage) continue;
            engine.setGraphic(foliage, Math.random() < 0.5 ? 0xd96 : 0xd9a);
            tree.set('virtue', virtue);
            foliage.set('tree', tree.serial);
            enc.trees.push({ serial: tree.serial, foliage: foliage.serial, virtue });
          }
          // The bones, and his book within them, which is not to be taken.
          const bones = lay(enc, 'withered bones', off(inst, BONES));
          bones?.add('tattered book', 1)?.setFixed(true);
          break;
        }
        case 'armory': {
          def.points.forEach((p, i) => {
            const suit = lay(enc, 'cursed suit of armor', off(inst, p));
            if (!suit) return;
            if (i > 13) engine.setGraphic(suit, 0x1512);
            enc.suits.push(suit.serial);
          });
          const toCall = 1 + partySize(enc) * 2;
          for (let i = 0; i < toCall; i++) callWalker(enc);
          for (const p of ARMORY_BRAZIERS) {
            lay(enc, BRAZIER_GRAPHIC, off(inst, p));
            lay(enc, 'purifying flames', off(inst, [p[0], p[1], p[2] + 8]));
          }
          break;
        }
        case 'fountain': {
          def.points.forEach((p, i) => {
            const facing = i < 2 ? 'south' : 'east';
            const spigot = lay(enc, 'shadowguard spigot', off(inst, p));
            if (!spigot) return;
            engine.setGraphic(spigot, SPIGOTS[facing].dry);
            enc.spigots.push({ serial: spigot.serial, facing, running: false });
          });
          for (const rect of [def.rects[4]!, def.rects[5]!]) {
            const r = offRect(inst, rect);
            const spot = {
              map: TER_MUR,
              x: between(r[0], r[0] + r[2]),
              y: between(r[1], r[1] + r[3]),
              z: inst.centre[2],
            };
            const drain = lay(enc, 'shadowguard drain', spot);
            if (drain) enc.drains.push(drain.serial);
          }
          // The first of them rise half a minute after the party comes in.
          const toCall = 3 + partySize(enc) * 2;
          for (let i = 0; i < toCall; i++)
            enc.pending.push({ kind: 'vile water elemental', left: 30 });
          enc.nextSpawn = 30 + between(30, 45);
          break;
        }
        case 'belfry': {
          const dragon = call(enc, 'shadowguard greater dragon', off(inst, def.points[0]!), 2);
          if (dragon) enc.dragon = dragon.serial;
          for (const p of BELLS) {
            for (const [graphic, dx, dy] of BELL_PIECES)
              lay(enc, graphic, off(inst, [p[0] + dx, p[1] + dy, p[2]]));
            lay(enc, 'feeding bell', off(inst, p));
          }
          break;
        }
        case 'roof': {
          const order = LIEUTENANTS.map((one) => one.kind);
          for (let i = order.length - 1; i > 0; i--) {
            const j = random(i + 1);
            [order[i], order[j]] = [order[j]!, order[i]!];
          }
          enc.order = order;
          const minax = call(enc, 'lady minax', off(inst, def.points[0]!), 5);
          if (minax) enc.minax = minax.serial;
          break;
        }
      }
    }

    function callPirate(enc: Encounter): void {
      const inst = INSTANCES[enc.instance]!;
      const points = DEFS.bar.points;
      const row = random(8);
      const p = points[random(points.length)]!;
      // Each point is the first of a pair of rows, the rows of a pair three apart and the pairs nine.
      const x = p[0] + (row % 2 === 0 ? 0 : 3) + Math.floor(row / 2) * 9;
      const one = call(enc, 'shadowguard pirate', off(inst, [x, p[1], p[2]]), 8);
      if (one) enc.pirates.push(one.serial);
    }
    function refillBottles(enc: Encounter): void {
      const inst = INSTANCES[enc.instance]!;
      enc.bottles = enc.bottles.filter((serial) => exists(serial));
      while (enc.bottles.length < BOTTLES) {
        const rect = offRect(inst, DEFS.bar.rects[random(DEFS.bar.rects.length)]!);
        const row = random(4);
        const spot = {
          map: TER_MUR,
          x: between(rect[0], rect[0] + rect[2]) + 9 * row,
          y: between(rect[1], rect[1] + rect[3]),
          z: inst.centre[2] + 6,
        };
        const bottle = shard.create('shadowguard bottle of liquor', spot, 1, { passing: true });
        if (!bottle) break;
        bottle.place(spot);
        enc.bottles.push(bottle.serial);
        track(bottle);
      }
    }
    function callWalker(enc: Encounter): void {
      const inst = INSTANCES[enc.instance]!;
      const rect = offRect(inst, DEFS.armory.rects[random(DEFS.armory.rects.length)]!);
      const one = call(enc, 'ensorcelled armor', inside(rect, inst.centre[2]), 8);
      if (one) enc.walkers.push(one.serial);
    }
    function callElemental(enc: Encounter, kind = 'vile water elemental'): void {
      const inst = INSTANCES[enc.instance]!;
      enc.elementals = enc.elementals.filter((serial) => alive(serial));
      if (enc.elementals.length >= MAX_ELEMENTALS) return;
      const rect = offRect(inst, DEFS.fountain.rects[random(4)]!);
      const one = call(enc, kind, inside(rect, inst.centre[2]), 10);
      if (one) enc.elementals.push(one.serial);
    }

    // ---- beginning, besting and ending -------------------------------------------------------------

    function fresh(
      type: EncounterType,
      instance: number,
      leader: Being,
      party: Being[],
    ): Encounter {
      return {
        type,
        instance,
        leader: leader.serial,
        party: party.map((one) => one.serial),
        participants: [],
        phase: 'preparing',
        left: READY_SECONDS,
        elapsed: 0,
        warned: false,
        things: [],
        creatures: [],
        pending: [],
        wave: 0,
        pirates: [],
        bottles: [],
        trees: [],
        suits: [],
        walkers: [],
        spigots: [],
        drains: [],
        elementals: [],
        nextSpawn: 0,
        drakes: [],
        order: [],
        harm: {},
      };
    }

    function prepare(type: EncounterType, inst: Instance, leader: Being): void {
      const enc = fresh(type, inst.index, leader, partyOf(leader));
      encounters.set(inst.index, enc);
      store.set('busy', [...encounters.keys()]);
      // Its instance, opened with nobody in it while the party waits in the lobby.
      const room = instances()?.open<Held>(kindName(inst), [], {
        room: roomNumber(inst),
        empty: true,
        data: { encounter: type },
      });
      if (room && !('error' in room)) enc.room = room;
      const held = queue.find((one) => one.leader === leader.serial)?.held;
      queue = queue.filter((one) => one.leader !== leader.serial);
      setUp(enc);
      keepLaid(enc);
      // An instance held for them that is not this one is free for the next in the queue.
      if (held && held.instance !== inst.index && !encounters.has(held.instance))
        offerFreed(INSTANCES[held.instance]!);
      tellParty(enc, 1156185); // Please wait while your Shadowguard encounter is prepared. ...
      shard.emit('prepared', {
        encounter: type,
        instance: inst.index + 1,
        leader: leader.name,
        party: enc.party.length,
      });
    }

    function begin(enc: Encounter): void {
      const inst = INSTANCES[enc.instance]!;
      const leader = shard.being(enc.leader);
      if (
        !leader ||
        leader.dead ||
        !leader.connected ||
        leader.map !== TER_MUR ||
        leader.distanceTo(at(BALL)) > 25
      )
        return end(enc, 'failed');
      const start = off(inst, DEFS[enc.type].start);
      const party = partyOf(leader);
      for (const who of party.some((one) => one.is(leader)) ? party : [leader, ...party]) {
        if (who.dead || !who.connected || who.map !== TER_MUR) continue;
        if (!who.is(leader) && !inRect(LOBBY, who)) continue;
        carry(who, start);
        enc.room?.add(who, 'here');
        if (!enc.participants.includes(who.serial)) enc.participants.push(who.serial);
      }
      enc.phase = 'running';
      enc.left = enc.type === 'roof' ? -1 : TOWER_SECONDS;
      tellParty(enc, 1156251, 0x20); // There is a 30 minute time limit for each encounter. You will receive a time limit warning at 5 minutes.
      shard.emit('begun', {
        encounter: enc.type,
        instance: enc.instance + 1,
        leader: leader.name,
        participants: enc.participants.map((serial) => shard.nameOf(serial) ?? serial),
      });
    }

    /** The encounter has been bested: those inside are told, and put out a while later. */
    function bested(enc: Encounter): void {
      if (enc.phase !== 'running') return;
      const inst = INSTANCES[enc.instance]!;
      enc.phase = 'bested';
      enc.left = enc.type === 'roof' ? ROOF_EXIT_SECONDS : TOWER_EXIT_SECONDS;
      // What the Orchard, the Armory and the Fountain called up goes as they are bested; the rest stay to be fought.
      if (enc.type === 'orchard' || enc.type === 'armory' || enc.type === 'fountain')
        clearCreatures(enc);
      const here = playersIn(inst);
      if (enc.type === 'roof') {
        tellParty(enc, 1156250); // Congratulations! You have bested Shadowguard and prevented Minax from exploiting the Time Gate! ...
        for (const who of here) {
          const titles = (who.saved['rewardTitles'] as number[] | undefined) ?? [];
          if (!titles.includes(ROOF_TITLE)) who.save('rewardTitles', [...titles, ROOF_TITLE]);
          // The towers are to be bested again before another Roof.
          who.save('shadowguard', undefined);
        }
      } else {
        tellParty(enc, 1156244); // You have bested this tower of Shadowguard! You will be teleported out of the tower in 60 seconds!
        for (const who of here) {
          const done = progressOf(who);
          if (!done.includes(enc.type)) who.save('shadowguard', [...done, enc.type]);
        }
      }
      count('bested');
      shard.emit('bested', {
        encounter: enc.type,
        instance: enc.instance + 1,
        players: here.map((one) => one.name),
      });
    }

    /** Ends it now: everyone put out, what it laid down and called up gone, and the instance free. */
    function end(
      enc: Encounter,
      why: 'done' | 'expired' | 'failed' | 'reset' | 'removed' | 'restart',
    ): void {
      const inst = INSTANCES[enc.instance]!;
      encounters.delete(enc.instance);
      store.set('busy', [...encounters.keys()]);
      // Its instance ends, its members sent to the ankh (if it is not ending already, as staff end it).
      enc.room?.end(
        why === 'reset' || why === 'removed'
          ? 'staff'
          : why === 'restart'
            ? 'interrupted'
            : enc.timeUp
              ? 'time'
              : 'ended',
      );
      // Anyone else there (with the pets of any player) is put out too.
      for (const who of beingsIn(inst)) {
        if (who.isStaff) continue;
        const master = who.isPlayer ? undefined : who.master;
        if (who.isPlayer || master?.isPlayer) engine.teleport(who, at(KICK));
      }
      clearCreatures(enc);
      for (const serial of [...enc.things, ...enc.bottles, ...(enc.apple ? [enc.apple] : [])])
        shard.thing(serial)?.remove();
      store.delete(`laid:${enc.instance}`);
      sweep(inst);
      if (why === 'expired' || why === 'failed') count('expired');
      shard.emit('ended', { encounter: enc.type, instance: enc.instance + 1, why });
      // As the scripts are read again the queue is forgotten with the rest: nobody is offered it.
      if (why !== 'restart') offerFreed(inst);
    }

    function clearCreatures(enc: Encounter): void {
      for (const serial of enc.creatures) {
        const one = shard.being(serial);
        if (one && !one.dead && !one.gone) engine.remove(one);
      }
      enc.creatures = [];
      enc.pending = [];
    }

    /** What lies loose in an instance goes; players' bodies are carried out to the ankh; creatures not of a player go. */
    function sweep(inst: Instance): void {
      const room = new Set(rooms()[inst.index]?.pieces ?? []);
      const [x0, y0, w, h] = inst.bounds;
      for (let x = x0; x < x0 + w; x++)
        for (let y = y0; y < y0 + h; y++)
          for (const thing of shard.thingsAt({ map: TER_MUR, x, y })) {
            if (room.has(thing.serial)) continue;
            if (engine.corpseOf(thing)) {
              thing.place(at(KICK));
              continue;
            }
            if (thing.graphic === 0x2006 || thing.movable) thing.remove();
          }
      for (const one of beingsIn(inst))
        if (!one.isPlayer && !one.master?.isPlayer && !one.isStaff) engine.remove(one);
    }

    // ---- the queue -----------------------------------------------------------------------------------

    const kindOf = (type: EncounterType): 'roof' | 'tower' => (type === 'roof' ? 'roof' : 'tower');
    const heldFor = (inst: Instance): Queued | undefined =>
      queue.find((one) => one.held?.instance === inst.index);
    const freeInstance = (type: EncounterType, by?: Being): Instance | undefined => {
      const mineHeld = by ? queue.find((one) => one.leader === by.serial)?.held : undefined;
      if (mineHeld) {
        const inst = INSTANCES[mineHeld.instance]!;
        if (inst.roof === (type === 'roof') && !encounters.has(inst.index) && !roomTaken(inst))
          return inst;
      }
      return INSTANCES.find(
        (one) =>
          one.roof === (type === 'roof') &&
          !encounters.has(one.index) &&
          !roomTaken(one) &&
          heldFor(one) === undefined,
      );
    };

    function tellQueue(): void {
      queue.forEach((entry, i) => {
        const place = i === 0 ? 'next' : String(i + 1);
        for (const serial of entry.party)
          shard.being(serial)?.tellCliloc(1156190, undefined, { args: place }); // A Shadowguard encounter has opened. You are currently ~1_NUM~ in the queue. ...
      });
    }

    /** An instance is free: the first queued party of its kind (still in the game on Ter Mur, and in no encounter) has it held. */
    function offerFreed(inst: Instance): void {
      if (queue.length === 0) return;
      for (const entry of [...queue]) {
        if (entry.held || kindOf(entry.type) !== (inst.roof ? 'roof' : 'tower')) continue;
        const leader = shard.being(entry.leader);
        if (!leader?.connected || leader.map !== TER_MUR || leaderOfEncounter(entry.leader)) {
          queue = queue.filter((one) => one !== entry);
          continue;
        }
        entry.held = { instance: inst.index, left: QUEUE_HOLD_SECONDS };
        break;
      }
      tellQueue();
    }
    const leaderOfEncounter = (serial: number): Encounter | undefined =>
      [...encounters.values()].find((enc) => enc.leader === serial);

    function addToQueue(by: Being, type: EncounterType): void {
      if (queue.some((one) => one.leader === by.serial)) {
        by.tellCliloc(
          type === 'roof'
            ? 1156245 // You are currently already in the queue for the finale. ...
            : 1156246, // You are currently already in the queue for one of the tower encounters. ...
        );
        return;
      }
      queue.push({ leader: by.serial, type, party: partyOf(by).map((one) => one.serial) });
      const place = queue.length;
      by.tellCliloc(1156182, undefined, { args: place > 1 ? String(place) : 'next' }); // The fortress is currently full right now. You are currently ~1_NUM~ in the queue. ...
      shard.emit('queued', { leader: by.name, encounter: type, place });
    }

    // ---- the crystal ball ---------------------------------------------------------------------------

    function progressOf(who: Being): EncounterType[] {
      const kept = who.saved['shadowguard'];
      return Array.isArray(kept)
        ? (kept.filter((one) => TOWERS.includes(one as EncounterType)) as EncounterType[])
        : [];
    }
    const bestedAll = (who: Being): boolean => TOWERS.every((one) => progressOf(who).includes(one));

    /** Whether someone, or one of their party, is busy with Shadowguard already: who. */
    function busyMember(party: Being[]): Being | undefined {
      for (const who of party) {
        for (const enc of encounters.values())
          if (
            enc.leader === who.serial ||
            enc.party.includes(who.serial) ||
            enc.participants.includes(who.serial)
          )
            return who;
        if (queue.some((one) => one.leader !== party[0]?.serial && one.party.includes(who.serial)))
          return who;
      }
      return undefined;
    }

    function choose(by: Being, type: EncounterType): void {
      if (!open() || by.dead) return;
      const leaderSerial = parties()?.leaderOf?.(by);
      if (leaderSerial !== undefined && leaderSerial !== by.serial) return by.tellCliloc(1156184); // You may not start a Shadowguard encounter while in a party unless you are the party leader.
      const party = partyOf(by);
      const partied = party.length > 1;
      if (type === 'roof') {
        if (partied && !party.every(bestedAll)) return by.tellCliloc(1156249); // All members of your party must complete each of the Shadowguard Towers before attempting the finale.
        if (!partied && !bestedAll(by)) return by.tellCliloc(1156196); // You must complete each level of Shadowguard before attempting the Roof.
      }
      if (leaderOfEncounter(by.serial)) return;
      const busy = busyMember(party);
      if (busy) return by.tellCliloc(1156189, undefined, { args: busy.name }); // ~1_NAME~ in your party is already attempting to join a Shadowguard encounter. ...
      const inst = freeInstance(type, by);
      if (!inst) return addToQueue(by, type);
      if (party.some((one) => !inRect(LOBBY, one) || one.map !== TER_MUR))
        return by.tellCliloc(1156186); // All members of your party must remain in the lobby of Shadowguard while your encounter is prepared. ...
      prepare(type, inst, by);
    }

    function useBall(ball: Thing, by: Being): void {
      if (!open() || !by.isPlayer) return;
      if (!ball.spot || by.map !== TER_MUR || by.distanceTo(ball.spot) > 3) return;
      ballWindow({
        bested: progressOf(by),
        queued: queue.some((one) => one.party.includes(by.serial)),
      }).showThen(by, (answer) => {
        const button = answer?.pressed;
        if (!button) return;
        if (button === 'leave') {
          const left = queue.filter(
            (one) => one.leader === by.serial || one.party.includes(by.serial),
          );
          queue = queue.filter((one) => !left.includes(one));
          if (left.length > 0) by.tellCliloc(1156248); // You have been removed from all Shadowguard queues
          // An instance that was held for them is free for the next in the queue.
          for (const one of left)
            if (one.held && !encounters.has(one.held.instance))
              offerFreed(INSTANCES[one.held.instance]!);
          return;
        }
        choose(by, button);
      });
    }

    // ---- the tick -----------------------------------------------------------------------------------

    every(1, () => {
      for (const entry of [...queue]) {
        if (!entry.held) continue;
        entry.held.left--;
        if (entry.held.left > 0) continue;
        const inst = INSTANCES[entry.held.instance]!;
        const leader = shard.being(entry.leader);
        queue = queue.filter((one) => one !== entry);
        if (
          leader &&
          !leader.dead &&
          leader.connected &&
          inRect(LOBBY, leader) &&
          !encounters.has(inst.index) &&
          !roomTaken(inst)
        )
          prepare(entry.type, inst, leader);
        else offerFreed(inst);
      }
      for (const enc of [...encounters.values()]) {
        tick(enc);
        // The time left, as staff see it (the Roof has none).
        if (encounters.get(enc.instance) === enc && enc.room?.open)
          enc.room.setEnd(
            enc.phase === 'preparing'
              ? enc.type === 'roof'
                ? null
                : enc.left + TOWER_SECONDS
              : enc.left > 0
                ? enc.left
                : null,
          );
      }
    });

    function tick(enc: Encounter): void {
      enc.elapsed++;
      const inst = INSTANCES[enc.instance]!;
      if (enc.phase === 'preparing') {
        if (--enc.left <= 0) begin(enc);
        if (enc.phase === 'preparing' || !encounters.has(enc.instance)) return;
      }
      if (enc.phase === 'bested' || enc.phase === 'ending') {
        if (--enc.left <= 0) end(enc, enc.phase === 'bested' ? 'done' : 'expired');
        return;
      }
      // Running.
      if (enc.left > 0) {
        enc.left--;
        if (!enc.warned && enc.left <= WARNING_SECONDS) {
          enc.warned = true;
          tellParty(enc, 1156252); // You have 5 minutes remaining in the encounter!
        }
        if (enc.left <= 0) {
          tellParty(enc, 1156253, 0x32); // The encounter timer has expired!
          enc.timeUp = true;
          enc.phase = 'ending';
          enc.left = 5;
          return;
        }
      }
      // "If your entire party dies or logs out you will fail the encounter."
      const players = playersIn(inst);
      if (!players.some((one) => !one.dead && one.connected)) {
        for (const serial of new Set([...enc.party, ...enc.participants]))
          shard.being(serial)?.tellCliloc(1156267); // All members of your party are dead, have logged off, or have chosen to exit Shadowguard. ...
        enc.phase = 'ending';
        enc.left = 5;
        return;
      }
      for (const due of [...enc.pending]) {
        if (--due.left > 0) continue;
        enc.pending = enc.pending.filter((one) => one !== due);
        if (due.kind === 'ensorcelled armor') callWalker(enc);
        else if (due.kind === 'vile water elemental') callElemental(enc);
      }
      switch (enc.type) {
        case 'fountain':
          if (--enc.nextSpawn <= 0) {
            enc.elementals = enc.elementals.filter((serial) => alive(serial));
            if (enc.elementals.length < MAX_ELEMENTALS) callElemental(enc);
            // At the cap, a wave may bring a hurricane: one at a time.
            else if (!alive(enc.waveHurricane) && Math.random() * 100 < mine.hurricaneChance) {
              const rect = offRect(inst, DEFS.fountain.rects[random(4)]!);
              const one = call(enc, 'hurricane elemental', inside(rect, inst.centre[2]), 10);
              if (one) enc.waveHurricane = one.serial;
            }
            enc.nextSpawn = between(30, 45);
          }
          break;
        case 'belfry': {
          // The dragon keeps to its perch.
          const dragon = alive(enc.dragon);
          const perch = off(inst, DEFS.belfry.points[0]!);
          if (dragon && dragon.z < perch.z - 5) engine.teleport(dragon, perch);
          break;
        }
        case 'roof': {
          const minax = alive(enc.minax);
          const dais = off(inst, DEFS.roof.points[0]!);
          if (
            minax &&
            (minax.z < dais.z || Math.abs(minax.x - dais.x) > 5 || Math.abs(minax.y - dais.y) > 5)
          )
            engine.teleport(minax, dais);
          if (enc.elapsed === 35) tellParty(enc, 1156255); // Minax Says: Well Well! You've managed to get through my fortress ...
          if (enc.elapsed === 40) callLieutenant(enc);
          break;
        }
      }
    }

    // ---- deaths --------------------------------------------------------------------------------------

    onDeath((victim) => {
      if (victim.isPlayer) return;
      const enc = [...encounters.values()].find((one) => one.creatures.includes(victim.serial));
      if (!enc || enc.phase !== 'running') return;
      enc.creatures = enc.creatures.filter((one) => one !== victim.serial);
      const kind = bare(victim.kind);
      switch (enc.type) {
        case 'bar':
          if (!PIRATES.has(kind)) return;
          enc.pirates = enc.pirates.filter((one) => one !== victim.serial && alive(one));
          if (enc.pirates.length > 0) return;
          enc.wave++;
          if (enc.wave < 4) {
            const toCall = Math.max(3, partySize(enc) * 3);
            for (let i = 0; i < toCall; i++) callPirate(enc);
          } else if (enc.wave === 4) {
            const inst = INSTANCES[enc.instance]!;
            const p = DEFS.bar.points[random(DEFS.bar.points.length)]!;
            const shanty = call(enc, 'shanty the pirate', off(inst, p), 8);
            if (shanty) enc.pirates.push(shanty.serial);
          } else bested(enc);
          return;
        case 'armory':
          if (!enc.walkers.includes(victim.serial)) return;
          enc.walkers = enc.walkers.filter((one) => one !== victim.serial);
          enc.pending.push({ kind: 'ensorcelled armor', left: between(5, 15) });
          return;
        case 'fountain':
          if (!enc.elementals.includes(victim.serial)) return;
          enc.elementals = enc.elementals.filter((one) => one !== victim.serial);
          enc.pending.push({ kind: 'vile water elemental', left: between(1, 5) });
          return;
        case 'belfry':
          enc.drakes = enc.drakes.filter((one) => one !== victim.serial);
          if (victim.serial === enc.dragon) bested(enc);
          return;
        case 'roof':
          if (victim.serial !== enc.boss) return;
          delete enc.boss;
          if (enc.order.length > 0) return callLieutenant(enc);
          {
            const minax = alive(enc.minax);
            if (minax) for (const who of minax.watchers()) who.tellCliloc(1156257, minax); // How...How could this happen! I shall nay be bested by mere mortals! We shall meet again vile heroes!
          }
          bested(enc);
          return;
      }
    });

    /** What a creature of an encounter leaves as it dies (its script asks). */
    function died(self: Being, corpse: Thing | undefined): void {
      const enc = encounterAt(self);
      const kind = bare(self.kind);
      if (!enc) return;
      if (kind === 'ensorcelledarmor' && enc.type === 'armory' && Math.random() < 0.66) {
        const spot = { map: self.map, x: self.x, y: self.y, z: self.z };
        const phylactery = shard.create('phylactery', spot, 1, { passing: true });
        if (phylactery) {
          phylactery.place(spot);
          track(phylactery);
        }
      }
      if (
        (kind === 'vilewaterelemental' || kind === 'hurricaneelemental') &&
        enc.type === 'fountain'
      ) {
        const spot = { map: self.map, x: self.x, y: self.y, z: self.z };
        const canal = shard.create('shadowguard canal', spot, 1, { passing: true });
        if (canal) {
          canal.place(spot);
          track(canal);
        }
        // Nothing is left of its body.
        corpse?.remove();
      }
      if (kind === 'viledrake' && enc.type === 'belfry' && corpse) {
        const wing = corpse.add('magic drake wing', 1);
        if (wing) track(wing);
      }
      if (isLieutenant(kind) && enc.type === 'roof') lieutenantDied(enc, self, corpse);
    }

    // ---- the Bar ------------------------------------------------------------------------------------

    function useBottle(bottle: Thing, by: Being): void {
      const where = bottle.holder ?? bottle.spot;
      if (!where || by.distanceTo(where) > 2) return by.tellCliloc(500446); // That is too far away.
      const enc = encounterOf(bottle);
      // One time in ten its enchanting label has them drink it instead.
      if (Math.random() < 0.1) {
        const bac = Number(by.saved['bac'] ?? 0);
        by.save('bac', Math.min(60, bac + 10));
        by.sound(Math.random() < 0.5 ? 0x30 : 0x2d6);
        by.tellCliloc(1156270, by); // *You ready the bottle to throw but it's enchanting label persuades you to drink it instead!*
        bottle.remove();
        if (enc) gone(enc, bottle.serial);
        return;
      }
      by.tellCliloc(1010086); // What do you want to use this on?
      by.pickThen((picked) => {
        if (!bottle.exists) return;
        const target = picked?.being;
        // The drunk, one time in four, hit themselves.
        if (Math.random() < 0.25 && Number(by.saved['bac'] ?? 0) > 0) {
          const amount = between(25, 50);
          const fight = use<{
            harm(target: Being, amount: number, kinds: Record<string, number>): void;
          }>('combat');
          if (fight) fight.harm(by, amount, { physical: 100 });
          else by.damage(amount);
          by.tellCliloc(1156271, by); // *You wind up to throw but in your inebriated state you manage to hit yourself!*
          by.effect(0x3728, { speed: 20, duration: 10 });
          bottle.remove();
          if (enc) gone(enc, bottle.serial);
          return;
        }
        if (target && PIRATES.has(bare(target.kind)) && by.distanceTo(target) <= 10) {
          engine.harmed(by, target);
          engine.fly(by, target, 0x99b, 10, 0);
          bottle.remove();
          if (enc) gone(enc, bottle.serial);
          after(0.5, () => {
            if (target.dead || target.gone) return;
            // A pirate gives nothing back of a bottle.
            target.data['noReflect'] = true;
            target.damage(300, by);
            delete target.data['noReflect'];
            target.effect(0x3728, { speed: 20, duration: 10 });
            target.sound(0x3e + random(3));
          });
          return;
        }
        by.tellCliloc(1156211); // You cannot throw this there!
      });
    }

    // ---- the Orchard --------------------------------------------------------------------------------

    function treeOf(thing: Thing): { enc: Encounter; tree: Tree } | undefined {
      for (const enc of encounters.values()) {
        const tree = enc.trees.find(
          (one) => one.serial === thing.serial || one.foliage === thing.serial,
        );
        if (tree) return { enc, tree };
      }
      return undefined;
    }
    function useTree(thing: Thing, by: Being): void {
      const found = treeOf(thing);
      if (!found || !by.pack || !thing.spot || by.distanceTo(thing.spot) > 3) return;
      const { enc, tree } = found;
      if (enc.phase !== 'running' || (enc.apple !== undefined && exists(enc.apple))) return;
      const apple = by.give('shadowguard apple', 1);
      if (!apple) return;
      apple.set('virtue', tree.virtue);
      apple.set('tree', tree.serial);
      enc.apple = apple.serial;
      track(apple);
      // The trees' fruit is gone while one is picked.
      for (const one of enc.trees) {
        const foliage = exists(one.foliage);
        if (foliage) engine.setGraphic(foliage, foliage.graphic - 1);
      }
    }
    function useApple(apple: Thing, by: Being): void {
      if (!by.pack || !apple.isWithin(by.pack)) return;
      const enc = [...encounters.values()].find((one) => one.apple === apple.serial);
      if (!enc) return;
      by.tellCliloc(1010086); // What do you want to use this on?
      by.pickThen((picked) => {
        const thing = picked?.thing;
        const found = thing ? treeOf(thing) : undefined;
        if (!found || found.enc !== enc || !apple.exists || !by.pack || !apple.isWithin(by.pack))
          return;
        // One on its way is not thrown again.
        if (apple.data['thrown'] === true) return;
        const target = exists(found.tree.serial);
        if (!target?.spot || by.distanceTo(target.spot) > 10) return;
        apple.set('thrown', true);
        by.animate(31, 7);
        engine.shoot(by, { ...target.spot, map: TER_MUR }, apple.graphic);
        const virtue = String(apple.data['virtue'] ?? '');
        const from = Number(apple.data['tree']);
        after(0.7, () => {
          if (encounters.get(enc.instance) !== enc) return void apple.remove();
          if (opposes(virtue, found.tree.virtue)) {
            for (const serial of [found.tree.serial, from]) {
              const tree = enc.trees.find((one) => one.serial === serial);
              const there = exists(serial);
              if (there?.spot) {
                engine.sparkle({ ...there.spot, map: TER_MUR }, 0x3709, 0x243);
              }
              there?.remove();
              if (tree) shard.thing(tree.foliage)?.remove();
            }
            enc.trees = enc.trees.filter(
              (one) => one.serial !== found.tree.serial && one.serial !== from,
            );
            by.tellCliloc(1156213, by); // *Your throw releases powerful magics and destroys the tree!*
            apple.remove();
            gone(enc, apple.serial, true);
            if (enc.trees.length === 0) bested(enc);
            return;
          }
          ambush(enc);
          by.tellCliloc(1156212, by); // *Your throw seems to have summoned an ambush!*
          apple.remove();
          gone(enc, apple.serial, true);
        });
      });
    }
    /** A vile treefellow rises beside each of the party, at them. */
    function ambush(enc: Encounter): void {
      if (enc.phase !== 'running') return;
      for (const who of playersIn(INSTANCES[enc.instance]!)) {
        if (who.dead) continue;
        const spot = near({ map: TER_MUR, x: who.x, y: who.y, z: who.z }, 1);
        const one = call(enc, 'vile treefellow', spot, 10);
        if (one) after(0, () => one.attack(who));
      }
    }
    function readBook(by: Being): void {
      void minaxJournal().show(by);
    }

    // ---- the Armory ---------------------------------------------------------------------------------

    function usePhylactery(phylactery: Thing, by: Being): void {
      if (!by.pack || !phylactery.isWithin(by.pack)) return;
      by.tellCliloc(1010086); // What do you want to use this on?
      by.pickThen((picked) => {
        const thing = picked?.thing;
        if (!thing?.spot || !phylactery.exists || by.distanceTo(thing.spot) > 3) return;
        if (thing.kind === 'purifying flames') {
          if (!by.lineTo(thing)) return by.tellCliloc(500237); // Target cannot be seen.
          if (phylactery.data['purified'] === true) return;
          phylactery.set('purified', true);
          phylactery.set('cliloc', 1156221); // Purified Phylactery
          by.tellCliloc(1156225, by); // *You purify the phylactery!*
          engine.sparkle({ ...thing.spot, map: TER_MUR }, 0x3709, 0x225);
          return;
        }
        if (thing.kind !== 'cursed suit of armor') return;
        if (!by.lineTo(thing)) return by.tellCliloc(500237); // Target cannot be seen.
        if (phylactery.data['purified'] !== true) return by.tellCliloc(1156224); // *The cursed armor rejects the phylactery!*
        by.tellCliloc(1156222); // *You throw the phylactery at the armor causing it to disintegrate!*
        const enc = [...encounters.values()].find((one) => one.suits.includes(thing.serial));
        // What is left of it lies beside its stand.
        const spot = {
          map: TER_MUR,
          x: thing.graphic === 0x1512 ? thing.spot.x - 1 : thing.spot.x,
          y: thing.graphic === 0x1512 ? thing.spot.y : thing.spot.y - 1,
          z: thing.spot.z ?? 0,
        };
        thing.remove();
        phylactery.remove();
        engine.sparkle(spot, 0x3709, 0x225);
        if (!enc) return;
        enc.suits = enc.suits.filter((one) => one !== thing.serial);
        after(1, () => {
          if (!encounters.has(enc.instance)) return;
          const broken = lay(enc, between(8762, 8777), spot);
          if (broken) {
            broken.setHue(1111);
            broken.rename('Broken Armor');
            keepLaid(enc);
          }
        });
        if (enc.suits.length === 0) bested(enc);
      });
    }

    // ---- the Fountain -------------------------------------------------------------------------------

    /** What lies at a tile at the canals' height: a piece of canal by its flow, or a drain. */
    function waterAt(
      x: number,
      y: number,
      z: number,
    ): { flow: Flow | 'drain'; thing: Thing } | undefined {
      for (const thing of shard.thingsAt({ map: TER_MUR, x, y })) {
        if (Math.abs((thing.spot?.z ?? 0) - z) > 2) continue;
        if (thing.kind === 'shadowguard drain') return { flow: 'drain', thing };
        if (thing.kind === 'shadowguard canal') {
          const flow = flowOf(thing.graphic);
          if (flow) return { flow, thing };
        }
      }
      return undefined;
    }

    function useSpigot(spigotThing: Thing, by: Being): void {
      const enc = [...encounters.values()].find((one) =>
        one.spigots.some((s) => s.serial === spigotThing.serial),
      );
      const spigot = enc?.spigots.find((s) => s.serial === spigotThing.serial);
      if (!enc || !spigot || spigot.running || enc.phase !== 'running') return;
      if (!spigotThing.spot || by.distanceTo(spigotThing.spot) > 2) return;
      const z = INSTANCES[enc.instance]!.centre[2];
      const path = flowPath(
        { x: spigotThing.spot.x, y: spigotThing.spot.y, facing: spigot.facing },
        (x, y) => waterAt(x, y, z)?.flow,
      );
      if (!path) {
        // The water finds a hole, and a hurricane elemental comes of it.
        const one = call(
          enc,
          'hurricane elemental',
          near({ map: TER_MUR, x: by.x, y: by.y, z }, 1),
          10,
        );
        if (one) {
          enc.elementals.push(one.serial);
          after(0, () => one.attack(by));
        }
        return;
      }
      spigot.running = true;
      engine.setGraphic(spigotThing, SPIGOTS[spigot.facing].running);
      const pieces = path.pieces
        .map((p) => waterAt(p.x, p.y, z)?.thing)
        .filter((one): one is Thing => one !== undefined);
      // Part of the flow, a piece is the encounter's, and goes with it.
      for (const piece of pieces) {
        piece.setFixed(true);
        if (!enc.things.includes(piece.serial)) enc.things.push(piece.serial);
      }
      keepLaid(enc);
      pieces.forEach((piece, i) => {
        after(0.2 * (i + 1), () => {
          if (!piece.exists) return;
          engine.setGraphic(piece, CANALS[flowOf(piece.graphic) ?? 'ns'].graphic - 1);
          piece.setHue(0);
          if (i === pieces.length - 1) waterAt(path.drain.x, path.drain.y, z)?.thing.setHue(0);
        });
      });
      shard.emit('flowing', {
        instance: enc.instance + 1,
        running: enc.spigots.filter((s) => s.running).length,
      });
      after(2, () => {
        if (encounters.get(enc.instance) === enc && enc.spigots.every((s) => s.running))
          bested(enc);
      });
    }

    /** An axe taken to a piece of canal not yet part of a flow takes it up. */
    function chop(by: Being, thing: Thing): boolean {
      if (thing.kind !== 'shadowguard canal') return false;
      if (thing.fixed) return true;
      if (thing.spot) engine.soundAt({ ...thing.spot, map: thing.map ?? TER_MUR }, 0x3b3);
      by.tellCliloc(500461); // You destroy the item.
      thing.remove();
      return true;
    }
    /** "When a canal from the Fountain encounter of Shadowguard is dropped outside of a Shadowguard tower it will be destroyed." */
    function canalDropped(canal: Thing): void {
      const spot = canal.spot;
      if (!spot) return;
      const inst = instanceAt({ map: canal.map ?? 0, x: spot.x, y: spot.y });
      if (!inst || inst.roof) canal.remove();
    }

    // ---- the Belfry ---------------------------------------------------------------------------------

    function ringBell(bell: Thing, by: Being): void {
      if (!bell.spot || by.distanceTo(bell.spot) > 2) return;
      const enc = encounterOf(bell);
      if (!enc || enc.type !== 'belfry' || enc.phase !== 'running') return;
      enc.drakes = enc.drakes.filter((serial) => alive(serial));
      if (enc.drakes.length > 0) return;
      const inst = INSTANCES[enc.instance]!;
      const rects = DEFS.belfry.rects.map((r) => offRect(inst, r));
      const rect =
        rects.find((r) => inRect([r[0], r[1], r[2] + 1, r[3] + 1], bell.spot!)) ?? rects[0]!;
      const toCall = 2 + partySize(enc) * 3;
      for (let i = 0; i < toCall; i++) {
        const drake = call(enc, 'vile drake', inside(rect, inst.centre[2]), 10);
        if (!drake) continue;
        enc.drakes.push(drake.serial);
        engine.soundAt({ ...bell.spot, map: TER_MUR }, 0x66c);
        after(0.5, () => drake.attack(by));
      }
    }
    function useWing(wing: Thing, by: Being): void {
      const enc = encounterAt(by);
      if (!enc || enc.type !== 'belfry' || !by.pack || !wing.isWithin(by.pack)) return;
      carry(by, off(INSTANCES[enc.instance]!, DEFS.belfry.points[1]!));
    }

    // ---- the Roof -----------------------------------------------------------------------------------

    function callLieutenant(enc: Encounter): void {
      const next = enc.order.shift();
      if (!next) return;
      const inst = INSTANCES[enc.instance]!;
      const boss = call(enc, next, off(inst, DEFS.roof.points[0]!), 8);
      if (!boss) return;
      enc.boss = boss.serial;
      boss.data['shadowguardLast'] = enc.order.length === 0;
      const minax = alive(enc.minax);
      const lieutenant = LIEUTENANTS.find((one) => one.kind === next);
      if (minax && lieutenant)
        for (const who of minax.watchers()) who.tellCliloc(lieutenant.call, minax);
      shard.emit('lieutenant', { instance: enc.instance + 1, kind: next, left: enc.order.length });
    }

    const isLast = (boss: Being): boolean => boss.data['shadowguardLast'] === true;

    function summonFor(boss: Creature, by: Being): void {
      if (!by.isPlayer) return;
      const enc = [...encounters.values()].find((one) => one.boss === boss.serial);
      if (!enc || boss.hits > boss.hitsMax - boss.hitsMax / 4) return;
      const ready = Number(boss.data['nextSummon'] ?? 0);
      if (ready > engine.now()) return;
      const lieutenant = LIEUTENANTS.find((one) => one.kind === bare(boss.kind));
      if (!lieutenant) return;
      // Its own helpers still standing, not those another lieutenant called.
      const helpers = ((boss.data['helpers'] as number[] | undefined) ?? []).filter((serial) =>
        alive(serial),
      );
      if (helpers.length > 3 + partySize(enc) * 2) return;
      const target = boss.target ?? by;
      const toCall = SUMMON_COUNTS[random(SUMMON_COUNTS.length)]!;
      for (let i = 0; i < toCall; i++) {
        const kind = lieutenant.summons[random(lieutenant.summons.length)]!;
        const one = call(
          enc,
          kind,
          near({ map: TER_MUR, x: target.x, y: target.y, z: target.z }, 3),
          10,
        );
        if (!one) continue;
        helpers.push(one.serial);
        after(1, () => one.attack(target));
      }
      boss.data['helpers'] = helpers;
      boss.data['nextSummon'] = engine.now() + between(20, 40);
    }

    onHurt((who, by, amount) => {
      if (who.isPlayer || amount <= 0 || !isLieutenant(who.kind)) return;
      const player = by?.isPlayer ? by : by?.master?.isPlayer ? by.master : undefined;
      if (!player) return;
      const enc = [...encounters.values()].find((one) => one.boss === who.serial);
      if (!enc) return;
      const done = (enc.harm[who.serial] ??= {});
      done[player.serial] = (done[player.serial] ?? 0) + amount;
    });

    const luckOf = (who: Being): number =>
      use<{ luckOf(who: Being): number }>('loot-revamp')?.luckOf(who) ??
      who.worn().reduce((sum, { thing }) => {
        const own = thing.data['properties'] as Record<string, unknown> | undefined;
        return sum + (typeof own?.['luck'] === 'number' ? own['luck'] : 0);
      }, 0);

    function lieutenantDied(enc: Encounter, boss: Being, corpse: Thing | undefined): void {
      if (!isLast(boss)) {
        // Only the last of them has anything worth the name on it.
        for (const thing of corpse?.contents() ?? []) thing.remove();
        return;
      }
      // Gold showered about it, over ten seconds.
      const centre = { map: boss.map, x: boss.x, y: boss.y, z: boss.z };
      for (let dx = -12; dx <= 12; dx++)
        for (let dy = -12; dy <= 12; dy++) {
          if (Math.sqrt(dx * dx + dy * dy) > 12) continue;
          after(Math.random() * 10, () => {
            const x = centre.x + dx,
              y = centre.y + dy;
            // Where the map has nothing to say of the tile (no map files), at its own height.
            const z =
              engine.standableZ({ map: centre.map, x, y, z: centre.z }) ??
              (engine.groundAt({ map: centre.map, x, y }) === undefined ? centre.z : undefined);
            if (z === undefined) return;
            const spot = { map: centre.map, x, y, z };
            const gold = shard.create(0x0eed, spot, between(500, 1000));
            gold?.place(spot);
            if (Math.random() < 0.5) {
              const sight = [0x3709, 0x36bd, 0x36fe][random(3)]!;
              engine.sparkle(spot, sight, sight === 0x3709 ? 0x208 : sight === 0x36bd ? 0x307 : 0);
            }
          });
        }
      // Each who has a right to its loot has a chance of an artifact (each who harmed it, where no one keeps the rights).
      const inst = INSTANCES[enc.instance]!;
      const harmed =
        use<{ lootingRights(victim: Being): number[] }>('corpses')?.lootingRights(boss) ??
        Object.keys(enc.harm[boss.serial] ?? {}).map(Number);
      for (const serial of harmed) {
        const who = shard.being(serial);
        if (!who?.isPlayer || who.map !== TER_MUR || !inRect(inst.bounds, who)) continue;
        if (Math.random() >= artifactChance(luckOf(who))) continue;
        const kind = ARTIFACT_DROPS[random(ARTIFACT_DROPS.length)]!;
        const made = who.give(kind, 1);
        if (made)
          who.tellCliloc(1062317); // For your valor in combating the fallen beast, a special reward has been bestowed on you.
        else {
          const banked = who.bankBox.add(kind, 1);
          if (!banked) continue;
          who.tell(
            'For your valor in combating the fallen beast, a special reward has been placed in your bank box.',
          );
        }
        count('artifacts');
        shard.emit('artifact', { ...engine.describe(who), artifact: kind });
      }
    }

    // Minax deflects whatever is aimed at her.
    adjust('harm', (target, from, damage) => {
      if (target.isPlayer) return;
      const kind = bare(target.kind);
      if (kind === 'ladyminax' && from && encounterAt(target)) {
        from.tellCliloc(1156254); // Minax laughs as she deflects your puny attacks! Defeat her minions to close the Time Gate!
        return 0;
      }
      // The Belfry's dragon is harmed only from its own height.
      if (kind === 'shadowguardgreaterdragon' && from && encounterAt(target) && from.z !== target.z)
        return 0;
      return damage;
    });
    // A Protection worn (Wamap's Bone Earrings, Grugor's Shield) takes its share off all harm its creatures do.
    adjust('harm', (target, from, damage) => {
      if (!from || from.isPlayer || !tol()) return;
      const kind = bare(from.kind);
      let share = 0;
      for (const { thing } of target.worn()) {
        const p = thing.data['protection'] as { kinds?: string[]; amount?: number } | undefined;
        if (p?.kinds?.includes(kind)) share = Math.max(share, Number(p.amount ?? 0));
      }
      return share > 0 ? Math.trunc(damage * (1 - share / 100)) : undefined;
    });
    forbid('harm', (by, target) =>
      bare(target.kind) === 'shadowguardgreaterdragon' && encounterAt(target) && target.z > by.z
        ? true
        : undefined,
    );

    // Anon, in an elemental's form, drinks the harm of his form's own kind from a blow.
    const ANON_FORMS: Record<string, { body: number; kind: string }> = {
      earth: { body: 14, kind: 'physical' },
      fire: { body: 15, kind: 'fire' },
      cold: { body: 163, kind: 'cold' },
      poison: { body: 162, kind: 'poison' },
      energy: { body: 164, kind: 'energy' },
    };
    const highestKind = (attacker: Being): { kind: string; share: number } => {
      const kinds = weaponKinds(attacker.weapon.thing);
      let best = { kind: 'physical', share: kinds.physical ?? 0 };
      for (const kind of ['fire', 'cold', 'poison', 'energy'] as const)
        if ((kinds[kind] ?? 0) > best.share) best = { kind, share: kinds[kind] ?? 0 };
      return best;
    };
    adjust('damage', (attacker, target, damage) => {
      if (bare(target.kind) !== 'anon') return;
      const form = ANON_FORMS[String(target.data['form'] ?? '')];
      if (!form) return;
      const { kind, share } = highestKind(attacker);
      if (kind !== form.kind) return;
      const healed = Math.trunc((damage * share) / 100);
      if (healed <= 0) return;
      target.heal(healed);
      return damage - healed;
    });
    /** Anon takes the form of what struck him: an earth, fire, ice, poison or energy elemental's, or his own for nothing of these. */
    function anonStruck(anon: Being, by: Being): void {
      const last = Number(anon.data['formChanged'] ?? 0);
      if (engine.now() < last + between(75, 90)) return;
      const { kind } = highestKind(by);
      const form = Object.entries(ANON_FORMS).find(([, f]) => f.kind === kind)?.[0];
      if (!form || anon.data['form'] === form) return;
      setForm(anon, form);
    }
    function setForm(anon: Being, form: string | undefined): void {
      const now = ANON_FORMS[form ?? ''];
      anon.data['formChanged'] = engine.now();
      if (!now) {
        delete anon.data['form'];
        anon.setBody();
        anon.setResistMod('anon form', undefined);
        return;
      }
      anon.data['form'] = form;
      anon.setBody(now.body);
      // Of his form's kind eighty to ninety, of the rest fifty to sixty.
      const before = anon.resistMod('anon form') ?? {};
      const change: Record<string, number> = {};
      for (const kind of ['physical', 'fire', 'cold', 'poison', 'energy'] as const) {
        const base = anon.resists[kind] - (before[kind] ?? 0);
        const wanted = kind === now.kind ? between(80, 90) : between(50, 60);
        change[kind] = wanted - base;
      }
      anon.setResistMod('anon form', change);
    }
    /** Anon goes back to his own form a minute after taking another. */
    function anonThinks(anon: Being): void {
      if (anon.data['form'] && engine.now() > Number(anon.data['formChanged'] ?? 0) + 60)
        setForm(anon, undefined);
    }

    // ---- the ways out, and in --------------------------------------------------------------------------

    function menu(viewer: Being, target: Being) {
      if (!viewer.is(target) || !open() || !instanceAt(viewer)) return [];
      return [
        {
          cliloc: 1156287, // Exit Shadowguard
          range: 0,
          run: () => {
            if (!instanceAt(viewer)) return;
            kick(viewer);
            shard.emit('exited', { ...engine.describe(viewer) });
          },
        },
      ];
    }

    function travelForbidden(how: string, spot: Spot): string | undefined {
      if (!inUse(spot)) return undefined;
      if (how === 'teleportFrom' || how === 'teleportTo') return undefined;
      if (how === 'recallTo' || how === 'gateTo') return 'You are not allowed to travel there.';
      return 'Thy spell doth not appear to work...';
    }
    function inUse(spot: Spot & { map?: number }): boolean {
      const inst = instanceAt({ map: spot.map ?? 0, x: spot.x, y: spot.y });
      return inst !== undefined && encounters.has(inst.index);
    }

    // Whoever comes into the game in an instance that is not theirs is put out.
    onLogin((who) => {
      if (who.isStaff) return;
      const inst = instanceAt(who);
      if (!inst) return;
      const enc = encounters.get(inst.index);
      if (enc && (enc.participants.includes(who.serial) || enc.leader === who.serial)) return;
      after(1, () => {
        if (!who.gone && instanceAt(who) === inst) kick(who);
      });
    });

    // ---- raising it -------------------------------------------------------------------------------------

    const built = (): { ball?: number; fittings: number[] } =>
      store.get('built') ?? { fittings: [] };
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
      if (b.ball !== undefined && exists(b.ball)) return 0;
      const ball = place('enchanting crystal ball', at(BALL));
      const fittings = [
        ...DOORS.map(([x, y, z, graphic]) => place(graphic, at([x, y, z]), DOOR_HUE)),
        ...ANKH.map((p, i) => place(ANKH_GRAPHICS[i]!, at(p))),
        ...INSTANCES.filter((one) => one.roof).map((one) =>
          place(ROOF_PIECE, at([one.centre[0], one.centre[1], one.centre[2] + 29])),
        ),
      ]
        .filter((one): one is Thing => one !== undefined)
        .map((one) => one.serial);
      store.set('built', { ...(ball ? { ball: ball.serial } : {}), fittings });
      return (ball ? 1 : 0) + fittings.length;
    }
    function remove(): number {
      for (const enc of [...encounters.values()]) end(enc, 'removed');
      queue = [];
      let taken = 0;
      const b = built();
      for (const serial of [...(b.ball !== undefined ? [b.ball] : []), ...b.fittings]) {
        const thing = shard.thing(serial);
        if (thing) [taken] = [taken + 1, thing.remove()];
      }
      for (const room of Object.values(rooms()))
        for (const serial of room.pieces) {
          const thing = shard.thing(serial);
          if (thing) [taken] = [taken + 1, thing.remove()];
        }
      store.delete('built');
      store.delete('rooms');
      return taken;
    }

    function reset(index: number): boolean {
      const inst = INSTANCES[index - 1];
      if (!inst) return false;
      const enc = encounters.get(inst.index);
      if (enc) end(enc, 'reset');
      else sweep(inst);
      return true;
    }

    function detail(enc: Encounter): string {
      switch (enc.type) {
        case 'bar':
          return enc.wave >= 4
            ? 'Shanty'
            : `wave ${enc.wave + 1} of 4, ${enc.pirates.filter((s) => alive(s)).length} pirates`;
        case 'orchard':
          return `${enc.trees.length} trees standing`;
        case 'armory':
          return `${enc.suits.length} cursed suits standing`;
        case 'fountain':
          return `${enc.spigots.filter((s) => s.running).length} of 4 spigots running, ${enc.elementals.filter((s) => alive(s)).length} elementals`;
        case 'belfry': {
          const dragon = alive(enc.dragon);
          return dragon ? `the dragon at ${dragon.hits} of ${dragon.hitsMax}` : 'the dragon fallen';
        }
        case 'roof': {
          const boss = alive(enc.boss);
          return boss
            ? `${boss.name} at ${boss.hits} of ${boss.hitsMax}, ${enc.order.length} to come`
            : `${enc.order.length} lieutenants to come`;
        }
      }
    }

    function status(): ShadowguardStatus {
      const b = built();
      const r = rooms();
      return {
        open: open(),
        raised: b.ball !== undefined && exists(b.ball) !== undefined,
        queue: queue.map((one) => ({
          leader: shard.nameOf(one.leader) ?? String(one.leader),
          type: one.type,
          party: one.party.length,
          held: one.held ? one.held.instance + 1 : null,
        })),
        instances: INSTANCES.map((inst) => {
          const enc = encounters.get(inst.index);
          return {
            index: inst.index + 1,
            roof: inst.roof,
            room: r[inst.index]?.type ?? null,
            encounter: enc
              ? {
                  type: enc.type,
                  phase: enc.phase,
                  leader: shard.nameOf(enc.leader) ?? String(enc.leader),
                  participants: enc.participants.length,
                  inside: playersIn(inst).length,
                  secondsLeft: enc.left >= 0 ? enc.left : null,
                  detail: detail(enc),
                }
              : null,
          };
        }),
        ...counts(),
      };
    }

    function setProgress(who: Being, towers: readonly EncounterType[]): void {
      const kept = towers.filter((one) => TOWERS.includes(one));
      who.save('shadowguard', kept.length > 0 ? [...new Set(kept)] : undefined);
    }

    command('shadowguard', {
      access: 'admin',
      usage: 'shadowguard [status | remove | reset <1-17> | complete <name> | clear <name>]',
      help: "raises Shadowguard on Ter Mur (the lobby's crystal ball, doors and ankh, and the rooftops' centrepieces); with remove takes it away; with status says how each instance stands; with reset ends an instance's encounter, everyone put out; with complete gives a player the five towers, with clear takes them away",
      run(by: Being, args) {
        if (args[0] === 'remove') return by.tell(`Took away ${remove()} of Shadowguard's things.`);
        if (args[0] === 'status') {
          const s = status();
          by.tell(
            `Shadowguard is ${s.raised ? 'raised' : 'not raised'}; ${s.queue.length} parties queued; ${s.bested} encounters bested, ${s.expired} failed, ${s.artifacts} artifacts given.`,
          );
          for (const one of s.instances)
            if (one.encounter)
              by.tell(
                `${one.index}: ${one.encounter.type}, ${one.encounter.phase}, led by ${one.encounter.leader}, ${one.encounter.inside} inside; ${one.encounter.detail}.`,
              );
          return;
        }
        if (args[0] === 'reset')
          return by.tell(reset(Number(args[1] ?? 0)) ? 'Ended it.' : 'There is no such instance.');
        if (args[0] === 'complete' || args[0] === 'clear') {
          const who = shard.find(args.slice(1).join(' '));
          if (!who) return by.tell('Nobody of that name is in the game.');
          setProgress(who, args[0] === 'complete' ? TOWERS : []);
          return by.tell(
            args[0] === 'complete'
              ? `${who.name} has bested the five towers.`
              : `${who.name} has bested none of the towers.`,
          );
        }
        if (!open())
          return by.tell(
            'Shadowguard comes with Time of Legends, on Ter Mur, which this world lacks.',
          );
        const made = generate();
        by.tell(
          made > 0 ? `Raised ${made} of Shadowguard's things.` : 'Shadowguard is raised already.',
        );
      },
    });

    // The scripts read again (or the shard started again) ended what was being fought: what it left is cleared away.
    after(0, () => {
      const busy = store.get<number[]>('busy') ?? [];
      for (const index of busy) {
        const inst = INSTANCES[index];
        if (!inst || encounters.has(index)) continue;
        for (const serial of store.get<number[]>(`laid:${index}`) ?? [])
          shard.thing(serial)?.remove();
        store.delete(`laid:${index}`);
        sweep(inst);
      }
      store.set('busy', [...encounters.keys()]);
    });

    provide('shadowguard', {
      generate,
      remove,
      status,
      reset,
      progressOf,
      setProgress,
      summonFor,
      isLast,
      died,
      inUse,
      // What the items, the creatures and the other systems ask.
      useBall,
      useBottle,
      useTree,
      useApple,
      readBook,
      usePhylactery,
      useSpigot,
      ringBell,
      useWing,
      chop,
      canalDropped,
      lifespanTooltip,
      anonStruck,
      anonThinks,
      menu,
      travelForbidden,
      choose,
    } satisfies Shadowguard & Record<string, unknown>);
  },
  {
    about:
      "Time of Legends' Shadowguard: the lobby's crystal ball on Ter Mur, the queue and parties, the five towers (the Bar, the Orchard, the Armory, the Fountain and the Belfry) in thirteen instances and the Roof in four, each with its own way to be bested and its time limit; Minax and her four lieutenants, the reward title and the artifacts.",
    since: 'tol',
  },
);
