import {
  system,
  type Being,
  type Creature,
  type EraKey,
  type Spot,
  type Thing,
} from '@uojs/server/scripting';
import { sayCliloc } from '../people/_people.ts';
import { fillTreasure, lockTreasure, TREASURE_LEVELS } from './_treasure-chests.ts';
import type { Escorts } from '../quests/escorts.ts';
import type { Locks } from '../items/locks.ts';

/**
 * The camps of the wilds. Those with a prisoner to rescue (brigand, orc,
 * lizardman and rat camps, and from Mondain's Legacy the elf brigands'):
 *
 * - Each is a fire pit with a campfire and a cauldron, or a rabbit or a
 *   chicken on a spit; an orc, lizardman or rat camp has a gruesome
 *   standard. Two chests: a first-level one, unlocked, at one side, and a
 *   third-level one, locked, at the other, both trapped with magic, and
 *   filled as treasure of the first and third levels is
 *   (game/world/_treasure-chests.ts).
 * - Its keepers: four brigands (or elf brigands); three orcs and an orc
 *   captain; four lizardmen; or four ratmen.
 * - A prisoner in chains beside the fire: a noble or a seeker of adventure,
 *   who cries out for help when a player comes within ten tiles, and is freed
 *   by whoever takes them as an escort ("I will take thee",
 *   game/quests/escorts.ts), bringing them Compassion twice what an escort does.
 * - Once both chests are emptied, or the prisoner freed or gone, the camp is
 *   gone five minutes later: its fire, chests and keepers, but not a freed
 *   prisoner on the road. A camp whose prisoner could not be made stands
 *   until its chests are emptied.
 *
 * And the peaceful ones, of Ilshenar's wilds: a mage's, a healer's and a
 * banker's camp, each a tent with a pair of gates, its trade's sign and two
 * of its trade, which stands half an hour and is gone.
 *
 * Camps are raised where the spawn files have them (the world's spawns,
 * game/creatures/world-spawns.ts), and raised again a while after one is gone,
 * as the spawn point waits; or by staff where they stand, with [camp.
 *
 * A camp is kept over a restart as it stood: its things, and its creatures
 * (its keepers, its prisoner in chains, its tradesmen), who are saved as every
 * creature is; those of them killed are not made again. When a camp
 * goes is kept by the world's clock.
 *
 * Offered as "camps".
 */

type CampKind =
  | 'brigandcamp'
  | 'elfbrigandcamp'
  | 'orccamp'
  | 'lizardmencamp'
  | 'ratcamp'
  | 'magecamp'
  | 'healercamp'
  | 'bankercamp';
/** A camp with a prisoner: its keepers, its standard, and how far south of its middle its fire is. */
interface PrisonerCamp {
  keepers: readonly string[];
  standard?: readonly [graphic: number, x: number, y: number];
  pit: number;
  name: string;
  since?: EraKey;
}
/** A peaceful camp: its tent (a multi of the client's, laid piece by piece), its sign, and who keeps it. */
interface TentCamp {
  tent: number;
  sign: number;
  people: string;
  name: string;
  since?: EraKey;
}
const KINDS: Readonly<Record<CampKind, PrisonerCamp | TentCamp>> = {
  brigandcamp: {
    keepers: ['brigand', 'brigand', 'brigand', 'brigand'],
    pit: 7,
    name: 'a brigand camp',
  },
  elfbrigandcamp: {
    keepers: ['elfbrigand', 'elfbrigand', 'elfbrigand', 'elfbrigand'],
    pit: 7,
    name: 'an elf brigand camp',
    since: 'ml',
  },
  orccamp: {
    keepers: ['orc', 'orc', 'orc', 'orccaptain'],
    standard: [0x0428, -5, -4],
    pit: 7,
    name: 'an orc camp',
  },
  lizardmencamp: {
    keepers: ['lizardman', 'lizardman', 'lizardman', 'lizardman'],
    standard: [0x041f, 4, 4],
    pit: 7,
    name: 'a lizardman camp',
  },
  ratcamp: {
    keepers: ['ratman', 'ratman', 'ratman', 'ratman'],
    standard: [0x041f, 5, 5],
    pit: 6,
    name: 'a ratman camp',
  },
  magecamp: { tent: 0x1f5, sign: 0x0bae, people: 'mage', name: "a mage's camp" },
  healercamp: { tent: 0x1f4, sign: 0x0bac, people: 'healer', name: "a healer's camp" },
  bankercamp: { tent: 0x1f6, sign: 0x0c0c, people: 'banker', name: "a banker's camp" },
};
const isTent = (spec: PrisonerCamp | TentCamp): spec is TentCamp => 'tent' in spec;
/** How long a camp with a prisoner stands once it is spent, and a peaceful one from when it is raised. */
const DECAY_SECONDS = 5 * 60;
const TENT_SECONDS = 30 * 60;
const EVENT_RANGE = 10;
/** A tent's pair of gates, shut: the west one and the east one. */
const GATES = [0x0839, 0x083b] as const;
const PRISONERS = ['noble', 'seekerofadventure'] as const;
/** How far from its camp one of its creatures is still known for its own, where the camp's start of the shard was not kept. */
const OWN_RANGE = 30;

