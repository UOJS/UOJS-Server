import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import { EffectBlend, graphicEffect } from '../src/network/outgoing/effects.ts';
import { ClientArt } from '../src/world/client-art.ts';
import {
  burst,
  cone,
  explosion,
  funnel,
  lineBetween,
  look,
  missile,
  pattern,
  plan,
  planPreset,
  play,
  point,
  repeat,
  reversed,
  ring,
  sequence,
  star,
  travelTime,
  wait,
} from '../scripts/game/_fx/index.ts';
import { scene } from './support/scene.ts';
import { testRoles } from './support/roles.ts';

/**
 * The effects engine: the hued effect packet, the shapes, an effect planned
 * (the same from one seed, thinned to its most, missiles landing when the
 * client lands them), played in the world (each moment's effects sent
 * together, each tile told once, stopped part way), staff's [fx, the API,
 * and how the client's art is animated.
 */

const offsets = (steps: { dx: number; dy: number }[][]) =>
  steps.map((step) => step.map((t) => `${t.dx},${t.dy}`).sort());

describe('the effect packet', () => {
  const at = { x: 100, y: 200, z: 5 };
  test('plain where it has no hue nor blending (0x70), hued where it has (0xC0)', () => {
    const plain = graphicEffect({
      kind: 2,
      source: 0,
      target: 0,
      graphic: 0x3709,
      from: at,
      to: at,
      speed: 10,
      duration: 20,
    });
    assert.equal(plain[0], 0x70);
    assert.equal(plain.length, 28);
    const hued = graphicEffect({
      kind: 2,
      source: 0,
      target: 0,
      graphic: 0x3709,
      from: at,
      to: at,
      speed: 10,
      duration: 20,
      hue: 0x0480,
      blend: EffectBlend.halfTransparent,
    });
    assert.equal(hued[0], 0xc0);
    assert.equal(hued.length, 36);
    assert.equal(hued.readUInt16BE(10), 0x3709);
    assert.equal(hued.readUInt32BE(28), 0x0480);
    assert.equal(hued.readUInt32BE(32), 5);
  });
});

describe('shapes', () => {
  const context = { facing: 0, random: () => 0.5 };
  test('a burst is its rings, nearest first, round', () => {
    const steps = burst(2)(context);
    assert.deepEqual(steps[0], [{ dx: 0, dy: 0 }]);
    assert.equal(steps.length, 3);
    assert.ok(!steps.flat().some((t) => t.dx === 2 && t.dy === 2), 'the corner is farther than 2');
    assert.deepEqual(offsets(reversed(burst(2))(context)), offsets(steps).reverse());
    assert.equal(ring(3)(context).length, 1);
  });
  test('a wave faces the way it is aimed, the same shape turned', () => {
    const north = cone(4)({ ...context, facing: 0 }).flat();
    const east = cone(4)({ ...context, facing: 2 }).flat();
    assert.equal(north.length, east.length);
    assert.ok(north.every((t) => t.dy < 0));
    assert.ok(east.every((t) => t.dx > 0));
    // Turned a quarter: north's (x, y) is east's (-y, x).
    assert.deepEqual(
      north.map((t) => `${-t.dy},${t.dx}`).sort(),
      east.map((t) => `${t.dx},${t.dy}`).sort(),
    );
  });
  test('a pentagram is five strokes; a line runs end to end', () => {
    const strokes = star(5)(context);
    assert.equal(strokes.length, 5);
    assert.deepEqual(lineBetween({ dx: 0, dy: 0 }, { dx: 3, dy: -1 }).at(-1), { dx: 3, dy: -1 });
    assert.equal(lineBetween({ dx: 0, dy: 0 }, { dx: 4, dy: 4 }).length, 5);
  });
  test('a funnel climbs and widens, a circle of points to each layer', () => {
    const steps = funnel({ travel: 3, height: 40, climb: 10, width: 4 })({ ...context, facing: 2 });
    assert.equal(steps.length, 4, 'one step to each tile it travels, the first where it begins');
    const top = steps[0]!.filter((t) => t.dz === 30);
    assert.ok(top.length > 1 && top.length <= 12);
    assert.ok(
      steps[3]!.every((t) => t.dx >= 3 - 4),
      'it has moved east',
    );
  });
});

