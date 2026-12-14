import { systemMessage } from '../network/outgoing/world.ts';
import type { TimerHandle } from '../world/game-loop.ts';
import type { Mobile } from '../world/mobile.ts';
import { SKILL_CAP, SKILL_NAMES } from '../world/skills.ts';
import type { NewCharacter } from '../world/world.ts';
import type { ItemRecord } from '../world/item.ts';
import type {
  Access,
  Adjustments,
  Being,
  CommandScript,
  Creature,
  CharacterMade,
  CharacterStart,
  NameParts,
  RegionScript,
  Rules,
  Shape,
  Shard,
  Spot,
  Store,
  SystemApi,
  SystemKind,
  SystemTools,
  Thing,
  Verdict,
} from './api.ts';
import { settingUpSystem, takeUndoAtReading, waitMs } from './api.ts';
import {
  cleanView,
  listApi,
  offerProblem,
  paramsOf,
  readValues,
  type ApiFault,
  type CharacterStanding,
  type CleanView,
  type ListedApi,
} from './system-api.ts';
import type { ScriptDeps, ScriptSystem } from './runtime.ts';

/**
 * Runs scripted systems: whole features written as scripts.
 *
 * A creature's or an item's script speaks for one kind of thing. A system
 * speaks for itself: it listens to what happens in the world, adds commands
 * players can type, keeps its own records between restarts, runs on timers,
 * marks out regions, and asks players things. Guilds, quests, an arena, a
 * bounty board: each is a file that sets itself up through the tools it is
 * handed, and none of them is a change to the server.
 *
 * Everything a system sets up is remembered here against that system, so
 * that reading the scripts again takes all of it down and puts it back up
 * from the new files, with nothing left running from the old ones; and so
 * that a system whose setup fails half way is taken down whole, with
 * nothing of the half it had put up left running.
 */

interface Command extends CommandScript {
  name: string;
  system: string;
  level: number;
}

interface Region extends RegionScript {
  name: string;
  system: string;
  map: number;
  /** The lowest and highest height that is in it. */
  low: number;
  high: number;
  shapes: readonly Shape[];
  /** The box around all of it: most spots are outside, and that is told at a glance. */
  box: readonly [x1: number, y1: number, x2: number, y2: number];
}

interface Adjustment {
  system: string;
  what: keyof Adjustments;
  change: (by: Being, about: unknown, value: number) => number | void;
}

const ADJUSTABLE: readonly (keyof Adjustments)[] = [
  'hitChance',
  'damage',
  'spellDamage',
  'harm',
  'heal',
  'skillGain',
  'skillGainAmount',
  'buyPrice',
  'sellPrice',
  'carry',
];

/** The box a shape fits in, as its two corners; the far one is not part of it. */
function boxOf(shape: Shape): [number, number, number, number] {
  if ('circle' in shape) {
    const [x, y, r] = shape.circle;
    return [x - r, y - r, x + r + 1, y + r + 1];
  }
  if ('polygon' in shape) {
    const xs = shape.polygon.map(([x]) => x);
    const ys = shape.polygon.map(([, y]) => y);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs) + 1, Math.max(...ys) + 1];
  }
  const [x, y, w, h] = shape;
  return [x, y, x + w, y + h];
}

/** Whether a tile is in a shape. A polygon's own corners and edges are in it. */
function inShape(shape: Shape, x: number, y: number): boolean {
  if ('circle' in shape) {
    const [cx, cy, r] = shape.circle;
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  }
  if ('polygon' in shape) {
    const points = shape.polygon;
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i] as readonly [number, number];
      const [xj, yj] = points[j] as readonly [number, number];
      // On the edge between two corners is inside.
      const cross = (x - xi) * (yj - yi) - (y - yi) * (xj - xi);
      if (
        cross === 0 &&
        x >= Math.min(xi, xj) &&
        x <= Math.max(xi, xj) &&
        y >= Math.min(yi, yj) &&
        y <= Math.max(yi, yj)
      )
        return true;
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  const [rx, ry, w, h] = shape;
  return x >= rx && y >= ry && x < rx + w && y < ry + h;
}

function checkShape(name: string, shape: Shape): void {
  const numbers =
    'circle' in shape ? shape.circle : 'polygon' in shape ? shape.polygon.flat() : shape;
  const sound = Array.isArray(numbers) && numbers.every((n) => Number.isFinite(n));
  const enough =
    'circle' in shape
      ? shape.circle.length === 3 && shape.circle[2] >= 0
      : 'polygon' in shape
        ? shape.polygon.length >= 3
        : shape.length === 4 && shape[2] > 0 && shape[3] > 0;
  if (!sound || !enough)
    throw new Error(
      `the region "${name}" has a shape that is not a rectangle [x, y, width, height], a circle or a polygon of three corners or more`,
    );
}

interface Rule {
  system: string;
  what: keyof Rules;
  rule: (...args: never[]) => Verdict;
  /** What it is called where a fault in it is told of. */
  where: string;
}

/** What is said when a rule forbids something and has no words of its own. */
const FORBIDDEN: Readonly<Record<keyof Rules, string>> = {
  harm: 'You may not harm them here.',
  help: 'You may not help them here.',
  cast: 'You may not cast that here.',
  use: 'You may not use that.',
  lift: 'You may not take that.',
  drop: 'You may not leave that here.',
  step: 'You may not go that way.',
  creatureStep: 'It may not go that way.',
  speak: 'You may not speak here.',
  skill: 'You may not use that skill here.',
  equip: 'You may not wear that.',
  trade: 'You may not trade that.',
  put: 'You may not put that there.',
  buy: 'I will not sell to thee.',
  sell: 'I will not buy from thee.',
  fly: 'You may not fly here.',
  hide: 'You cannot hide now.',
};
const covers = (region: Region, map: number, x: number, y: number, z = 0): boolean =>
  region.map === map &&
  z >= region.low &&
  z <= region.high &&
  x >= region.box[0] &&
  y >= region.box[1] &&
  x < region.box[2] &&
  y < region.box[3] &&
  region.shapes.some((shape) => inShape(shape, x, y));

interface Running {
  key: string;
  file: string;
  events: string[];
  timers: number;
  packets: number[];
  provides: string[];
  /** Its timers that are waiting, and what stops its listening to events: so that it can be taken down by itself. */
  waiting: Set<TimerHandle>;
  stops: (() => void)[];
  /** True of one whose setup threw: it was taken down again, and runs nothing. */
  failed?: boolean;
}

/** What is done no more often than this may be put off a moment by a busy server (GameLoop.after's `canWait`). */
const UPKEEP_MS = 5_000;
const LEVELS: Readonly<Record<Access, number>> = { player: 0, gm: 1, admin: 2 };
const NAME = /^[a-z][a-z0-9]{0,23}$/;

