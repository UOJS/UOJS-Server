import { system, type Being, type ResistKind, type Spot, type Thing } from '@uojs/server/scripting';
import { Sheet, previews, windowKind } from '../_ui/index.ts';
import type { Locks } from './locks.ts';

/**
 * Khaldun's puzzle chests: the golden metal chests and the
 * strong box the world's decoration places in the dungeon (game/world/decoration.ts
 * hands each one here), in every era.
 *
 * A puzzle chest is locked by a lock with no strength: no lockpick picks it
 * and no Unlock opens it. Used while locked, it shows its puzzle: five
 * pedestals, each to be given one of eight coloured cylinders (a colour may
 * be used more than once), chosen by the round button under a pedestal and
 * the cylinder's button at the side; the last guess this person made is
 * shown, for an hour. Lockpicking gives hints: from 60, one of the colours
 * used in some slot other than the first; from 70, two; from 80, the first
 * slot's colour and one other, from 90 two others and from 100 three.
 *
 * Submitting the right five, standing within two tiles, unlocks the chest
 * and opens it to them, and every guess is forgotten. A wrong one tells
 * them how many colours are in the right place and how many are right but
 * in the wrong place, and hurts them, one of four ways alike: a toxic
 * vapour (a regular poison), searing heat (10 to 40 fire), a blade (10 to
 * 40 physical) or lightning (10 to 40 energy); before Age of Shadows each is
 * plain harm.
 *
 * Its treasure: 600 to 900 gold, nine gems, one time in five a bag with
 * fifty of each reagent, and two pieces of arms. Before Age of Shadows each
 * is a weapon, armour or a shield of any magic level alike; from it, a
 * weapon, armour, a shield or a jewel with properties as these chests give
 * them (one
 * time in fifteen two to six properties of 20 to 70, and so on down to one
 * of 10 to 20). Ten to sixty-nine minutes after it is opened it locks
 * again, empty of what was left in it, with new treasure and a new puzzle.
 *
 * A reset's time is kept across a restart, not started afresh after one.
 * The arms may be a hat: plain before Age of Shadows, with
 * properties from it (magic-items.ts).
 *
 * From Endless Journey the Cylinder Trap Training Kit (Publish 105,
 * game/features/treasure-maps/forgotten-treasures.ts) is this puzzle with no chest and no harm: its
 * hints are the fewer the more Remove Trap one has ("Fewer hints are given
 * as skill rises"; as 100 Lockpicking's below 50, 80's below 80, 60's below
 * 100, and none at it), and solving it is told and a new one set.
 *
 * Offered as "puzzle-chests": `adopt` for the decoration, `use`, and `train` for the kit.
 */

/** The cylinders: the eight colours by graphic, in the order of the window's buttons; and the empty slot. */
export const CYLINDERS: readonly number[] = [
  0x186f, 0x186a, 0x186b, 0x186c, 0x186d, 0x186e, 0x1869, 0x1870,
];
const NONE = 0x0e73;
const SLOTS = 5;
const HINTS = 3;
/** How long a wrong guess is remembered, in milliseconds. */
const GUESS_KEPT = 60 * 60 * 1000;
const REAGENTS = [
  'black pearl',
  'bloodmoss',
  'garlic',
  'ginseng',
  'mandrake root',
  'nightshade',
  "spiders' silk",
  'sulfurous ash',
];
const GEMS = [
  'amber',
  'amethyst',
  'citrine',
  'diamond',
  'emerald',
  'ruby',
  'sapphire',
  'star sapphire',
  'tourmaline',
];
/** The windows' kinds, so the puzzle and its answer may be open together. */
const PUZZLE_WINDOW = 0x7c60;
const STATUS_WINDOW = 0x7c61;
windowKind(PUZZLE_WINDOW, import.meta.url, "a puzzle chest's lock");
windowKind(STATUS_WINDOW, import.meta.url, "a puzzle chest's wrong guess");

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (least: number, most: number): number => least + random(most - least + 1);

