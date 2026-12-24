import type { Ability, Being, Creature } from '@uojs/server/scripting';
import type { SpawnerSpec } from '../../../src/world/spawner-spec.ts';
import { fingerprint, type SavedCreature } from '../../../src/world/creature-save.ts';
import {
  Mobile,
  Skill,
  TRANSIENT_MOBILE_BASE,
  announceArrival,
  announceDeparture,
} from '@uojs/server/core';
import type {
  CharacterRecord,
  CreatureDefinition,
  GameLoop,
  ScriptSystem,
  World,
} from '@uojs/server/core';
import type { CombatSystem } from './combat.ts';

/**
 * Creatures, as the server's own parts know them: making one and taking one
 * out of the world.
 *
 * How they think, whom they go for, and how spawners are kept topped up is
 * a script written against the handles other scripts use:
 * game/creatures/creatures.ts. A creature made here is handed to it, and with
 * no such script creatures stand where they were put.
 *
 * Creatures are saved, with what they wear and carry, and put back as the
 * server starts (src/world/creature-save.ts); but for those made `passing`:
 * what is summoned, called up for an event or a fight, of the moment.
 */

/**
 * How many seconds it takes to look over every creature for changes that marked nothing (what
 * changed inside an object in its scripts' notes, its skills): a share of them each second. All
 * else marks the creature as it changes (its setters, its notes, its master and home), and is
 * written at the next save; but for what DRIFT_SECONDS says.
 */
const CHECK_ROUND_SECONDS = 300;

/**
 * How many seconds at most before a creature that has only walked, or been hurt, healed or tired, is
 * written: thousands do at every moment, and after a crash nobody misses their last minute. Each
 * second writes those whose turn it is, by serial, so that they never come all at once. A pet, and
 * anything as tough as a boss, is written at the next save as all else is.
 */
const DRIFT_SECONDS = 60;
/** The hit points from which a creature counts as a boss: its wounds are many players' work. */
const BOSS_HITS = 1000;

export interface SpawnerRecord {
  id: number;
  /** Key into the creature table. */
  kind: string;
  count: number;
  map: number;
  x: number;
  y: number;
  z: number;
  /** How far from the spawner its creatures may be placed and may wander. */
  range: number;
  respawnSeconds: number;
  /** Everything else it is told (src/world/spawner-spec.ts): several kinds and items, waves and stages, hours, a trigger, sleeping. None for a spawner of one kind. */
  spec?: SpawnerSpec;
}

/** What makes a mobile a creature and not a player. */
export interface NpcState {
  kind: string;
  definition: CreatureDefinition;
  home: { x: number; y: number };
  range: number;
  /** Placed by staff by hand ([add, [spawn, the Add window, the API): it has no home to keep to and wanders where it will, as one added in the game does. Given a home, it keeps to it again. */
  roams?: true;
  spawner: number | undefined;
  /** Whose it is, by serial, if it has a master: a pet, or something summoned to serve. */
  master?: number;
  /** Called up by magic: it obeys without being fed, leaves no body, and is gone when its time is up or it is dispelled. */
  summoned?: boolean;
  /** Its own resistances, each found within its kind's range as it was made: what the AOS rules read. */
  resists?: Partial<Record<'physical' | 'fire' | 'cold' | 'poison' | 'energy', number>>;
  /** What makes this one stronger than its kind (a paragon): so much more harm a blow, so much quicker, its fame and karma so many times its kind's. */
  boost?: CreatureBoost;
  /** A reach of its own, in place of its kind's: one of a kind that fights both ways shooting from afar (an Eodon tribesman with a bow). Not saved: its script gives it again. */
  ranged?: { range: number; effect: number };
  /** Its blows' harm, least and most, in place of its kind's: a trained pet's base damage. Not saved: its script gives it again. */
  damage?: readonly [number, number];
  /** What its blows are made of, in place of its kind's: a crimson or platinum drake of one element. Not saved: its script gives it again. */
  damageTypes?: Partial<Record<'physical' | 'fire' | 'cold' | 'poison' | 'energy', number>>;
  /** What it does beyond swinging, in place of its kind's abilities: a trained pet's. Not saved: its script gives them again. */
  abilities?: readonly Ability[];
  /** The most each skill may rise to, in tenths by the skill's number, where above the hundred every creature has: a pet's raised by training. Not saved. */
  skillCaps?: Record<number, number>;
}

