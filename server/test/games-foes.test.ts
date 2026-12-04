import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Creature, Spot } from '../src/scripting/index.ts';
import type { Game, GameHolder, GamePart, GameRun } from '../scripts/game/games/_api.ts';
import { foes, type Foe, type FoesSpec } from '../scripts/game/games/_foes.ts';

type Run = GameRun<GameHolder>;

/** A creature of plain fakes: where it stands, its hits, and what was done to it. */
export interface FakeCreature {
  serial: number;
  kind: string;
  map: number;
  x: number;
  y: number;
  z: number;
  hits: number;
  hitsMax: number;
  gone: boolean;
  data: Record<string, unknown>;
  setHits(n: number): void;
  setHitsMax(n: number): void;
  remove(): void;
}

/** A game of plain fakes: its clock moved by hand, its ticks called by hand. */
function setup() {
  let now = 0;
  let nextSerial = 1;
  const ticks: (() => void)[] = [];
  const parts: GamePart<Run, GameHolder>[] = [];
  const sparkles: { at: Spot; graphic: number; sound: number }[] = [];
  const creatures: FakeCreature[] = [];
  const make = (kind: string, at: Spot): FakeCreature => {
    const c: FakeCreature = {
      serial: nextSerial++,
      kind,
      map: 0,
      x: at.x,
      y: at.y,
      z: 0,
      hits: 10,
      hitsMax: 10,
      gone: false,
      data: {},
      setHits(n) {
        this.hits = n;
      },
      setHitsMax(n) {
        this.hitsMax = n;
      },
      remove() {
        this.gone = true;
      },
    };
    creatures.push(c);
    return c;
  };
  let standable = true;
  const run: Run = {
    id: 1,
    field: { number: 1 },
    holders: [],
    began: 0,
    ending: false,
    instance: {
      room: { map: 0, x: 0, y: 0, width: 40, height: 40 },
      spawn: (kind: string, at: Spot) => [make(kind, at)],
    } as unknown as Run['instance'],
  };
  const g = {
    spec: { system: 'test', fields: {} },
    tools: {
      engine: {
        now: () => now,
        standableZ: () => (standable ? 0 : undefined),
        sparkle: (at: Spot, graphic: number, sound: number) =>
          void sparkles.push({ at, graphic, sound }),
        attempt: <T>(_where: string, call: () => T): T => call(),
      },
      every: (_seconds: number, does: () => void) => void ticks.push(does),
    },
    runs: new Map([[1, run]]),
    present: (r: Run) => r.holders.filter((h) => !h.left),
    part: (part: GamePart<Run, GameHolder>) => void parts.push(part),
  } as unknown as Game<Run, GameHolder, string>;
  return {
    g,
    run,
    parts,
    sparkles,
    creatures,
    setStandable: (v: boolean) => void (standable = v),
    /** The clock on to a time, ticking every quarter second on the way. */
    to(at: number) {
      while (now < at - 1e-9) {
        now = Math.min(at, now + 0.25);
        for (const tick of ticks) tick();
      }
    },
    end() {
      run.ending = true;
      for (const part of parts) part.ended?.(run);
    },
  };
}

interface Data {
  name: string;
  sound: number;
  armour?: 'physical' | 'magic';
}
const at = (x: number, y: number): Spot => ({ map: 0, x, y });
const rat = (name = 'a rat'): Data => ({ name, sound: 100 });

