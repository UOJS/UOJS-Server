import { system, type Being, type Thing } from '@uojs/server/scripting';

/**
 * Locks and traps on chests.
 *
 * A chest (a box, a crate, a chest of wood or metal) may be locked, and may
 * be trapped. A locked one will not open, and nothing is taken out of it. A
 * trapped one goes off in the face of whoever opens it, once.
 *
 * Magic does either: Magic Lock and Unlock, Magic Trap and Remove Trap, and
 * Telekinesis to open one from a safe distance. A lockpick picks a lock that
 * has a strength with Lockpicking: it takes ten points more than the
 * strength to try (a dungeon's treasure chest asks its level's own,
 * game/world/_treasure-chests.ts), and the skill is checked from the strength to fifty above
 * it, or to the lock's hardest where it has one; a lock of no strength (0,
 * or -255) cannot be
 * picked, nor one laid by magic, which has none and which any Unlock opens.
 * A trap either blows up or, where it carries a poison, poisons whoever is
 * within three paces; one laid by the Magic Trap spell reaches one pace, and
 * is marked as the spell's (`isMagicTrap`), the only kind the Remove Trap
 * spell lifts. The Remove Trap skill
 * disarms a trap, checked from its harm to ten above it. Who picked a lock
 * is kept on the chest (`pickedBy`), for Forensic Evaluation, until it is
 * locked again. A skeleton key (items/lockpick.ts) adds its bonus to the
 * skill for each try and spends a use on each lock it opens, never breaking.
 *
 * A lock of no strength (0) is not one that Unlock
 * opens ("You can't unlock that!"), and a chest so made, once open, is not
 * one Magic Lock closes: a Khaldun puzzle chest, a youthful treasure chest.
 * A container that is not a chest by its look may be made one by marking
 * it `lockable` (a Malas mark container, which is a pouch or a heap of bones).
 *
 * A chest a player makes (a carpenter's chest or crate, a tinker's metal
 * box) is made lockable where its maker's Tinkering is up to it (from -5 to
 * 15, 500636; 500637 if not): it gets a key of its own, a copper one put
 * inside it, and its lock a strength by that Tinkering (four fifths of it,
 * less fourteen; tried from ten above that; hard to the strength and 49
 * more, at most 95). Its key locks and unlocks it (items/keys.ts).
 *
 * A tinker lays a dart, poison or explosion trap on such a chest, unlocked,
 * movable and untrapped, within two paces (game/crafting/crafting.ts): of a power of nine
 * for every ten points of the tinker's Tinkering. It does nothing until the
 * chest is locked again (1005639), and goes off only on one who picks the
 * lock, within three paces of it: a dart for 5 to 15 of physical harm a
 * level, an explosion 10 to 30 of fire a level, poison of the level less
 * one (at most lethal). Its key unlocks it unharmed, saying the trap is
 * disabled (501672) and, locked again, re-enabled (501673).
 *
 * Another system may refuse something with a chest (`refuse`, asked by
 * `refused`): opening it, picking it, opening it or taking its trap off by
 * magic; from Endless Journey a treasure chest's guardians and trap do so
 * (game/features/treasure-maps/forgotten-treasures.ts), and Magic Unlock is refused a treasure chest
 * past the second level (game/features/treasure-maps/index.ts).
 *
 * What a chest is, to the server, is a container. That it is locked or
 * trapped is kept on the chest itself, and is saved with it. Offered to the
 * rest of the game under the name "locks".
 */

/** Every graphic that is a chest: wooden boxes, crates, wooden and metal chests, metal boxes. */
export const CHESTS: readonly number[] = [
  0x09aa, 0x0e7d, 0x09a9, 0x0e7e, 0x0e3f, 0x0e3e, 0x0e3d, 0x0e3c, 0x0e42, 0x0e43, 0x09ab, 0x0e7c,
  0x0e40, 0x0e41, 0x09a8, 0x0e80,
];
/** How near whoever opens a trapped chest must be for it to hurt them: three paces, or one for a trap laid by the Magic Trap spell. */
const BLAST = 3;
const MAGIC_BLAST = 1;
const EXPLOSION = 0x36bd;
/** The copper key a chest made lockable is given. */
const COPPER_KEY = 0x100e;