/** What is kept on a puzzle chest, under "puzzle". */
interface Puzzle {
  solution: number[];
  hints: number[];
  /** Each one's last wrong guess, by serial, and when (by the wall clock). */
  guesses: Record<string, { cylinders: number[]; when: number }>;
  /** When it locks again with new treasure, by the wall clock (milliseconds), once opened. */
  due?: number;
}

interface MagicItems {
  make(
    into: Thing,
    magic: { properties: number; intensity: readonly [number, number] },
    killer?: Being,
    exact?: boolean,
  ): Thing | undefined;
  /** Before Age of Shadows: a treasure chest's arms. */
  treasure?(into: Thing): Thing | undefined;
}
interface Combat {
  harm(
    target: Being,
    amount: number,
    kinds: Partial<Record<ResistKind, number>>,
    from?: Being,
  ): void;
}

export interface PuzzleChests {
  /** Makes a chest a puzzle chest: filled, locked and given its puzzle. */
  adopt(chest: Thing): void;
  /** Someone uses a puzzle chest: its puzzle while it is locked, else it opens. */
  use(chest: Thing, by: Being): void;
  /** Empties it and locks it again with new treasure and a new puzzle. */
  reset(chest: Thing): void;
  /** Its puzzle: the right cylinders, by graphic, and the hints. */
  puzzleOf(chest: Thing): { solution: number[]; hints: number[] } | undefined;
  /** A trap training kit's puzzle for someone, its hints by their Remove Trap; solved, `solved` is told and a new one set. */
  train(kit: Thing, by: Being, solved: () => void): void;
}

/** The hints a training kit gives by Remove Trap, as the Lockpicking they would be a chest's. */
const trainingHints = (removeTrap: number): number =>
  removeTrap < 50 ? 100 : removeTrap < 80 ? 80 : removeTrap < 100 ? 60 : 0;

// ---- the windows ------------------------------------------------------------

/** What the puzzle's window shows: the guess being made and the pedestal chosen, the hints the skill gives, and the last wrong guess. */
interface PuzzleView {
  guess: readonly number[];
  chosen: number;
  /** The skill its hints are by (Lockpicking, or a kit's from Remove Trap): 60 and up gives some. */
  hints: number;
  /** The right first cylinder, and colours used in some other slot. */
  first: number;
  unknown: readonly number[];
  last?: readonly number[];
}

/** What its buttons stand for: a cylinder, by its place among the eight, or the guess submitted. */
type PuzzlePress = { cylinder: number } | 'submit';

/** The pedestals' round buttons, by name. */
const PEDESTALS = Array.from({ length: SLOTS }, (_, i) => `p${i}`);

/** A cylinder in the window: a colour, or the empty slot a little to the right. */
const cylinder = <T>(sheet: Sheet<T>, x: number, y: number, look: number): Sheet<T> =>
  look === NONE ? sheet.item(x + 9, y, NONE) : sheet.item(x, y, look);