describe('the games library: foes', () => {
  test('spawned as the run’s own: the game’s record with the block’s fields, hits and steering set', () => {
    const t = setup();
    const said: string[] = [];
    const f = foes<Run, GameHolder, Data, string>(t.g, {
      steeredBy: 'test',
      spawned: (_run, foe) => said.push(`came ${foe.name}`),
    });
    const foe = f.spawn(t.run, 'rat', at(3, 4), rat(), { hits: 22.6 })!;
    assert.equal(foe.name, 'a rat');
    assert.equal(foe.kind, 'rat');
    assert.equal(foe.creature.hits, 23);
    assert.equal(foe.creature.hitsMax, 23);
    assert.equal(foe.creature.data['steeredBy'], 'test');
    assert.equal(foe.boss, false);
    assert.equal(foe.run, t.run);
    assert.equal(f.get(foe.serial), foe);
    assert.equal(f.count(t.run), 1);
    assert.deepEqual(said, ['came a rat']);
    // Its record may be made from the creature (an elite's hue chosen on it).
    const two = f.spawn(t.run, 'rat', at(1, 1), (c) => ({ name: `rat ${c.serial}`, sound: 1 }))!;
    assert.equal(two.name, `rat ${two.serial}`);
    // Hits at least 1.
    assert.equal(f.spawn(t.run, 'rat', at(1, 1), rat(), { hits: 0 })!.creature.hits, 1);
  });

  test('the game’s own make; nothing made, nothing comes; none on a run ending', () => {
    const t = setup();
    let fail = false;
    const f = foes<Run, GameHolder, Data>(t.g, {
      make: (_run, kind, spot) =>
        fail ? undefined : (t.run.instance.spawn(`horde ${kind}`, spot)[0] as Creature),
    });
    assert.equal(f.spawn(t.run, 'rat', at(1, 1), rat())!.creature.data !== undefined, true);
    assert.equal(t.creatures[0]!.kind, 'horde rat');
    fail = true;
    assert.equal(f.spawn(t.run, 'rat', at(1, 1), rat()), undefined);
    fail = false;
    t.run.ending = true;
    assert.equal(f.spawn(t.run, 'rat', at(1, 1), rat()), undefined);
  });

  test('the most at once: full refuses, a boss makes room where it can stand, trim drops the oldest but bosses', () => {
    const t = setup();
    let most = 3;
    const f = foes<Run, GameHolder, Data>(t.g, { most: () => most });
    const a = f.spawn(t.run, 'rat', at(1, 1), rat('a'))!;
    const b = f.spawn(t.run, 'rat', at(1, 1), rat('b'), { escapes: 30 })!;
    f.spawn(t.run, 'rat', at(1, 1), rat('c'));
    assert.equal(f.full(t.run), true);
    assert.equal(f.spawn(t.run, 'rat', at(1, 1), rat('d')), undefined);
    // Nowhere to stand: nobody is taken off for it.
    t.setStandable(false);
    assert.equal(f.spawn(t.run, 'lich', at(1, 1), rat('L'), { boss: true, room: true }), undefined);
    assert.equal(f.count(t.run), 3);
    t.setStandable(true);
    const boss = f.spawn(t.run, 'lich', at(1, 1), rat('L'), { boss: true, room: true })!;
    assert.ok(boss);
    // The first that is neither boss nor getting away made room.
    assert.equal(a.creature.gone, true);
    assert.equal(f.has(a.serial), false);
    assert.equal(b.creature.gone, false);
    most = 1;
    f.trim(t.run);
    assert.deepEqual(
      [...f.of(t.run).values()].map((foe) => foe.name),
      ['L'],
    );
  });

  test('harm by kind: the game’s share, at least 1, none at all at 0; slain at 0 hits, credited, kills counted', () => {
    const t = setup();
    const log: string[] = [];
    const f = foes<Run, GameHolder, Data, string>(t.g, {
      takes: (foe, kind) =>
        foe.armour === kind ? 0.5 : foe.armour === 'magic' && kind === 'none' ? 0 : 1,
      harmed: (_run, foe, hit) =>
        log.push(
          `${foe.name} ${hit.harm}/${hit.dealt} ${hit.kind} ${hit.by} ${hit.slain} at ${foe.creature.hits}`,
        ),
      slain: (_run, foe, by, where) =>
        log.push(`slain ${foe.name} by ${by} at ${where.x},${where.y}`),
      death: { cry: (foe) => foe.sound + 4 },
    });
    const foe = f.spawn(t.run, 'orc', at(5, 6), { name: 'orc', sound: 10, armour: 'physical' })!;
    f.harm(t.run, foe, 5, { kind: 'physical', by: 'arrow' });
    f.harm(t.run, foe, 0.2, { kind: 'magic', by: 'spark' });
    assert.equal(foe.creature.hits, 6);
    const warded = f.spawn(t.run, 'orc', at(5, 6), { name: 'ward', sound: 10, armour: 'magic' })!;
    f.harm(t.run, warded, 50, { kind: 'none' });
    assert.equal(warded.creature.hits, 10);
    f.harm(t.run, foe, 9, { kind: 'magic', by: 'bolt' });
    assert.deepEqual(log, [
      'orc 3/3 physical arrow false at 7',
      'orc 1/1 magic spark false at 6',
      // Told before it is slain, as much as it had counting.
      'orc 9/6 magic bolt true at 6',
      'slain orc by bolt at 5,6',
    ]);
    assert.equal(f.kills(t.run), 1);
    assert.equal(foe.creature.gone, true);
    assert.deepEqual(t.sparkles, [
      { at: { map: 0, x: 5, y: 6, z: 0 }, graphic: 0x3728, sound: 14 },
    ]);
    // Harm to one taken off already does nothing.
    f.harm(t.run, foe, 9);
    assert.equal(log.length, 4);
    // One gone from the world is taken off, not slain.
    warded.creature.remove();
    f.harm(t.run, warded, 50);
    assert.equal(f.has(warded.serial), false);
    assert.equal(f.kills(t.run), 1);
  });

  test('the dying cry: one in 0.15 s, the sparkle always; or every one with no gap', () => {
    const t = setup();
    const f = foes<Run, GameHolder, Data>(t.g, { death: { cry: (foe) => foe.sound } });
    for (let i = 0; i < 3; i++) f.slay(t.run, f.spawn(t.run, 'rat', at(1, 1), rat())!);
    t.to(0.25);
    f.slay(t.run, f.spawn(t.run, 'rat', at(1, 1), rat())!);
    assert.deepEqual(
      t.sparkles.map((s) => s.sound),
      [100, 0, 0, 100],
    );
    const u = setup();
    const every = foes<Run, GameHolder, Data>(u.g, { death: { cry: (foe) => foe.sound, gap: 0 } });
    for (let i = 0; i < 3; i++) every.slay(u.run, every.spawn(u.run, 'rat', at(1, 1), rat())!);
    assert.deepEqual(
      u.sparkles.map((s) => s.sound),
      [100, 100, 100],
    );
  });

  test('taken off: the waves told, the creature gone, listeners told', () => {
    const t = setup();
    const forgot: number[] = [];
    const heard: string[] = [];
    const f = foes<Run, GameHolder, Data>(t.g, {
      waves: { forget: (_run, serial) => forgot.push(serial) },
    });
    f.listen({
      spawned: (_r, foe) => heard.push(`+${foe.serial}`),
      forgotten: (_r, foe) => heard.push(`-${foe.serial}`),
    });
    const foe = f.spawn(t.run, 'rat', at(1, 1), rat())!;
    f.forget(t.run, foe);
    assert.deepEqual(forgot, [foe.serial]);
    assert.deepEqual(heard, [`+${foe.serial}`, `-${foe.serial}`]);
    assert.equal(foe.creature.gone, true);
  });

  test('poison: so much a second, credited; the worse of two; its first harm kept on a second laying', () => {
    const t = setup();
    const log: string[] = [];
    const f = foes<Run, GameHolder, Data, string>(t.g, {
      harmed: (_r, _foe, hit) => log.push(`${hit.kind} ${hit.harm} by ${hit.by}`),
      slain: (_r, foe, by) => log.push(`slain by ${by}`),
    });
    const foe = f.spawn(t.run, 'rat', at(1, 1), rat(), { hits: 8 })!;
    f.poison(t.run, foe, { each: 2, lasts: 3, by: 'flask' });
    t.to(0.5);
    f.poison(t.run, foe, { each: 1, lasts: 4, by: 'second' });
    assert.equal(foe.poison!.each, 2);
    t.to(1);
    assert.deepEqual(log, ['poison 2 by second']);
    t.to(3);
    assert.equal(foe.creature.hits, 2);
    t.to(4);
    assert.deepEqual(log.slice(-2), ['poison 2 by second', 'slain by second']);
    assert.equal(f.kills(t.run), 1);
  });

  test('poison runs out', () => {
    const t = setup();
    const f = foes<Run, GameHolder, Data>(t.g);
    const foe = f.spawn(t.run, 'rat', at(1, 1), rat(), { hits: 100 })!;
    f.poison(t.run, foe, { each: 3, lasts: 2 });
    t.to(10);
    // At 1 and 2 seconds; at 3 it has run out.
    assert.equal(foe.creature.hits, 94);
    assert.equal(foe.poison, undefined);
  });

  test('slowed: the more of two while it lasts, until the last laid; held fast: the longer, or just so long', () => {
    const t = setup();
    const f = foes<Run, GameHolder, Data>(t.g);
    const foe = f.spawn(t.run, 'rat', at(1, 1), rat())!;
    assert.equal(f.slowness(foe), 1);
    f.slow(foe, 0.5, 2);
    assert.equal(f.slowed(foe), 0.5);
    assert.equal(f.slowness(foe), 2);
    t.to(1);
    f.slow(foe, 0.25, 2);
    assert.equal(f.slowed(foe), 0.5);
    t.to(2.75);
    assert.equal(f.slowed(foe), 0.5);
    t.to(3);
    assert.equal(f.slowed(foe), 0);
    f.slow(foe, 0.25, 1);
    assert.equal(f.slowed(foe), 0.25);

    f.hold(foe, 3);
    f.hold(foe, 1);
    assert.equal(foe.heldUntil, 6);
    assert.equal(f.held(foe), true);
    f.hold(foe, 1, true);
    assert.equal(foe.heldUntil, 4);
    t.to(4);
    assert.equal(f.held(foe), false);
  });

  test('a healer mends those about it, itself too, every so often; told when it mended any', () => {
    const t = setup();
    const healed: number[] = [];
    const f = foes<Run, GameHolder, Data>(t.g, {
      healed: (_r, _foe, mended) => healed.push(mended.length),
    });
    const healer = f.spawn(t.run, 'shaman', at(5, 5), rat(), {
      hits: 100,
      heals: { every: 2.5, reach: 3, share: 0.08 },
    })!;
    const near = f.spawn(t.run, 'rat', at(8, 5), rat(), { hits: 50 })!;
    const far = f.spawn(t.run, 'rat', at(9, 5), rat(), { hits: 50 })!;
    for (const one of [healer, near, far]) one.creature.setHits(10);
    t.to(2.25);
    assert.equal(near.creature.hits, 10);
    t.to(2.5);
    assert.equal(healer.creature.hits, 18);
    assert.equal(near.creature.hits, 14);
    assert.equal(far.creature.hits, 10);
    assert.deepEqual(healed, [2]);
    near.creature.setHits(50);
    healer.creature.setHits(100);
    t.to(5);
    assert.deepEqual(healed, [2]);
  });

  test('the game’s own effect by key, every so often, for so long', () => {
    const t = setup();
    const f = foes<Run, GameHolder, Data>(t.g);
    const foe = f.spawn(t.run, 'rat', at(1, 1), rat(), { hits: 100 })!;
    let burns = 0;
    f.effect(t.run, foe, 'burn', { every: 0.5, lasts: 2, does: () => burns++ });
    assert.equal(f.hasEffect(foe, 'burn'), true);
    t.to(5);
    assert.equal(burns, 4);
    assert.equal(f.hasEffect(foe, 'burn'), false);
    f.effect(t.run, foe, 'burn', { every: 1, does: () => burns++ });
    t.to(7);
    assert.equal(f.endEffect(foe, 'burn'), true);
    t.to(9);
    assert.equal(burns, 6);
  });

  test('nothing works while the run holds still', () => {
    const t = setup();
    let still = true;
    const f = foes<Run, GameHolder, Data>(t.g, { still: () => still });
    const foe = f.spawn(t.run, 'rat', at(1, 1), rat(), { hits: 100, escapes: 1 })!;
    f.poison(t.run, foe, { each: 5, lasts: 10 });
    t.to(3);
    assert.equal(foe.creature.hits, 100);
    assert.equal(f.has(foe.serial), true);
    still = false;
    t.to(3.25);
    assert.equal(f.has(foe.serial), false);
  });

  test('getting away: told, then taken off; on the tick, or only by the game’s steering', () => {
    const t = setup();
    const log: string[] = [];
    const f = foes<Run, GameHolder, Data>(t.g, {
      escaped: (_r, foe) => log.push(`away ${foe.name} ${foe.creature.gone}`),
    });
    const imp = f.spawn(t.run, 'imp', at(1, 1), rat('imp'), { escapes: 25 })!;
    assert.equal(f.escaping(imp), true);
    assert.equal(imp.escapesAt, 25);
    t.to(24.75);
    assert.equal(f.escapeDue(imp), false);
    t.to(25);
    assert.deepEqual(log, ['away imp false']);
    assert.equal(imp.creature.gone, true);
    assert.equal(f.kills(t.run), 0);

    const u = setup();
    const g = foes<Run, GameHolder, Data>(u.g, { escapeOnTick: false });
    const two = g.spawn(u.run, 'imp', at(1, 1), rat('imp'), { escapes: 1 })!;
    u.to(3);
    assert.equal(g.has(two.serial), true);
    assert.equal(g.escapeDue(two), true);
    g.escape(u.run, two);
    assert.equal(g.has(two.serial), false);
  });

  test('a boss’s phases: once each, as its hits fall past each share, after the harm is told', () => {
    const t = setup();
    const log: string[] = [];
    const f = foes<Run, GameHolder, Data>(t.g, {
      harmed: (_r, foe) => log.push(`harmed ${foe.creature.hits}`),
      phase: (_r, foe, phase, share) => log.push(`phase ${phase} at ${share} (${foe.phase})`),
    });
    const boss = f.spawn(t.run, 'lich', at(1, 1), rat(), {
      hits: 100,
      boss: true,
      phases: [0.5, 0.2],
    })!;
    f.harm(t.run, boss, 49);
    f.harm(t.run, boss, 1);
    f.harm(t.run, boss, 1);
    f.harm(t.run, boss, 40);
    assert.deepEqual(log, [
      'harmed 51',
      'harmed 50',
      'phase 1 at 0.5 (1)',
      'harmed 49',
      'harmed 9',
      'phase 2 at 0.2 (2)',
    ]);
    // Both at once, in order.
    const other = f.spawn(t.run, 'lich', at(1, 1), rat(), { hits: 100, phases: [0.5, 0.2] })!;
    log.length = 0;
    f.harm(t.run, other, 90);
    assert.deepEqual(log, ['harmed 10', 'phase 1 at 0.5 (1)', 'phase 2 at 0.2 (2)']);
  });

  test('near and crowds', () => {
    const t = setup();
    const f = foes<Run, GameHolder, Data>(t.g);
    const spots = [
      [10, 10],
      [11, 10],
      [10, 11],
      [20, 20],
      [21, 20],
      [5, 5],
    ] as const;
    const made = spots.map(([x, y]) => f.spawn(t.run, 'rat', at(x, y), rat(`${x},${y}`))!);
    assert.deepEqual(
      f.near(t.run, { x: 9, y: 9 }, 4).map((foe) => foe.name),
      ['10,10', '11,10', '10,11', '5,5'],
    );
    made[1]!.creature.remove();
    assert.deepEqual(
      f.near(t.run, { x: 9, y: 9 }, 2).map((foe) => foe.name),
      ['10,10', '10,11'],
    );
    assert.deepEqual(
      f.crowds(t.run, { x: 12, y: 12 }, 20, 1, 2).map((foe) => foe.name),
      ['10,10', '20,20'],
    );
  });

  test('the part: a line and a view; all taken off as the run ends', () => {
    const t = setup();
    const f = foes<Run, GameHolder, Data>(t.g, {
      most: 50,
      name: { one: 'of the horde', many: 'of the horde' },
    });
    const part = t.parts.find((p) => p.name === 'foes')!;
    const a = f.spawn(t.run, 'rat', at(1, 1), rat(), { hits: 100 })!;
    f.spawn(t.run, 'lich', at(1, 1), rat(), { boss: true });
    f.spawn(t.run, 'imp', at(1, 1), rat(), { escapes: 30 });
    f.poison(t.run, a, { each: 1, lasts: 5 });
    f.slay(t.run, f.spawn(t.run, 'rat', at(1, 1), rat())!);
    assert.equal(
      part.line!(t.run),
      '3 of the horde on the field, 1 boss, 1 poisoned, 1 getting away, 1 slain',
    );
    assert.deepEqual(part.view!(t.run), {
      onField: 3,
      most: 50,
      bosses: 1,
      poisoned: 1,
      slowed: 0,
      held: 0,
      escaping: 1,
      kills: 1,
    });
    const all = [...f.of(t.run).values()];
    t.end();
    assert.ok(all.every((foe: Foe<Run, Data>) => foe.creature.gone));
    assert.equal(f.count(t.run), 0);
    assert.equal(part.line!(t.run), null);
  });

  test('a fault in the game’s own hook stops nothing else', () => {
    const t = setup();
    const spec: FoesSpec<Run, Data, unknown> = {
      harmed: () => {
        throw new Error('oops');
      },
    };
    (t.g.tools.engine as unknown as { attempt: unknown }).attempt = (
      _w: string,
      call: () => void,
    ) => {
      try {
        call();
      } catch {
        /* told to staff, in the game */
      }
    };
    const f = foes<Run, GameHolder, Data>(t.g, spec);
    const foe = f.spawn(t.run, 'rat', at(1, 1), rat())!;
    f.harm(t.run, foe, 20);
    assert.equal(f.has(foe.serial), false);
    assert.equal(f.kills(t.run), 1);
  });
});
