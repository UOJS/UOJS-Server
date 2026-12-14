import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Engine, Shard, Spot, SystemTools, Thing } from '../src/scripting/index.ts';
import type { Game, GamePart, GameHolder, GameRun } from '../scripts/game/games/_api.ts';
import { drops, type Drop, type DropsSpec } from '../scripts/game/games/_drops.ts';

type Run = GameRun<GameHolder>;
interface FakeThing {
  serial: number;
  kind: string | number;
  hue: number | undefined;
  fixed: boolean;
  exists: boolean;
  map: number;
  spot: Spot | undefined;
  remove(): void;
  setFixed(on: boolean): void;
  setHue(hue: number): void;
}

/** The game's clock, the field's things and those on one run: all drops touch of the world. */
function world() {
  let now = 0;
  const timers: { at: number; every?: number; run: () => void }[] = [];
  const advance = (seconds: number): void => {
    const until = now + seconds;
    for (;;) {
      const next = timers.filter((t) => t.at <= until + 1e-9).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      now = Math.max(now, next.at);
      if (next.every !== undefined) next.at += next.every;
      else timers.splice(timers.indexOf(next), 1);
      next.run();
    }
    now = until;
  };
  const engine = {
    now: () => now,
    attempt: <T>(_label: string, call: () => T) => call(),
  } as unknown as Engine;
  let serials = 0x4000_0000;
  const things: FakeThing[] = [];
  const thing = (kind: string | number, at: Spot): FakeThing => {
    const one: FakeThing = {
      serial: ++serials,
      kind,
      hue: undefined,
      fixed: false,
      exists: true,
      map: at.map ?? 0,
      spot: { x: at.x, y: at.y, z: 0 },
      remove() {
        this.exists = false;
        this.spot = undefined;
      },
      setFixed(on) {
        this.fixed = on;
      },
      setHue(hue) {
        this.hue = hue;
      },
    };
    things.push(one);
    return one;
  };
  const beings = new Map<number, Being>();
  const shard = { being: (serial: number) => beings.get(serial) } as unknown as Shard;
  const tools = {
    engine,
    shard,
    every: (seconds: number, run: () => void) =>
      void timers.push({ at: now + seconds, every: seconds, run }),
  } as unknown as SystemTools;
  const kept: number[] = [];
  const run: Run = {
    id: 1,
    field: { number: 1 },
    instance: {
      room: { map: 0 },
      create: (kind: string | number, at: Spot, options: { hue?: number } = {}) => {
        const made = thing(kind, at);
        made.fixed = true;
        if (options.hue !== undefined) made.hue = options.hue;
        return made;
      },
      keep: (made: Thing) => void kept.push(made.serial),
    } as unknown as Run['instance'],
    holders: [],
    began: 0,
    ending: false,
  };
  const runs = new Map([[1, run]]);
  const parts: GamePart<Run>[] = [];
  const g = {
    spec: { system: 'test' },
    tools,
    runs,
    part: (part: GamePart<Run>) => void parts.push(part),
    present: (r: Run) => r.holders.filter((h) => !h.left),
    holderOf: (who: Being) => {
      const holder = run.holders.find((h) => h.serial === who.serial && !h.left);
      return holder ? { run, holder } : undefined;
    },
  } as unknown as Game<Run, GameHolder, string>;
  const join = (serial: number, x: number, y: number) => {
    const being = { serial, name: `Person ${serial}`, x, y, map: 0, gone: false, dead: false };
    beings.set(serial, being as unknown as Being);
    const holder: GameHolder = { serial, name: being.name, owner: `account ${serial}` };
    run.holders.push(holder);
    return { being, holder };
  };
  return { g, run, join, advance, parts, things, thing, kept };
}

const makeDrops = (
  w: ReturnType<typeof world>,
  spec: Omit<DropsSpec<Run, GameHolder>, 'kinds'> &
    Partial<Pick<DropsSpec<Run, GameHolder>, 'kinds'>>,
) => drops(w.g, { kinds: [], ...spec });