/** The puzzle's window, as the game sends it. */
function puzzleSheet(view: PuzzleView): Sheet<PuzzlePress> {
  const sheet = new Sheet<PuzzlePress>({
    width: 530,
    height: 420,
    frame: 0,
    kind: PUZZLE_WINDOW,
    at: [50, 50],
  })
    .panel(25, 0, 500, 410, 0x53)
    .picture(62, 20, 0x67)
    .cliloc(80, 36, 110, 70, 1018309, { back: true }) // A Puzzle Lock
    // Correctly choose the sequence of cylinders needed to open the latch.  Each cylinder may potentially be used more than once.  Beware!  A false attempt could be deadly!
    .cliloc(214, 26, 270, 90, 1018310, { back: true, scroll: true });
  CYLINDERS.forEach((look, i) => {
    const [x, y] = [i < 4 ? 62 : 451, 130 + (i % 4) * 50];
    sheet.panel(x, y, 30, 30, 0x13ec);
    cylinder(sheet, x - 7, y + 10, look).button(
      i < 4 ? x + 38 : x - 26,
      y + 9,
      { cylinder: i },
      [0x13a8, 0x4b9],
    );
  });
  const skill = view.hints;
  if (skill >= 60) {
    sheet
      .cliloc(160, 125, 230, 24, 1018308) // Lockpicking hint:
      .panel(159, 150, 230, 95, 0x13ec);
    if (skill >= 80) {
      sheet.cliloc(165, 157, 200, 40, 1018312); // In the first slot:
      cylinder(sheet, 350, 165, view.first);
      sheet.cliloc(165, 197, 200, 40, 1018313); // Used in unknown slot:
      cylinder(sheet, 350, 200, view.unknown[0]!);
      if (skill >= 90) cylinder(sheet, 350, 212, view.unknown[1]!);
      if (skill >= 100) cylinder(sheet, 350, 224, view.unknown[2]!);
    } else {
      sheet.cliloc(165, 157, 200, 40, 1018313); // Used in unknown slot:
      cylinder(sheet, 350, 160, view.unknown[0]!);
      if (skill >= 70) cylinder(sheet, 350, 172, view.unknown[1]!);
    }
  }
  if (view.last) {
    sheet
      .cliloc(127, 249, 170, 20, 1018311) // Thy previous guess:
      .panel(290, 247, 115, 25, 0x13ec);
    view.last.forEach((look, i) => cylinder(sheet, 281 + i * 22, 254, look));
  }
  view.guess.forEach((look, i) => {
    const x = 140 + i * 55;
    const y = 270;
    sheet
      .item(x, y, 0xb10)
      .item(x - 23, y + 12, 0xb12)
      .item(x + 23, y + 12, 0xb13)
      .item(x, y + 23, 0xb11);
    if (look !== NONE) cylinder(sheet.item(x, y + 2, 0x51a), x - 1, y + 19, look);
    else sheet.item(x, y + 2, 0x521);
    sheet.radio(x + 7, y + 65, PEDESTALS[i]!, { on: i === view.chosen, art: [0x867, 0x86a] });
  });
  return sheet.button(258, 370, 'submit', [0xfa5, 0xfa7]);
}

/** How near a wrong guess came, beside the puzzle (a kind of its own): OKAY closes it. */
function statusSheet(cylinders: number, colours: number): Sheet<'okay'> {
  return new Sheet<'okay'>({ width: 330, height: 420, frame: 0, kind: STATUS_WINDOW, at: [50, 50] })
    .panel(15, 250, 305, 163, 0x53)
    .panel(28, 265, 280, 133, 0xbb8)
    .cliloc(35, 271, 270, 24, 1018314) // Thou hast failed to solve the puzzle!
    .cliloc(35, 297, 250, 24, 1018315) // Correctly placed colors:
    .text(285, 297, String(cylinders), 0x44)
    .cliloc(35, 323, 250, 24, 1018316) // Used colors in wrong slots:
    .text(285, 323, String(colours), 0x44)
    .button(152, 369, 'okay', [0xfa5, 0xfa7]);
}

const EMPTY = Array.from({ length: SLOTS }, () => NONE);
const SAMPLE = { first: CYLINDERS[2]!, unknown: [CYLINDERS[5]!, CYLINDERS[0]!, CYLINDERS[7]!] };
previews(
  'puzzle chest lock',
  {
    'no hints': () => puzzleSheet({ ...SAMPLE, guess: EMPTY, chosen: 0, hints: 0 }),
    'a guess under way, 70 Lockpicking': () =>
      puzzleSheet({
        ...SAMPLE,
        guess: [CYLINDERS[1]!, CYLINDERS[4]!, NONE, NONE, NONE],
        chosen: 2,
        hints: 70,
      }),
    'every hint, and the last guess': () =>
      puzzleSheet({
        ...SAMPLE,
        guess: EMPTY,
        chosen: 0,
        hints: 100,
        last: [CYLINDERS[2]!, CYLINDERS[3]!, CYLINDERS[3]!, NONE, CYLINDERS[6]!],
      }),
  },
  {
    description: "Khaldun's puzzle chests, and the trap kit's cylinders: five pedestals to fill.",
    file: import.meta.url,
  },
);
previews(
  'puzzle chest wrong guess',
  { 'two placed, one elsewhere': () => statusSheet(2, 1) },
  { description: 'How near a wrong guess at a puzzle chest came.', file: import.meta.url },
);