export interface CreatureBoost {
  readonly damage?: number;
  readonly speed?: number;
  readonly fame?: number;
  readonly karma?: number;
}

/** What the script offers under the name "creatures". */
export interface Creatures {
  /** The range of hit points one of a kind is made with, as the era has it. */
  hitRange?(hits: readonly [number, number]): readonly [number, number];
  wake(creature: Creature): void;
  forget(creature: Creature): void;
  clearSpawner(id: number): void;
  offerLife(healer: Being): void;
}

const rand = (n: number): number => Math.floor(Math.random() * n);
const between = (min: number, max: number): number => min + rand(max - min + 1);

export class NpcSystem {
  readonly npcs = new Set<Mobile>();
  /** The same creatures by their kind: for whoever wants those of some kinds, without looking at them all. */
  readonly byKind = new Map<string, Set<Mobile>>();
  /** Serials for creatures, from a range kept apart from characters', past those of the creatures saved. */
  private nextSerial = TRANSIENT_MOBILE_BASE;
  /** The creatures that are not saved, by serial: what is summoned, called up for an event, of the moment. */
  private readonly passing = new Set<number>();
  /** Each saved creature's fingerprint as last written, by serial: one that differs is written again. */
  private readonly written = new Map<number, number>();
  /** The creatures, by serial, that have only drifted since they were last written: by the second of DRIFT_SECONDS that writes them. */
  private readonly drifting = Array.from({ length: DRIFT_SECONDS }, () => new Set<number>());
  /** The last second of the game's clock whose turn at the drifting creatures has been. */
  private driftedTo: number;
  /** The creatures still to be looked over in this round of looking for changes. */
  private checking: Mobile[] = [];
  /** Set by the script system: what its scripts keep about a creature, to be saved with it. */
  remembered:
    | ((mobile: Mobile) => Pick<SavedCreature, 'data' | 'title' | 'noKillAwards'> | undefined)
    | undefined;
  /** Set by the script system: told of each creature gone from the world. */
  removed: ((mobile: Mobile) => void) | undefined;
  /** Set once the combat system exists. */
  combat: CombatSystem | undefined;
  /** Set once the script system exists; without it creatures have no behaviour beyond their numbers. */
  scripts: ScriptSystem | undefined;

  private readonly world: World;

  private readonly loop: GameLoop;

  constructor(world: World, loop: GameLoop) {
    this.world = world;
    this.loop = loop;
    this.driftedTo = Math.floor(loop.now() / 1000);
    world.items.passing = (serial) => this.passing.has(serial);
    world.creatureKeeper = {
      record: (serial) => {
        const mobile = world.mobiles.get(serial);
        return mobile?.npc && this.npcs.has(mobile) && !this.passing.has(serial)
          ? this.saveOf(mobile)
          : undefined;
      },
      check: (all) => this.check(all),
      settle: () => {
        for (const turn of this.drifting) {
          for (const serial of turn) this.world.changes.creature(serial);
          turn.clear();
        }
      },
      written: (serial, text) => {
        this.written.set(serial, fingerprint(text));
        this.turnOf(serial).delete(serial);
      },
      nextSerial: () => this.nextSerial,
    };
    if (world.savedNextCreatureSerial > this.nextSerial)
      this.nextSerial = world.savedNextCreatureSerial;
    // No creature made from here on takes the serial of one that was saved.
    for (const saved of world.savedCreatures ?? [])
      if (saved.serial >= this.nextSerial) this.nextSerial = saved.serial + 1;
  }

  private get script(): Creatures | undefined {
    return this.world.services.get('creatures') as Creatures | undefined;
  }

  private being(mobile: Mobile): Creature | undefined {
    return this.world.handleOf?.(mobile) as Creature | undefined;
  }

