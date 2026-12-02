import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { ManualClock } from '@uojs/protocol';
import { createLogger } from '../src/log.ts';
import { spell, system, type SystemKind } from '../src/scripting/index.ts';
import { ScriptSystem, startOrder } from '../src/scripting/runtime.ts';
import type { EraKey } from '../src/world/eras.ts';
import { GameLoop } from '../src/world/game-loop.ts';
import { SkillUseSystem } from '../src/world/skill-use.ts';
import { World } from '../src/world/world.ts';
import { AfflictionSystem, CombatSystem, NpcSystem } from './support/engines.ts';
import { GAME, GAME_DIR, bestiary } from './support/game.ts';
import { TEST_MAPS } from './support/terrain.ts';

/**
 * The order systems are set up in, and so the order of everything they add
 * (whose rule speaks first, how a name is put together, who hears speech
 * first), is the order of their names, and never the order their files are
 * read in. These tests read the game's scripts in other orders and expect
 * the same game: the same order of everything, the same winner of every name,
 * the same number for every spell and the same kind for every graphic.
 */

type AnyKind = (typeof GAME)[number];

/** What the systems' host keeps, as far as these tests look: every list that is asked in order. */
interface Host {
  running: { key: string }[];
  speech: { system: string }[];
  crimes: { system: string }[];
  harms: { system: string }[];
  deaths: { system: string }[];
  hurts: { system: string }[];
  heals: { system: string }[];
  arrivals: { system: string }[];
  gifts: { system: string }[];
  beingUses: { system: string }[];
  handlings: { system: string }[];
  stores: { system: string }[];
  spawns: { system: string }[];
  gear: { system: string }[];
  helps: { system: string }[];
  namers: { system: string }[];
  rules: { system: string; what: string }[];
  adjustments: { system: string; what: string }[];
  regions: { system: string; name: string }[];
  packets: Map<number, { system: string }[]>;
  commands: Map<string, { system: string }>;
}

interface Kept {
  creatures: Map<string, { kind: { key: string }; file: string }>;
  items: Map<string, { kind: { key: string }; file: string }>;
  spells: Map<string, { id: number; kind: { key: string } }>;
  kernels: Map<string, { kind: { key: string } }>;
  plainKinds: { key: string }[];
  everyOne: Map<number, { key: string }>;
  systems: Host;
  errors: { where: string; message: string }[];
}

/** A server's scripts with no shard of its own, in an era, given the kinds in the order handed. */
async function loaded(era: EraKey, kinds: readonly AnyKind[]): Promise<ScriptSystem> {
  const world = new World(TEST_MAPS);
  world.setEra(era, { by: 'a test', backup: null });
  const loop = new GameLoop(new ManualClock(), 50, (error) => {
    throw error;
  });
  const npcs = new NpcSystem(world, loop);
  const combat = new CombatSystem(world, loop, npcs);
  npcs.combat = combat;
  const afflictions = new AfflictionSystem(world, loop, combat);
  const scripts = new ScriptSystem({
    world,
    loop,
    npcs,
    combat,
    afflictions,
    log: createLogger('silent'),
    teleport: (mobile, to) => world.relocate(mobile, to),
  });
  npcs.scripts = scripts;
  for (const kind of kinds) scripts.builtin(kind);
  scripts.attach({ skills: new SkillUseSystem(world, loop) });
  await scripts.load(null);
  return scripts;
}

/** Everything whose order or winner could follow the order files are read in. */
function orders(scripts: ScriptSystem): Record<string, unknown> {
  const kept = scripts as unknown as Kept;
  const host = kept.systems;
  const of = (list: { system: string }[]): string[] => list.map((one) => one.system);
  const lists: Record<string, string[]> = {
    onSpeech: of(host.speech),
    onCrime: of(host.crimes),
    onHarm: of(host.harms),
    onDeath: of(host.deaths),
    onHurt: of(host.hurts),
    onHeal: of(host.heals),
    onArrive: of(host.arrivals),
    onGive: of(host.gifts),
    onUseBeing: of(host.beingUses),
    onHandle: of(host.handlings),
    onStore: of(host.stores),
    onSpawn: of(host.spawns),
    onGearChange: of(host.gear),
    help: of(host.helps),
    nameAs: of(host.namers),
    regions: host.regions.map((region) => `${region.system}:${region.name}`),
    commands: [...host.commands].map(([name, command]) => `${command.system}:${name}`),
  };
  for (const rule of host.rules) (lists[`forbid ${rule.what}`] ??= []).push(rule.system);
  for (const one of host.adjustments) (lists[`adjust ${one.what}`] ??= []).push(one.system);
  for (const [id, list] of host.packets) lists[`packet ${id}`] = of(list);
  return {
    start: host.running.map((one) => one.key),
    lists,
    creatures: [...kept.creatures.values()].map(({ kind, file }) => `${kind.key} ${file}`),
    items: [...kept.items.values()].map(({ kind }) => kind.key),
    spells: [...kept.spells.values()].map(({ id, kind }) => `${id} ${kind.key}`),
    kernels: [...kept.kernels.keys()],
    plain: kept.plainKinds.map((kind) => kind.key),
    everyOne: [...kept.everyOne].map(([graphic, kind]) => `${graphic} ${kind.key}`),
    errors: kept.errors.map((error) => `${error.where}: ${error.message}`),
  };
}

