import type { Being, Creature, Engine, ResistKind, Spot } from '@uojs/server/scripting';
import type { Fx, Playing, PlayOptions, Shape } from '../_fx/index.ts';

/**
 * Encounters: a boss's fight as a plan. A script names one
 * (`declareEncounter`): its phases (each until its health falls so far, a
 * time passes, or the script says), its abilities (each so often, in which
 * phases, at whom), what happens as it starts, enrages, is left and resets,
 * and dies; and gives it to a creature (`encounters.attach(creature, name)`,
 * or `attach` in the creature's `onSpawn`). The `encounters` system
 * (encounters/index.ts) runs every boss so given: it works its phases and
 * abilities, warns before an ability strikes where it is told to
 * (`ctx.telegraph`), keeps who did how much harm for the reward, clears its
 * adds, and puts it back whole when its foes are gone.
 *
 * The champions, the peerless, Survivors' bosses, a dungeon's master: each
 * is an encounter. Staff see each fight on the panel and in the API, and
 * reset one, move it to a phase, or have it use an ability, to try it out.
 *
 * The game's own scripts import this as `../encounters/_api.ts`; a shard's
 * own as `@uojs/server/encounters`.
 */

/** What an ability, a phase or a hook is given: the boss, its fight, and ways to do what bosses do. */
export interface EncounterContext<D = Record<string, unknown>> {
  readonly self: Creature;
  readonly engine: Engine;
  readonly encounter: Encounter<D>;
  /** The phase it is in, by name, and its place (from 0). */
  readonly phase: string;
  readonly phaseNumber: number;
  /** Its health, from 0 to 1. */
  readonly health: number;
  /** Seconds since the fight began (0 before). */
  readonly seconds: number;
  /** Whether it has enraged. */
  readonly enraged: boolean;
  /** The script's own, kept for the fight (and cleared as it resets). */
  readonly data: D;
  /** Those it is fighting within so far (its leash if not said): players and their pets, alive, not staff. */
  foes(range?: number): Being[];
  nearestFoe(range?: number): Being | undefined;
  randomFoe(range?: number): Being | undefined;
  /** Harm to someone from it, of kinds (physical if not said), through the fight's rules and resistances. */
  harm(target: Being, amount: number, kinds?: Partial<Record<ResistKind, number>>): void;
  /** Hit points back to it. */
  heal(amount: number): void;
  /** Words over its head, and to whoever is near. */
  say(words: string, hue?: number): void;
  /** Creatures it calls up beside it (or where said): cleared as it dies or resets. */
  add(kind: string, count?: number, at?: Spot): Creature[];
  /** Its adds still standing. */
  adds(): Creature[];
  /** An effect, where said (on it if not), through the effects engine. */
  play(fx: Fx, at?: Being | Spot, options?: PlayOptions): Playing;
  /**
   * A warning, then a strike: the shape shown as a warning about a spot (it
   * if not said) for so many seconds, then the strike played there, and each
   * tile it reaches given to `onTile` (to harm whoever stands there) as it
   * lands. Players see it coming.
   */
  telegraph(
    shape: Shape,
    strike: Fx,
    options: {
      at?: Being | Spot;
      seconds?: number;
      /** The way it faces (for a line or a wave): that of where it plays if not said. */
      facing?: number;
      onTile?(spot: Required<Spot>): void;
    },
  ): Playing;
  /** The way from it to someone or a spot, 0 north round by the east to 7. */
  facingTo(to: Being | Spot): number;
  /** Moves it on to the next phase, or to one by name. */
  toPhase(name?: string): void;
}

export interface Ability<D = Record<string, unknown>> {
  name: string;
  /** Seconds between uses, or between a least and a most, chosen afresh each time. */
  every: number | readonly [number, number];
  /** Seconds into the fight before its first use (its `every` if not said). */
  first?: number;
  /** The phases it is used in, by name: every phase if not said. */
  phases?: readonly string[];
  /** It is used only with a foe within so many tiles. */
  range?: number;
  /** Whether it may be used now, beyond the above. */
  when?(ctx: EncounterContext<D>): boolean;
  run(ctx: EncounterContext<D>): void;
}

export interface Phase<D = Record<string, unknown>> {
  name: string;
  /** It ends (and the next begins) when its health falls to this (0 to 1), or so many seconds into the fight, or as `when` says. The last phase has none. */
  until?: { health?: number; seconds?: number; when?(ctx: EncounterContext<D>): boolean };
  onEnter?(ctx: EncounterContext<D>): void;
}

