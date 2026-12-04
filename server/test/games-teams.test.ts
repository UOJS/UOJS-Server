import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, NameParts } from '../src/scripting/index.ts';
import type { Game, GameHolder, GamePart, GameRun } from '../scripts/game/games/_api.ts';
import { teams, type TeamHallEntry, type TeamsSpec } from '../scripts/game/games/_teams.ts';

type Run = GameRun<GameHolder>;

const SIDES = [
  { key: 'red', name: 'Red', hue: 0x21 },
  { key: 'blue', name: 'Blue', hue: 0x59 },
] as const;

/** Someone in the world: their hue as set, and how often they were drawn afresh. */
interface Fake {
  serial: number;
  hue: number | undefined;
  redrawn: number;
  gone: boolean;
}

/** A game of plain fakes: a store, the people in the world, what is named and the parts taken up. */
function fakeGame() {
  const data = new Map<string, unknown>();
  const store = {
    get: <T>(key: string) => data.get(key) as T | undefined,
    set: (key: string, value: unknown) => void data.set(key, value),
    delete: (key: string) => void data.delete(key),
    keys: () => [...data.keys()],
  };
  const people = new Map<number, Fake>();
  const being = (serial: number): Being | undefined => {
    const one = people.get(serial);
    if (!one) return undefined;
    return {
      serial,
      get gone() {
        return one.gone;
      },
      setHue: (hue?: number) => void (one.hue = hue),
      redraw: () => void one.redrawn++,
    } as unknown as Being;
  };
  const namers: ((who: Being, viewer: Being | undefined) => NameParts | void)[] = [];
  const parts: GamePart<Run>[] = [];
  let clock = 1000;
  const kept = <K extends object>(owner: string): Partial<K> =>
    (data.get(`account:${owner}`) as Partial<K> | undefined) ?? {};
  const g = {
    spec: {},
    tools: {
      engine: { wallClock: () => clock },
      shard: { being },
      store,
      nameAs: (handler: (typeof namers)[number]) => void namers.push(handler),
    },
    part: (part: GamePart<Run>) => void parts.push(part),
    kept,
    keep: <K extends object>(owner: string, some: Partial<K>) =>
      void data.set(`account:${owner}`, { ...kept<K>(owner), ...some }),
  } as unknown as Game<Run, GameHolder>;
  let nextSerial = 1;
  const person = (): Fake => {
    const one: Fake = { serial: nextSerial++, hue: undefined, redrawn: 0, gone: false };
    people.set(one.serial, one);
    return one;
  };
  return {
    g,
    data,
    people,
    being,
    parts,
    person,
    tick: (seconds: number) => void (clock += seconds),
    nameOf: (serial: number) => namers.map((n) => n(being(serial)!, undefined)).filter(Boolean),
  };
}

let runIds = 1;
function fakeRun(holders: GameHolder[]): Run {
  return {
    id: runIds++,
    field: { number: 1 },
    instance: {} as Run['instance'],
    holders,
    began: 0,
    ending: false,
  };
}
const holder = (one: Fake, owner = `acct${one.serial}`): GameHolder => ({
  serial: one.serial,
  name: `Player ${one.serial}`,
  owner,
});

function setup(spec: Partial<TeamsSpec> = {}, count = 4) {
  const world = fakeGame();
  const sides = teams(world.g, { sides: SIDES, hall: { key: 'matches' }, ...spec });
  const people = Array.from({ length: count }, () => world.person());
  const run = fakeRun(people.map((one) => holder(one)));
  return { ...world, sides, people, run, part: world.parts[0]! };
}