export class SystemHost {
  private running: Running[] = [];
  private readonly commands = new Map<string, Command>();
  private regions: Region[] = [];
  /** Every timer a system has running: kept so they can be called off, and let go of as each fires. */
  private timers = new Set<TimerHandle>();
  private unsubscribe: (() => void)[] = [];
  private speech: {
    system: string;
    heard: (speaker: Being, text: string, keywords: readonly number[]) => boolean | void;
  }[] = [];
  private crimes: { system: string; crime: (who: Being) => void }[] = [];
  private harms: { system: string; harm: (attacker: Being, target: Being) => void }[] = [];
  private deaths: {
    system: string;
    died: (victim: Being, killer: Being | undefined, corpse: Thing | undefined) => void;
  }[] = [];
  private hurts: {
    system: string;
    hurt: (who: Being, by: Being | undefined, amount: number) => void;
  }[] = [];
  private heals: {
    system: string;
    healed: (who: Being, by: Being | undefined, amount: number) => void;
  }[] = [];
  private arrivals: { where: string; arrived: (who: Being) => void }[] = [];
  private placements: { system: string; placed: (player: Being) => void }[] = [];
  private wardsSpent: { system: string; spent: (who: Being) => void }[] = [];
  private exercised: { system: string; used: (who: Being, skill: string) => void }[] = [];
  private splits: { system: string; split: (by: Being, taken: Thing, rest: Thing) => void }[] = [];
  private makings: { system: string; start: (made: CharacterMade) => CharacterStart | void }[] = [];
  private virtueRequests: {
    system: string;
    asked: (by: Being, beheld: Being | undefined, button: number) => void;
  }[] = [];
  private gear: { system: string; changed: (who: Being) => void }[] = [];
  private spawns: { system: string; spawned: (creature: Creature) => void }[] = [];
  private restores: { system: string; restored: (creature: Creature) => void }[] = [];
  private gifts: {
    system: string;
    given: (giver: Being, receiver: Being, thing: Thing) => boolean | void;
  }[] = [];
  private beingUses: { system: string; used: (by: Being, target: Being) => boolean | void }[] = [];
  private handlings: {
    system: string;
    handled: (by: Being, thing: Thing, how: 'lift' | 'use', from: Thing | undefined) => void;
  }[] = [];
  private stores: {
    system: string;
    stored: (by: Being, thing: Thing, container: Thing) => void;
  }[] = [];
  /** What each system offers under a name, so that what is taken down with it can be told. */
  private provided: string[] = [];
  private rules: Rule[] = [];
  /** The rules on each thing that can be forbidden, in the order they were made: a step asks only those on stepping. */
  private rulesOn = new Map<string, Rule[]>();
  private helps: { system: string; more: (by: Being) => readonly string[] | void }[] = [];
  /** What each system offers the panel and the API (`api`), by its name. */
  private apis = new Map<string, SystemApi>();
  private adjustments: Adjustment[] = [];
  private namers: {
    system: string;
    name: (who: Being, viewer: Being | undefined) => NameParts | void;
  }[] = [];
  private packets = new Map<
    number,
    { system: string; handler: (player: Being, packet: Uint8Array) => boolean | void }[]
  >();
  private packetLengths = new Map<number, number>();
  /** Which scripted regions each player in the world is standing in, by their serial: kept until they leave the world. */
  private within = new Map<number, { mobile: Mobile; regions: Set<Region> }>();

  private readonly scripts: ScriptSystem;
  private readonly deps: ScriptDeps;

  constructor(scripts: ScriptSystem, deps: ScriptDeps) {
    this.scripts = scripts;
    this.deps = deps;
  }

  /** Takes down everything the systems set up: called before they are set up afresh. */
  reset(): void {
    // What systems set up outside the server, as they asked (untilScriptsRead).
    for (const undo of takeUndoAtReading()) this.scripts.run('undoing a system at a reading', undo);
    for (const timer of this.timers) this.deps.loop.cancel(timer);
    for (const stop of this.unsubscribe) stop();
    this.timers.clear();
    this.unsubscribe = [];
    this.commands.clear();
    this.regions = [];
    this.speech = [];
    this.deaths = [];
    this.hurts = [];
    this.heals = [];
    this.arrivals = [];
    this.placements = [];
    this.wardsSpent = [];
    this.exercised = [];
    this.splits = [];
    this.makings = [];
    this.virtueRequests = [];
    this.gear = [];
    this.spawns = [];
    this.restores = [];
    this.gifts = [];
    this.beingUses = [];
    this.handlings = [];
    this.stores = [];
    for (const name of this.provided) this.deps.world.services.delete(name);
    this.provided = [];
    this.crimes = [];
    this.harms = [];
    this.rules = [];
    this.rulesOn = new Map();
    this.helps = [];
    this.apis = new Map();
    this.adjustments = [];
    this.namers = [];
    this.packets = new Map();
    this.packetLengths = new Map();
    this.running = [];
    this.within = new Map();
  }

  /**
   * Takes down what one system set up, and that alone: its setup threw, and what it had put up
   * before that would otherwise run on as half a system (a rule with no timer to lift it, a
   * command whose records were never read).
   */
  private takeDown(running: Running): void {
    const system = running.key;
    const others = <T extends { system: string }>(list: T[]): T[] =>
      list.filter((one) => one.system !== system);
    for (const timer of running.waiting) {
      this.deps.loop.cancel(timer);
      this.timers.delete(timer);
    }
    running.waiting.clear();
    for (const stop of running.stops) stop();
    this.unsubscribe = this.unsubscribe.filter((stop) => !running.stops.includes(stop));
    running.stops = [];
    for (const [name, command] of this.commands)
      if (command.system === system) this.commands.delete(name);
    this.regions = others(this.regions);
    for (const kept of this.within.values())
      for (const region of kept.regions) if (region.system === system) kept.regions.delete(region);
    this.speech = others(this.speech);
    this.crimes = others(this.crimes);
    this.harms = others(this.harms);
    this.deaths = others(this.deaths);
    this.hurts = others(this.hurts);
    this.heals = others(this.heals);
    this.arrivals = this.arrivals.filter((one) => one.where !== `system ${system}, onArrive`);
    this.placements = others(this.placements);
    this.wardsSpent = others(this.wardsSpent);
    this.exercised = others(this.exercised);
    this.splits = others(this.splits);
    this.makings = others(this.makings);
    this.virtueRequests = others(this.virtueRequests);
    this.gear = others(this.gear);
    this.spawns = others(this.spawns);
    this.restores = others(this.restores);
    this.gifts = others(this.gifts);
    this.beingUses = others(this.beingUses);
    this.handlings = others(this.handlings);
    this.stores = others(this.stores);
    this.helps = others(this.helps);
    this.apis.delete(system);
    this.adjustments = others(this.adjustments);
    this.namers = others(this.namers);
    this.rules = others(this.rules);
    for (const [what, rules] of this.rulesOn) {
      const left = others(rules);
      if (left.length > 0) this.rulesOn.set(what, left);
      else this.rulesOn.delete(what);
    }
    for (const [id, asked] of this.packets) {
      const left = others(asked);
      if (left.length > 0) this.packets.set(id, left);
      else {
        this.packets.delete(id);
        this.packetLengths.delete(id);
      }
    }
    for (const name of running.provides) this.deps.world.services.delete(name);
    this.provided = this.provided.filter((name) => !running.provides.includes(name));
    running.events = [];
    running.timers = 0;
    running.packets = [];
    running.provides = [];
    running.failed = true;
  }