/** A camp as it is kept. */
interface Camp {
  kind: CampKind;
  map: number;
  x: number;
  y: number;
  z: number;
  items: number[];
  chests: number[];
  keepers: number[];
  prisoner?: number;
  /** The start of the shard its creatures were made in: for a camp manned before creatures were saved, whose serials were handed out again at a restart. */
  run?: number;
  /** Manned since creatures are saved: its creatures are those its serials name, whatever start of the shard it is. */
  saved?: true;
  /** When it goes, by the world's clock in seconds since 1970, once it has begun to. */
  decayAt?: number;
  /** The spawn point it was raised for, if one. */
  point?: string;
}

/** A spawn point that keeps a camp, and when it may raise the next. */
interface Kept {
  kind: CampKind;
  map: number;
  x: number;
  y: number;
  z: number;
  range: number;
  minDelay: number;
  maxDelay: number;
  camp?: string;
  /** When it may raise the next, by the world's clock in seconds since 1970. */
  next: number;
}

export interface Camps {
  /** The kinds of camp there are, as the spawn files name them. */
  kinds(): string[];
  /** Raises a camp of a kind at a spot. Its number, or nothing for no such kind. */
  raise(kind: string, at: Required<Spot>): string | undefined;
  /** Takes a camp away, with all that is in it but a freed prisoner. */
  remove(id: string): boolean;
  /** Keeps a camp at a spawn point, raising another a while after each is gone. False if the point keeps no camp. */
  keep(point: {
    id: string;
    map: number;
    x: number;
    y: number;
    z: number;
    range: number;
    minDelay: number;
    maxDelay: number;
    entries: readonly { kind: string }[];
  }): boolean;
  /** Takes away every camp kept at a spawn point. How many points kept one. */
  clear(): number;
  /** The camps standing: each with its kind, where it is, whether its prisoner is still in chains, and whether it is going. */
  status(): {
    id: string;
    kind: string;
    map: number;
    x: number;
    y: number;
    prisoner: boolean;
    decaying: boolean;
  }[];
}

const between = (min: number, max: number): number =>
  min + Math.floor(Math.random() * (max - min + 1));
const pick = <T>(from: readonly T[]): T => from[Math.floor(Math.random() * from.length)] as T;

