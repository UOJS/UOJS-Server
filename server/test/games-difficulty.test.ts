import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Game, GameHolder, GamePart, GameRun } from '../scripts/game/games/_api.ts';
import {
  difficulty,
  difficultyWords,
  type DifficultySpec,
} from '../scripts/game/games/_difficulty.ts';

/** A game of plain fakes: what it keeps of each account, in a map. */
function setup() {
  const kept = new Map<string, object>();
  const parts: GamePart<GameRun, GameHolder>[] = [];
  const g = {
    kept: (owner: string) => kept.get(owner) ?? {},
    keep: (owner: string, some: object) => void kept.set(owner, { ...kept.get(owner), ...some }),
    part: (part: GamePart<GameRun, GameHolder>) => void parts.push(part),
  } as unknown as Game<GameRun, GameHolder, string>;
  const run = (id: number) => ({ id }) as unknown as GameRun;
  return { g, kept, parts, run };
}

/** Britannian Survivors' heat, as its numbers are. */
const HEAT: DifficultySpec = {
  most: 5,
  name: (level) => `Heat ${level}`,
  per: {
    toughness: { each: 0.2, say: 'the horde' },
    harm: 0.2,
    pace: { each: -0.05, least: 0.5 },
    numbers: 0.1,
    elites: 0.01,
    mending: { each: -0.15 },
    shards: { each: 0.25, say: 'soul shards' },
  },
  modifiers: {
    giants: {
      name: 'Giants',
      about: 'Every foe has twice the health.',
      scale: { toughness: 2, experience: 2 },
    },
    swift: { name: 'Swift Horde', about: 'Half as fast again.', scale: { pace: 0.67 } },
    'no-mending': { name: 'No Mending', about: 'Nothing mends you.' },
  },
};