  /** Sets a system up by running it with its tools. What it throws while doing so is its failure alone. */
  start(kind: SystemKind, file: string): void {
    const running: Running = {
      key: kind.key,
      file,
      events: [],
      timers: 0,
      packets: [],
      provides: [],
      waiting: new Set(),
      stops: [],
    };
    this.running.push(running);
    const setup = { done: false };
    this.scripts.run(`system ${kind.key}, starting`, () => {
      settingUpSystem(() => kind.setup(this.toolsFor(running)));
      setup.done = true;
    });
    // One whose setup threw is no system: what it had set up by then is taken down again.
    if (!setup.done) return this.takeDown(running);
    // Whoever is already in the game is already in whatever regions they stand in.
    for (const mobile of this.deps.world.mobiles.values())
      if (mobile.client) this.moved(mobile, true);
  }

  private toolsFor(running: Running): SystemTools {
    const { world, loop, npcs, log } = this.deps;
    const { scripts } = this;
    const system = running.key;
    const guarded = <A extends unknown[]>(what: string, call: (...args: A) => unknown) => {
      const where = `system ${system}, ${what}`;
      return (...args: A): unknown => scripts.run(where, () => call(...args));
    };
    const online = (serial: unknown): Mobile | undefined => {
      const mobile = typeof serial === 'number' ? world.mobiles.get(serial) : undefined;
      return mobile && !mobile.npc ? mobile : undefined;
    };

    const store: Store = {
      get: <T>(key: string) => world.scriptData.get(system)?.get(key) as T | undefined,
      set: (key, value) => world.setScriptData(system, key, value),
      delete: (key) => world.setScriptData(system, key, undefined),
      keys: () => [...(world.scriptData.get(system)?.keys() ?? [])],
    };

    const shard: Shard = {
      players: () => {
        const found: Being[] = [];
        for (const m of world.players) if (m.client) found.push(scripts.being(m));
        return found;
      },
      everyone: () => [...world.mobiles.values()].map((m) => scripts.being(m)),
      find(name) {
        const wanted = name.trim().toLowerCase();
        let found: Mobile | undefined;
        for (const m of world.players) {
          if (m.client && m.name.toLowerCase() === wanted) {
            found = m;
            break;
          }
        }
        return found ? scripts.being(found) : undefined;
      },
      being(serial) {
        const mobile = world.mobiles.get(serial);
        return mobile ? scripts.being(mobile) : undefined;
      },
      creature(serial, kind, run) {
        // Creatures are saved, and no serial is handed out twice: but one kept from a start before they were saved was.
        if (run !== undefined && run !== scripts.engine.run && run < world.creaturesSavedSince)
          return undefined;
        const mobile = typeof serial === 'number' ? world.mobiles.get(serial) : undefined;
        if (!mobile?.npc) return undefined;
        if (kind !== undefined) {
          const key = (name: string): string => name.toLowerCase().replaceAll(' ', '');
          const wanted = (typeof kind === 'string' ? [kind] : kind).map(key);
          if (!wanted.includes(key(mobile.npc.kind))) return undefined;
        }
        return scripts.being(mobile);
      },
      thing(serial) {
        const item = world.items.get(serial);
        return item ? scripts.thing(item) : undefined;
      },
      at: (spot) =>
        world.mobilesInRange(spot.map ?? 0, spot.x, spot.y, 0).map((m) => scripts.being(m)),
      thingsAt: (spot) =>
        world.items.at(spot.map ?? 0, spot.x, spot.y).map((item) => scripts.thing(item)),
      nameOf: (serial) => world.mobiles.get(serial)?.name ?? world.characters.get(serial)?.name,
      broadcast(text, hue) {
        const packet = systemMessage(text, hue);
        for (const mobile of world.mobiles.values()) mobile.client?.send(packet);
      },
      spawn(kind, at, options = {}) {
        const z = world.standableZ(at.map ?? 0, at.x, at.y);
        const made =
          z === undefined
            ? undefined
            : npcs.spawn(
                kind.toLowerCase().replaceAll(' ', ''),
                { map: at.map ?? 0, x: at.x, y: at.y, z },
                undefined,
                undefined,
                options,
              );
        return made ? scripts.being(made) : undefined;
      },
      create(what, at, amount = 1, options = {}) {
        const map = at.map ?? 0;
        // On the ground: put down at the height said, on whatever is there to rest on at it or just below (a floor, the
        // paving under an arch, a table or crate under it: no room above is asked for); on the lowest place to stand
        // where nothing is, and at the height said only where the map has nothing at all.
        // (With no map known at all, the height said.)
        const resting = at.z !== undefined ? world.restingZ(map, at.x, at.y, at.z) : null;
        const said = resting === undefined ? at.z : (resting ?? undefined);
        const z = said ?? world.standableZ(map, at.x, at.y) ?? at.z ?? 0;
        const made = scripts.createItem(
          what,
          { kind: 'world', map, x: at.x, y: at.y, z },
          amount,
          options.passing === true,
        );
        return made ? scripts.thing(made) : undefined;
      },
      emit: (type, data = {}) =>
        world.events.emit(type.startsWith(`${system}.`) ? type : `${system}.${type}`, data),
      log: (text) => log.info(`system ${system}: ${text}`),
      warn: (text) => log.warn(`system ${system}: ${text}`),
    };

    const on: SystemTools['on'] = (type, handler) => {
      running.events.push(type);
      const call = guarded(`on ${type}`, handler);
      const stop = world.events.subscribe((event) => void call(event.data, event.type), [type]);
      this.unsubscribe.push(stop);
      running.stops.push(stop);
    };
    /** A timer of this system's that is waiting, and one that has fired or been called off. */
    const waits = (timer: TimerHandle): void => {
      this.timers.add(timer);
      running.waiting.add(timer);
    };
    const waited = (timer: TimerHandle): void => {
      this.timers.delete(timer);
      running.waiting.delete(timer);
    };

    return {
      engine: scripts.engine,
      shard,
      store,
      on,
      onLogin(handler) {
        on('player.enter', (data) => {
          const mobile = online(data['serial']);
          if (mobile) handler(scripts.being(mobile));
        });
      },
      onLogout: (handler) =>
        on('player.leave', (data) =>
          handler({ serial: Number(data['serial']), name: String(data['name'] ?? '') }),
        ),
      onDeath: (handler) => void this.deaths.push({ system, died: handler }),
      settings: (specs) => scripts.offerSettings('system', system, specs),
      onSpeech: (handler) => void this.speech.push({ system, heard: handler }),
      onGive: (handler) => void this.gifts.push({ system, given: handler }),
      onHandle: (handler) => void this.handlings.push({ system, handled: handler }),
      onStore: (handler) => void this.stores.push({ system, stored: handler }),
      onUseBeing: (handler) => void this.beingUses.push({ system, used: handler }),
      onHurt: (handler) => void this.hurts.push({ system, hurt: handler }),
      onHeal: (handler) => void this.heals.push({ system, healed: handler }),
      onWardSpent: (handler) => void this.wardsSpent.push({ system, spent: handler }),
      onSkillExercised: (handler) => void this.exercised.push({ system, used: handler }),
      onSplit: (handler) => void this.splits.push({ system, split: handler }),
      onNewCharacter: (handler) => void this.makings.push({ system, start: handler }),
      onVirtueRequest: (handler) => void this.virtueRequests.push({ system, asked: handler }),
      onGearChange: (handler) => void this.gear.push({ system, changed: handler }),
      onSpawn: (handler) => void this.spawns.push({ system, spawned: handler }),
      onCreatureRestored: (handler) => void this.restores.push({ system, restored: handler }),
      provide: (name, api) => {
        // Each thing asked of it is the system's own doing, and so is its going wrong.
        const guardedApi: Record<string, unknown> = {};
        for (const key of Object.keys(api)) {
          const descriptor = Object.getOwnPropertyDescriptor(api, key);
          const value = descriptor && 'value' in descriptor ? descriptor.value : undefined;
          if (typeof value === 'function') {
            const where = `system ${system}, asked to ${key}`;
            guardedApi[key] = (...args: never[]) =>
              scripts.run(where, () => (value as (...a: never[]) => unknown).apply(api, args));
          }
          // Anything else (a number, or a getter such as pets' `hands`) is read from the system's own each time.
          else
            Object.defineProperty(guardedApi, key, {
              enumerable: true,
              get: () => (api as Record<string, unknown>)[key],
            });
        }
        world.services.set(name, guardedApi);
        this.provided.push(name);
        running.provides.push(name);
      },
      use: <Api extends object>(name: string) => world.services.get(name) as Api | undefined,
      onCrime: (handler) => void this.crimes.push({ system, crime: handler }),
      onHarm: (handler) => void this.harms.push({ system, harm: handler }),
      onArrive: (handler) =>
        void this.arrivals.push({ where: `system ${system}, onArrive`, arrived: handler }),
      onPlaced: (handler) => void this.placements.push({ system, placed: handler }),
      command: (name, script) => {
        const key = name.trim().toLowerCase();
        if (!NAME.test(key))
          throw new Error(
            `"${name}" will not do as a command: one word of letters and digits, starting with a letter`,
          );
        if (key === 'help') throw new Error(`the command "${key}" is the server's own`);
        const earlier = this.commands.get(key);
        if (earlier)
          throw new Error(`the command "${key}" already belongs to the system "${earlier.system}"`);
        this.commands.set(key, {
          ...script,
          name: key,
          system,
          level: LEVELS[script.access ?? 'player'],
        });
      },
      help: (more) => void this.helps.push({ system, more }),
      api: (offered) => {
        const problem = offerProblem(offered);
        if (problem) throw new Error(`api(): ${problem}`);
        this.apis.set(system, offered);
      },
      every: (seconds, run) => {
        const ms = waitMs(seconds, 0.05);
        const upkeep = ms >= UPKEEP_MS;
        running.timers++;
        const call = guarded('a timer', run);
        let timer: TimerHandle;
        const again = (): void => {
          waited(timer);
          call();
          // One taken down by what it just did (its setup threw after this was set going) does not go round again.
          if (!running.failed) waits((timer = loop.after(ms, again, undefined, upkeep)));
        };
        // Begun at a moment of its own, so that what every system does each minute does not fall in one tick.
        waits((timer = loop.after(ms + loop.phase(ms), again, undefined, upkeep)));
      },
      after: (seconds, run, { canWait = false } = {}) => {
        const call = guarded('a timer', run);
        const timer = loop.after(
          waitMs(seconds),
          () => {
            waited(timer);
            call();
          },
          undefined,
          canWait,
        );
        waits(timer);
        return () => {
          waited(timer);
          loop.cancel(timer);
        };
      },
      countWork: (match) => {
        const work = scripts.work;
        if (!work) return;
        const owner = `system ${system}`;
        const stop = work.claim(owner, (label) => label.startsWith(`${owner},`) || match(label));
        this.unsubscribe.push(stop);
        running.stops.push(stop);
      },
      work: () => scripts.work?.of(`system ${system}`),
      region: (name, shapes, script = {}) => {
        if (shapes.length === 0) throw new Error(`the region "${name}" covers nowhere`);
        for (const shape of shapes) checkShape(name, shape);
        const boxes = shapes.map(boxOf);
        const box = [
          Math.min(...boxes.map((b) => b[0])),
          Math.min(...boxes.map((b) => b[1])),
          Math.max(...boxes.map((b) => b[2])),
          Math.max(...boxes.map((b) => b[3])),
        ] as const;
        const [low, high] = script.heights ?? [-Infinity, Infinity];
        if (!(low <= high))
          throw new Error(`the region "${name}" has heights that are not a lowest and a highest`);
        this.regions.push({
          ...script,
          name,
          system,
          shapes,
          box,
          map: script.map ?? 0,
          low,
          high,
        });
      },
      nameAs: (handler) => void this.namers.push({ system, name: handler }),
      adjust: (what, change) => {
        if (!ADJUSTABLE.includes(what))
          throw new Error(
            `"${String(what)}" is not a number a system can adjust: ${ADJUSTABLE.join(', ')}`,
          );
        this.adjustments.push({ system, what, change: change as Adjustment['change'] });
      },
      onPacket: (id, handler, options = {}) => {
        if (!Number.isInteger(id) || id < 0 || id > 0xff)
          throw new Error(`a packet's number is from 0 to 255, not ${id}`);
        const { length } = options;
        if (length !== undefined) {
          if (!Number.isInteger(length) || length < 0 || length > 0xffff)
            throw new Error(
              `a packet's length is a whole number of bytes, or 0 for one that carries its own; not ${length}`,
            );
          this.packetLengths.set(id, length);
        }
        const asked = this.packets.get(id) ?? [];
        asked.push({ system, handler });
        this.packets.set(id, asked);
        running.packets.push(id);
      },
      forbid: (what, rule) => {
        if (!(what in FORBIDDEN))
          throw new Error(
            `"${String(what)}" is not something a rule can forbid: ${Object.keys(FORBIDDEN).join(', ')}`,
          );
        const made: Rule = {
          system,
          what,
          rule: rule as Rule['rule'],
          where: `system ${system}, the rule on ${what}`,
        };
        this.rules.push(made);
        const on = this.rulesOn.get(what);
        if (on) on.push(made);
        else this.rulesOn.set(what, [made]);
      },
    };
  }

