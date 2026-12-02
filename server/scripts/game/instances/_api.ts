import type { Being, Creature, Engine, Spot, Thing } from '@uojs/server/scripting';

/**
 * Instances: private copies of a place, one for each party that goes in. A
 * script names a kind of instance (`declareInstance`): where its rooms are,
 * how many may go in, how long it lasts, and what is done as it opens, as
 * someone comes in or leaves, and as it ends. The `instances` system
 * (instances/index.ts) runs them: it gives each party a room of its own,
 * takes them in and keeps them in, puts out whoever is away too long, ends
 * one whose time is up or that is empty, takes away everything made for it,
 * and sends everyone back to where they came from: as it ends, as the
 * scripts are read again, and after a restart, as they come back.
 *
 * Britannian Survivors' fields, the peerless' lairs, an arena's pits, a
 * quest's cellar, a dungeon run for a party: each is an instance.
 *
 * The game's own scripts import this as `../instances/_api.ts`; a shard's
 * own as `@uojs/server/instances`.
 */

/** A rectangle of a map: its corner, and how wide and high. */
export interface Room {
  map: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Why someone left an instance, or why it ended. */
export type LeftWhy =
  | 'left' /** by the way out, or as the script said */
  | 'away' /** out of the game too long */
  | 'time' /** its time was up */
  | 'ended' /** the script ended it */
  | 'staff' /** staff put them out, or ended it */
  | 'empty' /** the last one left */
  | 'interrupted'; /** the scripts were read again, or the server restarted */

export interface InstanceKind<D = Record<string, unknown>> {
  /** Its name, as staff and the API know it: "sunken crypt". */
  name: string;
  /** What players are told it is, if not its name. */
  title?: string;
  /**
   * Its rooms: as many copies as can be open at once. Laid out in a grid on a
   * map (`count` of them, `size` each, `gap` apart, `across` to a row), or
   * given one by one. Each is empty ground the script dresses (`build`), or
   * the same built place copied, as the game's dungeons are not.
   */
  rooms:
    | {
        map: number;
        origin: { x: number; y: number };
        size: { width: number; height: number };
        count: number;
        gap?: number;
        across?: number;
      }
    | readonly Room[];
  /** Where in a room one comes in, from its corner: the middle if not said. */
  entry?: { dx: number; dy: number; z?: number };
  /** The most who may be in it at once (a party's, eight, if not said). */
  most?: number;
  /** Seconds it lasts before it ends of itself; for as long as anyone is in it if not said. */
  lasts?: number;
  /** Seconds one may be out of the game before they are put out (five minutes if not said; null, never). */
  away?: number | null;
  /** What one put out while out of the game is told as they come back (null: nothing). */
  returnWords?: string | null;
  /** Whether those in it are kept within its room (true if not said). */
  keepIn?: boolean;
  /** Whether magic that carries one away (Recall, Gate Travel, Sacred Journey, Mark) is forbidden in it (true if not said). */
  noTravel?: boolean;
  /** Whether it ends as the last one leaves it (true if not said). */
  endsEmpty?: boolean;
  /** Whether each who comes in brings their pets near them (true if not said). */
  pets?: boolean;
  /**
   * Where those put out are sent: where each went in if not said. A spot (a
   * dungeon's way out, a lobby), or worked out for each as they leave; what
   * it gives as they come in is kept on their character, for one put out
   * after a restart.
   */
  returnTo?: Spot | ((instance: Instance<D>, who: Being) => Spot | undefined);
  /**
   * Whether those who leave are sent back at all (true if not said). False:
   * the script carries its members in and out itself, and nothing is kept to
   * send them back, as they leave, as it ends, or as they come back into the game.
   */
  sendBack?: boolean;
  /**
   * Whether it outlasts the scripts being read again and a restart (false if
   * not said): its members, time and `data` (which must then be plain JSON)
   * are kept, and things made for it that the world kept are still its own:
   * its creatures too, saved as they stood (made by `instance.spawn`, or
   * `keep`). For one not kept, its creatures are not saved (`passing`): the
   * restart ends it. Those in it come back into the game still in it, and are
   * away until they do.
   */
  keep?: boolean;
  /** Dresses a room as it opens: what is made with `instance.spawn` and `instance.create` is taken away as it ends. */
  build?(instance: Instance<D>): void;
  /** Someone has come in (`brought` for a pet that came with them). */
  onEnter?(instance: Instance<D>, who: Being): void;
  /** Someone has left, or been put out, and been sent back. */
  onLeave?(instance: Instance<D>, who: Being | undefined, serial: number, why: LeftWhy): void;
  /** It ends: everyone in it has been sent back, and what was made for it is about to go. */
  onEnd?(instance: Instance<D>, why: LeftWhy): void;
  /** Every second while it is open. */
  onTick?(instance: Instance<D>): void;
  /**
   * Its time is up (`lasts`, or `setEnd`): the script ends it its own way,
   * or keeps it open. If not said, everyone in it is told "Your time is up."
   * and it ends. A script that keeps its own clock sets `setEnd` as it goes,
   * so that staff see the time left, and ends it here, or does nothing here.
   */
  onTime?(instance: Instance<D>): void;
  /** One kept (`keep`) is open again after the scripts were read again (`restarted` false) or a restart: what was made for it, creatures too, is there as it stood; nobody in it is in the game yet. */
  onRestore?(instance: Instance<D>, restarted: boolean): void;
  /** The file it is declared in. */
  file?: string;
}

/** One instance open: a room, and the party in it. */
export interface Instance<D = Record<string, unknown>> {
  readonly id: number;
  readonly kind: string;
  readonly title: string;
  readonly room: Room;
  /** Which of its kind's rooms it has, from 0. */
  readonly roomNumber: number;
  /** Where one comes in. */
  readonly entry: Required<Spot>;
  /** When it opened, by the game's clock (seconds). */
  readonly began: number;
  /** When it ends of itself, or null. */
  readonly endsAt: number | null;
  /** Whether it is still open. */
  readonly open: boolean;
  /** Whether it is ending: those in it being put out, as `onLeave` is told of each. */
  readonly ending: boolean;
  /** The script's own, kept while it is open (not over a restart). */
  readonly data: D;
  /** The serials of those in it now, and of everyone who has been. */
  readonly members: readonly number[];
  readonly everyone: readonly number[];
  /** Those in it now who are in the world. */
  beings(): Being[];
  has(who: Being | number): boolean;
  /** Takes someone in, beside the way in, or where said ('here': where they stand, not moved); why not, if they may not come. */
  add(who: Being, at?: Spot | 'here'): string | undefined;
  /** Puts someone out, back where they came from. */
  remove(who: Being | number, why?: LeftWhy): void;
  /** Ends it: everyone sent back, everything made for it taken away. */
  end(why?: LeftWhy): void;
  /** A spot in its room, from the room's corner. */
  spot(dx: number, dy: number, z?: number): Required<Spot>;
  /** Whether a spot is within its room. */
  contains(spot: Spot): boolean;
  /** Creatures made in it, taken away as it ends: saved over a restart if it is kept, not saved if not. */
  spawn(kind: string, at: Spot, count?: number): Creature[];
  /** A thing made in it (fixed, and not saved), taken away as it ends. */
  create(
    kind: string | number,
    at: Spot,
    options?: { hue?: number; passing?: boolean },
  ): Thing | undefined;
  /** Something made otherwise, to be taken away as it ends (a creature of one not kept is then not saved). */
  keep(made: Being | Thing): void;
  /** The way out: a gate at a spot in it, which whoever uses it is put out by. */
  exit(at: Spot, options?: { hue?: number; name?: string }): Thing | undefined;
  /** Words to everyone in it. */
  tell(words: string): void;
  /** Seconds before it ends of itself, or null. */
  timeLeft(): number | null;
  /** Its time is up so many seconds from now (`onTime`, or it ends), or (null) never. */
  setEnd(seconds: number | null): void;
}

/** What the `instances` system offers, as `engine.service<Instances>('instances')`. */
export interface Instances {
  /** Every kind named, by name. */
  kinds(): InstanceKind[];
  /** Opens one of a kind for those given (the first is its leader), taking them in; or why not. */
  open<D = Record<string, unknown>>(
    kind: string,
    party: readonly Being[],
    options?: {
      data?: D;
      /** Which of its rooms, from 0: the first free if not said. */
      room?: number;
      /** Opened with nobody in it yet (they come in later, with `add`). */
      empty?: boolean;
    },
  ): Instance<D> | { error: string };
  /** One open, by its id. */
  get(id: number): Instance | undefined;
  /** The one someone is in, if any. */
  of(who: Being | number): Instance | undefined;
  /** Every one open. */
  all(): Instance[];
  /** The one open whose room holds a spot, if any. */
  at(spot: Spot): Instance | undefined;
  /** The one of a kind open in a room of it, from 0, if any. */
  inRoom(kind: string, room: number): Instance | undefined;
  /** Puts someone out of whatever instance they are in, back where they came from. */
  leave(who: Being | number, why?: LeftWhy): boolean;
  /** How many of a kind's rooms are free. */
  free(kind: string): number;
  /** Which of a kind's rooms are free, from 0. */
  freeRooms(kind: string): number[];
}

const kinds = new Map<string, InstanceKind>();
let version = 0;

/** Names a kind of instance. A name given again replaces it (the scripts read again). */
export function declareInstance<D = Record<string, unknown>>(
  kind: InstanceKind<D>,
): InstanceKind<D> {
  kinds.set(kind.name.toLowerCase(), kind as unknown as InstanceKind);
  version++;
  return kind;
}
/** A kind by its name. */
export const instanceKind = (name: string): InstanceKind | undefined =>
  kinds.get(name.toLowerCase());
/** Every kind named. */
export const instanceKinds = (): InstanceKind[] => [...kinds.values()];
/** How many times kinds have been named: the panel asks again when it changes. */
export const instanceKindsVersion = (): number => version;

/** The rooms of a kind, worked out. */
export function roomsOf(kind: InstanceKind): Room[] {
  const rooms = kind.rooms;
  if (Array.isArray(rooms)) return rooms.map((room) => ({ ...room }));
  const grid = rooms as Exclude<InstanceKind['rooms'], readonly Room[]>;
  const gap = Math.max(0, grid.gap ?? 20);
  const across = Math.max(1, grid.across ?? Math.ceil(Math.sqrt(grid.count)));
  return Array.from({ length: Math.max(0, grid.count) }, (_, i) => ({
    map: grid.map,
    x: grid.origin.x + (i % across) * (grid.size.width + gap),
    y: grid.origin.y + Math.floor(i / across) * (grid.size.height + gap),
    width: grid.size.width,
    height: grid.size.height,
  }));
}

/** The `instances` system's service, from any engine. */
export const instancesOf = (engine: Engine): Instances | undefined =>
  engine.service<Instances>('instances');
