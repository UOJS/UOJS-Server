import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { SpawnerSpec } from '../src/world/spawner-spec.ts';
import { scene, type Scene } from './support/scene.ts';

/**
 * The spawner findings of the 3 December audit: a steady spawner farmed refills one by one as each
 * wait is up, a stage spawner keeps its stage over a restart, a duration runs again after one, and
 * a stage's last kill brings the next at once.
 */

interface Creatures {
  spawnerStatus(id: number): Record<string, unknown> | undefined;
  spawned(id: number): number[];
}

function tools(s: Scene) {
  const creatures = (): Creatures => s.world.services.get('creatures') as unknown as Creatures;
  const out = (id: number) => creatures().spawned(id);
  const status = (id: number) => creatures().spawnerStatus(id)!;
  const kinds = (id: number) =>
    out(id)
      .map((serial) => s.scripts.being(s.world.mobiles.get(serial)!).kind)
      .sort();
  const kill = (serial: number) => s.scripts.being(s.world.mobiles.get(serial)!).damage(100_000);
  return { out, status, kinds, kill };
}

async function setUp(): Promise<Scene> {
  const s = scene();
  await s.scripts.load(null);
  return s;
}
const place = (s: Scene, spec: SpawnerSpec, count: number) =>
  s.world.addSpawner({
    kind: 'chicken',
    count,
    map: 0,
    x: 30,
    y: 30,
    z: 0,
    range: 3,
    respawnSeconds: 30,
    spec,
  });

describe('steady spawners', () => {
  test('farmed without a pause, each kill comes back after its own wait', async () => {
    const s = await setUp();
    const { out, kill } = tools(s);
    const spawner = place(s, { minDelay: 300, maxDelay: 300 }, 4);
    s.clock.advance(5_000);
    assert.equal(out(spawner.id).length, 4);
    // One killed every two minutes against a five-minute wait.
    for (let round = 0; round < 6; round++) {
      const [one] = out(spawner.id);
      if (one !== undefined) kill(one);
      s.clock.advance(120_000);
    }
    // Twelve minutes on: those killed in the first rounds are back, though the killing never stopped.
    assert.ok(out(spawner.id).length >= 2, `only ${out(spawner.id).length} out`);
  });

  test('after a pause, it does not all come back at once: each in its turn', async () => {
    const s = await setUp();
    const { out, kill } = tools(s);
    const spawner = place(s, { minDelay: 60, maxDelay: 60 }, 3);
    s.clock.advance(5_000);
    const [a, b, c] = out(spawner.id);
    kill(a!);
    s.clock.advance(20_000);
    kill(b!);
    s.clock.advance(20_000);
    kill(c!);
    s.clock.advance(25_000);
    assert.equal(out(spawner.id).length, 1, 'the first is back after its wait, the others not yet');
    s.clock.advance(20_000);
    assert.equal(out(spawner.id).length, 2);
    s.clock.advance(20_000);
    assert.equal(out(spawner.id).length, 3);
  });
});

describe('spawners of stages', () => {
  const STAGED: SpawnerSpec = {
    mode: 'stages',
    entries: [
      { kind: 'chicken', stage: 0 },
      { kind: 'orc', stage: 1, max: 2 },
    ],
    stages: [{ kills: 2 }, { kills: 5 }],
    minDelay: 120,
    maxDelay: 120,
  };

  test("the last kill of a stage brings the next at once, and the stage's leftovers are not counted as gone", async () => {
    const s = await setUp();
    const { out, status, kinds, kill } = tools(s);
    const spawner = place(s, { ...STAGED, stages: [{ kills: 1, clear: true }, { kills: 5 }] }, 2);
    s.clock.advance(3_000);
    assert.deepEqual(kinds(spawner.id), ['chicken', 'chicken']);
    kill(out(spawner.id)[0]!);
    s.clock.advance(3_000);
    assert.equal(status(spawner.id)['stage'], 1);
    assert.deepEqual(kinds(spawner.id), ['orc', 'orc'], 'the next stage waited a full delay');
    assert.equal(status(spawner.id)['left'], 0);
  });

  test('over a restart it is on the stage it was, with its kills toward the next, and its creatures are of that stage', async () => {
    const s = await setUp();
    const { out, status, kill } = tools(s);
    const spawner = place(s, STAGED, 2);
    s.clock.advance(3_000);
    for (const serial of out(spawner.id)) kill(serial);
    s.clock.advance(3_000);
    assert.equal(status(spawner.id)['stage'], 1);
    kill(out(spawner.id)[0]!);
    assert.equal(status(spawner.id)['stageKills'], 1);
    const again = s.restart();
    await again.scripts.load(null);
    const after = tools(again);
    assert.equal(after.status(spawner.id)['stage'], 1);
    assert.equal(after.status(spawner.id)['stageKills'], 1);
    again.clock.advance(3_000);
    assert.deepEqual(after.kinds(spawner.id), ['orc', 'orc']);
  });
});

describe('a duration over a restart', () => {
  test('what was out is taken away when a fresh duration is up', async () => {
    const s = await setUp();
    const spawner = place(s, { duration: 60, minDelay: 600, maxDelay: 600 }, 2);
    s.clock.advance(3_000);
    assert.equal(tools(s).out(spawner.id).length, 2);
    const again = s.restart();
    await again.scripts.load(null);
    const after = tools(again);
    assert.equal(after.out(spawner.id).length, 2);
    assert.ok(Number(after.status(spawner.id)['endsIn']) > 0);
    again.clock.advance(62_000);
    assert.equal(after.out(spawner.id).length, 0);
  });
});
