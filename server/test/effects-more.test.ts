import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import type { Effects } from '../scripts/game/effects.ts';
import {
  aura,
  byStep,
  checkDefinition,
  choose,
  explosion,
  fromDefinition,
  line,
  look,
  pattern,
  picture,
  plan,
  play,
  playingNow,
  point,
  ring,
  rotated,
  scaled,
  spinning,
  stopPlaying,
  telegraph,
  wait,
  words,
} from '../scripts/game/_fx/index.ts';
import { scene } from './support/scene.ts';
import { testRoles } from './support/roles.ts';

/**
 * The effects engine past what Vita-Nex's has: warnings before a strike,
 * shapes turned to any angle, spun and scaled, words and pictures on the
 * ground, chances, hues that change as an effect spreads; effects that move
 * with whoever they are on, seen by some alone, kept within each player's
 * share a second; auras; effects written as JSON, made on the panel and
 * kept; effects placed in the world; and what is playing, to stop it.
 */

const context = { facing: 0, random: () => 0.5 };
const key = (t: { dx: number; dy: number }) => `${t.dx},${t.dy}`;

describe('shapes and parts beyond the first', () => {
  test('a telegraph warns of the whole shape at once, always sent, and strikes after; only the strike touches', () => {
    const laid = plan(telegraph(ring(2), look(14089), { seconds: 1.5 }));
    const warning = laid.shots.filter((s) => s.t === 0);
    const strike = laid.shots.filter((s) => s.t > 0);
    assert.equal(warning.length, strike.length, 'the warning covers what is struck');
    assert.ok(warning.every((s) => s.priority === 'high' && s.duration === 30));
    assert.ok(strike.every((s) => s.t === 1.5));
    assert.ok(
      laid.touches.every((t) => t.t === 1.5),
      'nobody is harmed by the warning',
    );
  });
  test('turned to any angle, spun step by step, made bigger', () => {
    const north = line(3)(context).flat().map(key);
    const turned = rotated(line(3), 90)(context).flat().map(key);
    assert.deepEqual(north, ['0,-1', '0,-2', '0,-3']);
    assert.deepEqual(turned, ['1,0', '2,0', '3,0'], 'a quarter round clockwise: north to east');
    const spun = spinning(line(3), 90)(context);
    assert.deepEqual(
      spun.map((step) => step.map(key)),
      [['0,-1'], ['2,0'], ['0,3']],
    );
    assert.equal(scaled(point, 2)(context)[0]!.length, 4, 'a tile twice as big is a block of four');
  });
  test('words and pictures on the ground', () => {
    const hi = words('HI')(context);
    assert.equal(hi.length, 2, 'a letter a step');
    // H has 17 tiles, I 11.
    assert.deepEqual(
      hi.map((step) => step.length),
      [17, 11],
    );
    // Read across the screen: the tiles of one row all lie on one line of the screen (dx + dy the same).
    const topRow = hi[0]!.filter((t) => t.dy - t.dx === hi[0]![0]!.dy - hi[0]![0]!.dx);
    assert.ok(topRow.length >= 1);
    assert.equal(words('?')(context).length, 1);
    assert.equal(words('a b')(context).length, 2, 'a space is a gap, not a step');
    const art = picture(['#.#', '.#.', '#.#'])(context);
    assert.deepEqual(
      art.map((row) => row.map(key)),
      [['-1,-1', '1,-1'], ['0,0'], ['-1,1', '1,1']],
    );
  });
  test('one of several, by chance, the same from one seed; a value by step', () => {
    const fx = choose(pattern(point, look(1)), pattern(point, look(2)), pattern(point, look(3)));
    const picks = new Set(
      Array.from({ length: 30 }, (_, seed) => plan(fx, { seed }).shots[0]!.graphic),
    );
    assert.deepEqual([...picks].sort(), [1, 2, 3]);
    assert.deepEqual(plan(fx, { seed: 9 }), plan(fx, { seed: 9 }));
    const fading = plan(pattern(line(4), look(1, { hue: byStep([10, 20, 30, 40]) })));
    assert.deepEqual(
      fading.shots.map((s) => s.hue),
      [10, 20, 30, 40],
    );
  });
});

