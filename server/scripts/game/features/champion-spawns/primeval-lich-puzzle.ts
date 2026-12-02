import { item, system, type Being, type Thing } from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';
import { CHAMPION_LOOT } from './_artifacts.ts';
import type { ChampionSpawns } from './index.ts';

/**
 * The Primeval Lich's lever puzzle, from Stygian Abyss on: while the Lich's
 * champion spawn runs in the Lands of the Lich on Felucca, eight levers stand
 * in a row north of its altar (red, white, black and blue to the west; purple,
 * green, gold and pink to the east). Six of them, in an order drawn afresh as
 * the spawn starts, are the puzzle; the other two are snares.
 *
 * Each lever pulled flips. A snare sends whoever pulled it among the spawn's
 * creatures, near the altar, and the levers fall back. The sixth of the
 * puzzle's levers pulled ends a try: "you got so many right" (1112378 and on,
 * by how many were in their place), and the levers fall back; all six right,
 * and the puzzle is solved, and anyone pulling a lever after is told it is
 * done (1112374) until the spawn starts again. Thirty seconds without a pull
 * and the levers fall back of themselves. The count of a try begins at its
 * first pull.
 *
 * Its solver is given one of six, each as likely: a scroll of transcendence
 * of a whole point in a skill of the era; a black bone container or a red
 * one (the heap of bones that holds things, in the hues of the black and red
 * levers); a gruesome standard; a bag of gems (one pile of each of the nine
 * gems, five a pile); or a piece of the spawn's decoration (the Lich's own
 * decorative artifacts, a mummified corpse).
 *
 * The levers come and go with the spawn; nobody places them. Told:
 * `champion.puzzle` when someone solves it.
 */

const FELUCCA = 0;
const ALTAR = { map: FELUCCA, x: 7000, y: 1004, z: -15 };
/** Each lever's spot and hue, west to east. */
const LEVERS: readonly [x: number, y: number, z: number, hue: number][] = [
  [6981, 977, -15, 1204], // red
  [6984, 977, -15, 1150], // white
  [6987, 977, -15, 1175], // black
  [6990, 977, -15, 1264], // blue
  [7009, 977, -15, 1275], // purple
  [7012, 977, -15, 1272], // green
  [7015, 977, -15, 1260], // gold
  [7018, 977, -15, 1166], // pink
];
const UP = 0x108c;
const PULLED = 0x108e;
const SKILL_SINCE: Readonly<Record<string, 'ml' | 'sa'>> = {
  Spellweaving: 'ml',
  Mysticism: 'sa',
  Imbuing: 'sa',
  Throwing: 'sa',
};

interface PuzzleState {
  /** The levers' serials, west to east. */
  levers: number[];
  /** Each lever's place in the order (1 to 6), or 0 for a snare, west to east. */
  codes: number[];
  /** The place in the order the next pull is for, from 1. */
  next: number;
  correct: number;
  /** Who solved it this run. */
  solvedBy?: number;
}

export interface LichPuzzle {
  pull(lever: Thing, by: Being): void;
  status(): { standing: boolean; solvedBy: string | null };
}

const puzzle = (thing: Thing | Being): LichPuzzle | undefined =>
  thing.engine.service<LichPuzzle>('primeval-lich-puzzle');

/** The heap of bones that holds things: the black and the red are the puzzle's rewards. */
const boneContainer = item('bone container', {
  name: 'a bone container',
  graphic: 0x0eca,
  since: 'sa',
  onUse: (container, by) => by.lookIn(container),
});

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
/** The six rewards, by name, each as likely. */
export const PUZZLE_REWARDS = [
  'scroll of transcendence',
  'black bone container',
  'red bone container',
  'gruesome standard',
  'bag of gems',
  'spawn decoration',
] as const;

const lever = item('lich puzzle lever', {
  name: 'a lever',
  graphic: UP,
  alsoGraphics: [PULLED],
  since: 'sa',
  onUse: (thing, by) => puzzle(by)?.pull(thing, by),
});