describe('planning', () => {
  test('the same seed, the same plan; another seed, another throw', () => {
    const fx = pattern(burst(3), look([1, 2, 3, 4, 5], { hue: { range: [10, 90] } }));
    assert.deepEqual(plan(fx, { seed: 7 }), plan(fx, { seed: 7 }));
    assert.notDeepEqual(plan(fx, { seed: 7 }).shots, plan(fx, { seed: 8 }).shots);
  });
  test('steps come so far apart; a look comes its delay after its step; each tile is told once a step', () => {
    const laid = plan(
      pattern(burst(2), [look(10), look(11, { delay: 0.2 })], { every: 0.25, sound: 99 }),
    );
    const firstOf = (graphic: number, far: number) =>
      laid.shots.find(
        (s) => s.graphic === graphic && Math.max(Math.abs(s.at.dx), Math.abs(s.at.dy)) === far,
      )!;
    assert.equal(firstOf(10, 0).t, 0);
    assert.equal(firstOf(10, 2).t, 0.5);
    assert.equal(firstOf(11, 2).t, 0.7);
    assert.equal(laid.touches.length, laid.shots.length / 2);
    assert.deepEqual(laid.sounds, [{ t: 0, at: { dx: 0, dy: 0, dz: 0 }, sound: 99 }]);
    assert.equal(laid.lasts, 0.7);
  });
  test('sequences, repeats and waits add up', () => {
    const one = pattern(point, look(1), { every: 0 });
    const laid = plan(sequence(one, wait(1), repeat(one, 3, 0.5)));
    assert.deepEqual(
      laid.shots.map((s) => s.t),
      [0, 1, 1.5, 2],
    );
  });
  test('too many shots are thinned evenly, step by step, keeping its shape', () => {
    const fx = pattern(burst(15), [look(1), look(2)]);
    const whole = plan(fx, { most: 100000 });
    const thin = plan(fx, { most: 300 });
    assert.ok(thin.shots.length <= 300 && thin.shots.length > 250, `${thin.shots.length}`);
    assert.equal(thin.trimmed, whole.shots.length - thin.shots.length);
    // Every step still has some.
    assert.equal(
      new Set(thin.shots.map((s) => s.step)).size,
      new Set(whole.shots.map((s) => s.step)).size,
    );
  });
  test('a missile lands when the client lands it, and what follows plays there then', () => {
    // A tile east is (22, 22) on the screen, 31 pixels; ten tiles 311; the client stops 22 short, at 1,100 a second for speed 10.
    assert.equal(
      travelTime({ dx: 0, dy: 0, dz: 0 }, { dx: 10, dy: 0, dz: 0 }, 10).toFixed(4),
      ((Math.hypot(220, 220) - 22) / 1100).toFixed(4),
    );
    const laid = plan(
      missile(look(0x36d4, { speed: 10 }), { then: pattern(point, look(0x36bd)) }),
      { target: { dx: 10, dy: 0 } },
    );
    const [flying, burstAt] = laid.shots;
    assert.equal(flying!.kind, 'moving');
    assert.equal(flying!.to, 'target');
    assert.equal(burstAt!.t, flying!.lands);
    assert.deepEqual(burstAt!.at, { dx: 10, dy: 0, dz: 0 });
    assert.deepEqual(laid.landings, [{ t: flying!.lands, at: { dx: 10, dy: 0, dz: 0 } }]);
  });
  test('every effect named comes out within its most, at its least and its most', async () => {
    const { allPresets, declareEffects, declareMoreEffects } =
      await import('../scripts/game/_fx/index.ts');
    declareEffects('test');
    declareMoreEffects('test');
    const wrong: string[] = [];
    for (const one of allPresets())
      for (const range of [0, 15]) {
        const laid = planPreset(one.name, {
          numbers: { range, repeat: 0 },
          target: { dx: 5, dy: 1 },
        })!;
        if (laid.shots.length === 0 || laid.shots.length > 1500)
          wrong.push(`${one.name} at ${range}: ${laid.shots.length}`);
      }
    assert.deepEqual(wrong, []);
  });
});

