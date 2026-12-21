import { system, type Being, type Spot, type Thing } from '@uojs/server/scripting';
import {
  AMOUNTS,
  FILLABLE_BOXES,
  FILLABLE_CONTENTS,
  type FillableContent,
  type Make,
} from './_fillable-contents.ts';
import type { Books } from '../items/books.ts';
import type { Beverages } from '../items/beverages.ts';
import type { Locks } from '../items/locks.ts';

/**
 * The towns' chests, crates, barrels and bookcases, which fill with what their
 * shop would keep and fill again when they are emptied, the same in every era: none of it waits
 * for Samurai Empire.
 *
 * The world's decoration (decoration.ts) places each one its files name
 * as a fillable container, and hands it here. It takes its content from the
 * nearest shopkeeper within sixty tiles whose content it is (a blacksmith's
 * crate fills with hammers, tongs, ingots and wire; a tavern's with ale, wine,
 * liquor and cider), as FillableContent.Acquire does, a provisioner within
 * reach counting before a nearer cobbler; or the content the decoration
 * file says (a guard post's chest, an inn's, a mill's). A bookcase is always
 * a library's. Where there is no such shopkeeper, it stays empty, and is tried
 * again every ten minutes (or at once with [checkfillables), as the
 * shopkeepers may be spawned after the decoration is.
 *
 * Each holds three to five things (a bookcase five), counting every one of a
 * pile. Given its content it takes one thing, or all it holds when the file
 * says its content; then, whenever it holds one less than its most, one more
 * comes five to thirty minutes later (a bookcase fills to its most at once),
 * for as long as it stands fixed on the ground and is not locked down or
 * secured in a house. The things are the content's, each by its
 * weight (_fillable-contents.ts), arrows two to six at a time and bandages
 * and lockpicks one to three.
 *
 * Each time it fills, a chest or crate that is not locked is locked again,
 * the harder the richer its content (by its level: a lock of strength -10,
 * 20 or 50, checked to forty above it, which the locks system picks), and
 * trapped: always for the richer contents, four times in five for the rest.
 * A trap poisons (the more likely the richer the content, and the stronger)
 * or explodes for ten to thirty a level, and may lay itself again once or
 * twice after it goes off (one time in four, and one in four again). Barrels
 * and bookcases are neither locked nor trapped.
 *
 * From High Seas a Felucca smith's, tailor's or carpenter's container may
 * hold one of Armor Refinement's components (Publish 81: "town shop
 * container stealables"), eight times in a hundred in place of a thing,
 * while it holds none (game/crafting/armour-refinement.ts).
 *
 * From Mondain's Legacy an empty barrel takes water and is a barrel of water until that is gone
 * (game/items/beverages.ts): it does not fill with wares meanwhile.
 *
 * Offered as "fillable-containers": `adopt` for the decoration, and what a
 * container holds for staff.
 */

/** What is kept on a fillable container, under "fillable". */
interface Fillable {
  /** Its kind: FillableLargeCrate, LibraryBookcase. */
  box: string;
  /** Its kind of content (_fillable-contents.ts), once it has one. */
  content?: string;
  most: number;
  /** How many more times its trap lays itself after it goes off. */
  traps?: number;
  /** When it next fills, by the wall clock (milliseconds), kept across a restart. */
  due?: number;
}

export interface FillableContainers {
  /** Takes on a fillable container the decoration has placed: its kind, and the content its file gives it, if any. */
  adopt(box: Thing, type: string, content?: string): void;
  /** Its content and how it stands, if it is a fillable container. */
  stateOf(box: Thing):
    | {
        box: string;
        content: string | undefined;
        most: number;
        holds: number;
        due: number | undefined;
      }
    | undefined;
  /** Gives every fillable container without content its content, where a shopkeeper is near: how many were tried, and how many still have none. */
  checkAll(): { count: number; failed: number };
}