/** The same kinds in another order, the same each time for a seed. */
function shuffled<T>(list: readonly T[], seed: number): T[] {
  const out = [...list];
  let s = seed;
  const next = (): number => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

const ALL = [...GAME, ...(await bestiary())];
const systemsOf = (kinds: readonly AnyKind[]): SystemKind[] =>
  kinds.filter((kind): kind is SystemKind => kind.made === 'system');

describe('the order systems are set up in', () => {
  for (const era of ['t2a', 'aos', 'ml', 'ej'] as const)
    test(`does not follow the order the game's files are read in (${era})`, async () => {
      const read = orders(await loaded(era, ALL));
      assert.deepEqual(read['errors'], [], "the game's own scripts describe nothing twice");
      for (const seed of [1, 7]) {
        const again = orders(await loaded(era, shuffled(ALL, seed)));
        assert.deepEqual(again, read, `read in another order (${seed}), the game is the same`);
      }
      // Nor backwards, which puts every system's file the other side of every other's.
      assert.deepEqual(orders(await loaded(era, [...ALL].reverse())), read);
    });

  test("is by name, but for those that say where they go, in every era; a server reading the game's folder has the same", async () => {
    const said = systemsOf(GAME).filter((kind) => kind.before || kind.after);
    const moved = new Set(said.map((kind) => kind.key));
    for (const era of [
      't2a',
      'uor',
      'td',
      'lbr',
      'aos',
      'se',
      'ml',
      'sa',
      'hs',
      'tol',
      'ej',
    ] as const) {
      const scripts = await loaded(era, GAME);
      const start = orders(scripts)['start'] as string[];
      const rest = start.filter((key) => !moved.has(key));
      assert.deepEqual(
        rest,
        [...rest].sort(),
        `${era}: the others are in the order of their names`,
      );
      for (const kind of said) {
        const at = start.indexOf(kind.key);
        if (at < 0) continue;
        for (const other of kind.before ?? [])
          if (start.includes(other))
            assert.ok(at < start.indexOf(other), `${era}: ${kind.key} before ${other}`);
        for (const other of kind.after ?? [])
          if (start.includes(other))
            assert.ok(at > start.indexOf(other), `${era}: ${kind.key} after ${other}`);
      }
    }
    // A server reads the game's folder file by file; what it sets up is the same as from the kinds in any order.
    const world = new World(TEST_MAPS);
    world.setEra('ej', { by: 'a test', backup: null });
    const loop = new GameLoop(new ManualClock(), 50, (error) => {
      throw error;
    });
    const npcs = new NpcSystem(world, loop);
    const combat = new CombatSystem(world, loop, npcs);
    npcs.combat = combat;
    const scripts = new ScriptSystem({
      world,
      loop,
      npcs,
      combat,
      afflictions: new AfflictionSystem(world, loop, combat),
      log: createLogger('silent'),
      teleport: (mobile, to) => world.relocate(mobile, to),
      gameDir: () => GAME_DIR,
    });
    npcs.scripts = scripts;
    scripts.attach({ skills: new SkillUseSystem(world, loop) });
    await scripts.load(null);
    const fromFolder = orders(scripts);
    const fromKinds = orders(await loaded('ej', shuffled(ALL, 3)));
    for (const key of ['start', 'lists', 'items', 'spells', 'kernels', 'plain', 'everyOne'])
      assert.deepEqual(fromFolder[key], fromKinds[key], key);
  });
});

describe('startOrder', () => {
  const keys = (list: Parameters<typeof startOrder>[0]): string[] => startOrder(list).order;

  test('is by name, the game before the shard and what is mixed in last', () => {
    assert.deepEqual(
      keys([
        { key: 'young', group: 0 },
        { key: 'mixed', group: 2 },
        { key: 'bounty', group: 1 },
        { key: 'arena', group: 1 },
        { key: 'guilds', group: 0 },
      ]),
      ['guilds', 'young', 'arena', 'bounty', 'mixed'],
    );
  });

  test('moves only the system that says where it goes', () => {
    const plain = ['a', 'b', 'c', 'd', 'e', 'f'].map((key) => ({ key, group: 0 }));
    // e before b: e is set up just before b, and nothing else moves.
    assert.deepEqual(
      keys(plain.map((one) => (one.key === 'e' ? { ...one, before: ['b'] } : one))),
      ['a', 'e', 'b', 'c', 'd', 'f'],
    );
    // b after e: b is set up just after e, and nothing else moves.
    assert.deepEqual(keys(plain.map((one) => (one.key === 'b' ? { ...one, after: ['e'] } : one))), [
      'a',
      'c',
      'd',
      'e',
      'b',
      'f',
    ]);
    // Before the first of several; after the last of several.
    assert.deepEqual(
      keys(plain.map((one) => (one.key === 'f' ? { ...one, before: ['d', 'b'] } : one))),
      ['a', 'f', 'b', 'c', 'd', 'e'],
    );
    assert.deepEqual(
      keys(plain.map((one) => (one.key === 'a' ? { ...one, after: ['c', 'e'] } : one))),
      ['b', 'c', 'd', 'e', 'a', 'f'],
    );
    // Before one that is itself before another.
    assert.deepEqual(
      keys(
        plain.map((one) =>
          one.key === 'f'
            ? { ...one, before: ['e'] }
            : one.key === 'e'
              ? { ...one, before: ['b'] }
              : one,
        ),
      ),
      ['a', 'f', 'e', 'b', 'c', 'd'],
    );
  });

  test('passes over a name that is not there, and sets up every one of a circle by name', () => {
    assert.deepEqual(
      startOrder([
        { key: 'b', group: 0, before: ['nobody'], after: ['nor-them'] },
        { key: 'a', group: 0 },
      ]),
      { order: ['a', 'b'], circular: [] },
    );
    const circle = startOrder([
      { key: 'c', group: 0, before: ['b'] },
      { key: 'b', group: 0, before: ['c'] },
      { key: 'a', group: 0 },
    ]);
    assert.deepEqual(circle.order, ['a', 'b', 'c']);
    assert.deepEqual([...circle.circular].sort(), ['b', 'c']);
  });
});

describe('a system saying where it goes', () => {
  test('is told by name, as one of its options', () => {
    const kind = system('late', () => {}, { after: [' Pets '], before: ['young'] });
    assert.deepEqual(kind.after, ['pets']);
    assert.deepEqual(kind.before, ['young']);
    assert.equal(system('plain', () => {}).before, undefined);
    assert.throws(() => system('late', () => {}, { after: ['late'] }), /cannot go after itself/);
    assert.throws(
      () => system('late', () => {}, { before: ['Not A Name!'] }),
      /not a system's name/,
    );
  });

  test('goes where it says on a server, and two that each say they go first are set up and reported', async () => {
    const heard: string[] = [];
    const listener = (key: string, options?: Parameters<typeof system>[2]): SystemKind =>
      system(key, ({ onLogin }) => onLogin(() => void heard.push(key)), options);
    const scripts = await loaded('t2a', [
      listener('zeta', { before: ['alpha'] }),
      listener('alpha'),
      listener('mid'),
      listener('omega', { before: ['psi'] }),
      listener('psi', { before: ['omega'] }),
    ]);
    const start = orders(scripts)['start'] as string[];
    assert.deepEqual(
      start.filter((key) => ['zeta', 'alpha', 'mid', 'omega', 'psi'].includes(key)),
      ['zeta', 'alpha', 'mid', 'omega', 'psi'],
    );
    assert.ok(
      (orders(scripts)['errors'] as string[]).some((error) =>
        error.includes('the systems omega, psi each say they go before or after another of them'),
      ),
    );
  });
});

describe('spells in no book', () => {
  test('are numbered by name, whatever order they are read in', async () => {
    const made = ['zap', 'bolt', 'mist'].map((key) =>
      spell(key, { circle: 1, words: key, cast: () => {} }),
    );
    const numbers = async (kinds: readonly AnyKind[]): Promise<string[]> =>
      (orders(await loaded('t2a', kinds))['spells'] as string[]).filter((one) =>
        /^\d+ (zap|bolt|mist)$/.test(one),
      );
    const one = await numbers(made);
    assert.deepEqual(one, ['1000 bolt', '1001 mist', '1002 zap']);
    assert.deepEqual(await numbers([...made].reverse()), one);
  });
});