/** Who did how much harm to it, the most first: for its reward. */
export interface Credit {
  serial: number;
  name: string;
  damage: number;
  /** Their share of all the harm done it, 0 to 1. */
  share: number;
}

export interface Encounter<D = Record<string, unknown>> {
  /** Its name, as staff and the API know it. */
  name: string;
  /** Its phases, in order: at least one. */
  phases: readonly Phase<D>[];
  abilities: readonly Ability<D>[];
  /** So far from it its foes must be for the fight (the range abilities look in, and the leash); 18 if not said. */
  range?: number;
  /** So many seconds into the fight it enrages: the harm it does is multiplied (by 1.5 if not said). */
  enrage?: { after: number; harm?: number; onEnrage?(ctx: EncounterContext<D>): void };
  /** With no foe within its range for so many seconds (15 if not said), its fight is over: it is put back whole, its adds gone. False: never (a fight held in a room of its own, ended by its own rules). */
  leash?: number | false;
  /** Fresh script data for a fight. */
  data?(): D;
  onStart?(ctx: EncounterContext<D>): void;
  onReset?(ctx: EncounterContext<D>): void;
  /** Slain: who did how much harm, the most first. */
  onDeath?(ctx: EncounterContext<D>, credit: readonly Credit[]): void;
  /** Every half second of the fight. */
  onThink?(ctx: EncounterContext<D>): void;
  /** The file it is declared in. */
  file?: string;
  /** For one made on the panel, its definition. */
  definition?: unknown;
}

/** A fight as staff see it. */
export interface FightView {
  serial: number;
  name: string;
  encounter: string;
  map: number;
  x: number;
  y: number;
  phase: string;
  phaseNumber: number;
  phases: number;
  health: number;
  /** Seconds into the fight; null before it starts. */
  seconds: number | null;
  enraged: boolean;
  foes: number;
  adds: number;
  credit: Credit[];
}

/** An encounter as staff see it: its phases, abilities and rules, as plain data. */
export interface EncounterView {
  name: string;
  phases: {
    name: string;
    until: { health?: number; seconds?: number; scripted?: boolean } | null;
  }[];
  abilities: {
    name: string;
    every: number | readonly [number, number];
    phases: readonly string[] | null;
    range: number | null;
  }[];
  range: number;
  leash: number | null;
  enrage: { after: number; harm: number } | null;
  /** Made on the panel (with its definition), or by a script (its file). */
  made: boolean;
  file: string | null;
}

/** What the `encounters` system offers, as `engine.service<Encounters>('encounters')`. */
export interface Encounters {
  /** Every encounter named, as plain data. */
  list(): EncounterView[];
  /** Gives a creature an encounter by name; why not, if it may not have it. */
  attach(creature: Creature, name: string): string | undefined;
  /** Takes it away: the creature fights as it would without. */
  detach(creature: Creature | number): boolean;
  /** Every fight going, and every boss given one that waits. */
  fights(): FightView[];
  /** One, by the boss's serial. */
  fight(serial: number): FightView | undefined;
  /** Puts a boss back whole, its fight over, its adds gone. */
  reset(serial: number): boolean;
  /** Moves a boss to a phase by name (the next if not said), as if its time had come: to try it. */
  toPhase(serial: number, phase?: string): string | undefined;
  /** Has a boss use an ability now, whatever its time: to try it. */
  use(serial: number, ability: string): string | undefined;
}

const encounters = new Map<string, Encounter>();
let version = 0;

/** Names an encounter. A name given again replaces it (the scripts read again). */
export function declareEncounter<D = Record<string, unknown>>(
  encounter: Encounter<D>,
): Encounter<D> {
  if (encounter.phases.length === 0)
    throw new Error(`${encounter.name}: an encounter has at least one phase`);
  encounters.set(encounter.name.toLowerCase(), encounter as unknown as Encounter);
  version++;
  return encounter;
}
/** Forgets one; whether there was one. */
export function removeEncounter(name: string): boolean {
  const gone = encounters.delete(name.toLowerCase());
  if (gone) version++;
  return gone;
}
export const encounterOf = (name: string): Encounter | undefined =>
  encounters.get(name.toLowerCase());
export const allEncounters = (): Encounter[] => [...encounters.values()];
export const encountersVersion = (): number => version;

/** The `encounters` system's service, from any engine. */
export const encountersOf = (engine: Engine): Encounters | undefined =>
  engine.service<Encounters>('encounters');