  // ---- the moments the server tells systems about --------------------------------

  /**
   * A line of speech that begins like a command ("[", the prefix free
   * shards have long used, kept because that is what shard staff already type).
   * True if it was taken as one. Every command is a system's: the staff's
   * are among the game's own scripts. Who is staff comes from the server's
   * configuration, not from anything a client sends.
   *
   * To a player, a command that is not theirs to use is not a command at
   * all: it is something they said. Staff are told when there is no such
   * command, and what staff do with a staff command is logged and announced.
   */
  command(mobile: Mobile, speech: string): boolean {
    return this.commandOutcome(mobile, speech) !== 'not a command';
  }

  /**
   * A command run for someone by a script (`being.runCommand`), as if they had typed it: true only if it was
   * theirs to use and ran without failing, where `command` says only whether the words were taken as one.
   */
  runCommand(mobile: Mobile, speech: string): boolean {
    return this.commandOutcome(mobile, speech) === 'ran';
  }

  private commandOutcome(
    mobile: Mobile,
    speech: string,
  ): 'not a command' | 'refused' | 'failed' | 'ran' {
    if (!speech.startsWith('[') || mobile.npc) return 'not a command';
    const [name = '', ...args] = speech.slice(1).trim().split(/\s+/);
    const key = name.toLowerCase();
    const reply = (text: string): void => mobile.client?.send(systemMessage(text));
    const staff = mobile.accessLevel > 0;
    // A player's command is anyone's; a staff command, staff whose access level has it.
    const mayUse = (command: { name: string; level: number }): boolean =>
      command.level === 0 ||
      (staff &&
        (this.deps.world.staffMay?.(mobile, `command:${command.name}`) ??
          mobile.accessLevel >= command.level));
    const mine = [...this.commands.values()].filter(mayUse);

    if (key === 'help') {
      if (mine.length === 0 && !staff) return 'not a command';
      if (staff) reply('[help - lists the commands you can use');
      for (const command of mine) reply(`[${command.usage ?? command.name} - ${command.help}`);
      const being = this.scripts.being(mobile);
      for (const { system, more } of this.helps)
        for (const line of this.scripts.run(`system ${system}, adding to help`, () =>
          more(being),
        ) ?? [])
          reply(line);
      return 'ran';
    }
    const command = this.commands.get(key);
    if (!command || !mayUse(command)) {
      if (staff) reply(`Unknown command "${name}". Try [help.`);
      return staff ? 'refused' : 'not a command';
    }
    const where = `system ${command.system}, the command ${command.name}`;
    let outcome: 'failed' | 'ran' = 'ran';
    const failed = (error: unknown): void => {
      outcome = 'failed';
      this.scripts.fail(where, error);
      if (command.level > 0) reply('That command failed; see the server log.');
    };
    if (command.level > 0) {
      this.deps.log.info(
        `command from ${mobile.name} (0x${mobile.serial.toString(16)}): ${speech}`,
      );
      this.deps.world.events.emit('staff.command', {
        serial: mobile.serial,
        name: mobile.name,
        command: speech,
      });
    }
    try {
      const answer = command.run(this.scripts.being(mobile), args);
      // A command may take its time (it may ask the player something, or wait on the disk); its failure then is still its own.
      if (answer instanceof Promise) answer.catch(failed);
    } catch (error) {
      failed(error);
    }
    return outcome;
  }

