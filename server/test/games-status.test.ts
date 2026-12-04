import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Engine, SystemTools } from '../src/scripting/index.ts';
import type { Game, GamePart, GameHolder, GameRun } from '../scripts/game/games/_api.ts';
import { status, type StatusSpec } from '../scripts/game/games/_status.ts';

interface Holder extends GameHolder {
  found: number;
}
interface Run extends GameRun<Holder> {
  gold: number;
  wave: number;
}

/** A game as the status block sees it: its gate, fields, runs, parts, Halls, week, season and totals. */
function world(options: { seasons?: boolean; gate?: boolean } = {}) {
  let now = 100;
  const engine = {
    now: () => now,
    attempt: <T>(_label: string, call: () => T) => call(),
    mapName: (map: number) => (map === 1 ? 'Trammel' : `map ${map}`),
  } as unknown as Engine;
  const tools = { engine } as unknown as SystemTools;
  const runs = new Map<number, Run>();
  const parts: GamePart<Run, Holder>[] = [];
  let gate: { serial: number; map: number; spot: { x: number; y: number; z: number } } | undefined =
    options.gate === false
      ? undefined
      : { serial: 0x4000_0001, map: 1, spot: { x: 10, y: 20, z: 5 } };
  const watching = new Map<number, number>();
  const hallsKept: Record<string, object[]> = {
    crossroads: [{ names: ['Ann'], owners: ['a'], waves: 9 }],
    endless: [],
    'hall-weekly-7': [{ names: ['Bob'], owners: ['b'], waves: 3 }],
  };
  const said: string[] = [];
  const g = {
    spec: {
      system: 'test',
      map: () => 1,
      fields: { rooms: [{}, {}, {}, {}, {}] },
      ...(options.seasons ? { seasons: { points: 'gold won' } } : {}),
    },
    tools,
    runs,
    part: (part: GamePart<Run, Holder>) => void parts.push(part),
    parts: () => parts,
    // As the library works them out (its partsOf and timeLeftOf).
    partsOf: (r: Run) => {
      const said: Record<string, { line: string | null; view: Record<string, unknown> | null }> =
        {};
      for (const part of parts) {
        if (!part.line && !part.view) continue;
        try {
          said[part.name] = { line: part.line?.(r) ?? null, view: part.view?.(r) ?? null };
        } catch {
          said[part.name] = { line: null, view: null };
        }
      }
      return said;
    },
    timeLeftOf: (r: Run) => {
      const left = r.instance.timeLeft();
      if (typeof left === 'number') return Math.max(0, Math.ceil(left));
      for (const part of parts) {
        const stage = part.name === 'phase' ? part.view?.(r)?.['secondsLeft'] : undefined;
        if (typeof stage === 'number') return Math.max(0, Math.ceil(stage));
      }
      return null;
    },
    present: (r: Run) => r.holders.filter((h) => !h.left),
    watchers: (r: Run) => Array.from({ length: watching.get(r.id) ?? 0 }),
    gateThing: () => gate,
    gateAt: () =>
      gate ? { serial: gate.serial, map: gate.map, x: gate.spot.x, y: gate.spot.y } : null,
    freeFields: () => [0, 1, 2, 3, 4].slice(runs.size),
    hallOf: (key: string) => hallsKept[key] ?? [],
    halls: (top: number) => ({
      crossroads: hallsKept['crossroads']!.slice(0, top),
      endless: hallsKept['endless']!.slice(0, top),
    }),
    weeks: { hall: () => 'hall-weekly-7' },
    seasons: {
      now: () => ({ month: 24323, part: 0 }),
      endsAt: () => 1_800_000_000,
      ranked: () => [
        { name: 'Ann', points: 40 },
        { name: 'Bob', points: 0 },
      ],
    },
    totals: () => ({ runs: 4, kills: 90 }),
    placeGate: () => {
      said.push('place');
      return gate ? { error: 'The gate stands already.' } : 'The gate stands here.';
    },
    removeGate: () => {
      said.push('remove');
      if (!gate) return { error: 'There is no gate placed.', status: 404 };
      gate = undefined;
      return 'The gate is taken away.';
    },
    endField: (field: number) => {
      said.push(`end ${field}`);
      return [...runs.values()].some((r) => r.field.number === field)
        ? `The siege on field ${field} is ended.`
        : { error: `There is no siege on field ${field}.`, status: 404 };
    },
    resetHalls: () => 'Every Hall is emptied.',
  } as unknown as Game<Run, Holder, string>;

  const start = (id: number, field: number, names: string[], more: Partial<Run> = {}): Run => {
    const run: Run = {
      id,
      field: { number: field },
      instance: {
        id: 500 + id,
        timeLeft: () => null,
      } as unknown as Run['instance'],
      holders: names.map((name, i) => ({
        serial: id * 10 + i,
        name,
        owner: name,
        found: i + 1,
      })),
      began: now - 30 * id,
      ending: false,
      gold: 100 * id,
      wave: id + 2,
      ...more,
    };
    runs.set(id, run);
    return run;
  };
  return {
    g,
    runs,
    parts,
    start,
    said,
    watch: (run: Run, n: number) => void watching.set(run.id, n),
    advance: (seconds: number) => void (now += seconds),
  };
}