describe('the games library: difficulty', () => {
  test('each level is opened by beating the one below, on each track, up to the most', () => {
    const t = setup();
    const d = difficulty(t.g, HEAT);
    assert.equal(d.open('ann', 'meadow'), 0);
    assert.equal(d.best('ann', 'meadow'), undefined);
    assert.deepEqual(d.beaten(['ann', 'bob'], 'meadow', 0), ['ann', 'bob']);
    assert.equal(d.open('ann', 'meadow'), 1);
    assert.equal(d.open('ann', 'swamp'), 0, 'each track its own');
    // Beating a level below the best opens nothing more.
    assert.deepEqual(d.beaten(['ann'], 'meadow', 0), []);
    assert.deepEqual(d.beaten(['ann'], 'meadow', 3), ['ann']);
    assert.equal(d.open('ann', 'meadow'), 4);
    assert.deepEqual(d.beaten(['ann'], 'meadow', 2), []);
    assert.equal(d.best('ann', 'meadow'), 3);
    d.beaten(['ann'], 'meadow', 9);
    assert.equal(d.best('ann', 'meadow'), 5);
    assert.equal(d.open('ann', 'meadow'), 5);
    assert.deepEqual(t.kept.get('ann'), { difficulty: { meadow: 5 } });
    d.setBest('bob', 'meadow', 2);
    assert.equal(d.open('bob', 'meadow'), 3);
    assert.equal(d.openFrom(undefined), 0);
    assert.equal(d.openFrom(0), 1);
    assert.equal(d.openFrom(5), 5);
  });

  test('every level open where the game says so', () => {
    const t = setup();
    let all = false;
    const d = difficulty(t.g, { ...HEAT, all: () => all });
    assert.equal(d.open('ann'), 0);
    all = true;
    assert.equal(d.open('ann'), 5);
  });

  test("a game's own record keeps what is beaten", () => {
    const t = setup();
    // As Survivors keeps it: dawns seen on a field, and the highest heat of them.
    const record = { dawns: {} as Record<string, number>, heat: {} as Record<string, number> };
    const d = difficulty(t.g, {
      ...HEAT,
      store: {
        best: (_owner, track) =>
          (record.dawns[track] ?? 0) > 0 ? (record.heat[track] ?? 0) : undefined,
        set: (_owner, track, level) => {
          record.dawns[track] = (record.dawns[track] ?? 0) + 1;
          record.heat[track] = Math.max(record.heat[track] ?? 0, level);
        },
      },
    });
    assert.equal(d.open('ann', 'meadow'), 0);
    d.beaten(['ann'], 'meadow', 0);
    assert.equal(d.open('ann', 'meadow'), 1);
    assert.equal(t.kept.size, 0, 'nothing kept by the library');
  });

  test("a run's level and modifiers make its numbers, as Survivors' heat does", () => {
    const t = setup();
    const d = difficulty(t.g, HEAT);
    const run = t.run(1);
    assert.deepEqual(d.of(run), { level: 0, modifiers: [] });
    assert.equal(d.factor(run, 'toughness'), 1);
    d.choose(run, 3, ['giants', 'nonsense', 'giants']);
    assert.deepEqual(d.of(run), { level: 3, modifiers: ['giants'] });
    assert.equal(d.factor(run, 'toughness'), (1 + 3 * 0.2) * 2);
    assert.equal(d.factor(run, 'toughness', 'level'), 1 + 3 * 0.2);
    assert.equal(d.factor(run, 'toughness', 'modifiers'), 2);
    assert.equal(d.factor(run, 'harm'), 1 + 3 * 0.2);
    assert.equal(d.factor(run, 'numbers'), 1 + 3 * 0.1);
    assert.equal(d.factor(run, 'mending'), Math.max(0, 1 - 3 * 0.15));
    assert.equal(d.factor(run, 'pace'), Math.max(0.5, 1 - 3 * 0.05));
    assert.equal(d.factor(run, 'unheard of'), 1);
    assert.equal(d.amount(run, 'elites'), 3 * 0.01);
    assert.equal(d.amount(run, 'shards'), 3 * 0.25);
    assert.equal(d.has(run, 'giants'), true);
    assert.equal(d.has(run, 'swift'), false);

    // Held within bounds: never below the least, nor below nothing.
    const hot = t.run(2);
    d.choose(hot, 12, ['swift']);
    assert.equal(d.level(hot), 5);
    const cold = difficulty(t.g, {
      most: 10,
      per: { mending: -0.15, pace: { each: -0.1, least: 0.5 } },
    });
    cold.choose(hot, 10);
    assert.equal(cold.factor(hot, 'mending'), 0);
    assert.equal(cold.factor(hot, 'pace'), 0.5);
  });

  test('names, words and labels, and what the panel is shown', () => {
    const t = setup();
    const d = difficulty(t.g, HEAT);
    assert.equal(d.name(3), 'Heat 3');
    // As Survivors' own words for a heat at the gate.
    assert.equal(d.words(3), 'Heat 3: the horde +60%, soul shards +75%');
    assert.equal(d.words(0), 'Heat 0');
    assert.equal(
      difficulty(t.g, { most: 3, per: { toughness: 0.15, mending: -0.1 } }).words(2),
      'Level 2: toughness +30%, mending -20%',
    );
    assert.equal(difficulty(t.g, { ...HEAT, words: (n) => `hot ${n}` }).words(2), 'hot 2');
    assert.equal(d.modifier('giants')?.name, 'Giants');

    const part = t.parts[0]!;
    assert.equal(part.name, 'difficulty');
    const run = t.run(1);
    assert.equal(d.label(run), '');
    assert.equal(part.line!(run), null);
    d.choose(run, 3, ['giants', 'swift']);
    assert.equal(d.label(run), 'Heat 3, Giants, Swift Horde');
    assert.equal(part.line!(run), 'Heat 3, Giants, Swift Horde');
    assert.deepEqual(part.view!(run), {
      level: 3,
      name: 'Heat 3',
      modifiers: ['giants', 'swift'],
    });
    d.choose(run, 0, ['no-mending']);
    assert.equal(d.label(run), 'No Mending');
    part.ended!(run);
    assert.deepEqual(d.of(run), { level: 0, modifiers: [] });
  });
});

describe('difficultyWords', () => {
  test("a level in words from the spec alone, as the game's own difficulty says it", () => {
    const { g } = setup();
    const made = difficulty(g, HEAT);
    for (let level = 0; level <= 5; level++)
      assert.equal(difficultyWords(HEAT, level), made.words(level));
    assert.equal(difficultyWords(HEAT, 2), 'Heat 2: the horde +40%, soul shards +50%');
    // As Survivors wrote its heat's words before: the same for every heat.
    for (let heat = 1; heat <= 5; heat++)
      assert.equal(
        difficultyWords(HEAT, heat),
        `Heat ${heat}: the horde +${Math.round(heat * 0.2 * 100)}%, soul shards +${Math.round(heat * 0.25 * 100)}%`,
      );
  });

  test('none said: every number, held within its bounds; nothing changed, the name alone; its own words if given', () => {
    const plain = { per: { gems: { each: -0.4, least: 0.5 }, worth: 0.5 } };
    assert.equal(difficultyWords(plain, 0), 'Level 0');
    assert.equal(difficultyWords(plain, 1), 'Level 1: gems -40%, worth +50%');
    assert.equal(difficultyWords(plain, 3), 'Level 3: gems -50%, worth +150%');
    assert.equal(difficultyWords({ ...plain, words: (n) => `Rank ${n}` }, 3), 'Rank 3');
  });
});