  /**
   * A number the server has worked out, for the systems to change. Each that
   * adjusts it is handed what the one before made of it. One that throws, or
   * answers with something that is not a number, changes nothing.
   */
  adjusted(what: string, by: Mobile, about: unknown, value: number): number {
    if (this.adjustments.length === 0) return value;
    let who: Being | undefined;
    let subject: unknown;
    for (const adjustment of this.adjustments) {
      if (adjustment.what !== what) continue;
      who ??= this.scripts.being(by);
      subject ??=
        // A skill's name, or anything else that is not someone, goes as it is.
        what === 'skillGain' || what === 'skillGainAmount' || typeof about !== 'object' || !about
          ? about
          : this.scripts.being(about as Mobile);
      const now = value;
      const changed = this.scripts.run(`system ${adjustment.system}, adjusting ${what}`, () =>
        adjustment.change(who as Being, subject, now),
      );
      if (typeof changed === 'number' && Number.isFinite(changed)) value = changed;
    }
    return value;
  }

  /** What the systems add to someone's name, for a viewer. */
  nameParts(who: Being, viewer: Being | undefined): Required<NameParts> {
    const parts = { before: [] as string[], after: [] as string[], above: [] as string[] };
    for (const namer of this.namers) {
      const said = this.scripts.run(`system ${namer.system}, naming`, () =>
        namer.name(who, viewer),
      );
      if (!said || typeof said !== 'object') continue;
      if (said.before) parts.before.push(said.before);
      if (said.after) parts.after.push(said.after);
      if (said.above) parts.above.push(said.above);
    }
    return {
      before: parts.before.join(' '),
      after: parts.after.join(' '),
      above: parts.above.join('\n'),
    };
  }

  /** A packet has come from a player's client. True if a system took it. */
  packet(mobile: Mobile, id: number, packet: Uint8Array): boolean {
    const asked = this.packets.get(id);
    if (!asked) return false;
    const player = this.scripts.being(mobile);
    let taken = false;
    // Each is handed its own copy: what one script does to the bytes is not another's, or the server's, to find.
    for (const { system, handler } of asked)
      if (
        this.scripts.run(`system ${system}, the packet 0x${id.toString(16)}`, () =>
          handler(player, Uint8Array.from(packet)),
        ) === true
      )
        taken = true;
    return taken;
  }

  /** How long a packet is that the server does not know but a system has asked for. */
  packetLength(id: number): number | undefined {
    return this.packetLengths.get(id);
  }

  /** The commands staff may use that systems added, for the server's own list of commands. */
  /** The commands someone may use: a player's are anyone's, and a staff command needs its permission. */
  commandsFor(
    may: (permission: string) => boolean,
  ): { name: string; usage: string; help: string; level: number }[] {
    return [...this.commands.values()]
      .filter((command) => command.level === 0 || may(`command:${command.name}`))
      .map((command) => ({
        name: command.name,
        usage: command.usage ?? command.name,
        help: command.help,
        level: command.level,
      }));
  }

  /** Someone has said something aloud. */
  /** A player has double-clicked someone, themselves included: true if a system had something to do about it. */
  usedBeing(by: Mobile, target: Mobile): boolean {
    if (this.beingUses.length === 0) return false;
    const [user, used] = [this.scripts.being(by), this.scripts.being(target)];
    for (const { system, used: handle } of this.beingUses)
      if (this.scripts.run(`system ${system}, onUseBeing`, () => handle(user, used)) === true)
        return true;
    return false;
  }

  /** Something has been dropped on a creature or another player: true if a system took it. */
  given(giver: Mobile, receiver: Mobile, item: ItemRecord): boolean {
    const [by, to, thing] = [
      this.scripts.being(giver),
      this.scripts.being(receiver),
      this.scripts.thing(item),
    ];
    for (const { system, given } of this.gifts)
      if (this.scripts.run(`system ${system}, onGive`, () => given(by, to, thing)) === true)
        return true;
    return false;
  }

  /** A player has picked something up, or used something: told after it is done. */
  handled(by: Mobile, item: ItemRecord, how: 'lift' | 'use', from: ItemRecord | undefined): void {
    if (this.handlings.length === 0) return;
    const [who, thing, container] = [
      this.scripts.being(by),
      this.scripts.thing(item),
      from ? this.scripts.thing(from) : undefined,
    ];
    for (const { system, handled } of this.handlings)
      this.scripts.run(`system ${system}, onHandle`, () => handled(who, thing, how, container));
  }

  /** A player has put something into a container (or onto a pile in one): told after it is done. */
  stored(by: Mobile, item: ItemRecord, container: ItemRecord): void {
    if (this.stores.length === 0) return;
    const [who, thing, into] = [
      this.scripts.being(by),
      this.scripts.thing(item),
      this.scripts.thing(container),
    ];
    for (const { system, stored } of this.stores)
      this.scripts.run(`system ${system}, onStore`, () => stored(who, thing, into));
  }

  heard(speaker: Mobile, text: string, keywords: readonly number[] = []): void {
    if (this.speech.length === 0) return;
    const being = this.scripts.being(speaker);
    for (const { system, heard } of this.speech)
      this.scripts.run(`system ${system}, onSpeech`, () => heard(being, text, keywords));
  }

  /** Someone has done something criminal. */
  crime(mobile: Mobile): void {
    if (this.crimes.length === 0) return;
    const being = this.scripts.being(mobile);
    for (const { system, crime } of this.crimes)
      this.scripts.run(`system ${system}, onCrime`, () => crime(being));
  }