type Siegeish = {
  gate: { serial: number; map: number; x: number; y: number } | null;
  map: string;
  fields: number;
  free: number;
  runs: SiegeRun[];
  halls: Record<string, object[]>;
  week: { keep: string; hall: object[] };
  totals: Record<string, number>;
};
interface SiegeRun {
  field: number;
  instance: number;
  wave: number;
  seconds: number;
  gold: number;
  holders: { serial: number; name: string }[];
  watchers: number;
}

/** Siege's read, made from the pieces in its own order and words. */
const siegeSpec: StatusSpec<Run, Holder, SiegeRun, Siegeish, { act: 'gold'; gold: number }> = {
  summary: 'Where the gate stands...',
  run: (run, c) => ({
    field: c.field,
    instance: c.instance,
    wave: run.wave,
    seconds: c.seconds,
    gold: run.gold,
    holders: c.holders,
    watchers: c.watchers,
  }),
  shape: (p) => ({
    gate: p.gate(),
    map: p.mapName(),
    fields: p.fields(),
    free: p.free(),
    runs: p.runs(),
    halls: p.halls(10),
    week: { keep: 'crossroads', hall: p.week(10) },
    totals: p.totals(),
  }),
  describe: {
    run: (r) =>
      `Field ${r.field}: wave ${r.wave}, ${r.gold} gold (${r.holders.map((h) => h.name).join(', ')}).`,
  },
};