describe('the games library teams', () => {
  test('a game needs two sides at least, each with a key of its own', () => {
    const { g } = fakeGame();
    assert.throws(() => teams(g, { sides: [SIDES[0]] }));
    assert.throws(() => teams(g, { sides: [SIDES[0], SIDES[0]] }));
  });

  test('split puts them on sides evenly, in the order they came, and keeps anyone sided already', () => {
    const { sides, run, people } = setup({}, 5);
    sides.set(run, people[2]!.serial, 'red');
    sides.split(run);
    assert.deepEqual(
      people.map((p) => sides.sideOf(run, p.serial)?.key),
      ['blue', 'red', 'red', 'blue', 'red'],
    );
    assert.equal(sides.members(run, 'red').length, 3);
    assert.equal(sides.members(run, 'blue').length, 2);
    assert.equal(sides.allies(run, people[1]!.serial, people[2]!.serial), true);
    assert.equal(sides.allies(run, people[0]!.serial, people[1]!.serial), false);
  });

  test('a side is shown: its hue on their skin and its name above theirs, both gone as they leave', () => {
    const { sides, run, people, nameOf, part } = setup();
    sides.split(run);
    const [first, second] = people;
    assert.equal(first!.hue, 0x21);
    assert.equal(second!.hue, 0x59);
    assert.ok(first!.redrawn > 0);
    assert.deepEqual(nameOf(first!.serial), [{ above: '[Red]' }]);
    run.holders[0]!.left = 'gave up';
    part.left!(run, run.holders[0]!);
    // setHue() with nothing: their own hue again.
    assert.equal(first!.hue, undefined);
    assert.deepEqual(nameOf(first!.serial), []);
    // The rest are let go as the run ends.
    part.ended!(run);
    assert.equal(second!.hue, undefined);
    assert.deepEqual(nameOf(second!.serial), []);
  });

  test('without hue or label nothing is shown on them', () => {
    const { sides, run, people, nameOf, parts } = setup({ hue: false, label: false });
    sides.split(run);
    assert.equal(people[0]!.hue, undefined);
    assert.deepEqual(nameOf(people[0]!.serial), []);
    assert.equal(parts.length, 1);
  });

  test('scores, the side ahead, and the panel line', () => {
    const { sides, run, part } = setup();
    sides.split(run);
    assert.equal(sides.leading(run), undefined);
    assert.equal(sides.score(run, 'red', 3), 3);
    sides.score(run, 'blue', 2);
    assert.deepEqual(sides.scores(run), { red: 3, blue: 2 });
    assert.equal(sides.leading(run)?.key, 'red');
    assert.equal(part.line!(run), 'Red 3 – Blue 2');
    const view = part.view!(run) as { leading: string; sides: { members: unknown[] }[] };
    assert.equal(view.leading, 'red');
    assert.equal(view.sides[0]!.members.length, 2);
    sides.score(run, 'blue');
    assert.equal(sides.leading(run), undefined);
    assert.throws(() => sides.score(run, 'green'));
  });

  test('foes may harm each other on the same run; teammates, others and the left may not', () => {
    const { sides, run, people, being, part, person } = setup();
    sides.split(run);
    const [red1, blue1, red2] = people.map((p) => being(p.serial)!);
    assert.equal(sides.mayHarm(red1!, blue1!), true);
    assert.equal(sides.mayHarm(blue1!, red1!), true);
    assert.equal(sides.mayHarm(red1!, red2!), false);
    // One on no run, or on another run, is no foe.
    assert.equal(sides.mayHarm(red1!, being(person().serial)!), false);
    const elsewhere = person();
    const other = fakeRun([holder(person()), holder(elsewhere)]);
    sides.split(other);
    assert.equal(sides.sideOf(other, elsewhere.serial)?.key, 'blue');
    assert.equal(sides.mayHarm(red1!, being(elsewhere.serial)!), false);
    // One who has left the run is out of it.
    run.holders[1]!.left = 'gave up';
    part.left!(run, run.holders[1]!);
    assert.equal(sides.mayHarm(red1!, blue1!), false);
    // As the run ends, nobody.
    const blue2 = being(people[3]!.serial)!;
    run.ending = true;
    assert.equal(sides.mayHarm(red1!, blue2), false);
  });

  test('with friendly harm, teammates may harm each other too', () => {
    const { sides, run, people, being } = setup({ friendlyHarm: true });
    sides.split(run);
    assert.equal(sides.mayHarm(being(people[0]!.serial)!, being(people[2]!.serial)!), true);
  });

  test('settling keeps a win, a loss or a draw for each account once, and enters the Hall', () => {
    const { sides, run, people, data, tick } = setup();
    // Two characters of one account on the red side: counted once.
    run.holders[2]!.owner = run.holders[0]!.owner;
    sides.split(run);
    sides.score(run, 'red', 5);
    sides.score(run, 'blue', 2);
    const settled = sides.settle(run, run.holders);
    assert.equal(settled.winner?.key, 'red');
    assert.equal(settled.place, 1);
    assert.deepEqual(sides.record('acct1'), { wins: 1, losses: 0, draws: 0 });
    assert.deepEqual(sides.record('acct2'), { wins: 0, losses: 1, draws: 0 });
    assert.deepEqual(sides.record('acct4'), { wins: 0, losses: 1, draws: 0 });
    // Settled once only.
    sides.settle(run, run.holders);
    assert.deepEqual(sides.record('acct1'), { wins: 1, losses: 0, draws: 0 });
    const [entry] = data.get('hall:matches') as TeamHallEntry[];
    assert.equal(entry!.winner, 'red');
    assert.deepEqual(entry!.sides[0]!.names, [
      `Player ${people[0]!.serial}`,
      `Player ${people[2]!.serial}`,
    ]);
    assert.equal(entry!.sides[1]!.score, 2);

    // A draw: kept as such, and no place in the Hall.
    tick(60);
    const draw = fakeRun(run.holders.map((h) => ({ ...h })));
    sides.split(draw);
    const drawn = sides.settle(draw, draw.holders);
    assert.equal(drawn.winner, undefined);
    assert.equal(drawn.place, undefined);
    assert.deepEqual(sides.record('acct2'), { wins: 0, losses: 1, draws: 1 });
    assert.equal(sides.hall().length, 1);
  });

  test('the Hall ranks by the winner’s score, then how far ahead, and keeps its size', () => {
    const { g, person } = fakeGame();
    const sides = teams(g, { sides: SIDES, hall: { key: 'matches', size: 2 } });
    const play = (red: number, blue: number): number | undefined => {
      const run = fakeRun([holder(person()), holder(person())]);
      sides.split(run);
      sides.score(run, 'red', red);
      sides.score(run, 'blue', blue);
      return sides.settle(run, run.holders).place;
    };
    assert.equal(play(3, 1), 1);
    assert.equal(play(5, 4), 1);
    assert.equal(play(5, 0), 1);
    assert.equal(play(1, 0), undefined);
    assert.deepEqual(
      sides.hall().map((e) => e.sides.map((s) => s.score)),
      [
        [5, 0],
        [5, 4],
      ],
    );
  });

  test('only those given are counted: one who left before the end has nothing kept', () => {
    const { sides, run } = setup();
    sides.split(run);
    sides.score(run, 'blue');
    sides.settle(run, run.holders.slice(1));
    assert.deepEqual(sides.record('acct1'), { wins: 0, losses: 0, draws: 0 });
    assert.deepEqual(sides.record('acct2'), { wins: 1, losses: 0, draws: 0 });
  });
});