describe('walls', () => {
  test('a wall stands a tile ahead, across the way it faces, its field art turned to match', async () => {
    const { fieldWall, wall: across } = await import('../scripts/game/_fx/index.ts');
    const north = plan(fieldWall('fire', { range: 2 }), { facing: 0 });
    assert.deepEqual(north.shots.map((s) => `${s.at.dx},${s.at.dy}`).sort(), [
      '-1,-1',
      '-2,-1',
      '0,-1',
      '1,-1',
      '2,-1',
    ]);
    assert.ok(
      north.shots.every((s) => s.graphic === 0x398c),
      'east to west',
    );
    const east = plan(fieldWall('fire', { range: 2 }), { facing: 2 });
    assert.ok(east.shots.every((s) => s.at.dx === 1));
    assert.ok(
      east.shots.every((s) => s.graphic === 0x3996),
      'north to south',
    );
    // From the middle outward.
    assert.deepEqual(across(2)({ facing: 0, random: () => 0 })[0], [{ dx: 0, dy: 0 }]);
  });
});

describe('playing', () => {
  test('each moment sent together, as the clock comes to it; each tile told once a step; done at the end', () => {
    const s = scene();
    const gm = s.person(1, 'Gm', 50, 50);
    const engine = s.scripts.being(gm).engine;
    const sent = () => [...s.packets(gm, 0x70), ...s.packets(gm, 0xc0)].length;
    const tiles: string[] = [];
    let done = 0;
    const playing = play(engine, explosion('fire', { range: 2, speed: 10 }), s.scripts.being(gm), {
      onTile: (spot) => void tiles.push(`${spot.x},${spot.y}`),
      onDone: () => void done++,
      seed: 3,
    });
    const atFirst = playing.plan.shots.filter((shot) => shot.t === 0).length;
    assert.equal(sent(), atFirst, 'the first moment at once');
    for (let i = 0; i < 20; i++) s.clock.advance(100);
    assert.equal(sent(), playing.plan.shots.length, 'all of it, in the end');
    assert.equal(tiles.length, playing.plan.touches.length);
    assert.equal(new Set(tiles).size, tiles.length, 'each tile once');
    assert.ok(tiles.includes('50,50') && tiles.includes('52,50'));
    assert.equal(done, 1);
    // Fire blends half transparent: hued packets; its second look is plain.
    assert.ok(s.packets(gm, 0xc0).length > 0 && s.packets(gm, 0x70).length > 0);
  });
  test('stopped part way, nothing more is sent', () => {
    const s = scene();
    const gm = s.person(1, 'Gm', 50, 50);
    const playing = play(s.scripts.being(gm).engine, explosion('smoke', { range: 6 }), {
      map: 0,
      x: 60,
      y: 60,
      z: 0,
    });
    s.clock.advance(150);
    playing.stop();
    const sent = s.packets(gm, 0xc0).length;
    for (let i = 0; i < 20; i++) s.clock.advance(100);
    assert.equal(s.packets(gm, 0xc0).length, sent);
    assert.ok(sent < playing.plan.shots.length);
  });
  test('a missile flies at someone, following them, and lands when the client lands it', () => {
    const s = scene();
    const gm = s.person(1, 'Gm', 50, 50);
    const foe = s.person(2, 'Foe', 56, 50);
    const landed: string[] = [];
    play(
      s.scripts.being(gm).engine,
      missile(look(0x36d4), { explodes: true }),
      s.scripts.being(gm),
      { target: s.scripts.being(foe), onLand: (spot) => void landed.push(`${spot.x},${spot.y}`) },
    );
    const [flying] = s.packets(gm, 0x70);
    assert.ok(flying);
    assert.equal(flying[1], 0, 'a moving effect');
    assert.equal(flying.readUInt32BE(2), gm.serial);
    assert.equal(flying.readUInt32BE(6), foe.serial, 'it follows its target');
    assert.equal(flying[27], 1, 'and bursts');
    assert.deepEqual(landed, []);
    for (let i = 0; i < 10; i++) s.clock.advance(100);
    assert.deepEqual(landed, ['56,50']);
  });
  test('staff play one by name with [fx; [fx list names them', async () => {
    const s = scene();
    const gm = s.person(1, 'Gm', 50, 50);
    gm.accessLevel = 2;
    assert.equal(s.scripts.command(gm, '[fx list'), true);
    assert.ok(s.told(gm).some((line) => /explosions: .*fire explosion/.test(line)));
    s.scripts.command(gm, '[fx fire explosion 3');
    for (let i = 0; i < 20; i++) s.clock.advance(100);
    assert.ok(
      s.told(gm).some((line) => /^fire explosion: \d+ effects/.test(line)),
      s.told(gm).join(' | '),
    );
    assert.ok(s.packets(gm, 0xc0).length > 10);
    s.scripts.command(gm, '[fx no such thing');
    assert.ok(s.told(gm).some((line) => /There is no effect called no such thing/.test(line)));
    // Not for players.
    const player = s.person(3, 'Player', 52, 52);
    s.scripts.command(player, '[fx fire explosion');
    assert.ok(!s.told(player).some((line) => /^fire explosion:/.test(line)), 'a player may not');
  });
});