  /**
   * Creates a creature and puts it in the world. Returns undefined for an unknown kind. One made
   * `passing` is not saved: it is gone at a restart, with all it wears and carries.
   */
  spawn(
    kind: string,
    at: { map: number; x: number; y: number; z: number },
    range = 6,
    spawner?: number,
    options: {
      passing?: boolean;
      /** Placed by staff by hand: no home to keep to, it wanders where it will. */
      roams?: boolean;
      /** Its resistances as they are to be, rather than rolled within its kind's range: a pet made again keeps its own. */
      resists?: Partial<Record<'physical' | 'fire' | 'cold' | 'poison' | 'energy', number>>;
    } = {},
  ): Mobile | undefined {
    const definition = this.world.content.creatures[kind];
    if (!definition) return undefined;

    // Its hit points are its kind's, as the era scales them; its strength, where its kind says none, is as its script's hit points.
    const [least, most] = this.script?.hitRange?.(definition.hits) ?? definition.hits;
    const hits = between(least, most);
    const unscaled = between(definition.hits[0], definition.hits[1]);
    const body = definition.bodies[rand(definition.bodies.length)] ?? 0;
    const given = definition.givenNames?.[rand(definition.givenNames.length)];
    const serial = this.nextSerial++;
    if (options.passing) this.passing.add(serial);
    const record: CharacterRecord = {
      serial,
      name: given ? `${given} ${definition.name}` : definition.name,
      female: body === 401,
      body,
      hue: definition.hue ?? 0,
      map: at.map,
      x: at.x,
      y: at.y,
      z: at.z,
      direction: rand(8),
      str: definition.str ?? unscaled,
      dex: definition.dex ?? 10,
      int: definition.int ?? 10,
    };
    const mobile = new Mobile(record);
    mobile.notoriety = definition.notoriety;
    mobile.hitsMax = hits;
    mobile.hits = hits;
    mobile.skills[Skill.wrestling] = definition.wrestling * 10;
    mobile.skills[Skill.tactics] = (definition.tactics ?? 50) * 10;
    mobile.skills[Skill.anatomy] = (definition.anatomy ?? 0) * 10;
    for (const [id, points] of Object.entries(definition.skills ?? {}))
      mobile.skills[Number(id)] = Math.round(points * 10);
    // Each one made has its own resistances, somewhere in its kind's range (or those it is given).
    const resists = options.resists
      ? { ...options.resists }
      : definition.resists
        ? Object.fromEntries(
            Object.entries(definition.resists).map(([harm, [low, high]]) => [
              harm,
              between(low, high),
            ]),
          )
        : undefined;
    mobile.npc = {
      kind,
      definition,
      home: { x: at.x, y: at.y },
      range,
      ...(options.roams ? { roams: true as const } : {}),
      spawner,
      ...(resists ? { resists } : {}),
    };
    // What it wears is saved with it (the item index asks whether it is one that passes).
    for (const [itemId, layer, hue] of definition.wears ?? []) {
      this.world.items.create(itemId, { kind: 'equipped', parent: mobile.serial, layer }, 1, hue);
    }
    this.enter(mobile);
    if (!options.passing) this.world.changes.creature(serial);
    const creature = this.being(mobile);
    if (creature) this.script?.wake(creature);
    // Those near have been shown it as its kind has it. What its own script then makes of it (a colour, another
    // body: a bird's plumage, a llama vortex) they are shown too, or it would look plain until they left and came back.
    const { body: plainBody, hue: plainHue } = mobile;
    this.scripts?.spawned(mobile);
    if (creature && (mobile.body !== plainBody || mobile.hue !== plainHue)) creature.redraw();
    return mobile;
  }

  /** Marks a creature for the save, as something saved of it changes: nothing for one that passes. */
  readonly mark = (mobile: Mobile): void => {
    if (!this.passing.has(mobile.serial) && this.npcs.has(mobile))
      this.world.changes.creature(mobile.serial);
  };

  /** Marks a creature that has only moved, or been hurt, healed or tired: for its turn within the minute, or at once for a pet or a boss. */
  private readonly drift = (mobile: Mobile): void => {
    if (mobile.npc?.master !== undefined || mobile.hitsMax >= BOSS_HITS) return this.mark(mobile);
    if (!this.passing.has(mobile.serial)) this.turnOf(mobile.serial).add(mobile.serial);
  };

  private turnOf(serial: number): Set<number> {
    return this.drifting[serial % DRIFT_SECONDS]!;
  }

  /** Marks for the save the drifting creatures whose second has come since the last look. */
  private writeDrifted(): void {
    const now = Math.floor(this.loop.now() / 1000);
    const turns = Math.min(DRIFT_SECONDS, now - this.driftedTo);
    for (let i = 0; i < turns; i++) {
      const turn = this.drifting[(now - i) % DRIFT_SECONDS]!;
      for (const serial of turn) this.world.changes.creature(serial);
      turn.clear();
    }
    if (turns > 0) this.driftedTo = now;
  }