export default system(
  'camps',
  ({ engine, shard, store, use, provide, every, after, command, onArrive, onLogout }) => {
    const camps = (): Record<string, Camp> => store.get<Record<string, Camp>>('camps') ?? {};
    const points = (): Record<string, Kept> => store.get<Record<string, Kept>>('points') ?? {};
    const setCamps = (all: Record<string, Camp>): void => store.set('camps', all);
    const isKind = (kind: string): kind is CampKind => kind in KINDS;
    const ofEra = (kind: CampKind): boolean => {
      const since = KINDS[kind].since;
      return since === undefined || engine.era.atLeast(since);
    };
    /** The kinds of creature a camp keeps: its keepers or its tradesmen. */
    const keeperKinds = (camp: Camp): readonly string[] => {
      const spec = KINDS[camp.kind];
      return isTent(spec) ? [spec.people] : spec.keepers;
    };
    /**
     * One of a camp's creatures, by the serial kept, if it is of the kind it
     * should be. A camp manned before creatures were saved knows its own only
     * if they were made in this start of the shard, or, kept before the start
     * was written down, by their standing near it.
     */
    function own(
      camp: Camp,
      serial: number | undefined,
      kinds: readonly string[],
    ): Creature | undefined {
      if (camp.saved) return shard.creature(serial, kinds);
      if (camp.run !== undefined && camp.run !== engine.run) return undefined;
      const one = shard.creature(serial, kinds);
      if (!one || camp.run !== undefined) return one;
      return one.map === camp.map &&
        Math.max(Math.abs(one.x - camp.x), Math.abs(one.y - camp.y)) <= OWN_RANGE
        ? one
        : undefined;
    }
    /** Players within reach of each camp, so that a prisoner cries out only when one comes. */
    const near = new Map<string, Set<number>>();

    const surface = (at: Required<Spot>, dx: number, dy: number): Required<Spot> => ({
      map: at.map,
      x: at.x + dx,
      y: at.y + dy,
      z: engine.standableZ({ map: at.map, x: at.x + dx, y: at.y + dy }) ?? at.z,
    });

    /** Lays a piece of the camp, which nobody can take and which does not decay. */
    function place(
      graphic: number,
      at: Required<Spot>,
      dx: number,
      dy: number,
      dz = 0,
    ): Thing | undefined {
      const spot = surface(at, dx, dy);
      const made = shard.create(graphic, { ...spot, z: spot.z + dz });
      made?.setFixed(true);
      return made;
    }

    /** A camp's creatures: its keepers and its prisoner in chains, or its two tradesmen. */
    function man(camp: Camp): void {
      const spec = KINDS[camp.kind];
      const at = { map: camp.map, x: camp.x, y: camp.y, z: camp.z };
      camp.keepers = [];
      delete camp.prisoner;
      camp.run = engine.run;
      camp.saved = true;
      if (isTent(spec)) {
        // One within the gates, on the tent's floor, and one behind it; each keeps near where they stand, facing south.
        for (const [dx, dy, dz] of [
          [-4, 3, 7],
          [4, -2, 0],
        ] as const) {
          const made = engine.makeCreature(
            spec.people,
            { map: at.map, x: at.x + dx, y: at.y + dy, z: at.z + dz },
            6,
          );
          if (!made) continue;
          made.face(4);
          camp.keepers.push(made.serial);
        }
        return;
      }
      for (const keeper of spec.keepers) {
        const made = engine.makeCreature(keeper, surface(at, between(-7, 7), between(-7, 7)), 6);
        if (made) {
          made.setHome(at, 6);
          camp.keepers.push(made.serial);
        }
      }
      const prisoner = engine.makeCreature(
        pick(PRISONERS),
        surface(at, between(-2, 2), between(-2, 2)),
        0,
      );
      if (prisoner) {
        use<Escorts>('escorts')?.imprison(prisoner);
        camp.prisoner = prisoner.serial;
      }
    }

    function raise(kind: string, at: Required<Spot>, point?: string): string | undefined {
      const key = kind.toLowerCase().replaceAll(' ', '');
      if (!isKind(key) || !ofEra(key)) return undefined;
      const spec = KINDS[key];
      const camp: Camp = {
        kind: key,
        map: at.map,
        x: at.x,
        y: at.y,
        z: at.z,
        items: [],
        chests: [],
        keepers: [],
        ...(point ? { point } : {}),
      };
      const keep = (thing: Thing | undefined): void =>
        void (thing && camp.items.push(thing.serial));
      const id = `${at.map}:${at.x}:${at.y}:${Math.floor(engine.wallClock() * 1000)}`;
      const raised = (): string => {
        setCamps({ ...camps(), [id]: camp });
        engine.announce('camp.raised', { id, kind: key, map: at.map, x: at.x, y: at.y });
        return id;
      };
      if (isTent(spec)) {
        // Each piece at just its height from the camp's own: its roof is not to lie on the ground.
        const lay = (graphic: number, dx: number, dy: number, dz: number): void => {
          const spot = { map: at.map, x: at.x + dx, y: at.y + dy, z: at.z + dz };
          const made = shard.create(graphic, spot);
          made?.place(spot);
          made?.setFixed(true);
          keep(made);
        };
        for (const piece of engine.multiPieces(spec.tent)?.pieces ?? [])
          lay(piece.graphic, piece.x, piece.y, piece.z);
        lay(GATES[0], -4, 4, 7);
        lay(GATES[1], -3, 4, 7);
        lay(spec.sign, -5, 5, -4);
        man(camp);
        // It stands half an hour from now, whatever is done at it.
        camp.decayAt = engine.wallClock() + TENT_SECONDS;
        return raised();
      }
      keep(place(0x10ee, at, 0, 0));
      keep(place(0x0fac, at, 0, spec.pit));
      const fire = Math.floor(Math.random() * 3);
      if (fire === 0) {
        keep(place(0x0de3, at, 0, spec.pit));
        keep(place(0x0974, at, 0, spec.pit, 1));
      } else keep(place(fire === 1 ? 0x1e95 : 0x1e94, at, 0, spec.pit, 1));
      if (spec.standard) keep(place(spec.standard[0], at, spec.standard[1], spec.standard[2]));
      // The two chests, trapped with magic: the first unlocked, the third locked fast.
      const locks = use<Locks>('locks');
      const first = place(pick(TREASURE_LEVELS.treasurelevel1.graphics), at, 2, 2);
      const third = place(pick(TREASURE_LEVELS.treasurelevel3.graphics), at, -2, -2);
      if (first) {
        fillTreasure(engine, first, 'treasurelevel1');
        if (locks) lockTreasure(locks, first, 'treasurelevel1', false);
        camp.chests.push(first.serial);
      }
      if (third) {
        fillTreasure(engine, third, 'treasurelevel3');
        if (locks) lockTreasure(locks, third, 'treasurelevel3');
        camp.chests.push(third.serial);
      }
      man(camp);
      return raised();
    }

    function remove(id: string): boolean {
      const all = { ...camps() };
      const camp = all[id];
      if (!camp) return false;
      for (const serial of [...camp.items, ...camp.chests]) shard.thing(serial)?.remove();
      for (const serial of camp.keepers) {
        const one = own(camp, serial, keeperKinds(camp));
        if (one) engine.remove(one);
      }
      // A prisoner still in chains goes with the camp; one freed is on the road with whoever freed them.
      const prisoner = own(camp, camp.prisoner, PRISONERS);
      if (prisoner && prisoner.data['cantWalk'] === true) engine.remove(prisoner);
      delete all[id];
      setCamps(all);
      near.delete(id);
      return true;
    }

    /** Whether a camp has had what it was there for: its chests emptied, or the prisoner it had freed or gone. */
    function spent(camp: Camp): boolean {
      const empty = camp.chests.every((serial) => {
        const chest = shard.thing(serial);
        return !chest?.exists || chest.contents().length === 0;
      });
      if (empty || camp.prisoner === undefined) return empty;
      const prisoner = own(camp, camp.prisoner, PRISONERS);
      return !prisoner || prisoner.dead || prisoner.data['cantWalk'] !== true;
    }

    // Every five seconds: a spent camp begins to go, and goes; a spawn point without its camp raises another in time.
    every(5, () => {
      const now = engine.wallClock();
      const all = { ...camps() };
      const gone: string[] = [];
      let changed = false;
      for (const [id, camp] of Object.entries(all)) {
        if (camp.decayAt === undefined && spent(camp)) {
          camp.decayAt = now + DECAY_SECONDS;
          changed = true;
        } else if (camp.decayAt !== undefined && now >= camp.decayAt) gone.push(id);
      }
      if (changed) setCamps(all);
      for (const id of gone) remove(id);
      tendPoints(now);
    });

    function tendPoints(now: number): void {
      const kept = { ...points() };
      let changed = false;
      const standing = camps();
      for (const [id, point] of Object.entries(kept)) {
        if (point.camp && standing[point.camp]) continue;
        if (point.camp) {
          // Gone: the next after the point's wait.
          delete point.camp;
          point.next =
            now + point.minDelay + Math.random() * Math.max(0, point.maxDelay - point.minDelay);
          changed = true;
          continue;
        }
        if (now < point.next) continue;
        const made = raise(point.kind, { map: point.map, x: point.x, y: point.y, z: point.z }, id);
        if (made) {
          point.camp = made;
          changed = true;
        }
      }
      if (changed) store.set('points', kept);
    }

    function keep(point: Parameters<Camps['keep']>[0]): boolean {
      const entry = point.entries.find((one) => {
        const kind = one.kind.toLowerCase().replaceAll(' ', '');
        return isKind(kind) && ofEra(kind);
      });
      if (!entry || points()[point.id]) return false;
      const kind = entry.kind.toLowerCase().replaceAll(' ', '') as CampKind;
      store.set('points', {
        ...points(),
        [point.id]: {
          kind,
          map: point.map,
          x: point.x,
          y: point.y,
          z: point.z,
          range: point.range,
          minDelay: point.minDelay,
          maxDelay: point.maxDelay,
          next: 0,
        } satisfies Kept,
      });
      return true;
    }

    function clear(): number {
      const kept = points();
      for (const [id, camp] of Object.entries(camps())) if (camp.point) remove(id);
      store.set('points', {});
      return Object.keys(kept).length;
    }

    const status = (): ReturnType<Camps['status']> =>
      Object.entries(camps()).map(([id, camp]) => {
        const prisoner = own(camp, camp.prisoner, PRISONERS);
        return {
          id,
          kind: camp.kind,
          map: camp.map,
          x: camp.x,
          y: camp.y,
          prisoner: prisoner?.data['cantWalk'] === true,
          decaying: camp.decayAt !== undefined,
        };
      });

    // A prisoner cries out when a player comes within reach of the camp.
    onArrive((who) => {
      if (!who.isPlayer || who.dead || who.isStaff) return;
      for (const [id, camp] of Object.entries(camps())) {
        if (camp.map !== who.map) continue;
        const inside = Math.max(Math.abs(who.x - camp.x), Math.abs(who.y - camp.y)) <= EVENT_RANGE;
        let set = near.get(id);
        if (!set) near.set(id, (set = new Set()));
        if (!inside) {
          set.delete(who.serial);
          continue;
        }
        if (set.has(who.serial)) continue;
        set.add(who.serial);
        const prisoner = own(camp, camp.prisoner, PRISONERS);
        if (prisoner && !prisoner.dead && prisoner.data['cantWalk'] === true)
          sayCliloc(prisoner, between(502261, 502268)); // HELP! ... Quickly, I beg thee! Unlock my chains!
      }
    });
    onLogout((who) => {
      for (const set of near.values()) set.delete(who.serial);
    });

    // When the server starts: a camp's creatures are saved, and it stands as it stood. One manned before
    // creatures were saved, whose creatures were of another start of the shard, has none of them: if it had
    // begun to go it is taken away, else it is manned again. Once every system has started: the escorts, who
    // chain a prisoner, may start after this.
    after(0, () => {
      const all = { ...camps() };
      let changed = false;
      for (const [id, camp] of Object.entries(all)) {
        if (camp.saved || !isKind(camp.kind)) continue;
        // Manned in this start (the scripts were only read again), or kept before the start was written down
        // and its creatures still about it: they are its own, and are saved from now on.
        if (
          camp.run === engine.run ||
          (camp.run === undefined &&
            (camp.keepers.some((serial) => own(camp, serial, keeperKinds(camp)) !== undefined) ||
              own(camp, camp.prisoner, PRISONERS) !== undefined))
        ) {
          camp.run = engine.run;
          camp.saved = true;
          changed = true;
          continue;
        }
        const tent = isTent(KINDS[camp.kind]);
        if (camp.decayAt !== undefined && !tent) {
          for (const serial of [...camp.items, ...camp.chests]) shard.thing(serial)?.remove();
          delete all[id];
        } else man(camp);
        changed = true;
      }
      if (changed) setCamps(all);
    });

    command('camp', {
      access: 'gm',
      usage: 'camp <brigand|elfbrigand|orc|lizardmen|rat|mage|healer|banker> | camp remove',
      help: "raises a brigand, elf brigand, orc, lizardman or rat camp where you stand, with a prisoner to rescue, or a mage's, healer's or banker's camp; with remove, takes away the nearest camp",
      run(by: Being, args) {
        const word = (args[0] ?? '').toLowerCase();
        if (word === 'remove') {
          const nearest = Object.entries(camps())
            .filter(([, camp]) => camp.map === by.map)
            .sort(
              ([, a], [, b]) =>
                Math.hypot(a.x - by.x, a.y - by.y) - Math.hypot(b.x - by.x, b.y - by.y),
            )[0];
          if (!nearest || Math.hypot(nearest[1].x - by.x, nearest[1].y - by.y) > 30)
            return by.tell('There is no camp within thirty tiles.');
          remove(nearest[0]);
          return by.tell('The camp is taken away.');
        }
        const kind = `${word === 'lizardman' ? 'lizardmen' : word}camp`;
        if (!isKind(kind))
          return by.tell(
            'Usage: [camp <brigand|elfbrigand|orc|lizardmen|rat|mage|healer|banker>, or [camp remove',
          );
        const made = raise(kind, { map: by.map, x: by.x, y: by.y, z: by.z });
        by.tell(made ? `Raised ${KINDS[kind].name} here.` : 'No camp could be raised here.');
      },
    });

    provide('camps', {
      kinds: () => Object.keys(KINDS),
      raise: (kind: string, at: Required<Spot>) => raise(kind, at),
      remove,
      keep,
      clear,
      status,
    } satisfies Camps);
  },
  "The camps of the wilds: brigand, elf brigand, orc, lizardman and rat camps, with chests and a prisoner to rescue, and the mage's, healer's and banker's camps of Ilshenar: where the spawn files place them, or by staff.",
);