describe('drops', () => {
  test('one walked onto is picked up, taken away and told to the game', () => {
    const w = world();
    const taken: string[] = [];
    const d = makeDrops(w, {
      kinds: [
        {
          key: 'chicken',
          kind: 'roast chicken',
          hue: 0x21,
          taken: (_run, h, _who, drop) => taken.push(`${h.name} ${drop.key}`),
        },
      ],
    });
    const a = w.join(1, 10, 10);
    const drop = d.place(w.run, 'chicken', { x: 11, y: 10 })!;
    assert.equal(w.things[0]!.kind, 'roast chicken');
    assert.equal(w.things[0]!.hue, 0x21);
    assert.equal(drop.worth, 1);
    assert.equal(w.parts[0]!.line!(w.run), '1 lying');
    w.advance(1);
    assert.deepEqual(taken, []);
    a.being.x = 11;
    w.advance(0.25);
    assert.deepEqual(taken, ['Person 1 chicken']);
    assert.equal(w.things[0]!.exists, false);
    assert.deepEqual(d.lying(w.run), []);
    assert.equal(w.parts[0]!.line!(w.run), null);
  });

  test("gems within someone's reach are gathered together, worth by worth", () => {
    const w = world();
    const gathered: number[][] = [];
    let reach = 2;
    const d = makeDrops(w, {
      kinds: [
        {
          key: 'gem',
          kind: (worth) => (worth >= 10 ? 'big gem' : 'small gem'),
          reach: () => reach,
          gathered: (_run, _h, _who, got) => gathered.push(got.map((g) => g.worth)),
        },
      ],
    });
    w.join(1, 10, 10);
    d.place(w.run, 'gem', { x: 12, y: 10 }, 3);
    d.place(w.run, 'gem', { x: 8, y: 12 }, 12);
    d.place(w.run, 'gem', { x: 13, y: 10 }, 5);
    assert.deepEqual(
      w.things.map((t) => t.kind),
      ['small gem', 'big gem', 'small gem'],
    );
    w.advance(0.25);
    assert.deepEqual(gathered, [[3, 12]]);
    reach = 3;
    w.advance(0.25);
    assert.deepEqual(gathered, [[3, 12], [5]]);
  });

  test('kinds are picked up in the order listed; a run that ends on one picks up no more', () => {
    const w = world();
    const order: string[] = [];
    const d = makeDrops(w, {
      reach: 1,
      kinds: [
        { key: 'gem', taken: () => order.push('gem') },
        {
          key: 'keg',
          taken: () => {
            order.push('keg');
            w.run.ending = true;
          },
        },
        { key: 'crate', taken: () => order.push('crate') },
      ],
    });
    w.join(1, 10, 10);
    d.place(w.run, 'crate', { x: 10, y: 11 });
    d.place(w.run, 'keg', { x: 11, y: 10 });
    d.place(w.run, 'gem', { x: 9, y: 9 });
    d.gather(w.run, w.run.holders[0]!);
    assert.deepEqual(order, ['gem', 'keg']);
    assert.equal(d.lying(w.run).length, 1);
  });

  test('one of many pieces is picked up from beside any of them; one broken is let go for nothing', () => {
    const w = world();
    const taken: string[] = [];
    const d = makeDrops(w, {
      reach: 1,
      kinds: [
        {
          key: 'ankh',
          hue: 0x501,
          make: (_run, at) =>
            [
              w.thing('ankh', at),
              w.thing('ankh half', { ...at, y: at.y - 1 }),
            ] as unknown as Thing[],
          taken: (_run, _h, _who, drop) => taken.push(`${drop.key} ${drop.pieces.length}`),
        },
      ],
    });
    const a = w.join(1, 10, 10);
    const ankh = d.place(w.run, 'ankh', { x: 20, y: 21 })!;
    assert.equal(ankh.pieces.length, 2);
    assert.ok(w.things.every((t) => t.fixed && t.hue === 0x501));
    assert.deepEqual(
      w.kept,
      ankh.pieces.map((p) => p.serial),
    );
    assert.equal(d.of(w.run, ankh.pieces[1]!.serial), ankh);
    // Beside the upper half only.
    a.being.x = 20;
    a.being.y = 18;
    w.advance(0.25);
    assert.deepEqual(taken, []);
    a.being.y = 19;
    w.advance(0.25);
    assert.deepEqual(taken, ['ankh 2']);
    // Another, broken before anyone comes: let go, and nothing comes of it.
    const broken = d.place(w.run, 'ankh', { x: 30, y: 30 })!;
    (broken.pieces[1] as unknown as FakeThing).remove();
    w.advance(0.25);
    assert.deepEqual(taken, ['ankh 2']);
    assert.deepEqual(d.lying(w.run), []);
    assert.equal(broken.pieces[0]!.exists, false);
  });

  test('past the most, the oldest are gathered into one holding their worth, and later ones into it', () => {
    const w = world();
    const d = makeDrops(w, {
      kinds: [{ key: 'gem', kind: 'gem', most: 4, merge: { kind: 'diamond', batch: 2 } }],
    });
    for (let i = 1; i <= 5; i++) {
      w.advance(1);
      d.place(w.run, 'gem', { x: 10 + i, y: 10 }, i);
    }
    // The two oldest (1 and 2) into a diamond where the first lay.
    const lying = (): [string | number, number, boolean][] =>
      d
        .lying(w.run)
        .map((one: Drop) => [(one.pieces[0] as unknown as FakeThing).kind, one.worth, one.merged]);
    assert.deepEqual(lying(), [
      ['gem', 3, false],
      ['gem', 4, false],
      ['gem', 5, false],
      ['diamond', 3, true],
    ]);
    assert.deepEqual(d.lying(w.run).at(-1)!.pieces[0]!.spot, { x: 11, y: 10, z: 0 });
    d.place(w.run, 'gem', { x: 20, y: 10 }, 6);
    d.place(w.run, 'gem', { x: 21, y: 10 }, 7);
    assert.deepEqual(lying(), [
      ['gem', 5, false],
      ['diamond', 10, true],
      ['gem', 6, false],
      ['gem', 7, false],
    ]);
  });

  test('past the most, without gathering, the oldest go', () => {
    const w = world();
    const d = makeDrops(w, { kinds: [{ key: 'crate', most: 2 }] });
    for (let i = 1; i <= 4; i++) {
      w.advance(1);
      d.place(w.run, 'crate', { x: i, y: 1 });
    }
    assert.deepEqual(
      d.lying(w.run).map((one) => one.pieces[0]!.spot!.x),
      [3, 4],
    );
  });

  test('rolled for by chance: by the kinds, or by a table of the moment', () => {
    const w = world();
    const d = makeDrops(w, {
      kinds: [{ key: 'chicken', chance: 0.1 }, { key: 'gold', chance: 0.2 }, { key: 'hoard' }],
    });
    assert.equal(d.roll(w.run, { x: 1, y: 1 }, undefined, () => 0.05)?.key, 'chicken');
    assert.equal(d.roll(w.run, { x: 1, y: 1 }, undefined, () => 0.25)?.key, 'gold');
    assert.equal(
      d.roll(w.run, { x: 1, y: 1 }, undefined, () => 0.35),
      undefined,
    );
    assert.equal(
      d.roll(w.run, { x: 1, y: 1 }, [{ key: 'hoard', chance: 0.5 }], () => 0.35)?.key,
      'hoard',
    );
  });

  test('scattered about an area, a tile each, never where one lies or someone stands', () => {
    const w = world();
    const d = makeDrops(w, { kinds: [{ key: 'amber' }, { key: 'ruby' }] });
    w.join(1, 101, 201);
    d.place(w.run, 'ruby', { x: 102, y: 202 });
    let n = 0;
    // All seven tiles left are wanted, and each try is at one by chance: tries enough to find the last.
    const laid = d.scatter(w.run, () => (n++ % 2 ? 'ruby' : 'amber'), 7, [100, 200, 3, 3], {
      tries: 1000,
    });
    assert.equal(laid, 7);
    const tiles = d
      .lying(w.run)
      .map((one) => `${one.pieces[0]!.spot!.x},${one.pieces[0]!.spot!.y}`);
    assert.equal(new Set(tiles).size, 8);
    assert.ok(!tiles.includes('101,201'));
    assert.ok(
      d.lying(w.run).every((one) => {
        const { x, y } = one.pieces[0]!.spot!;
        return x >= 100 && x < 103 && y >= 200 && y < 203;
      }),
    );
    // The area is full: no more can be laid, however many tries.
    assert.equal(d.scatter(w.run, 'amber', 3, [100, 200, 3, 3], { tries: 50 }), 0);
  });

  test('stepped on or used, one is taken at once, by one on its run who may', () => {
    const w = world();
    const taken: number[] = [];
    let may = true;
    const d = makeDrops(w, {
      pace: false,
      can: () => may,
      kinds: [{ key: 'gem', worth: 2, taken: (_run, _h, _who, drop) => taken.push(drop.worth) }],
    });
    const a = w.join(1, 10, 10);
    const gem = d.place(w.run, 'gem', { x: 40, y: 40 })!;
    const thing = gem.pieces[0]!;
    const stranger = { serial: 99 } as unknown as Being;
    assert.equal(d.pick(thing, stranger), false);
    may = false;
    assert.equal(d.pick(thing, a.being as unknown as Being), false);
    may = true;
    assert.equal(d.pick(thing, a.being as unknown as Being), true);
    assert.deepEqual(taken, [2]);
    assert.equal(d.pick(thing, a.being as unknown as Being), false);
    // With no ticking of its own, nothing is picked up by walking until the game gathers.
    d.place(w.run, 'gem', { x: 10, y: 10 });
    w.advance(2);
    assert.equal(d.lying(w.run).length, 1);
  });

  test('the fallen, the dead and a field held still pick nothing up', () => {
    const w = world();
    const taken: number[] = [];
    let still = true;
    const d = makeDrops(w, {
      still: () => still,
      can: (_run, h) => h.serial !== 2,
      kinds: [{ key: 'gem', taken: (_run, h) => taken.push(h.serial) }],
    });
    w.join(1, 10, 10);
    w.join(2, 20, 20);
    const dead = w.join(3, 30, 30);
    (dead.being as { dead: boolean }).dead = true;
    for (const x of [10, 20, 30]) d.place(w.run, 'gem', { x, y: x });
    w.advance(1);
    assert.deepEqual(taken, []);
    still = false;
    w.advance(0.25);
    assert.deepEqual(taken, [1]);
  });

  test('swept away, taken away, gone with time, and cleared as the run ends', () => {
    const w = world();
    const d = makeDrops(w, {
      kinds: [
        { key: 'gem', worth: 4 },
        { key: 'skull', lasts: 5 },
      ],
    });
    d.place(w.run, 'gem', { x: 1, y: 1 });
    d.place(w.run, 'gem', { x: 2, y: 1 });
    const skull = d.place(w.run, 'skull', { x: 3, y: 1 })!;
    assert.deepEqual(w.parts[0]!.view!(w.run), { lying: 3, kinds: { gem: 2, skull: 1 } });
    const swept = d.sweep(w.run, 'gem');
    assert.equal(
      swept.reduce((sum, one) => sum + one.worth, 0),
      8,
    );
    assert.equal(d.lying(w.run).length, 1);
    w.advance(5);
    assert.equal(skull.pieces[0]!.exists, false);
    assert.equal(d.lying(w.run).length, 0);
    const last = d.place(w.run, 'gem', { x: 4, y: 1 })!;
    assert.equal(d.take(w.run, last.serial), last);
    assert.equal(last.pieces[0]!.exists, false);
    d.place(w.run, 'gem', { x: 5, y: 1 });
    w.parts[0]!.ended!(w.run);
    assert.deepEqual(d.lying(w.run), []);
    assert.ok(w.things.every((t) => !t.exists));
    w.run.ending = true;
    assert.equal(d.place(w.run, 'gem', { x: 6, y: 1 }), undefined);
  });
});