describe('the panel and the API', () => {
  test('the catalogue, a plan, and one played at a spot', async () => {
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
    const act = async (body: object) => {
      const said = await api.actions['/api/effects/play']!.run(body as never, 'boss');
      return said as { message: string; data: Record<string, unknown> };
    };
    const catalogue = (await read('/api/effects')) as {
      available: boolean;
      effects: { name: string; group: string; aims: string | null; numbers: { key: string }[] }[];
    };
    assert.equal(catalogue.available, true);
    const names = catalogue.effects.map((one) => one.name);
    for (const name of ['fire explosion', 'water wave', 'tornado', 'fire pentagram', 'fireball'])
      assert.ok(names.includes(name), name);
    assert.equal(catalogue.effects.find((one) => one.name === 'fire wave')!.aims, 'facing');
    assert.deepEqual(
      catalogue.effects.find((one) => one.name === 'fire explosion')!.numbers.map((n) => n.key),
      ['range', 'speed', 'repeat', 'reverse'],
    );
    const planned = (await read('/api/effects/plan', {
      effect: 'Fire Explosion',
      range: '2',
      seed: '4',
    })) as { shots: unknown[]; numbers: Record<string, number> };
    assert.equal(planned.numbers['range'], 2);
    assert.equal(
      planned.shots.length,
      planPreset('fire explosion', { numbers: { range: 2 }, seed: 4 })!.shots.length,
    );
    await assert.rejects(read('/api/effects/plan', { effect: 'nothing' }), { status: 404 });
    // Played at a spot, seen by whoever stands near.
    const near = s.person(1, 'Near', 70, 70);
    const said = await act({
      effect: 'fire explosion',
      at: { x: 70, y: 71 },
      numbers: { range: 1 },
    });
    assert.match(said.message, /^Played fire explosion at 70, 71/);
    assert.ok(s.packets(near, 0xc0).length > 0);
    await assert.rejects(act({ effect: 'fire explosion' }), { status: 409 });
    await assert.rejects(act({ effect: 'nothing', at: { x: 1, y: 1 } }), { status: 404 });
    await assert.rejects(act({ effect: 'fire explosion', at: 999999 }), { status: 404 });
  });
});

const DIR = await mkdtemp(join(tmpdir(), 'uojs-animdata-'));
after(() => rm(DIR, { recursive: true, force: true }));

describe('the client art', () => {
  test('how a piece of art is animated, from animdata.mul', async () => {
    // Blocks of eight entries of 68 bytes after a header of four: graphic 9 is the second of the second block.
    const data = Buffer.alloc(4 + 68 * 8 + 4 + 68 * 8);
    const at = 9 * 68 + 4 * ((9 >> 3) + 1);
    data.writeInt8(0, at);
    data.writeInt8(1, at + 1);
    data.writeInt8(-1, at + 2);
    data[at + 65] = 3;
    data[at + 66] = 2;
    await writeFile(join(DIR, 'AnimData.mul'), data);
    const art = new ClientArt(DIR);
    assert.deepEqual(art.animation(9), { frames: [9, 10, 8], interval: 2 });
    assert.equal(art.animation(10), undefined, 'not animated');
    assert.equal(art.animation(5000), undefined, 'past the end');
  });
});