  /** Someone has done, or tried to do, another harm. */
  harm(attacker: Mobile, target: Mobile): void {
    if (this.harms.length === 0) return;
    const [by, to] = [this.scripts.being(attacker), this.scripts.being(target)];
    for (const { system, harm } of this.harms)
      this.scripts.run(`system ${system}, onHarm`, () => harm(by, to));
  }

  /** A creature has just been put into the world. */
  spawned(mobile: Mobile): void {
    if (this.spawns.length === 0) return;
    const creature = this.scripts.being(mobile);
    for (const { system, spawned } of this.spawns)
      this.scripts.run(`system ${system}, onSpawn`, () => spawned(creature));
  }

  /** A creature saved has been put back in the world, as the shard started: after its own script's onRestore. */
  creatureRestored(mobile: Mobile): void {
    if (this.restores.length === 0) return;
    const creature = this.scripts.being(mobile);
    for (const { system, restored } of this.restores)
      this.scripts.run(`system ${system}, onCreatureRestored`, () => restored(creature));
  }

  /** What someone wears has changed. */
  gearChanged(mobile: Mobile): void {
    if (this.gear.length === 0) return;
    const being = this.scripts.being(mobile);
    for (const { system, changed } of this.gear)
      this.scripts.run(`system ${system}, onGearChange`, () => changed(being));
  }

  /** Someone has asked for a virtue window, or chosen a virtue in one. */
  virtueRequest(mobile: Mobile, beheld: Mobile | undefined, button: number): void {
    const [by, whose] = [
      this.scripts.being(mobile),
      beheld ? this.scripts.being(beheld) : undefined,
    ];
    for (const { system, asked } of this.virtueRequests)
      this.scripts.run(`system ${system}, onVirtueRequest`, () => asked(by, whose, button));
  }

  /** A ward on someone has been used up. */
  wardSpent(mobile: Mobile): void {
    if (this.wardsSpent.length === 0) return;
    const being = this.scripts.being(mobile);
    for (const { system, spent } of this.wardsSpent)
      this.scripts.run(`system ${system}, onWardSpent`, () => spent(being));
  }

  /** A use of a skill has passed its roll for a gain, whether or not the skill could rise. */
  skillExercised(mobile: Mobile, skill: string): void {
    if (this.exercised.length === 0) return;
    const being = this.scripts.being(mobile);
    for (const { system, used } of this.exercised)
      this.scripts.run(`system ${system}, onSkillExercised`, () => used(being, skill));
  }

  /**
   * A character is about to be made: each system that minds may have them
   * start otherwise, and is handed what the one before made of them. What
   * makes no sense (no number, a skill there is none of, a map the shard has
   * not) is left out, and one that throws changes nothing.
   */
  newCharacter(made: NewCharacter): NewCharacter {
    let now = made;
    for (const { system, start } of this.makings) {
      const { stats, skills, at, placed: _placed, ...who } = now;
      const asked = this.scripts.run(`system ${system}, onNewCharacter`, () =>
        start({
          ...who,
          stats: { ...stats },
          skills: Object.fromEntries(
            [...skills].map(([id, tenths]) => [SKILL_NAMES[id] ?? '', tenths / 10]),
          ),
          at: { ...at },
        }),
      );
      if (!asked || typeof asked !== 'object') continue;
      const stat = (key: 'str' | 'dex' | 'int'): number => {
        const value = asked.stats?.[key];
        return typeof value === 'number' && Number.isFinite(value)
          ? Math.min(1000, Math.max(1, Math.round(value)))
          : stats[key];
      };
      const place = asked.at ? this.startingPlace(system, asked.at) : undefined;
      now = {
        ...now,
        stats: { str: stat('str'), dex: stat('dex'), int: stat('int') },
        ...(asked.skills ? { skills: this.startingSkills(system, asked.skills) } : {}),
        ...(place ? { at: place, placed: true } : {}),
      };
    }
    return now;
  }

  /** Skills as a script names them, in points, by their numbers: none past 100, which every character may learn to. */
  private startingSkills(
    system: string,
    asked: Readonly<Record<string, number | undefined>>,
  ): ReadonlyMap<number, number> {
    const skills = new Map<number, number>();
    for (const [name, points] of Object.entries(asked)) {
      if (points === undefined) continue;
      const id = SKILL_NAMES.findIndex((one) => one.toLowerCase() === name.toLowerCase());
      if (id < 0 || typeof points !== 'number' || !Number.isFinite(points))
        this.deps.log.warn(
          `system ${system}, onNewCharacter: "${name}" at ${String(points)} is no skill to start with`,
        );
      else if (points > 0) skills.set(id, Math.min(SKILL_CAP, Math.round(points * 10)));
    }
    return skills;
  }

  /** A spot a script has a character begin at: on a map open in the shard's era, at a height there is. */
  private startingPlace(system: string, asked: Spot): NewCharacter['at'] | undefined {
    const { world } = this.deps;
    const number = asked.map ?? 0;
    const map = world.maps.get(number);
    const inside =
      map !== undefined &&
      world.mapOpen(number) &&
      (asked.z === undefined || (Number.isInteger(asked.z) && asked.z >= -128 && asked.z <= 127)) &&
      Number.isInteger(asked.x) &&
      Number.isInteger(asked.y) &&
      asked.x >= 0 &&
      asked.y >= 0 &&
      asked.x < map.width &&
      asked.y < map.height;
    // At the height said, if there is room to stand there, or where one can stand.
    const { x, y } = asked;
    const z = !inside
      ? undefined
      : asked.z === undefined
        ? world.standableZ(number, x, y)
        : world.canFit(number, x, y, asked.z)
          ? asked.z
          : undefined;
    // The client is told a height in a signed byte.
    if (z === undefined || z < -128 || z > 127) {
      this.deps.log.warn(
        `system ${system}, onNewCharacter: no one can begin at ${asked.x}, ${asked.y}, ${asked.z ?? 'its own height'} on map ${number}`,
      );
      return undefined;
    }
    return { map: number, x, y, z };
  }

  /** A player has lifted part of a pile and left the rest where it was. */
  split(mobile: Mobile, taken: ItemRecord, rest: ItemRecord): void {
    if (this.splits.length === 0) return;
    const [by, lifted, left] = [
      this.scripts.being(mobile),
      this.scripts.thing(taken),
      this.scripts.thing(rest),
    ];
    for (const { system, split } of this.splits)
      this.scripts.run(`system ${system}, onSplit`, () => split(by, lifted, left));
  }

  /** A player has come to be somewhere, however they came. */
  placed(mobile: Mobile): void {
    if (this.placements.length === 0) return;
    const being = this.scripts.being(mobile);
    for (const { system, placed } of this.placements)
      this.scripts.run(`system ${system}, onPlaced`, () => placed(being));
  }

  /**
   * Someone has arrived on a tile. Every step of every creature near a player comes here, to every
   * system that minds arrivals, so each is called as it is, with nothing made for the call.
   */
  arrived(mobile: Mobile): void {
    const { arrivals } = this;
    if (arrivals.length === 0) return;
    const being = this.scripts.being(mobile);
    for (let i = 0; i < arrivals.length; i++) {
      const one = arrivals[i] as (typeof arrivals)[number];
      try {
        one.arrived(being);
      } catch (error) {
        this.scripts.fail(one.where, error);
      }
    }
  }