  /** Puts a creature into the world and the lists of them. */
  private enter(mobile: Mobile): void {
    const kind = mobile.npc!.kind;
    this.npcs.add(mobile);
    let ofKind = this.byKind.get(kind);
    if (!ofKind) this.byKind.set(kind, (ofKind = new Set()));
    ofKind.add(mobile);
    this.world.add(mobile);
    announceArrival(this.world, mobile);
    // From here on, what changes of it is marked for the save as it changes.
    mobile.changed = this.mark;
    mobile.drifted = this.drift;
  }

  /**
   * Puts back a creature that was saved, as it was: no new numbers, nothing put on it (what it
   * wore and carried is in the world already, on its serial), and nothing told of it being made.
   * Undefined if its kind is no longer known, or is not of this era.
   */
  restore(saved: SavedCreature): Mobile | undefined {
    const definition = this.world.content.creatures[saved.kind];
    if (!definition || this.world.mobiles.has(saved.serial)) return undefined;
    const mobile = new Mobile({
      serial: saved.serial,
      name: saved.name,
      female: saved.female,
      body: saved.body,
      hue: saved.hue,
      map: saved.map,
      x: saved.x,
      y: saved.y,
      z: saved.z,
      direction: saved.direction,
      str: saved.str,
      dex: saved.dex,
      int: saved.int,
    });
    mobile.notoriety = saved.notoriety;
    mobile.hitsMax = saved.hitsMax;
    mobile.stamMax = saved.stamMax;
    mobile.manaMax = saved.manaMax;
    mobile.hits = saved.hits;
    mobile.stam = saved.stam;
    mobile.mana = saved.mana;
    mobile.dead = saved.dead === true;
    mobile.hidden = saved.hidden === true;
    for (const [id, points] of Object.entries(saved.skills)) mobile.skills[Number(id)] = points;
    mobile.npc = {
      kind: saved.kind,
      definition,
      home: { ...saved.home },
      range: saved.range,
      ...(saved.roams ? { roams: true as const } : {}),
      spawner: saved.spawner,
      ...(saved.master !== undefined ? { master: saved.master } : {}),
      ...(saved.resists ? { resists: saved.resists } : {}),
      ...(saved.boost ? { boost: saved.boost } : {}),
      ...(saved.ranged ? { ranged: saved.ranged } : {}),
      ...(saved.damage ? { damage: saved.damage } : {}),
      ...(saved.damageTypes ? { damageTypes: saved.damageTypes } : {}),
      ...(saved.skillCaps ? { skillCaps: saved.skillCaps } : {}),
    };
    if (saved.serial >= this.nextSerial) this.nextSerial = saved.serial + 1;
    this.enter(mobile);
    return mobile;
  }

  /** A creature as it is saved. */
  saveOf(mobile: Mobile): SavedCreature {
    const npc = mobile.npc!;
    const skills: Record<string, number> = {};
    mobile.skills.forEach((points, id) => {
      if (points > 0) skills[id] = points;
    });
    const kept = this.remembered?.(mobile);
    return {
      serial: mobile.serial,
      kind: npc.kind,
      name: mobile.name,
      female: mobile.female,
      body: mobile.body,
      hue: mobile.hue,
      map: mobile.map,
      x: mobile.x,
      y: mobile.y,
      z: mobile.z,
      direction: mobile.direction,
      // Its own stats, without what spells, gear or a treat add for now (not saved: put on again by what gives them).
      str: mobile.record.str,
      dex: mobile.record.dex,
      int: mobile.record.int,
      hits: mobile.hits,
      hitsMax: mobile.hitsMax,
      stam: mobile.stam,
      stamMax: mobile.stamMax,
      mana: mobile.mana,
      manaMax: mobile.manaMax,
      skills,
      notoriety: mobile.notoriety,
      ...(mobile.dead ? { dead: true as const } : {}),
      ...(mobile.hidden ? { hidden: true as const } : {}),
      home: { x: npc.home.x, y: npc.home.y },
      range: npc.range,
      ...(npc.roams ? { roams: true as const } : {}),
      ...(npc.spawner !== undefined ? { spawner: npc.spawner } : {}),
      ...(npc.master !== undefined ? { master: npc.master } : {}),
      ...(npc.resists ? { resists: npc.resists } : {}),
      ...(npc.boost ? { boost: npc.boost } : {}),
      ...(npc.ranged ? { ranged: npc.ranged } : {}),
      ...(npc.damage ? { damage: npc.damage } : {}),
      ...(npc.damageTypes ? { damageTypes: npc.damageTypes } : {}),
      ...(npc.skillCaps ? { skillCaps: npc.skillCaps } : {}),
      ...(kept?.data && Object.keys(kept.data).length > 0 ? { data: kept.data } : {}),
      ...(kept?.title !== undefined ? { title: kept.title } : {}),
      ...(kept?.noKillAwards !== undefined ? { noKillAwards: kept.noKillAwards } : {}),
    };
  }