describe('effects written as JSON', () => {
  const definition = {
    sequence: [
      {
        pattern: { burst: '$range', reversed: true },
        looks: [{ graphic: 14089, blend: 'half transparent', hue: { range: [10, 20] } }],
        every: 0.1,
      },
      { wait: 0.2 },
      { telegraph: { ring: '$range+1' }, strike: [{ graphic: 13401 }], seconds: 1 },
      { preset: 'fire explosion', numbers: { range: 1 } },
    ],
  };
  test('built from its definition and numbers', () => {
    const laid = plan(fromDefinition(definition, { range: 2 }));
    assert.ok(laid.shots.some((s) => s.graphic === 14089 && s.hue >= 10 && s.hue <= 20));
    assert.ok(laid.shots.some((s) => s.graphic === 13401 && s.t > 1));
    const bigger = plan(fromDefinition(definition, { range: 4 }));
    assert.ok(bigger.shots.length > laid.shots.length);
  });
  test('what is wrong with one is said, and where', () => {
    assert.match(
      String(checkDefinition({ pattern: { blob: 2 }, looks: [] })),
      /pattern: is to name a shape/,
    );
    assert.match(
      String(checkDefinition({ pattern: { burst: '$size' }, looks: [{ graphic: 1 }] })),
      /\.pattern\.burst: it has no number called size/,
    );
    assert.match(
      String(checkDefinition({ pattern: { burst: 2 }, looks: [{ graphic: 1, blend: 'glow' }] })),
      /looks\[0\]\.blend: is to be one of/,
    );
    assert.match(
      String(checkDefinition({ preset: 'no such' })),
      /there is no effect called no such/,
    );
    assert.equal(checkDefinition(definition, { range: 1 }), undefined);
  });
});

describe('playing, beyond the first', () => {
  test('an effect that follows moves with whoever it is on', () => {
    const s = scene();
    const gm = s.person(1, 'Gm', 50, 50);
    const engine = s.scripts.being(gm).engine;
    play(engine, sequence2(), s.scripts.being(gm), { follow: true, ground: 'flat' });
    s.world.relocate(gm, { map: 0, x: 60, y: 60, z: 0 });
    for (let i = 0; i < 10; i++) s.clock.advance(100);
    const later = s.packets(gm, 0x70).at(-1)!;
    // A fixed effect at a spot: where they are now, a tile east of them.
    assert.deepEqual([later.readUInt16BE(12), later.readUInt16BE(14)], [61, 60]);
  });
  test('seen only by those it is for', () => {
    const s = scene();
    const one = s.person(1, 'One', 50, 50);
    const other = s.person(2, 'Other', 51, 51);
    play(s.scripts.being(one).engine, explosion('smoke', { range: 1 }), s.scripts.being(one), {
      seenBy: [s.scripts.being(one)],
    });
    assert.ok(s.packets(one, 0xc0).length > 0);
    assert.equal(s.packets(other, 0xc0).length, 0);
  });
  test("each player's share a second: the least left out first, the most never", () => {
    const s = scene();
    const gm = s.person(1, 'Gm', 50, 50);
    const engine = s.scripts.being(gm).engine;
    engine.setEffectBudget(50);
    const at = { map: 0, x: 50, y: 50, z: 0 };
    engine.effect(
      Array.from({ length: 200 }, () => ({ graphic: 1, at, priority: 'low' as const })),
    );
    const low = s.packets(gm, 0x70).length;
    assert.equal(low, 25, 'low ones only while half the share is left');
    engine.effect(Array.from({ length: 100 }, () => ({ graphic: 2, at })));
    const normal = s.packets(gm, 0x70).length - low;
    assert.equal(normal, 25, 'then the rest of the share');
    engine.effect(
      Array.from({ length: 30 }, () => ({ graphic: 3, at, priority: 'high' as const })),
    );
    assert.equal(s.packets(gm, 0x70).length - low - normal, 30, 'high ones always');
    assert.ok(engine.effectCounts().dropped >= 250);
    // A second later the share is whole again.
    s.clock.advance(1000);
    engine.effect({ graphic: 4, at });
    assert.equal(s.packets(gm, 0x70).at(-1)!.readUInt16BE(10), 4);
    engine.setEffectBudget(400);
  });
  test('an aura plays over and over until stopped, or they go; listed while it plays', () => {
    const s = scene();
    const gm = s.person(1, 'Gm', 50, 50);
    const engine = s.scripts.being(gm).engine;
    const glow = pattern(point, look(0x376a));
    const ended: string[] = [];
    const on = aura(engine, glow, s.scripts.being(gm), {
      every: 1,
      label: 'a test glow',
      onEnd: () => void ended.push('ended'),
    });
    for (let i = 0; i < 35; i++) s.clock.advance(100);
    assert.equal(s.packets(gm, 0x70).length, 4, 'four times in three and a half seconds');
    const listed = playingNow().find((one) => one.id === on.id)!;
    assert.equal(listed.kind, 'aura');
    assert.equal(listed.label, 'a test glow');
    assert.equal(stopPlaying(on.id), true);
    for (let i = 0; i < 20; i++) s.clock.advance(100);
    assert.equal(s.packets(gm, 0x70).length, 4, 'no more once stopped');
    assert.deepEqual(ended, ['ended']);
    // One on someone who leaves the map ends.
    aura(engine, glow, s.scripts.being(gm), { every: 1 });
    s.world.relocate(gm, { map: 1, x: 50, y: 50, z: 0 });
    for (let i = 0; i < 30; i++) s.clock.advance(100);
    assert.ok(!playingNow().some((one) => one.kind === 'aura'));
  });
});