  /** Someone has been hurt and lives. */
  hurt(mobile: Mobile, amount: number, from: Mobile | undefined): void {
    if (this.hurts.length === 0) return;
    const being = this.scripts.being(mobile);
    const by = from ? this.scripts.being(from) : undefined;
    for (const { system, hurt } of this.hurts)
      this.scripts.run(`system ${system}, onHurt`, () => hurt(being, by, amount));
  }

  /** Someone has been mended. */
  healed(mobile: Mobile, amount: number, from: Mobile | undefined): void {
    if (this.heals.length === 0 || amount <= 0) return;
    const being = this.scripts.being(mobile);
    const by = from ? this.scripts.being(from) : undefined;
    for (const { system, healed } of this.heals)
      this.scripts.run(`system ${system}, onHeal`, () => healed(being, by, amount));
  }

  /** Someone has died, leaving a corpse where one was laid. */
  died(victim: Mobile, by: Mobile | undefined, corpse?: ItemRecord): void {
    if (this.deaths.length === 0) return;
    const being = this.scripts.being(victim);
    const killer = by ? this.scripts.being(by) : undefined;
    const body = corpse ? this.scripts.thing(corpse) : undefined;
    for (const { system, died } of this.deaths)
      this.scripts.run(`system ${system}, onDeath`, () => died(being, killer, body));
  }

  /**
   * A player is somewhere new: by a step, by magic, or by arriving in the game. `already` is said
   * as a system starts, of those standing in its regions: they did not come in, they were there.
   */
  moved(mobile: Mobile, already = false): void {
    if (this.regions.length === 0 || mobile.npc || !mobile.client) return;
    const here = this.regions.filter((region) =>
      covers(region, mobile.map, mobile.x, mobile.y, mobile.z),
    );
    const kept = this.within.get(mobile.serial);
    // Nearly every step is from nowhere in particular to nowhere in particular.
    if (here.length === 0 && !kept) return;
    const now = new Set(here);
    // What is kept of the same character in an earlier stay in the world is not this one's.
    const before = kept?.mobile === mobile ? kept.regions : new Set<Region>();
    if (now.size > 0) this.within.set(mobile.serial, { mobile, regions: now });
    else this.within.delete(mobile.serial);
    const being = this.scripts.being(mobile);
    for (const region of before)
      if (!now.has(region) && region.onLeave)
        this.scripts.run(`system ${region.system}, leaving ${region.name}`, () =>
          region.onLeave?.(being, false),
        );
    for (const region of now)
      if (!before.has(region) && region.onEnter)
        this.scripts.run(`system ${region.system}, entering ${region.name}`, () =>
          region.onEnter?.(being, already),
        );
  }

  /** A player has left the world: every region they stood in is told they have gone out of it. */
  left(serial: number): void {
    const kept = this.within.get(serial);
    if (!kept) return;
    // One who is in the world again already (taken out and put back in one moment) has left nothing.
    if (this.deps.world.mobiles.get(serial) === kept.mobile) return;
    this.within.delete(serial);
    const being = this.scripts.being(kept.mobile);
    for (const region of kept.regions)
      if (region.onLeave)
        this.scripts.run(`system ${region.system}, leaving ${region.name}`, () =>
          region.onLeave?.(being, true),
        );
  }

  /** The scripted regions a spot is in, by name. */
  regionsAt(spot: Spot): string[] {
    return this.regions
      .filter((region) => covers(region, spot.map ?? 0, spot.x, spot.y, spot.z ?? 0))
      .map((region) => region.name);
  }

  /**
   * Asks the rules whether something may happen. Why not, in the words of
   * the first rule to forbid it, or undefined if none does. A rule that
   * throws is reported and forbids nothing.
   */
  forbidden(what: string, by: Mobile, about: unknown): string | undefined {
    // Blessed: nothing harms them, and they harm nothing, whatever scripts the shard runs (the blows and poisons
    // that slip past this ask `invulnerable`).
    if (what === 'harm') {
      if (!by.npc && by.record.blessed === true)
        return 'You cannot harm anyone while you are blessed.';
      const target = about as Mobile;
      if (target !== by && !target.npc && target.record.blessed === true)
        return 'They cannot be harmed.';
    }
    // Only the rules on this are asked: a creature's every step comes here, and its every look at whom it might fight.
    const rules = this.rulesOn.get(what);
    if (!rules) return undefined;
    const who = this.scripts.being(by);
    // Rules are told of beings and things by their handles; names, words and spots go as they are.
    const subject: unknown =
      what === 'harm' || what === 'help' || what === 'buy' || what === 'sell'
        ? this.scripts.being(about as Mobile)
        : what === 'use' || what === 'lift' || what === 'drop' || what === 'equip'
          ? this.scripts.thing(about as ItemRecord)
          : what === 'trade'
            ? {
                to: this.scripts.being((about as { to: Mobile }).to),
                // A trade opened with nothing in it yet has no thing to tell of.
                thing: (about as { item?: ItemRecord }).item
                  ? this.scripts.thing((about as { item: ItemRecord }).item)
                  : undefined,
              }
            : what === 'put'
              ? this.putOffer(
                  about as { item: ItemRecord; into: Mobile | ItemRecord; joins?: ItemRecord },
                )
              : about;
    for (let i = 0; i < rules.length; i++) {
      const rule = rules[i] as Rule;
      let verdict: Verdict | undefined;
      try {
        verdict = (rule.rule as (by: Being, about: unknown) => Verdict)(who, subject);
      } catch (error) {
        // A rule that goes wrong is told of, and forbids nothing.
        this.scripts.fail(rule.where, error);
        continue;
      }
      if ((verdict as unknown) instanceof Promise) continue; // A rule is answered at once or not at all.
      if (typeof verdict === 'string' && verdict !== '') return verdict;
      if (verdict === true) return FORBIDDEN[rule.what];
      // A rule may forbid in the client's own words, or without a word: "#" and the number (and after a tab what
      // fills its blanks), or "#" alone. A step is barred by the number alone.
      const barred = verdict as unknown as
        { cliloc?: unknown; args?: unknown; quiet?: unknown } | undefined;
      if (typeof barred === 'object' && barred !== null) {
        if (
          typeof barred.cliloc === 'number' &&
          Number.isInteger(barred.cliloc) &&
          barred.cliloc > 0
        )
          return rule.what !== 'step' && typeof barred.args === 'string' && barred.args !== ''
            ? `#${barred.cliloc}\t${barred.args}`
            : `#${barred.cliloc}`;
        if (barred.quiet === true) return '#';
      }
    }
    return undefined;
  }

  /** Something about to be put somewhere, as the rule on 'put' is told of it: the thing, the container or the being it goes into, and the pile in the container it will join, if one. */
  private putOffer(about: { item: ItemRecord; into: Mobile | ItemRecord; joins?: ItemRecord }): {
    thing: Thing;
    into: Being | Thing;
    joins?: Thing;
  } {
    return {
      thing: this.scripts.thing(about.item),
      into:
        'itemId' in about.into ? this.scripts.thing(about.into) : this.scripts.being(about.into),
      ...(about.joins ? { joins: this.scripts.thing(about.joins) } : {}),
    };
  }