describe('status', () => {
  test("a game's own shape, keys in its order, runs through its own view", () => {
    const w = world();
    const s = status(w.g, siegeSpec);
    const run = w.start(1, 2, ['Ann', 'Bob']);
    w.watch(run, 1);
    w.advance(0.6);
    const now = s.status();
    assert.deepEqual(Object.keys(now), [
      'gate',
      'map',
      'fields',
      'free',
      'runs',
      'halls',
      'week',
      'totals',
    ]);
    assert.deepEqual(now, {
      gate: { serial: 0x4000_0001, map: 1, x: 10, y: 20 },
      map: 'Trammel',
      fields: 5,
      free: 4,
      runs: [
        {
          field: 2,
          instance: 501,
          wave: 3,
          seconds: 31,
          gold: 100,
          holders: [
            { serial: 10, name: 'Ann' },
            { serial: 11, name: 'Bob' },
          ],
          watchers: 1,
        },
      ],
      halls: {
        crossroads: [{ names: ['Ann'], owners: ['a'], waves: 9 }],
        endless: [],
      },
      week: { keep: 'crossroads', hall: [{ names: ['Bob'], owners: ['b'], waves: 3 }] },
      totals: { runs: 4, kills: 90 },
    });
    assert.deepEqual(Object.keys(now.runs[0]!), [
      'field',
      'instance',
      'wave',
      'seconds',
      'gold',
      'holders',
      'watchers',
    ]);
    // The read for the API gives the same.
    assert.equal(s.read.summary, 'Where the gate stands...');
    assert.deepEqual(s.read.read({}), now);
  });

  test('one gone from a run is not listed on it', () => {
    const w = world();
    const s = status(w.g, siegeSpec);
    const run = w.start(1, 1, ['Ann', 'Bob']);
    run.holders[1]!.left = 'gave up';
    assert.deepEqual(s.status().runs[0]!.holders, [{ serial: 10, name: 'Ann' }]);
  });

  test('the words: gate, fields free, each run in the game’s words', () => {
    const w = world();
    const s = status(w.g, siegeSpec);
    assert.equal(s.describe(), 'The gate stands at 10, 20. 5 of 5 fields free.');
    w.start(1, 2, ['Ann']);
    w.start(2, 4, ['Cat', 'Dan']);
    assert.equal(
      s.describe(),
      'The gate stands at 10, 20. 3 of 5 fields free. Field 2: wave 3, 100 gold (Ann). Field 4: wave 4, 200 gold (Cat, Dan).',
    );
    s.staff({ act: 'remove' });
    assert.match(s.describe(), /^The gate is not placed\. /);
  });

  test('the words laid out as fields in use, the gate with its height', () => {
    const w = world();
    const s = status(w.g, {
      summary: 'x',
      run: (run, c) => ({
        field: c.field,
        names: c.present.map((h) => h.name),
        seconds: c.seconds,
      }),
      shape: (p) => ({ gate: p.gateSpot(), map: p.map(), fields: p.fields(), runs: p.runs() }),
      describe: {
        style: 'in use',
        run: (r) => `field ${r.field} (${r.names.join(', ')}, ${r.seconds}s)`,
      },
    });
    assert.equal(s.describe(), 'Gate at 10, 20. 0 of 5 fields in use.');
    w.start(1, 3, ['Ann']);
    w.start(2, 1, ['Bob', 'Cat']);
    assert.equal(
      s.describe(),
      'Gate at 10, 20. 2 of 5 fields in use: field 3 (Ann, 30s); field 1 (Bob, Cat, 60s).',
    );
    const now = s.status();
    assert.deepEqual(Object.keys(now.gate!), ['map', 'x', 'y', 'z', 'serial']);
    assert.deepEqual(now.gate, { map: 1, x: 10, y: 20, z: 5, serial: 0x4000_0001 });
    assert.equal(now.map, 1);
    const none = world({ gate: false });
    const t = status(none.g, {
      summary: 'x',
      run: (_r, c) => c.field,
      shape: (p) => ({ gate: p.gateSpot() }),
      describe: { style: 'in use', run: (f) => `field ${f}` },
    });
    assert.equal(t.status().gate, null);
    assert.equal(t.describe(), 'Gate not placed. 0 of 5 fields in use.');
  });

  test('the words written by the game from its own read', () => {
    const w = world();
    const s = status(w.g, {
      ...siegeSpec,
      describe: (now) => `${now.runs.length} sieges; ${now.free} free.`,
    });
    w.start(1, 1, ['Ann']);
    assert.equal(s.describe(), '1 sieges; 4 free.');
  });

  test('the library’s shape, with the season and each part’s say', () => {
    const w = world({ seasons: true });
    w.parts.push(
      { name: 'waves', line: () => 'wave 3', view: () => ({ wave: 3 }) },
      { name: 'quiet', ended: () => undefined },
      {
        name: 'broken',
        line: () => {
          throw new Error('no');
        },
      },
      { name: 'phase', view: () => ({ secondsLeft: 12.2 }) },
    );
    const s = status(w.g, {
      summary: 'x',
      run: (_run, c) => ({ field: c.field, left: c.left, parts: c.parts }),
    });
    w.start(1, 1, ['Ann']);
    const now = s.status();
    assert.deepEqual(Object.keys(now), [
      'gate',
      'map',
      'fields',
      'free',
      'runs',
      'halls',
      'season',
      'totals',
    ]);
    assert.deepEqual(now.runs, [
      {
        field: 1,
        left: 13,
        parts: {
          waves: { line: 'wave 3', view: { wave: 3 } },
          broken: { line: null, view: null },
          phase: { line: null, view: { secondsLeft: 12.2 } },
        },
      },
    ]);
    assert.equal(now.season!.points, 'gold won');
    assert.equal(now.season!.endsAt, 1_800_000_000);
    assert.deepEqual(now.season!.top, [{ place: 1, name: 'Ann', points: 40 }]);
    assert.equal(typeof now.season!.name, 'string');
    // Without seasons, none.
    const plain = world();
    assert.equal(status(plain.g, { summary: 'x', run: () => 1 }).status().season, null);
    // With no words for a run, its field.
    assert.equal(s.describe(), 'The gate stands at 10, 20. 4 of 5 fields free. Field 1.');
  });

  test('a field’s own end is the time left before the stage’s', () => {
    const w = world();
    const s = status(w.g, { summary: 'x', run: (_r, c) => c.left });
    w.start(1, 1, ['Ann'], {
      instance: { id: 9, timeLeft: () => 40.2 } as unknown as Run['instance'],
    });
    w.start(2, 2, ['Bob']);
    assert.deepEqual(s.status().runs, [41, null]);
  });

  test('which runs are listed: every one, or those the game says', () => {
    const w = world();
    const all = status(w.g, { summary: 'x', run: (_r, c) => c.field });
    const going = status(w.g, { summary: 'x', run: (_r, c) => c.field, listed: (r) => !r.ending });
    w.start(1, 1, ['Ann']);
    w.start(2, 2, ['Bob']).ending = true;
    assert.deepEqual(all.status().runs, [1, 2]);
    assert.deepEqual(going.status().runs, [1]);
  });

  test("staff's orders: the library's, the game's own, the game's in place of the library's", () => {
    const w = world();
    const told: string[] = [];
    const s = status<
      Run,
      Holder,
      string,
      number,
      unknown,
      { act: 'gold'; gold: number } | { act: 'end'; field?: number }
    >(w.g, {
      summary: 'x',
      run: () => 0,
      acts: {
        gold: (order) => `gold ${order.gold}`,
      },
    });
    assert.deepEqual(s.staff({ act: 'place' }), { error: 'The gate stands already.' });
    assert.equal(s.staff({ act: 'remove' }), 'The gate is taken away.');
    assert.equal(s.staff({ act: 'place' }), 'The gate stands here.');
    assert.equal(s.staff({ act: 'reset-hall' }), 'Every Hall is emptied.');
    assert.deepEqual(s.staff({ act: 'end', field: 3 }), {
      error: 'There is no siege on field 3.',
      status: 404,
    });
    w.start(1, 3, ['Ann']);
    assert.equal(s.staff({ act: 'end', field: 3 }), 'The siege on field 3 is ended.');
    assert.equal(s.staff({ act: 'gold', gold: 5 }), 'gold 5');
    assert.deepEqual(s.staff({ act: 'nonsense' } as never), {
      error: 'There is no staff order called nonsense.',
      status: 400,
    });
    assert.deepEqual(w.said, ['place', 'remove', 'place', 'end 3', 'end 3']);

    // The game's own end in place of the library's.
    const own = status<Run, Holder, string, number, unknown, { act: 'end'; field?: number }>(w.g, {
      summary: 'x',
      run: () => 0,
      acts: {
        end: (order) => {
          told.push(`end ${order.field ?? '?'}`);
          return { error: `There is no run on field ${order.field ?? '?'}.` };
        },
      },
    });
    assert.deepEqual(own.staff({ act: 'end' }), { error: 'There is no run on field ?.' });
    assert.deepEqual(told, ['end ?']);
    assert.deepEqual(w.said, ['place', 'remove', 'place', 'end 3', 'end 3']);
  });

  test('an answer for the API: its own status, else 404 for "There is no", else 409', () => {
    const w = world();
    const s = status(w.g, { summary: 'x', run: () => 0 });
    assert.equal(s.said('Done.'), 'Done.');
    assert.deepEqual(s.said({ error: 'There is no run they are on.' }), {
      error: 'There is no run they are on.',
      status: 404,
    });
    assert.deepEqual(s.said({ error: 'A wave is on.' }), { error: 'A wave is on.', status: 409 });
    assert.deepEqual(s.said({ error: 'There is no such thing.', status: 400 }), {
      error: 'There is no such thing.',
      status: 400,
    });
  });

  test('nothing is held: a run ended is gone from the read at once', () => {
    const w = world();
    const s = status(w.g, siegeSpec);
    w.start(1, 1, ['Ann']);
    assert.equal(s.status().runs.length, 1);
    w.runs.delete(1);
    assert.equal(s.status().runs.length, 0);
    assert.equal(s.status().free, 5);
    assert.equal(w.parts.length, 0, 'no part is taken up');
  });
});