/** A short effect a tile east of where it plays, three times over three tenths of a second. */
function sequence2() {
  return pattern(() => [[{ dx: 1, dy: 0 }], [{ dx: 1, dy: 0 }], [{ dx: 1, dy: 0 }]], look(7), {
    every: 0.3,
  });
}

describe('the effects system: made, placed, stopped', () => {
  const setUp = () => {
    const s = scene();
    const api = buildApi({
      ctx: {
        world: s.world,
        scripts: s.scripts,
        npcs: s.npcs,
        combat: s.combat,
        accounts: { all: () => [], get: () => undefined },
        sessions: new Map(),
        roles: testRoles({}, undefined, 'admin'),
      } as never,
      store: undefined as never,
      settings: undefined as never,
      metrics: undefined as never,
      audit: undefined as never,
      access: undefined as never,
      webhooks: undefined as never,
      startedAt: Date.now(),
      endSessionsOf: () => undefined,
      shutdown: undefined,
    });
    const read = async (path: string, query: Record<string, string> = {}) =>
      (await api.reads[path]!('boss' as never, new URLSearchParams(query))) as Record<
        string,
        unknown
      >;
    const act = async (path: string, body: object) =>
      (await api.actions[path]!.run(body as never, 'boss')) as
        string | { message: string; data: Record<string, unknown> };
    const effects = () => s.world.services.get('effects') as unknown as Effects;
    return { s, read, act, effects };
  };

  test('an effect made on the panel: checked, kept, played by name, deleted', async () => {
    const { s, read, act, effects } = setUp();
    const definition = {
      pattern: { words: 'HI', atOnce: true },
      looks: [{ graphic: 0x376a, hue: '$hue', blend: 'lighten more' }],
    };
    // Planned unsaved, for the panel's preview.
    const planned = (await read('/api/effects/plan', {
      definition: JSON.stringify(definition),
      numbers: JSON.stringify({ hue: 33 }),
    })) as { shots: { hue: number }[] };
    assert.equal(planned.shots.length, 28);
    assert.ok(planned.shots.every((one) => one.hue === 33));
    await assert.rejects(
      read('/api/effects/plan', { definition: JSON.stringify({ pattern: 1 }) }),
      { status: 422 },
    );
    // Not saved with a fault, nor under a name of the game's own.
    await assert.rejects(
      act('/api/effects/save', { name: 'greeting', definition: { pattern: { blob: 1 } } }),
      { status: 422 },
    );
    await assert.rejects(act('/api/effects/save', { name: 'fire explosion', definition }), {
      status: 422,
    });
    await assert.rejects(
      act('/api/effects/save', { name: 'greeting', definition }),
      {
        status: 422,
      },
      'it uses $hue, which it has no number for',
    );
    const saved = await act('/api/effects/save', {
      name: 'greeting',
      description: 'Hi, in sparkles.',
      numbers: { hue: { label: 'Hue', least: 0, most: 3000, default: 1153 } },
      definition,
    });
    assert.match(typeof saved === 'string' ? saved : saved.message, /Made greeting/);
    const listed = (await read('/api/effects')) as {
      effects: { name: string; group: string; definition: unknown }[];
      made: { name: string; by: string }[];
    };
    assert.equal(listed.effects.find((one) => one.name === 'greeting')!.group, 'made on the panel');
    assert.deepEqual(
      listed.made.map((one) => [one.name, one.by]),
      [['greeting', 'boss']],
    );
    // Played by name, as staff would.
    const gm = s.person(1, 'Gm', 50, 50);
    gm.accessLevel = 2;
    s.scripts.command(gm, '[fx greeting 40');
    assert.ok(
      s.told(gm).some((line) => /^greeting: 28 effects/.test(line)),
      s.told(gm).join(' | '),
    );
    assert.ok(s.events.some((e) => e.type === 'definition.saved'));
    // Deleted, it is gone.
    await act('/api/effects/delete', { name: 'greeting' });
    assert.ok(
      !((await read('/api/effects')) as { effects: { name: string }[] }).effects.some(
        (one) => one.name === 'greeting',
      ),
    );
    await assert.rejects(act('/api/effects/delete', { name: 'greeting' }), { status: 404 });
    void effects;
  });

  test('an effect placed in the world plays while a player is near, and is taken away', async () => {
    const { s, read, act, effects } = setUp();
    const placed = await act('/api/effects/place', {
      effect: 'smoke explosion',
      at: { x: 100, y: 100, z: 0 },
      every: 2,
      numbers: { range: 1 },
    });
    const id = (placed as unknown as { data: { id: number } }).data.id;
    // Nobody near: nothing.
    for (let i = 0; i < 50; i++) s.clock.advance(100);
    const far = s.person(1, 'Far', 160, 160);
    assert.equal(s.packets(far, 0xc0).length, 0);
    // Someone near: it plays, again and again.
    const near = s.person(2, 'Near', 102, 100);
    for (let i = 0; i < 50; i++) s.clock.advance(100);
    const seen = s.packets(near, 0xc0).length;
    assert.ok(seen >= 2 * 9, `${seen}`);
    assert.equal(((await read('/api/effects')) as { placed: { id: number }[] }).placed[0]!.id, id);
    await act('/api/effects/unplace', { id });
    for (let i = 0; i < 50; i++) s.clock.advance(100);
    assert.equal(s.packets(near, 0xc0).length, seen, 'taken away, it plays no more');
    assert.deepEqual(effects().placed(), []);
    assert.ok(s.events.some((e) => e.type === 'effects.placed'));
    assert.ok(s.events.some((e) => e.type === 'effects.unplaced'));
  });

  test('what is playing is listed, and stopped', async () => {
    const { s, read, act } = setUp();
    const gm = s.person(1, 'Gm', 50, 50);
    await act('/api/effects/play', { effect: 'earthquake', at: { x: 50, y: 50 } });
    const playing = (
      (await read('/api/effects/playing')) as {
        playing: { id: number; label: string }[];
      }
    ).playing;
    const quake = playing.find((one) => one.label === 'earthquake')!;
    assert.ok(quake);
    const before = s.packets(gm, 0xc0).length + s.packets(gm, 0x70).length;
    await act('/api/effects/stop', { id: quake.id });
    for (let i = 0; i < 40; i++) s.clock.advance(100);
    assert.equal(s.packets(gm, 0xc0).length + s.packets(gm, 0x70).length, before);
    await assert.rejects(act('/api/effects/stop', { id: quake.id }), { status: 404 });
    assert.ok(s.events.some((e) => e.type === 'effects.stopped'));
    void wait;
  });
});