  /** What every system offers the panel and the API, as the API lists it. */
  /**
   * The systems' staff commands and panel actions, as permissions an access level can have
   * (accounts/access-levels.ts): each with the old tier that has it unless a level says otherwise.
   * A player's command is anyone's, and no permission.
   */
  permissions(): {
    key: string;
    kind: 'command' | 'action';
    system: string;
    label: string;
    help: string;
    tier: 'gm' | 'admin';
  }[] {
    const commands = [...this.commands.values()]
      .filter((command) => command.level > 0)
      .map((command) => ({
        key: `command:${command.name}`,
        kind: 'command' as const,
        system: command.system,
        label: `[${command.usage ?? command.name}`,
        help: command.help,
        tier: command.level >= LEVELS.admin ? ('admin' as const) : ('gm' as const),
      }));
    const actions = [...this.apis].flatMap(([system, offered]) =>
      Object.entries(offered.actions ?? {}).map(([name, action]) => ({
        key: `action:${system}/${name}`,
        kind: 'action' as const,
        system,
        label: action.label ?? name,
        help: action.confirm ?? '',
        tier: action.access === 'admin' ? ('admin' as const) : ('gm' as const),
      })),
    );
    return [...commands, ...actions];
  }

  /** The old tier a command's or an action's permission belongs to, or undefined for one the systems do not have. */
  permissionTier(permission: string): 'gm' | 'admin' | undefined {
    if (permission.startsWith('command:')) {
      const command = this.commands.get(permission.slice('command:'.length));
      if (!command || command.level === 0) return undefined;
      return command.level >= LEVELS.admin ? 'admin' : 'gm';
    }
    if (permission.startsWith('action:')) {
      const [system = '', name = ''] = permission.slice('action:'.length).split('/');
      const action = this.apis.get(system)?.actions?.[name];
      if (!action) return undefined;
      return action.access === 'admin' ? 'admin' : 'gm';
    }
    return undefined;
  }

  listApis(): ListedApi[] {
    return [...this.apis].map(([system, offered]) =>
      listApi(system, offered, this.running.find((one) => one.key === system)?.file ?? null),
    );
  }

  /**
   * A system's page of a character, as its `character.view` lays it out, cleaned: null where it has
   * no view or gave nothing; a fault for no such system, or where its script went wrong.
   */
  characterView(system: string, serial: number): { value: CleanView | null } | ApiFault {
    const offered = this.apis.get(system);
    if (!offered?.character)
      return {
        error: `No system called ${system} says how it stands on a character's page.`,
        status: 404,
      };
    const view = offered.character.view;
    if (!view) return { value: null };
    const done = { threw: true };
    const given = this.scripts.run(`system ${system}, character view`, () => {
      const laid = view(serial);
      done.threw = false;
      return laid;
    });
    if (done.threw)
      return {
        error: `The ${system} system went wrong laying out its page: see its errors.`,
        status: 500,
      };
    const actions = new Set(
      Object.entries(offered.actions ?? {})
        .filter(([, one]) => one.character === true)
        .map(([name]) => name),
    );
    return { value: cleanView(given, actions) };
  }

  /**
   * Each system's line on a character's page (those whose `api` says how they stand there): its
   * title, group and where the character stands with it, null for nothing.
   */
  characterStanding(serial: number): CharacterStanding[] {
    return [...this.apis].flatMap(([system, offered]) => {
      const character = offered.character;
      if (!character) return [];
      const done = { threw: true };
      const said = this.scripts.run(`system ${system}, character summary`, () => {
        const line = character.summary(serial);
        done.threw = false;
        return line;
      });
      return [
        {
          system,
          title: character.title ?? system,
          group: character.group ?? 'Game modes',
          page: character.page === true,
          summary: typeof said === 'string' && said.trim() !== '' ? said.trim() : null,
          ...(done.threw ? { failed: true as const } : {}),
        },
      ];
    });
  }

  /** Every system's own events, by their whole type, each with what it is. */
  apiEvents(): Record<string, string> {
    return Object.assign({}, ...this.listApis().map((one) => one.events)) as Record<string, string>;
  }

  /**
   * Asks a system's read or action, with what was sent checked against its parameters first.
   * `may` is what the one asking may do: an action needs its own permission ("action:system/name").
   */
  callApi(
    kind: 'read' | 'action',
    system: string,
    name: string,
    sent: Readonly<Record<string, unknown>>,
    may: (permission: string) => boolean,
  ): { value: unknown } | ApiFault {
    const offered = this.apis.get(system);
    if (!offered)
      return { error: `No system called ${system} offers anything to the API.`, status: 404 };
    const one = kind === 'read' ? offered.reads?.[name] : offered.actions?.[name];
    if (!one || !Object.hasOwn(kind === 'read' ? offered.reads! : offered.actions!, name))
      return { error: `The ${system} system has no ${kind} called ${name}.`, status: 404 };
    if (kind === 'action' && !may(`action:${system}/${name}`))
      return { error: 'Your access level may not do that.', status: 403 };
    const checked = readValues(paramsOf(one), sent);
    if ('error' in checked) return checked;
    const done = { threw: true };
    const value = this.scripts.run(`system ${system}, ${kind} ${name}`, () => {
      const said =
        'read' in one && typeof one.read === 'function'
          ? one.read(checked.values)
          : (one as { run(values: unknown): unknown }).run(checked.values);
      done.threw = false;
      return said;
    });
    if (done.threw)
      return {
        error: `The ${system} system went wrong answering that: see its errors.`,
        status: 500,
      };
    if (kind === 'read') return { value: value ?? null };
    if (typeof value === 'string') return { value };
    if (
      value &&
      typeof value === 'object' &&
      typeof (value as { error?: unknown }).error === 'string'
    ) {
      const fault = value as { error: string; status?: number };
      return {
        error: fault.error,
        status: fault.status === 400 || fault.status === 404 ? fault.status : 409,
      };
    }
    return { error: `The ${system} system said nothing of what it did.`, status: 500 };
  }

  /** What there is, for the panel and the API. */
  summary(): unknown[] {
    return this.running.map((running) => ({
      key: running.key,
      file: running.file,
      commands: [...this.commands.values()]
        .filter((c) => c.system === running.key)
        .map((c) => ({
          name: c.name,
          usage: c.usage ?? c.name,
          help: c.help,
          access: c.access ?? 'player',
        })),
      regions: this.regions
        .filter((r) => r.system === running.key)
        .map((r) => ({
          name: r.name,
          map: r.map,
          shapes: r.shapes,
          ...(Number.isFinite(r.low) ? { heights: [r.low, r.high] } : {}),
        })),
      adjusts: [
        ...new Set(this.adjustments.filter((a) => a.system === running.key).map((a) => a.what)),
      ],
      packets: [...new Set(running.packets)],
      provides: running.provides,
      rules: [...new Set(this.rules.filter((r) => r.system === running.key).map((r) => r.what))],
      events: running.events,
      api: this.apis.has(running.key)
        ? listApi(running.key, this.apis.get(running.key)!, running.file)
        : null,
      timers: running.timers,
      ...(running.failed ? { failed: true } : {}),
      listens: {
        speech: this.speech.some((s) => s.system === running.key),
        deaths: this.deaths.some((d) => d.system === running.key),
      },
      keeps: this.deps.world.scriptData.get(running.key)?.size ?? 0,
    }));
  }
}