/** What this system offers under the name "locks". */
export interface Locks {
  /** Whether something is a chest: a thing that can be locked and trapped, by its look or marked `lockable`. Not one that is worn, as a bank box is. */
  isChest(thing: Thing): boolean;
  isLocked(thing: Thing): boolean;
  /** How strong its lock is, for one that keys and picks open; nothing for a lock laid by magic, or for no lock. */
  lockStrength(thing: Thing): number | undefined;
  /**
   * Locks a chest: by magic, unless a strength is said; checked up to its hardest, if one is said, or fifty above its strength.
   * `required`, the Lockpicking it asks to try at all (and the Magery, four fifths less four, Unlock asks), where it is not ten above its strength: a dungeon's treasure chest's.
   */
  lock(chest: Thing, strength?: number, hardest?: number, required?: number): void;
  unlock(chest: Thing): void;
  /** Opens a lock by solving it (a puzzle chest's): unlocked, its opener known to Forensic Evaluation as a picker is, and the watchers told it is open. */
  solved(chest: Thing, by: Being): void;
  isTrapped(thing: Thing): boolean;
  /**
   * Lays a trap on a chest that does so much harm to whoever opens it, or, given a poison's level (0 lesser to 4 lethal), poisons them.
   * `magic` for one laid by the Magic Trap spell: it reaches one pace, not three, and is the only kind the Remove Trap spell lifts.
   */
  trap(chest: Thing, harm: number, poison?: number, magic?: boolean): void;
  /** Whether a chest's trap is one the Magic Trap spell laid. */
  isMagicTrap(thing: Thing): boolean;
  disarm(chest: Thing): void;
  /** The value of a chest's own key, where it was made lockable; nothing for one with none. */
  keyValueOf(chest: Thing): number | undefined;
  /** A chest a player has just made: lockable, with a key inside, if their Tinkering is up to it. */
  made(chest: Thing, by: Being): void;
  /** Why a tinker's trap cannot be laid on a thing now (the client's words by number), or nothing if it can. */
  trapProblem(chest: Thing | undefined, by: Being): number | undefined;
  /** Lays a tinker's trap on a chest, of a level (a tenth of the tinker's Tinkering): disabled until the chest is locked. */
  layTrap(chest: Thing, sort: TrapSort, level: number): void;
  /** Someone turns a key in a chest's lock: true if it was the chest's key, which locks or unlocks it. */
  turnKey(chest: Thing, keyValue: number, by: Being): boolean;
  /**
   * Someone opens a container, or tries to: a locked chest stays shut, a
   * trapped one goes off (hurting them if they are near enough), and
   * anything else is opened to them. True if it opened.
   */
  open(container: Thing, by: Being): boolean;
  /** Someone tries to pick a chest's lock with a lockpick. True if it gave way. */
  pick(chest: Thing, by: Being, tool: Thing): boolean;
  /** Has a system told when a lock is picked, or a pick fails (a treasure chest breaks something inside), or a trap goes off (a town's chest lays another), or a lock is opened by `unlock` (a Malas mark container locks itself again); or asked whether something may be done to a chest at all (`refuse`: an Endless Journey treasure chest's guardians, or its trap that only Remove Trap takes apart). */
  watch(hooks: Watcher): void;
  /**
   * Whether a system refuses someone something with a chest: opening it,
   * picking its lock, opening it by magic, taking its trap off by magic.
   * True if refused, and they have been told why.
   */
  refused(chest: Thing, by: Being, act: ChestAct): boolean;
}

/** What may be done to a chest that a system may refuse. */
export type ChestAct = 'open' | 'pick' | 'unlock' | 'untrap';

/** The sorts of trap a tinker lays on a chest. */
export type TrapSort = 'dart' | 'poison' | 'explosion';
const TRAP_SORTS: readonly TrapSort[] = ['dart', 'poison', 'explosion'];
/** How near whoever sets off a tinker's trap must be for it to reach them. */
const TRAP_REACH = 3;

