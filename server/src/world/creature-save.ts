/**
 * Creatures as they are saved: everything about one in the world that is not its kind's to give
 * again, so that it comes back after a restart as it was, where it was, with what it wore and
 * carried (its items are saved as anyone's are, on its serial).
 *
 * What is only for a moment is not kept: a spell's or a potion's change to its numbers, poison,
 * paralysis, whom it was fighting, and the timers its scripts had running. Its scripts' own
 * notes about it (`data`) are kept; a time in them taken from the game's clock (`engine.now()`)
 * still means the same moment, that clock running on from one start to the next.
 */
export interface SavedCreature {
  serial: number;
  /** Its key in the creature table. */
  kind: string;
  name: string;
  female: boolean;
  body: number;
  hue: number;
  map: number;
  x: number;
  y: number;
  z: number;
  direction: number;
  str: number;
  dex: number;
  int: number;
  hits: number;
  hitsMax: number;
  stam: number;
  stamMax: number;
  mana: number;
  manaMax: number;
  /** Skill values in tenths, by skill number; those at nothing left out. */
  skills: Record<string, number>;
  notoriety: number;
  dead?: true;
  hidden?: true;
  /** Where it keeps to, how far it wanders, and the spawner it came from. */
  home: { x: number; y: number };
  range: number;
  /** Placed by staff by hand: no home to keep to. */
  roams?: true;
  spawner?: number;
  master?: number;
  resists?: Partial<Record<'physical' | 'fire' | 'cold' | 'poison' | 'energy', number>>;
  boost?: { damage?: number; speed?: number; fame?: number; karma?: number };
  ranged?: { range: number; effect: number };
  damage?: readonly [number, number];
  damageTypes?: Partial<Record<'physical' | 'fire' | 'cold' | 'poison' | 'energy', number>>;
  skillCaps?: Record<number, number>;
  /** What its scripts keep about it, its title apart from its name, and whether its death gives no awards. */
  data?: Record<string, unknown>;
  title?: string;
  noKillAwards?: boolean;
}

/**
 * What keeps the creatures for the save: the creatures engine, once it exists. The store asks it
 * what to write of a creature, and has it look over its creatures for any that changed.
 */
export interface CreatureKeeper {
  /** A creature as it is to be saved; undefined if it is not in the world, or is not one that is saved. */
  record(serial: number): SavedCreature | undefined;
  /**
   * Marks as changed the creatures that are not as last saved, for what changed without passing
   * through anything that marks it (something changed inside an object in its scripts' notes, its
   * skills): some of them each time it is asked, so that all are looked at every few minutes; or,
   * with `all`, every one (as the server stops).
   */
  check(all: boolean): void;
  /** Marks at once the creatures that have only moved or been hurt, whose turn to be written is still to come: for a save asked for. */
  settle(): void;
  /** Told what was written of a creature, so that the check above does not write it again for nothing. */
  written(serial: number, text: string): void;
  /** The serial the next creature made will have: kept, so that no serial is given twice, even a creature's that was not saved. */
  nextSerial(): number;
}

/** A small, quick fingerprint of a creature's saved form, to tell whether it has changed since last written. */
export function fingerprint(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}