const REACH = 60;
const MIN_MINUTES = 5;
const MAX_MINUTES = 30;
const RETRY = 600;
const between = (low: number, high: number): number =>
  low + Math.floor(Math.random() * (high - low + 1));
/** A creature's kind as the shopkeepers are keyed here: no spaces. */
const bare = (kind: string): string => kind.replaceAll(' ', '').toLowerCase();

const BY_VENDOR = new Map<string, string>();
for (const [type, content] of Object.entries(FILLABLE_CONTENTS))
  for (const vendor of content.vendors) BY_VENDOR.set(vendor, type);

export default system(
  'fillable-containers',
  ({ engine, shard, store, provide, use, every, after, command, onHandle }) => {
    const serials = (): number[] => store.get<number[]>('boxes') ?? [];
    /** When each container next fills, by the game's clock. */
    const due = new Map<number, number>();
    /** When a container without content was last tried. */
    const tried = new Map<number, number>();

    const stateOf = (box: Thing): Fillable | undefined => {
      const kept = box.data['fillable'];
      return kept && typeof kept === 'object' && typeof (kept as Fillable).box === 'string'
        ? (kept as Fillable)
        : undefined;
    };
    const save = (box: Thing, state: Fillable): void => box.set('fillable', { ...state });
    const contentOf = (state: Fillable): FillableContent | undefined =>
      state.content ? FILLABLE_CONTENTS[state.content] : undefined;
    const lockable = (state: Fillable): boolean => FILLABLE_BOXES[state.box]?.lockable ?? true;
    /** GetItemsCount: every one of a pile counts. */
    const holds = (box: Thing): number =>
      box.contents().reduce((sum, thing) => sum + thing.amount, 0);
    const where = (box: Thing): Required<Spot> | undefined =>
      box.spot && box.map !== undefined
        ? { map: box.map, x: box.spot.x, y: box.spot.y, z: box.spot.z ?? 0 }
        : undefined;

    /** The nearest shopkeeper within sixty tiles whose content there is; once a cobbler is the nearest, a provisioner further off is taken over it. */
    function acquire(at: Required<Spot>): string | undefined {
      let nearest: { kind: string; distance: number } | undefined;
      let content: string | undefined;
      for (const being of engine.beingsNear(at, REACH)) {
        if (being.isPlayer) continue;
        const kind = bare(being.kind);
        const type = BY_VENDOR.get(kind);
        if (!type) continue;
        const distance = Math.hypot(being.x - at.x, being.y - at.y);
        if (
          nearest &&
          distance > nearest.distance &&
          !(nearest.kind === 'cobbler' && kind === 'provisioner')
        )
          continue;
        nearest = { kind, distance };
        content = type;
      }
      return content;
    }

    /** One thing of an entry, made in the container. */
    function make(box: Thing, what: Make): void {
      if (typeof what === 'object' && 'book' in what) {
        const words = engine.decoration().books[what.book];
        const book = box.add(0x0fef + between(0, 1));
        if (book && words)
          use<Books>('books')?.write(book, {
            title: words.title,
            author: words.author,
            pages: words.pages.map((page) => [...page]),
            writable: false,
          });
        return;
      }
      if (typeof what === 'object') {
        const vessel = box.add(what.vessel);
        if (vessel) use<Beverages>('beverages')?.fill(vessel, what.drink, Number.MAX_SAFE_INTEGER);
        return;
      }
      const amounts = typeof what === 'string' ? AMOUNTS[what] : undefined;
      box.add(what, amounts ? between(amounts[0], amounts[1]) : 1);
    }

    /** FillableContent.Construct: an entry by its weight, and one of its things. */
    function construct(box: Thing, content: FillableContent): void {
      // A library book whose words this server lacks is not one to choose.
      const known = (what: Make): boolean =>
        typeof what !== 'object' ||
        !('book' in what) ||
        engine.decoration().books[what.book] !== undefined;
      const entries = content.entries
        .map(([weight, ...things]) => [weight, ...things.filter(known)] as const)
        .filter((entry) => entry.length > 1);
      let pick = Math.floor(Math.random() * entries.reduce((sum, [weight]) => sum + weight, 0));
      for (const [weight, ...things] of entries) {
        if (pick < weight) return make(box, things[Math.floor(Math.random() * things.length)]!);
        pick -= weight;
      }
    }

    function spawnCount(box: Thing, state: Fillable, all: boolean): number {
      const count = holds(box);
      if (FILLABLE_BOXES[state.box]?.library) return state.most - count;
      if (count >= state.most) return 0;
      return all ? state.most - count : 1;
    }

    /** ResetTrap: poison the more likely the richer the content, else an explosion; ten to thirty a level. */
    function resetTrap(box: Thing, content: FillableContent): void {
      const locks = use<Locks>('locks');
      const harm = content.level * between(10, 30);
      if (content.level > Math.floor(Math.random() * 5))
        locks?.trap(box, harm, Math.max(0, Math.min(4, content.level - 1)));
      else locks?.trap(box, harm);
    }

    /** Respawn: fills it (all it holds, or one), locks and traps it, and looks to when it fills next. */
    function respawn(box: Thing, all: boolean): void {
      due.delete(box.serial);
      const state = stateOf(box);
      const content = state && contentOf(state);
      if (!state || !content || !box.exists || box.data['water'] !== undefined) return;
      const count = spawnCount(box, state, all);
      // From High Seas a Felucca smith's, tailor's or carpenter's container may hold one of Armor Refinement's
      // components (Publish 81), eight times in a hundred in place of a thing, while it holds none.
      const refinement = use<{ roll(into: Thing, rolls: number, chance: number): boolean }>(
        'armour-refinement',
      );
      let component =
        !!refinement &&
        box.map === 0 &&
        ['Blacksmith', 'Clothier', 'Carpenter'].includes(state.content ?? '') &&
        !box.contents().some((thing) => thing.kind === 'refinement component');
      for (let i = 0; i < count; i++) {
        if (component && refinement?.roll(box, 1, 0.08)) {
          component = false;
          continue;
        }
        construct(box, content);
      }
      const next = { ...state };
      delete next.due;
      const locks = use<Locks>('locks');
      if (lockable(state) && locks) {
        if (!locks.isLocked(box)) {
          const difficulty = (content.level - 1) * 30;
          locks.lock(box, difficulty - 10, difficulty + 30);
        }
        if (content.level > 1 || Math.random() < 0.8) {
          resetTrap(box, content);
          next.traps = Math.random() < 0.25 ? (Math.random() < 0.25 ? 3 : 2) : 1;
        } else {
          locks.disarm(box);
          delete next.traps;
        }
      }
      save(box, next);
      checkRespawn(box);
    }

    /** CheckRespawn: when it holds one less than its most, it fills again in five to thirty minutes; while it does not, it does not. */
    function checkRespawn(box: Thing): void {
      const state = stateOf(box);
      if (!state) return;
      const may =
        contentOf(state) !== undefined &&
        box.exists &&
        holds(box) <= state.most - 1 &&
        box.data['water'] === undefined &&
        !box.movable &&
        box.container === undefined &&
        box.data['lockedDown'] === undefined &&
        box.data['secure'] === undefined;
      if (may) {
        if (due.has(box.serial)) return;
        const seconds = between(MIN_MINUTES, MAX_MINUTES) * 60;
        due.set(box.serial, engine.now() + seconds);
        save(box, { ...state, due: Date.now() + seconds * 1000 });
      } else if (due.has(box.serial) || state.due !== undefined) {
        due.delete(box.serial);
        const next = { ...state };
        delete next.due;
        save(box, next);
      }
    }

    /** AcquireContent: from the shopkeepers near it; a bookcase is a library's. */
    function acquireContent(box: Thing): void {
      const state = stateOf(box);
      const at = where(box);
      if (!state || state.content || !at) return;
      tried.set(box.serial, engine.now());
      const content = FILLABLE_BOXES[state.box]?.library ? 'Library' : acquire(at);
      if (!content) return;
      save(box, { ...state, content });
      respawn(box, false);
    }

    function adopt(box: Thing, type: string, content?: string): void {
      const kind = FILLABLE_BOXES[type];
      if (!kind || stateOf(box)) return;
      save(box, { box: type, most: kind.most ?? between(3, 5) });
      store.set('boxes', [...serials().filter((one) => one !== box.serial), box.serial]);
      if (content && FILLABLE_CONTENTS[content]) {
        // The Content setter: what it holds is thrown out, and it fills all at once.
        for (const thing of box.contents()) thing.remove();
        save(box, { ...stateOf(box)!, content });
        respawn(box, true);
      } else acquireContent(box);
    }

    /** Looks over every container: gone ones forgotten, those without content tried again now and then, the rest with their next filling known. */
    function review(): void {
      const kept: number[] = [];
      for (const serial of serials()) {
        const box = shard.thing(serial);
        const state = box?.exists ? stateOf(box) : undefined;
        if (!box || !state) {
          due.delete(serial);
          continue;
        }
        kept.push(serial);
        if (!state.content) {
          if (engine.now() - (tried.get(serial) ?? -Infinity) >= RETRY) acquireContent(box);
          continue;
        }
        // After a restart, a filling that was coming comes when it was due.
        if (!due.has(serial) && state.due !== undefined)
          due.set(serial, engine.now() + Math.max(0, (state.due - Date.now()) / 1000));
        checkRespawn(box);
      }
      if (kept.length !== serials().length) store.set('boxes', kept);
    }

    every(30, () => {
      const now = engine.now();
      for (const [serial, at] of [...due]) {
        if (at > now) continue;
        const box = shard.thing(serial);
        if (box?.exists) respawn(box, false);
        else due.delete(serial);
      }
    });
    every(RETRY, review);
    after(1, review);

    // OnItemRemoved: something taken out may start the next filling.
    onHandle((_by, _thing, how, from) => {
      if (how !== 'lift' || !from || !stateOf(from)) return;
      // Asked once it has left the container.
      after(0, () => {
        if (from.exists) checkRespawn(from);
      });
    });

    // ExecuteTrap: a trap that has gone off lays itself again while it has more. (Asked once every system has started: the locks start after this.)
    after(0, () =>
      use<Locks>('locks')?.watch({
        sprung(chest) {
          const state = stateOf(chest);
          const content = state && contentOf(state);
          if (!state || !content) return;
          const left = (state.traps ?? 1) - 1;
          save(chest, { ...state, traps: Math.max(0, left) });
          if (left > 0) resetTrap(chest, content);
        },
      }),
    );

    function checkAll(): { count: number; failed: number } {
      let count = 0;
      let failed = 0;
      for (const serial of serials()) {
        const box = shard.thing(serial);
        const state = box?.exists ? stateOf(box) : undefined;
        if (!box || !state || state.content) continue;
        count++;
        acquireContent(box);
        if (!stateOf(box)?.content) failed++;
      }
      return { count, failed };
    }

    command('checkfillables', {
      access: 'admin',
      usage: 'checkfillables',
      help: 'gives every town chest, crate, barrel and bookcase without content the content of the shopkeepers near it',
      run(by: Being) {
        const { count, failed } = checkAll();
        by.tell(`Fixed ${count} fillable containers, while ${failed} failed.`);
      },
    });

    provide('fillable-containers', {
      adopt,
      checkAll,
      stateOf(box) {
        const state = stateOf(box);
        if (!state) return undefined;
        const at = due.get(box.serial);
        return {
          box: state.box,
          content: state.content,
          most: state.most,
          holds: holds(box),
          due: at,
        };
      },
    } satisfies FillableContainers);
  },
  "The towns' chests, crates, barrels and bookcases, filled with what their shops keep and filled again when emptied.",
);