type Watcher = {
  picked?(chest: Thing, by: Being): void;
  failed?(chest: Thing, by: Being): void;
  sprung?(chest: Thing, by: Being): void;
  unlocked?(chest: Thing): void;
  /** Why someone may not do something with a chest (the client's words by number, or words of the script's own), or nothing if they may. */
  refuse?(chest: Thing, by: Being, act: ChestAct): number | string | undefined;
};

export default system(
  'locks',
  ({ engine, provide, forbid }) => {
    const isChest = (thing: Thing): boolean =>
      thing.exists &&
      (CHESTS.includes(thing.graphic) || thing.data['lockable'] === true) &&
      !thing.holder?.worn().some((worn) => worn.thing.serial === thing.serial);
    const isLocked = (thing: Thing): boolean => thing.data['locked'] === true;
    const isTrapped = (thing: Thing): boolean => typeof thing.data['trap'] === 'number';
    const between = (low: number, high: number): number =>
      low + Math.floor(Math.random() * (high - low + 1));
    const keyValueOf = (chest: Thing): number | undefined =>
      typeof chest.data['keyValue'] === 'number' && chest.data['keyValue'] !== 0
        ? chest.data['keyValue']
        : undefined;
    const sortOf = (chest: Thing): TrapSort | undefined =>
      TRAP_SORTS.find((sort) => sort === chest.data['trapSort']);
    const clearTrap = (chest: Thing): void => {
      for (const key of ['trap', 'trapPoison', 'trapSort', 'trapLevel', 'trapOnPick', 'trapMagic'])
        chest.set(key, undefined);
    };
    /** Where a thing is, wherever it is: on the ground, or on whoever carries it. */
    const whereabouts = (
      thing: Thing,
    ): { map: number; x: number; y: number; z: number } | undefined => {
      const [lies, holder] = [thing.spot, thing.holder];
      if (holder) return { map: holder.map, x: holder.x, y: holder.y, z: holder.z };
      return lies && thing.map !== undefined
        ? { map: thing.map, x: lies.x, y: lies.y, z: lies.z ?? 0 }
        : undefined;
    };

    function refused(chest: Thing, by: Being, act: ChestAct): boolean {
      for (const watcher of watchers) {
        const why = watcher.refuse?.(chest, by, act);
        if (why === undefined) continue;
        if (typeof why === 'number') by.tellCliloc(why);
        else by.tell(why);
        return true;
      }
      return false;
    }

    function open(container: Thing, by: Being): boolean {
      if (isLocked(container)) {
        by.tell('It appears to be locked.');
        return false;
      }
      if (refused(container, by, 'open')) return false;
      const harm = container.data['trap'];
      if (typeof harm === 'number' && container.data['trapOnPick'] !== true) {
        // A trap is sprung once, whoever springs it and from wherever.
        const poison = container.data['trapPoison'];
        const reach = container.data['trapMagic'] === true ? MAGIC_BLAST : BLAST;
        clearTrap(container);
        const at = whereabouts(container);
        if (at && typeof poison !== 'number') engine.sparkle(at, EXPLOSION, 0x307);
        if (at && by.map === at.map && by.distanceTo(at) <= reach) {
          by.tell('You set off a trap!');
          if (typeof poison === 'number') by.poison(poison);
          else by.damage(harm);
        }
        for (const watcher of watchers) watcher.sprung?.(container, by);
        return false;
      }
      by.lookIn(container);
      return true;
    }

    const watchers: Watcher[] = [];

    /** A tinker's trap goes off in the face of one who picked the chest's lock. */
    function spring(chest: Thing, by: Being): void {
      const sort = sortOf(chest);
      const level = Number(chest.data['trapLevel'] ?? 0);
      const power = Number(chest.data['trap'] ?? 0);
      clearTrap(chest);
      const at = whereabouts(chest);
      if (!sort || !at) return;
      by.tellCliloc(502999); // You set off a trap!
      const near = by.map === at.map && by.distanceTo(at) <= TRAP_REACH;
      const combat = engine.service<{
        harm(target: Being, amount: number, kinds: Record<string, number>, from?: Being): void;
      }>('combat');
      const harm = (amount: number, kind: string): void =>
        combat ? combat.harm(by, amount, { [kind]: 100 }) : by.damage(amount);
      if (sort === 'explosion') {
        if (near) {
          harm(level > 0 ? between(10, 30) * level : power, 'fire');
          by.tellCliloc(503000, by, { hue: 0x2a }); // Your skin blisters from the heat!
        }
        engine.sparkle(at, EXPLOSION, 0x307);
      } else if (sort === 'dart') {
        if (near) {
          harm(level > 0 ? between(5, 15) * level : power, 'physical');
          by.tellCliloc(502998, by, { hue: 0x62 }); // A dart imbeds itself in your flesh!
        }
        engine.soundAt(at, 0x223);
      } else {
        if (near) {
          by.poison(Math.max(0, Math.min(4, level - 1)));
          by.tellCliloc(503004, by, { hue: 0x44 }); // You are enveloped in a noxious green cloud!
        }
        engine.sparkle(at, 0x113a, 0x231);
      }
      for (const watcher of watchers) watcher.sprung?.(chest, by);
    }

    /** A lockpick's try at a lock, once its moment is up. */
    function pick(chest: Thing, by: Being, tool: Thing): boolean {
      if (!isLocked(chest)) {
        by.tellCliloc(502069); // This does not appear to be locked
        return false;
      }
      const strength = chest.data['lockStrength'];
      if (typeof strength !== 'number' || strength === 0 || strength === -255) {
        by.tellCliloc(502073); // This lock cannot be picked by normal means
        return false;
      }
      if (refused(chest, by, 'pick')) return false;
      // A skeleton key adds to the skill for the attempt (pickBonus), and is spent a use at a time rather than broken.
      const bonus = typeof tool.data['pickBonus'] === 'number' ? tool.data['pickBonus'] : 0;
      const charged = typeof tool.data['uses'] === 'number';
      const spend = (): void => {
        if (!charged) return;
        const left = Number(tool.data['uses']) - 1;
        if (left <= 0) tool.remove();
        else tool.set('uses', left);
      };
      const skill = by.skill('Lockpicking') + bonus;
      const required =
        typeof chest.data['lockRequired'] === 'number' ? chest.data['lockRequired'] : strength + 10;
      if (skill < required) {
        by.tellCliloc(502072); // You don't see how that lock can be manipulated.
        return false;
      }
      const hardest =
        typeof chest.data['lockHardest'] === 'number' ? chest.data['lockHardest'] : strength + 50;
      if (
        by.checkSkill('Lockpicking', (skill - strength) / Math.max(1, hardest - strength), chest)
      ) {
        by.tellCliloc(502076); // The lock quickly yields to your skill.
        by.sound(0x4a);
        spend();
        chest.set('locked', undefined);
        // Who picked it is known to Forensic Evaluation until it is locked again.
        chest.set('pickedBy', { serial: by.serial, name: by.name });
        for (const watcher of watchers) watcher.picked?.(chest, by);
        // A tinker's trap waits for whoever picks the lock.
        if (isTrapped(chest) && chest.data['trapOnPick'] === true) spring(chest, by);
        return true;
      }
      // One time in four the pick breaks; a skeleton key never does, and spends a use only on a lock that gives way.
      if (!charged && Math.random() < 0.25) {
        by.tellCliloc(502074); // You broke the lockpick.
        by.sound(0x3a4);
        tool.consume(1);
      }
      by.tellCliloc(502075); // You are unable to pick the lock.
      for (const watcher of watchers) watcher.failed?.(chest, by);
      return false;
    }

    // Nothing is taken out of a locked chest, however it came to be in reach.
    forbid('lift', (_by, thing) => {
      for (let inside = thing.container; inside; inside = inside.container)
        if (isLocked(inside)) return 'It appears to be locked.';
      return undefined;
    });

    provide('locks', {
      isChest,
      isLocked,
      isTrapped,
      isMagicTrap: (thing) => isTrapped(thing) && thing.data['trapMagic'] === true,
      open,
      pick,
      watch: (hooks) => void watchers.push(hooks),
      refused,
      lockStrength: (thing) =>
        typeof thing.data['lockStrength'] === 'number' ? thing.data['lockStrength'] : undefined,
      lock(chest, strength, hardest, required) {
        chest.set('locked', true);
        chest.set('lockStrength', strength);
        chest.set('lockHardest', strength !== undefined ? hardest : undefined);
        chest.set('lockRequired', strength !== undefined ? required : undefined);
        chest.set('pickedBy', undefined);
      },
      unlock(chest) {
        const was = isLocked(chest);
        chest.set('locked', undefined);
        chest.set('lockStrength', undefined);
        chest.set('lockHardest', undefined);
        chest.set('lockRequired', undefined);
        if (was) for (const watcher of watchers) watcher.unlocked?.(chest);
      },
      solved(chest, by) {
        const was = isLocked(chest);
        chest.set('locked', undefined);
        chest.set('pickedBy', { serial: by.serial, name: by.name });
        if (was) for (const watcher of watchers) watcher.unlocked?.(chest);
      },
      trap(chest, harm, poison, magic) {
        clearTrap(chest);
        chest.set('trap', Math.max(1, Math.round(harm)));
        chest.set('trapMagic', magic ? true : undefined);
        chest.set(
          'trapPoison',
          poison !== undefined ? Math.max(0, Math.min(4, Math.round(poison))) : undefined,
        );
      },
      disarm(chest) {
        clearTrap(chest);
      },
      keyValueOf,
      made(chest, by) {
        if (!isChest(chest)) return;
        const tinkering = by.skill('Tinkering');
        if (!by.checkSkill('Tinkering', Math.min(1, Math.max(0, (tinkering + 5) / 20)), chest)) {
          by.tellCliloc(500637); // Your tinker skill was insufficient to make the item lockable.
          return;
        }
        by.tellCliloc(500636); // Your tinker skill was sufficient to make the item lockable.
        const value = 1 + Math.floor(Math.random() * 0xfffffffe);
        chest.set('keyValue', value);
        const level = Math.floor(tinkering * 0.8);
        // Its strength, tried from ten above it; never 0, which no pick opens.
        const strength = Math.min(95, level - 14 === 0 ? -1 : level - 14);
        chest.set('keyLock', { strength, hardest: Math.min(95, level + 35) });
        // A copper key, its own, inside it.
        const key = chest.add('key', 1);
        key?.set('keyValue', value);
        if (key) engine.setGraphic(key, COPPER_KEY);
      },
      trapProblem(chest, by) {
        if (!chest || !isChest(chest) || keyValueOf(chest) === undefined) return 1005638; // You can only trap lockable chests.
        const at = whereabouts(chest);
        if (!at || at.map !== by.map || by.distanceTo(at) > 2) return 500446; // That is too far away.
        if (!chest.movable) return 502944; // You cannot trap this item because it is locked down.
        if (isLocked(chest)) return 502943; // You can only trap an unlocked object.
        if (isTrapped(chest)) return 502945; // You can only place one trap on an object at a time.
        return undefined;
      },
      layTrap(chest, sort, level) {
        clearTrap(chest);
        chest.set('trap', Math.max(1, level * 9));
        chest.set('trapSort', sort);
        chest.set('trapLevel', level);
        chest.set('trapOnPick', true);
      },
      turnKey(chest, value, by) {
        if (keyValueOf(chest) !== value) return false;
        const trapped = isTrapped(chest) && chest.data['trapOnPick'] === true;
        if (isLocked(chest)) {
          chest.set('locked', undefined);
          chest.set('lockStrength', undefined);
          chest.set('lockHardest', undefined);
          by.tellCliloc(1048001, chest); // You unlock it.
          if (trapped) by.tellCliloc(501672, chest); // You disable the trap temporarily.  Lock it again to re-enable it.
          for (const watcher of watchers) watcher.unlocked?.(chest);
        } else {
          const lock = chest.data['keyLock'] as { strength?: number; hardest?: number } | undefined;
          chest.set('locked', true);
          chest.set('lockStrength', lock?.strength);
          chest.set('lockHardest', lock?.strength !== undefined ? lock.hardest : undefined);
          chest.set('pickedBy', undefined);
          by.tellCliloc(1048000, chest); // You lock it.
          if (trapped) by.tellCliloc(501673, chest); // You re-enable the trap.
        }
        return true;
      },
    } satisfies Locks);
  },
  'Locks and traps on chests.',
);