const lichPuzzle = system(
  'primeval-lich-puzzle',
  ({ engine, shard, store, provide, use, every, after }) => {
    const stateOf = (): PuzzleState | undefined => store.get<PuzzleState>('puzzle');
    const save = (state: PuzzleState | undefined): void =>
      state ? store.set('puzzle', state) : store.delete('puzzle');
    let resetTimer: (() => void) | undefined;

    const lichRunning = (): boolean =>
      engine.era.atLeast('sa') &&
      (use<ChampionSpawns>('champion-spawns')
        ?.status()
        .some((one) => one.id === 'lich' && one.active) ??
        false);

    function raise(): void {
      // Six of the eight in an order of their own; the other two are snares.
      const order = LEVERS.map((_, i) => i).sort(() => Math.random() - 0.5);
      const codes = LEVERS.map(() => 0);
      order.slice(0, 6).forEach((index, place) => (codes[index] = place + 1));
      const levers: number[] = [];
      for (const [x, y, z, hue] of LEVERS) {
        const spot = { map: FELUCCA, x, y, z };
        const made = shard.create('lich puzzle lever', spot);
        if (!made) continue;
        made.place(spot);
        made.setFixed(true);
        made.setHue(hue);
        levers.push(made.serial);
      }
      save({ levers, codes, next: 1, correct: 0 });
    }

    function takeDown(state: PuzzleState): void {
      resetTimer?.();
      resetTimer = undefined;
      for (const serial of state.levers) shard.thing(serial)?.remove();
      save(undefined);
    }

    function fallBack(): void {
      resetTimer?.();
      resetTimer = undefined;
      const state = stateOf();
      if (!state) return;
      for (const serial of state.levers) {
        const one = shard.thing(serial);
        if (one?.exists && one.graphic !== UP) {
          engine.setGraphic(one, UP);
          if (one.spot) engine.soundAt(one.spot, 0x3e8);
        }
      }
      save({ ...state, next: 1, correct: 0 });
    }

    // Levers left pulled when the world was saved fall back: the thirty seconds that would have dropped them are not kept.
    after(0, fallBack);

    every(2, () => {
      const state = stateOf();
      const running = lichRunning();
      if (running && !state) raise();
      else if (!running && state) takeDown(state);
    });

    function pull(thing: Thing, by: Being): void {
      const state = stateOf();
      const index = state?.levers.indexOf(thing.serial) ?? -1;
      if (!state || index < 0 || !lichRunning()) return;
      if (by.dead || !thing.spot || thing.map !== by.map || by.distanceTo(thing.spot) > 2)
        return by.tellCliloc(500446); // That is too far away.
      if (state.solvedBy !== undefined) return by.tellCliloc(1112374); // The puzzle has already been completed.
      engine.setGraphic(thing, thing.graphic === UP ? PULLED : UP);
      if (thing.spot) engine.soundAt(thing.spot, 0x3e8);
      const code = state.codes[index] ?? 0;
      if (code === 0) {
        // A snare: among the spawn's creatures, near the altar.
        for (let tries = 0; tries < 20; tries++) {
          const x = ALTAR.x + Math.floor(Math.random() * 41) - 20,
            y = ALTAR.y + Math.floor(Math.random() * 41) - 20;
          const z = engine.standableZ({ map: FELUCCA, x, y });
          if (z !== undefined && engine.teleport(by, { map: FELUCCA, x, y, z })) break;
        }
        by.sound(0x1fe);
        return fallBack();
      }
      const correct = state.correct + (code === state.next ? 1 : 0);
      resetTimer?.();
      resetTimer = after(30, fallBack);
      if (state.next < 6) return save({ ...state, next: state.next + 1, correct });
      by.tellCliloc(1112378 + correct);
      if (correct === 6) {
        save({ ...state, solvedBy: by.serial });
        const given = reward(by);
        engine.announce('champion.puzzle', {
          spawn: 'lich',
          by: engine.describe(by),
          reward: given,
        });
      }
      fallBack();
    }

    const give = (by: Being, what: string | number): Thing | undefined =>
      by.give(what, 1) ?? by.drop(what, 1);

    /** One of the six, each as likely. */
    function reward(by: Being): string {
      const which = PUZZLE_REWARDS[Math.floor(Math.random() * PUZZLE_REWARDS.length)]!;
      if (which === 'scroll of transcendence') {
        const skills = engine.skillNames().filter((name) => {
          const since = SKILL_SINCE[name];
          return !since || engine.era.atLeast(since);
        });
        const scroll = give(by, 'scroll of transcendence');
        scroll?.set('skill', skills[Math.floor(Math.random() * skills.length)]);
        scroll?.set('value', 1);
      } else if (which === 'black bone container' || which === 'red bone container') {
        const container = give(by, 'bone container');
        container?.rename(`a ${which}`);
        container?.setHue(which === 'black bone container' ? 1175 : 1204);
      } else if (which === 'gruesome standard') give(by, 0x0428);
      else if (which === 'bag of gems') {
        const bag = give(by, 'bag');
        bag?.rename('a bag of gems');
        for (const gem of GEMS) bag?.add(gem, 5);
      } else {
        const pieces = CHAMPION_LOOT['primeval lich']?.decorative ?? [];
        const piece = pieces[Math.floor(Math.random() * pieces.length)];
        const made = piece ? give(by, piece.kind ?? piece.graphic) : undefined;
        if (made && piece) dressArtifact(made, piece);
      }
      return which;
    }

    provide('primeval-lich-puzzle', {
      pull,
      status: () => {
        const state = stateOf();
        const solver = state?.solvedBy === undefined ? undefined : shard.being(state.solvedBy);
        return { standing: state !== undefined, solvedBy: solver ? solver.name : null };
      },
    } satisfies LichPuzzle);
  },
  {
    since: 'sa',
    about:
      "The Primeval Lich's lever puzzle, from Stygian Abyss on: eight levers by its altar while its spawn runs, six of them in a hidden order, whose solver is given a scroll of transcendence, a bone container, a gruesome standard, a bag of gems or a piece of the spawn's decoration.",
  },
);

export default [lever, boneContainer, lichPuzzle];