export default system(
  'puzzle-chests',
  ({ engine, shard, store, provide, use, every, after }) => {
    const serials = (): number[] => store.get<number[]>('chests') ?? [];
    const puzzleOf = (chest: Thing): Puzzle | undefined =>
      chest.data['puzzle'] as Puzzle | undefined;
    const save = (chest: Thing, puzzle: Puzzle): void => chest.set('puzzle', puzzle);
    const locks = (): Locks | undefined => use<Locks>('locks');
    /** When each opened chest locks again, in the engine's seconds. */
    const due = new Map<number, number>();
    /** Each one's answer window, to be taken away when the puzzle is shown again. */
    const statusShown = new Map<number, () => void>();

    /** The hints: three of the colours of the last four slots, each slot once. */
    function hintsFor(solution: readonly number[]): number[] {
      const rest = solution.slice(1);
      const hints: number[] = [];
      for (let i = 0; i < HINTS && rest.length > 0; i++)
        hints.push(rest.splice(random(rest.length), 1)[0]!);
      return hints;
    }

    /** For a puzzle chest's arms: how many properties, and how strong. */
    function chestMagic(): { properties: number; intensity: readonly [number, number] } {
      const roll = random(15);
      if (roll < 1) return { properties: between(2, 6), intensity: [20, 70] };
      if (roll < 3) return { properties: between(2, 4), intensity: [20, 50] };
      if (roll < 6) return { properties: between(2, 3), intensity: [20, 40] };
      if (roll < 10) return { properties: between(1, 2), intensity: [10, 30] };
      return { properties: 1, intensity: [10, 20] };
    }

    /** New treasure, and a new puzzle. */
    function fill(chest: Thing): void {
      chest.add('gold', between(600, 900));
      const gems = new Map<string, number>();
      for (let i = 0; i < 9; i++) {
        const gem = GEMS[random(GEMS.length)]!;
        gems.set(gem, (gems.get(gem) ?? 0) + 1);
      }
      for (const [gem, count] of gems) chest.add(gem, count);
      if (Math.random() < 0.2) {
        const bag = chest.add('bag', 1);
        for (const reagent of REAGENTS) bag?.add(reagent, 50);
      }
      const magic = use<MagicItems>('magic-items');
      for (let i = 0; i < 2; i++) {
        if (engine.era.atLeast('aos')) magic?.make(chest, chestMagic(), undefined, true);
        else magic?.treasure?.(chest);
      }
      // From Endless Journey, while the Treasures of Khaldun run, the rarer things of its hidden chests too, at better odds (game/features/treasures-of-khaldun/index.ts).
      use<{ puzzleFilled(chest: Thing): void }>('treasures-of-khaldun')?.puzzleFilled(chest);
      const solution = Array.from({ length: SLOTS }, () => CYLINDERS[random(CYLINDERS.length)]!);
      save(chest, { solution, hints: hintsFor(solution), guesses: {} });
    }

    function reset(chest: Thing): void {
      due.delete(chest.serial);
      for (const thing of chest.contents()) thing.remove();
      fill(chest);
      // A lock of no strength: not picked, not opened by magic.
      locks()?.lock(chest, 0);
    }

    function adopt(chest: Thing): void {
      store.set('chests', [...serials().filter((one) => one !== chest.serial), chest.serial]);
      reset(chest);
    }

    /** Opened: it locks again, empty, with new treasure, ten to sixty-nine minutes on. */
    function opened(chest: Thing): void {
      const seconds = (10 + random(60)) * 60;
      due.set(chest.serial, engine.now() + seconds);
      const puzzle = puzzleOf(chest);
      if (puzzle) save(chest, { ...puzzle, due: Date.now() + seconds * 1000 });
    }

    const where = (thing: Thing): Required<Spot> | undefined =>
      thing.spot && thing.map !== undefined
        ? { map: thing.map, x: thing.spot.x, y: thing.spot.y, z: thing.spot.z ?? 0 }
        : undefined;
    const lastGuess = (puzzle: Puzzle, by: Being): number[] | undefined => {
      const guess = puzzle.guesses[String(by.serial)];
      return guess && Date.now() - guess.when <= GUESS_KEPT ? guess.cylinders : undefined;
    };

    function showPuzzle(
      chest: Thing,
      by: Being,
      guess: number[],
      chosen: number,
      solved?: () => void,
    ): void {
      const puzzle = puzzleOf(chest);
      if (!puzzle) return;
      statusShown.get(by.serial)?.();
      statusShown.delete(by.serial);
      const hints = solved ? trainingHints(by.skill('Remove Trap')) : by.skill('Lockpicking');
      const last = lastGuess(puzzle, by);
      const view: PuzzleView = {
        guess,
        chosen,
        hints,
        first: puzzle.solution[0]!,
        unknown: puzzle.hints,
        ...(last ? { last } : {}),
      };
      puzzleSheet(view).showThen(by, (answer) => {
        if (!answer || !chest.exists) return;
        if (by.dead) return by.tellCliloc(1019048); // I am dead and cannot do that.
        const at = where(chest);
        // A kit is worked in the pack; a chest from within two tiles.
        const near = solved
          ? by.pack !== undefined && chest.isWithin(by.pack)
          : at !== undefined && by.map === at.map && by.distanceTo(at) <= 2;
        if (!by.isStaff && !near) return by.tellCliloc(500446, by, { hue: 0x3b2 }); // That is too far away.
        if (answer.pressed === 'submit') return submit(chest, by, guess, solved);
        const slot = PEDESTALS.findIndex((name) => answer.on(name));
        if (slot < 0) return;
        const next = [...guess];
        next[slot] = CYLINDERS[answer.pressed.cylinder] ?? NONE;
        showPuzzle(chest, by, next, slot, solved);
      });
    }

    /** How many are right in their place, and how many more are of a colour used elsewhere. */
    function matches(
      guess: readonly number[],
      solution: readonly number[],
    ): { cylinders: number; colours: number } {
      let colours = 0;
      const placed = guess.map((look, i) => look === solution[i]);
      const used = [...placed];
      const cylinders = placed.filter(Boolean).length;
      guess.forEach((look, i) => {
        if (placed[i]) return;
        for (let j = 0; j < solution.length; j++) {
          if (look === solution[j] && !used[j]) {
            colours++;
            used[j] = true;
          }
        }
      });
      return { cylinders, colours };
    }

    function submit(chest: Thing, by: Being, guess: readonly number[], solved?: () => void): void {
      const puzzle = puzzleOf(chest);
      if (!puzzle) return;
      const { cylinders, colours } = matches(guess, puzzle.solution);
      if (cylinders === SLOTS && solved) {
        // A kit: told, and a new puzzle set.
        newPuzzle(chest);
        return solved();
      }
      if (cylinders === SLOTS) {
        // Solved: open, its picker known, every guess forgotten; then shown to them.
        const was = locks()?.isLocked(chest) === true;
        chest.set('locked', undefined);
        chest.set('pickedBy', { serial: by.serial, name: by.name });
        save(chest, { ...puzzle, guesses: {} });
        if (was) opened(chest);
        by.lookIn(chest);
        return;
      }
      save(chest, {
        ...puzzle,
        guesses: {
          ...puzzle.guesses,
          [String(by.serial)]: { cylinders: [...guess], when: Date.now() },
        },
      });
      statusShown.set(
        by.serial,
        statusSheet(cylinders, colours).showThen(by, () => statusShown.delete(by.serial)),
      );
      // A kit's wrong guess resets it and harms nobody.
      if (solved) return by.tellCliloc(1159013); // You fail to disarm the trap and reset it.
      hurt(by);
    }

    /** A new puzzle, its guesses forgotten. */
    function newPuzzle(chest: Thing): void {
      const solution = Array.from({ length: SLOTS }, () => CYLINDERS[random(CYLINDERS.length)]!);
      save(chest, { solution, hints: hintsFor(solution), guesses: {} });
    }

    function train(kit: Thing, by: Being, solved: () => void): void {
      if (!puzzleOf(kit)) newPuzzle(kit);
      const puzzle = puzzleOf(kit)!;
      showPuzzle(
        kit,
        by,
        [...(lastGuess(puzzle, by) ?? Array.from({ length: SLOTS }, () => NONE))],
        0,
        solved,
      );
    }

    /** The hurt of a wrong guess: one of four, alike. */
    function hurt(by: Being): void {
      const harm = (amount: number, kind: ResistKind): void => {
        if (engine.era.atLeast('aos')) use<Combat>('combat')?.harm(by, amount, { [kind]: 100 });
        else by.damage(amount);
      };
      const here = { map: by.map, x: by.x, y: by.y, z: by.z };
      switch (random(4)) {
        case 0:
          engine.sparkle(here, 0x113a, 0x231);
          by.tellCliloc(1010523, by, { hue: 0x44 }); // A toxic vapor envelops thee.
          by.poison(1);
          break;
        case 1:
          engine.sparkle(here, 0x3709, 0x54);
          by.tellCliloc(1010524, by, { hue: 0xee }); // Searing heat scorches thy skin.
          harm(between(10, 40), 'fire');
          break;
        case 2:
          by.sound(0x223);
          by.tellCliloc(1010525, by, { hue: 0x62 }); // Pain lances through thee from a sharp metal blade.
          harm(between(10, 40), 'physical');
          break;
        default:
          engine.bolt(by, 0x29);
          by.tellCliloc(1010526, by, { hue: 0xda }); // Lightning arcs through thy body.
          harm(between(10, 40), 'energy');
      }
    }

    function useChest(chest: Thing, by: Being): void {
      const chests = locks();
      if (!puzzleOf(chest) || !chests?.isLocked(chest)) {
        if (chests) chests.open(chest, by);
        else by.lookIn(chest);
        return;
      }
      // Locked: the puzzle, with their last guess set out to begin from.
      const puzzle = puzzleOf(chest)!;
      showPuzzle(
        chest,
        by,
        [...(lastGuess(puzzle, by) ?? Array.from({ length: SLOTS }, () => NONE))],
        0,
      );
    }

    // ---- locking again ----------------------------------------------------------

    /** Looks over every chest: gone ones forgotten; after a restart, a reset that was coming comes when it was due. */
    function review(): void {
      const kept: number[] = [];
      for (const serial of serials()) {
        const chest = shard.thing(serial);
        const puzzle = chest?.exists ? puzzleOf(chest) : undefined;
        if (!chest || !puzzle) {
          due.delete(serial);
          continue;
        }
        kept.push(serial);
        if (!due.has(serial) && puzzle.due !== undefined && locks()?.isLocked(chest) !== true)
          due.set(serial, engine.now() + Math.max(0, (puzzle.due - Date.now()) / 1000));
      }
      if (kept.length !== serials().length) store.set('chests', kept);
    }

    every(30, () => {
      const now = engine.now();
      for (const [serial, at] of [...due]) {
        if (at > now) continue;
        const chest = shard.thing(serial);
        if (chest?.exists && puzzleOf(chest)) reset(chest);
        else due.delete(serial);
      }
    });
    every(600, review);
    after(1, review);

    provide('puzzle-chests', {
      adopt,
      reset,
      use: useChest,
      train,
      puzzleOf: (chest) => {
        const puzzle = puzzleOf(chest);
        return puzzle && { solution: [...puzzle.solution], hints: [...puzzle.hints] };
      },
    } satisfies PuzzleChests);
  },
  "Khaldun's puzzle chests: the coloured cylinders' puzzle, with hints by Lockpicking, harm for a wrong guess, and treasure that comes again.",
);