  /** Whether a creature is one that is not saved. */
  isPassing(mobile: Mobile): boolean {
    return this.passing.has(mobile.serial);
  }

  /** Makes a creature one that is not saved (or one that is again), with what it wears and carries. */
  setPassing(mobile: Mobile, on: boolean): void {
    if (!mobile.npc || this.isPassing(mobile) === on) return;
    if (on) this.passing.add(mobile.serial);
    else this.passing.delete(mobile.serial);
    this.world.items.passingChanged(mobile.serial);
    if (!this.npcs.has(mobile)) return;
    if (on) {
      this.written.delete(mobile.serial);
      this.turnOf(mobile.serial).delete(mobile.serial);
      this.world.changes.creatureDeleted(mobile.serial);
    } else this.world.changes.creature(mobile.serial);
  }

  /**
   * Marks for the save the creatures whose saved form is not as last written: a share of them
   * each time, so that every one is looked at within CHECK_ROUND_SECONDS; or every one.
   */
  private check(all: boolean): void {
    this.writeDrifted();
    if (all || this.checking.length === 0) {
      if (this.npcs.size === 0) return;
      this.checking = [...this.npcs];
    }
    const share = all
      ? this.checking.length
      : Math.max(1, Math.ceil(this.npcs.size / CHECK_ROUND_SECONDS));
    for (let i = 0; i < share && this.checking.length > 0; i++) {
      const mobile = this.checking.pop()!;
      if (!this.npcs.has(mobile) || this.passing.has(mobile.serial)) continue;
      // One that has drifted is written whole at its turn, with whatever else has changed of it.
      if (!all && this.turnOf(mobile.serial).has(mobile.serial)) continue;
      try {
        const print = fingerprint(JSON.stringify(this.saveOf(mobile)));
        if (this.written.get(mobile.serial) === print) continue;
      } catch {
        // The store will report the record's error when it attempts to write it.
      }
      this.world.changes.creature(mobile.serial);
    }
  }

  remove(mobile: Mobile): void {
    if (!mobile.npc || !this.npcs.delete(mobile)) return;
    mobile.changed = undefined;
    mobile.drifted = undefined;
    this.turnOf(mobile.serial).delete(mobile.serial);
    if (!this.passing.has(mobile.serial)) this.world.changes.creatureDeleted(mobile.serial);
    this.written.delete(mobile.serial);
    const ofKind = this.byKind.get(mobile.npc.kind);
    if (ofKind?.delete(mobile) && ofKind.size === 0) this.byKind.delete(mobile.npc.kind);
    const creature = this.being(mobile);
    if (creature) this.script?.forget(creature);
    this.combat?.stop(mobile);
    announceDeparture(this.world, mobile);
    this.world.remove(mobile);
    for (const item of this.world.items.childrenOf(mobile.serial)) this.world.items.delete(item);
    this.passing.delete(mobile.serial);
    this.removed?.(mobile);
  }

  /** A creature put back is as it was saved: it is written again only once it changes. */
  settled(mobile: Mobile): void {
    try {
      this.written.set(mobile.serial, fingerprint(JSON.stringify(this.saveOf(mobile))));
    } catch {
      this.world.changes.creature(mobile.serial);
    }
  }

  /** Removes a spawner's creatures, as when the spawner itself is deleted. */
  clearSpawner(id: number): void {
    this.script?.clearSpawner(id);
  }

  /** A healer offers to restore any dead player who comes within a few tiles. */
  offerLife(healer: Mobile): void {
    const who = this.being(healer);
    if (who) this.script?.offerLife(who);
  }
}
